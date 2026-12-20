import { Router } from 'express';
import crypto from 'crypto';
import { q, h, need, httpErr } from '../db.js';
import { auth, allow, audit } from '../auth.js';
import { TZ, settings } from '../calc.js';
const r = Router(), adms = Router();
const ok = (a, b) => { a = Buffer.from(String(a || '')); b = Buffer.from(String(b || '')); return a.length === b.length && crypto.timingSafeEqual(a, b); };
async function ingest(sn, punches) {
  const d = (await q('update devices set last_seen=now() where serial=$1 and active returning serial', [sn])).rows[0];
  if (!d) throw httpErr(403, 'Unknown or disabled device');
  let n = 0;
  for (const p of punches) {
    if (!p.pin || !p.time) continue;
    const who = (await q(`select case when exists(select 1 from students where biometric_id=$1) then 'student' when exists(select 1 from staff where biometric_id=$1) then 'staff' else 'unknown' end t`, [String(p.pin)])).rows[0].t;
    n += (await q(`insert into biometric_logs(biometric_id,person_type,punch_time,device_id,verify_mode) values($1,$2,
      case when $3::text ~ '(Z|[+-][0-9]{2}:?[0-9]{2})$' then $3::timestamptz else ($3::timestamp at time zone $5::text) end,$4,$6) on conflict do nothing`,
      [String(p.pin), who, p.time, sn, TZ, p.verify_mode || null])).rowCount;
  }
  return n;
}
// JSON push (used by the LAN bridge or any custom device). Needs X-Device-Key and a registered serial number.
r.post('/biometric/push', h(async (req, res) => {
  if (!ok(req.get('x-device-key'), process.env.DEVICE_KEY)) throw httpErr(401, 'Bad device key');
  const b = req.body; need(b, ['device_sn']);
  res.json({ stored: await ingest(b.device_sn, b.punches || [{ pin: b.pin, time: b.time, verify_mode: b.verify_mode }]) });
}));
// Native ZKTeco/eSSL ADMS protocol. These devices cannot send a custom key, so only registered serial numbers are accepted.
adms.get('/cdata', h(async (req, res) => { const d = await q('update devices set last_seen=now() where serial=$1 and active returning 1', [req.query.SN]); res.type('text').send(d.rowCount ? 'OK' : 'UNKNOWN'); }));
adms.get('/getrequest', (req, res) => res.type('text').send('OK'));
adms.post('/cdata', h(async (req, res) => {
  if (req.query.table !== 'ATTLOG') return res.type('text').send('OK');
  const punches = String(req.body || '').split('\n').map(l => l.trim().split('\t')).filter(x => x.length >= 2).map(x => ({ pin: x[0], time: x[1], verify_mode: x[3] }));
  res.type('text').send('OK: ' + await ingest(req.query.SN, punches));
}));
const local = (t, tz) => t ? new Date(t).toLocaleTimeString('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' }) : null;
const mins = t => { const [a, b] = t.split(':'); return +a * 60 + +b; };
r.get('/biometric/logs', auth, allow('principal', 'accountant', 'faculty'), h(async (req, res) => {
  const day = req.query.date || new Date().toLocaleDateString('en-CA', { timeZone: TZ }), s = await settings();
  const rows = (await q(`select l.biometric_id, coalesce(st.full_name,t.full_name,'Unknown') name, case when st.id is not null then 'student' when t.id is not null then 'staff' else 'unknown' end type,
    min(l.punch_time) first_in, max(l.punch_time) last_out, count(*)::int punches from biometric_logs l
    left join students st on st.biometric_id=l.biometric_id left join staff t on t.biometric_id=l.biometric_id
    where (l.punch_time at time zone $2::text)::date=$1::date group by l.biometric_id,st.id,st.full_name,t.id,t.full_name order by min(l.punch_time)`, [day, TZ])).rows;
  res.json(rows.map(x => { const i = local(x.first_in, TZ), o = x.punches > 1 ? local(x.last_out, TZ) : null;
    const late = mins(i) > mins(s.shift_start) + s.grace_minutes, early = o && mins(o) < mins(s.shift_end);
    return { ...x, check_in: i, check_out: o, status: late ? 'Late' : early ? 'Early out' : 'Present' }; }));
}));
r.get('/biometric/punches', auth, allow('principal'), h(async (req, res) => {
  const day = req.query.date || new Date().toLocaleDateString('en-CA', { timeZone: TZ });
  res.json((await q(`select id,biometric_id,punch_time,device_id from biometric_logs where (punch_time at time zone $2::text)::date=$1::date order by punch_time desc`, [day, TZ])).rows);
}));
// Only the principal can change punches, and always with a written reason.
r.patch('/biometric/punches/:id', auth, allow('principal'), h(async (req, res) => {
  need(req.body, ['punch_time', 'reason']);
  const old = (await q('select * from biometric_logs where id=$1', [req.params.id])).rows[0]; if (!old) throw httpErr(404, 'Not found');
  const row = (await q('update biometric_logs set punch_time=$2 where id=$1 returning *', [req.params.id, req.body.punch_time])).rows[0];
  await audit(req, 'Punch corrected', 'biometric_logs', row.id, old, row, req.body.reason); res.json(row);
}));
r.post('/biometric/punches', auth, allow('principal'), h(async (req, res) => {
  need(req.body, ['biometric_id', 'punch_time', 'reason']);
  const row = (await q(`insert into biometric_logs(biometric_id,person_type,punch_time,device_id) values($1,'manual',$2,'manual') returning *`, [req.body.biometric_id, req.body.punch_time])).rows[0];
  await audit(req, 'Manual punch added', 'biometric_logs', row.id, null, row, req.body.reason); res.json(row);
}));
export { adms };
export default r;

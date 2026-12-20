import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { q, h, need, httpErr } from '../db.js';
import { auth, allow, audit } from '../auth.js';
import { grade, monthStart, monthStats, settings } from '../calc.js';
const r = Router(), DIR = path.resolve(process.env.UPLOAD_DIR || './uploads');
fs.mkdirSync(DIR, { recursive: true });
const MIME = { 'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png' };
const up = multer({ storage: multer.diskStorage({ destination: DIR, filename: (q_, f, cb) => cb(null, crypto.randomUUID() + (MIME[f.mimetype] || '')) }),
  limits: { fileSize: 10 * 1024 * 1024 }, fileFilter: (q_, f, cb) => MIME[f.mimetype] ? cb(null, true) : cb(httpErr(400, 'Only PDF, JPG or PNG files up to 10 MB')) });
const STAFF = ['principal', 'faculty'];
r.get('/results', auth, h(async (req, res) => {
  if (req.user.role === 'student') return res.json((await q('select id,title,term,percentage,grade,remarks,file_name,created_at from results where student_id=$1 order by created_at desc', [req.user.student_id])).rows);
  if (!STAFF.includes(req.user.role)) throw httpErr(403, 'Your role cannot do this');
  res.json((await q(`select r.id,r.student_id,r.title,r.term,r.percentage,r.grade,r.remarks,r.file_name,r.created_at,s.full_name,s.roll_no from results r join students s on s.id=r.student_id where ($1::uuid is null or r.student_id=$1) order by r.created_at desc limit 300`, [req.query.student_id || null])).rows);
}));
r.post('/results', auth, allow(...STAFF), up.single('file'), h(async (req, res) => {
  const b = req.body; need(b, ['student_id', 'title', 'term', 'percentage']); const p = +b.percentage; if (!(p >= 0 && p <= 100)) throw httpErr(400, 'Percentage must be 0 to 100');
  const f = req.file, row = (await q('insert into results(student_id,title,term,percentage,grade,remarks,file_path,file_name,mime,uploaded_by) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id,title,term,percentage,grade',
    [b.student_id, b.title, b.term, p, grade(p), b.remarks || null, f?.filename || null, f?.originalname || null, f?.mimetype || null, req.user.username])).rows[0];
  await audit(req, 'Result uploaded', 'results', row.id, null, { ...row, student_id: b.student_id }); res.json(row);
}));
r.patch('/results/:id', auth, allow(...STAFF), h(async (req, res) => {
  const b = req.body, old = (await q('select * from results where id=$1', [req.params.id])).rows[0]; if (!old) throw httpErr(404, 'Not found');
  const p = b.percentage !== undefined ? +b.percentage : +old.percentage;
  const row = (await q('update results set title=$2,term=$3,percentage=$4,grade=$5,remarks=$6 where id=$1 returning id,title,term,percentage,grade,remarks', [req.params.id, b.title ?? old.title, b.term ?? old.term, p, grade(p), b.remarks ?? old.remarks])).rows[0];
  await audit(req, 'Result edited', 'results', row.id, { title: old.title, percentage: old.percentage }, row, b.reason); res.json(row);
}));
r.delete('/results/:id', auth, allow('principal'), h(async (req, res) => {
  const old = (await q('delete from results where id=$1 returning *', [req.params.id])).rows[0]; if (!old) throw httpErr(404, 'Not found');
  if (old.file_path) fs.promises.unlink(path.join(DIR, path.basename(old.file_path))).catch(() => {}); await audit(req, 'Result deleted', 'results', old.id, { title: old.title, student_id: old.student_id }); res.json({ ok: true });
}));
// A student can only download their own file; staff roles can download any.
r.get('/results/:id/file', auth, h(async (req, res) => {
  const x = (await q('select * from results where id=$1', [req.params.id])).rows[0];
  if (!x || !x.file_path) throw httpErr(404, 'No file');
  if (req.user.role === 'student' ? x.student_id !== req.user.student_id : !STAFF.includes(req.user.role)) throw httpErr(403, 'Not allowed');
  res.setHeader('Content-Type', x.mime); res.setHeader('Content-Disposition', `inline; filename="${(x.file_name || 'result').replace(/[^\w.\- ]/g, '_')}"`);
  res.sendFile(path.join(DIR, path.basename(x.file_path)));
}));
r.get('/broadcasts', auth, h(async (req, res) => {
  let w = '';
  if (req.user.role === 'student') { const s = (await q('select hostel_resident from students where id=$1', [req.user.student_id])).rows[0]; w = `where audience in ('all','students'${s?.hostel_resident ? ",'hostel'" : ''})`; }
  else if (req.user.role !== 'principal') w = `where audience in ('all','staff')`;
  res.json((await q(`select id,audience,message,created_at from broadcasts ${w} order by created_at desc limit 50`)).rows);
}));
r.post('/broadcasts', auth, allow('principal'), h(async (req, res) => {
  need(req.body, ['audience', 'message']); const row = (await q('insert into broadcasts(audience,message,created_by) values($1,$2,$3) returning *', [req.body.audience, String(req.body.message).slice(0, 500), req.user.username])).rows[0];
  await audit(req, 'Broadcast sent', 'broadcasts', row.id, null, { audience: row.audience }); res.json(row);
}));
r.get('/audit', auth, allow('principal'), h(async (req, res) => res.json((await q('select id,actor,action,target_table,target_id,old_value,new_value,reason,created_at from audit_logs order by id desc limit 300')).rows)));
r.get('/portal/me', auth, allow('student'), h(async (req, res) => {
  const s = (await q('select roll_no,full_name,program,section,hostel_resident,blood_group from students where id=$1', [req.user.student_id])).rows[0], m = monthStart();
  const st = (await monthStats(m)).get((await q('select biometric_id from students where id=$1', [req.user.student_id])).rows[0].biometric_id) || { working_days: 0, absences: 0 };
  const fees = (await q('select month,base_fee,absences,shortage_fine,adjustment,net_total,paid_status from fee_challans where student_id=$1 order by month desc limit 12', [req.user.student_id])).rows;
  res.json({ student: s, attendance: { ...st, pct: st.working_days ? Math.round(100 * (st.working_days - st.absences) / st.working_days) : 100 }, fees });
}));
export default r;

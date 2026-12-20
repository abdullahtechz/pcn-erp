import { Router } from 'express';
import { q, h, need, httpErr } from '../db.js';
import { auth, allow, audit } from '../auth.js';
import { monthStart, monthStats, generateChallans, generatePayroll, settings, TZ } from '../calc.js';
const r = Router();
r.get('/dashboard', auth, allow('principal', 'accountant', 'faculty'), h(async (req, res) => {
  const m = monthStart(), f = (await q(`select coalesce(sum(net_total),0)::int billed, coalesce(sum(net_total) filter(where paid_status='paid'),0)::int collected, coalesce(sum(shortage_fine),0)::int fines from fee_challans where month=$1`, [m])).rows[0];
  const out = { students: (await q('select count(*)::int n from students where active')).rows[0].n, staff: (await q('select count(*)::int n from staff where active')).rows[0].n, fees: f };
  if (req.user.role === 'principal') out.payroll = (await q(`select coalesce(sum(net_pay),0)::int net, coalesce(sum(deduction),0)::int deductions from payroll_records where month=$1`, [m])).rows[0];
  res.json(out);
}));
r.get('/attendance/monthly', auth, allow('principal', 'accountant', 'faculty'), h(async (req, res) => {
  const m = monthStart(req.query.month), s = await settings(), st = await monthStats(m);
  const people = (await q(`select biometric_id,full_name,'student' type,null::int al from students where active union all select biometric_id,full_name,'staff',allowed_leaves from staff where active order by 3,1`)).rows;
  res.json(people.map(p => { const x = st.get(p.biometric_id) || { working_days: 0, absences: 0 }, allowed = p.al ?? s.allowed_leaves, ex = Math.max(0, x.absences - allowed);
    const pct = x.working_days ? Math.round(100 * (x.working_days - x.absences) / x.working_days) : 100;
    return { ...p, ...x, pct, flagged: ex > 0 || pct < s.min_attendance, excess: ex, amount: ex * (p.type === 'student' ? s.fine_per_day : s.deduction_per_day) }; }));
}));
r.get('/fees', auth, allow('principal', 'accountant'), h(async (req, res) => res.json((await q(`select c.*, s.full_name, s.roll_no, s.program from fee_challans c join students s on s.id=c.student_id where c.month=$1 order by s.roll_no`, [monthStart(req.query.month)])).rows)));
r.post('/fees/generate', auth, allow('principal', 'accountant'), h(async (req, res) => { const m = monthStart(req.body.month), n = await generateChallans(m); await audit(req, 'Challans generated', 'fee_challans', m, null, { students: n }); res.json({ students: n }); }));
r.patch('/fees/:id/pay', auth, allow('principal', 'accountant'), h(async (req, res) => {
  const row = (await q(`update fee_challans set paid_status='paid', paid_at=now(), paid_by=$2 where id=$1 and paid_status='unpaid' returning *`, [req.params.id, req.user.username])).rows[0];
  if (!row) throw httpErr(409, 'Challan not found or already paid'); await audit(req, 'Payment recorded', 'fee_challans', row.id, null, row); res.json(row);
}));
r.patch('/fees/:id/adjust', auth, allow('principal'), h(async (req, res) => {
  need(req.body, ['adjustment', 'reason']); const old = (await q('select * from fee_challans where id=$1', [req.params.id])).rows[0]; if (!old) throw httpErr(404, 'Not found'); if (old.paid_status === 'paid') throw httpErr(409, 'Paid challans are locked');
  const row = (await q('update fee_challans set adjustment=$2, net_total=base_fee+shortage_fine+$2 where id=$1 returning *', [req.params.id, +req.body.adjustment])).rows[0];
  await audit(req, 'Fee adjusted', 'fee_challans', row.id, old, row, req.body.reason); res.json(row);
}));
r.get('/payroll', auth, allow('principal'), h(async (req, res) => res.json((await q(`select p.*, t.full_name, t.role_title, t.biometric_id from payroll_records p join staff t on t.id=p.staff_id where p.month=$1 order by t.biometric_id`, [monthStart(req.query.month)])).rows)));
r.post('/payroll/generate', auth, allow('principal'), h(async (req, res) => { const m = monthStart(req.body.month), n = await generatePayroll(m); await audit(req, 'Payroll calculated', 'payroll_records', m, null, { staff: n }); res.json({ staff: n }); }));
r.patch('/payroll/:id/adjust', auth, allow('principal'), h(async (req, res) => {
  need(req.body, ['adjustment', 'reason']); const old = (await q('select * from payroll_records where id=$1', [req.params.id])).rows[0]; if (!old) throw httpErr(404, 'Not found'); if (old.status === 'approved') throw httpErr(409, 'Approved payroll is locked');
  const row = (await q('update payroll_records set adjustment=$2, net_pay=basic_salary-deduction+$2 where id=$1 returning *', [req.params.id, +req.body.adjustment])).rows[0];
  await audit(req, 'Payroll adjusted', 'payroll_records', row.id, old, row, req.body.reason); res.json(row);
}));
r.post('/payroll/approve', auth, allow('principal'), h(async (req, res) => { const m = monthStart(req.body.month), n = await q(`update payroll_records set status='approved', approved_by=$2, approved_at=now() where month=$1 and status='draft'`, [m, req.user.username]); await audit(req, 'Payroll approved', 'payroll_records', m, null, { records: n.rowCount }); res.json({ approved: n.rowCount }); }));
export default r;

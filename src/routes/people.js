import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { q, h, need, httpErr, patch } from '../db.js';
import { auth, allow, audit } from '../auth.js';
import { randPass } from './accounts.js';
const r = Router();
const SF = ['full_name', 'program', 'section', 'tuition_fee', 'lab_fee', 'hostel_resident', 'blood_group', 'biometric_id'];
r.get('/students', auth, allow('principal', 'accountant', 'faculty'), h(async (req, res) => res.json((await q('select * from students where active order by roll_no')).rows)));
r.post('/students', auth, allow('principal', 'accountant'), h(async (req, res) => {
  const b = req.body; need(b, ['roll_no', 'full_name', 'program']);
  const s = (await q(`insert into students(roll_no,biometric_id,full_name,program,section,tuition_fee,lab_fee,hostel_resident,blood_group) values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning *`,
    [b.roll_no, b.biometric_id || b.roll_no, b.full_name, b.program, b.section || 'A', b.tuition_fee || 0, b.lab_fee || 0, !!b.hostel_resident, b.blood_group || null])).rows[0];
  const pw = randPass();
  await q('insert into users(username,password_hash,role,student_id) values($1,$2,$3,$4)', [s.roll_no, await bcrypt.hash(pw, 12), 'student', s.id]);
  await audit(req, 'Student enrolled', 'students', s.id, null, s); res.json({ student: s, password: pw });
}));
r.patch('/students/:id', auth, allow('principal', 'accountant'), h(async (req, res) => {
  const { old, row } = await patch('students', req.params.id, req.body, SF); await audit(req, 'Student edited', 'students', row.id, old, row, req.body.reason); res.json(row);
}));
r.delete('/students/:id', auth, allow('principal'), h(async (req, res) => { // deactivates; records are kept
  const { old } = await patch('students', req.params.id, { active: false }, ['active']);
  await q('update users set active=false where student_id=$1', [req.params.id]); await audit(req, 'Student deactivated', 'students', req.params.id, old); res.json({ ok: true });
}));
r.post('/students/:id/reset-password', auth, allow('principal', 'accountant'), h(async (req, res) => {
  const pw = randPass(), n = await q('update users set password_hash=$2, must_change=true where student_id=$1', [req.params.id, await bcrypt.hash(pw, 12)]);
  if (!n.rowCount) throw httpErr(404, 'No portal account'); await audit(req, 'Student password reset', 'students', req.params.id); res.json({ password: pw });
}));
const TF = ['full_name', 'role_title', 'basic_salary', 'allowed_leaves', 'biometric_id'];
r.get('/staff', auth, allow('principal'), h(async (req, res) => res.json((await q('select * from staff where active order by biometric_id')).rows)));
r.post('/staff', auth, allow('principal'), h(async (req, res) => {
  const b = req.body; need(b, ['biometric_id', 'full_name', 'role_title', 'basic_salary']);
  const t = (await q('insert into staff(biometric_id,full_name,role_title,basic_salary,allowed_leaves) values($1,$2,$3,$4,$5) returning *', [b.biometric_id, b.full_name, b.role_title, b.basic_salary, b.allowed_leaves || null])).rows[0];
  await audit(req, 'Staff added', 'staff', t.id, null, t); res.json(t);
}));
r.patch('/staff/:id', auth, allow('principal'), h(async (req, res) => {
  const { old, row } = await patch('staff', req.params.id, req.body, TF); await audit(req, 'Staff edited', 'staff', row.id, old, row, req.body.reason); res.json(row);
}));
r.delete('/staff/:id', auth, allow('principal'), h(async (req, res) => { const { old } = await patch('staff', req.params.id, { active: false }, ['active']); await audit(req, 'Staff deactivated', 'staff', req.params.id, old); res.json({ ok: true }); }));
// Rules, devices, holidays, approved leaves
r.get('/settings', auth, allow('principal', 'accountant', 'faculty'), h(async (req, res) => res.json((await q('select * from settings')).rows[0])));
r.put('/settings', auth, allow('principal'), h(async (req, res) => {
  const old = (await q('select * from settings')).rows[0], K = ['fine_per_day', 'allowed_leaves', 'min_attendance', 'grace_minutes', 'deduction_per_day', 'shift_start', 'shift_end', 'section_capacity'];
  const ks = K.filter(k => k in req.body); if (!ks.length) throw httpErr(400, 'Nothing to update');
  const row = (await q(`update settings set ${ks.map((k, i) => `${k}=$${i + 1}`).join(',')} where id=1 returning *`, ks.map(k => req.body[k]))).rows[0];
  await audit(req, 'Rules changed', 'settings', 1, old, row, req.body.reason); res.json(row);
}));
r.get('/devices', auth, allow('principal'), h(async (req, res) => res.json((await q('select * from devices order by name')).rows)));
r.post('/devices', auth, allow('principal'), h(async (req, res) => { need(req.body, ['serial', 'name']); await q('insert into devices(serial,name) values($1,$2) on conflict(serial) do update set name=$2, active=true', [req.body.serial, req.body.name]); await audit(req, 'Device registered', 'devices', req.body.serial); res.json({ ok: true }); }));
r.delete('/devices/:sn', auth, allow('principal'), h(async (req, res) => { await q('update devices set active=false where serial=$1', [req.params.sn]); await audit(req, 'Device disabled', 'devices', req.params.sn); res.json({ ok: true }); }));
r.get('/holidays', auth, allow('principal'), h(async (req, res) => res.json((await q('select * from holidays order by day desc limit 100')).rows)));
r.post('/holidays', auth, allow('principal'), h(async (req, res) => { need(req.body, ['day']); await q('insert into holidays(day,note) values($1,$2) on conflict(day) do update set note=$2', [req.body.day, req.body.note || '']); await audit(req, 'Holiday added', 'holidays', req.body.day); res.json({ ok: true }); }));
r.get('/leaves', auth, allow('principal'), h(async (req, res) => res.json((await q('select * from approved_leaves order by day desc limit 200')).rows)));
r.post('/leaves', auth, allow('principal'), h(async (req, res) => { need(req.body, ['biometric_id', 'day', 'reason']); await q('insert into approved_leaves(biometric_id,day,reason) values($1,$2,$3) on conflict do nothing', [req.body.biometric_id, req.body.day, req.body.reason]); await audit(req, 'Leave approved', 'approved_leaves', req.body.biometric_id, null, req.body, req.body.reason); res.json({ ok: true }); }));
export default r;

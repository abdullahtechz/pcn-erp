import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { q, h, need, httpErr, patch } from '../db.js';
import { auth, allow, sign, setCookie, audit, COOKIE } from '../auth.js';
const r = Router();
export const randPass = () => Array.from({ length: 10 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 31)]).join('');
r.post('/auth/login', rateLimit({ windowMs: 15 * 60 * 1000, max: 15, message: { error: 'Too many attempts. Try again in 15 minutes.' } }), h(async (req, res) => {
  need(req.body, ['username', 'password']);
  const u = (await q('select * from users where lower(username)=lower($1) and active', [req.body.username])).rows[0];
  if (!u || !(await bcrypt.compare(req.body.password, u.password_hash))) throw httpErr(401, 'Username or password is not correct');
  setCookie(res, sign(u)); res.json({ role: u.role, must_change: u.must_change });
}));
r.post('/auth/logout', (req, res) => { res.clearCookie(COOKIE); res.json({ ok: true }); });
r.get('/auth/me', auth, (req, res) => res.json(req.user));
r.post('/auth/change-password', auth, h(async (req, res) => {
  const p = req.body.password || ''; if (p.length < 10) throw httpErr(400, 'Use at least 10 characters');
  await q('update users set password_hash=$2, must_change=false where id=$1', [req.user.id, await bcrypt.hash(p, 12)]);
  await audit(req, 'Password changed', 'users', req.user.id); res.json({ ok: true });
}));
r.get('/users', auth, allow('principal'), h(async (req, res) => res.json((await q('select id,username,role,student_id,active,must_change,created_at from users order by username')).rows)));
r.post('/users', auth, allow('principal'), h(async (req, res) => {
  need(req.body, ['username', 'role']); if (!['principal', 'accountant', 'faculty'].includes(req.body.role)) throw httpErr(400, 'Role must be principal, accountant or faculty');
  const pw = randPass(), u = (await q('insert into users(username,password_hash,role) values($1,$2,$3) returning id,username,role', [req.body.username, await bcrypt.hash(pw, 12), req.body.role])).rows[0];
  await audit(req, 'User created', 'users', u.id, null, u); res.json({ ...u, password: pw });
}));
r.patch('/users/:id', auth, allow('principal'), h(async (req, res) => {
  if (req.params.id === req.user.id && req.body.active === false) throw httpErr(400, 'You cannot deactivate yourself');
  const { old, row } = await patch('users', req.params.id, req.body, ['active', 'role']);
  await audit(req, 'User changed', 'users', row.id, { active: old.active, role: old.role }, { active: row.active, role: row.role }); res.json({ ok: true });
}));
r.post('/users/:id/reset-password', auth, allow('principal'), h(async (req, res) => {
  const pw = randPass(); await q('update users set password_hash=$2, must_change=true where id=$1', [req.params.id, await bcrypt.hash(pw, 12)]);
  await audit(req, 'Password reset', 'users', req.params.id); res.json({ password: pw });
}));
export default r;

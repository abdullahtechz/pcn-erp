import jwt from 'jsonwebtoken';
import { httpErr, q } from './db.js';
export const COOKIE = 'pnc_token';
export const sign = u => jwt.sign({ id: u.id, role: u.role, username: u.username, student_id: u.student_id }, process.env.JWT_SECRET, { expiresIn: '8h' });
export const setCookie = (res, token) => res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'strict', secure: process.env.COOKIE_SECURE !== 'false', maxAge: 8 * 3600 * 1000 });
export async function auth(req, res, next) {
  try {
    const p = jwt.verify(req.cookies[COOKIE] || '', process.env.JWT_SECRET);
    const u = (await q('select id,username,role,student_id,must_change,active from users where id=$1', [p.id])).rows[0];
    if (!u || !u.active) throw 0;
    req.user = u; next();
  } catch { next(httpErr(401, 'Please sign in')); }
}
export const allow = (...roles) => (req, res, next) => roles.includes(req.user.role) ? next() : next(httpErr(403, 'Your role cannot do this'));
export async function audit(req, action, table, id, oldV, newV, reason) {
  await q('insert into audit_logs(actor,action,target_table,target_id,old_value,new_value,reason) values($1,$2,$3,$4,$5,$6,$7)',
    [req.user?.username || 'system', action, table, id ? String(id) : null, oldV ? JSON.stringify(oldV) : null, newV ? JSON.stringify(newV) : null, reason || null]);
}

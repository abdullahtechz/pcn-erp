import pg from 'pg';
export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
export const q = (text, params) => pool.query(text, params);
export const httpErr = (status, error) => Object.assign(new Error(error), { status });
export const h = fn => (req, res, next) => fn(req, res, next).catch(next);
export const need = (b, keys) => { for (const k of keys) if (b[k] === undefined || b[k] === '') throw httpErr(400, `${k} is required`); };
// Whitelisted-column update. Table and columns come from server code only, never from the request.
export async function patch(table, id, body, allowed) {
  const keys = allowed.filter(k => k in body);
  if (!keys.length) throw httpErr(400, 'Nothing to update');
  const old = (await q(`select * from ${table} where id=$1`, [id])).rows[0];
  if (!old) throw httpErr(404, 'Not found');
  const row = (await q(`update ${table} set ${keys.map((k, i) => `${k}=$${i + 2}`).join(',')} where id=$1 returning *`, [id, ...keys.map(k => body[k])])).rows[0];
  return { old, row };
}

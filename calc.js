import { q, httpErr } from './db.js';
export const TZ = process.env.TZ_NAME || 'Asia/Karachi';
export const monthStart = m => {
  if (!m) return new Date().toLocaleDateString('en-CA', { timeZone: TZ }).slice(0, 7) + '-01';
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) throw httpErr(400, 'month must look like 2026-12');
  return m + '-01';
};
export const grade = p => p >= 80 ? 'A' : p >= 70 ? 'B' : p >= 60 ? 'C' : p >= 50 ? 'D' : 'F';
export const settings = async () => (await q('select * from settings where id=1')).rows[0];
// Working days = Mon-Sat, not a holiday, up to YESTERDAY. Absent = no punch that day and no approved leave.
const STATS = `
with days as (select d::date as day from generate_series($1::date, least(($1::date + interval '1 month - 1 day')::date, ((now() at time zone $2::text)::date - 1)), interval '1 day') d
  where extract(dow from d)<>0 and d::date not in (select day from holidays)),
people as (select biometric_id as bio from students where active union all select biometric_id from staff where active)
select p.bio, count(*)::int as working_days,
 count(*) filter (where not exists(select 1 from biometric_logs l where l.biometric_id=p.bio and (l.punch_time at time zone $2::text)::date=d.day)
  and not exists(select 1 from approved_leaves a where a.biometric_id=p.bio and a.day=d.day))::int as absences
from people p cross join days d group by p.bio`;
export async function monthStats(month) {
  const m = new Map();
  for (const r of (await q(STATS, [month, TZ])).rows) m.set(r.bio, r);
  return m;
}
export async function generateChallans(month) {
  const s = await settings(), st = await monthStats(month);
  const students = (await q('select * from students where active')).rows;
  for (const x of students) {
    const abs = st.get(x.biometric_id)?.absences || 0, fine = Math.max(0, abs - s.allowed_leaves) * s.fine_per_day, base = x.tuition_fee + x.lab_fee;
    await q(`insert into fee_challans(student_id,month,base_fee,absences,shortage_fine,net_total) values($1,$2,$3::int,$4::int,$5::int,$3::int+$5::int)
      on conflict(student_id,month) do update set base_fee=excluded.base_fee, absences=excluded.absences, shortage_fine=excluded.shortage_fine,
      net_total=excluded.base_fee+excluded.shortage_fine+fee_challans.adjustment where fee_challans.paid_status='unpaid'`, [x.id, month, base, abs, fine]);
  }
  return students.length;
}
export async function generatePayroll(month) {
  const s = await settings(), st = await monthStats(month);
  const staff = (await q('select * from staff where active')).rows;
  for (const t of staff) {
    const lv = st.get(t.biometric_id)?.absences || 0, allowed = t.allowed_leaves ?? s.allowed_leaves, ex = Math.max(0, lv - allowed), ded = ex * s.deduction_per_day;
    await q(`insert into payroll_records(staff_id,month,basic_salary,leaves_taken,excess_leaves,deduction,net_pay) values($1,$2,$3::int,$4::int,$5::int,$6::int,$3::int-$6::int)
      on conflict(staff_id,month) do update set basic_salary=excluded.basic_salary, leaves_taken=excluded.leaves_taken, excess_leaves=excluded.excess_leaves,
      deduction=excluded.deduction, net_pay=excluded.basic_salary-excluded.deduction+payroll_records.adjustment where payroll_records.status='draft'`, [t.id, month, t.basic_salary, lv, ex, ded]);
  }
  return staff.length;
}

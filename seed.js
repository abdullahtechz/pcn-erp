// node scripts/seed.js            -> creates the first principal login from ADMIN_USER / ADMIN_PASS
// node scripts/seed.js --sample   -> also adds sample students, staff and a test device
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { pool, q } from '../src/db.js';
const user = process.env.ADMIN_USER || 'principal', pass = process.env.ADMIN_PASS;
if (!pass || pass.length < 10) { console.error('Set ADMIN_PASS (10+ characters) in .env'); process.exit(1); }
await q(`insert into users(username,password_hash,role,must_change) values($1,$2,'principal',true) on conflict(username) do nothing`, [user, await bcrypt.hash(pass, 12)]);
console.log('Principal login ready:', user, '(you must change the password at first sign-in)');
if (process.argv.includes('--sample')) {
  for (const [r, n, p, s, t, l, hs, b] of [['STU-2041', 'Zainab Fatima', 'BSN (4 Years)', 'A', 48500, 5000, true, 'O+'], ['STU-2042', 'Mariam Bibi', 'ICU/CCU (1 Year)', 'A', 43000, 5000, true, 'A+'], ['STU-2043', 'Sanaullah Khan', 'Post RN (2 Years)', 'B', 50500, 5000, false, 'B+']])
    await q('insert into students(roll_no,biometric_id,full_name,program,section,tuition_fee,lab_fee,hostel_resident,blood_group) values($1,$1,$2,$3,$4,$5,$6,$7,$8) on conflict do nothing', [r, n, p, s, t, l, hs, b]);
  for (const [b, n, r, s] of [['BIO-101', 'Prof. Dr. Samina Kausar', 'Principal', 145000], ['BIO-102', 'Mrs. Ayesha Siddiqui', 'Senior Lecturer', 85000]])
    await q('insert into staff(biometric_id,full_name,role_title,basic_salary) values($1,$2,$3,$4) on conflict do nothing', [b, n, r, s]);
  await q(`insert into devices(serial,name) values('TEST-SN-001','Main Gate Terminal') on conflict do nothing`);
  console.log('Sample data added. Students have no portal login yet: use Reset password on each one.');
}
await pool.end();

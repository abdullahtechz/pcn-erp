import 'dotenv/config';
import cron from 'node-cron';
for (const k of ['DATABASE_URL', 'JWT_SECRET', 'DEVICE_KEY']) if (!process.env[k] || /CHANGE_ME|PASTE/.test(process.env[k])) { console.error(`Set ${k} in .env first`); process.exit(1); }
const { default: app } = await import('./app.js');
const { generateChallans, generatePayroll, monthStart, TZ } = await import('./calc.js');
app.listen(process.env.PORT || 3000, () => console.log('Prime Nursing ERP running on port', process.env.PORT || 3000));
if (process.env.ENABLE_CRON !== 'false') cron.schedule('30 23 * * *', async () => {
  try { const m = monthStart(); console.log('Nightly job:', await generateChallans(m), 'challans,', await generatePayroll(m), 'payroll rows'); } catch (e) { console.error('Nightly job failed', e); }
}, { timezone: TZ });

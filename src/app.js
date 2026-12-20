 import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'path';
import { fileURLToPath } from 'url';
import accounts from './routes/accounts.js';
import people from './routes/people.js';
import biometric, { adms } from './routes/biometric.js';
import finance from './routes/finance.js';
import results from './routes/results.js';
const app = express(), here = path.dirname(fileURLToPath(import.meta.url));
app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], scriptSrc: ["'self'", 'https://cdnjs.cloudflare.com'], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:', 'blob:'], objectSrc: ["'none'"], frameAncestors: ["'none'"] } } }));
app.use(cookieParser());
app.use('/iclock', express.text({ type: '*/*', limit: '1mb' }), adms);
app.use(express.json({ limit: '200kb' }));
// CSRF guard: cookie login + SameSite=Strict + a custom header on every change. The device endpoint uses its own key.
app.use('/api', (req, res, next) => (req.method !== 'GET' && req.path !== '/biometric/push' && req.get('x-requested-with') !== 'pnc') ? res.status(403).json({ error: 'Missing request header' }) : next());
app.use('/api', accounts, people, biometric, finance, results);
app.use(express.static(path.join(here, '../public')));
app.use((err, req, res, next) => {
  if (err.code === '23505') return res.status(409).json({ error: 'That value already exists' });
  if (err.code === '23503' || err.code === '22P02' || err.code === '22007') return res.status(400).json({ error: 'Invalid or unknown reference' });
  if (err.status) return res.status(err.status).json({ error: err.message });
  console.error(err); res.status(500).json({ error: 'Something went wrong on the server' });
});
export default app;

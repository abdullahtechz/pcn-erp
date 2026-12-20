// Runs on the college office PC (same LAN as the machine). Pulls new punches every 30 s and sends them over HTTPS.
// Setup: npm install, then set BRIDGE_* variables in .env. Register DEVICE_SN in the ERP first (Rules & devices page).
import 'dotenv/config';
import ZKLib from 'node-zklib';
const { BRIDGE_IP = '192.168.1.201', BRIDGE_PORT = '4370', DEVICE_SN, ERP_URL, DEVICE_KEY } = process.env;
if (!DEVICE_SN || !ERP_URL || !DEVICE_KEY) { console.error('Set DEVICE_SN, ERP_URL and DEVICE_KEY in .env'); process.exit(1); }
let last = 0;
async function pull() {
  const zk = new ZKLib(BRIDGE_IP, +BRIDGE_PORT, 10000, 4000);
  try {
    await zk.createSocket();
    const { data } = await zk.getAttendances();
    const fresh = data.filter(x => +new Date(x.recordTime) > last);
    if (fresh.length) {
      const punches = fresh.map(x => ({ pin: x.deviceUserId, time: new Date(x.recordTime).toISOString() }));
      const r = await fetch(ERP_URL + '/api/biometric/push', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Device-Key': DEVICE_KEY }, body: JSON.stringify({ device_sn: DEVICE_SN, punches }) });
      if (r.ok) { last = Math.max(...fresh.map(x => +new Date(x.recordTime))); console.log(new Date().toISOString(), 'sent', fresh.length); } else console.error('ERP said', r.status, await r.text());
    }
  } catch (e) { console.error('Pull failed:', e.message || e); } finally { try { await zk.disconnect(); } catch {} }
}
pull(); setInterval(pull, 30000);

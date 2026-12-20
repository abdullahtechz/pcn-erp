# Prime College of Nursing ERP: Backend Admin Guide

This guide is written for the person who looks after the server. No coding is needed for daily work.

## Part 1. What you have

| Piece | What it does |
|---|---|
| **API + website** (`src/`, `public/`) | One program. Staff, accountants and students all sign in at the same web address. |
| **PostgreSQL** | Stores everything: students, staff, punches, challans, payroll, results, audit trail. |
| **Bridge** (`bridge/`) | Optional. Small program on the office PC that copies punches from a LAN-only machine to the server. |
| **Backup script** (`scripts/backup.sh`) | Saves the database every night. |

**Roles.** Principal: everything. Accountant: enroll students, fee challans, payments (cannot touch punches or payroll). Faculty: attendance and result uploads (cannot see salaries). Student: own portal only.

**Rules built in.** Punches, challans, payroll records and the audit trail cannot be deleted (the database refuses). Paid challans and approved payroll are locked. Any punch correction, fee adjustment or rule change needs a reason and is written to the audit trail.

---

## Part 2. Put it online (one-time setup, about 1 hour)

You need: a small Linux server (a 2 GB RAM VPS is enough), a domain name pointed at it, and basic terminal access.

1. **Install Docker and Caddy** on the server (Ubuntu): `sudo apt install docker.io docker-compose-v2 caddy postgresql-client`
2. **Copy this folder** to `/opt/pnc` (upload the zip and unzip it).
3. **Create your settings file:** `cd /opt/pnc && cp .env.example .env && nano .env`. Fill in:
   - `DB_PASSWORD` and the same password inside `DATABASE_URL`
   - `JWT_SECRET`: run `openssl rand -hex 32` and paste the result
   - `DEVICE_KEY`: run `openssl rand -hex 24` and paste the result
   - `ADMIN_USER` and `ADMIN_PASS` (10+ characters)
   - keep `COOKIE_SECURE=true`
4. **Start it:** `docker compose up -d --build`
5. **Create the tables:** `docker compose run --rm api npm run migrate`
6. **Create the first principal login:** `docker compose run --rm api npm run seed`
7. **Turn on HTTPS:** put the `Caddyfile` in `/etc/caddy/Caddyfile` (edit the domain), then `sudo systemctl reload caddy`.
8. Open `https://your-domain`, sign in with `ADMIN_USER` / `ADMIN_PASS`. It makes you choose a new password. **Then delete `ADMIN_PASS` from `.env`.**

Check it is alive: `docker compose ps` shows both services "running".

---

## Part 3. First-time setup inside the app (Principal)

1. **Rules & devices → Edit rules.** Check fine per day (Rs. 2,500), allowed leaves (2), staff deduction (Rs. 2,500), late grace (15 min), shift (08:00–17:00).
2. **Rules & devices → Holidays.** Add every closed day (Sundays are skipped automatically).
3. **User accounts → New staff login** for each accountant and faculty member. The one-time password shows once. Give it to them; they must change it at first sign-in.
4. **Staff → Add staff** for each teacher/employee. The *Biometric ID* must be exactly the number enrolled on the machine.
5. **Students → Enroll student** for each student (same rule for the biometric ID; it defaults to the roll number). The one-time portal password shows once. Hand it to the student.
6. **Do not calculate challans or payroll yet.** Until punches arrive, everybody looks absent and fines will be huge. Finish Part 4 first.

---

## Part 4. Connect the fingerprint machine

First register it: **Rules & devices → Register machine**, enter a name and the machine's **serial number** (machine menu → System Info/Device Info → Serial No.). Only registered serials are accepted.

### Option A: Machine pushes by itself (ADMS / cloud server)
1. On the machine: **Menu → Comm/COMM → Cloud Server Setting** (name varies by model).
2. Server address: your server's public address. Port: **8081** (the plain-HTTP door in the `Caddyfile`). Turn "Enable Domain/Proxy" off if it asks for an IP.
3. Open port 8081 on the server firewall.
4. Scan a finger. Within seconds **Rules & devices** shows the machine's *Last seen* time and **Biometric logs** shows the punch.

### Option B: LAN-only machine + bridge PC
Use this if the machine cannot reach the internet or Option A does not work.
1. On the office PC (always on, same network as the machine, e.g. `192.168.1.201`), install Node.js 20 and copy the `bridge` folder plus `package.json`; run `npm install`.
2. Create `.env` next to it with: `DEVICE_SN=your serial`, `ERP_URL=https://your-domain`, `DEVICE_KEY=same key as the server`, `BRIDGE_IP=192.168.1.201`.
3. Run `npm run bridge`. It prints "sent N" every time it uploads punches. To keep it running after restarts use `pm2 start npm --name bridge -- run bridge`.

**Why two doors?** Many machines cannot send a secret key or use HTTPS, so Option A relies on the registered serial number. Option B uses HTTPS plus the secret key and is the safer choice when it works. Both are tested against a sample payload only. **Test with your own machine and expect to adjust**, since firmware differs.

**Machine clock:** set the machine to local time. Punches are read as Asia/Karachi unless they carry a timezone.

---

## Part 5. Daily routine

1. **Biometric logs** → pick today. Check the machine shows *Last seen* recently.
2. Late arrivals show as **Late** (after shift start + grace). Early leavers show **Early out**.
3. A punch is wrong or missed? **Principal only:** *Add manual punch* or *Correct* on the raw punch list. A written reason is required.
4. Someone is on approved leave? **Rules & devices → Approve a leave** so the day is not counted as an absence.

The system counts absences up to **yesterday**, so today's fines appear tomorrow.

## Part 6. Month-end routine

1. **Monthly attendance** → pick the month and look for surprises.
2. **Fee challans** → *Calculate challans*. Principal can *Adjust* an amount (e.g. waive a fine; reason required). Print with *Print*.
3. As payments arrive: *Mark paid* (this locks the challan). Calculating again never changes paid challans.
4. **Payroll** → *Calculate payroll*. Fix exceptions with *Adjust* (negative = extra deduction, positive = bonus).
5. **Principal approves:** *Approve month*, then type YES. Approved payroll is locked.
6. **Broadcasts** → send notices to everyone, students, staff or hostel residents.

The server also calculates challans and payroll drafts automatically every night at 23:30. Paid and approved rows are never touched.

## Part 7. Student results

1. **Results & reports → Upload result report** (principal or faculty).
2. Pick the student, enter title, term and percentage (the grade is calculated), optionally attach a PDF, JPG or PNG up to 10 MB.
3. The student signs in with their roll number and sees it under **My result reports**. Students can open only their own files.
4. Mistake? *Edit* (reason recorded). Only the principal can delete a result.

## Part 8. Student accounts

- Lost password: **Students → Reset password**; give the new one-time password to the student.
- Left the college: **Deactivate**. The login is switched off, the history stays.

---

## Part 9. Backups (very important)

1. Make the script runnable once: `chmod +x /opt/pnc/scripts/backup.sh`.
2. Schedule it: `sudo crontab -e` and add
   `0 2 * * * DATABASE_URL="postgres://pnc:YOURPASS@localhost:5432/pnc" BACKUP_DIR=/var/backups/pnc /opt/pnc/scripts/backup.sh >> /var/log/pnc-backup.log 2>&1`
   (The compose file does not publish the database port; to let the host reach it, add `ports: ["127.0.0.1:5432:5432"]` under `db`.)
3. It keeps 7 days of daily files and 30 days of Sunday copies.
4. **Copy backups off the server** weekly (another computer, or cloud storage). A backup on the same server is not enough. Also back up the `uploads` Docker volume (result files).
5. **Test a restore every quarter** on a spare machine: `gunzip -c pnc_2026-12-20.sql.gz | psql "$DATABASE_URL"`.

## Part 10. Updates and monitoring

- Update the app: replace the code files, then `docker compose up -d --build` and `docker compose run --rm api npm run migrate` (safe to repeat).
- Logs: `docker compose logs -f api`.
- Update the server monthly: `sudo apt update && sudo apt upgrade`.
- Review **Audit trail** weekly: look for unexpected fee adjustments, punch corrections and rule changes.

## Part 11. Security checklist

- [ ] HTTPS works and `COOKIE_SECURE=true`
- [ ] `ADMIN_PASS` removed from `.env`; `.env` is readable only by you (`chmod 600 .env`)
- [ ] Only ports 80, 443 (and 8081 if using Option A) are open on the firewall; port 5432 is closed
- [ ] Every staff member has their own login; nobody shares the principal account
- [ ] Backups copied off the server and a restore tested
- [ ] Old staff logins disabled (User accounts → Disable)

## Part 12. Troubleshooting

| Problem | Check |
|---|---|
| Machine punches don't appear | Is it registered (serial exact)? *Last seen* empty = it cannot reach port 8081 (firewall, address). Try Option B. |
| Everyone shows absent | No punches that month yet, or the machine's date is wrong. |
| Times are off by hours | Machine clock/timezone. |
| "Bad device key" in the bridge | `DEVICE_KEY` differs between server and bridge `.env`. |
| Can't sign in | Principal: *User accounts → Reset password*. If locked out completely, run `docker compose run --rm -e ADMIN_USER=newname -e ADMIN_PASS=... api npm run seed`. |
| Student sees nothing | Results are only visible after upload; check *Results & reports*. |
| After a rule change numbers look old | Press *Calculate challans / payroll* again. |

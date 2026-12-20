# Prime College of Nursing ERP (backend + web app)
Node.js + PostgreSQL. See **ADMIN_GUIDE.md** for setup and daily management.
Quick start (local test): `cp .env.example .env`, edit it, `npm install`, `npm run migrate`, `npm run seed`, `npm start`, open http://localhost:3000.
API prefix `/api`. Biometric JSON push: `POST /api/biometric/push` (header `X-Device-Key`). Native ADMS: `/iclock/cdata`.

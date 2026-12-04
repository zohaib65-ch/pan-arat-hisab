# Hostinger Deployment & Configuration Guide (`pan-arat-hisab`)

## 1. Prerequisites
- **Node.js 20+** (Hostinger Cloud / VPS / Node.js Web App)
- **MongoDB** database (MongoDB Atlas M0/Dedicated or self-hosted MongoDB on Hostinger VPS)

## 2. Environment Variables (`.env`)
Create a `.env` file in the project root (based on `.env.example`):

```env
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster-url>/toka_hisab_erp?retryWrites=true&w=majority
MONGODB_DB_NAME=toka_hisab_erp
SESSION_SECRET=<64-char-random-hex-secret>
NODE_ENV=production
PORT=3000
```

> **Tip**: Generate `SESSION_SECRET` with:
> `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

## 3. Build & Start Commands (Hostinger Node.js Hosting)
1. Install dependencies:
   ```bash
   npm ci
   ```
2. Build production bundle:
   ```bash
   npm run build
   ```
3. Start production server:
   ```bash
   npm run start
   ```

## 4. VPS Process Manager (PM2) — Optional for Hostinger VPS
```bash
npm install -g pm2
pm2 start npm --name "pan-arat-hisab" -- start
pm2 save
pm2 startup
```

## 5. Seed Super Admin (Never Store Credentials in `.env`)
Run the interactive CLI seeder on the server (or use the First-Run Setup UI):
```bash
npm run seed:super-admin
```
Or pass flags directly in your terminal:
```bash
npm run seed:super-admin -- --username superadmin --password "YourStrongPassword" --name "Super Admin"
```

## 6. Health Check & Cloud Database Verification
Once deployed, verify:
- `GET /api/health` -> should return `{ ok: true, database: { provider: "mongodb", connected: true } }`
- `GET /api/auth/bootstrap-status` -> opens First-Run Super Admin setup on a fresh database.

## 6. Backup & Recovery
- Automated/on-demand tenant snapshots are stored in the MongoDB `backups` collection via `GET/POST /api/arots/:arotId/backup`.
- Users can also export/import full JSON backups from the **রিস্টোর ও ব্যাকআপ** module in the app.

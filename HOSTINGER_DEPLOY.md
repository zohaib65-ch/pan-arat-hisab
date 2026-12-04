# Hostinger Deployment & Configuration Guide (`pan-arat-hisab`)

## 1. Prerequisites
- **Node.js 20+** (Hostinger Cloud / VPS / Node.js Web App)
- **MongoDB** database (MongoDB Atlas M0/Dedicated or self-hosted MongoDB on Hostinger VPS)

### Which Hostinger plan works
This is a Next.js app with API routes, realtime (Server-Sent Events) and a background backup scheduler,
so it needs a **long-running Node.js process**. It cannot run as static files.

| Hostinger plan | Works? | Notes |
|---|---|---|
| Premium Web Hosting | **No** (per Hostinger's current docs) | Node.js web apps are only offered on Business and Cloud plans. Upgrade needed. |
| Business Web Hosting | Yes (Node.js Web App) | Up to 5 Node.js apps. Check that long-lived connections (realtime) are not cut early. |
| Cloud Startup / Professional | Yes (Node.js Web App) | Recommended for 20-100 arots. |
| VPS (KVM 1/2) | Yes | Most control; run with PM2 (section 4). Best for 100 arots / 1,000 staff. |

### Hosting requirements / limits
- Run **exactly one** app instance (no cluster mode, no multiple PM2 instances). Realtime notifications and
  sync write ordering are kept in that process's memory.
- MongoDB should be **MongoDB Atlas** (replica set): sync writes then use transactions. A standalone
  MongoDB also works (writes fall back to non-transactional, still serialized per arot).
- The server's disk folder `.data/` (or `DATA_DIR`) must be writable; it keeps a cache and a second copy of backups.
- Set a strong `SESSION_SECRET` (32+ chars) — the app refuses logins in production without it.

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

## 7. Backup & Recovery
- **Automatic backups:** the server backs up every active arot every `AUTO_BACKUP_INTERVAL_HOURS` (default 24 h),
  skips arots with no changes, and keeps the last `AUTO_BACKUP_KEEP` (default 14) automatic backups per arot.
  Backups include all accounting data (kachi, customer, baki, cash, chalan, kotiyan, audit log).
- Backups are stored in the MongoDB `backups` collection and also copied to `.data/backups/` on the server disk.
- **Also enable MongoDB Atlas cloud backups** (Atlas → Backup) so a copy exists outside the app's own database.
- Manual backup / list / restore: `GET/POST /api/arots/:arotId/backup` (admin only; body `{ "action": "restore", "backupId": "..." }`).
- Users can also export/import full JSON backups from the **রিস্টোর ও ব্যাকআপ** module in the app.

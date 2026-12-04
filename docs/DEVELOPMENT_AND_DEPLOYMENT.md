# Development and Deployment

## Technologies and dependencies

From `package.json`:

| Package | Version | Use |
|---|---|---|
| `next` | 16.5.0 | Framework (App Router, API routes, Turbopack) |
| `react`, `react-dom` | 19.3.1 | UI |
| `mongodb` | ^7.10.0 | Database driver |
| `tailwindcss`, `@tailwindcss/turbopack` | 4.3.3 | Styling |
| `clsx`, `tailwind-merge` | — | Class-name helpers |
| `lucide-react` | — | Icons |
| `xlsx` | ^0.18.5 | Excel customer import |
| `typescript`, `eslint`, `eslint-config-next` | — | Type-checking and linting |

Requires **Node.js 20.9 or newer** (Next.js 16 minimum); it has been tested locally on Node 24.

> Next.js 16 has breaking changes compared with older versions. See `AGENTS.md` and
> `node_modules/next/dist/docs/` before changing framework-level code.

## Local development setup

```bash
git clone <repository-url>
cd pan-arat-hisab
npm ci
cp .env.example .env        # then edit .env
npm run dev                 # http://localhost:3000
```

- With `MONGODB_URI` empty, the server stores data as JSON files in `./.data/` (or `DATA_DIR`).
  This is fine for development but not for production.
- On a fresh database, the app opens a **first-run setup** screen to create the platform super admin and
  the first arot admin. Alternatively run `npm run seed:super-admin`.

## Environment variables

See `.env.example`. Never commit `.env`.

| Variable | Required | Default | Description |
|---|---|---|---|
| `MONGODB_URI` | Production: yes | empty (JSON file mode) | MongoDB connection string |
| `MONGODB_DB_NAME` | No | `toka_hisab_erp` | Database name |
| `SESSION_SECRET` | Production: yes | — | 32+ character random secret for signing session tokens |
| `PORT` | No | `3000` | Server port |
| `NODE_ENV` | — | — | `production` on the server |
| `AUTO_BACKUP_INTERVAL_HOURS` | No | `24` | Hours between automatic backups per arot (`0` = off) |
| `AUTO_BACKUP_KEEP` | No | `14` | Automatic backups kept per arot |
| `AUTO_BACKUP_CHECK_MINUTES` | No | `30` | How often the scheduler checks |
| `DATA_DIR` | No | `./.data` | Local folder for registry cache and backup copies |

Example (placeholders only):

```env
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster-host>/<database>?retryWrites=true&w=majority
MONGODB_DB_NAME=toka_hisab_erp
SESSION_SECRET=<generate-a-random-64-char-hex-string>
NODE_ENV=production
PORT=3000
```

Generate a secret with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## MongoDB configuration

- **Recommended: MongoDB Atlas.** It is a replica set, so sync writes use transactions.
- In Atlas: create a database user with read/write on the app database, and allow the server's IP in Network Access.
- Indexes and the record validator are created automatically on first connection.
- Enable **Atlas Backup** for an off-site copy.
- Check after starting: `GET /api/health` should report `provider: "mongodb"` and `connected: true`.

**Status:** tested only against a **local** MongoDB replica set. The production Atlas cluster has not yet been
connected or tested, because the credentials are pending from the client.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Development server (hot reload) |
| `npm run build` | Production build |
| `npm run start` | Start the production server (after build) |
| `npm run lint` | ESLint |
| `npx tsc --noEmit` | TypeScript type-check |
| `npm run test:integration` | Integration test: starts a production server on port 3105 and tests health, bootstrap, login, isolation, permissions, accounting save/read, sync idempotency, backup/restore. Run `npm run build` first. |
| `npm run seed:super-admin` | Create the platform super admin from the command line |

> **Caution:** `test:integration` temporarily rewrites `.data/auth-registry.json` and removes test arot files
> in `.data/` (it restores the registry afterwards). Run it only in a development copy, never on a server with
> real data. It uses MongoDB if `MONGODB_URI` is set, so leave it empty or point it at a test database.

## Hosting requirements and Hostinger

The app needs a **persistent Node.js process**: API routes, SSE realtime, the backup scheduler and a
writable disk folder. Static hosting and serverless platforms are not suitable.

| Hostinger plan | Suitable? | Notes |
|---|---|---|
| Premium Web Hosting | **No** | Hostinger's current documentation lists Node.js apps only on Business and Cloud plans. |
| Business Web Hosting | Yes (Node.js Web App) | Check memory limits and that long-lived SSE connections are allowed. |
| Cloud Startup / Professional | Yes | Suitable for the initial 20 arots. |
| VPS | Yes | Recommended for about 100 arots / 1,000 staff; most control (PM2, Nginx). |

**Requirements and limits**
- Run **exactly one instance** (no cluster mode or multiple PM2 instances). Realtime and the per-arot write lock are in memory.
- `.data/` (or `DATA_DIR`) must be writable and persistent.
- A strong `SESSION_SECRET` is required.
- HTTPS (SSL) on the domain.
- Measured locally: about 570 MB memory during a 100-arot / 1,000-staff load test. Check the plan's memory limit.

## Production deployment steps

> **Status:** not deployed yet. Needs the client's hosting plan (not Premium), hosting access, MongoDB Atlas
> credentials, domain/DNS, and approval.

1. Create the MongoDB Atlas cluster, database user and IP access; enable Atlas Backup.
2. Create the Node.js app (Hostinger Business/Cloud) or prepare the VPS (Node 20.9+, PM2, Nginx reverse proxy).
3. Upload the code (Git or file upload). Do not upload `.env` or `.data/` from a development machine.
4. Create `.env` on the server with the production values (see above).
5. Install and build:
   ```bash
   npm ci
   npm run build
   ```
6. Start one instance:
   ```bash
   npm run start
   # VPS with PM2:
   pm2 start npm --name "pan-arat-hisab" -- start
   pm2 save && pm2 startup
   ```
7. Point the domain to the app and enable SSL.
8. Verify `GET /api/health` (MongoDB connected), then open the site and complete first-run setup
   (or run `npm run seed:super-admin`).
9. Log in on each existing device so its local data is uploaded (automatic migration), then confirm the data on another device.
10. Confirm an automatic backup appears (`GET /api/arots/<arotId>/backup` as admin).

More Hostinger-specific notes are in `HOSTINGER_DEPLOY.md` in the project root.

## Security considerations

- Never commit `.env`, real credentials or `.data/`. `.data/` is in `.gitignore`.
- An older user registry file (`.data/auth-registry.json`) exists in **git history**. Change all passwords
  before go-live, or remove it from history with the owner's approval.
- Use a unique, strong `SESSION_SECRET` per environment; changing it logs everyone out.
- Restrict Atlas network access to the server IP; use a database user with only the needed rights.
- Always serve over HTTPS.
- Accounts lock temporarily after repeated wrong passwords.

## Backup considerations

- Automatic backups run inside the app process, so they only run while the server is running.
- App backups are stored in the same MongoDB database, plus a disk copy. **Enable Atlas Backup** as the off-site copy.
- Server restore is available through the API (`POST /api/arots/<arotId>/backup` with
  `{ "action": "restore", "backupId": "<id>" }`); there is no UI for it yet.
- Test a restore after deployment, before real use.

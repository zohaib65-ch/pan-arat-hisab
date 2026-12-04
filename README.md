# Amar Arot — Toka Hisab

Bengali accounting system for paan (betel leaf) wholesale **arots**. Staff record daily sales (toka) on
phones or PCs, and the app builds the daily ledger, supplier chalans, customer dues and cash book. One
installation serves many arots, with each arot's data kept separate.

## Main features

- Toka / Kachi sales entry with automatic totals
- Customer directory with Excel/CSV import
- Kotiyan (daily ledger), Chalan, Dag Somosti, Baki (dues) and Cash modules, with printable views
- Admin and Staff roles with a per-module permission matrix; platform super admin for managing arots
- Works offline (IndexedDB) and auto-syncs to the server when online
- Real-time updates between devices, including the admin's live dashboard
- Conflict merge and duplicate prevention for accounting records
- Audit log, deleted-item restore, local backups, automatic server backups

## Technology stack

Next.js 16 (App Router, API routes) · React 19 · TypeScript · Tailwind CSS v4 · Node.js · MongoDB
(driver v7) · IndexedDB · Server-Sent Events

## Getting started

Requirements: Node.js 20.9+ and npm. MongoDB is optional for local development.

```bash
npm ci
cp .env.example .env   # fill in values; leave MONGODB_URI empty to use local JSON files in ./.data
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). On a new database, the first-run setup screen
creates the super admin and the first arot admin.

Other commands:

```bash
npm run build && npm run start   # production build and server
npm run lint                     # ESLint
npx tsc --noEmit                 # type-check
npm run test:integration         # integration test (run a build first; use a dev copy only)
npm run seed:super-admin         # create the super admin from the command line
```

## Project status

The features above are implemented and tested locally (local JSON storage and a local MongoDB replica set).
**Still pending:** production MongoDB Atlas credentials, a supported hosting plan with access
(Hostinger Premium does not support Node.js apps; Business, Cloud or VPS is needed), domain/DNS setup,
and live deployment.

## Documentation

- [Project Overview](docs/PROJECT_OVERVIEW.md): purpose, features, roles, modules, status
- [Project Structure](docs/PROJECT_STRUCTURE.md): folders, files, and where each concern lives
- [System Architecture](docs/SYSTEM_ARCHITECTURE.md): frontend/backend, MongoDB, auth, sync, realtime, backups
- [Development and Deployment](docs/DEVELOPMENT_AND_DEPLOYMENT.md): setup, environment variables, commands, Hostinger, security

See also [HOSTINGER_DEPLOY.md](HOSTINGER_DEPLOY.md) for Hostinger-specific notes.

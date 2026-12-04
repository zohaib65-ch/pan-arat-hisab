# System Architecture

## Overview

Amar Arot is one **Next.js application** that contains both the frontend and the backend. It runs as a
single long-running **Node.js process** (`next start`).

- The **browser app** keeps a full working copy of the arot's data in IndexedDB. Every screen reads and
  writes that local copy, so the app stays fast and keeps working offline.
- The **server** (Next.js API routes) is the shared source of truth. It authenticates users, enforces
  arot isolation and permissions, stores synced records in MongoDB, pushes realtime notifications and makes backups.

```mermaid
flowchart LR
  subgraph Browser["Browser (each device)"]
    UI["React views + module managers"]
    SS["storageService<br/>(accounting logic)"]
    IDB[("IndexedDB<br/>+ LocalStorage mirror")]
    CS["cloudStateSync<br/>(push / pull / merge)"]
    RT["syncService<br/>(SSE client)"]
    UI --> SS --> IDB
    SS --> CS
    RT -->|"sync_update"| CS
  end

  subgraph Server["Next.js server (single Node.js process)"]
    AUTH["/api/auth/*<br/>authStore + rate limit"]
    STATE["/api/arots/:id/state<br/>cloudStateStore"]
    SSE["/api/arots/:id/sync/stream"]
    BK["/api/arots/:id/backup<br/>+ autoBackup scheduler"]
    BUS["In-memory event bus<br/>(syncStore)"]
    STATE --> BUS --> SSE
  end

  DB[("MongoDB<br/>(Atlas in production)")]
  DISK[(".data/ folder<br/>cache + backup copies")]

  CS <-->|"HTTPS JSON + Bearer token"| STATE
  RT <-->|"SSE"| SSE
  UI -->|"login"| AUTH
  AUTH --> DB
  STATE --> DB
  BK --> DB
  BK --> DISK
  AUTH --> DISK
```

## Frontend

- `app/page.tsx` renders `src/components/TokaHisabApp.tsx`, which renders every module view.
  `src/main.ts` then starts the app: it checks login (`initAuthGate`), loads local data and starts sync.
- The screen logic lives in "manager" modules (`src/components/*/…Manager.ts`), which call
  `storageService` for all data reads and writes.
- `storageService` holds the data in memory, persists it to IndexedDB through `indexedDbService`, writes the
  audit log, and checks permissions in the UI (`canPerformAction`).
- Accounting formulas are in `src/utils/calculations.ts`.

## Backend and API communication

- Backend code is in Next.js route handlers under `app/api/`, which use the helpers in `src/server/`.
- The browser sends JSON over HTTPS with an `Authorization: Bearer <token>` header.
- Every arot route first calls `authenticateRequest`, then `requireArotTenantAccess`, and (for module data)
  `requireModulePermission`, all in `src/server/apiAuth.ts`.
- `GET /api/health` reports whether MongoDB is configured and connected.

## MongoDB integration

- Turned on by setting `MONGODB_URI` (and optionally `MONGODB_DB_NAME`, default `toka_hisab_erp`).
  Without it, the server uses JSON files in `.data/`. That is meant for local development only.
- Connection and indexes: `src/server/mongodb.ts` (pool size 20; indexes are created automatically).
- Collections:

| Collection | Contents |
|---|---|
| `arots` | Arot accounts |
| `users` | Users (password hashes, role, permissions, staff scope) |
| `sessions` | Login sessions (12-hour lifetime) |
| `audit_logs` | Security / admin audit log |
| `arot_state_records` | Synced accounting records: `{arotId, section, rid, json, deleted, rev, updatedAt, updatedBy}` |
| `arot_state_counters` | Revision counter per arot |
| `sync_events` | Event-queue sync log (unique idempotency key per arot) |
| `arot_module_data` | Per-module data used by `/data/[moduleId]` |
| `backups` | Server backups (compressed snapshots) |

- `arot_state_records` has a `$jsonSchema` validator: valid `arotId`, known section, `rev ≥ 1`, and
  either `json` present or `deleted: true`.
- Sync writes (revision counter plus records) run in a **MongoDB transaction** when the database is a replica
  set, which Atlas always is. On a standalone MongoDB they fall back to non-transactional writes, which are
  still serialized per arot.

## Authentication and role-based permissions

- Passwords are hashed with Node `crypto.scrypt`. Login verifies asynchronously.
- Sessions are **HMAC-SHA256 signed tokens** (`SESSION_SECRET`) backed by a session record (12 h).
  In production the server refuses to issue sessions without a strong `SESSION_SECRET`.
- Login rate limit (`loginRateLimit.ts`): 5 wrong passwords per username in 15 minutes locks it for 15 minutes;
  there is also a per-IP limit.
- Roles: `platform_super_admin`, `arot_admin`, `moderator`, `staff`.
- Each user has a **permission matrix**: 10 modules (dashboard, toka, kachi, customer, chalan, kotiyan,
  dag_somosti, baki, cash, restore) × 7 actions (view, create, edit, delete, print, restore, manage).
  Defaults are in `src/types/auth.ts`, and the admin edits them in the Users module.
- **Staff scope**: staff see only their own kachis unless `canViewAllStaff` is set or names are allowed.
  The server enforces this when sending data (`filterKachiForUser` in `cloudStateStore.ts`) and rejects
  staff writes to kachis they don't own.
- Special rules on the server, for example: staff cannot do Kotiyan → Baki transfers, staff cannot query
  other staff's dashboard data, and super-admin inspection mode is read-only.

## Multi-arot data isolation

- Every stored record carries an `arotId`, and every API path includes `/arots/:arotId/`.
- `requireArotTenantAccess` allows only users of that arot, or the platform super admin when entering an
  arot. Anything else gets **403**, for both reads and writes.
- In the browser, data is stored per arot, so logging into another arot does not show the first arot's data.

## Offline / online synchronization

Implemented in `src/services/sync/cloudStateSync.ts` (client), `src/server/cloudStateStore.ts` (server)
and `src/lib/cloudSyncShared.ts` (shared rules).

- Data is split into **sections**: kachis, customers, dueLedgers, cashReceipts, cashExpenses, auditLogs,
  kotiyanBakiPostings, chalanDeductions, chalanSupplierInfo, chalanWorkingRows, chalanNumbers, meta.
  Each record has an id.
- **Push:** after a local save (debounced), records whose content hash changed are sent to
  `POST /api/arots/:id/state` with the server revision they were based on (`baseRev`).
- **Pull:** on start, on a realtime notification, when the browser comes back online, and every minute, the
  device fetches records changed since its last revision.
- **Conflicts:** if the server copy changed in the meantime, the server answers `conflict` with its copy.
  The device merges (rows, due entries and payments are combined by id; other fields come from the newer
  version) and pushes again, so neither device's entries are silently dropped.
- **Duplicates:** records are keyed by id (`arotId + section + id`), so the same entry pushed twice is
  stored once. The older event-queue sync (`/sync`) uses unique idempotency keys.
- **Deletes:** financial records are soft-deleted (voided/flagged), so a delete syncs like any other change
  and can be restored.
- **Offline:** everything is saved locally first; changed records are detected and pushed when the connection returns.
- **First-time migration:** on a device's first sync, existing IndexedDB/LocalStorage data is uploaded.
  Built-in sample data is not uploaded.

## Real-time admin dashboard updates

- After a successful push, the server publishes an event on an **in-memory event bus** (`syncStore.ts`).
- Each open browser keeps an SSE connection to `GET /api/arots/:id/sync/stream`. On a `sync_update`
  event it pulls the changes right away, and the dashboard and other open screens re-render from the
  updated local data.
- Because the event bus and the per-arot write lock are in memory, the app must run as **one instance**.

## Backup and restore

| Type | Where | How |
|---|---|---|
| Automatic server backup | `src/server/autoBackup.ts`, started from `instrumentation.ts` | Every `AUTO_BACKUP_INTERVAL_HOURS` (default 24) per active arot; skipped if nothing changed; keeps the last `AUTO_BACKUP_KEEP` (default 14). |
| Manual server backup | `POST /api/arots/:id/backup` `{action:"create"}` | Admin / super admin only. Manual backups are never pruned automatically. |
| Server restore | `POST /api/arots/:id/backup` `{action:"restore", backupId}` | Restores the arot's synced data; connected devices receive the change through sync. |
| Local browser backup | Restore module (`restoreManager.ts`, `storageService`) | Verified snapshot in IndexedDB; export/import JSON; "merge" or "replace" import. A safety snapshot is taken before every import. |
| Deleted-item restore | Restore module | Restores soft-deleted rows, kachis, receipts, expenses, dues and payments. |

Server backups contain all synced accounting sections and are stored compressed in the MongoDB `backups`
collection, with a copy in `.data/backups/`. There is currently **no screen** for server backups; they are
used through the API. In production, MongoDB Atlas backups should also be enabled, because the app's own
backups live in the same database.

## Known constraints

- Single app instance only (in-memory realtime bus and write lock).
- Not suitable for serverless hosting: the scheduler, SSE and the local data folder need a persistent Node process.
- The older event-queue sync (`/sync`) still runs alongside the main state sync.

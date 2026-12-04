/**
 * Server-side store for cloud state sync (see src/lib/cloudSyncShared.ts).
 *
 * MongoDB (when MONGODB_URI is set):
 *   arot_state_records  { arotId, section, rid, json, deleted, rev, updatedAt, updatedBy }
 *   arot_state_counters { arotId, rev }
 * Otherwise a JSON file per arot in .data/arot-state/<arotId>.json (single-process dev/local mode).
 *
 * Conflict rule: a push carries the rev the device last saw (baseRev). If the server copy has
 * moved on, the push is answered with 'conflict' + the server copy; the device merges and retries.
 */
import fs from 'node:fs';
import path from 'node:path';
import { authStore } from './authStore';
import { ensureSubdir, resolveWritableDataRoot, writeJsonFileAtomic } from './dataDir';
import type { ClientSession, Db, MongoClient } from 'mongodb';
import { getMongoDb, isMongoConfigured } from './mongodb';
import { publishArotSyncEvent } from './syncStore';
import {
  ADMIN_ONLY_META,
  CLOUD_SECTIONS,
  META_MODULES,
  isValidRecordId,
  isValidSection,
  recordKey,
  type CloudPushItem,
  type CloudPushResult,
  type CloudRecord,
} from '../lib/cloudSyncShared';
import type { ArotUserPublic, ModuleId, PermissionAction } from '../types/auth';

interface StoredRecord {
  section: string;
  rid: string;
  json?: string;
  deleted?: boolean;
  rev: number;
  updatedAt: string;
  updatedBy: string;
}

interface LocalStateFile {
  rev: number;
  records: Record<string, StoredRecord>;
}

const MAX_JSON_BYTES = 4 * 1024 * 1024;
const PULL_PAGE = 400;

const globalForState = globalThis as typeof globalThis & {
  __tokaHisabStateCache?: Map<string, LocalStateFile>;
  __tokaHisabStateLocks?: Map<string, Promise<unknown>>;
  __tokaHisabStateIndexes?: Promise<void> | null;
};
const fileCache: Map<string, LocalStateFile> = (globalForState.__tokaHisabStateCache ??= new Map());
const locks: Map<string, Promise<unknown>> = (globalForState.__tokaHisabStateLocks ??= new Map());

let stateDir: string | null = null;
function getStateDir(): string {
  if (!stateDir) stateDir = ensureSubdir(resolveWritableDataRoot(), 'arot-state');
  return stateDir;
}

function stateFile(arotId: string): string | null {
  if (!/^[a-zA-Z0-9_-]{3,48}$/.test(arotId)) return null;
  const dir = getStateDir();
  const fp = path.resolve(dir, `state_${arotId}.json`);
  return fp.startsWith(dir + path.sep) ? fp : null;
}

function loadLocal(arotId: string): LocalStateFile {
  const cached = fileCache.get(arotId);
  if (cached) return cached;
  const fp = stateFile(arotId);
  let data: LocalStateFile = { rev: 0, records: {} };
  if (fp && fs.existsSync(/*turbopackIgnore: true*/ fp)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ fp, 'utf8'));
      if (parsed && typeof parsed.rev === 'number' && parsed.records) data = parsed;
    } catch {
      // corrupt file -> start empty (backups exist separately)
    }
  }
  fileCache.set(arotId, data);
  return data;
}

function saveLocal(arotId: string, data: LocalStateFile): void {
  const fp = stateFile(arotId);
  if (fp) writeJsonFileAtomic(fp, JSON.stringify(data));
}

/** Serialize all writes per arot (rev ordering + conflict checks stay correct). */
async function withArotLock<T>(arotId: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(arotId) || Promise.resolve();
  const run = prev.then(fn, fn);
  const tail = run.catch(() => undefined);
  locks.set(arotId, tail);
  try {
    return await run;
  } finally {
    if (locks.get(arotId) === tail) locks.delete(arotId);
  }
}

/** Server-side schema check: every stored record must carry tenant, section, id, rev and either json or a delete mark. */
const RECORD_VALIDATOR = {
  $jsonSchema: {
    bsonType: 'object',
    required: ['arotId', 'section', 'rid', 'rev', 'updatedAt', 'updatedBy'],
    properties: {
      arotId: { bsonType: 'string', pattern: '^[a-zA-Z0-9_-]{3,48}$' },
      section: { enum: Object.keys(CLOUD_SECTIONS) },
      rid: { bsonType: 'string', minLength: 1, maxLength: 200 },
      rev: { bsonType: ['int', 'long', 'double'], minimum: 1 },
      json: { bsonType: 'string' },
      deleted: { bsonType: 'bool' },
      updatedAt: { bsonType: 'string' },
      updatedBy: { bsonType: 'string' },
    },
    anyOf: [{ required: ['json'] }, { properties: { deleted: { enum: [true] } }, required: ['deleted'] }],
  },
};

async function ensureRecordValidator(db: Db): Promise<void> {
  try {
    const exists = await db.listCollections({ name: 'arot_state_records' }, { nameOnly: true }).hasNext();
    if (exists) await db.command({ collMod: 'arot_state_records', validator: RECORD_VALIDATOR, validationLevel: 'strict' });
    else await db.createCollection('arot_state_records', { validator: RECORD_VALIDATOR, validationLevel: 'strict' });
  } catch (err) {
    // Some managed tiers restrict collMod; the API layer validates too, so keep running.
    console.warn('[cloudState] validator warning', err);
  }
}

/** Runs fn inside a transaction when the deployment supports it (Atlas / replica set); standalone falls back. */
let transactionsSupported: boolean | null = null;
async function withMongoTransaction<T>(db: Db, fn: (session: ClientSession | undefined) => Promise<T>): Promise<T> {
  if (transactionsSupported === false) return fn(undefined);
  const client = (db as unknown as { client: MongoClient }).client;
  const session = client.startSession();
  try {
    let result: T | undefined;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    transactionsSupported = true;
    return result as T;
  } catch (err: any) {
    // 20 = IllegalOperation ("Transaction numbers are only allowed on a replica set member or mongos")
    if (transactionsSupported === null && (err?.code === 20 || /replica set|Transaction numbers/i.test(String(err?.message)))) {
      transactionsSupported = false;
      return fn(undefined);
    }
    throw err;
  } finally {
    await session.endSession();
  }
}

async function mongo() {
  if (!isMongoConfigured()) return null;
  const db = await getMongoDb();
  if (!db) return null;
  globalForState.__tokaHisabStateIndexes ??= ensureRecordValidator(db).then(() => Promise.all([
    db.collection('arot_state_records').createIndex({ arotId: 1, section: 1, rid: 1 }, { unique: true }),
    db.collection('arot_state_records').createIndex({ arotId: 1, rev: 1 }),
    db.collection('arot_state_counters').createIndex({ arotId: 1 }, { unique: true }),
  ]))
    .then(() => undefined)
    .catch((err) => {
      globalForState.__tokaHisabStateIndexes = null;
      console.warn('[cloudState] index warning', err);
    });
  await globalForState.__tokaHisabStateIndexes;
  return db;
}

// ---------------------------------------------------------------------------
// storage primitives
// ---------------------------------------------------------------------------
async function getRecord(arotId: string, section: string, rid: string): Promise<StoredRecord | null> {
  const db = await mongo();
  if (db) {
    const doc = await db
      .collection('arot_state_records')
      .findOne({ arotId, section, rid }, { projection: { _id: 0, arotId: 0 } });
    return (doc as unknown as StoredRecord) || null;
  }
  return loadLocal(arotId).records[recordKey(section, rid)] || null;
}

async function getCurrentRev(arotId: string): Promise<number> {
  const db = await mongo();
  if (db) {
    const doc = await db.collection('arot_state_counters').findOne({ arotId });
    return typeof doc?.rev === 'number' ? doc.rev : 0;
  }
  return loadLocal(arotId).rev;
}

/** Writes records with fresh revs. Caller holds the arot lock. */
async function writeRecords(arotId: string, recs: Array<Omit<StoredRecord, 'rev'>>): Promise<StoredRecord[]> {
  if (recs.length === 0) return [];
  const db = await mongo();
  if (db) {
    // Counter bump + record writes commit together (no half-applied batch if the process dies mid-write).
    return withMongoTransaction(db, async (session) => {
      const counter = await db
        .collection('arot_state_counters')
        .findOneAndUpdate({ arotId }, { $inc: { rev: recs.length } }, { upsert: true, returnDocument: 'after', session });
      const endRev = (counter as any)?.rev ?? (counter as any)?.value?.rev;
      let rev = Number(endRev) - recs.length;
      const out = recs.map((r) => ({ ...r, rev: ++rev }));
      await db.collection('arot_state_records').bulkWrite(
        out.map((r) => ({
          updateOne: {
            filter: { arotId, section: r.section, rid: r.rid },
            update: r.deleted ? { $set: { arotId, ...r }, $unset: { json: '' } } : { $set: { arotId, ...r }, $unset: { deleted: '' } },
            upsert: true,
          },
        })),
        { ordered: true, session }
      );
      return out;
    });
  }
  const data = loadLocal(arotId);
  const out = recs.map((r) => ({ ...r, rev: ++data.rev }));
  for (const r of out) data.records[recordKey(r.section, r.rid)] = r;
  saveLocal(arotId, data);
  return out;
}

// ---------------------------------------------------------------------------
// permissions & per-user visibility
// ---------------------------------------------------------------------------
function moduleFor(section: string, rid: string): ModuleId {
  if (section === 'meta') return META_MODULES[rid] || 'dashboard';
  return CLOUD_SECTIONS[section].module;
}

function can(user: ArotUserPublic, readOnly: boolean, mod: ModuleId, action: PermissionAction): boolean {
  return authStore.checkUserPermission(user, mod, action, readOnly);
}

function isAdmin(user: ArotUserPublic): boolean {
  return user.role === 'arot_admin' || user.role === 'platform_super_admin';
}

type Obj = Record<string, any>;

/** What a restricted (staff / limited moderator) user may see of a kachi: own kachi or own rows. */
function filterKachiForUser(user: ArotUserPublic, kachi: Obj): Obj | null {
  const ownsKachi = authStore.canUserAccessOwnedRecord(user, kachi);
  if (!Array.isArray(kachi.rows)) return ownsKachi ? kachi : null;
  const rows = kachi.rows.filter((r: Obj) => r && typeof r === 'object' && authStore.canUserAccessOwnedRecord(user, r, kachi));
  if (!ownsKachi && rows.length === 0) return null;
  return { ...kachi, rows };
}

async function kachiVisibleTo(arotId: string, user: ArotUserPublic, kachiId: string): Promise<boolean> {
  const rec = await getRecord(arotId, 'kachis', kachiId);
  if (!rec || rec.deleted || !rec.json) return true; // unknown kachi: module permission decides
  try {
    return filterKachiForUser(user, JSON.parse(rec.json)) !== null;
  } catch {
    return false;
  }
}

/** Returns the JSON the user may see, or null if the record is hidden from them. */
async function visibleJson(arotId: string, user: ArotUserPublic, rec: StoredRecord): Promise<string | null | undefined> {
  if (rec.deleted || !rec.json) return undefined;
  const def = CLOUD_SECTIONS[rec.section];
  if (!def || !authStore.isOwnershipRestrictedUser(user) || !def.owned) return rec.json;
  if (def.owned === 'kachi') {
    const filtered = filterKachiForUser(user, JSON.parse(rec.json));
    return filtered ? JSON.stringify(filtered) : null;
  }
  if (def.owned === 'byKachiKey') {
    return (await kachiVisibleTo(arotId, user, rec.rid)) ? rec.json : null;
  }
  if (def.owned === 'auditActor') {
    const log = JSON.parse(rec.json) as Obj;
    return log.userId === user.userId ? rec.json : null;
  }
  return rec.json;
}

/** Applies a restricted user's version of a kachi onto the full server copy (keeps other staff's rows). */
function mergeRestrictedKachi(user: ArotUserPublic, existing: Obj, incoming: Obj): Obj {
  const ownsKachi = authStore.canUserAccessOwnedRecord(user, existing);
  const base: Obj = ownsKachi ? { ...existing, ...incoming } : { ...existing };
  const existingRows: Obj[] = Array.isArray(existing.rows) ? existing.rows : [];
  const incomingRows: Obj[] = Array.isArray(incoming.rows) ? incoming.rows : [];
  const incomingById = new Map(incomingRows.filter((r) => r && r.id).map((r) => [r.id, r]));
  const rows: Obj[] = [];
  for (const row of existingRows) {
    const mine = authStore.canUserAccessOwnedRecord(user, row, existing);
    if (!mine) {
      rows.push(row);
      continue;
    }
    const next = incomingById.get(row.id);
    if (next) rows.push(next); // own row updated (rows removed by the owner are dropped)
    incomingById.delete(row.id);
  }
  for (const row of incomingById.values()) {
    const exists = existingRows.some((r) => r.id === row.id);
    if (!exists && authStore.canUserAccessOwnedRecord(user, row, base)) rows.push(row);
  }
  base.rows = rows;
  return base;
}

// ---------------------------------------------------------------------------
// public API
// ---------------------------------------------------------------------------
export async function pullCloudState(
  arotId: string,
  user: ArotUserPublic,
  sinceRev: number
): Promise<{ rev: number; records: CloudRecord[]; hasMore: boolean }> {
  let stored: StoredRecord[];
  const db = await mongo();
  if (db) {
    stored = (await db
      .collection('arot_state_records')
      .find({ arotId, rev: { $gt: sinceRev } }, { projection: { _id: 0, arotId: 0 } })
      .sort({ rev: 1 })
      .limit(PULL_PAGE + 1)
      .toArray()) as unknown as StoredRecord[];
  } else {
    stored = Object.values(loadLocal(arotId).records)
      .filter((r) => r.rev > sinceRev)
      .sort((a, b) => a.rev - b.rev)
      .slice(0, PULL_PAGE + 1);
  }
  const hasMore = stored.length > PULL_PAGE;
  if (hasMore) stored = stored.slice(0, PULL_PAGE);

  const records: CloudRecord[] = [];
  for (const rec of stored) {
    if (!isValidSection(rec.section)) continue;
    if (!can(user, false, moduleFor(rec.section, rec.rid), 'view')) continue;
    const json = await visibleJson(arotId, user, rec);
    if (json === null) continue; // hidden from this user
    records.push(
      json === undefined
        ? { section: rec.section, id: rec.rid, deleted: true, rev: rec.rev }
        : { section: rec.section, id: rec.rid, json, rev: rec.rev }
    );
  }
  // Only advance the device's cursor to revs we actually read. (The counter can be ahead of
  // the records while a write is in flight; jumping to it could skip those records forever.)
  const rev = stored.length ? stored[stored.length - 1].rev : sinceRev;
  return { rev, records, hasMore };
}

export async function pushCloudState(
  arotId: string,
  user: ArotUserPublic,
  readOnly: boolean,
  items: CloudPushItem[]
): Promise<{ results: CloudPushResult[]; rev: number }> {
  return withArotLock(arotId, async () => {
    const results: CloudPushResult[] = [];
    const toWrite: Array<Omit<StoredRecord, 'rev'>> = [];
    const pendingIdx: number[] = [];
    const restricted = authStore.isOwnershipRestrictedUser(user);
    const now = new Date().toISOString();

    for (const item of items) {
      const section = String(item?.section || '');
      const id = item?.id;
      if (!isValidSection(section) || !isValidRecordId(id)) continue;
      const def = CLOUD_SECTIONS[section];
      const existing = await getRecord(arotId, section, id);
      const currentRev = existing?.rev || 0;
      const existingVisible = existing ? await visibleJson(arotId, user, existing) : undefined;
      const serverView = (): Pick<CloudPushResult, 'json' | 'deleted'> =>
        existingVisible ? { json: existingVisible } : { deleted: true };

      const deny = (error: string) =>
        results.push({ section, id, status: 'denied', rev: currentRev, error, ...serverView() });

      // --- permission ---
      const mod = moduleFor(section, id);
      const isDelete = Boolean(item.deleted);
      const exists = Boolean(existing && !existing.deleted);
      const action: PermissionAction = isDelete ? 'delete' : exists ? 'edit' : 'create';
      const allowed =
        (section === 'meta' && ADMIN_ONLY_META.has(id) ? isAdmin(user) && !readOnly : true) &&
        (can(user, readOnly, mod, action) ||
          (!isDelete && can(user, readOnly, mod, exists ? 'create' : 'edit')));
      if (!allowed) {
        deny(`অনুমতি নেই (${mod}:${action})`);
        continue;
      }
      if (restricted && existing && existingVisible === null) {
        deny('অন্য স্টাফের রেকর্ড পরিবর্তন করা যাবে না।');
        continue;
      }
      if (isDelete && def.appendOnly) {
        results.push({ section, id, status: 'ok', rev: currentRev, ...serverView() });
        continue;
      }

      // --- conflict check ---
      if ((Number(item.baseRev) || 0) !== currentRev) {
        results.push({ section, id, status: 'conflict', rev: currentRev, ...serverView() });
        continue;
      }

      // --- build stored value ---
      let json: string | undefined;
      if (!isDelete) {
        if (typeof item.json !== 'string' || item.json.length > MAX_JSON_BYTES) {
          deny('অবৈধ ডেটা');
          continue;
        }
        try {
          let value = JSON.parse(item.json);
          if (restricted && def.owned === 'kachi') {
            if (exists && existing?.json) {
              value = mergeRestrictedKachi(user, JSON.parse(existing.json), value);
            } else if (!authStore.canUserAccessOwnedRecord(user, value)) {
              deny('অন্য স্টাফের নামে কাঁচি তৈরি করা যাবে না।');
              continue;
            }
          }
          json = JSON.stringify(value);
        } catch {
          deny('অবৈধ JSON');
          continue;
        }
      } else if (restricted && def.owned === 'kachi') {
        deny('স্টাফ কাঁচি মুছতে পারবে না।');
        continue;
      }

      pendingIdx.push(results.length);
      results.push({ section, id, status: 'ok', rev: 0 });
      toWrite.push({
        section,
        rid: id,
        ...(isDelete ? { deleted: true } : { json }),
        updatedAt: now,
        updatedBy: user.userId,
      });
    }

    const written = await writeRecords(arotId, toWrite);
    for (let i = 0; i < written.length; i++) {
      const res = results[pendingIdx[i]];
      const w = written[i];
      res.rev = w.rev;
      const view = await visibleJson(arotId, user, w);
      if (view) res.json = view;
      else res.deleted = true;
    }

    const rev = await getCurrentRev(arotId);
    if (written.length > 0) {
      publishArotSyncEvent({
        arotId,
        seq: rev,
        updatedAt: now,
        actorUserId: user.userId,
        entityTypes: ['cloud_state', ...new Set(written.map((w) => w.section))],
        syncedCount: written.length,
      });
    }
    return { results, rev };
  });
}

/** Latest rev written for an arot (0 when it has no cloud data yet). */
export async function getCloudStateRev(arotId: string): Promise<number> {
  return getCurrentRev(arotId);
}

/** Full copy of an arot's cloud state (for server backups). */
export async function exportCloudState(arotId: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const db = await mongo();
  if (db) {
    const cursor = db
      .collection('arot_state_records')
      .find({ arotId, deleted: { $ne: true } }, { projection: { _id: 0, section: 1, rid: 1, json: 1 } });
    for await (const doc of cursor) out[recordKey(doc.section, doc.rid)] = doc.json;
    return out;
  }
  for (const rec of Object.values(loadLocal(arotId).records)) {
    if (!rec.deleted && rec.json) out[recordKey(rec.section, rec.rid)] = rec.json;
  }
  return out;
}

/** Restores a backup: every record in the snapshot is rewritten, records not in it are deleted. */
export async function restoreCloudState(arotId: string, snapshot: Record<string, string>, actorId: string): Promise<number> {
  return withArotLock(arotId, async () => {
    const now = new Date().toISOString();
    const current = await exportCloudState(arotId);
    const recs: Array<Omit<StoredRecord, 'rev'>> = [];
    for (const [key, json] of Object.entries(snapshot)) {
      const sep = key.indexOf('|');
      if (sep < 0 || typeof json !== 'string') continue;
      recs.push({ section: key.slice(0, sep), rid: key.slice(sep + 1), json, updatedAt: now, updatedBy: actorId });
    }
    for (const key of Object.keys(current)) {
      if (snapshot[key] !== undefined) continue;
      const sep = key.indexOf('|');
      recs.push({ section: key.slice(0, sep), rid: key.slice(sep + 1), deleted: true, updatedAt: now, updatedBy: actorId });
    }
    const written = await writeRecords(arotId, recs);
    if (written.length) {
      publishArotSyncEvent({
        arotId,
        seq: await getCurrentRev(arotId),
        updatedAt: now,
        actorUserId: actorId,
        entityTypes: ['cloud_state', 'restore'],
        syncedCount: written.length,
      });
    }
    return written.length;
  });
}

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { exportCloudState, getCloudStateRev, restoreCloudState } from './cloudStateStore';
import { authStore } from './authStore';
import { ensureSubdir, resolveWritableDataRoot, writeJsonFileAtomic } from './dataDir';
import { getMongoDb, isMongoConfigured } from './mongodb';
import type { ArotUserPublic } from '../types/auth';
import type { SyncQueueItem } from '../types/index';

export interface SyncEventNotification {
  arotId: string;
  seq: number;
  updatedAt: string;
  actorUserId: string;
  entityTypes: string[];
  syncedCount: number;
}

export interface BackupSnapshotRecord {
  backupId: string;
  arotId: string;
  label: string;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
  sizeBytes: number;
  moduleKeys: string[];
  /** true for backups made by the automatic scheduler (pruned by retention) */
  auto?: boolean;
  /** cloud-state rev at backup time (lets the scheduler skip arots with no changes) */
  stateRev?: number;
  recordCount?: number;
  bundle?: Record<string, unknown>;
}

const MAX_LOCAL_MANUAL_BACKUPS = 25;

type SyncListener = (event: SyncEventNotification) => void;

const globalForSync = globalThis as typeof globalThis & {
  __tokaHisabSyncListeners?: Map<string, Set<SyncListener>>;
  __tokaHisabArotSeq?: Map<string, number>;
};

const listenersMap: Map<string, Set<SyncListener>> = (globalForSync.__tokaHisabSyncListeners ??=
  new Map());
const seqMap: Map<string, number> = (globalForSync.__tokaHisabArotSeq ??= new Map());

const DATA_ROOT = resolveWritableDataRoot();
const SYNC_DIR = ensureSubdir(DATA_ROOT, 'sync-events');
const BACKUP_DIR = ensureSubdir(DATA_ROOT, 'backups');

function safeArotFile(dir: string, arotId: string, prefix: string): string | null {
  if (!/^[a-zA-Z0-9_-]{3,48}$/.test(arotId)) return null;
  const target = path.resolve(dir, `${prefix}${arotId}.json`);
  if (!target.startsWith(dir + path.sep)) return null;
  return target;
}

export function subscribeArotSyncEvents(arotId: string, listener: SyncListener): () => void {
  let set = listenersMap.get(arotId);
  if (!set) {
    set = new Set();
    listenersMap.set(arotId, set);
  }
  set.add(listener);
  return () => {
    set?.delete(listener);
    if (set && set.size === 0) {
      listenersMap.delete(arotId);
    }
  };
}

export function publishArotSyncEvent(event: SyncEventNotification): void {
  const set = listenersMap.get(event.arotId);
  if (!set) return;
  for (const listener of set) {
    try {
      listener(event);
    } catch {
      // ignore closed stream listeners
    }
  }
}

export function getLatestArotSeq(arotId: string): number {
  return seqMap.get(arotId) || 0;
}

interface LocalSyncLog {
  seq: number;
  processedKeys: string[];
}

function loadLocalSyncLog(arotId: string): LocalSyncLog {
  const fp = safeArotFile(SYNC_DIR, arotId, 'sync_');
  if (!fp || !fs.existsSync(fp)) return { seq: 0, processedKeys: [] };
  try {
    const parsed = JSON.parse(fs.readFileSync(fp, 'utf8')) as LocalSyncLog;
    return {
      seq: typeof parsed.seq === 'number' ? parsed.seq : 0,
      processedKeys: Array.isArray(parsed.processedKeys) ? parsed.processedKeys : [],
    };
  } catch {
    return { seq: 0, processedKeys: [] };
  }
}

function saveLocalSyncLog(arotId: string, log: LocalSyncLog): void {
  const fp = safeArotFile(SYNC_DIR, arotId, 'sync_');
  if (!fp) return;
  const trimmed: LocalSyncLog = {
    seq: log.seq,
    processedKeys: log.processedKeys.slice(-5000),
  };
  writeJsonFileAtomic(fp, JSON.stringify(trimmed));
}

export async function applySyncBatch(
  arotId: string,
  items: SyncQueueItem[],
  actor: ArotUserPublic
): Promise<{
  ok: boolean;
  syncedQueueIds: string[];
  skippedDuplicateIds: string[];
  latestSeq: number;
  serverTime: string;
}> {
  await authStore.hydrateArotBundleFromMongo(arotId);

  const syncedQueueIds: string[] = [];
  const skippedDuplicateIds: string[] = [];
  const entityTypes = new Set<string>();

  const localLog = loadLocalSyncLog(arotId);
  const processedSet = new Set<string>(localLog.processedKeys);
  let seq = Math.max(seqMap.get(arotId) || 0, localLog.seq);

  const db = isMongoConfigured() ? await getMongoDb() : null;
  if (db) {
    const lastDoc = await db
      .collection<{ seq: number }>('sync_events')
      .find({ arotId })
      .sort({ seq: -1 })
      .limit(1)
      .toArray();
    if (lastDoc[0] && typeof lastDoc[0].seq === 'number') {
      seq = Math.max(seq, lastDoc[0].seq);
    }
  }

  const bundle = authStore.getArotDataBundle(arotId);
  const syncLogKey = '_syncEventsLog';
  const existingEvents = Array.isArray(bundle[syncLogKey])
    ? (bundle[syncLogKey] as Array<Record<string, unknown>>)
    : [];

  for (const item of items) {
    if (!item || !item.queueId || !item.idempotencyKey) continue;

    let alreadyProcessed = processedSet.has(item.idempotencyKey);
    if (!alreadyProcessed && db) {
      const found = await db
        .collection('sync_events')
        .findOne({ arotId, idempotencyKey: item.idempotencyKey }, { projection: { _id: 1 } });
      if (found) alreadyProcessed = true;
    }

    if (alreadyProcessed) {
      skippedDuplicateIds.push(item.queueId);
      syncedQueueIds.push(item.queueId);
      continue;
    }

    seq += 1;
    processedSet.add(item.idempotencyKey);
    entityTypes.add(item.entityType);

    const record = {
      seq,
      queueId: item.queueId,
      idempotencyKey: item.idempotencyKey,
      entityType: item.entityType,
      entityId: item.entityId,
      kachiId: item.kachiId || null,
      action: item.action,
      data: item.data,
      clientTimestamp: item.clientTimestamp,
      actorUserId: actor.userId,
      actorName: actor.displayName,
      syncedAt: new Date().toISOString(),
    };

    existingEvents.push(record);
    if (db) {
      await db.collection('sync_events').updateOne(
        { arotId, idempotencyKey: item.idempotencyKey },
        { $setOnInsert: { arotId, ...record } },
        { upsert: true }
      );
    }

    syncedQueueIds.push(item.queueId);
  }

  if (existingEvents.length > 0 && syncedQueueIds.length > skippedDuplicateIds.length) {
    authStore.saveArotModuleData(arotId, syncLogKey, existingEvents.slice(-1000));
    await authStore.flushPendingMongoSync();
  }

  seqMap.set(arotId, seq);
  saveLocalSyncLog(arotId, { seq, processedKeys: Array.from(processedSet) });

  const serverTime = new Date().toISOString();
  if (entityTypes.size > 0) {
    publishArotSyncEvent({
      arotId,
      seq,
      updatedAt: serverTime,
      actorUserId: actor.userId,
      entityTypes: Array.from(entityTypes),
      syncedCount: syncedQueueIds.length,
    });
  }

  return {
    ok: true,
    syncedQueueIds,
    skippedDuplicateIds,
    latestSeq: seq,
    serverTime,
  };
}

export async function createTenantBackup(
  arotId: string,
  actor: Pick<ArotUserPublic, 'userId' | 'displayName'>,
  label?: string,
  options: { auto?: boolean; autoKeep?: number } = {}
): Promise<BackupSnapshotRecord> {
  await authStore.hydrateArotBundleFromMongo(arotId);
  // All accounting data (cloud state records), gzip+base64 so large arots stay under MongoDB's 16 MB doc limit
  const stateRev = await getCloudStateRev(arotId);
  const cloudState = await exportCloudState(arotId);
  const bundle: Record<string, unknown> = {
    ...authStore.getArotDataBundle(arotId),
    _cloudStateGz: zlib.gzipSync(JSON.stringify(cloudState)).toString('base64'),
    _cloudStateCount: Object.keys(cloudState).length,
  };
  const serialized = JSON.stringify(bundle);
  const backupId = `bkp_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const createdAt = new Date().toISOString();
  const record: BackupSnapshotRecord = {
    backupId,
    arotId,
    label: (label || `অটোমেটিক ব্যাকআপ (${createdAt.slice(0, 10)})`).trim(),
    createdByUserId: actor.userId,
    createdByName: actor.displayName,
    createdAt,
    sizeBytes: Buffer.byteLength(serialized, 'utf8'),
    moduleKeys: Object.keys(bundle),
    ...(options.auto ? { auto: true } : {}),
    stateRev,
    recordCount: Object.keys(cloudState).length,
    bundle,
  };

  if (isMongoConfigured()) {
    const db = await getMongoDb();
    if (db) {
      await db.collection('backups').insertOne({ ...record });
      if (options.auto && options.autoKeep) {
        const stale = await db
          .collection('backups')
          .find({ arotId, auto: true }, { projection: { _id: 0, backupId: 1 } })
          .sort({ createdAt: -1 })
          .skip(options.autoKeep)
          .toArray();
        if (stale.length) {
          await db.collection('backups').deleteMany({ arotId, auto: true, backupId: { $in: stale.map((b) => b.backupId) } });
        }
      }
    }
  }

  // Local copy (the only copy in local-JSON mode; a second copy on the server disk when MongoDB is used).
  const fp = safeArotFile(BACKUP_DIR, arotId, 'backups_');
  if (fp) {
    const list = await listTenantBackupsLocal(fp);
    list.unshift(record);
    let autoSeen = 0;
    let manualSeen = 0;
    const trimmed = list.filter((b) =>
      b.auto ? ++autoSeen <= (options.autoKeep || MAX_LOCAL_MANUAL_BACKUPS) : ++manualSeen <= MAX_LOCAL_MANUAL_BACKUPS
    );
    writeJsonFileAtomic(fp, JSON.stringify(trimmed));
  }

  const { bundle: _omit, ...meta } = record;
  void _omit;
  return meta;
}

async function listTenantBackupsLocal(fp: string): Promise<BackupSnapshotRecord[]> {
  if (!fs.existsSync(fp)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function listTenantBackups(arotId: string): Promise<BackupSnapshotRecord[]> {
  if (isMongoConfigured()) {
    const db = await getMongoDb();
    if (db) {
      const docs = await db
        .collection<BackupSnapshotRecord>('backups')
        .find({ arotId }, { projection: { _id: 0, bundle: 0 } })
        .sort({ createdAt: -1 })
        .limit(60)
        .toArray();
      return docs;
    }
  }
  const fp = safeArotFile(BACKUP_DIR, arotId, 'backups_');
  if (!fp) return [];
  const list = await listTenantBackupsLocal(fp);
  return list.map(({ bundle: _omit, ...meta }) => {
    void _omit;
    return meta;
  });
}

export async function restoreTenantBackup(
  arotId: string,
  backupId: string
): Promise<{ ok: boolean; error?: string; restoredKeys?: string[] }> {
  let targetBundle: Record<string, unknown> | undefined;

  if (isMongoConfigured()) {
    const db = await getMongoDb();
    if (db) {
      const doc = await db
        .collection<BackupSnapshotRecord>('backups')
        .findOne({ arotId, backupId }, { projection: { _id: 0 } });
      if (doc && doc.bundle) {
        targetBundle = doc.bundle;
      }
    }
  }

  if (!targetBundle) {
    const fp = safeArotFile(BACKUP_DIR, arotId, 'backups_');
    if (fp) {
      const list = await listTenantBackupsLocal(fp);
      const found = list.find((b) => b.backupId === backupId);
      if (found && found.bundle) {
        targetBundle = found.bundle;
      }
    }
  }

  if (!targetBundle) {
    return { ok: false, error: 'নির্বাচিত ব্যাকআপ পাওয়া যায়নি।' };
  }

  const { _cloudStateGz, _cloudStateCount, ...plainBundle } = targetBundle as Record<string, unknown>;
  void _cloudStateCount;
  if (typeof _cloudStateGz === 'string') {
    try {
      const cloudState = JSON.parse(zlib.gunzipSync(Buffer.from(_cloudStateGz, 'base64')).toString('utf8'));
      await restoreCloudState(arotId, cloudState, 'backup_restore');
    } catch (err) {
      return { ok: false, error: `ব্যাকআপ ডেটা পড়া যায়নি: ${err instanceof Error ? err.message : String(err)}` };
    }
  }
  const ok = authStore.restoreArotDataBundle(arotId, plainBundle);
  if (!ok) {
    return { ok: false, error: 'ব্যাকআপ পুনরুদ্ধার ব্যর্থ হয়েছে।' };
  }
  await authStore.flushPendingMongoSync();

  return { ok: true, restoredKeys: Object.keys(targetBundle) };
}

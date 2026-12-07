/**
 * Cloud State Sync — keeps every device of an arot on the same data.
 *
 *  - Push: after any local save (debounced), every record whose content changed since the last
 *    sync is sent to /api/arots/:arotId/state with the server rev it was based on.
 *  - Pull: on start, on realtime notification (SSE), when coming back online and every minute,
 *    records changed on the server since our last rev are fetched and applied.
 *  - First sync of a device uploads all existing local (IndexedDB/LocalStorage) data = migration.
 *  - Conflict (two devices changed the same record): merged with mergeCloudValues — rows / due
 *    entries / payments are unioned by id, other fields come from the newer version.
 *  - Offline: nothing is lost; changed records are detected by hash and pushed when online.
 */
import { authService } from '../auth/authService';
import {
  CLOUD_SECTIONS,
  hashString,
  mergeCloudValues,
  recordKey,
  toCloudJson,
  type CloudPushItem,
  type CloudPushResult,
  type CloudRecord,
} from '../../lib/cloudSyncShared';

export interface CloudDataProvider {
  getSections(): Record<string, Record<string, unknown>>;
  applyChanges(changes: Array<{ section: string; id: string; value: unknown }>): Promise<boolean>;
}

export interface CloudSyncState {
  active: boolean;
  syncing: boolean;
  pendingCount: number;
  lastSyncedAt: string | null;
  lastError: string | null;
  initialSyncDone: boolean;
}

interface SyncMeta {
  userId: string;
  rev: number;
  /** record key -> [server rev, content hash] ('' hash = deleted) */
  recs: Record<string, [number, string]>;
}

const META_PREFIX = 'amararot_cloud_meta_v1__';
const PUSH_DEBOUNCE_MS = 1200;
const PERIODIC_MS = 60_000;
const MAX_BATCH_BYTES = 1_500_000;
const MAX_BATCH_ITEMS = 300;
/** Refuse to push more deletes than this share of a section in one go (protects against an empty/unhydrated device). */
const MASS_DELETE_RATIO = 0.3;
const MASS_DELETE_MIN = 5;

class CloudStateSync {
  private provider: CloudDataProvider | null = null;
  private arotId: string | null = null;
  private meta: SyncMeta | null = null;
  private running: Promise<void> | null = null;
  private rerun = false;
  private pushTimer: ReturnType<typeof setTimeout> | null = null;
  private periodicTimer: ReturnType<typeof setInterval> | null = null;
  private state: CloudSyncState = {
    active: false,
    syncing: false,
    pendingCount: 0,
    lastSyncedAt: null,
    lastError: null,
    initialSyncDone: false,
  };
  private listeners: Array<(s: CloudSyncState) => void> = [];

  constructor() {
    if (typeof window === 'undefined') return;
    window.addEventListener('online', () => this.syncSoon(200));
    authService.subscribe((session) => {
      if (!session || !session.token) this.stop();
    });
  }

  public register(provider: CloudDataProvider): void {
    this.provider = provider;
  }

  public getState(): CloudSyncState {
    return { ...this.state };
  }

  public subscribe(fn: (s: CloudSyncState) => void): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }

  private emit(patch: Partial<CloudSyncState>): void {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) {
      try {
        l(this.getState());
      } catch {
        // ignore listener errors
      }
    }
  }

  /** Begin syncing the given arot (call after its local data has been loaded). */
  public async start(arotId: string): Promise<void> {
    if (typeof window === 'undefined' || !arotId) return;
    const session = authService.getSession();
    if (!session?.token) return;
    if (this.arotId !== arotId) {
      this.stop();
      this.arotId = arotId;
      this.meta = this.loadMeta(arotId, session.user.userId);
    }
    this.emit({ active: true, lastError: null });
    if (!this.periodicTimer) {
      this.periodicTimer = setInterval(() => {
        if (document.visibilityState === 'visible') this.syncSoon(0);
      }, PERIODIC_MS);
    }
    await this.syncNow();
  }

  public stop(): void {
    if (this.pushTimer) clearTimeout(this.pushTimer);
    if (this.periodicTimer) clearInterval(this.periodicTimer);
    this.pushTimer = null;
    this.periodicTimer = null;
    this.arotId = null;
    this.meta = null;
    this.emit({ active: false, syncing: false, pendingCount: 0, initialSyncDone: false });
  }

  /** Local data changed — push soon. */
  public notifyLocalChange(): void {
    if (!this.arotId) return;
    this.syncSoon(PUSH_DEBOUNCE_MS);
  }

  /** Server says something changed (realtime event). */
  public notifyRemoteChange(): void {
    if (!this.arotId) return;
    this.syncSoon(250);
  }

  private syncSoon(delay: number): void {
    if (!this.arotId) return;
    if (this.pushTimer) clearTimeout(this.pushTimer);
    this.pushTimer = setTimeout(() => {
      this.pushTimer = null;
      this.syncNow().catch(() => {});
    }, delay);
  }

  /** Pull then push. Concurrent calls are coalesced. */
  public syncNow(): Promise<void> {
    if (this.running) {
      this.rerun = true;
      return this.running;
    }
    const run = async () => {
      do {
        this.rerun = false;
        await this.cycle();
      } while (this.rerun && this.arotId);
    };
    this.running = run().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  // ---------------------------------------------------------------------------
  private async cycle(): Promise<void> {
    const arotId = this.arotId;
    if (!arotId || !this.provider || !this.meta) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.emit({ pendingCount: this.countPending() });
      return;
    }
    this.emit({ syncing: true });
    try {
      await this.pull(arotId);
      if (this.arotId !== arotId) return;
      if (!authService.isReadOnlyInspection()) {
        for (let round = 0; round < 4; round++) {
          const again = await this.push(arotId);
          if (!again || this.arotId !== arotId) break;
        }
      }
      this.emit({
        syncing: false,
        lastError: null,
        lastSyncedAt: new Date().toISOString(),
        pendingCount: this.countPending(),
        initialSyncDone: true,
      });
    } catch (err) {
      console.warn('[CloudSync] sync cycle failed:', err);
      this.emit({
        syncing: false,
        lastError: err instanceof Error ? err.message : String(err),
        pendingCount: this.countPending(),
      });
    }
  }

  private async pull(arotId: string): Promise<void> {
    const meta = this.meta!;
    let hasMore = true;
    let guard = 0;
    while (hasMore && guard++ < 500) {
      const res = await authService.fetchWithAuth(
        `/api/arots/${encodeURIComponent(arotId)}/state?since=${meta.rev}`
      );
      if (!res.ok) throw new Error(`Cloud pull failed (HTTP ${res.status})${await readServerError(res)}`);
      const data = (await res.json()) as { rev: number; records: CloudRecord[]; hasMore: boolean };
      if (this.arotId !== arotId) return;
      await this.applyRemote(data.records || []);
      meta.rev = Math.max(meta.rev, Number(data.rev) || 0);
      hasMore = Boolean(data.hasMore);
      this.saveMeta();
    }
  }

  /** Apply pulled records, merging where this device has unpushed changes. */
  private async applyRemote(records: CloudRecord[]): Promise<void> {
    if (records.length === 0) return;
    const meta = this.meta!;
    const sections = this.provider!.getSections();
    const changes: Array<{ section: string; id: string; value: unknown }> = [];

    for (const r of records) {
      if (!CLOUD_SECTIONS[r.section]) continue;
      const key = recordKey(r.section, r.id);
      const localVal = sections[r.section]?.[r.id];
      const localJson = localVal === undefined ? undefined : toCloudJson(localVal);
      const localHash = localJson === undefined ? '' : hashString(localJson);
      const remoteVal = r.deleted || r.json === undefined ? undefined : JSON.parse(r.json);
      const remoteHash = remoteVal === undefined ? '' : hashString(r.json!);
      const m = meta.recs[key];
      const localChanged = m ? localHash !== m[1] : localJson !== undefined;

      if (!localChanged || localHash === remoteHash) {
        if (localHash !== remoteHash) changes.push({ section: r.section, id: r.id, value: remoteVal });
      } else {
        const merged = mergeCloudValues(r.section, r.id, localVal, remoteVal);
        if (merged !== localVal) changes.push({ section: r.section, id: r.id, value: merged });
      }
      meta.recs[key] = [r.rev, remoteHash];
    }
    await this.applyChanges(changes);
  }

  private async applyChanges(changes: Array<{ section: string; id: string; value: unknown }>): Promise<void> {
    if (changes.length === 0) return;
    const changed = await this.provider!.applyChanges(changes);
    if (changed && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('toka:cloud-applied', { detail: { sections: [...new Set(changes.map((c) => c.section))] } })
      );
    }
  }

  /** Collect local changes since last sync. */
  private collectOutgoing(): Array<CloudPushItem & { hash: string; value: unknown }> {
    const meta = this.meta!;
    const sections = this.provider!.getSections();
    const out: Array<CloudPushItem & { hash: string; value: unknown }> = [];
    const present = new Set<string>();

    for (const [section, records] of Object.entries(sections)) {
      if (!CLOUD_SECTIONS[section]) continue;
      for (const [id, value] of Object.entries(records)) {
        if (value === undefined) continue;
        const key = recordKey(section, id);
        present.add(key);
        const json = toCloudJson(value);
        const hash = hashString(json);
        const m = meta.recs[key];
        if (!m || m[1] !== hash) out.push({ section, id, json, baseRev: m ? m[0] : 0, hash, value });
      }
    }

    // Deletions: records we synced before that are gone locally
    const deletesBySection = new Map<string, string[]>();
    const syncedBySection = new Map<string, number>();
    for (const [key, [, hash]] of Object.entries(meta.recs)) {
      if (!hash) continue;
      const section = key.slice(0, key.indexOf('|'));
      syncedBySection.set(section, (syncedBySection.get(section) || 0) + 1);
      if (present.has(key) || CLOUD_SECTIONS[section]?.appendOnly || !CLOUD_SECTIONS[section]) continue;
      const list = deletesBySection.get(section) || [];
      list.push(key);
      deletesBySection.set(section, list);
    }
    for (const [section, keys] of deletesBySection) {
      const total = syncedBySection.get(section) || 0;
      if (keys.length >= MASS_DELETE_MIN && keys.length > total * MASS_DELETE_RATIO) {
        // Looks like local data is missing (not a real delete): re-download instead of deleting on the server.
        console.warn(`[CloudSync] refused to delete ${keys.length}/${total} ${section} records; re-pulling`);
        for (const key of keys) delete this.meta!.recs[key];
        this.meta!.rev = 0;
        this.rerun = true;
        continue;
      }
      for (const key of keys) {
        const id = key.slice(key.indexOf('|') + 1);
        out.push({ section, id, deleted: true, baseRev: meta.recs[key][0], hash: '', value: undefined });
      }
    }
    return out;
  }

  private countPending(): number {
    if (!this.meta || !this.provider) return 0;
    try {
      return this.collectOutgoing().length;
    } catch {
      return 0;
    }
  }

  /** Returns true if another round is needed (conflicts were merged). */
  private async push(arotId: string): Promise<boolean> {
    const outgoing = this.collectOutgoing();
    this.emit({ pendingCount: outgoing.length });
    if (outgoing.length === 0) return false;

    let again = false;
    let batch: typeof outgoing = [];
    let batchBytes = 0;
    const flush = async () => {
      if (batch.length === 0) return;
      const sending = batch;
      batch = [];
      batchBytes = 0;
      const res = await authService.fetchWithAuth(`/api/arots/${encodeURIComponent(arotId)}/state`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: sending.map(({ section, id, json, deleted, baseRev }) => ({ section, id, json, deleted, baseRev })),
        }),
      });
      if (!res.ok) throw new Error(`Cloud push failed (HTTP ${res.status})${await readServerError(res)}`);
      const data = (await res.json()) as { results: CloudPushResult[] };
      if (this.arotId !== arotId) return;
      if (await this.handlePushResults(sending, data.results || [])) again = true;
      this.saveMeta();
    };

    for (const item of outgoing) {
      const size = item.json ? item.json.length : 50;
      if (batch.length > 0 && (batch.length >= MAX_BATCH_ITEMS || batchBytes + size > MAX_BATCH_BYTES)) await flush();
      batch.push(item);
      batchBytes += size;
    }
    await flush();
    return again;
  }

  private async handlePushResults(
    sent: Array<CloudPushItem & { hash: string; value: unknown }>,
    results: CloudPushResult[]
  ): Promise<boolean> {
    const meta = this.meta!;
    const sentByKey = new Map(sent.map((s) => [recordKey(s.section, s.id), s]));
    const current = this.provider!.getSections();
    const changes: Array<{ section: string; id: string; value: unknown }> = [];
    let again = false;
    let denied = 0;

    for (const r of results) {
      const key = recordKey(r.section, r.id);
      const mine = sentByKey.get(key);
      if (!mine) continue;
      const serverVal = r.deleted || r.json === undefined ? undefined : JSON.parse(r.json);
      const serverHash = serverVal === undefined ? '' : hashString(r.json!);

      const nowVal = current[r.section]?.[r.id];
      const editedSinceSend = (nowVal === undefined ? '' : hashString(toCloudJson(nowVal))) !== mine.hash;

      if (r.status === 'ok') {
        meta.recs[key] = [r.rev, serverHash];
        // Server may have adjusted the record (e.g. kept other staff's rows) — take its version,
        // unless the user edited it again meanwhile (that edit is pushed next round).
        if (serverHash !== mine.hash && !editedSinceSend) changes.push({ section: r.section, id: r.id, value: serverVal });
        if (editedSinceSend) again = true;
      } else if (r.status === 'conflict') {
        const merged = mergeCloudValues(r.section, r.id, nowVal, serverVal);
        meta.recs[key] = [r.rev, serverHash];
        if (merged !== nowVal) changes.push({ section: r.section, id: r.id, value: merged });
        again = true;
      } else {
        // denied: server copy is the truth for this user
        denied++;
        meta.recs[key] = [r.rev, serverHash];
        changes.push({ section: r.section, id: r.id, value: serverVal });
      }
    }
    await this.applyChanges(changes);
    if (denied > 0) console.warn(`[CloudSync] ${denied} change(s) rejected by server permissions and reverted`);
    return again;
  }

  // ---------------------------------------------------------------------------
  private loadMeta(arotId: string, userId: string): SyncMeta {
    const fresh: SyncMeta = { userId, rev: 0, recs: {} };
    try {
      const raw = localStorage.getItem(META_PREFIX + arotId);
      if (!raw) return fresh;
      const parsed = JSON.parse(raw) as SyncMeta;
      // A different user on this browser sees a different subset: start a fresh (merge-only) sync
      if (!parsed || parsed.userId !== userId || typeof parsed.rev !== 'number' || !parsed.recs) return fresh;
      return parsed;
    } catch {
      return fresh;
    }
  }

  private saveMeta(): void {
    if (!this.arotId || !this.meta) return;
    try {
      localStorage.setItem(META_PREFIX + this.arotId, JSON.stringify(this.meta));
    } catch {
      // storage full: meta is rebuilt by a full merge-sync next time
    }
  }
}

export const cloudStateSync = new CloudStateSync();

/** Server's own error text (if any) so the status modal shows why a sync failed. */
async function readServerError(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    return body?.error ? `: ${body.error}` : '';
  } catch {
    return '';
  }
}

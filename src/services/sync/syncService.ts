/**
 * Offline-First & Cloud Sync Service for Toka Hisab
 * Manages reliable offline mutation queuing, conflict-free idempotency keys,
 * and transparent Local vs Cloud sync states.
 */

import type { SyncQueueItem, SyncState } from '../../types/index';
import { authService } from '../auth/authService';
import { indexedDbService } from '../storage/indexedDbService';
import { cloudStateSync } from './cloudStateSync';

const LEGACY_SYNC_QUEUE_STORAGE_KEY = 'dainik_toka_sync_queue_v1';
const LEGACY_SYNC_META_STORAGE_KEY = 'dainik_toka_sync_meta_v1';

class SyncService {
  private activeArotId: string = 'arot_1';
  private queue: SyncQueueItem[] = [];
  private pendingUpdateIndexMap = new Map<string, number>();
  private pendingSyncDirtyItems: SyncQueueItem[] = [];
  private syncFlushScheduled = false;
  private cachedPendingCount = 0;
  private cachedFailedCount = 0;
  private localMirrorOffloaded = false;
  private isOnline: boolean = typeof navigator !== 'undefined' ? navigator.onLine : true;
  private isSyncing: boolean = false;
  private lastSyncedAt: string | null = null;
  private lastError: string | null = null;
  private listeners: Array<(state: SyncState) => void> = [];
  private autoSyncTimer: ReturnType<typeof setTimeout> | null = null;
  private eventSource: EventSource | null = null;
  private streamArotId: string | null = null;
  private streamReconnectTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.loadQueue();
    this.rebuildIndexesAndCounts();
    this.initNetworkListeners();
    this.initAuthSubscription();
    cloudStateSync.subscribe(() => this.notifyListeners());
  }

  private getSyncTargetArotId(): string | null {
    const session = authService.getSession();
    if (!session || !session.token) return null;
    if (session.user.role === 'platform_super_admin') {
      return session.inspectedArot?.arotId || null;
    }
    return session.user.arotId || session.arot?.arotId || null;
  }

  private initAuthSubscription(): void {
    if (typeof window === 'undefined') return;
    authService.subscribe((session) => {
      const arotId = this.getSyncTargetArotId();
      if (session && session.token && arotId) {
        if (this.isOnline) {
          this.connectRealtimeStream(arotId, session.token);
          if (this.getPendingCount() > 0) {
            this.processQueue().catch(() => {});
          }
        }
      } else {
        this.disconnectRealtimeStream();
      }
      this.notifyListeners();
    });
  }

  private connectRealtimeStream(arotId: string, token: string): void {
    if (typeof window === 'undefined' || typeof EventSource === 'undefined') return;
    if (!arotId || !token || !this.isOnline) return;
    if (this.eventSource && this.streamArotId === arotId) return;

    this.disconnectRealtimeStream();
    this.streamArotId = arotId;
    try {
      const url = `/api/arots/${encodeURIComponent(arotId)}/sync/stream?token=${encodeURIComponent(token)}`;
      const es = new EventSource(url);
      this.eventSource = es;

      es.addEventListener('connected', () => cloudStateSync.notifyRemoteChange());
      es.addEventListener('sync_update', (evt) => {
        cloudStateSync.notifyRemoteChange();
        try {
          const parsed = JSON.parse((evt as MessageEvent).data);
          this.lastSyncedAt = parsed.updatedAt || new Date().toISOString();
          this.notifyListeners();
          window.dispatchEvent(new CustomEvent('toka:remote-sync', { detail: parsed }));
        } catch {
          // ignore malformed event payload
        }
      });

      es.onerror = () => {
        if (this.eventSource === es) {
          es.close();
          this.eventSource = null;
          this.streamArotId = null;
          if (this.isOnline && authService.isAuthenticated()) {
            if (this.streamReconnectTimer) clearTimeout(this.streamReconnectTimer);
            this.streamReconnectTimer = setTimeout(() => {
              const s = authService.getSession();
              const targetArotId = this.getSyncTargetArotId();
              if (s?.token && targetArotId && this.isOnline) {
                this.connectRealtimeStream(targetArotId, s.token);
              }
            }, 5000);
          }
        }
      };
    } catch {
      // ignore EventSource errors in restricted environments
    }
  }

  public disconnectRealtimeStream(): void {
    if (this.streamReconnectTimer) {
      clearTimeout(this.streamReconnectTimer);
      this.streamReconnectTimer = null;
    }
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
    this.streamArotId = null;
  }

  private scheduleAutoSync(): void {
    if (typeof window === 'undefined') return;
    if (!this.isOnline || !this.isCloudConfigured()) return;
    if (this.autoSyncTimer) clearTimeout(this.autoSyncTimer);
    this.autoSyncTimer = setTimeout(() => {
      this.autoSyncTimer = null;
      this.processQueue().catch(() => {});
    }, 1500);
  }

  private getQueueStorageKey(): string {
    return !this.activeArotId || this.activeArotId === 'arot_1'
      ? LEGACY_SYNC_QUEUE_STORAGE_KEY
      : `arot_${this.activeArotId}__${LEGACY_SYNC_QUEUE_STORAGE_KEY}`;
  }

  private getMetaStorageKey(): string {
    return !this.activeArotId || this.activeArotId === 'arot_1'
      ? LEGACY_SYNC_META_STORAGE_KEY
      : `arot_${this.activeArotId}__${LEGACY_SYNC_META_STORAGE_KEY}`;
  }

  public async switchArotNamespace(arotId: string): Promise<void> {
    const clean = (arotId || '').trim() || 'arot_1';
    if (clean === this.activeArotId) return;
    this.activeArotId = clean;
    this.queue = [];
    this.pendingSyncDirtyItems = [];
    this.syncFlushScheduled = false;
    this.localMirrorOffloaded = false;
    this.lastSyncedAt = null;
    this.loadQueue();
    await this.restoreQueueFromIndexedDb();
    this.rebuildIndexesAndCounts();
    this.notifyListeners();
  }

  private rebuildIndexesAndCounts(): void {
    this.pendingUpdateIndexMap.clear();
    let pending = 0;
    let failed = 0;
    for (let i = 0; i < this.queue.length; i++) {
      const item = this.queue[i];
      if (item.status === 'pending' || item.status === 'syncing') {
        pending++;
        if (item.status === 'pending' && item.action === 'UPDATE') {
          this.pendingUpdateIndexMap.set(`${item.entityType}:${item.entityId}`, i);
        }
      } else if (item.status === 'failed') {
        failed++;
      }
    }
    this.cachedPendingCount = pending;
    this.cachedFailedCount = failed;
    if (this.queue.length > 250) {
      this.localMirrorOffloaded = true;
    }
  }

  private initNetworkListeners(): void {
    if (typeof window === 'undefined') return;

    window.addEventListener('online', () => {
      this.isOnline = true;
      this.notifyListeners();
      const s = authService.getSession();
      const targetArotId = this.getSyncTargetArotId();
      if (s?.token && targetArotId) {
        this.connectRealtimeStream(targetArotId, s.token);
      }
      // Try processing pending queue when back online
      this.processQueue().catch(() => {});
    });

    window.addEventListener('offline', () => {
      this.isOnline = false;
      this.disconnectRealtimeStream();
      this.notifyListeners();
    });
  }

  private loadQueue(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem(this.getQueueStorageKey());
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            this.queue = parsed;
          }
        }

        const meta = window.localStorage.getItem(this.getMetaStorageKey());
        if (meta) {
          const parsedMeta = JSON.parse(meta);
          this.lastSyncedAt = parsedMeta.lastSyncedAt || null;
        }
      }
    } catch (e) {
      console.warn('[SyncService] loadQueue error:', e);
    }
  }

  public async restoreQueueFromIndexedDb(): Promise<void> {
    try {
      const idbQueue = await indexedDbService.getSyncQueue();
      if (idbQueue && idbQueue.length > 0) {
        const mergedMap = new Map<string, SyncQueueItem>();
        this.queue.forEach((item) => mergedMap.set(item.queueId, item));
        idbQueue.forEach((item) => {
          const existing = mergedMap.get(item.queueId);
          if (!existing || (item.clientTimestamp || 0) >= (existing.clientTimestamp || 0)) {
            mergedMap.set(item.queueId, item);
          }
        });
        this.queue = Array.from(mergedMap.values()).sort(
          (a, b) => (a.clientTimestamp || 0) - (b.clientTimestamp || 0)
        );
        this.rebuildIndexesAndCounts();
        this.notifyListeners();
      }
    } catch (e) {
      console.warn('[SyncService] restoreQueueFromIndexedDb warning:', e);
    }
  }

  private flushPendingSyncItems(): void {
    this.syncFlushScheduled = false;
    const batch = this.pendingSyncDirtyItems.splice(0, this.pendingSyncDirtyItems.length);
    if (batch.length > 0) {
      indexedDbService.saveDirtyEntities({ syncItems: batch }).catch(() => {});
    }

    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const qKey = this.getQueueStorageKey();
        const mKey = this.getMetaStorageKey();
        if (!this.localMirrorOffloaded && this.queue.length <= 200) {
          const serialized = JSON.stringify(this.queue);
          if (serialized.length <= 250_000) {
            window.localStorage.setItem(qKey, serialized);
          } else {
            this.localMirrorOffloaded = true;
          }
        }
        if (this.localMirrorOffloaded || this.queue.length > 200) {
          this.localMirrorOffloaded = true;
          window.localStorage.setItem(
            qKey,
            JSON.stringify({ offloadedToIndexedDb: true, count: this.queue.length })
          );
        }
        window.localStorage.setItem(
          mKey,
          JSON.stringify({ lastSyncedAt: this.lastSyncedAt })
        );
      } catch {
        // LocalStorage full — queue is already durably stored in IndexedDB
        this.localMirrorOffloaded = true;
      }
    }
  }

  public saveQueue(dirtyItem?: SyncQueueItem): void {
    try {
      if (dirtyItem) {
        this.pendingSyncDirtyItems.push(dirtyItem);
        if (!this.syncFlushScheduled) {
          this.syncFlushScheduled = true;
          queueMicrotask(() => this.flushPendingSyncItems());
        }
      } else {
        indexedDbService.saveSyncQueue(this.queue).catch(() => {});
        this.flushPendingSyncItems();
      }
    } catch (e) {
      console.warn('[SyncService] saveQueue error:', e);
    }
  }

  /**
   * Adds an operation to the persistent sync queue with an idempotency key
   */
  public enqueue(
    entityType: SyncQueueItem['entityType'],
    entityId: string,
    action: SyncQueueItem['action'],
    data: unknown,
    options: {
      kachiId?: string;
      staffName?: string;
      version?: number;
    } = {}
  ): SyncQueueItem {
    const timestamp = new Date().toISOString();
    const clientTimestamp = Date.now();
    // Unique Idempotency Key to guarantee exactly-once processing
    const versionNum = options.version ?? 1;
    const randSuffix = Math.random().toString(36).substring(2, 6);
    const idempotencyKey = `${entityType}_${entityId}_v${versionNum}_${action}_${clientTimestamp}_${randSuffix}`;
    const queueId = 'sq_' + clientTimestamp + '_' + Math.random().toString(36).substr(2, 6);

    const mapKey = `${entityType}:${entityId}`;
    const existingPendingIndex = action === 'UPDATE' ? this.pendingUpdateIndexMap.get(mapKey) : undefined;

    if (
      existingPendingIndex !== undefined &&
      this.queue[existingPendingIndex] &&
      this.queue[existingPendingIndex].status === 'pending' &&
      this.queue[existingPendingIndex].action === 'UPDATE'
    ) {
      const updatedItem: SyncQueueItem = {
        ...this.queue[existingPendingIndex],
        data,
        version: versionNum,
        timestamp,
        clientTimestamp,
        staffName: options.staffName || this.queue[existingPendingIndex].staffName,
      };
      this.queue[existingPendingIndex] = updatedItem;
      this.saveQueue(updatedItem);
      this.notifyListeners();
      return updatedItem;
    }

    const newItem: SyncQueueItem = {
      queueId,
      idempotencyKey,
      entityType,
      entityId,
      kachiId: options.kachiId,
      action,
      data,
      timestamp,
      clientTimestamp,
      status: 'pending',
      retryCount: 0,
      staffName: options.staffName,
      version: versionNum,
    };

    const idx = this.queue.length;
    this.queue.push(newItem);
    this.cachedPendingCount++;
    if (action === 'UPDATE') {
      this.pendingUpdateIndexMap.set(mapKey, idx);
    }
    this.saveQueue(newItem);
    this.notifyListeners();
    this.scheduleAutoSync();
    return newItem;
  }

  /**
   * Returns whether cloud backend sync is active for the current authenticated session.
   */
  public isCloudConfigured(): boolean {
    return authService.isAuthenticated();
  }

  public getIsOnline(): boolean {
    return this.isOnline;
  }

  /**
   * Process the offline/online sync queue against /api/arots/:arotId/sync
   */
  public async processQueue(): Promise<{
    success: boolean;
    syncedCount: number;
    pendingCount: number;
    message: string;
  }> {
    // Full data sync (all modules) runs alongside the event queue
    if (this.isOnline) cloudStateSync.syncNow().catch(() => {});
    if (!this.isOnline) {
      return {
        success: false,
        syncedCount: 0,
        pendingCount: this.getPendingCount(),
        message: 'অফলাইন মোড: ইন্টারনেট সংযোগ ফিরলে অপেক্ষমাণ পরিবর্তনগুলো স্বয়ংক্রিয়ভাবে সিঙ্ক হবে।',
      };
    }

    if (!this.isCloudConfigured()) {
      return {
        success: false,
        syncedCount: 0,
        pendingCount: this.getPendingCount(),
        message: 'সেশন সক্রিয় নয়: ক্লাউড সিঙ্কের জন্য অনুগ্রহ করে লগইন করুন।',
      };
    }

    if (this.isSyncing) {
      return {
        success: true,
        syncedCount: 0,
        pendingCount: this.getPendingCount(),
        message: 'ক্লাউড সিঙ্ক ইতিমধ্যেই চলমান রয়েছে।',
      };
    }

    const arotId = this.getSyncTargetArotId();
    if (!arotId) {
      return {
        success: false,
        syncedCount: 0,
        pendingCount: this.getPendingCount(),
        message: 'ক্লাউড সিঙ্কের জন্য অনুগ্রহ করে একটি আড়তে প্রবেশ করুন।',
      };
    }

    const batch = this.queue.filter((i) => i.status === 'pending' || i.status === 'failed');
    if (batch.length === 0) {
      this.lastError = null;
      this.notifyListeners();
      return {
        success: true,
        syncedCount: 0,
        pendingCount: 0,
        message: 'সব ডেটা ক্লাউড ডাটাবেজে আপ-টু-ডেট রয়েছে।',
      };
    }

    this.isSyncing = true;
    this.lastError = null;
    for (const item of batch) {
      item.status = 'syncing';
    }
    this.rebuildIndexesAndCounts();
    this.notifyListeners();

    try {
      const res = await authService.fetchWithAuth(
        `/api/arots/${encodeURIComponent(arotId)}/sync`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: batch.slice(0, 200) }),
        }
      );

      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        syncedQueueIds?: string[];
        serverTime?: string;
      };

      if (!res.ok || !json.ok) {
        throw new Error(json.error || `সিঙ্ক ব্যর্থ (HTTP ${res.status})`);
      }

      const syncedSet = new Set(json.syncedQueueIds || []);
      let syncedCount = 0;
      for (const item of batch) {
        if (syncedSet.has(item.queueId)) {
          item.status = 'synced';
          syncedCount++;
        } else {
          item.status = 'pending';
        }
      }

      this.lastSyncedAt = json.serverTime || new Date().toISOString();
      this.lastError = null;
      this.queue = this.queue.filter((i) => i.status !== 'synced');
      this.rebuildIndexesAndCounts();
      this.saveQueue();
      this.isSyncing = false;
      this.notifyListeners();

      return {
        success: true,
        syncedCount,
        pendingCount: this.getPendingCount(),
        message: `${syncedCount} টি পরিবর্তন ক্লাউড ডাটাবেজে সফলভাবে সিঙ্ক হয়েছে।`,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ক্লাউড সিঙ্ক ব্যর্থ হয়েছে।';
      console.warn('[Sync] queue sync failed:', err);
      for (const item of batch) {
        item.status = 'failed';
        item.retryCount = (item.retryCount || 0) + 1;
      }
      this.lastError = msg;
      this.rebuildIndexesAndCounts();
      this.saveQueue();
      this.isSyncing = false;
      this.notifyListeners();

      return {
        success: false,
        syncedCount: 0,
        pendingCount: this.getPendingCount(),
        message: msg,
      };
    }
  }

  public getPendingCount(): number {
    return this.cachedPendingCount;
  }

  public getFailedCount(): number {
    return this.cachedFailedCount;
  }

  public getQueueItems(): readonly SyncQueueItem[] {
    return [...this.queue];
  }

  public getSyncState(): SyncState {
    const cloud = cloudStateSync.getState();
    const lastSyncedAt =
      cloud.lastSyncedAt && (!this.lastSyncedAt || cloud.lastSyncedAt > this.lastSyncedAt)
        ? cloud.lastSyncedAt
        : this.lastSyncedAt;
    return {
      isOnline: this.isOnline,
      pendingCount: this.getPendingCount() + cloud.pendingCount,
      lastSyncedAt,
      isSyncing: this.isSyncing || cloud.syncing,
      lastError: this.lastError || cloud.lastError,
      failedCount: this.getFailedCount(),
    };
  }

  public subscribe(callback: (state: SyncState) => void): () => void {
    this.listeners.push(callback);
    callback(this.getSyncState());
    return () => {
      this.listeners = this.listeners.filter((l) => l !== callback);
    };
  }

  private notifyListeners(): void {
    const state = this.getSyncState();
    this.listeners.forEach((listener) => {
      try {
        listener(state);
      } catch (e) {
        console.warn('[SyncService] listener error:', e);
      }
    });
  }

  public clearSyncedItems(): void {
    this.queue = this.queue.filter((i) => i.status !== 'synced');
    this.rebuildIndexesAndCounts();
    this.saveQueue();
    this.notifyListeners();
  }
}

export const syncService = new SyncService();

/**
 * Offline-First & Cloud Sync Service for Toka Hisab
 * Manages reliable offline mutation queuing, conflict-free idempotency keys,
 * and transparent Local vs Cloud sync states.
 */

import type { SyncQueueItem, SyncState } from '../../types/index';
import { indexedDbService } from '../storage/indexedDbService';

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

  constructor() {
    this.loadQueue();
    this.rebuildIndexesAndCounts();
    this.initNetworkListeners();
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
      // Try processing pending queue when back online
      this.processQueue().catch(() => {});
    });

    window.addEventListener('offline', () => {
      this.isOnline = false;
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
    return newItem;
  }

  /**
   * Returns whether a real remote cloud backend/database is configured.
   * Under current architecture, no remote cloud database is connected.
   * Strictly returns false to guarantee transparent status reporting.
   */
  public isCloudConfigured(): boolean {
    return false;
  }

  public getIsOnline(): boolean {
    return this.isOnline;
  }

  /**
   * Process the sync queue
   * Clearly marked local-only: No remote cloud backend is configured.
   * Never reports false cloud sync success.
   */
  public async processQueue(): Promise<{
    success: boolean;
    syncedCount: number;
    pendingCount: number;
    message: string;
  }> {
    const pendingCount = this.getPendingCount();
    return {
      success: false,
      syncedCount: 0,
      pendingCount,
      message: 'লোকাল অফলাইন মোড: কোনো রিমোট ক্লাউড ব্যাকএন্ড সার্ভার সংযুক্ত নেই। সমস্ত হিসাব লোকাল IndexedDB-তে সংরক্ষিত রয়েছে।',
    };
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
    return {
      isOnline: this.isOnline,
      pendingCount: this.getPendingCount(),
      lastSyncedAt: this.lastSyncedAt,
      isSyncing: this.isSyncing,
      lastError: this.lastError,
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

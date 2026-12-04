/**
 * IndexedDB Service for Toka Hisab
 * Provides persistent, batched, transactional local database storage to guarantee
 * zero data loss at scale (2,000+ Kachis, 20,000+ Toka Entries), offline resilience,
 * fast indexed lookups, and safe local backup snapshots.
 */

import type { Kachi, KachiRow, TokaAuditRecord, SyncQueueItem, Customer } from '../../types/index';

const LEGACY_DB_NAME = 'TokaHisab_IndexedDB_v1';
const DB_VERSION = 2;

export interface LocalBackupRecord {
  id: string;
  label: string;
  createdAt: string;
  summary: {
    kachis: number;
    rows: number;
    customers: number;
  };
  snapshotJson: string;
}

export interface DirtySavePayload {
  kachis?: Kachi[];
  rows?: KachiRow[];
  customers?: Customer[];
  auditLogs?: TokaAuditRecord[];
  syncItems?: SyncQueueItem[];
  metaEntries?: Array<{ key: string; data: unknown }>;
}

export interface SaveTransactionResult {
  success: boolean;
  writtenCount: number;
  error?: string;
  isQuotaError?: boolean;
}

class IndexedDbService {
  private db: IDBDatabase | null = null;
  private currentDbName: string = LEGACY_DB_NAME;
  private isSupported: boolean = false;
  private initPromise: Promise<IDBDatabase | null> | null = null;

  constructor() {
    this.isSupported = typeof window !== 'undefined' && 'indexedDB' in window;
    if (this.isSupported) {
      this.initDB().catch((err) => {
        console.warn('[IndexedDB] Initialization failed, will fallback to LocalStorage:', err);
      });
    }
  }

  public getDatabaseNameForArot(arotId: string): string {
    const clean = (arotId || '').trim();
    if (!clean || clean === 'arot_1') {
      return LEGACY_DB_NAME;
    }
    return `TokaHisab_IndexedDB_${clean}`;
  }

  public async setNamespace(arotId: string): Promise<void> {
    const nextDbName = this.getDatabaseNameForArot(arotId);
    if (nextDbName === this.currentDbName && this.db) {
      return;
    }
    if (this.initPromise) {
      try {
        await this.initPromise;
      } catch {
        // ignore
      }
    }
    if (this.db) {
      try {
        this.db.close();
      } catch {
        // ignore
      }
      this.db = null;
    }
    this.initPromise = null;
    this.currentDbName = nextDbName;
    if (this.checkSupported()) {
      await this.initDB();
    }
  }

  private checkSupported(): boolean {
    this.isSupported =
      (typeof window !== 'undefined' && 'indexedDB' in window && Boolean(window.indexedDB)) ||
      (typeof indexedDB !== 'undefined' && Boolean(indexedDB));
    return this.isSupported;
  }

  private getIdbFactory(): IDBFactory | null {
    if (typeof window !== 'undefined' && window.indexedDB) return window.indexedDB;
    if (typeof indexedDB !== 'undefined') return indexedDB;
    return null;
  }

  public async initDB(): Promise<IDBDatabase | null> {
    if (!this.checkSupported()) return null;
    if (this.db) return this.db;
    if (this.initPromise) return this.initPromise;

    const factory = this.getIdbFactory();
    if (!factory) return null;

    const targetDbName = this.currentDbName;
    this.initPromise = new Promise((resolve) => {
      try {
        const req = factory.open(targetDbName, DB_VERSION);

        req.onupgradeneeded = (event) => {
          const db = (event.target as IDBOpenDBRequest).result;
          const tx = (event.target as IDBOpenDBRequest).transaction;

          // Kachis store
          if (!db.objectStoreNames.contains('kachis')) {
            const kachiStore = db.createObjectStore('kachis', { keyPath: 'id' });
            kachiStore.createIndex('date', 'date', { unique: false });
            kachiStore.createIndex('updatedAt', 'updatedAt', { unique: false });
            kachiStore.createIndex('isVoided', 'isVoided', { unique: false });
            kachiStore.createIndex('assignedStaffName', 'assignedStaffName', { unique: false });
          } else if (tx) {
            const kachiStore = tx.objectStore('kachis');
            if (!kachiStore.indexNames.contains('isVoided')) {
              kachiStore.createIndex('isVoided', 'isVoided', { unique: false });
            }
            if (!kachiStore.indexNames.contains('assignedStaffName')) {
              kachiStore.createIndex('assignedStaffName', 'assignedStaffName', { unique: false });
            }
          }

          // Toka rows store
          if (!db.objectStoreNames.contains('toka_rows')) {
            const rowStore = db.createObjectStore('toka_rows', { keyPath: 'id' });
            rowStore.createIndex('kachiId', 'kachiId', { unique: false });
            rowStore.createIndex('customerId', 'customerId', { unique: false });
            rowStore.createIndex('updatedAt', 'updatedAt', { unique: false });
          }

          // Customers store (v2)
          if (!db.objectStoreNames.contains('customers')) {
            const custStore = db.createObjectStore('customers', { keyPath: 'customerId' });
            custStore.createIndex('customerCode', 'customerCode', { unique: false });
            custStore.createIndex('name', 'name', { unique: false });
            custStore.createIndex('status', 'status', { unique: false });
          }

          // Sync queue store
          if (!db.objectStoreNames.contains('sync_queue')) {
            const queueStore = db.createObjectStore('sync_queue', { keyPath: 'queueId' });
            queueStore.createIndex('status', 'status', { unique: false });
            queueStore.createIndex('timestamp', 'timestamp', { unique: false });
            queueStore.createIndex('idempotencyKey', 'idempotencyKey', { unique: true });
          }

          // Audit logs store
          if (!db.objectStoreNames.contains('audit_logs')) {
            const auditStore = db.createObjectStore('audit_logs', { keyPath: 'auditId' });
            auditStore.createIndex('rowId', 'rowId', { unique: false });
            auditStore.createIndex('timestamp', 'timestamp', { unique: false });
          }

          // Key-Value metadata store
          if (!db.objectStoreNames.contains('meta')) {
            db.createObjectStore('meta', { keyPath: 'key' });
          }

          // Verified Backup snapshots store (v2)
          if (!db.objectStoreNames.contains('backups')) {
            const backupStore = db.createObjectStore('backups', { keyPath: 'id' });
            backupStore.createIndex('createdAt', 'createdAt', { unique: false });
          }
        };

        req.onsuccess = () => {
          this.db = req.result;
          this.db.onversionchange = () => {
            try {
              this.db?.close();
            } catch {
              // ignore
            }
            this.db = null;
            this.initPromise = null;
          };
          resolve(this.db);
        };

        req.onerror = (e) => {
          console.warn('[IndexedDB] open error:', e);
          this.initPromise = null;
          resolve(null);
        };
      } catch (err) {
        console.warn('[IndexedDB] init error:', err);
        this.initPromise = null;
        resolve(null);
      }
    });

    return this.initPromise;
  }

  private formatTxError(err: unknown): { message: string; isQuotaError: boolean } {
    const msg = err instanceof Error ? err.message : String(err || 'IndexedDB transaction error');
    const name = err instanceof Error ? err.name : '';
    const isQuotaError =
      name === 'QuotaExceededError' ||
      msg.toLowerCase().includes('quota') ||
      msg.toLowerCase().includes('space');
    return { message: msg, isQuotaError };
  }

  /**
   * Granular transactional write for only dirty entities (O(1) per cell edit).
   * Automatically splits large payloads into safe chunked transactions.
   */
  public async saveDirtyEntities(payload: DirtySavePayload): Promise<SaveTransactionResult> {
    try {
      const db = await this.initDB();
      if (!db) {
        return { success: false, writtenCount: 0, error: 'IndexedDB পাওয়া যায়নি' };
      }

      const kachis = payload.kachis || [];
      const rows = payload.rows || [];
      const customers = payload.customers || [];
      const auditLogs = payload.auditLogs || [];
      const syncItems = payload.syncItems || [];
      const metaEntries = payload.metaEntries || [];

      const totalItems =
        kachis.length +
        rows.length +
        customers.length +
        auditLogs.length +
        syncItems.length +
        metaEntries.length;

      if (totalItems === 0) {
        return { success: true, writtenCount: 0 };
      }

      // If total items fit comfortably in one atomic transaction (<= 250 records), write atomically
      if (totalItems <= 250) {
        return await this.executeSingleDirtyTransaction(db, {
          kachis,
          rows,
          customers,
          auditLogs,
          syncItems,
          metaEntries,
        });
      }

      // Otherwise chunk into safe batched transactions to avoid browser memory/timeout limits
      let writtenCount = 0;
      const batchSize = 100;

      for (let i = 0; i < kachis.length; i += batchSize) {
        const chunk = kachis.slice(i, i + batchSize);
        const res = await this.executeSingleDirtyTransaction(db, { kachis: chunk });
        if (!res.success) return { ...res, writtenCount };
        writtenCount += res.writtenCount;
      }

      const rowBatchSize = 250;
      for (let i = 0; i < rows.length; i += rowBatchSize) {
        const chunk = rows.slice(i, i + rowBatchSize);
        const res = await this.executeSingleDirtyTransaction(db, { rows: chunk });
        if (!res.success) return { ...res, writtenCount };
        writtenCount += res.writtenCount;
      }

      for (let i = 0; i < customers.length; i += 200) {
        const chunk = customers.slice(i, i + 200);
        const res = await this.executeSingleDirtyTransaction(db, { customers: chunk });
        if (!res.success) return { ...res, writtenCount };
        writtenCount += res.writtenCount;
      }

      for (let i = 0; i < auditLogs.length; i += 200) {
        const chunk = auditLogs.slice(i, i + 200);
        const res = await this.executeSingleDirtyTransaction(db, { auditLogs: chunk });
        if (!res.success) return { ...res, writtenCount };
        writtenCount += res.writtenCount;
      }

      for (let i = 0; i < syncItems.length; i += 200) {
        const chunk = syncItems.slice(i, i + 200);
        const res = await this.executeSingleDirtyTransaction(db, { syncItems: chunk });
        if (!res.success) return { ...res, writtenCount };
        writtenCount += res.writtenCount;
      }

      if (metaEntries.length > 0) {
        const res = await this.executeSingleDirtyTransaction(db, { metaEntries });
        if (!res.success) return { ...res, writtenCount };
        writtenCount += res.writtenCount;
      }

      return { success: true, writtenCount };
    } catch (e) {
      const info = this.formatTxError(e);
      console.warn('[IndexedDB] saveDirtyEntities error:', e);
      return { success: false, writtenCount: 0, error: info.message, isQuotaError: info.isQuotaError };
    }
  }

  private executeSingleDirtyTransaction(
    db: IDBDatabase,
    payload: DirtySavePayload
  ): Promise<SaveTransactionResult> {
    return new Promise((resolve) => {
      try {
        const storeNames: string[] = [];
        if (payload.kachis && payload.kachis.length > 0) storeNames.push('kachis');
        if (payload.rows && payload.rows.length > 0) storeNames.push('toka_rows');
        if (payload.customers && payload.customers.length > 0) storeNames.push('customers');
        if (payload.auditLogs && payload.auditLogs.length > 0) storeNames.push('audit_logs');
        if (payload.syncItems && payload.syncItems.length > 0) storeNames.push('sync_queue');
        if (payload.metaEntries && payload.metaEntries.length > 0) storeNames.push('meta');

        if (storeNames.length === 0) {
          resolve({ success: true, writtenCount: 0 });
          return;
        }

        const tx = db.transaction(storeNames, 'readwrite');
        let writtenCount = 0;

        if (payload.kachis && payload.kachis.length > 0) {
          const kachiStore = tx.objectStore('kachis');
          for (const k of payload.kachis) {
            kachiStore.put(k);
            writtenCount++;
          }
        }

        if (payload.rows && payload.rows.length > 0) {
          const rowStore = tx.objectStore('toka_rows');
          for (const r of payload.rows) {
            rowStore.put({ ...r, kachiId: r.kachiId || '' });
            writtenCount++;
          }
        }

        if (payload.customers && payload.customers.length > 0) {
          const custStore = tx.objectStore('customers');
          for (const c of payload.customers) {
            custStore.put(c);
            writtenCount++;
          }
        }

        if (payload.auditLogs && payload.auditLogs.length > 0) {
          const auditStore = tx.objectStore('audit_logs');
          for (const log of payload.auditLogs) {
            auditStore.put(log);
            writtenCount++;
          }
        }

        if (payload.syncItems && payload.syncItems.length > 0) {
          const queueStore = tx.objectStore('sync_queue');
          for (const item of payload.syncItems) {
            queueStore.put(item);
            writtenCount++;
          }
        }

        if (payload.metaEntries && payload.metaEntries.length > 0) {
          const metaStore = tx.objectStore('meta');
          for (const entry of payload.metaEntries) {
            metaStore.put({
              key: entry.key,
              data: entry.data,
              updatedAt: new Date().toISOString(),
            });
            writtenCount++;
          }
        }

        tx.oncomplete = () => resolve({ success: true, writtenCount });
        tx.onerror = () => {
          const info = this.formatTxError(tx.error);
          resolve({
            success: false,
            writtenCount: 0,
            error: info.message,
            isQuotaError: info.isQuotaError,
          });
        };
        tx.onabort = () => {
          const info = this.formatTxError(tx.error || new Error('Transaction aborted'));
          resolve({
            success: false,
            writtenCount: 0,
            error: info.message,
            isQuotaError: info.isQuotaError,
          });
        };
      } catch (err) {
        const info = this.formatTxError(err);
        resolve({
          success: false,
          writtenCount: 0,
          error: info.message,
          isQuotaError: info.isQuotaError,
        });
      }
    });
  }

  /**
   * Batched save of full kachis list (used on initial migration, bulk import, or full sync).
   */
  public async saveKachisBatched(kachis: Kachi[], batchSize: number = 100): Promise<SaveTransactionResult> {
    try {
      const db = await this.initDB();
      if (!db) return { success: false, writtenCount: 0, error: 'IndexedDB পাওয়া যায়নি' };

      let totalWritten = 0;
      for (let i = 0; i < kachis.length; i += batchSize) {
        const batchKachis = kachis.slice(i, i + batchSize);
        const batchRows: KachiRow[] = [];
        for (const kachi of batchKachis) {
          if (Array.isArray(kachi.rows)) {
            for (const row of kachi.rows) {
              batchRows.push({ ...row, kachiId: kachi.id });
            }
          }
        }
        const res = await this.executeSingleDirtyTransaction(db, {
          kachis: batchKachis,
          rows: batchRows,
        });
        if (!res.success) {
          return { ...res, writtenCount: totalWritten };
        }
        totalWritten += res.writtenCount;
      }

      return { success: true, writtenCount: totalWritten };
    } catch (e) {
      const info = this.formatTxError(e);
      console.warn('[IndexedDB] saveKachisBatched error:', e);
      return { success: false, writtenCount: 0, error: info.message, isQuotaError: info.isQuotaError };
    }
  }

  public async saveKachis(kachis: Kachi[]): Promise<boolean> {
    const res = await this.saveKachisBatched(kachis, 100);
    return res.success;
  }

  /**
   * Reads both `kachis` and `toka_rows` stores and reconciles them so
   * even an incremental row-only update is never missed.
   */
  public async getKachisReconciled(): Promise<Kachi[] | null> {
    try {
      const db = await this.initDB();
      if (!db) return null;

      return new Promise((resolve) => {
        try {
          const tx = db.transaction(['kachis', 'toka_rows'], 'readonly');
          const kachiStore = tx.objectStore('kachis');
          const rowStore = tx.objectStore('toka_rows');

          const kachiReq = kachiStore.getAll();
          const rowReq = rowStore.getAll();

          let kachisResult: Kachi[] = [];
          let rowsResult: KachiRow[] = [];

          kachiReq.onsuccess = () => {
            kachisResult = (kachiReq.result as Kachi[]) || [];
          };
          rowReq.onsuccess = () => {
            rowsResult = (rowReq.result as KachiRow[]) || [];
          };

          tx.oncomplete = () => {
            if (kachisResult.length === 0 && rowsResult.length === 0) {
              resolve(null);
              return;
            }

            // Index rows by kachiId
            const rowsByKachiId = new Map<string, KachiRow[]>();
            for (const row of rowsResult) {
              const kid = row.kachiId || '';
              if (!kid) continue;
              const arr = rowsByKachiId.get(kid);
              if (arr) arr.push(row);
              else rowsByKachiId.set(kid, [row]);
            }

            const reconciled: Kachi[] = kachisResult.map((kachi) => {
              const storeRows = rowsByKachiId.get(kachi.id);
              if (!storeRows || storeRows.length === 0) {
                return kachi;
              }
              const rowMap = new Map<string, KachiRow>();
              const orderIds: string[] = [];

              if (Array.isArray(kachi.rows)) {
                for (const r of kachi.rows) {
                  rowMap.set(r.id, r);
                  orderIds.push(r.id);
                }
              }

              for (const sr of storeRows) {
                const existing = rowMap.get(sr.id);
                if (!existing) {
                  rowMap.set(sr.id, sr);
                  orderIds.push(sr.id);
                } else {
                  const srVer = sr.version || 0;
                  const exVer = existing.version || 0;
                  const srTime = sr.updatedAt ? Date.parse(sr.updatedAt) : 0;
                  const exTime = existing.updatedAt ? Date.parse(existing.updatedAt) : 0;
                  if (srVer > exVer || (srVer === exVer && srTime > exTime)) {
                    rowMap.set(sr.id, sr);
                  }
                }
              }

              const mergedRows = orderIds.map((id) => rowMap.get(id)!).filter(Boolean);
              return { ...kachi, rows: mergedRows };
            });

            // Sort chronologically by createdAt (oldest first to preserve insertion order)
            reconciled.sort((a, b) => {
              const tA = a.createdAt ? Date.parse(a.createdAt) : 0;
              const tB = b.createdAt ? Date.parse(b.createdAt) : 0;
              if (tA !== tB) return tA - tB;
              return a.id.localeCompare(b.id);
            });

            resolve(reconciled.length > 0 ? reconciled : null);
          };

          tx.onerror = () => resolve(null);
        } catch (err) {
          console.warn('[IndexedDB] getKachisReconciled tx error:', err);
          resolve(null);
        }
      });
    } catch (e) {
      console.warn('[IndexedDB] getKachisReconciled error:', e);
      return null;
    }
  }

  public async getKachis(): Promise<Kachi[] | null> {
    return this.getKachisReconciled();
  }

  public async deleteKachiPermanently(kachiId: string, rowIds: string[] = []): Promise<boolean> {
    try {
      const db = await this.initDB();
      if (!db) return false;

      return await new Promise((resolve) => {
        try {
          const tx = db.transaction(['kachis', 'toka_rows'], 'readwrite');
          const kachiStore = tx.objectStore('kachis');
          const rowStore = tx.objectStore('toka_rows');

          kachiStore.delete(kachiId);

          const deletedRowIds = new Set<string>(rowIds);
          for (const rid of deletedRowIds) {
            if (rid) rowStore.delete(rid);
          }

          if (rowStore.indexNames.contains('kachiId')) {
            const idx = rowStore.index('kachiId');
            const keysReq = idx.getAllKeys(IDBKeyRange.only(kachiId));
            keysReq.onsuccess = () => {
              const keys = keysReq.result || [];
              for (const key of keys) {
                rowStore.delete(key);
              }
            };
          }

          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
          tx.onabort = () => resolve(false);
        } catch (err) {
          console.warn('[IndexedDB] deleteKachiPermanently tx error:', err);
          resolve(false);
        }
      });
    } catch (e) {
      console.warn('[IndexedDB] deleteKachiPermanently error:', e);
      return false;
    }
  }

  /** Removes rows from the `toka_rows` store (e.g. rows another device deleted) so a reload cannot bring them back. */
  public async deleteRowsPermanently(rowIds: string[]): Promise<boolean> {
    const ids = rowIds.filter(Boolean);
    if (ids.length === 0) return true;
    try {
      const db = await this.initDB();
      if (!db) return false;
      return await new Promise((resolve) => {
        try {
          const tx = db.transaction(['toka_rows'], 'readwrite');
          const rowStore = tx.objectStore('toka_rows');
          for (const id of ids) rowStore.delete(id);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
          tx.onabort = () => resolve(false);
        } catch (err) {
          console.warn('[IndexedDB] deleteRowsPermanently tx error:', err);
          resolve(false);
        }
      });
    } catch (e) {
      console.warn('[IndexedDB] deleteRowsPermanently error:', e);
      return false;
    }
  }

  public async deleteRowPermanently(updatedKachi: Kachi, rowId: string): Promise<boolean> {
    try {
      const db = await this.initDB();
      if (!db) return false;

      return await new Promise((resolve) => {
        try {
          const tx = db.transaction(['kachis', 'toka_rows'], 'readwrite');
          const kachiStore = tx.objectStore('kachis');
          const rowStore = tx.objectStore('toka_rows');

          kachiStore.put(updatedKachi);
          rowStore.delete(rowId);

          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
          tx.onabort = () => resolve(false);
        } catch (err) {
          console.warn('[IndexedDB] deleteRowPermanently tx error:', err);
          resolve(false);
        }
      });
    } catch (e) {
      console.warn('[IndexedDB] deleteRowPermanently error:', e);
      return false;
    }
  }

  public async saveSyncQueue(items: SyncQueueItem[]): Promise<boolean> {
    try {
      const db = await this.initDB();
      if (!db) return false;
      const res = await this.saveDirtyEntities({ syncItems: items });
      return res.success;
    } catch (e) {
      console.warn('[IndexedDB] saveSyncQueue error:', e);
      return false;
    }
  }

  public async getSyncQueue(): Promise<SyncQueueItem[] | null> {
    try {
      const db = await this.initDB();
      if (!db) return null;

      return new Promise((resolve) => {
        const tx = db.transaction('sync_queue', 'readonly');
        const store = tx.objectStore('sync_queue');
        const req = store.getAll();

        req.onsuccess = () => {
          resolve((req.result as SyncQueueItem[]) || []);
        };
        req.onerror = () => resolve(null);
      });
    } catch (e) {
      console.warn('[IndexedDB] getSyncQueue error:', e);
      return null;
    }
  }

  public async saveAuditLogs(logs: TokaAuditRecord[]): Promise<boolean> {
    try {
      const db = await this.initDB();
      if (!db) return false;
      // Persist recent delta or full batch safely without stripping historical logs
      const res = await this.saveDirtyEntities({ auditLogs: logs });
      return res.success;
    } catch (e) {
      console.warn('[IndexedDB] saveAuditLogs error:', e);
      return false;
    }
  }

  public async getAuditLogs(): Promise<TokaAuditRecord[] | null> {
    try {
      const db = await this.initDB();
      if (!db) return null;

      return new Promise((resolve) => {
        const tx = db.transaction('audit_logs', 'readonly');
        const store = tx.objectStore('audit_logs');
        const req = store.getAll();
        req.onsuccess = () => {
          const logs = (req.result as TokaAuditRecord[]) || [];
          logs.sort((a, b) => (a.timestamp || '').localeCompare(b.timestamp || ''));
          resolve(logs);
        };
        req.onerror = () => resolve(null);
      });
    } catch (e) {
      console.warn('[IndexedDB] getAuditLogs error:', e);
      return null;
    }
  }

  public async saveCustomers(customers: Customer[]): Promise<boolean> {
    try {
      const db = await this.initDB();
      if (!db) return false;
      const res = await this.saveDirtyEntities({
        customers,
        metaEntries: [{ key: 'customers_backup', data: customers }],
      });
      return res.success;
    } catch (e) {
      console.warn('[IndexedDB] saveCustomers error:', e);
      return false;
    }
  }

  public async getCustomersBackup(): Promise<Customer[] | null> {
    try {
      const db = await this.initDB();
      if (!db) return null;
      return new Promise((resolve) => {
        const storeNames = db.objectStoreNames.contains('customers')
          ? ['customers', 'meta']
          : ['meta'];
        const tx = db.transaction(storeNames, 'readonly');
        let storeCustomers: Customer[] = [];
        let metaCustomers: Customer[] = [];

        if (storeNames.includes('customers')) {
          const cReq = tx.objectStore('customers').getAll();
          cReq.onsuccess = () => {
            storeCustomers = (cReq.result as Customer[]) || [];
          };
        }

        const mReq = tx.objectStore('meta').get('customers_backup');
        mReq.onsuccess = () => {
          const res = mReq.result as { key: string; data: Customer[] } | undefined;
          if (res && Array.isArray(res.data)) {
            metaCustomers = res.data;
          }
        };

        tx.oncomplete = () => {
          if (storeCustomers.length === 0 && metaCustomers.length === 0) {
            resolve(null);
            return;
          }
          const map = new Map<string, Customer>();
          metaCustomers.forEach((c) => map.set(c.customerId, c));
          storeCustomers.forEach((c) => map.set(c.customerId, c));
          resolve(Array.from(map.values()));
        };
        tx.onerror = () => resolve(null);
      });
    } catch (e) {
      console.warn('[IndexedDB] getCustomersBackup error:', e);
      return null;
    }
  }

  public async saveMetaValue(key: string, data: unknown): Promise<boolean> {
    try {
      const db = await this.initDB();
      if (!db) return false;
      const res = await this.saveDirtyEntities({ metaEntries: [{ key, data }] });
      return res.success;
    } catch (e) {
      console.warn(`[IndexedDB] saveMetaValue(${key}) error:`, e);
      return false;
    }
  }

  public async getMetaValue<T = unknown>(key: string): Promise<T | null> {
    try {
      const db = await this.initDB();
      if (!db) return null;
      return new Promise((resolve) => {
        const tx = db.transaction('meta', 'readonly');
        const store = tx.objectStore('meta');
        const req = store.get(key);
        req.onsuccess = () => {
          const res = req.result as { key: string; data: T } | undefined;
          resolve(res !== undefined ? res.data : null);
        };
        req.onerror = () => resolve(null);
      });
    } catch (e) {
      console.warn(`[IndexedDB] getMetaValue(${key}) error:`, e);
      return null;
    }
  }

  public async saveBackupSnapshotRecord(record: LocalBackupRecord): Promise<boolean> {
    try {
      const db = await this.initDB();
      if (!db || !db.objectStoreNames.contains('backups')) return false;
      return new Promise((resolve) => {
        const tx = db.transaction('backups', 'readwrite');
        tx.objectStore('backups').put(record);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
    } catch (e) {
      console.warn('[IndexedDB] saveBackupSnapshotRecord error:', e);
      return false;
    }
  }

  public async getBackupSnapshotRecords(): Promise<LocalBackupRecord[]> {
    try {
      const db = await this.initDB();
      if (!db || !db.objectStoreNames.contains('backups')) return [];
      return new Promise((resolve) => {
        const tx = db.transaction('backups', 'readonly');
        const req = tx.objectStore('backups').getAll();
        req.onsuccess = () => {
          const list = (req.result as LocalBackupRecord[]) || [];
          list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          resolve(list);
        };
        req.onerror = () => resolve([]);
      });
    } catch (e) {
      console.warn('[IndexedDB] getBackupSnapshotRecords error:', e);
      return [];
    }
  }

  public async getBackupSnapshotById(id: string): Promise<LocalBackupRecord | null> {
    try {
      const db = await this.initDB();
      if (!db || !db.objectStoreNames.contains('backups')) return null;
      return new Promise((resolve) => {
        const tx = db.transaction('backups', 'readonly');
        const req = tx.objectStore('backups').get(id);
        req.onsuccess = () => resolve((req.result as LocalBackupRecord) || null);
        req.onerror = () => resolve(null);
      });
    } catch (e) {
      console.warn('[IndexedDB] getBackupSnapshotById error:', e);
      return null;
    }
  }

  public async getStorageEstimate(): Promise<{ usageBytes: number; quotaBytes: number } | null> {
    try {
      if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.estimate === 'function') {
        const est = await navigator.storage.estimate();
        return {
          usageBytes: est.usage || 0,
          quotaBytes: est.quota || 0,
        };
      }
      return null;
    } catch {
      return null;
    }
  }

  public isDbAvailable(): boolean {
    return this.isSupported && this.db !== null;
  }
}

export const indexedDbService = new IndexedDbService();

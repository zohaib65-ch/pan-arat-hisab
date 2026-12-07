/**
 * Restore / মুছে ফেলা হিসাব Manager
 * Manages soft-deleted Toka rows, Kachis, Cash Receipts, Cash Expenses, and Baki entries.
 * Allows super_admin to audit, review, and restore deleted records without duplicating ledger balances.
 */

import { invalidateView } from '@/src/lib/viewStore';
import { storageService, type DeletedItem } from '../../services/storage/storageService';
import { toBengaliNumber } from '../../utils/bengali';
import { showToast } from '../baki/bakiManager';

const RESTORE_PAGE_LIMIT = 50;
export type RestoreCategory = 'all' | 'row' | 'kachi' | 'cash_receipt' | 'cash_expense' | 'due' | 'payment';
let activeCategoryFilter: RestoreCategory = 'all';
let searchQuery: string = '';
let restorePageLimit: number = RESTORE_PAGE_LIMIT;
let restoreSearchDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let pendingRestoreItem: DeletedItem | null = null;
let pendingPermanentDeleteItem: DeletedItem | null = null;

function filterDeletedItemsList(allDeletedItems: DeletedItem[]): DeletedItem[] {
  const q = searchQuery.trim().toLowerCase();
  const filtered: DeletedItem[] = [];
  for (let i = 0; i < allDeletedItems.length; i++) {
    const item = allDeletedItems[i];
    if (activeCategoryFilter === 'due' || activeCategoryFilter === 'payment') {
      if (item.type !== 'due' && item.type !== 'payment') continue;
    } else if (activeCategoryFilter !== 'all' && item.type !== activeCategoryFilter) {
      continue;
    }
    if (q) {
      if (
        !item.title.toLowerCase().includes(q) &&
        !item.detail.toLowerCase().includes(q) &&
        !item.date.toLowerCase().includes(q) &&
        !item.deletedBy.toLowerCase().includes(q)
      ) {
        continue;
      }
    }
    filtered.push(item);
  }
  return filtered;
}

export interface StorageDiagnosticsView {
  activeKachisCount: number;
  kachisCount: number;
  activeRowsCount: number;
  rowsCount: number;
  customersCount: number;
  localStorageUsedKB: number;
  localStorageLimitReached: boolean;
  idbUsedMB: string;
  idbQuotaMB: string;
}

export interface LocalBackupView {
  id: string;
  label: string;
  createdAt: string | number;
  summary: { kachis: number; rows: number; customers: number };
}

export interface BackupDiagnosticsState {
  status: 'loading' | 'ready' | 'error';
  stats: StorageDiagnosticsView | null;
  backups: LocalBackupView[] | null;
}

let backupDiagnostics: BackupDiagnosticsState = { status: 'loading', stats: null, backups: null };

export interface RestoreViewModel {
  isAdmin: boolean;
  total: number;
  counts: Record<'all' | 'row' | 'kachi' | 'cash_receipt' | 'cash_expense' | 'due', number>;
  activeCategory: RestoreCategory;
  searchQuery: string;
  filteredCount: number;
  visibleItems: DeletedItem[];
  remaining: number;
}

/** Pure view model for the restore screen (no DOM). */
export function getRestoreViewModel(): RestoreViewModel {
  const isAdmin = storageService.canPerformAction('restore', 'view');
  const counts = { all: 0, row: 0, kachi: 0, cash_receipt: 0, cash_expense: 0, due: 0 };
  if (!isAdmin) {
    return { isAdmin, total: 0, counts, activeCategory: activeCategoryFilter, searchQuery, filteredCount: 0, visibleItems: [], remaining: 0 };
  }
  const allDeletedItems = storageService.getDeletedItems();
  counts.all = allDeletedItems.length;
  for (let i = 0; i < allDeletedItems.length; i++) {
    const t = allDeletedItems[i].type;
    if (t === 'row') counts.row++;
    else if (t === 'kachi') counts.kachi++;
    else if (t === 'cash_receipt') counts.cash_receipt++;
    else if (t === 'cash_expense') counts.cash_expense++;
    else if (t === 'due' || t === 'payment') counts.due++;
  }
  const filtered = filterDeletedItemsList(allDeletedItems);
  const visibleCount = Math.min(filtered.length, restorePageLimit);
  return {
    isAdmin,
    total: allDeletedItems.length,
    counts,
    activeCategory: activeCategoryFilter,
    searchQuery,
    filteredCount: filtered.length,
    visibleItems: filtered.slice(0, visibleCount),
    remaining: filtered.length - visibleCount,
  };
}

export function getBackupDiagnosticsState(): BackupDiagnosticsState {
  return backupDiagnostics;
}

/** Items currently shown in the restore / permanent-delete confirmation modals. */
export function getPendingRestoreItems(): { restore: DeletedItem | null; permanentDelete: DeletedItem | null } {
  return { restore: pendingRestoreItem, permanentDelete: pendingPermanentDeleteItem };
}

export function loadMoreRestoreItems(): void {
  restorePageLimit += RESTORE_PAGE_LIMIT;
  renderRestoreRowsOnly();
}

export function renderRestoreRowsOnly(): void {
  invalidateView('restore');
}

function updateRestoreNavBadge(): void {
  const badgeEl = document.getElementById('nav-restore-count');
  if (!badgeEl) return;
  const count = storageService.getDeletedItems().length;
  if (count > 0) {
    badgeEl.textContent = toBengaliNumber(count);
    badgeEl.style.display = 'inline-flex';
  } else {
    badgeEl.style.display = 'none';
  }
}

export function renderRestoreView(): void {
  const isAdmin = storageService.canPerformAction('restore', 'view');
  if (isAdmin) updateRestoreNavBadge();
  invalidateView('restore');
  if (isAdmin) void refreshBackupDiagnosticsUI();
}

async function refreshBackupDiagnosticsUI(): Promise<void> {
  try {
    const diag = await storageService.getStorageDiagnosticsSummary();
    const stats: StorageDiagnosticsView = {
      activeKachisCount: diag.activeKachisCount,
      kachisCount: diag.kachisCount,
      activeRowsCount: diag.activeRowsCount,
      rowsCount: diag.rowsCount,
      customersCount: diag.customersCount,
      localStorageUsedKB: diag.localStorageUsedKB,
      localStorageLimitReached: diag.localStorageLimitReached,
      idbUsedMB: (diag.idbUsageBytes / (1024 * 1024)).toFixed(2),
      idbQuotaMB: diag.idbQuotaBytes > 0 ? (diag.idbQuotaBytes / (1024 * 1024)).toFixed(0) : 'প্রচুর',
    };
    backupDiagnostics = { ...backupDiagnostics, status: 'ready', stats };
    invalidateView('restore-backup');
    const backups = await storageService.listLocalBackups();
    backupDiagnostics = { ...backupDiagnostics, backups: backups.slice(0, 10) };
  } catch (err) {
    backupDiagnostics = { ...backupDiagnostics, status: 'error' };
    console.warn('[RestoreManager] backup diagnostics error:', err);
  }
  invalidateView('restore-backup');
}

export async function exportFullBackupJson(): Promise<void> {
  await storageService.waitForAllPendingSaves();
  const snapshot = storageService.createExportSnapshot();
  const json = JSON.stringify(snapshot, null, 2);
  const verification = storageService.verifyBackupSnapshot(json);
  if (!verification.valid) {
    showToast(`ব্যাকআপ যাচাই ব্যর্থ: ${verification.error || 'অজানা ত্রুটি'}`, 'error');
    return;
  }

  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  a.href = url;
  a.download = `toka-hisab-backup-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  showToast(
    `সম্পূর্ণ JSON ব্যাকআপ ডাউনলোড হয়েছে (${toBengaliNumber(verification.stats.kachisCount)} কাঁচি, ${toBengaliNumber(verification.stats.rowsCount)} এন্ট্রি)।`,
    'success'
  );
}

export async function createLocalSnapshotBackup(): Promise<void> {
  const res = await storageService.createVerifiedLocalBackup('অ্যাডমিন ম্যানুয়াল ব্যাকআপ');
  if (res.success && res.record) {
    showToast(
      `যাচাইকৃত লোকাল স্ন্যাপশট সংরক্ষিত (${toBengaliNumber(res.record.summary.kachis)} কাঁচি, ${toBengaliNumber(res.record.summary.rows)} এন্ট্রি)`,
      'success'
    );
    await refreshBackupDiagnosticsUI();
  } else {
    showToast(res.error || 'স্ন্যাপশট সংরক্ষণ ব্যর্থ হয়েছে', 'error');
  }
}

export async function restoreLocalSnapshotBackup(backupId: string): Promise<void> {
  const res = await storageService.restoreFromLocalBackup(backupId, 'merge');
  if (res.success) {
    showToast(res.message, 'success');
    renderRestoreView();
  } else {
    showToast(res.message, 'error');
  }
}

export async function handleBackupFileImport(input: HTMLInputElement, mode: 'merge' | 'replace' = 'merge'): Promise<void> {
  const file = input.files && input.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    const res = await storageService.importBackupSnapshot(text, mode);
    if (res.success) {
      showToast(res.message, 'success');
      renderRestoreView();
    } else {
      showToast(res.message, 'error');
    }
  } catch (err) {
    showToast(err instanceof Error ? err.message : 'ফাইল পড়া যায়নি', 'error');
  } finally {
    input.value = '';
  }
}

export function setRestoreCategoryFilter(cat: RestoreCategory): void {
  activeCategoryFilter = cat;
  restorePageLimit = RESTORE_PAGE_LIMIT;
  renderRestoreView();
}

export function handleRestoreSearch(q: string): void {
  searchQuery = q;
  restorePageLimit = RESTORE_PAGE_LIMIT;
  if (restoreSearchDebounceTimer) {
    clearTimeout(restoreSearchDebounceTimer);
  }
  restoreSearchDebounceTimer = setTimeout(() => {
    restoreSearchDebounceTimer = null;
    renderRestoreRowsOnly();
  }, 100);
}

export function openRestoreConfirmModal(type: DeletedItem['type'], id: string, parentId?: string): void {
  const allDeletedItems = storageService.getDeletedItems();
  const target = allDeletedItems.find(
    (i) => i.type === type && i.id === id && (!parentId || (i.parentId || '') === parentId)
  );
  if (!target) {
    showToast('রেকর্ডটি পাওয়া যায়নি', 'error');
    return;
  }

  pendingRestoreItem = target;
  const modal = document.getElementById('modal-restore-confirm');
  if (!modal) return;

  invalidateView('restore-modal');
  modal.classList.add('active');
}

export function closeRestoreConfirmModal(): void {
  const modal = document.getElementById('modal-restore-confirm');
  if (modal) modal.classList.remove('active');
  pendingRestoreItem = null;
}

export function confirmRestoreItem(): void {
  if (!pendingRestoreItem) return;

  const { type, id, parentId } = pendingRestoreItem;
  let success = false;

  if (type === 'row' && parentId) {
    success = storageService.restoreKachiRow(parentId, id);
  } else if (type === 'kachi') {
    success = storageService.restoreKachi(id);
  } else if (type === 'cash_receipt') {
    success = storageService.restoreCashReceipt(id);
  } else if (type === 'cash_expense') {
    success = storageService.restoreCashExpense(id);
  } else if (type === 'due' && parentId) {
    success = storageService.restoreDueEntry(parentId, id);
  } else if (type === 'payment' && parentId) {
    success = storageService.restorePaymentEntry(parentId, id);
  }

  if (success) {
    showToast(`রেকর্ডটি সফলভাবে পুনরুদ্ধার (Restore) করা হয়েছে!`, 'success');
    closeRestoreConfirmModal();
    renderRestoreView();
  } else {
    showToast('পুনরুদ্ধার ব্যর্থ হয়েছে বা অনুমতি নেই', 'error');
  }
}

export function openPermanentDeleteConfirmModal(
  type: DeletedItem['type'],
  id: string,
  parentId?: string
): void {
  if (!storageService.canPerformAction('restore', 'delete')) {
    showToast('অননুমোদিত: স্থায়ীভাবে মুছে ফেলার অনুমতি নেই', 'error');
    return;
  }

  const allDeletedItems = storageService.getDeletedItems();
  const target = allDeletedItems.find(
    (i) => i.type === type && i.id === id && (!parentId || (i.parentId || '') === parentId)
  );
  if (!target) {
    showToast('রেকর্ডটি পাওয়া যায়নি', 'error');
    return;
  }

  pendingPermanentDeleteItem = target;
  const modal = document.getElementById('modal-permanent-delete-confirm');
  if (!modal) return;

  invalidateView('restore-modal');
  modal.classList.add('active');
}

export function closePermanentDeleteConfirmModal(): void {
  const modal = document.getElementById('modal-permanent-delete-confirm');
  if (modal) modal.classList.remove('active');
  pendingPermanentDeleteItem = null;
}

export function confirmPermanentDeleteItem(): void {
  if (!pendingPermanentDeleteItem) return;

  const { type, id, parentId } = pendingPermanentDeleteItem;
  const success = storageService.permanentlyDeleteDeletedItem(type, id, parentId);

  if (success) {
    showToast('রেকর্ডটি স্থায়ীভাবে মুছে ফেলা হয়েছে!', 'success');
    closePermanentDeleteConfirmModal();
    renderRestoreView();
  } else {
    showToast('স্থায়ীভাবে মুছে ফেলা ব্যর্থ হয়েছে বা অনুমতি নেই', 'error');
  }
}

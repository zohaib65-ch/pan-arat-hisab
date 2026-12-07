/**
 * Admin Live Dashboard Manager
 * Provides centralized real-time monitoring of staff assignments, active kachis,
 * sync queue health, and transparent offline-first status.
 */

import { toast } from 'sonner';
import { invalidateView } from '@/src/lib/viewStore';
import { storageService } from '../../services/storage/storageService';
import { authService } from '../../services/auth/authService';
import { syncService } from '../../services/sync/syncService';
import {
  toBengaliNumber,
  getFormattedBengaliDate,
  getFormattedBengaliTime,
  parseBengaliOrEnglishNumber,
  toCanonicalDateKey,
  toDisplayDate,
} from '../../utils/bengali';
import { formatCustomerCode, calculateRowTotal } from '../../utils/calculations';
import { switchView } from '../common/navigation';
import { showToast } from '../baki/bakiManager';
import type { Kachi } from '../../types/index';
import { compileKotiyanCustomerData, setKotiyanKachiFilter, setKotiyanDateRange } from '../kotiyan/kotiyanManager';

export type DashboardDateFilterMode = 'today' | 'range';

let currentDashboardDateFilterMode: DashboardDateFilterMode = 'today';
let currentDashboardFromDate: string = toCanonicalDateKey(new Date());
let currentDashboardToDate: string = toCanonicalDateKey(new Date());
let adminKachiStaffFilter: string = 'all';
const DASHBOARD_KACHI_PAGE_SIZE = 30;
let dashboardKachiLimit = DASHBOARD_KACHI_PAGE_SIZE;

// Multi-Kachi selection state for Kotiyan
const selectedKachiIdsForKotiyan = new Set<string>();

export function loadMoreDashboardKachis(): void {
  dashboardKachiLimit += DASHBOARD_KACHI_PAGE_SIZE;
  renderAdminDashboard();
}

function formatDashboardDateWithDash(dateInput: string): string {
  const canonical = toCanonicalDateKey(dateInput);
  if (!canonical) return toDisplayDate(dateInput, true);
  return toDisplayDate(canonical, true).replace(/\//g, '-');
}

export function getDashboardDateFilterState(): {
  mode: DashboardDateFilterMode;
  fromDate: string;
  toDate: string;
  isMultiDay: boolean;
  displayDate: string;
} {
  const todayKey = toCanonicalDateKey(new Date());
  if (currentDashboardDateFilterMode === 'today') {
    return {
      mode: 'today',
      fromDate: todayKey,
      toDate: todayKey,
      isMultiDay: false,
      displayDate: toDisplayDate(todayKey, true),
    };
  }
  const f = toCanonicalDateKey(currentDashboardFromDate) || toCanonicalDateKey(currentDashboardToDate) || todayKey;
  const t = toCanonicalDateKey(currentDashboardToDate) || f;
  const [fromKey, toKey] = f <= t ? [f, t] : [t, f];
  const isMultiDay = Boolean(fromKey && toKey && fromKey !== toKey);
  return {
    mode: 'range',
    fromDate: fromKey,
    toDate: toKey,
    isMultiDay,
    displayDate: isMultiDay
      ? `${formatDashboardDateWithDash(fromKey)} থেকে ${formatDashboardDateWithDash(toKey)}`
      : toDisplayDate(fromKey, true),
  };
}

function getDashboardDateFilteredKachis() {
  const scope = getDashboardDateFilterState();
  const rawKachis = storageService.getKachis({ fromDate: scope.fromDate, toDate: scope.toDate });
  return authService.isAuthenticated()
    ? rawKachis.filter((k) => storageService.canAccessKachiForCurrentUser(k))
    : rawKachis;
}

function pruneSelectionToVisibleDashboardKachis(): void {
  const visibleIds = new Set(getDashboardDateFilteredKachis().map((k) => k.id));
  for (const id of Array.from(selectedKachiIdsForKotiyan)) {
    if (!visibleIds.has(id)) {
      selectedKachiIdsForKotiyan.delete(id);
    }
  }
}

export function setDashboardDateFilter(mode: DashboardDateFilterMode, shouldRender: boolean = true): void {
  const todayKey = toCanonicalDateKey(new Date());
  currentDashboardDateFilterMode = mode === 'range' ? 'range' : 'today';
  dashboardKachiLimit = DASHBOARD_KACHI_PAGE_SIZE;
  if (currentDashboardDateFilterMode === 'today') {
    currentDashboardFromDate = todayKey;
    currentDashboardToDate = todayKey;
  } else {
    if (!toCanonicalDateKey(currentDashboardFromDate)) currentDashboardFromDate = todayKey;
    if (!toCanonicalDateKey(currentDashboardToDate)) currentDashboardToDate = currentDashboardFromDate;
  }
  pruneSelectionToVisibleDashboardKachis();
  if (shouldRender) {
    renderAdminDashboard();
  }
}

export function setDashboardDateRange(fromDate: string, toDate: string, shouldRender: boolean = true): void {
  const todayKey = toCanonicalDateKey(new Date());
  const f = toCanonicalDateKey(fromDate);
  const t = toCanonicalDateKey(toDate);
  if (!f && !t) {
    setDashboardDateFilter('today', shouldRender);
    return;
  }
  const start = f || t || todayKey;
  const end = t || f || todayKey;
  const [minKey, maxKey] = start <= end ? [start, end] : [end, start];
  currentDashboardDateFilterMode = 'range';
  dashboardKachiLimit = DASHBOARD_KACHI_PAGE_SIZE;
  currentDashboardFromDate = minKey;
  currentDashboardToDate = maxKey;
  pruneSelectionToVisibleDashboardKachis();
  if (shouldRender) {
    renderAdminDashboard();
  }
}

export function applyDashboardDateRange(changedField?: 'from' | 'to', fromValue?: string, toValue?: string): void {
  const fromInput = document.getElementById('dash-from-date-input') as HTMLInputElement | null;
  const toInput = document.getElementById('dash-to-date-input') as HTMLInputElement | null;
  const rawFrom = (fromValue ?? fromInput?.value ?? '').trim();
  const rawTo = (toValue ?? toInput?.value ?? '').trim();

  if (!rawFrom && !rawTo) {
    setDashboardDateFilter('today', true);
    return;
  }

  let f = toCanonicalDateKey(rawFrom);
  let t = toCanonicalDateKey(rawTo);

  if (!f && t) f = t;
  if (!t && f) t = f;
  if (!f && !t) {
    setDashboardDateFilter('today', true);
    return;
  }

  if (f > t) {
    if (changedField === 'from') {
      showToast('শুরু তারিখ শেষ তারিখের পরে হতে পারবে না।', 'warning');
      f = t;
    } else if (changedField === 'to') {
      f = t;
    } else {
      [f, t] = [t, f];
    }
  }

  currentDashboardDateFilterMode = 'range';
  dashboardKachiLimit = DASHBOARD_KACHI_PAGE_SIZE;
  currentDashboardFromDate = f;
  currentDashboardToDate = t;
  pruneSelectionToVisibleDashboardKachis();
  renderAdminDashboard();
}

export function getSelectedKachiIdsForKotiyan(): string[] {
  return Array.from(selectedKachiIdsForKotiyan);
}

function getDisplayedDashboardKachis(kachis: Kachi[] = getDashboardDateFilteredKachis()): Kachi[] {
  return adminKachiStaffFilter === 'all'
    ? kachis
    : kachis.filter((k) => (k.assignedStaffName || '').trim() === adminKachiStaffFilter);
}

export function toggleSelectKachiForKotiyan(kachiId: string, isChecked?: boolean): void {
  const shouldSelect = isChecked !== undefined ? isChecked : !selectedKachiIdsForKotiyan.has(kachiId);
  if (shouldSelect) {
    selectedKachiIdsForKotiyan.add(kachiId);
  } else {
    selectedKachiIdsForKotiyan.delete(kachiId);
  }
  updateKachiSelectionUI();
}

export function selectAllKachisForKotiyan(all: boolean): void {
  const displayedKachis = getDisplayedDashboardKachis();
  if (all) {
    displayedKachis.forEach((k) => selectedKachiIdsForKotiyan.add(k.id));
  } else {
    displayedKachis.forEach((k) => selectedKachiIdsForKotiyan.delete(k.id));
  }
  updateKachiSelectionUI();
}

export function clearSelectedKachisForKotiyan(): void {
  selectedKachiIdsForKotiyan.clear();
  updateKachiSelectionUI();
}

/** Selection state is rendered by React; just re-render the dashboard. */
export function updateKachiSelectionUI(): void {
  invalidateView('dashboard');
}

export function openSingleKachiKotiyan(kachiId: string): void {
  const target = storageService.findKachiById(kachiId);
  if (!target || !storageService.canAccessKachiForCurrentUser(target)) {
    showToast('অননুমোদিত: অন্য স্টাফের কাঁচির খতিয়ান দেখা যাবে না।', 'error');
    return;
  }
  selectedKachiIdsForKotiyan.clear();
  selectedKachiIdsForKotiyan.add(kachiId);
  updateKachiSelectionUI();
  openMultiKachiKotiyanModal(kachiId);
}

export function openMultiKachiKotiyanModal(optSingleKachiId?: string): void {
  if (optSingleKachiId) {
    const target = storageService.findKachiById(optSingleKachiId);
    if (!target || !storageService.canAccessKachiForCurrentUser(target)) {
      showToast('অননুমোদিত: অন্য স্টাফের কাঁচির খতিয়ান দেখা যাবে না।', 'error');
      return;
    }
    selectedKachiIdsForKotiyan.clear();
    selectedKachiIdsForKotiyan.add(optSingleKachiId);
    updateKachiSelectionUI();
  }

  if (selectedKachiIdsForKotiyan.size === 0) {
    toast.warning('অনুগ্রহ করে অন্তত একটি কাঁচি নির্বাচন করুন');
    return;
  }

  const allKachis = storageService.getKachis();
  const selectedKachis = allKachis.filter(
    (k) => selectedKachiIdsForKotiyan.has(k.id) && !k.isVoided && storageService.canAccessKachiForCurrentUser(k)
  );

  if (selectedKachis.length === 0) {
    toast.warning('নির্বাচিত কোনো অনুমোদিত সক্রিয় কাঁচি পাওয়া যায়নি');
    return;
  }

  const modal = document.getElementById('modal-confirm-multi-kachi-kotiyan');
  if (!modal) return;

  const titleEl = document.getElementById('multi-kachi-modal-title');
  const btnConfirm = document.getElementById('btn-confirm-multi-kachi-generate');

  const count = selectedKachis.length;
  const isSingle = count === 1;

  if (titleEl) {
    titleEl.textContent = isSingle
      ? 'কাঁচি খতিয়ান নিশ্চিতকরণ (১টি কাঁচি)'
      : `সম্মিলিত কাঁচি খতিয়ান নিশ্চিতকরণ (${toBengaliNumber(count)}টি কাঁচি)`;
  }

  if (btnConfirm) {
    // The button (and its arrow icon) is rendered by React in KotiyanModals; only swap its leading text node.
    const label = isSingle ? 'কাঁচির খতিয়ান প্রস্তুত করুন ' : 'সম্মিলিত খতিয়ান প্রস্তুত করুন ';
    const textNode = Array.from(btnConfirm.childNodes).find((n) => n.nodeType === Node.TEXT_NODE);
    if (textNode) textNode.nodeValue = label;
    else btnConfirm.prepend(document.createTextNode(label));
  }

  let totalRows = 0;
  let totalBira = 0;
  let totalTaka = 0;

  selectedKachis.forEach((k) => {
    const actRows = k.rows.filter((r) => !r.isVoided);
    totalRows += actRows.length;
    actRows.forEach((r) => {
      const q = Number(parseBengaliOrEnglishNumber(r.quantity)) || 0;
      const rt = Number(parseBengaliOrEnglishNumber(r.rate)) || 0;
      totalBira += q;
      totalTaka += calculateRowTotal(q, rt);
    });
  });
  totalTaka = Math.round(totalTaka * 100) / 100;

  multiKachiModalState = {
    isSingle,
    count,
    firstKachiName: selectedKachis[0].name,
    rows: selectedKachis.map((k) => {
      const actRows = k.rows.filter((r) => !r.isVoided);
      let b = 0;
      let t = 0;
      actRows.forEach((r) => {
        const q = Number(parseBengaliOrEnglishNumber(r.quantity)) || 0;
        const rt = Number(parseBengaliOrEnglishNumber(r.rate)) || 0;
        b += q;
        t += calculateRowTotal(q, rt);
      });
      return { id: k.id, name: k.name, staffName: k.assignedStaffName || 'অনির্ধারিত', entryCount: actRows.length, bira: b, taka: t };
    }),
    totalRows,
    totalBira,
    totalTaka,
  };
  invalidateView('dashboard-modal');

  modal.classList.add('active');
}

export interface MultiKachiModalRow {
  id: string;
  name: string;
  staffName: string;
  entryCount: number;
  bira: number;
  taka: number;
}

export interface MultiKachiModalViewModel {
  isSingle: boolean;
  count: number;
  firstKachiName: string;
  rows: MultiKachiModalRow[];
  totalRows: number;
  totalBira: number;
  totalTaka: number;
}

let multiKachiModalState: MultiKachiModalViewModel | null = null;

/** Content of the (externally owned) multi-kachi kotiyan confirm modal, rendered via React portals. */
export function getMultiKachiModalViewModel(): MultiKachiModalViewModel | null {
  return multiKachiModalState;
}

export function closeMultiKachiKotiyanModal(): void {
  const modal = document.getElementById('modal-confirm-multi-kachi-kotiyan');
  if (modal) modal.classList.remove('active');
}

export function confirmGenerateMultiKachiKotiyan(): void {
  const selectedIds = Array.from(selectedKachiIdsForKotiyan).filter((id) =>
    storageService.canAccessKachiForCurrentUser(storageService.findKachiById(id))
  );
  if (selectedIds.length === 0) {
    toast.warning('কোনো অনুমোদিত কাঁচি নির্বাচন করা হয়নি');
    return;
  }
  closeMultiKachiKotiyanModal();
  const dateKeys = selectedIds
    .map((id) => storageService.findKachiById(id))
    .filter((k): k is NonNullable<typeof k> => Boolean(k))
    .map((k) => toCanonicalDateKey(k.date || k.createdAt))
    .filter((dk) => Boolean(dk))
    .sort();
  const todayKey = toCanonicalDateKey(new Date());
  const minDate = dateKeys.length > 0 ? dateKeys[0] : todayKey;
  const maxDate = dateKeys.length > 0 ? dateKeys[dateKeys.length - 1] : minDate;
  setKotiyanDateRange(minDate, maxDate, false);
  setKotiyanKachiFilter(selectedIds);
  switchView('kotiyan');
  showToast(`${toBengaliNumber(selectedIds.length)}টি কাঁচির সমন্বিত খতিয়ান প্রস্তুত করা হয়েছে`, 'success');
}

export function filterAdminDashboardKachis(staffName: string): void {
  adminKachiStaffFilter = staffName;
  dashboardKachiLimit = DASHBOARD_KACHI_PAGE_SIZE;
  renderAdminDashboard();
}

export interface DashboardDateFilterViewModel {
  mode: DashboardDateFilterMode;
  fromDate: string;
  toDate: string;
  indicatorText: string;
}

export interface StaffDashboardViewModel {
  kind: 'staff';
  arotName: string;
  staffDisplayName: string;
  todayDate: string;
  dateFilter: DashboardDateFilterViewModel;
  kachiCount: number;
  entryCount: number;
  totalBira: number;
  totalTaka: number;
}

export interface DashboardStaffStat {
  staffName: string;
  assignedKachis: Kachi[];
  sRows: number;
  sBira: number;
  sTaka: number;
  lastUpdated: string;
  isActive: boolean;
  isCurrentLogin: boolean;
}

export interface DashboardKachiQuickRow {
  id: string;
  customer: string;
  codeBn: string;
  quantity: string | number;
  rate: string | number;
  total: number | undefined;
}

export interface DashboardKachiCard {
  id: string;
  name: string;
  displayDate: string;
  staffName: string;
  entryCount: number;
  bira: number;
  taka: number;
  isSelected: boolean;
  quickRows: DashboardKachiQuickRow[];
}

export interface DashboardStaffFilterButton {
  value: string;
  label: string;
  count: number;
  isSelected: boolean;
}

export interface AdminDashboardViewModel {
  kind: 'admin';
  aratName: string;
  todayDate: string;
  nowTime: string;
  isOnline: boolean;
  pendingSyncCount: number;
  dateFilter: DashboardDateFilterViewModel;
  kachiCount: number;
  activeStaffCount: number;
  totalRows: number;
  totalBira: number;
  totalTaka: number;
  isKotiyanFinalized: boolean;
  kotiyanCustomerCount: number;
  kotiyanGrandTotal: number;
  staffStats: DashboardStaffStat[];
  staffFilter: string;
  staffFilterButtons: DashboardStaffFilterButton[];
  displayedKachiCount: number;
  selectedCount: number;
  allDisplayedSelected: boolean;
  kachiCards: DashboardKachiCard[];
  remainingKachis: number;
}

export type DashboardViewModel = { kind: 'denied' } | StaffDashboardViewModel | AdminDashboardViewModel;

function getDashboardDateFilterViewModel(): DashboardDateFilterViewModel {
  const scope = getDashboardDateFilterState();
  return {
    mode: scope.mode,
    fromDate: scope.fromDate,
    toDate: scope.toDate,
    indicatorText: scope.mode === 'today' ? `প্রদর্শন: আজকের কাঁচি (${scope.displayDate})` : `প্রদর্শন: ${scope.displayDate}`,
  };
}

function getStaffDashboardViewModel(): StaffDashboardViewModel {
  const user = authService.getCurrentUser();
  const activeArot = authService.getActiveArot();
  const profile = storageService.getBusinessProfile();
  const dashScope = getDashboardDateFilterState();
  const summary = storageService.getDashboardSummaryForCurrentUser({
    fromDate: dashScope.fromDate,
    toDate: dashScope.toDate,
  });
  return {
    kind: 'staff',
    arotName: activeArot?.name || profile.aratName || '',
    staffDisplayName: user?.displayName || storageService.getActiveAuthorName(),
    todayDate: getFormattedBengaliDate(),
    dateFilter: getDashboardDateFilterViewModel(),
    kachiCount: summary.kachiCount,
    entryCount: summary.entryCount,
    totalBira: summary.totalBira,
    totalTaka: summary.totalTaka,
  };
}

/** Everything the dashboard screen shows. Pure read — no DOM. */
export function getDashboardViewModel(): DashboardViewModel {
  if (!storageService.canPerformAction('dashboard', 'view')) {
    return { kind: 'denied' };
  }

  if (authService.isAuthenticated() && authService.isStaff()) {
    return getStaffDashboardViewModel();
  }

  const dashScope = getDashboardDateFilterState();
  const kachis = getDashboardDateFilteredKachis();
  const rawStaffList = storageService.getStaffList();
  const staffList = authService.isAuthenticated()
    ? rawStaffList.filter((name) => authService.canObserveStaff(name))
    : rawStaffList;
  const syncState = syncService.getSyncState();
  const kotiyanData = compileKotiyanCustomerData({ fromDate: dashScope.fromDate, toDate: dashScope.toDate }, null);

  // Calculate live stats + single-pass staff activity aggregation
  let totalRows = 0;
  let totalBira = 0;
  let totalTaka = 0;
  interface StaffAgg {
    assignedKachis: Kachi[];
    sRows: number;
    sBira: number;
    sTaka: number;
    lastUpdated: string;
  }
  const staffAggMap = new Map<string, StaffAgg>();
  const kachiCountByStaffTrimmed = new Map<string, number>();

  for (let ki = 0; ki < kachis.length; ki++) {
    const k = kachis[ki];
    const rawStaff = k.assignedStaffName || '';
    const trimmedStaff = rawStaff.trim();
    kachiCountByStaffTrimmed.set(trimmedStaff, (kachiCountByStaffTrimmed.get(trimmedStaff) || 0) + 1);

    let agg = staffAggMap.get(rawStaff);
    if (!agg) {
      agg = { assignedKachis: [], sRows: 0, sBira: 0, sTaka: 0, lastUpdated: '-' };
      staffAggMap.set(rawStaff, agg);
    }
    agg.assignedKachis.push(k);
    if (k.updatedAt) agg.lastUpdated = k.updatedAt;

    for (let ri = 0; ri < k.rows.length; ri++) {
      const r = k.rows[ri];
      if (!r.isVoided) {
        const qty = Number(r.quantity) || 0;
        const tot = Number(r.total) || 0;
        totalRows++;
        totalBira += qty;
        totalTaka += tot;
        agg.sRows++;
        agg.sBira += qty;
        agg.sTaka += tot;
        if (r.updatedAt) agg.lastUpdated = r.updatedAt;
      }
    }
  }

  const currentStaffUser = storageService.getStaffUserName();
  const staffStats: DashboardStaffStat[] = staffList.map((staffName) => {
    const agg = staffAggMap.get(staffName);
    if (!agg) {
      return { staffName, assignedKachis: [], sRows: 0, sBira: 0, sTaka: 0, lastUpdated: '-', isActive: false, isCurrentLogin: staffName === currentStaffUser };
    }
    return {
      staffName,
      assignedKachis: agg.assignedKachis,
      sRows: agg.sRows,
      sBira: agg.sBira,
      sTaka: agg.sTaka,
      lastUpdated: agg.lastUpdated,
      isActive: agg.assignedKachis.length > 0 && agg.sRows > 0,
      isCurrentLogin: staffName === currentStaffUser,
    };
  });

  const staffFilterButtons: DashboardStaffFilterButton[] = [
    { value: 'all', label: 'সব কাঁচি', count: kachis.length, isSelected: adminKachiStaffFilter === 'all' },
  ];
  staffList.forEach((name) => {
    const count = kachiCountByStaffTrimmed.get(name) || 0;
    if (count === 0 && adminKachiStaffFilter !== name) return;
    staffFilterButtons.push({ value: name, label: name, count, isSelected: adminKachiStaffFilter === name });
  });

  const displayedKachis = getDisplayedDashboardKachis(kachis);
  const visibleKachis = displayedKachis.slice(0, dashboardKachiLimit);
  const kachiCards: DashboardKachiCard[] = visibleKachis.map((kachi) => {
    const activeRows: typeof kachi.rows = [];
    let kBira = 0;
    let kTaka = 0;
    for (let ri = 0; ri < kachi.rows.length; ri++) {
      const r = kachi.rows[ri];
      if (!r.isVoided) {
        activeRows.push(r);
        kBira += Number(r.quantity) || 0;
        kTaka += Number(r.total) || 0;
      }
    }
    return {
      id: kachi.id,
      name: kachi.name,
      displayDate: toDisplayDate(kachi.date || kachi.createdAt, true) || '-',
      staffName: kachi.assignedStaffName || 'অনির্ধারিত',
      entryCount: activeRows.length,
      bira: kBira,
      taka: kTaka,
      isSelected: selectedKachiIdsForKotiyan.has(kachi.id),
      quickRows: activeRows.slice(0, 6).map((r) => {
        const custObj = r.customerId
          ? storageService.findCustomerById(r.customerId)
          : (r.customer ? storageService.findCustomerByNameOrCode(r.customer) : undefined);
        return {
          id: r.id,
          customer: r.customer || '---',
          codeBn: custObj?.customerCode ? toBengaliNumber(formatCustomerCode(custObj.customerCode)) : '',
          quantity: r.quantity,
          rate: r.rate,
          total: r.total,
        };
      }),
    };
  });

  return {
    kind: 'admin',
    aratName: storageService.getBusinessProfile().aratName || '',
    todayDate: getFormattedBengaliDate(),
    nowTime: getFormattedBengaliTime(),
    isOnline: syncState.isOnline,
    pendingSyncCount: syncState.pendingCount,
    dateFilter: getDashboardDateFilterViewModel(),
    kachiCount: kachis.length,
    activeStaffCount: staffStats.filter((s) => s.isActive).length,
    totalRows,
    totalBira,
    totalTaka,
    isKotiyanFinalized: storageService.getIsKotiyanFinalized(),
    kotiyanCustomerCount: kotiyanData.customerMap.size,
    kotiyanGrandTotal: kotiyanData.grandTotal,
    staffStats,
    staffFilter: adminKachiStaffFilter,
    staffFilterButtons,
    displayedKachiCount: displayedKachis.length,
    selectedCount: selectedKachiIdsForKotiyan.size,
    allDisplayedSelected: displayedKachis.length > 0 && displayedKachis.every((k) => selectedKachiIdsForKotiyan.has(k.id)),
    kachiCards,
    remainingKachis: displayedKachis.length - visibleKachis.length,
  };
}

export function renderAdminDashboard(): void {
  invalidateView('dashboard');
}

export function quickSwitchStaffView(staffName: string): void {
  if (authService.isAuthenticated() && (authService.isStaff() || authService.isModerator())) {
    showToast('অননুমোদিত: স্টাফ পরিবর্তন করার অনুমতি নেই।', 'error');
    return;
  }
  storageService.setStaffUserName(staffName);
  storageService.syncStaffAssignmentUI?.();
  switchView('toka');
  showToast(`স্টাফ নির্বাচন: "${staffName}"`, 'info');
}

export function handleTriggerSyncQueue(): void {
  syncService.processQueue().then((res) => {
    if (res.success) {
      showToast(res.message, 'success');
    } else {
      showToast(res.message, 'warning');
    }
    renderAdminDashboard();
  });
}

// Staff Assignment Modal Handlers
export function openAssignStaffModal(optKachiId?: string): void {
  if (!storageService.canPerformAction('dashboard', 'manage')) {
    showToast('অননুমোদিত: স্টাফ বরাদ্দ পরিবর্তন করার অনুমতি নেই।', 'error');
    return;
  }
  const modal = document.getElementById('modal-assign-staff');
  const kachiSelect = document.getElementById('assign-kachi-select') as HTMLSelectElement | null;
  const staffSelect = document.getElementById('assign-staff-select') as HTMLSelectElement | null;
  const customInput = document.getElementById('assign-custom-staff-input') as HTMLInputElement | null;

  if (!modal) return;

  const kachis = storageService.getKachis().filter((k) => !k.isVoided);
  const staffList = storageService.getStaffList();

  if (kachiSelect) {
    if (kachis.length === 0) {
      kachiSelect.replaceChildren(new Option('কোনো সক্রিয় কাঁচি নেই', ''));
    } else {
      kachiSelect.replaceChildren(
        ...kachis.map((k) => {
          const selected = k.id === optKachiId;
          return new Option(`${k.name} (${k.assignedStaffName || 'অনির্ধারিত'})`, k.id, selected, selected);
        })
      );
    }
  }

  if (staffSelect) {
    staffSelect.replaceChildren(...staffList.map((name) => new Option(name, name)));
  }

  if (customInput) {
    customInput.value = '';
  }

  modal.classList.add('active');
}

export function closeAssignStaffModal(): void {
  const modal = document.getElementById('modal-assign-staff');
  if (modal) {
    modal.classList.remove('active');
  }
}

export function confirmAssignStaff(): void {
  if (!storageService.canPerformAction('dashboard', 'manage')) {
    showToast('অননুমোদিত: স্টাফ বরাদ্দ পরিবর্তন করার অনুমতি নেই।', 'error');
    return;
  }
  const kachiSelect = document.getElementById('assign-kachi-select') as HTMLSelectElement | null;
  const staffSelect = document.getElementById('assign-staff-select') as HTMLSelectElement | null;
  const customInput = document.getElementById('assign-custom-staff-input') as HTMLInputElement | null;

  const kachiId = kachiSelect?.value || '';
  if (!kachiId) {
    toast.warning('অনুগ্রহ করে একটি কাঁচি নির্বাচন করুন');
    return;
  }

  let staffName = '';
  const customName = customInput?.value?.trim() || '';
  if (customName) {
    storageService.addCustomStaffMember(customName);
    staffName = customName;
  } else {
    staffName = staffSelect?.value?.trim() || '';
  }

  if (!staffName) {
    toast.warning('অনুগ্রহ করে দায়িত্বপ্রাপ্ত স্টাফ নির্বাচন করুন বা নাম লিখুন');
    return;
  }

  const success = storageService.assignStaffToKachi(kachiId, staffName);
  if (success) {
    storageService.syncStaffAssignmentUI?.();
    closeAssignStaffModal();
    showToast(`কাঁচিতে "${staffName}"-কে সফলভাবে বরাদ্দ করা হয়েছে`, 'success');

    // Refresh active view
    const currentView = storageService.getCurrentView();
    if (currentView === 'dashboard') {
      renderAdminDashboard();
    } else {
      const gWin = window as unknown as Record<string, unknown>;
      if (typeof gWin.renderToka === 'function') {
        (gWin.renderToka as () => void)();
      }
    }
  } else {
    toast.warning('স্টাফ বরাদ্দ সংরক্ষণ করা যায়নি');
  }
}

// Global window attachment
if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).renderAdminDashboard = renderAdminDashboard;
  (window as unknown as Record<string, unknown>).quickSwitchStaffView = quickSwitchStaffView;
  (window as unknown as Record<string, unknown>).handleTriggerSyncQueue = handleTriggerSyncQueue;
  (window as unknown as Record<string, unknown>).openAssignStaffModal = openAssignStaffModal;
  (window as unknown as Record<string, unknown>).closeAssignStaffModal = closeAssignStaffModal;
  (window as unknown as Record<string, unknown>).confirmAssignStaff = confirmAssignStaff;
  (window as unknown as Record<string, unknown>).filterAdminDashboardKachis = filterAdminDashboardKachis;
  (window as unknown as Record<string, unknown>).toggleSelectKachiForKotiyan = toggleSelectKachiForKotiyan;
  (window as unknown as Record<string, unknown>).selectAllKachisForKotiyan = selectAllKachisForKotiyan;
  (window as unknown as Record<string, unknown>).clearSelectedKachisForKotiyan = clearSelectedKachisForKotiyan;
  (window as unknown as Record<string, unknown>).openSingleKachiKotiyan = openSingleKachiKotiyan;
  (window as unknown as Record<string, unknown>).openMultiKachiKotiyanModal = openMultiKachiKotiyanModal;
  (window as unknown as Record<string, unknown>).closeMultiKachiKotiyanModal = closeMultiKachiKotiyanModal;
  (window as unknown as Record<string, unknown>).confirmGenerateMultiKachiKotiyan = confirmGenerateMultiKachiKotiyan;
  (window as unknown as Record<string, unknown>).setDashboardDateFilter = setDashboardDateFilter;
  (window as unknown as Record<string, unknown>).setDashboardDateRange = setDashboardDateRange;
  (window as unknown as Record<string, unknown>).applyDashboardDateRange = applyDashboardDateRange;
  (window as unknown as Record<string, unknown>).getDashboardDateFilterState = getDashboardDateFilterState;
}

/**
 * Paner Dag Somosti (পানের দাগ সমষ্টি) Manager
 * Dedicated full-view section that consolidates Toka entries across all staff
 * and their separate Kachis into unified wholesaler-wise grand totals with detailed staff breakdowns.
 *
 * Performance architecture:
 * - Single-pass O(C + K*R) indexing via buildConsolidatedCustomerTransactionsIndex
 * - Revision + fast Kachi-header signature memoization (zero duplicate recomputations)
 * - Pre-normalized Unicode/digit search index for sub-millisecond filtering
 * - Adaptive debounced search input (React-owned input keeps focus & spaces)
 * - Progressive batch rendering (30 cards per batch + IntersectionObserver + load-more fallback)
 * - UI is rendered by React (DagSomostiView); this module only holds state + `getDagSomostiViewModel()`
 */

import { toast } from 'sonner';
import { invalidateView } from '@/src/lib/viewStore';
import { storageService } from '../../services/storage/storageService';
import {
  toBengaliNumber,
  getFormattedBengaliDate,
  getFormattedBengaliTime,
  bengaliToEnglishDigits,
  normalizeSearchText,
  toCanonicalDateKey,
  toDisplayDate,
  getBengaliWeekdayName
} from '../../utils/bengali';
import { formatCustomerCode } from '../../utils/calculations';
import {
  buildConsolidatedCustomerTransactionsIndex,
  collectCustomerTokaTransactions,
  selectCustomerForCashMemo,
  confirmPrintCustomerCashMemo,
  CustomerCashMemoData
} from '../toka/customerCashMemoManager';
import type { Customer, Kachi } from '../../types/index';

export interface StaffBreakdownItem {
  staffName: string;
  totalQuantity: number;
  totalAmount: number;
  entryCount: number;
}

export interface ConsolidatedWholesalerDag {
  customer: Customer;
  memoData: CustomerCashMemoData;
  staffBreakdown: StaffBreakdownItem[];
  grandTotalBira: number;
  grandTotalAmount: number;
}

interface DagSearchIndex {
  nameNorm: string;
  nameEng: string;
  cCodeRaw: string;
  cCodeEng: string;
  cCodePure: string;
  phoneRaw: string;
  phoneEng: string;
  haystack: string;
}

interface DagConsolidatedCache {
  arotId: string;
  dateKey: string;
  storageFilter: string | { fromDate: string; toDate: string };
  sourceVersion: number;
  staffFilter: string;
  customersLen: number;
  customersEdgeSig: string;
  kachisLen: number;
  kachisSig: string;
  baseConsolidated: ConsolidatedWholesalerDag[];
  byCustomerId: Map<string, ConsolidatedWholesalerDag>;
  searchIndexById: Map<string, DagSearchIndex>;
  totalArotBira: number;
  totalArotAmount: number;
  activeKachiCount: number;
  staffList: string[];
}

export type DagDateFilterMode = 'today' | 'single' | 'range';

const DAG_RENDER_BATCH_SIZE = 30;
const DAG_SEARCH_DEBOUNCE_MS = 85;

let dagSearchQuery = '';
let dagStaffFilter = 'all';
let dagDateMode: DagDateFilterMode = 'today';
let dagSelectedDateKey = toCanonicalDateKey(new Date());
let dagFromDateKey = dagSelectedDateKey;
let dagToDateKey = dagSelectedDateKey;
let dagLastArotId = '';
const dagExpandedCustomerIds = new Set<string>();
let dagRenderLimit = DAG_RENDER_BATCH_SIZE;
let dagCache: DagConsolidatedCache | null = null;
let dagSearchDebounceTimer: ReturnType<typeof setTimeout> | null = null;

export function cleanupDagSomostiDomListeners(): void {
  if (dagSearchDebounceTimer) {
    clearTimeout(dagSearchDebounceTimer);
    dagSearchDebounceTimer = null;
  }
}

export function invalidateDagSomostiCache(): void {
  dagCache = null;
}

function computeCustomersEdgeSig(customers: Customer[]): string {
  const len = customers.length;
  if (len === 0) return '0';
  const first = customers[0];
  const last = customers[len - 1];
  const mid = customers[len >> 1];
  return `${len}|${first.customerId}:${first.name}:${first.status}|${mid.customerId}:${mid.name}|${last.customerId}:${last.name}:${last.status}`;
}

function computeFastKachisSig(kachis: Kachi[]): string {
  let sig = String(kachis.length);
  for (let i = 0; i < kachis.length; i++) {
    const k = kachis[i];
    sig += `;${k.id}|${k.version || 1}|${k.updatedAt || ''}|${k.rows ? k.rows.length : 0}|${k.isVoided ? 1 : 0}|${k.assignedStaffName || ''}`;
  }
  return sig;
}

function buildDagSearchIndex(customer: Customer): DagSearchIndex {
  const nameNorm = normalizeSearchText(customer.name);
  const nameEng = normalizeSearchText(bengaliToEnglishDigits(customer.name));
  const cCodeRaw = normalizeSearchText(customer.customerCode);
  const cCodeEng = normalizeSearchText(bengaliToEnglishDigits(cCodeRaw));
  const cCodePure = normalizeSearchText(formatCustomerCode(customer.customerCode));
  const phoneRaw = normalizeSearchText(
    customer.mobile || (customer as unknown as { phone?: string }).phone || ''
  );
  const phoneEng = normalizeSearchText(bengaliToEnglishDigits(phoneRaw));
  const haystack = [nameNorm, nameEng, cCodeRaw, cCodeEng, cCodePure, phoneRaw, phoneEng]
    .filter(Boolean)
    .join(' ');

  return {
    nameNorm,
    nameEng,
    cCodeRaw,
    cCodeEng,
    cCodePure,
    phoneRaw,
    phoneEng,
    haystack,
  };
}

function ensureDagArotDateState(): string {
  const arotId = storageService.getActiveArotId();
  const todayKey = toCanonicalDateKey(new Date());
  if (dagLastArotId !== arotId) {
    dagLastArotId = arotId;
    dagDateMode = 'today';
    dagSelectedDateKey = todayKey;
    dagFromDateKey = todayKey;
    dagToDateKey = todayKey;
    dagExpandedCustomerIds.clear();
    dagRenderLimit = DAG_RENDER_BATCH_SIZE;
    dagCache = null;
  }
  if (!dagSelectedDateKey) {
    dagSelectedDateKey = todayKey;
  }
  if (!dagFromDateKey) dagFromDateKey = dagSelectedDateKey;
  if (!dagToDateKey) dagToDateKey = dagFromDateKey;
  return arotId;
}

export function getDagDateFilterState(): {
  mode: DagDateFilterMode;
  selectedDateKey: string;
  fromDateKey: string;
  toDateKey: string;
  isRange: boolean;
  isToday: boolean;
  storageFilter: string | { fromDate: string; toDate: string };
  filterSig: string;
  displayDateText: string;
  weekdayText: string;
} {
  ensureDagArotDateState();
  const todayKey = toCanonicalDateKey(new Date());
  if (dagDateMode === 'range') {
    const fRaw = toCanonicalDateKey(dagFromDateKey) || todayKey;
    const tRaw = toCanonicalDateKey(dagToDateKey) || fRaw;
    const [minK, maxK] = fRaw <= tRaw ? [fRaw, tRaw] : [tRaw, fRaw];
    const isSame = minK === maxK;
    const isToday = isSame && minK === todayKey;
    const displayDateText = isSame
      ? (toDisplayDate(minK, true) || getFormattedBengaliDate())
      : `${toDisplayDate(minK, true)} থেকে ${toDisplayDate(maxK, true)}`;
    return {
      mode: 'range',
      selectedDateKey: minK,
      fromDateKey: minK,
      toDateKey: maxK,
      isRange: !isSame,
      isToday,
      storageFilter: isSame ? minK : { fromDate: minK, toDate: maxK },
      filterSig: isSame ? minK : `range:${minK}..${maxK}`,
      displayDateText,
      weekdayText: isSame ? getBengaliWeekdayName(minK) : '',
    };
  }
  const singleKey = dagDateMode === 'today' ? todayKey : (toCanonicalDateKey(dagSelectedDateKey) || todayKey);
  const isToday = singleKey === todayKey;
  return {
    mode: isToday ? 'today' : 'single',
    selectedDateKey: singleKey,
    fromDateKey: singleKey,
    toDateKey: singleKey,
    isRange: false,
    isToday,
    storageFilter: singleKey,
    filterSig: singleKey,
    displayDateText: toDisplayDate(singleKey, true) || getFormattedBengaliDate(),
    weekdayText: getBengaliWeekdayName(singleKey),
  };
}

export function getDagSelectedDateKey(): string {
  ensureDagArotDateState();
  return dagSelectedDateKey;
}

export function setDagDateFilterMode(mode: DagDateFilterMode): void {
  ensureDagArotDateState();
  const todayKey = toCanonicalDateKey(new Date());
  if (mode === 'today') {
    dagDateMode = 'today';
    dagSelectedDateKey = todayKey;
    dagFromDateKey = todayKey;
    dagToDateKey = todayKey;
  } else if (mode === 'single') {
    dagDateMode = 'single';
    dagSelectedDateKey = dagSelectedDateKey || todayKey;
  } else {
    dagDateMode = 'range';
    dagFromDateKey = dagFromDateKey || dagSelectedDateKey || todayKey;
    dagToDateKey = dagToDateKey || dagFromDateKey;
  }
  dagExpandedCustomerIds.clear();
  dagRenderLimit = DAG_RENDER_BATCH_SIZE;
  dagCache = null;
  renderDagSomostiView();
}

export function setDagDateFilter(dateKey: string): void {
  ensureDagArotDateState();
  const todayKey = toCanonicalDateKey(new Date());
  const normalized = toCanonicalDateKey(dateKey || todayKey) || todayKey;
  dagSelectedDateKey = normalized;
  dagFromDateKey = normalized;
  dagToDateKey = normalized;
  dagDateMode = normalized === todayKey ? 'today' : 'single';
  dagExpandedCustomerIds.clear();
  dagRenderLimit = DAG_RENDER_BATCH_SIZE;
  dagCache = null;
  renderDagSomostiView();
}

export function setDagDateRange(fromDate: string, toDate: string): void {
  ensureDagArotDateState();
  const todayKey = toCanonicalDateKey(new Date());
  const cFrom = toCanonicalDateKey(fromDate) || toCanonicalDateKey(toDate) || todayKey;
  const cTo = toCanonicalDateKey(toDate) || cFrom;
  const [minK, maxK] = cFrom <= cTo ? [cFrom, cTo] : [cTo, cFrom];

  dagFromDateKey = minK;
  dagToDateKey = maxK;
  dagSelectedDateKey = minK;
  dagDateMode = minK === todayKey && maxK === todayKey ? 'today' : 'range';
  dagExpandedCustomerIds.clear();
  dagRenderLimit = DAG_RENDER_BATCH_SIZE;
  dagCache = null;
  renderDagSomostiView();
}

export function applyDagDateRange(fromDate?: string, toDate?: string): void {
  const fromEl = typeof document !== 'undefined'
    ? (document.getElementById('dag-from-date-picker') as HTMLInputElement | null)
    : null;
  const toEl = typeof document !== 'undefined'
    ? (document.getElementById('dag-to-date-picker') as HTMLInputElement | null)
    : null;
  const rawFrom = (fromDate !== undefined ? fromDate : (fromEl?.value || '')).trim();
  const rawTo = (toDate !== undefined ? toDate : (toEl?.value || '')).trim();
  setDagDateRange(rawFrom, rawTo);
}

export function resetDagDateToToday(): void {
  setDagDateFilterMode('today');
}

function getOrBuildDagCache(): DagConsolidatedCache {
  const arotId = ensureDagArotDateState();
  const dateState = getDagDateFilterState();
  const dateKey = dateState.filterSig;
  const sourceVersion = storageService.getDagSourceVersion();
  const rawCustomers = storageService.getCustomers();
  const rawKachis = storageService.getKachis(dateState.storageFilter);

  const customersLen = rawCustomers.length;
  const kachisLen = rawKachis.length;
  const customersEdgeSig = computeCustomersEdgeSig(rawCustomers);
  const kachisSig = computeFastKachisSig(rawKachis);

  if (
    dagCache &&
    dagCache.arotId === arotId &&
    dagCache.dateKey === dateKey &&
    dagCache.sourceVersion === sourceVersion &&
    dagCache.staffFilter === dagStaffFilter &&
    dagCache.customersLen === customersLen &&
    dagCache.customersEdgeSig === customersEdgeSig &&
    dagCache.kachisLen === kachisLen &&
    dagCache.kachisSig === kachisSig
  ) {
    return dagCache;
  }

  const indexed = buildConsolidatedCustomerTransactionsIndex(rawCustomers, rawKachis);
  const formattedDate = dateState.displayDateText || getFormattedBengaliDate();
  const formattedTime = getFormattedBengaliTime();

  const results: ConsolidatedWholesalerDag[] = [];
  const byCustomerId = new Map<string, ConsolidatedWholesalerDag>();
  const searchIndexById = new Map<string, DagSearchIndex>();
  let totalArotBira = 0;
  let totalArotAmount = 0;

  for (let i = 0; i < rawCustomers.length; i++) {
    const customer = rawCustomers[i];
    if (customer.isDeleted || customer.status === 'inactive') continue;

    const entry = indexed.byCustomerId.get(customer.customerId);
    if (!entry || entry.transactions.length === 0) continue;

    let effectiveTransactions = entry.transactions;
    if (dagStaffFilter !== 'all') {
      effectiveTransactions = entry.transactions.filter((tx) => {
        const staff = (tx.staffName || tx.recordedBy || '').trim();
        return staff === dagStaffFilter;
      });
      if (effectiveTransactions.length === 0) continue;
    }

    const staffMap = new Map<string, StaffBreakdownItem>();
    let totalQty = 0;
    let totalAmt = 0;

    for (let t = 0; t < effectiveTransactions.length; t++) {
      const tx = effectiveTransactions[t];
      const staff = (tx.staffName || tx.recordedBy || 'অন্যান্য').trim();
      let existing = staffMap.get(staff);
      if (!existing) {
        existing = {
          staffName: staff,
          totalQuantity: 0,
          totalAmount: 0,
          entryCount: 0,
        };
        staffMap.set(staff, existing);
      }
      existing.totalQuantity += tx.quantity;
      existing.totalAmount += tx.total;
      existing.entryCount += 1;

      totalQty += tx.quantity;
      totalAmt += tx.total;
    }

    const staffBreakdown = Array.from(staffMap.values()).sort((a, b) => b.totalQuantity - a.totalQuantity);

    const item: ConsolidatedWholesalerDag = {
      customer,
      memoData: {
        customer,
        transactions: effectiveTransactions,
        totalQuantity: totalQty,
        totalAmount: totalAmt,
        formattedDate,
        formattedTime,
      },
      staffBreakdown,
      grandTotalBira: totalQty,
      grandTotalAmount: totalAmt,
    };

    results.push(item);
    byCustomerId.set(customer.customerId, item);
    searchIndexById.set(customer.customerId, buildDagSearchIndex(customer));
    totalArotBira += totalQty;
    totalArotAmount += totalAmt;
  }

  // Sort by grandTotalBira descending (biggest buyers first)
  results.sort((a, b) => b.grandTotalBira - a.grandTotalBira);

  const staffList = Array.from(indexed.staffNames).filter(Boolean).sort();

  dagCache = {
    arotId,
    dateKey,
    storageFilter: dateState.storageFilter,
    sourceVersion,
    staffFilter: dagStaffFilter,
    customersLen,
    customersEdgeSig,
    kachisLen,
    kachisSig,
    baseConsolidated: results,
    byCustomerId,
    searchIndexById,
    totalArotBira,
    totalArotAmount,
    activeKachiCount: indexed.activeKachiCount,
    staffList,
  };

  return dagCache;
}

interface CompiledSearchQuery {
  qNorm: string;
  qEng: string;
  qPure: string;
  tokens: string[];
}

function compileSearchQuery(rawQuery: string): CompiledSearchQuery | null {
  const qNorm = normalizeSearchText(rawQuery);
  if (!qNorm) return null;
  const qEng = normalizeSearchText(bengaliToEnglishDigits(qNorm));
  const qPure = qEng.replace(/^[c][-_]?/, '').replace(/^0+(?=\d)/, '');
  const tokens = qEng.split(' ').filter(Boolean);
  return { qNorm, qEng, qPure, tokens };
}

function matchesIndexedPaikarSearch(idx: DagSearchIndex, q: CompiledSearchQuery): boolean {
  const { qNorm, qEng, qPure, tokens } = q;

  const nameMatch = idx.nameNorm.includes(qNorm) || idx.nameEng.includes(qEng);
  if (nameMatch) return true;

  const codeMatch =
    idx.cCodeRaw.includes(qNorm) ||
    idx.cCodeRaw.includes(qEng) ||
    idx.cCodeEng.includes(qEng) ||
    (qPure.length > 0 &&
      (idx.cCodePure === qPure || idx.cCodePure.includes(qPure) || idx.cCodeEng.includes(qPure)));
  if (codeMatch) return true;

  const phoneMatch =
    idx.phoneRaw.includes(qNorm) ||
    idx.phoneEng.includes(qEng) ||
    (qPure.length > 0 && idx.phoneEng.includes(qPure));
  if (phoneMatch) return true;

  return tokens.length > 1 && tokens.every((tok) => idx.haystack.includes(tok));
}

function filterConsolidatedWithCache(
  cache: DagConsolidatedCache,
  rawQuery: string
): ConsolidatedWholesalerDag[] {
  const compiledQuery = compileSearchQuery(rawQuery);
  if (!compiledQuery) return cache.baseConsolidated;

  const filtered: ConsolidatedWholesalerDag[] = [];
  const items = cache.baseConsolidated;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const searchIdx =
      cache.searchIndexById.get(item.customer.customerId) || buildDagSearchIndex(item.customer);
    if (matchesIndexedPaikarSearch(searchIdx, compiledQuery)) {
      filtered.push(item);
    }
  }
  return filtered;
}

export function setDagSearchQuery(query: string): void {
  if (dagSearchDebounceTimer) {
    clearTimeout(dagSearchDebounceTimer);
    dagSearchDebounceTimer = null;
  }
  dagSearchQuery = query || '';
  dagRenderLimit = DAG_RENDER_BATCH_SIZE;
  invalidateView('dag_somosti');
}

export function handleDagSearchInput(query: string): void {
  dagSearchQuery = query || '';
  dagRenderLimit = DAG_RENDER_BATCH_SIZE;

  if (dagSearchDebounceTimer) {
    clearTimeout(dagSearchDebounceTimer);
    dagSearchDebounceTimer = null;
  }

  const cache = getOrBuildDagCache();
  // Instant for empty query or small lists; adaptive debounce on larger lists to prevent keystroke lag
  if (!dagSearchQuery.trim() || cache.baseConsolidated.length <= 40) {
    invalidateView('dag_somosti');
    return;
  }

  dagSearchDebounceTimer = setTimeout(() => {
    dagSearchDebounceTimer = null;
    invalidateView('dag_somosti');
  }, DAG_SEARCH_DEBOUNCE_MS);
}

export function handleDagSearchKeyDown(event: { key: string }): void {
  if (event.key === 'Enter') {
    if (dagSearchDebounceTimer) {
      clearTimeout(dagSearchDebounceTimer);
      dagSearchDebounceTimer = null;
    }
    invalidateView('dag_somosti');
  } else if (event.key === 'Escape' && dagSearchQuery) {
    setDagSearchQuery('');
  }
}

export function setDagStaffFilter(staff: string): void {
  dagStaffFilter = (staff || 'all').trim();
  dagRenderLimit = DAG_RENDER_BATCH_SIZE;
  renderDagSomostiView();
}

export function toggleDagCustomerExpand(customerId: string): void {
  if (dagExpandedCustomerIds.has(customerId)) {
    dagExpandedCustomerIds.delete(customerId);
  } else {
    dagExpandedCustomerIds.add(customerId);
  }
  invalidateView('dag_somosti');
}

export function expandAllDagCustomers(expand: boolean): void {
  const cache = getOrBuildDagCache();
  const filtered = filterConsolidatedWithCache(cache, dagSearchQuery);

  if (expand) {
    for (let i = 0; i < filtered.length; i++) {
      dagExpandedCustomerIds.add(filtered[i].customer.customerId);
    }
  } else {
    dagExpandedCustomerIds.clear();
  }
  invalidateView('dag_somosti');
}

/** Show the next batch of wholesaler cards (load-more button / scroll sentinel). */
export function loadMoreDagWholesalers(): void {
  const total = filterConsolidatedWithCache(getOrBuildDagCache(), dagSearchQuery).length;
  if (dagRenderLimit >= total) return;
  dagRenderLimit = Math.min(total, dagRenderLimit + DAG_RENDER_BATCH_SIZE);
  invalidateView('dag_somosti');
}

export function printDagCustomerCashMemo(customerId: string): void {
  if (!storageService.canPerformAction('dag_somosti', 'print')) {
    toast.warning('আপনার অ্যাকাউন্টে পানের দাগ সমষ্টি ক্যাশ মেমো প্রিন্ট করার অনুমতি নেই।');
    return;
  }
  const cache = getOrBuildDagCache();
  const cachedItem = cache.byCustomerId.get(customerId);
  let memoData: CustomerCashMemoData | undefined = cachedItem?.memoData;

  if (!memoData) {
    const cust = storageService.getCustomers().find((c) => c.customerId === customerId);
    if (cust) {
      const dateState = getDagDateFilterState();
      const collected = collectCustomerTokaTransactions(cust, cache.storageFilter);
      memoData = {
        ...collected,
        formattedDate: dateState.displayDateText || collected.formattedDate,
      };
    }
  }

  selectCustomerForCashMemo(customerId);
  confirmPrintCustomerCashMemo(undefined, memoData);
}

/**
 * Compile all consolidated wholesaler data across all staff and separate Kachis.
 * Strictly grouped by customerId / customerCode to keep same-name distinct wholesalers separated.
 * Uses memoized single-pass cache for sub-millisecond performance.
 */
export function getConsolidatedDagData(options?: { ignoreSearch?: boolean }): ConsolidatedWholesalerDag[] {
  const cache = getOrBuildDagCache();
  if (options?.ignoreSearch) {
    return cache.baseConsolidated;
  }
  return filterConsolidatedWithCache(cache, dagSearchQuery);
}

function getDagSearchCountText(filteredCount: number, totalCount: number, hasActiveSearch: boolean): string {
  if (hasActiveSearch) {
    return `মিল পাওয়া গেছে: ${toBengaliNumber(filteredCount)} / ${toBengaliNumber(totalCount)} জন`;
  }
  return `মোট ${toBengaliNumber(totalCount)} জন`;
}

export interface DagSomostiViewModel {
  arotBannerLine: string;
  dateState: ReturnType<typeof getDagDateFilterState>;
  dateStatusBadgeText: string;
  totalWholesalers: number;
  activeKachiCount: number;
  totalArotBira: number;
  totalArotAmount: number;
  staffList: string[];
  staffFilter: string;
  searchQuery: string;
  hasActiveSearch: boolean;
  searchCountText: string;
  filteredCount: number;
  visibleItems: ConsolidatedWholesalerDag[];
  remainingCount: number;
  expandedIds: ReadonlySet<string>;
}

/** Everything the Dag Somosti screen shows. Pure read — no DOM. */
export function getDagSomostiViewModel(): DagSomostiViewModel {
  // Single cached O(1) or O(C + K*R) read computes baseConsolidated, stats, and staff list together
  const cache = getOrBuildDagCache();
  const filtered = filterConsolidatedWithCache(cache, dagSearchQuery);
  const hasActiveSearch = Boolean(normalizeSearchText(dagSearchQuery));
  const dateState = getDagDateFilterState();
  const visibleItems = filtered.slice(0, dagRenderLimit);
  return {
    arotBannerLine: storageService.getFormattedArotBannerLine(),
    dateState,
    dateStatusBadgeText: dateState.isToday ? 'আজকের হিসাব' : dateState.isRange ? 'তারিখ সীমার হিসাব' : 'নির্বাচিত দিনের হিসাব',
    totalWholesalers: cache.baseConsolidated.length,
    activeKachiCount: cache.activeKachiCount,
    totalArotBira: cache.totalArotBira,
    totalArotAmount: cache.totalArotAmount,
    staffList: cache.staffList,
    staffFilter: dagStaffFilter,
    searchQuery: dagSearchQuery,
    hasActiveSearch,
    searchCountText: getDagSearchCountText(filtered.length, cache.baseConsolidated.length, hasActiveSearch),
    filteredCount: filtered.length,
    visibleItems,
    remainingCount: filtered.length - visibleItems.length,
    expandedIds: dagExpandedCustomerIds,
  };
}

/**
 * Render the dedicated Paner Dag Somosti view
 */
export function renderDagSomostiView(): void {
  cleanupDagSomostiDomListeners();
  dagRenderLimit = DAG_RENDER_BATCH_SIZE;
  invalidateView('dag_somosti');
}

/**
 * Paner Dag Somosti (পানের দাগ সমষ্টি) Manager
 * Dedicated full-view section that consolidates Toka entries across all staff
 * and their separate Kachis into unified wholesaler-wise grand totals with detailed staff breakdowns.
 *
 * Performance architecture:
 * - Single-pass O(C + K*R) indexing via buildConsolidatedCustomerTransactionsIndex
 * - Revision + fast Kachi-header signature memoization (zero duplicate recomputations)
 * - Pre-normalized Unicode/digit search index for sub-millisecond filtering
 * - Adaptive debounced search input + partial DOM updates preserving focus & spaces
 * - Progressive batch DOM rendering (30 cards per batch + IntersectionObserver + load-more fallback)
 * - Single-card surgical DOM toggling on expand/collapse (never rebuilds whole list)
 */

import { toast } from 'sonner';
import { icon } from '@/src/lib/icons';
import { storageService } from '../../services/storage/storageService';
import {
  toBengaliNumber,
  getFormattedBengaliDate,
  getFormattedBengaliTime,
  formatPrintNumberBengali,
  escapeHtml,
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
let dagLoadMoreObserver: IntersectionObserver | null = null;
let currentFilteredCache: ConsolidatedWholesalerDag[] = [];

function disconnectDagObserver(): void {
  if (dagLoadMoreObserver) {
    try {
      dagLoadMoreObserver.disconnect();
    } catch {
      // ignore observer disconnect error
    }
    dagLoadMoreObserver = null;
  }
}

export function cleanupDagSomostiDomListeners(): void {
  if (dagSearchDebounceTimer) {
    clearTimeout(dagSearchDebounceTimer);
    dagSearchDebounceTimer = null;
  }
  disconnectDagObserver();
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

  const listContainer = document.getElementById('dag-wholesalers-container');
  if (listContainer) {
    if (dagSearchQuery === '') {
      const searchInput = document.getElementById('dag-search-input') as HTMLInputElement | null;
      if (searchInput && searchInput.value !== '') {
        searchInput.value = '';
        searchInput.focus();
      }
    }
    updateDagSearchResultsDom();
  } else {
    renderDagSomostiView();
  }
}

export function handleDagSearchInput(query: string): void {
  dagSearchQuery = query || '';
  dagRenderLimit = DAG_RENDER_BATCH_SIZE;

  if (dagSearchDebounceTimer) {
    clearTimeout(dagSearchDebounceTimer);
    dagSearchDebounceTimer = null;
  }

  const listContainer = document.getElementById('dag-wholesalers-container');
  if (!listContainer) {
    renderDagSomostiView();
    return;
  }

  const cache = getOrBuildDagCache();
  // Instant for empty query or small lists; adaptive debounce on larger lists to prevent keystroke lag
  if (!dagSearchQuery.trim() || cache.baseConsolidated.length <= 40) {
    updateDagSearchResultsDom();
    return;
  }

  dagSearchDebounceTimer = setTimeout(() => {
    dagSearchDebounceTimer = null;
    updateDagSearchResultsDom();
  }, DAG_SEARCH_DEBOUNCE_MS);
}

export function handleDagSearchKeyDown(event: KeyboardEvent): void {
  if (event.key === 'Enter') {
    if (dagSearchDebounceTimer) {
      clearTimeout(dagSearchDebounceTimer);
      dagSearchDebounceTimer = null;
    }
    updateDagSearchResultsDom();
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

  const listContainer = document.getElementById('dag-wholesalers-container');
  if (!listContainer) {
    renderDagSomostiView();
    return;
  }

  // Surgical single-card DOM update (O(1) instead of rebuilding all wholesaler cards)
  const escapedSelectorId =
    typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
      ? CSS.escape(customerId)
      : customerId.replace(/"/g, '\\"');
  const cardEl = listContainer.querySelector(
    `.dag-wholesaler-card[data-customer-id="${escapedSelectorId}"]`
  ) as HTMLElement | null;
  const cache = getOrBuildDagCache();
  const item = cache.byCustomerId.get(customerId);

  if (cardEl && item) {
    cardEl.outerHTML = renderSingleDagCardHtml(item);
  } else {
    updateDagSearchResultsDom();
  }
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

  if (document.getElementById('dag-wholesalers-container')) {
    updateDagSearchResultsDom();
  } else {
    renderDagSomostiView();
  }
}

export function loadMoreDagWholesalers(): void {
  appendNextDagBatch();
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

function renderSingleDagCardHtml(item: ConsolidatedWholesalerDag): string {
  const { customer, memoData, staffBreakdown, grandTotalBira, grandTotalAmount } = item;
  const isExpanded = dagExpandedCustomerIds.has(customer.customerId);
  const pureCode = formatCustomerCode(customer.customerCode);
  const codeDisplay = pureCode ? toBengaliNumber(pureCode) : '';
  const phoneDisplay = customer.mobile || (customer as unknown as { phone?: string }).phone || '';
  const escapedCid = escapeHtml(customer.customerId);

  const staffPillsHtml = staffBreakdown
    .map(
      (sb) => `
      <span style="display: inline-flex; align-items: center; gap: 4px; background: #f0fdf4; border: 1px solid #86efac; color: #14532d; font-size: 12px; font-weight: 700; padding: 3px 8px; border-radius: 6px;">
        <span style="color: #166534;">${icon('user')} ${escapeHtml(sb.staffName)}:</span>
        <strong style="color: #0f172a;">${toBengaliNumber(sb.totalQuantity)} বীরা</strong>
        <span style="color: #059669;">(৳ ${formatPrintNumberBengali(sb.totalAmount)})</span>
      </span>
    `
    )
    .join('');

  // Lazy-render detailed transaction table rows ONLY when this card is expanded
  let expandedTableHtml = '';
  if (isExpanded) {
    const detailRowsHtml = memoData.transactions
      .map(
        (tx, tIdx) => `
      <tr style="border-bottom: 1px solid #f1f5f9; ${tIdx % 2 === 0 ? 'background: #ffffff;' : 'background: #fafaf9;'}">
        <td style="text-align: center; padding: 8px 10px; font-size: 13px; font-weight: 700; color: #64748b;">${toBengaliNumber(tIdx + 1)}</td>
        <td style="padding: 8px 10px; font-size: 13.5px; font-weight: 700; color: #166534;">
          ${escapeHtml(tx.staffName || tx.recordedBy || 'অনির্ধারিত')}
        </td>
        <td style="padding: 8px 10px; font-size: 13.5px; font-weight: 600; color: #1e293b;">
          ${escapeHtml(tx.kachiName)}
        </td>
        <td style="text-align: center; padding: 8px 10px; font-size: 13px; font-weight: 700; color: #0284c7;">
          ${tx.biraToka ? toBengaliNumber(tx.biraToka) : '-'}
        </td>
        <td style="text-align: right; padding: 8px 10px; font-size: 14px; font-weight: 800; color: #0f172a;">
          ${toBengaliNumber(tx.quantity)}
        </td>
        <td style="text-align: right; padding: 8px 10px; font-size: 14px; font-weight: 700; color: #0f172a;">
          ৳ ${toBengaliNumber(tx.rate)}
        </td>
        <td style="text-align: right; padding: 8px 10px; font-size: 15px; font-weight: 800; color: #15803d;">
          ৳ ${formatPrintNumberBengali(tx.total)}
        </td>
      </tr>
    `
      )
      .join('');

    expandedTableHtml = `
      <div style="padding: 14px 18px; background: #ffffff;">
        <div style="border: 1px solid #e2e8f0; border-radius: 6px; overflow-x: auto;">
          <table style="width: 100%; border-collapse: collapse; font-size: 13.5px;">
            <thead>
              <tr style="background: #f1f5f9; color: #1e293b; border-bottom: 1.5px solid #cbd5e1;">
                <th style="padding: 8px 10px; width: 45px; text-align: center; font-weight: 800;">ক্রমিক</th>
                <th style="padding: 8px 10px; width: 140px; text-align: left; font-weight: 800;">স্টাফ / লেখক</th>
                <th style="padding: 8px 10px; text-align: left; font-weight: 800;">কাঁচির নাম</th>
                <th style="padding: 8px 10px; width: 85px; text-align: center; font-weight: 800;">দাগ নং</th>
                <th style="padding: 8px 10px; width: 110px; text-align: right; font-weight: 800;">বিরা (পরিমাণ)</th>
                <th style="padding: 8px 10px; width: 100px; text-align: right; font-weight: 800;">দর</th>
                <th style="padding: 8px 10px; width: 130px; text-align: right; font-weight: 800;">মোট টাকা</th>
              </tr>
            </thead>
            <tbody>
              ${detailRowsHtml}
            </tbody>
            <tfoot>
              <tr style="background: #f0fdf4; border-top: 2px solid #86efac; font-weight: 800;">
                <td colspan="4" style="text-align: right; padding: 10px 14px; font-size: 14px; color: #166534;">
                  মোট সমন্বিত যোগফল (${toBengaliNumber(memoData.transactions.length)}টি এন্ট্রি):
                </td>
                <td style="text-align: right; padding: 10px; font-size: 16px; color: #0284c7;">
                  ${toBengaliNumber(grandTotalBira)}
                </td>
                <td></td>
                <td style="text-align: right; padding: 10px; font-size: 16.5px; color: #15803d;">
                  ৳ ${formatPrintNumberBengali(grandTotalAmount)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    `;
  }

  return `
    <div class="dag-wholesaler-card [content-visibility:auto] [contain-intrinsic-size:1px_132px] print:[content-visibility:visible]! print:[contain-intrinsic-size:none]!" data-customer-id="${escapedCid}" style="background: #ffffff; border: 1.5px solid #cbd5e1; border-radius: 8px; box-shadow: 0 1px 3px rgba(0,0,0,0.06); overflow: hidden; transition: border-color 0.15s ease;">
      <!-- Header Bar of Wholesaler Card -->
      <div
        style="padding: 14px 18px; background: #fafafa; border-bottom: 1.5px solid ${isExpanded ? '#86efac' : '#e2e8f0'}; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; cursor: pointer;"
        onclick="window.toggleDagCustomerExpand('${escapedCid}')"
      >
        <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
          <span style="font-size: 14px; font-weight: 800; color: #ffffff; background: #166534; padding: 3px 10px; border-radius: 6px;">
            কোড: ${codeDisplay}
          </span>
          <h3 style="font-size: 18px; font-weight: 800; color: #14532d; margin: 0;">
            ${escapeHtml(customer.name)}
          </h3>
          ${phoneDisplay ? `
            <span style="font-size: 13px; font-weight: 600; color: #475569;">
              ${icon('phone')} ${toBengaliNumber(phoneDisplay)}
            </span>
          ` : ''}
          ${customer.address ? `
            <span style="font-size: 12.5px; color: #64748b;">
              ${icon('mapPin')} ${escapeHtml(customer.address)}
            </span>
          ` : ''}
        </div>

        <!-- Grand Total Metrics for this Wholesaler -->
        <div style="display: flex; align-items: center; gap: 16px; flex-wrap: wrap;">
          <div style="text-align: right;">
            <div style="font-size: 11.5px; font-weight: 700; color: #166534; text-transform: uppercase;">একত্রিত মোট বিরা</div>
            <div style="font-size: 19px; font-weight: 800; color: #0284c7;">
              ${toBengaliNumber(grandTotalBira)} বীরা
            </div>
          </div>
          <div style="text-align: right;">
            <div style="font-size: 11.5px; font-weight: 700; color: #166534; text-transform: uppercase;">সর্বমোট টাকা</div>
            <div style="font-size: 20px; font-weight: 800; color: #15803d;">
              ৳ ${formatPrintNumberBengali(grandTotalAmount)}
            </div>
          </div>
          <div style="display: flex; gap: 8px; align-items: center;" onclick="event.stopPropagation();">
            <button
              type="button"
              class="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]"
              onclick="window.printDagCustomerCashMemo('${escapedCid}')"
              style="font-size: 12.5px; font-weight: 700; padding: 6px 12px; display: inline-flex; align-items: center; gap: 6px;"
              title="এই পাইকারের দাগ সমষ্টি ক্যাশ মেমো প্রিন্ট করুন"
            >
              ${icon('printer')} ক্যাশ মেমো প্রিন্ট
            </button>
            <button
              type="button"
              class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
              onclick="window.toggleDagCustomerExpand('${escapedCid}')"
              style="font-size: 12.5px; font-weight: 700; padding: 6px 10px;"
            >
              ${isExpanded ? '▲ বন্ধ করুন' : '▼ বিস্তারিত'}
            </button>
          </div>
        </div>
      </div>

      <!-- Staff Breakdown Bar -->
      <div style="padding: 10px 18px; background: #ffffff; border-bottom: ${isExpanded ? '1px solid #f1f5f9' : 'none'}; display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
        <span style="font-size: 12px; font-weight: 800; color: #166534;">স্টাফ ব্রেকডাউন:</span>
        ${staffPillsHtml}
      </div>

      <!-- Expanded Detailed Items Table -->
      ${expandedTableHtml}
    </div>
  `;
}

function renderDagLoadMoreFooterHtml(remainingCount: number): string {
  if (remainingCount <= 0) return '';
  return `
    <div id="dag-load-more-wrap" style="text-align: center; padding: 10px 4px;">
      <div id="dag-scroll-sentinel" style="height: 2px; width: 100%;"></div>
      <button
        type="button"
        class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
        onclick="window.loadMoreDagWholesalers ? window.loadMoreDagWholesalers() : null"
        style="width: 100%; padding: 10px 16px; font-weight: 700; color: #166534; background: #f0fdf4; border: 1.5px solid #86efac; border-radius: 8px; cursor: pointer; font-size: 14px;"
      >
        ${icon('arrowDown')} আরও ${toBengaliNumber(remainingCount)} জন পাইকার লোড করুন
      </button>
    </div>
  `;
}

function renderDagWholesalersListHtml(allConsolidated: ConsolidatedWholesalerDag[], hasActiveSearch: boolean): string {
  currentFilteredCache = allConsolidated;

  if (allConsolidated.length === 0) {
    if (hasActiveSearch) {
      return `
        <div style="text-align: center; padding: 36px 20px; background: #f8fafc; border: 1.5px dashed #cbd5e1; border-radius: 8px; color: #64748b;">
          <div style="font-size: 30px; margin-bottom: 8px;">${icon('search')}</div>
          <div style="font-size: 16px; font-weight: 700; color: #1e293b;">“${escapeHtml(dagSearchQuery.trim())}” অনুযায়ী কোনো পাইকার পাওয়া যায়নি</div>
          <div style="font-size: 13.5px; margin-top: 6px; color: #64748b;">পাইকারের সঠিক নাম, কোড বা মোবাইল নম্বর দিয়ে পুনরায় খুঁজুন।</div>
          <button
            type="button"
            class="btn btn-secondary btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
            onclick="window.setDagSearchQuery('')"
            style="margin-top: 12px; padding: 6px 14px; font-size: 13px; font-weight: 700;"
          >
            সকল পাইকার দেখুন
          </button>
        </div>
      `;
    }
    const dateState = getDagDateFilterState();
    const selectedDateDisplay = dateState.displayDateText;
    const isToday = dateState.isToday;
    return `
      <div style="text-align: center; padding: 40px 20px; background: #f8fafc; border: 1.5px dashed #cbd5e1; border-radius: 8px; color: #64748b;">
        <div style="font-size: 32px; margin-bottom: 8px;">${icon('leaf')}</div>
        <div style="font-size: 16px; font-weight: 700; color: #1e293b;">${isToday ? 'আজকের দিনে কোনো পাইকারের বিক্রয় তথ্য পাওয়া যায়নি' : `${escapeHtml(selectedDateDisplay)} ${dateState.isRange ? 'তারিখ সীমায়' : 'তারিখে'} কোনো পাইকারের বিক্রয় তথ্য পাওয়া যায়নি`}</div>
        <div style="font-size: 13.5px; margin-top: 4px; color: #64748b;">দৈনিক টোকায় কাঁচি এন্ট্রি যুক্ত হলে এখানে স্বয়ংক্রিয়ভাবে সমন্বিত দাগ সমষ্টি দেখতে পাবেন, অথবা উপরের তারিখ ফিল্টার থেকে অন্য দিন/সময়সীমা নির্বাচন করুন।</div>
      </div>
    `;
  }

  const visibleSlice = allConsolidated.slice(0, dagRenderLimit);
  const remainingCount = allConsolidated.length - visibleSlice.length;

  let html = '';
  for (let i = 0; i < visibleSlice.length; i++) {
    html += renderSingleDagCardHtml(visibleSlice[i]);
  }
  if (remainingCount > 0) {
    html += renderDagLoadMoreFooterHtml(remainingCount);
  }
  return html;
}

function appendNextDagBatch(): void {
  const listContainer = document.getElementById('dag-wholesalers-container');
  if (!listContainer) return;

  const totalCount = currentFilteredCache.length;
  if (dagRenderLimit >= totalCount) {
    disconnectDagObserver();
    const oldFooter = document.getElementById('dag-load-more-wrap');
    if (oldFooter) oldFooter.remove();
    return;
  }

  const prevLimit = dagRenderLimit;
  const nextLimit = Math.min(totalCount, prevLimit + DAG_RENDER_BATCH_SIZE);
  dagRenderLimit = nextLimit;

  let batchHtml = '';
  for (let i = prevLimit; i < nextLimit; i++) {
    batchHtml += renderSingleDagCardHtml(currentFilteredCache[i]);
  }

  const oldFooter = document.getElementById('dag-load-more-wrap');
  if (oldFooter) {
    oldFooter.insertAdjacentHTML('beforebegin', batchHtml);
    const remainingCount = totalCount - nextLimit;
    if (remainingCount > 0) {
      oldFooter.outerHTML = renderDagLoadMoreFooterHtml(remainingCount);
      setupDagLoadMoreObserver();
    } else {
      disconnectDagObserver();
      oldFooter.remove();
    }
  } else {
    listContainer.insertAdjacentHTML('beforeend', batchHtml);
  }
}

function setupDagLoadMoreObserver(): void {
  disconnectDagObserver();
  if (typeof IntersectionObserver === 'undefined') return;
  const sentinel = document.getElementById('dag-scroll-sentinel');
  if (!sentinel) return;

  dagLoadMoreObserver = new IntersectionObserver(
    (entries) => {
      for (let i = 0; i < entries.length; i++) {
        if (entries[i].isIntersecting) {
          appendNextDagBatch();
          break;
        }
      }
    },
    { root: null, rootMargin: '260px 0px', threshold: 0.01 }
  );
  dagLoadMoreObserver.observe(sentinel);
}

function getDagSearchCountText(filteredCount: number, totalCount: number, hasActiveSearch: boolean): string {
  if (hasActiveSearch) {
    return `মিল পাওয়া গেছে: ${toBengaliNumber(filteredCount)} / ${toBengaliNumber(totalCount)} জন`;
  }
  return `মোট ${toBengaliNumber(totalCount)} জন`;
}

function updateDagSearchResultsDom(): void {
  const listContainer = document.getElementById('dag-wholesalers-container');
  if (!listContainer) return;

  disconnectDagObserver();
  const cache = getOrBuildDagCache();
  const baseConsolidated = cache.baseConsolidated;
  const filteredConsolidated = filterConsolidatedWithCache(cache, dagSearchQuery);
  const hasActiveSearch = Boolean(normalizeSearchText(dagSearchQuery));

  listContainer.innerHTML = renderDagWholesalersListHtml(filteredConsolidated, hasActiveSearch);
  setupDagLoadMoreObserver();

  const countBadge = document.getElementById('dag-search-count-badge');
  if (countBadge) {
    countBadge.textContent = getDagSearchCountText(filteredConsolidated.length, baseConsolidated.length, hasActiveSearch);
  }

  const resetWrap = document.getElementById('dag-search-reset-wrap');
  if (resetWrap) {
    resetWrap.innerHTML = dagSearchQuery
      ? `
      <button
        type="button"
        class="btn btn-secondary btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
        onclick="window.setDagSearchQuery('')"
        style="padding: 6px 12px; font-size: 12px; font-weight: 700;"
      >
        রিসেট
      </button>
    `
      : '';
  }
}

/**
 * Render the dedicated Paner Dag Somosti view
 */
export function renderDagSomostiView(): void {
  const container = document.getElementById('view-dag-somosti');
  if (!container) return;

  cleanupDagSomostiDomListeners();
  dagRenderLimit = DAG_RENDER_BATCH_SIZE;

  // Single cached O(1) or O(C + K*R) read computes baseConsolidated, stats, and staff list together
  const cache = getOrBuildDagCache();
  const baseConsolidated = cache.baseConsolidated;
  const allConsolidated = filterConsolidatedWithCache(cache, dagSearchQuery);
  const hasActiveSearch = Boolean(normalizeSearchText(dagSearchQuery));

  const totalWholesalers = baseConsolidated.length;
  const totalArotBira = cache.totalArotBira;
  const totalArotAmount = cache.totalArotAmount;

  const staffOptionsHtml = cache.staffList
    .map((s) => `<option value="${escapeHtml(s)}" ${dagStaffFilter === s ? 'selected' : ''}>${escapeHtml(s)}</option>`)
    .join('');

  const dateState = getDagDateFilterState();
  const isTodaySelected = dateState.isToday;
  const selectedDateDisplay = dateState.displayDateText;
  const selectedWeekday = dateState.weekdayText;
  const dateStatusBadgeText = isTodaySelected
    ? 'আজকের হিসাব'
    : dateState.isRange
    ? 'তারিখ সীমার হিসাব'
    : 'নির্বাচিত দিনের হিসাব';
  const arotBannerLine = storageService.getFormattedArotBannerLine();

  container.innerHTML = `
    <div class="ledger-paper-card no-print p-6 bg-[#ffffff] [border:1px_solid_#cbd5e1] [&&]:rounded-lg mb-6 [box-shadow:0_1px_4px_rgba(0,0,0,0.05)] print:hidden!" style="margin-bottom: 24px; padding: 22px;">
      <!-- Section Header -->
      <div class="ledger-paper-header gap-3 flex flex-col pb-4 [border-bottom:1px_solid_#e2e8f0] mb-4.5 sm:flex-row sm:justify-between sm:items-center" style="border-bottom: 2px solid #86efac; padding-bottom: 16px; margin-bottom: 20px;">
        <div>
          <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 4px; flex-wrap: wrap;">
            <span class="eod-badge py-0.5 px-2 inline-block text-[11.5px] font-bold text-[#0369a1] bg-[#f0f9ff] [border:1px_solid_#bae6fd] [&&]:rounded-sm mb-1.5 print:hidden! not-print:[#view-toka_#end-of-day-actions_&]:py-0.75 not-print:[#view-toka_#end-of-day-actions_&]:px-2.5 not-print:[#view-toka_#end-of-day-actions_&]:text-[13px]" style="background: #15803d; color: #ffffff;">আড়ত কেন্দ্রীয় সমন্বিত হিসাব</span>
            <span class="role-badge badge-admin py-0.5 px-1.5 text-[11px] font-bold rounded-sm bg-[#f1f5f9] text-[#334155] [&.badge-admin]:bg-[#fef3c7] [&.badge-admin]:text-[#92400e] [&.badge-admin]:[border:1px_solid_#fde68a] [&.badge-employee]:bg-[#e0f2fe] [&.badge-employee]:text-[#0369a1] [&.badge-employee]:[border:1px_solid_#bae6fd] print:hidden!">সকল স্টাফের কাঁচি একত্রীকরণ</span>
            <span id="dag-selected-date-badge" class="role-badge py-0.5 px-1.5 text-[11px] font-bold rounded-sm bg-[#f1f5f9] text-[#334155] [&.badge-admin]:bg-[#fef3c7] [&.badge-admin]:text-[#92400e] [&.badge-admin]:[border:1px_solid_#fde68a] [&.badge-employee]:bg-[#e0f2fe] [&.badge-employee]:text-[#0369a1] [&.badge-employee]:[border:1px_solid_#bae6fd] print:hidden!" style="background: ${isTodaySelected ? '#dcfce7' : '#e0f2fe'}; color: ${isTodaySelected ? '#14532d' : '#0369a1'}; border: 1px solid ${isTodaySelected ? '#86efac' : '#7dd3fc'}; font-weight: 800;">
              ${icon('calendar')} ${escapeHtml(dateStatusBadgeText)}: ${escapeHtml(selectedDateDisplay)}${selectedWeekday ? ` (${escapeHtml(selectedWeekday)})` : ''}
            </span>
          </div>
          ${arotBannerLine ? `
            <div style="font-size: 13.5px; font-weight: 700; color: #15803d; margin-bottom: 2px;">
              ${escapeHtml(arotBannerLine)}
            </div>
          ` : ''}
          <h2 class="ledger-paper-title text-[22px] font-bold text-[#0f172a]" style="color: #14532d; font-size: 24px;">পানের দাগ সমষ্টি (পাইকার ভিত্তিক সমন্বিত বিক্রয়)</h2>
          <p class="ledger-paper-subtitle text-[13.5px] text-[#64748b]" style="font-size: 13.5px; color: #475569;">
            নির্বাচিত দিন বা তারিখ সীমার সকল স্টাফ/লেখকের পৃথক কাঁচি থেকে একই পাইকারের সকল ক্রয় স্বয়ংক্রিয়ভাবে একটি চূড়ান্ত হিসাবে সমন্বিত
          </p>
        </div>
        <div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
          <button
            type="button"
            class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
            onclick="window.switchView('toka')"
            style="font-weight: 700; font-size: 13px;"
          >
            ← দৈনিক টোকায় ফিরুন
          </button>
          <button
            type="button"
            class="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]"
            onclick="window.expandAllDagCustomers(true)"
            style="font-weight: 700; font-size: 13px;"
          >
            সব বিস্তারিত খুলুন
          </button>
          <button
            type="button"
            class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
            onclick="window.expandAllDagCustomers(false)"
            style="font-weight: 600; font-size: 13px;"
          >
            সংক্ষেপ করুন
          </button>
        </div>
      </div>

      <!-- Date Filter Bar (Default Today + Single Date Picker + From-To Range) -->
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; background: #f8fafc; border: 1.5px solid #bbf7d0; border-radius: 8px; padding: 11px 16px; margin-bottom: 18px; flex-wrap: wrap;">
        <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
          <button
            type="button"
            id="dag-today-reset-btn"
            class="btn ${isTodaySelected ? 'btn-primary bg-[#166534] text-[#ffffff] [border:1px_solid_#14532d] [&&]:border-[#14532d] [&&]:font-bold hover:bg-[#14532d] hover:border-[#14532d]' : 'btn-secondary bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] hover:bg-[#f8fafc] [&&]:hover:border-[#94a3b8]'} py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10"
            onclick="window.resetDagDateToToday && window.resetDagDateToToday()"
            style="padding: 6px 14px; font-size: 13px; font-weight: 700; min-height: 36px;"
          >
            আজকের হিসাব
          </button>
          <div style="display: inline-flex; align-items: center; gap: 6px;">
            <label for="dag-date-picker" style="font-size: 13px; font-weight: 800; color: #14532d; margin: 0;">নির্দিষ্ট তারিখ:</label>
            <input
              type="date"
              id="dag-date-picker"
              class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
              value="${escapeHtml(dateState.selectedDateKey)}"
              onchange="window.setDagDateFilter && window.setDagDateFilter(this.value)"
              style="padding: 6px 10px; font-size: 13px; font-weight: 700; border: 1.5px solid ${dateState.mode === 'single' ? '#15803d' : '#86efac'}; border-radius: 6px; background: #ffffff; color: #0f172a; min-height: 36px; cursor: pointer;"
            />
          </div>
          <div style="display: inline-flex; align-items: center; gap: 6px; background: #ffffff; border: 1.5px solid ${dateState.isRange ? '#15803d' : '#cbd5e1'}; border-radius: 6px; padding: 3px 8px; flex-wrap: wrap;">
            <span style="font-size: 12.5px; font-weight: 800; color: #14532d;">শুরু:</span>
            <input
              type="date"
              id="dag-from-date-picker"
              class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
              value="${escapeHtml(dateState.fromDateKey)}"
              onchange="window.applyDagDateRange && window.applyDagDateRange()"
              style="padding: 4px 8px; font-size: 12.5px; font-weight: 700; border: 1px solid #cbd5e1; border-radius: 4px; height: 30px; cursor: pointer;"
            />
            <span style="font-size: 12.5px; font-weight: 800; color: #14532d;">শেষ:</span>
            <input
              type="date"
              id="dag-to-date-picker"
              class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
              value="${escapeHtml(dateState.toDateKey)}"
              onchange="window.applyDagDateRange && window.applyDagDateRange()"
              style="padding: 4px 8px; font-size: 12.5px; font-weight: 700; border: 1px solid #cbd5e1; border-radius: 4px; height: 30px; cursor: pointer;"
            />
          </div>
        </div>
        <div style="font-size: 13px; font-weight: 700; color: #166534;">
          প্রদর্শিত: <strong style="color: #0f172a;">${escapeHtml(selectedDateDisplay)}</strong>${selectedWeekday ? ` <span style="color: #15803d;">(${escapeHtml(selectedWeekday)})</span>` : ''}
        </div>
      </div>

      <!-- Stats Bar -->
      <div class="ledger-stats-bar py-3.5 px-4 gap-3 grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] bg-[#f8fafc] [border:1px_solid_#e2e8f0] [&&]:rounded-md mb-5 print:hidden!" style="background: #f0fdf4; border: 1.5px solid #86efac; border-radius: 8px; padding: 16px 20px; margin-bottom: 22px;">
        <div class="ledger-stat-box gap-0.5 flex flex-col">
          <span class="ledger-stat-label text-[12px] text-[#64748b] font-medium" style="color: #166534; font-weight: 700;">মোট সক্রিয় পাইকার</span>
          <span class="ledger-stat-val text-[17px] font-bold text-[#0f172a]" style="color: #0f172a; font-size: 22px;">${toBengaliNumber(totalWholesalers)} জন</span>
        </div>
        <div class="ledger-stat-box gap-0.5 flex flex-col">
          <span class="ledger-stat-label text-[12px] text-[#64748b] font-medium" style="color: #166534; font-weight: 700;">সক্রিয় কাঁচি সংখ্যা</span>
          <span class="ledger-stat-val text-[17px] font-bold text-[#0f172a]" style="color: #0f172a; font-size: 22px;">${toBengaliNumber(cache.activeKachiCount)} টি</span>
        </div>
        <div class="ledger-stat-box gap-0.5 flex flex-col">
          <span class="ledger-stat-label text-[12px] text-[#64748b] font-medium" style="color: #166534; font-weight: 700;">সর্বমোট বিক্রিত বিরা</span>
          <span class="ledger-stat-val text-[17px] font-bold text-[#0f172a]" style="color: #0284c7; font-size: 24px; font-weight: 800;">${toBengaliNumber(totalArotBira)} বীরা</span>
        </div>
        <div class="ledger-stat-box gap-0.5 flex flex-col">
          <span class="ledger-stat-label text-[12px] text-[#64748b] font-medium" style="color: #166534; font-weight: 700;">সর্বমোট বিক্রয় মূল্য</span>
          <span class="ledger-stat-val text-[17px] font-bold text-[#0f172a]" style="color: #15803d; font-size: 24px; font-weight: 800;">৳ ${formatPrintNumberBengali(totalArotAmount)}</span>
        </div>
      </div>

      <!-- Filter & Search Controls -->
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; background: #ffffff; border: 1.5px solid #cbd5e1; border-radius: 8px; padding: 12px 16px; margin-bottom: 20px; flex-wrap: wrap;">
        <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap; flex: 1; min-width: 260px;">
          <div style="position: relative; flex: 1; min-width: 200px;">
            <input
              type="text"
              id="dag-search-input"
              class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
              placeholder="পাইকারের নাম, কোড বা মোবাইল দিয়ে খুঁজুন..."
              value="${escapeHtml(dagSearchQuery)}"
              oninput="window.handleDagSearchInput ? window.handleDagSearchInput(this.value) : window.setDagSearchQuery(this.value)"
              onkeydown="window.handleDagSearchKeyDown ? window.handleDagSearchKeyDown(event) : null"
              style="padding: 8px 12px; font-size: 13.5px; font-weight: 600; width: 100%; border-radius: 6px;"
            />
          </div>
          <span id="dag-search-count-badge" style="font-size: 12.5px; font-weight: 700; color: #166534; background: #f0fdf4; border: 1px solid #bbf7d0; padding: 5px 10px; border-radius: 6px; white-space: nowrap;">
            ${getDagSearchCountText(allConsolidated.length, baseConsolidated.length, hasActiveSearch)}
          </span>
          <span id="dag-search-reset-wrap">
            ${dagSearchQuery ? `
              <button
                type="button"
                class="btn btn-secondary btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
                onclick="window.setDagSearchQuery('')"
                style="padding: 6px 12px; font-size: 12px; font-weight: 700;"
              >
                রিসেট
              </button>
            ` : ''}
          </span>
        </div>
        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
          <span style="font-size: 13px; font-weight: 700; color: #166534;">লেখক/স্টাফ ফিল্টার:</span>
          <select
            id="dag-staff-filter"
            class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
            onchange="window.setDagStaffFilter(this.value)"
            style="padding: 6px 12px; font-size: 13px; font-weight: 700; cursor: pointer; min-width: 140px;"
          >
            <option value="all" ${dagStaffFilter === 'all' ? 'selected' : ''}>সব স্টাফ (একত্রিত)</option>
            ${staffOptionsHtml}
          </select>
        </div>
      </div>

      <!-- Wholesalers List Cards -->
      <div id="dag-wholesalers-container" style="display: flex; flex-direction: column; gap: 16px;">
        ${renderDagWholesalersListHtml(allConsolidated, hasActiveSearch)}
      </div>
    </div>
  `;

  setupDagLoadMoreObserver();
}

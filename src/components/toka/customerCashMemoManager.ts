/**
 * Customer Cash Memo Manager
 * Generates and prints wholesale customer-wise compact Cash Memos directly from Toka data
 * across all active Kachis for a selected customer.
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
  parseBengaliOrEnglishNumber,
  bengaliToEnglishDigits,
  normalizeSearchText,
  toDisplayDate,
  toCanonicalDateKey,
  getBengaliWeekdayName
} from '../../utils/bengali';
import { formatCustomerCode } from '../../utils/calculations';
import type { Customer, KachiRow } from '../../types/index';

export interface CustomerCashMemoTransaction {
  kachiId: string;
  kachiName: string;
  biraToka?: string | number;
  quantity: number;
  rate: number;
  total: number;
  rowId: string;
  recordedBy?: string;
  staffName?: string;
}

export interface CustomerCashMemoData {
  customer: Customer;
  transactions: CustomerCashMemoTransaction[];
  totalQuantity: number;
  totalAmount: number;
  formattedDate: string;
  formattedTime: string;
}

export type MemoDateFilterMode = 'today' | 'single' | 'range';

let currentSelectedCustomerId: string | null = null;
let currentSearchQuery = '';
let isPrintingMemo = false;
let memoDateMode: MemoDateFilterMode = 'today';
let memoSingleDateKey = toCanonicalDateKey(new Date());
let memoFromDateKey = memoSingleDateKey;
let memoToDateKey = memoSingleDateKey;
let memoLastArotId = '';

function ensureMemoDateState(forceResetToday: boolean = false): void {
  const arotId = storageService.getActiveArotId();
  const todayKey = toCanonicalDateKey(new Date());
  if (forceResetToday || memoLastArotId !== arotId) {
    memoLastArotId = arotId;
    memoDateMode = 'today';
    memoSingleDateKey = todayKey;
    memoFromDateKey = todayKey;
    memoToDateKey = todayKey;
  }
  if (!memoSingleDateKey) memoSingleDateKey = todayKey;
  if (!memoFromDateKey) memoFromDateKey = todayKey;
  if (!memoToDateKey) memoToDateKey = memoFromDateKey;
}

export function getMemoDateFilterState(): {
  mode: MemoDateFilterMode;
  singleDateKey: string;
  fromDateKey: string;
  toDateKey: string;
  isToday: boolean;
  isRange: boolean;
  storageFilter: string | { fromDate: string; toDate: string };
  formattedDate: string;
  badgeText: string;
} {
  ensureMemoDateState(false);
  const todayKey = toCanonicalDateKey(new Date());
  if (memoDateMode === 'today') {
    const formattedDate = toDisplayDate(todayKey, true) || getFormattedBengaliDate();
    return {
      mode: 'today',
      singleDateKey: todayKey,
      fromDateKey: todayKey,
      toDateKey: todayKey,
      isToday: true,
      isRange: false,
      storageFilter: todayKey,
      formattedDate,
      badgeText: `আজকের হিসাব (${formattedDate})`,
    };
  }
  if (memoDateMode === 'single') {
    const dk = toCanonicalDateKey(memoSingleDateKey) || todayKey;
    const formattedDate = toDisplayDate(dk, true) || getFormattedBengaliDate();
    const isToday = dk === todayKey;
    return {
      mode: 'single',
      singleDateKey: dk,
      fromDateKey: dk,
      toDateKey: dk,
      isToday,
      isRange: false,
      storageFilter: dk,
      formattedDate,
      badgeText: isToday ? `আজকের হিসাব (${formattedDate})` : formattedDate,
    };
  }
  const fRaw = toCanonicalDateKey(memoFromDateKey) || todayKey;
  const tRaw = toCanonicalDateKey(memoToDateKey) || fRaw;
  const [fKey, tKey] = fRaw <= tRaw ? [fRaw, tRaw] : [tRaw, fRaw];
  const isSameDay = fKey === tKey;
  const formattedDate = isSameDay
    ? (toDisplayDate(fKey, true) || getFormattedBengaliDate())
    : `${toDisplayDate(fKey, true)} থেকে ${toDisplayDate(tKey, true)}`;
  const isToday = isSameDay && fKey === todayKey;
  return {
    mode: 'range',
    singleDateKey: fKey,
    fromDateKey: fKey,
    toDateKey: tKey,
    isToday,
    isRange: !isSameDay,
    storageFilter: isSameDay ? fKey : { fromDate: fKey, toDate: tKey },
    formattedDate,
    badgeText: isToday ? `আজকের হিসাব (${formattedDate})` : formattedDate,
  };
}

function syncMemoDateFilterUI(): void {
  if (typeof document === 'undefined') return;
  const state = getMemoDateFilterState();

  const btnToday = document.getElementById('memo-date-mode-today');
  const btnSingle = document.getElementById('memo-date-mode-single');
  const btnRange = document.getElementById('memo-date-mode-range');
  const singleWrap = document.getElementById('memo-single-date-wrap');
  const rangeWrap = document.getElementById('memo-range-date-wrap');
  const singleInput = document.getElementById('memo-single-date-input') as HTMLInputElement | null;
  const fromInput = document.getElementById('memo-from-date-input') as HTMLInputElement | null;
  const toInput = document.getElementById('memo-to-date-input') as HTMLInputElement | null;
  const badge = document.getElementById('memo-active-date-badge');

  const btnMap: Array<{ el: HTMLElement | null; active: boolean }> = [
    { el: btnToday, active: state.mode === 'today' },
    { el: btnSingle, active: state.mode === 'single' },
    { el: btnRange, active: state.mode === 'range' },
  ];
  btnMap.forEach(({ el, active }) => {
    if (!el) return;
    el.className = `btn ${active ? 'btn-primary bg-[#166534] text-[#ffffff] [border:1px_solid_#14532d] [&&]:border-[#14532d] [&&]:font-bold hover:bg-[#14532d] hover:border-[#14532d]' : 'btn-secondary bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] hover:bg-[#f8fafc] [&&]:hover:border-[#94a3b8]'} btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10`;
  });

  if (singleWrap) singleWrap.style.display = state.mode === 'single' ? 'flex' : 'none';
  if (rangeWrap) rangeWrap.style.display = state.mode === 'range' ? 'flex' : 'none';

  if (singleInput && singleInput.value !== state.singleDateKey) {
    singleInput.value = state.singleDateKey;
  }
  if (fromInput && fromInput.value !== state.fromDateKey) {
    fromInput.value = state.fromDateKey;
  }
  if (toInput && toInput.value !== state.toDateKey) {
    toInput.value = state.toDateKey;
  }
  if (badge) {
    const wd = !state.isRange ? getBengaliWeekdayName(state.singleDateKey) : '';
    badge.textContent = wd ? `${state.badgeText} (${wd})` : state.badgeText;
  }
}

export function setMemoDateFilterMode(mode: MemoDateFilterMode): void {
  const todayKey = toCanonicalDateKey(new Date());
  ensureMemoDateState(false);
  if (mode === 'today') {
    memoDateMode = 'today';
    memoSingleDateKey = todayKey;
    memoFromDateKey = todayKey;
    memoToDateKey = todayKey;
  } else if (mode === 'single') {
    memoDateMode = 'single';
    memoSingleDateKey = memoSingleDateKey || todayKey;
  } else {
    memoDateMode = 'range';
    memoFromDateKey = memoFromDateKey || todayKey;
    memoToDateKey = memoToDateKey || memoFromDateKey;
  }
  syncMemoDateFilterUI();
  renderMemoCustomerList();
  const customers = storageService.getCustomers();
  const selected = currentSelectedCustomerId
    ? customers.find((c) => c.customerId === currentSelectedCustomerId) || null
    : null;
  renderSelectedCustomerPreview(selected);
}

export function applyMemoSingleDate(dateStr: string): void {
  const todayKey = toCanonicalDateKey(new Date());
  ensureMemoDateState(false);
  const canonical = toCanonicalDateKey(dateStr || todayKey) || todayKey;
  memoDateMode = 'single';
  memoSingleDateKey = canonical;
  memoFromDateKey = canonical;
  memoToDateKey = canonical;
  syncMemoDateFilterUI();
  renderMemoCustomerList();
  const customers = storageService.getCustomers();
  const selected = currentSelectedCustomerId
    ? customers.find((c) => c.customerId === currentSelectedCustomerId) || null
    : null;
  renderSelectedCustomerPreview(selected);
}

export function applyMemoDateRange(fromStr?: string, toStr?: string): void {
  const todayKey = toCanonicalDateKey(new Date());
  ensureMemoDateState(false);
  const fromEl = typeof document !== 'undefined'
    ? (document.getElementById('memo-from-date-input') as HTMLInputElement | null)
    : null;
  const toEl = typeof document !== 'undefined'
    ? (document.getElementById('memo-to-date-input') as HTMLInputElement | null)
    : null;
  const rawFrom = (fromStr !== undefined ? fromStr : (fromEl?.value || '')).trim();
  const rawTo = (toStr !== undefined ? toStr : (toEl?.value || '')).trim();
  const cFrom = toCanonicalDateKey(rawFrom) || toCanonicalDateKey(rawTo) || todayKey;
  const cTo = toCanonicalDateKey(rawTo) || cFrom;
  const [normFrom, normTo] = cFrom <= cTo ? [cFrom, cTo] : [cTo, cFrom];

  memoDateMode = 'range';
  memoFromDateKey = normFrom;
  memoToDateKey = normTo;
  memoSingleDateKey = normFrom;
  syncMemoDateFilterUI();
  renderMemoCustomerList();
  const customers = storageService.getCustomers();
  const selected = currentSelectedCustomerId
    ? customers.find((c) => c.customerId === currentSelectedCustomerId) || null
    : null;
  renderSelectedCustomerPreview(selected);
}

/**
 * Open the Customer Cash Memo Selection Modal on the Toka page
 */
export function openCustomerCashMemoModal(): void {
  const modal = document.getElementById('customer-cash-memo-modal');
  if (!modal) return;

  currentSelectedCustomerId = null;
  currentSearchQuery = '';
  ensureMemoDateState(true);

  const searchInput = document.getElementById('memo-customer-search-input') as HTMLInputElement | null;
  if (searchInput) {
    searchInput.value = '';
  }

  syncMemoDateFilterUI();
  // Update customer selection list
  renderMemoCustomerList();
  // Reset selected customer preview panel
  renderSelectedCustomerPreview(null);

  modal.classList.add('active');
  setTimeout(() => {
    if (searchInput) searchInput.focus();
  }, 100);
}

/**
 * Close the Customer Cash Memo Modal
 */
export function closeCustomerCashMemoModal(): void {
  const modal = document.getElementById('customer-cash-memo-modal');
  if (modal) {
    modal.classList.remove('active');
  }
  currentSelectedCustomerId = null;
}

/**
 * Handle live search in Customer Selection modal
 */
export function handleMemoCustomerSearch(query: string): void {
  currentSearchQuery = query || '';
  renderMemoCustomerList();
}

/**
 * Select a customer for Cash Memo generation
 */
export function selectCustomerForCashMemo(customerId: string): void {
  currentSelectedCustomerId = customerId;
  // Re-render list to highlight selected item
  renderMemoCustomerList();

  const customers = storageService.getCustomers();
  const selected = customers.find((c) => c.customerId === customerId) || null;
  renderSelectedCustomerPreview(selected);
}

/**
 * Check if a Toka row belongs to a given customer across all staff and kachis
 */
export function isRowBelongingToCustomer(
  row: KachiRow,
  customer: Customer,
  allCustomers: Customer[]
): boolean {
  if (row.isVoided) return false;
  const rawName = (row.customer || '').trim();
  if (!rawName) return false;

  const targetId = customer.customerId;
  const targetCodeNorm = normalizeSearchText(formatCustomerCode(customer.customerCode));
  const targetNameNorm = normalizeSearchText(customer.name);
  const rawNameNorm = normalizeSearchText(rawName);

  // 1. If row already has a customerId, it MUST match the target customer's ID
  if (row.customerId && row.customerId.trim()) {
    return row.customerId.trim() === targetId;
  }

  // 2. Fallback when row has no customerId: match by code or unique normalized name
  if (targetCodeNorm && normalizeSearchText(formatCustomerCode(rawName)) === targetCodeNorm) {
    return true;
  }
  if (rawNameNorm && rawNameNorm === targetNameNorm) {
    // Ensure no other customer with a different ID has this same name
    const matchesWithName = allCustomers.filter((c) => normalizeSearchText(c.name) === targetNameNorm);
    if (matchesWithName.length === 1 && matchesWithName[0].customerId === targetId) {
      return true;
    }
  }

  return false;
}

export interface ConsolidatedCustomerTransactionsEntry {
  customer: Customer;
  transactions: CustomerCashMemoTransaction[];
  totalQuantity: number;
  totalAmount: number;
}

export interface ConsolidatedCustomerTransactionsIndex {
  byCustomerId: Map<string, ConsolidatedCustomerTransactionsEntry>;
  txCountByCustomerId: Map<string, number>;
  activeKachiCount: number;
  staffNames: Set<string>;
}

/**
 * Single-pass O(C + K*R) indexer across all non-voided Kachis and rows.
 * Preserves 100% identical customer-matching semantics as isRowBelongingToCustomer()
 * while eliminating O(C * K * R + C^2) nested loops.
 */
export function buildConsolidatedCustomerTransactionsIndex(
  allCustomers: Customer[],
  kachisInput?: ReturnType<typeof storageService.getKachis>
): ConsolidatedCustomerTransactionsIndex {
  const kachis = kachisInput || storageService.getKachis();
  const byId = new Map<string, Customer>();
  const byCodeNorm = new Map<string, Customer[]>();
  const nameCount = new Map<string, number>();
  const byNameNorm = new Map<string, Customer>();

  const byCustomerId = new Map<string, ConsolidatedCustomerTransactionsEntry>();
  const txCountByCustomerId = new Map<string, number>();
  const seenRowIdsByCustomer = new Map<string, Set<string>>();
  const staffNames = new Set<string>();

  for (let i = 0; i < allCustomers.length; i++) {
    const c = allCustomers[i];
    const cid = (c.customerId || '').trim();
    if (cid) {
      byId.set(cid, c);
      byCustomerId.set(cid, {
        customer: c,
        transactions: [],
        totalQuantity: 0,
        totalAmount: 0,
      });
      txCountByCustomerId.set(cid, 0);
      seenRowIdsByCustomer.set(cid, new Set<string>());
    }

    const codeNorm = normalizeSearchText(formatCustomerCode(c.customerCode));
    if (codeNorm) {
      let arr = byCodeNorm.get(codeNorm);
      if (!arr) {
        arr = [];
        byCodeNorm.set(codeNorm, arr);
      }
      arr.push(c);
    }

    const nameNorm = normalizeSearchText(c.name);
    if (nameNorm) {
      nameCount.set(nameNorm, (nameCount.get(nameNorm) || 0) + 1);
      byNameNorm.set(nameNorm, c);
    }
  }

  let activeKachiCount = 0;

  for (let kIdx = 0; kIdx < kachis.length; kIdx++) {
    const kachi = kachis[kIdx];
    if (kachi.isVoided) continue;
    activeKachiCount += 1;

    const kachiStaff = (kachi.assignedStaffName || '').trim();
    if (kachiStaff) staffNames.add(kachiStaff);

    const rows = kachi.rows;
    for (let rIdx = 0; rIdx < rows.length; rIdx++) {
      const row = rows[rIdx];
      if (row.isVoided) continue;

      if (row.recordedBy) {
        const rb = row.recordedBy.trim();
        if (rb) staffNames.add(rb);
      }

      const rawName = (row.customer || '').trim();
      if (!rawName) continue;

      const rCid = (row.customerId || '').trim();
      let matchedCustomers: Customer[] | null = null;

      if (rCid) {
        const exact = byId.get(rCid);
        if (exact) {
          matchedCustomers = [exact];
        }
      } else {
        const rawCodeNorm = normalizeSearchText(formatCustomerCode(rawName));
        const codeMatches = rawCodeNorm ? byCodeNorm.get(rawCodeNorm) : undefined;
        const rawNameNorm = normalizeSearchText(rawName);
        const uniqueNameMatch =
          rawNameNorm && nameCount.get(rawNameNorm) === 1 ? byNameNorm.get(rawNameNorm) : undefined;

        if (codeMatches && codeMatches.length > 0 && uniqueNameMatch) {
          if (codeMatches.length === 1 && codeMatches[0].customerId === uniqueNameMatch.customerId) {
            matchedCustomers = [uniqueNameMatch];
          } else {
            const seenCid = new Set<string>();
            matchedCustomers = [];
            for (const cm of codeMatches) {
              if (!seenCid.has(cm.customerId)) {
                seenCid.add(cm.customerId);
                matchedCustomers.push(cm);
              }
            }
            if (!seenCid.has(uniqueNameMatch.customerId)) {
              matchedCustomers.push(uniqueNameMatch);
            }
          }
        } else if (codeMatches && codeMatches.length > 0) {
          matchedCustomers = codeMatches;
        } else if (uniqueNameMatch) {
          matchedCustomers = [uniqueNameMatch];
        }
      }

      if (!matchedCustomers || matchedCustomers.length === 0) continue;

      const qty = Number(parseBengaliOrEnglishNumber(row.quantity)) || 0;
      const rate = Number(parseBengaliOrEnglishNumber(row.rate)) || 0;
      const total = qty * rate;

      const activeOwnerClean = (storageService.getBusinessProfile().ownerName || '').trim().replace(/^প্রোঃ\s*/, '');
      const rowWriter = (row.recordedBy && row.recordedBy.trim()) || '';
      const relevantStaffName =
        (rowWriter && rowWriter !== activeOwnerClean ? rowWriter : '') ||
        kachiStaff ||
        rowWriter ||
        (kachi as unknown as { staffName?: string }).staffName ||
        (kachi as unknown as { author?: string }).author ||
        (kachi as unknown as { createdBy?: string }).createdBy ||
        kachi.name;

      for (let mIdx = 0; mIdx < matchedCustomers.length; mIdx++) {
        const mc = matchedCustomers[mIdx];
        const seen = seenRowIdsByCustomer.get(mc.customerId);
        const entry = byCustomerId.get(mc.customerId);
        if (!seen || !entry || seen.has(row.id)) continue;

        seen.add(row.id);
        entry.transactions.push({
          kachiId: kachi.id,
          kachiName: kachi.name,
          biraToka: row.biraToka || '',
          quantity: qty,
          rate: rate,
          total: total,
          rowId: row.id,
          recordedBy: relevantStaffName,
          staffName: relevantStaffName,
        });
        entry.totalQuantity += qty;
        entry.totalAmount += total;
        txCountByCustomerId.set(mc.customerId, entry.transactions.length);
      }
    }
  }

  return {
    byCustomerId,
    txCountByCustomerId,
    activeKachiCount,
    staffNames,
  };
}

/**
 * Collect all active Toka transactions for the selected customer directly from Toka Kachis across all 7 staff
 */
export function collectCustomerTokaTransactions(
  customer: Customer,
  dateFilter?: string | { fromDate?: string; toDate?: string }
): CustomerCashMemoData {
  const kachis = dateFilter ? storageService.getKachis(dateFilter) : storageService.getKachis();
  const allCustomers = storageService.getCustomers();
  const transactions: CustomerCashMemoTransaction[] = [];
  const seenRowIds = new Set<string>();
  let totalQuantity = 0;
  let totalAmount = 0;

  // Lazy-computed name count map only if needed for an unlinked row fallback
  let nameCountCache: Map<string, number> | null = null;
  const targetId = customer.customerId;
  const targetCodeNorm = normalizeSearchText(formatCustomerCode(customer.customerCode));
  const targetNameNorm = normalizeSearchText(customer.name);
  const activeOwnerClean = (storageService.getBusinessProfile().ownerName || '').trim().replace(/^প্রোঃ\s*/, '');

  kachis.forEach((kachi) => {
    // Exclude voided kachis
    if (kachi.isVoided) return;

    const kachiStaff = (kachi.assignedStaffName || '').trim();

    kachi.rows.forEach((row) => {
      // Exclude voided rows
      if (row.isVoided) return;

      const rawName = (row.customer || '').trim();
      if (!rawName) return;

      let belongs = false;
      if (row.customerId && row.customerId.trim()) {
        belongs = row.customerId.trim() === targetId;
      } else if (targetCodeNorm && normalizeSearchText(formatCustomerCode(rawName)) === targetCodeNorm) {
        belongs = true;
      } else if (targetNameNorm && normalizeSearchText(rawName) === targetNameNorm) {
        if (!nameCountCache) {
          nameCountCache = new Map<string, number>();
          allCustomers.forEach((c) => {
            const n = normalizeSearchText(c.name);
            if (n) nameCountCache!.set(n, (nameCountCache!.get(n) || 0) + 1);
          });
        }
        belongs = nameCountCache.get(targetNameNorm) === 1;
      }

      if (belongs) {
        if (!seenRowIds.has(row.id)) {
          seenRowIds.add(row.id);

          const qty = Number(parseBengaliOrEnglishNumber(row.quantity)) || 0;
          const rate = Number(parseBengaliOrEnglishNumber(row.rate)) || 0;
          const total = qty * rate;

          // Staff name resolution: Rahim's kachi -> Rahim, Karim's kachi -> Karim
          const rowWriter = (row.recordedBy && row.recordedBy.trim()) || '';
          const relevantStaffName =
            (rowWriter && rowWriter !== activeOwnerClean ? rowWriter : '') ||
            kachiStaff ||
            rowWriter ||
            (kachi as unknown as { staffName?: string }).staffName ||
            (kachi as unknown as { author?: string }).author ||
            (kachi as unknown as { createdBy?: string }).createdBy ||
            kachi.name;

          transactions.push({
            kachiId: kachi.id,
            kachiName: kachi.name,
            biraToka: row.biraToka || '',
            quantity: qty,
            rate: rate,
            total: total,
            rowId: row.id,
            recordedBy: relevantStaffName,
            staffName: relevantStaffName,
          });
          totalQuantity += qty;
          totalAmount += total;
        }
      }
    });
  });

  let formattedDateDisplay = getFormattedBengaliDate();
  if (typeof dateFilter === 'string' && dateFilter.trim()) {
    formattedDateDisplay = toDisplayDate(dateFilter, true);
  } else if (dateFilter && typeof dateFilter === 'object') {
    const fKey = toCanonicalDateKey(dateFilter.fromDate || '');
    const tKey = toCanonicalDateKey(dateFilter.toDate || '') || fKey;
    if (fKey && tKey) {
      const [minK, maxK] = fKey <= tKey ? [fKey, tKey] : [tKey, fKey];
      formattedDateDisplay =
        minK === maxK
          ? toDisplayDate(minK, true)
          : `${toDisplayDate(minK, true)} থেকে ${toDisplayDate(maxK, true)}`;
    }
  }

  return {
    customer,
    transactions,
    totalQuantity,
    totalAmount,
    formattedDate: formattedDateDisplay,
    formattedTime: getFormattedBengaliTime(),
  };
}

/**
 * Render customer list inside the modal with today's Toka activity indicators
 */
function renderMemoCustomerList(): void {
  const listContainer = document.getElementById('memo-customer-results-list');
  const countBadge = document.getElementById('memo-customer-count-badge');
  if (!listContainer) return;

  const dateState = getMemoDateFilterState();
  const customers = storageService.getCustomers();
  const kachis = storageService.getKachis(dateState.storageFilter);

  // Single-pass O(C + K*R) transaction count index across filtered kachis
  const indexed = buildConsolidatedCustomerTransactionsIndex(customers, kachis);
  const todayTxCountMap = indexed.txCountByCustomerId;

  // Filter customers based on search query (supporting NFC Unicode, Bengali/English digits, customerCode, mobile/phone, partial multi-word)
  const q = normalizeSearchText(currentSearchQuery);
  const qEng = normalizeSearchText(bengaliToEnglishDigits(q));
  const strippedQ = q.replace(/^[c][-_]?/, '');
  const strippedQEng = qEng.replace(/^[c][-_]?/, '').replace(/^0+(?=\d)/, '');
  const tokens = qEng.split(' ').filter(Boolean);

  const filtered = customers.filter((c) => {
    if (!q) return true;
    const nameNorm = normalizeSearchText(c.name);
    const nameEng = normalizeSearchText(bengaliToEnglishDigits(c.name));
    const cCodeRaw = normalizeSearchText(c.customerCode);
    const cCodeEng = normalizeSearchText(bengaliToEnglishDigits(cCodeRaw));
    const cCodePure = normalizeSearchText(formatCustomerCode(c.customerCode));
    const phoneRaw = normalizeSearchText(c.mobile || (c as unknown as { phone?: string }).phone || '');
    const phoneEng = normalizeSearchText(bengaliToEnglishDigits(phoneRaw));
    const haystack = [nameNorm, nameEng, cCodeRaw, cCodeEng, cCodePure, phoneRaw, phoneEng].filter(Boolean).join(' ');

    const matchName = nameNorm.includes(q) || nameEng.includes(qEng);
    const matchCode =
      cCodeRaw.includes(q) ||
      cCodeRaw.includes(qEng) ||
      cCodeEng.includes(qEng) ||
      (strippedQ.length > 0 && cCodePure.includes(strippedQ)) ||
      (strippedQEng.length > 0 && (cCodePure.includes(strippedQEng) || cCodeEng.includes(strippedQEng)));
    const matchMobile =
      phoneRaw.includes(q) ||
      phoneEng.includes(qEng);
    const matchTokens = tokens.length > 1 && tokens.every((tok) => haystack.includes(tok));
    return matchName || matchCode || matchMobile || matchTokens;
  });

  // Sort: customers with today's transactions first, then alphabetically
  filtered.sort((a, b) => {
    const aTx = todayTxCountMap.get(a.customerId) || 0;
    const bTx = todayTxCountMap.get(b.customerId) || 0;
    if (aTx !== bTx) return bTx - aTx;
    return a.name.localeCompare(b.name, 'bn');
  });

  if (countBadge) {
    countBadge.textContent = `${toBengaliNumber(filtered.length)} জন পাওয়া গেছে`;
  }

  if (filtered.length === 0) {
    listContainer.innerHTML = `
      <div style="text-align: center; padding: 18px 10px; color: #94a3b8; font-size: 13px;">
        কোনো পার্টি পাওয়া যায়নি
      </div>
    `;
    return;
  }

  listContainer.innerHTML = filtered
    .map((c) => {
      const isSelected = c.customerId === currentSelectedCustomerId;
      const txCount = todayTxCountMap.get(c.customerId) || 0;
      const hasTx = txCount > 0;
      const pureCode = formatCustomerCode(c.customerCode);
      const codeDisplay = pureCode ? toBengaliNumber(pureCode) : '';

      return `
        <div
          class="memo-cust-item ${isSelected ? 'selected' : ''} not-print:[#customer-cash-memo-modal_&]:py-2.5! not-print:[#customer-cash-memo-modal_&]:px-3! not-print:[#customer-cash-memo-modal_&>div:first-child>span:first-child]:text-[16px]! not-print:[#customer-cash-memo-modal_&>div:first-child>span:last-child]:text-[13px]! not-print:[#customer-cash-memo-modal_&>div:last-child>span]:text-[13px]!"
          onclick="window.selectCustomerForCashMemo('${escapeHtml(c.customerId)}')"
          style="
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 8px 10px;
            border-radius: 6px;
            cursor: pointer;
            background: ${isSelected ? '#dcfce7' : '#ffffff'};
            border: 1.5px solid ${isSelected ? '#16a34a' : '#e2e8f0'};
            transition: all 0.15s ease;
          "
          onmouseover="if (!this.classList.contains('selected')) { this.style.borderColor='#86efac'; this.style.background='#f0fdf4'; }"
          onmouseout="if (!this.classList.contains('selected')) { this.style.borderColor='#e2e8f0'; this.style.background='#ffffff'; }"
        >
          <div style="display: flex; align-items: center; gap: 8px;">
            <span style="font-weight: 800; font-size: 13.5px; color: ${isSelected ? '#14532d' : '#0f172a'};">
              ${escapeHtml(c.name)}
            </span>
            <span style="font-size: 11px; font-weight: 700; color: #166534; background: #f0fdf4; border: 1px solid #bbf7d0; padding: 1px 6px; border-radius: 4px;">
              কোড: ${codeDisplay}
            </span>
          </div>
          <div>
            ${
              hasTx
                ? `<span style="font-size: 11px; font-weight: 700; color: #15803d; background: #eefdf2; border: 1px solid #86efac; padding: 2px 7px; border-radius: 9999px;">
                    ${dateState.isToday ? 'আজকের' : 'নির্বাচিত'} টোকা: ${toBengaliNumber(txCount)}
                  </span>`
                : `<span style="font-size: 11px; color: #94a3b8;">
                    ${dateState.isToday ? 'আজ' : 'উক্ত তারিখে'} কোনো এন্ট্রি নেই
                  </span>`
            }
          </div>
        </div>
      `;
    })
    .join('');
}

/**
 * Render preview of selected customer's Toka transactions inside the modal
 */
function renderSelectedCustomerPreview(customer: Customer | null): void {
  const panel = document.getElementById('memo-selected-customer-panel');
  const printBtn = document.getElementById('btn-print-cash-memo') as HTMLButtonElement | null;
  if (!panel) return;

  if (!customer) {
    panel.innerHTML = `
      <div style="font-size: 13.5px; color: #64748b; text-align: center; padding: 20px 10px;">
        তালিকা থেকে পার্টি নির্বাচন করুন
      </div>
    `;
    if (printBtn) {
      printBtn.disabled = true;
    }
    return;
  }

  const dateState = getMemoDateFilterState();
  const memoData = collectCustomerTokaTransactions(customer, dateState.storageFilter);
  const { transactions, totalQuantity, totalAmount } = memoData;
  const pureCode = formatCustomerCode(customer.customerCode);
  const codeDisplay = pureCode ? toBengaliNumber(pureCode) : '';

  if (transactions.length === 0) {
    panel.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 8px; padding-bottom: 6px; border-bottom: 1px solid #bbf7d0;">
        <div>
          <span style="font-size: 11px; font-weight: 700; color: #166534; text-transform: uppercase;">নির্বাচিত পার্টি:</span>
          <h4 style="font-size: 16px; font-weight: 800; color: #14532d; margin: 2px 0 0 0;">${escapeHtml(customer.name)}</h4>
        </div>
        <div>
          <span style="background: #166534; color: #ffffff; padding: 2px 8px; border-radius: 4px; font-size: 12px; font-weight: 700;">
            কোড: ${codeDisplay}
          </span>
        </div>
      </div>
      <div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 6px; padding: 10px; text-align: center; color: #92400e; font-size: 13px; font-weight: 600;">
        ${dateState.isToday ? 'এই পার্টির জন্য আজকের কোনো টোকা এন্ট্রি পাওয়া যায়নি।' : `“${escapeHtml(dateState.formattedDate)}” সময়ে এই পার্টির কোনো টোকা এন্ট্রি পাওয়া যায়নি।`}
      </div>
    `;
    if (printBtn) {
      printBtn.disabled = true;
    }
    return;
  }

  if (printBtn) {
    printBtn.disabled = false;
  }

  const rowsPreviewHtml = transactions
    .map((tx) => {
      const writerDisplay = (tx.staffName && tx.staffName.trim())
        ? escapeHtml(tx.staffName.trim())
        : (tx.recordedBy ? escapeHtml(tx.recordedBy) : tx.kachiName);
      return `
        <tr style="border-bottom: 1px dashed #cbd5e1;">
          <td style="padding: 5px 6px; text-align: left; font-weight: 700; color: #166534;">${writerDisplay}</td>
          <td style="padding: 5px 6px; text-align: right; font-weight: 700; color: #0f172a;">${toBengaliNumber(tx.quantity)}</td>
          <td style="padding: 5px 6px; text-align: right; font-weight: 700; color: #0f172a;">৳ ${toBengaliNumber(tx.rate)}</td>
          <td style="padding: 5px 6px; text-align: right; font-weight: 800; color: #14532d;">৳ ${formatPrintNumberBengali(tx.total)}</td>
        </tr>
      `;
    })
    .join('');

  panel.innerHTML = `
    <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 8px; padding-bottom: 6px; border-bottom: 1px solid #bbf7d0;">
      <div>
        <span style="font-size: 11px; font-weight: 700; color: #166534; text-transform: uppercase;">নির্বাচিত পার্টি:</span>
        <h4 style="font-size: 16px; font-weight: 800; color: #14532d; margin: 2px 0 0 0;">${escapeHtml(customer.name)}</h4>
      </div>
      <div>
        <span style="background: #166534; color: #ffffff; padding: 2px 8px; border-radius: 4px; font-size: 12px; font-weight: 700;">
          কোড: ${codeDisplay}
        </span>
      </div>
    </div>
    <div class="memo-table-scroll" style="max-height: 120px; overflow-y: auto; overflow-x: hidden; -webkit-overflow-scrolling: touch; overscroll-behavior: contain; margin-bottom: 6px; border: 1.2px solid #bbf7d0; border-radius: 6px; background: #ffffff;">
      <table style="width: 100%; font-size: 11.5px; border-collapse: collapse;">
        <thead style="position: sticky; top: 0; z-index: 2;">
          <tr style="background: #eefdf2; color: #14532d; border-bottom: 1.2px solid #86efac;">
            <th style="padding: 4px 6px; text-align: left; font-weight: 800;">কাঁচি / লেখক</th>
            <th style="padding: 4px 6px; text-align: right; font-weight: 800;">বিরা</th>
            <th style="padding: 4px 6px; text-align: right; font-weight: 800;">দর</th>
            <th style="padding: 4px 6px; text-align: right; font-weight: 800;">মোট টাকা</th>
          </tr>
        </thead>
        <tbody>
          ${rowsPreviewHtml}
        </tbody>
      </table>
    </div>
    <div style="display: flex; justify-content: space-between; align-items: center; background: #ffffff; border: 1.2px solid #86efac; border-radius: 5px; padding: 5px 8px; font-size: 12px;">
      <span style="font-weight: 700; color: #166534;">
        মোট বিরা: <strong style="color: #0f172a;">${toBengaliNumber(totalQuantity)} বিরা</strong> (${toBengaliNumber(transactions.length)}টি এন্ট্রি)
      </span>
      <span style="font-weight: 800; color: #14532d; font-size: 13.5px;">
        সর্বমোট: <strong style="color: #14532d;">৳ ${formatPrintNumberBengali(totalAmount)}</strong>
      </span>
    </div>
  `;
}

export let currentPosPaperSize: '58mm' | '80mm' = '80mm';

/**
 * Toggle POS Thermal Receipt paper size between 58mm and 80mm
 */
export function setPosReceiptPaperSize(size: '58mm' | '80mm'): void {
  currentPosPaperSize = size;
  const btn58 = document.getElementById('memo-paper-btn-58mm');
  const btn80 = document.getElementById('memo-paper-btn-80mm');
  const badge = document.getElementById('memo-paper-badge');

  if (btn58 && btn80) {
    if (size === '58mm') {
      btn58.classList.add('active');
      btn58.style.background = '#15803d';
      btn58.style.color = '#ffffff';

      btn80.classList.remove('active');
      btn80.style.background = 'transparent';
      btn80.style.color = '#166534';
    } else {
      btn80.classList.add('active');
      btn80.style.background = '#15803d';
      btn80.style.color = '#ffffff';

      btn58.classList.remove('active');
      btn58.style.background = 'transparent';
      btn58.style.color = '#166534';
    }
  }

  if (badge) {
    badge.textContent = size;
  }
}

/**
 * Confirm and trigger reliable in-page print dialog for the selected customer's Cash Memo
 */
export function confirmPrintCustomerCashMemo(
  optSize?: '58mm' | '80mm',
  overrideMemoData?: CustomerCashMemoData
): void {
  // Synchronous top-level window open on user click gesture
  let printWin: Window | null = null;
  try {
    printWin = window.open('', '_blank');
  } catch (wErr) {
    console.warn('[CASH MEMO PRINT] window.open blocked or failed:', wErr);
    printWin = null;
  }

  if (isPrintingMemo) {
    if (printWin && !printWin.closed) {
      try { printWin.close(); } catch (cErr) {}
    }
    return;
  }
  if (!overrideMemoData && !currentSelectedCustomerId) {
    if (printWin && !printWin.closed) try { printWin.close(); } catch (cErr) {}
    toast.warning('প্রথমে একজন পার্টি নির্বাচন করুন');
    return;
  }
  const customers = storageService.getCustomers();
  const customer = overrideMemoData?.customer || customers.find((c) => c.customerId === currentSelectedCustomerId);
  if (!customer) {
    if (printWin && !printWin.closed) try { printWin.close(); } catch (cErr) {}
    toast.warning('পার্টির তথ্য পাওয়া যায়নি');
    return;
  }
  const activeDateState = getMemoDateFilterState();
  const memoData = overrideMemoData || collectCustomerTokaTransactions(customer, activeDateState.storageFilter);
  if (memoData.transactions.length === 0) {
    if (printWin && !printWin.closed) try { printWin.close(); } catch (cErr) {}
    toast.warning('এই পার্টির কোনো টোকা এন্ট্রি নেই');
    return;
  }

  const paperSize = optSize || currentPosPaperSize || '80mm';
  currentPosPaperSize = paperSize;
  isPrintingMemo = true;

  const printBtn = document.getElementById('btn-print-cash-memo') as HTMLButtonElement | null;
  const printBtnText = document.getElementById('btn-print-cash-memo-text');
  const origBtnText = printBtnText ? printBtnText.textContent : 'প্রিন্ট ক্যাশ মেমো';

  if (printBtn) {
    printBtn.disabled = true;
  }
  if (printBtnText) {
    printBtnText.textContent = 'প্রস্তুত হচ্ছে...';
  }

  try {
    // 1. Render into in-page container as fallback
    renderCustomerCashMemoPrintContainer(memoData, paperSize);

    // 2. Build complete standalone HTML
    const standaloneHtml = buildCustomerCashMemoHtml(memoData, paperSize);

    // 3. Write into top-level popup window if opened
    let printedInPopup = false;
    if (printWin && !printWin.closed) {
      try {
        printWin.document.open();
        printWin.document.write(standaloneHtml);
        printWin.document.close();
        printWin.focus();
        printedInPopup = true;
      } catch (winWriteErr) {
        console.warn('[CASH MEMO PRINT] Popup write failed, falling back to in-page:', winWriteErr);
        printedInPopup = false;
      }
    }

    // 4. Fallback: If popup was blocked or failed, print in-page
    if (!printedInPopup) {
      document.body.classList.remove('is-printing-chalan', 'is-printing-kotiyan', 'paper-58mm', 'paper-80mm');
      document.body.classList.add('is-printing-pos-memo', `paper-${paperSize}`);

      setTimeout(() => {
        const cleanup = () => {
          document.body.classList.remove('is-printing-pos-memo', 'paper-58mm', 'paper-80mm');
          window.removeEventListener('afterprint', cleanup);
        };
        window.addEventListener('afterprint', cleanup);

        try {
          window.focus();
          window.print();
        } catch (err) {
          console.error('[CASH MEMO PRINT] in-page print failed:', err);
        } finally {
          setTimeout(cleanup, 2500);
        }
      }, 120);
    }

    // 5. Instantly restore button state within 600ms
    setTimeout(() => {
      if (printBtn) printBtn.disabled = false;
      if (printBtnText && origBtnText) printBtnText.textContent = origBtnText;
      isPrintingMemo = false;
    }, 600);

  } catch (err) {
    console.error('[CASH MEMO PRINT] error in print processing:', err);
    if (printWin && !printWin.closed) try { printWin.close(); } catch (cErr) {}
    if (printBtn) printBtn.disabled = false;
    if (printBtnText && origBtnText) printBtnText.textContent = origBtnText;
    isPrintingMemo = false;
  }
}

/**
 * Render dedicated POS Thermal Cash Memo receipt layout into the print container
 */
export function renderCustomerCashMemoPrintContainer(
  data: CustomerCashMemoData,
  paperSize: '58mm' | '80mm' = currentPosPaperSize
): void {
  const container = document.getElementById('customer-cash-memo-print-container');
  if (!container) return;

  const pureCode = formatCustomerCode(data.customer.customerCode);
  const codeDisplay = pureCode ? toBengaliNumber(pureCode) : '';
  const profile = storageService.getBusinessProfile();

  const rowsHtml = data.transactions
    .map((tx) => {
      const writerDisplay = (tx.staffName && tx.staffName.trim())
        ? escapeHtml(tx.staffName.trim())
        : (tx.recordedBy ? escapeHtml(tx.recordedBy) : tx.kachiName);
      return `
        <tr class="pos-row">
          <td class="pos-col-dag text-left w-[44%] [word-break:break-word]">${writerDisplay}</td>
          <td class="pos-col-qty text-right w-[16%] font-bold">${toBengaliNumber(tx.quantity)}</td>
          <td class="pos-col-rate text-right w-[18%] font-semibold">${toBengaliNumber(tx.rate)}</td>
          <td class="pos-col-total text-right w-[22%] font-extrabold">${formatPrintNumberBengali(tx.total)}</td>
        </tr>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="pos-thermal-receipt pos-${paperSize} my-0 mx-auto bg-[#ffffff] text-[#000000] [font-family:Hind_Siliguri,SolaimanLipi,monospace,sans-serif] box-border text-left [&.pos-80mm]:py-[4mm] [&.pos-80mm]:px-[3mm] [&.pos-80mm]:w-[76mm] [&.pos-80mm]:[max-width:320px] [&.pos-80mm]:text-[13px] [&.pos-80mm]:leading-[1.35] [&&.pos-58mm]:py-[2mm] [&&.pos-58mm]:px-[1.5mm] [&&.pos-58mm]:w-[52mm] [&&.pos-58mm]:max-w-55 [&&.pos-58mm]:text-[11px] [&&.pos-58mm]:leading-tight print:[body.is-printing-pos-memo.paper-58mm_&]:py-[2mm]! print:[body.is-printing-pos-memo.paper-58mm_&]:px-[1mm]! print:[body.is-printing-pos-memo.paper-58mm_&]:w-[54mm]! print:[body.is-printing-pos-memo.paper-58mm_&]:max-w-[54mm]! print:[body.is-printing-pos-memo.paper-58mm_&]:text-[11px]! print:[body.is-printing-pos-memo.paper-80mm_&]:py-[3mm]! print:[body.is-printing-pos-memo.paper-80mm_&]:px-[2mm]! print:[body.is-printing-pos-memo.paper-80mm_&]:w-[76mm]! print:[body.is-printing-pos-memo.paper-80mm_&]:max-w-[76mm]! print:[body.is-printing-pos-memo.paper-80mm_&]:text-[13px]! print:[body.is-printing-pos-memo_&]:[box-shadow:none]! print:[body.is-printing-pos-memo_&]:[border:none]! print:[body.is-printing-pos-memo_&]:bg-[#ffffff]! print:[body.is-printing-pos-memo_&]:text-[#000000]!">
      <!-- Header -->
      <div class="pos-header text-center mb-0.5">
        <div class="pos-shop-title text-[15px] font-black leading-[1.2] [.pos-thermal-receipt.pos-58mm_&]:text-[12.5px]">${escapeHtml((profile.ownerName || profile.aratName || '').replace(/^প্রোঃ\s*/, ''))}</div>
      </div>

      <div class="pos-divider my-1 mx-0 [border-top:1px_dashed_#000000] print:[body.is-printing-pos-memo_&]:border-[#000000]! print:[body.is-printing-pos-memo_&]:text-[#000000]!"></div>

      <!-- Wholesaler & Date Info -->
      <div class="pos-info-block text-[11.5px] leading-[1.35] [.pos-thermal-receipt.pos-58mm_&]:text-[10px] [.pos-thermal-receipt.pos-58mm_&]:leading-tight">
        <div class="pos-info-row gap-1 flex justify-start items-baseline flex-wrap">
          <span class="pos-lbl font-bold">পাইকার:</span>
          <span class="pos-val-strong font-black text-[1.05em]">${escapeHtml(data.customer.name)}</span>
        </div>
        <div class="pos-info-row gap-1 flex justify-start items-baseline flex-wrap">
          <span class="pos-lbl font-bold">কোড:</span>
          <span class="pos-val font-semibold">${codeDisplay || '-'}</span>
          <span class="pos-lbl-spacer my-0 mx-px text-[#555555] text-[10px]">|</span>
          <span class="pos-lbl font-bold">মোবাইল:</span>
          <span class="pos-val font-semibold">${toBengaliNumber(data.customer.mobile || '') || '-'}</span>
        </div>
        <div class="pos-info-row gap-1 flex justify-start items-baseline flex-wrap">
          <span class="pos-lbl font-bold">তারিখ:</span>
          <span class="pos-val font-semibold">${data.formattedDate}</span>
          <span class="pos-lbl-spacer my-0 mx-px text-[#555555] text-[10px]">|</span>
          <span class="pos-lbl font-bold">সময়:</span>
          <span class="pos-val font-semibold">${data.formattedTime}</span>
        </div>
      </div>

      <div class="pos-divider my-1 mx-0 [border-top:1px_dashed_#000000] print:[body.is-printing-pos-memo_&]:border-[#000000]! print:[body.is-printing-pos-memo_&]:text-[#000000]!"></div>

      <!-- Itemized Toka Table -->
      <table class="pos-table my-0.5 mx-0 w-full border-collapse [&_th]:py-0.75 [&_th]:px-0.5 [&_th]:text-[11.5px] [&_th]:font-extrabold [&_th]:[border-bottom:1px_dashed_#000000] [.pos-thermal-receipt.pos-58mm_&_th]:py-0.5 [.pos-thermal-receipt.pos-58mm_&_th]:px-px [.pos-thermal-receipt.pos-58mm_&_th]:text-[10px] [&&_td]:py-0.75 [&&_td]:px-0.5 [&&_td]:text-[11.5px] [&_td]:align-top [.pos-thermal-receipt.pos-58mm_&&_td]:py-0.5 [.pos-thermal-receipt.pos-58mm_&&_td]:px-px [.pos-thermal-receipt.pos-58mm_&&_td]:text-[10px] print:[body.is-printing-pos-memo_&_th]:border-[#000000]! print:[body.is-printing-pos-memo_&_th]:text-[#000000]! print:[body.is-printing-pos-memo_&&_td]:border-[#000000]! print:[body.is-printing-pos-memo_&&_td]:text-[#000000]!">
        <thead>
          <tr>
            <th class="pos-col-dag text-left w-[44%] [word-break:break-word]">দাগ/লেখক</th>
            <th class="pos-col-qty text-right w-[16%] font-bold">বিরা</th>
            <th class="pos-col-rate text-right w-[18%] font-semibold">দর</th>
            <th class="pos-col-total text-right w-[22%] font-extrabold">টাকা</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>

      <div class="pos-divider my-1 mx-0 [border-top:1px_dashed_#000000] print:[body.is-printing-pos-memo_&]:border-[#000000]! print:[body.is-printing-pos-memo_&]:text-[#000000]!"></div>

      <!-- Totals -->
      <div class="pos-totals-block leading-[1.4]">
        <div class="pos-totals-row flex justify-between items-baseline text-[11.5px] [.pos-thermal-receipt.pos-58mm_&]:text-[10px]">
          <span>মোট বিরা:</span>
          <span class="pos-val-strong font-black text-[1.05em]">${toBengaliNumber(data.totalQuantity)} বিরা (${toBengaliNumber(data.transactions.length)}টি এন্ট্রি)</span>
        </div>
        <div class="pos-grand-row flex justify-between items-baseline mt-0.5">
          <span class="pos-grand-label text-[13.5px] font-black [.pos-thermal-receipt.pos-58mm_&]:text-[12px]">সর্বমোট টাকা:</span>
          <span class="pos-grand-value text-[16.5px] font-black [.pos-thermal-receipt.pos-58mm_&]:text-[14.5px]">৳ ${formatPrintNumberBengali(data.totalAmount)}</span>
        </div>
      </div>

      <div class="pos-divider my-1 mx-0 [border-top:1px_dashed_#000000] print:[body.is-printing-pos-memo_&]:border-[#000000]! print:[body.is-printing-pos-memo_&]:text-[#000000]!"></div>

      <!-- Signatures & Footer -->
      <div class="pos-signatures flex justify-between mt-3.5 pt-0.5 text-[10.5px] font-bold [.pos-thermal-receipt.pos-58mm_&]:mt-2.5 [.pos-thermal-receipt.pos-58mm_&]:text-[9.5px]">
        <div class="pos-sig-box text-center w-[42%]">
          <div class="pos-sig-line [border-top:1px_dashed_#000000] mb-0.5 print:[body.is-printing-pos-memo_&]:border-[#000000]! print:[body.is-printing-pos-memo_&]:text-[#000000]!"></div>
          <span>ক্রেতার স্বাক্ষর</span>
        </div>
        <div class="pos-sig-box text-center w-[42%]">
          <div class="pos-sig-line [border-top:1px_dashed_#000000] mb-0.5 print:[body.is-printing-pos-memo_&]:border-[#000000]! print:[body.is-printing-pos-memo_&]:text-[#000000]!"></div>
          <span>আড়ত স্বাক্ষর</span>
        </div>
      </div>

      <div class="pos-footer text-center mt-2 text-[10.5px] [.pos-thermal-receipt.pos-58mm_&]:mt-1.25 [.pos-thermal-receipt.pos-58mm_&]:text-[9.5px]" style="text-align: center; margin-top: 5px; padding-top: 3px; border-top: 1px dashed #cbd5e1;">
        <div class="memo-footer-line" style="font-size: ${paperSize === '58mm' ? '9.5px' : '10.5px'}; font-weight: 600; color: #334155; line-height: 1.35; text-align: center; margin: 1px 0;">হিসাব যাচাই করে মূল্য পরিশোধ করুন • ধন্যবাদ, আবার আসবেন</div>
        <div class="memo-footer-line memo-footer-branding" style="font-size: ${paperSize === '58mm' ? '9.5px' : '10.5px'}; font-weight: 700; color: #334155; line-height: 1.35; text-align: center; letter-spacing: 0.3px; margin: 1px 0;">Powered by amararot</div>
      </div>
    </div>
  `;
}

/**
 * Build standalone HTML document for high-fidelity receipt printing with smooth full-page scrolling
 */
export function buildCustomerCashMemoHtml(
  data: CustomerCashMemoData,
  paperSize: '58mm' | '80mm' = currentPosPaperSize
): string {
  const is58mm = paperSize === '58mm';
  const rowsHtml = data.transactions
    .map((tx) => {
      const writerDisplay = (tx.staffName && tx.staffName.trim())
        ? escapeHtml(tx.staffName.trim())
        : (tx.recordedBy ? escapeHtml(tx.recordedBy) : tx.kachiName);
      return `
        <tr class="memo-table-row">
          <td class="memo-col-kachi">${writerDisplay}</td>
          <td class="memo-col-qty">${toBengaliNumber(tx.quantity)}</td>
          <td class="memo-col-rate">৳ ${toBengaliNumber(tx.rate)}</td>
          <td class="memo-col-total">৳ ${formatPrintNumberBengali(tx.total)}</td>
        </tr>
      `;
    })
    .join('');

  const pureCode = formatCustomerCode(data.customer.customerCode);
  const codeDisplay = pureCode ? toBengaliNumber(pureCode) : '';
  const profile = storageService.getBusinessProfile();

  const slipWidth = is58mm ? '54mm' : '80mm';
  const slipPadding = is58mm ? '6px 5px' : '10px 12px';
  const baseFontSize = is58mm ? '11px' : '12px';
  const brandTitleSize = is58mm ? '15px' : '17.5px';

  return `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8">
  <title>ক্যাশ মেমো - ${escapeHtml(data.customer.name)} (${paperSize}) - ${data.formattedDate}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: ${is58mm ? '58mm auto' : '80mm auto'};
      margin: ${is58mm ? '2mm 1mm' : '3mm 3mm'};
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    html, body {
      width: 100%;
      min-height: 100%;
      height: auto;
      margin: 0;
      padding: 0;
      background: #f8fafc;
      color: #0f172a;
      font-family: 'Hind Siliguri', 'SolaimanLipi', 'Kalpurush', -apple-system, BlinkMacSystemFont, sans-serif;
      font-size: ${baseFontSize};
      overflow-x: hidden;
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    @media print {
      html, body {
        overflow: visible !important;
        background: #ffffff !important;
        height: auto !important;
      }
      .no-print {
        display: none !important;
      }
      .cash-memo-slip {
        box-shadow: none !important;
        border: 1px dashed #000000 !important;
        margin: 0 auto !important;
        width: ${slipWidth} !important;
        max-width: ${slipWidth} !important;
        page-break-inside: auto !important;
        overflow: visible !important;
        padding: ${slipPadding} !important;
      }
      .memo-table-row {
        page-break-inside: avoid !important;
        break-inside: avoid !important;
      }
    }
    .memo-screen-toolbar {
      position: sticky;
      top: 0;
      z-index: 100;
      background: rgba(248, 250, 252, 0.96);
      backdrop-filter: blur(4px);
      padding: 10px 16px;
      max-width: ${is58mm ? '300px' : '380px'};
      margin: 0 auto;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      border-bottom: 1px solid #e2e8f0;
    }
    .memo-tool-btn {
      font-family: inherit;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 7px 14px;
      font-size: 13px;
      font-weight: 700;
      border-radius: 6px;
      cursor: pointer;
      border: none;
    }
    .memo-tool-btn-primary {
      background: #15803d;
      color: #ffffff;
    }
    .memo-tool-btn-primary:hover {
      background: #166534;
    }
    .memo-tool-btn-close {
      background: #e2e8f0;
      color: #334155;
    }
    .memo-tool-btn-close:hover {
      background: #cbd5e1;
    }
    .cash-memo-slip {
      width: ${slipWidth};
      max-width: ${slipWidth};
      margin: 14px auto 30px auto;
      background: #ffffff;
      border: 1.5px solid #166534;
      border-radius: 6px;
      padding: ${slipPadding};
      box-shadow: 0 4px 14px rgba(0,0,0,0.08);
      position: relative;
    }
    .memo-bismillah {
      text-align: center;
      font-size: 10px;
      font-weight: 700;
      color: #166534;
      margin-bottom: 2px;
      letter-spacing: 0.3px;
    }
    .memo-brand-title {
      text-align: center;
      font-size: ${brandTitleSize};
      font-weight: 800;
      color: #14532d;
      line-height: 1.2;
    }
    .memo-owner-title {
      text-align: center;
      font-size: 12px;
      font-weight: 700;
      color: #15803d;
      margin-top: 2px;
      margin-bottom: 2px;
    }
    .memo-founder-title {
      font-size: 10.5px;
      font-weight: 600;
      color: #166534;
      margin-top: 1px;
      text-align: center;
    }
    .memo-subtitle {
      text-align: center;
      font-size: 10.5px;
      font-weight: 600;
      color: #166534;
      margin-bottom: 4px;
    }
    .memo-badge-wrap {
      text-align: center;
      margin: 4px 0 6px 0;
    }
    .memo-badge {
      display: inline-block;
      background: #14532d;
      color: #ffffff;
      font-size: 11px;
      font-weight: 800;
      padding: 2px 10px;
      border-radius: 4px;
      letter-spacing: 0.3px;
    }
    .memo-info-box {
      background: #f0fdf4;
      border: 1px solid #86efac;
      border-radius: 5px;
      padding: 5px 6px;
      margin-bottom: 6px;
    }
    .memo-info-row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      font-size: 11px;
      line-height: 1.35;
    }
    .memo-info-lbl {
      color: #166534;
      font-weight: 700;
      white-space: nowrap;
    }
    .memo-info-val {
      font-weight: 800;
      color: #0f172a;
      text-align: right;
    }
    .memo-cust-name-val {
      font-size: 13px;
      color: #14532d;
    }
    .memo-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 6px;
      font-size: 10.5px;
    }
    .memo-table th {
      background: #f0fdf4;
      border-top: 1.2px solid #166534;
      border-bottom: 1.2px solid #166534;
      padding: 3px 2px;
      font-weight: 800;
      color: #14532d;
      font-size: 10px;
    }
    .memo-table td {
      padding: 3px 2px;
      border-bottom: 1px dashed #cbd5e1;
      color: #0f172a;
      vertical-align: middle;
    }
    .memo-table tbody tr:nth-child(even) {
      background-color: #f7fee7;
    }
    .memo-table tbody tr:last-child td {
      border-bottom: 1.2px solid #166534;
    }
    .memo-col-kachi {
      text-align: left;
      font-weight: 700;
      color: #166534;
      width: 32%;
    }
    .memo-col-qty {
      text-align: right;
      font-weight: 700;
      width: 20%;
    }
    .memo-col-rate {
      text-align: right;
      font-weight: 700;
      width: 22%;
    }
    .memo-col-total {
      text-align: right;
      font-weight: 800;
      color: #14532d;
      width: 26%;
    }
    .memo-summary-box {
      background: #f0fdf4;
      border: 1.2px solid #166534;
      border-radius: 5px;
      padding: 5px 6px;
      margin-bottom: 6px;
    }
    .memo-summary-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 11.5px;
      line-height: 1.35;
    }
    .memo-summary-grand {
      border-top: 1px dashed #86efac;
      margin-top: 3px;
      padding-top: 3px;
    }
    .memo-grand-lbl {
      font-weight: 800;
      color: #14532d;
      font-size: 12.5px;
    }
    .memo-grand-val {
      font-weight: 800;
      color: #14532d;
      font-size: 15px;
    }
    .memo-footer {
      text-align: center;
      border-top: 1px dotted #cbd5e1;
      padding-top: 5px;
      margin-top: 5px;
      font-size: 9px;
      color: #64748b;
      line-height: 1.3;
    }
  </style>
</head>
<body>
  <div class="memo-screen-toolbar no-print print:hidden!">
    <button type="button" class="memo-tool-btn memo-tool-btn-primary" onclick="window.print()">
      ${icon('printer')} প্রিন্ট করুন (${paperSize})
    </button>
    <button type="button" class="memo-tool-btn memo-tool-btn-close" onclick="window.close()">
      ${icon('x')} বন্ধ করুন
    </button>
  </div>
  <div class="cash-memo-slip" id="cash-memo-slip">
    <div class="memo-header-simple" style="text-align: center; padding-bottom: 5px; margin-bottom: 6px; border-bottom: 1.5px solid #166534;">
      <div class="memo-brand-title">${escapeHtml((profile.ownerName || profile.aratName || '').replace(/^প্রোঃ\s*/, ''))}</div>
    </div>
    <div class="memo-info-box">
      <div class="memo-info-row">
        <span class="memo-info-lbl">তারিখ:</span>
        <span class="memo-info-val">${data.formattedDate} (${data.formattedTime})</span>
      </div>
      <div class="memo-info-row">
        <span class="memo-info-lbl">পাইকারের নাম:</span>
        <span class="memo-info-val memo-cust-name-val">${escapeHtml(data.customer.name)}</span>
      </div>
      <div class="memo-info-row">
        <span class="memo-info-lbl">Customer Code :</span>
        <span class="memo-info-val">${codeDisplay || '-'}</span>
      </div>
    </div>
    <table class="memo-table">
      <thead>
        <tr>
          <th class="memo-col-kachi">কাঁচি / লেখক</th>
          <th class="memo-col-qty">বিরা</th>
          <th class="memo-col-rate">দর</th>
          <th class="memo-col-total">মোট টাকা</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>
    <div class="memo-summary-box">
      <div class="memo-summary-row">
        <span class="memo-info-lbl">মোট বিরা:</span>
        <span class="memo-info-val">${toBengaliNumber(data.totalQuantity)} বিরা (${toBengaliNumber(data.transactions.length)}টি এন্ট্রি)</span>
      </div>
      <div class="memo-summary-row memo-summary-grand">
        <span class="memo-grand-lbl">সর্বমোট প্রদেয়:</span>
        <span class="memo-grand-val">৳ ${formatPrintNumberBengali(data.totalAmount)}</span>
      </div>
    </div>
    <div class="memo-footer" style="text-align: center; margin-top: 5px; padding-top: 3px; border-top: 1px dashed #cbd5e1;">
      <div class="memo-footer-line" style="font-size: ${is58mm ? '9.5px' : '10.5px'}; font-weight: 600; color: #334155; line-height: 1.35; text-align: center; margin: 1px 0;">হিসাব যাচাই করে মূল্য পরিশোধ করুন • ধন্যবাদ, আবার আসবেন</div>
      <div class="memo-footer-line memo-footer-branding" style="font-size: ${is58mm ? '9.5px' : '10.5px'}; font-weight: 700; color: #334155; line-height: 1.35; text-align: center; letter-spacing: 0.3px; margin: 1px 0;">Powered by amararot</div>
    </div>
  </div>
  <script>
    window.addEventListener('load', function() {
      setTimeout(function() {
        window.focus();
        window.print();
      }, 350);
    });
  </script>
</body>
</html>`;
}

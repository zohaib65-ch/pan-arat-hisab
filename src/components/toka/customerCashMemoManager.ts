/**
 * Customer Cash Memo Manager
 * Generates and prints wholesale customer-wise compact Cash Memos directly from Toka data
 * across all active Kachis for a selected customer.
 */

import { toast } from 'sonner';
import { flushSync } from 'react-dom';
import { invalidateView } from '@/src/lib/viewStore';
import { storageService } from '../../services/storage/storageService';
import {
  toBengaliNumber,
  getFormattedBengaliDate,
  getFormattedBengaliTime,
  parseBengaliOrEnglishNumber,
  bengaliToEnglishDigits,
  normalizeSearchText,
  toDisplayDate,
  toCanonicalDateKey,
  getBengaliWeekdayName
} from '../../utils/bengali';
import { formatCustomerCode } from '../../utils/calculations';
import type { Customer, KachiRow } from '../../types/index';
import { buildCashMemoStandaloneDocument } from './components/CashMemoPrint';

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

/** Re-render the cash-memo modal (React) from the current module state. */
function refreshMemoModal(): void {
  invalidateView('toka-memo');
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
  refreshMemoModal();
}

export function applyMemoSingleDate(dateStr: string): void {
  const todayKey = toCanonicalDateKey(new Date());
  ensureMemoDateState(false);
  const canonical = toCanonicalDateKey(dateStr || todayKey) || todayKey;
  memoDateMode = 'single';
  memoSingleDateKey = canonical;
  memoFromDateKey = canonical;
  memoToDateKey = canonical;
  refreshMemoModal();
}

export function applyMemoDateRange(fromStr?: string, toStr?: string): void {
  const todayKey = toCanonicalDateKey(new Date());
  ensureMemoDateState(false);
  const rawFrom = (fromStr !== undefined ? fromStr : memoFromDateKey || '').trim();
  const rawTo = (toStr !== undefined ? toStr : memoToDateKey || '').trim();
  const cFrom = toCanonicalDateKey(rawFrom) || toCanonicalDateKey(rawTo) || todayKey;
  const cTo = toCanonicalDateKey(rawTo) || cFrom;
  const [normFrom, normTo] = cFrom <= cTo ? [cFrom, cTo] : [cTo, cFrom];

  memoDateMode = 'range';
  memoFromDateKey = normFrom;
  memoToDateKey = normTo;
  memoSingleDateKey = normFrom;
  refreshMemoModal();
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

  // Render synchronously so the search input exists (the content mounts on first open).
  try {
    flushSync(() => invalidateView('toka-memo'));
  } catch {
    invalidateView('toka-memo');
  }

  const searchInput = document.getElementById('memo-customer-search-input') as HTMLInputElement | null;
  if (searchInput) {
    searchInput.value = '';
  }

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
  refreshMemoModal();
}

/**
 * Handle live search in Customer Selection modal
 */
export function handleMemoCustomerSearch(query: string): void {
  currentSearchQuery = query || '';
  refreshMemoModal();
}

/**
 * Select a customer for Cash Memo generation
 */
export function selectCustomerForCashMemo(customerId: string): void {
  currentSelectedCustomerId = customerId;
  refreshMemoModal();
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

export interface MemoCustomerListItem {
  customer: Customer;
  codeDisplay: string;
  txCount: number;
  isSelected: boolean;
}

export interface CashMemoModalViewModel {
  dateState: ReturnType<typeof getMemoDateFilterState>;
  /** Badge text incl. weekday for single days. */
  dateBadgeText: string;
  customers: MemoCustomerListItem[];
  selected: {
    customer: Customer;
    codeDisplay: string;
    memo: CustomerCashMemoData;
  } | null;
  paperSize: '58mm' | '80mm';
  isPrinting: boolean;
  canPrint: boolean;
}

/**
 * Customers for the modal list (search + date filtered) with transaction counts, active ones first.
 */
function getMemoCustomerList(dateState: ReturnType<typeof getMemoDateFilterState>): MemoCustomerListItem[] {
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

  return filtered.map((c) => {
    const pureCode = formatCustomerCode(c.customerCode);
    return {
      customer: c,
      codeDisplay: pureCode ? toBengaliNumber(pureCode) : '',
      txCount: todayTxCountMap.get(c.customerId) || 0,
      isSelected: c.customerId === currentSelectedCustomerId,
    };
  });
}

/** Everything the cash-memo modal renders (pure: no DOM access). */
export function getCashMemoModalViewModel(): CashMemoModalViewModel {
  const dateState = getMemoDateFilterState();
  const wd = !dateState.isRange ? getBengaliWeekdayName(dateState.singleDateKey) : '';

  const customer = currentSelectedCustomerId
    ? storageService.getCustomers().find((c) => c.customerId === currentSelectedCustomerId) || null
    : null;
  let selected: CashMemoModalViewModel['selected'] = null;
  if (customer) {
    const pureCode = formatCustomerCode(customer.customerCode);
    selected = {
      customer,
      codeDisplay: pureCode ? toBengaliNumber(pureCode) : '',
      memo: collectCustomerTokaTransactions(customer, dateState.storageFilter),
    };
  }

  return {
    dateState,
    dateBadgeText: wd ? `${dateState.badgeText} (${wd})` : dateState.badgeText,
    customers: getMemoCustomerList(dateState),
    selected,
    paperSize: currentPosPaperSize,
    isPrinting: isPrintingMemo,
    canPrint: Boolean(selected && selected.memo.transactions.length > 0),
  };
}

export let currentPosPaperSize: '58mm' | '80mm' = '80mm';

/**
 * Toggle POS Thermal Receipt paper size between 58mm and 80mm
 */
export function setPosReceiptPaperSize(size: '58mm' | '80mm'): void {
  currentPosPaperSize = size;
  refreshMemoModal();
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
      try { printWin.close(); } catch {}
    }
    return;
  }
  if (!overrideMemoData && !currentSelectedCustomerId) {
    if (printWin && !printWin.closed) try { printWin.close(); } catch {}
    toast.warning('প্রথমে একজন পার্টি নির্বাচন করুন');
    return;
  }
  const customers = storageService.getCustomers();
  const customer = overrideMemoData?.customer || customers.find((c) => c.customerId === currentSelectedCustomerId);
  if (!customer) {
    if (printWin && !printWin.closed) try { printWin.close(); } catch {}
    toast.warning('পার্টির তথ্য পাওয়া যায়নি');
    return;
  }
  const activeDateState = getMemoDateFilterState();
  const memoData = overrideMemoData || collectCustomerTokaTransactions(customer, activeDateState.storageFilter);
  if (memoData.transactions.length === 0) {
    if (printWin && !printWin.closed) try { printWin.close(); } catch {}
    toast.warning('এই পার্টির কোনো টোকা এন্ট্রি নেই');
    return;
  }

  const paperSize = optSize || currentPosPaperSize || '80mm';
  currentPosPaperSize = paperSize;
  isPrintingMemo = true;
  refreshMemoModal();

  const finishPrinting = () => {
    isPrintingMemo = false;
    refreshMemoModal();
  };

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
    setTimeout(finishPrinting, 600);
  } catch (err) {
    console.error('[CASH MEMO PRINT] error in print processing:', err);
    if (printWin && !printWin.closed) try { printWin.close(); } catch {}
    finishPrinting();
  }
}

let memoPrintState: { data: CustomerCashMemoData; paperSize: '58mm' | '80mm' } | null = null;

/** Receipt currently shown in the in-page print container (rendered by React through a portal). */
export function getCashMemoPrintState(): { data: CustomerCashMemoData; paperSize: '58mm' | '80mm' } | null {
  return memoPrintState;
}

/**
 * Render dedicated POS Thermal Cash Memo receipt layout into the print container
 */
export function renderCustomerCashMemoPrintContainer(
  data: CustomerCashMemoData,
  paperSize: '58mm' | '80mm' = currentPosPaperSize
): void {
  memoPrintState = { data, paperSize };
  try {
    flushSync(() => invalidateView('toka-memo-print'));
  } catch {
    invalidateView('toka-memo-print');
  }
}

/**
 * Build standalone HTML document for high-fidelity receipt printing with smooth full-page scrolling
 */
export function buildCustomerCashMemoHtml(
  data: CustomerCashMemoData,
  paperSize: '58mm' | '80mm' = currentPosPaperSize
): string {
  const profile = storageService.getBusinessProfile();
  const shopTitle = (profile.ownerName || profile.aratName || '').replace(/^প্রোঃ\s*/, '');
  return buildCashMemoStandaloneDocument(data, paperSize, shopTitle);
}

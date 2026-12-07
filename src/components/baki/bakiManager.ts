/**
 * Baki (বাকি হিসাব) Manager
 * Wholesaler Due & Payment Ledger Management System
 * Follows the layout of Reference Screenshot 2 (Baki Overview)
 * and Reference Screenshot 1 (Detailed Due and Payment Form - "বাকি ও জমা ছক").
 *
 * Includes:
 * 1. React-rendered view (search input never loses focus/caret while typing)
 * 2. Full bilingual numeral & character normalization in search
 * 3. Exactly 3 Due-History Date Options ("চলতি মাসের হিসাব", "কাস্টম তারিখ", "সারাজীবনের হিসাব")
 *    where wholesaler's lifetime balance remains intact and is never altered
 * 4. Keyboard Arrow Navigation between table form fields in the modal
 * 5. Single master Kotiyan transfer support
 */

import { toast } from 'sonner';
import { invalidateView } from '@/src/lib/viewStore';
import { storageService } from '../../services/storage/storageService';
import {
  toBengaliNumber,
  getFormattedBengaliDate,
  getFormattedToday,
  parseBengaliOrEnglishNumber,
  bengaliToEnglishDigits,
  toDisplayDate,
  parseDateStringToDate,
  toCanonicalDateKey
} from '../../utils/bengali';
import { formatCustomerCode } from '../../utils/calculations';
import {
  openWholesalerStatementModal,
  closeWholesalerStatementModal,
  handleStatementOptionChange,
  handlePrintWholesalerStatement
} from './wholesalerStatementPrint';
import type { Customer, DueEntry, PaymentEntry, DueStatusFilter } from '../../types/index';

// Current in-memory editable state for the "বাকি ও জমা ছক" modal
interface ModalWorkingLedger {
  customerId: string;
  dueEntries: DueEntry[];
  paymentEntries: PaymentEntry[];
}

let activeModalLedger: ModalWorkingLedger | null = null;

// Date Range Option for Due History Filtering
export type BakiDateRangeOption = 'lifetime' | 'current_month' | 'custom';
let currentBakiDateRangeOption: BakiDateRangeOption = 'lifetime';
let customStartDate: string = '';
let customEndDate: string = '';
const BAKI_LEDGER_PREVIEW_LIMIT = 50;
let showAllBakiPanelEntries = false;

export function toggleShowAllBakiPanelEntries(): void {
  showAllBakiPanelEntries = !showAllBakiPanelEntries;
  updateBakiCardsAndSelectionOnly(true);
}

/**
 * Robust date parser prioritizing the accounting date (entry.date) over createdAt timestamp.
 * This ensures past date entries are preserved accurately without being overridden by today's date.
 */
export function parseEntryDate(entry: { date: string; createdAt?: string }): Date | null {
  if (entry.date) {
    const d = parseDateStringToDate(entry.date);
    if (d) return d;
  }
  if (entry.createdAt) {
    const d = parseDateStringToDate(entry.createdAt);
    if (d) return d;
  }
  return null;
}

/**
 * Filter entries according to the active 3-option date filter
 */
function filterEntriesByDate<T extends { date: string; createdAt?: string }>(entries: T[]): T[] {
  if (currentBakiDateRangeOption === 'lifetime') {
    return entries;
  }

  if (currentBakiDateRangeOption === 'current_month') {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const startOfMonthKey = `${y}-${m}-01`;
    const lastDay = new Date(y, now.getMonth() + 1, 0).getDate();
    const endOfMonthKey = `${y}-${m}-${String(lastDay).padStart(2, '0')}`;
    return entries.filter((e) => {
      const key = toCanonicalDateKey(e.date || e.createdAt);
      if (!key) return true;
      return key >= startOfMonthKey && key <= endOfMonthKey;
    });
  }

  if (currentBakiDateRangeOption === 'custom') {
    const startKey = customStartDate ? toCanonicalDateKey(customStartDate) : '';
    const endKey = customEndDate ? toCanonicalDateKey(customEndDate) : '';

    return entries.filter((e) => {
      const key = toCanonicalDateKey(e.date || e.createdAt);
      if (!key) return true;

      // Exact single date filter (e.g. user selected 19/09/2026)
      if (startKey && (!endKey || startKey === endKey)) {
        return key === startKey;
      }
      if (!startKey && endKey) {
        return key <= endKey;
      }
      if (startKey && endKey) {
        return key >= startKey && key <= endKey;
      }
      return true;
    });
  }

  return entries;
}

/**
 * Toast Notification Helper (sonner). The <Toaster /> is mounted in app/layout.tsx.
 */
export function showToast(message: string, type: 'success' | 'warning' | 'error' | 'info' = 'success'): void {
  toast[type](message);
}

interface CustomerSearchTokens {
  customerId: string;
  nameLower: string;
  codeRaw: string;
  codeEng: string;
  codeBeng: string;
  codeStripped: string;
  mobileClean: string;
  addressLower: string;
}

const customerSearchTokensMap: Map<string, CustomerSearchTokens> = new Map();

/**
 * Clear customer search tokens cache when customers are imported or modified
 */
export function invalidateCustomerSearchTokens(): void {
  customerSearchTokensMap.clear();
}

function getCustomerSearchTokens(cust: Customer): CustomerSearchTokens {
  let tokens = customerSearchTokensMap.get(cust.customerId);
  if (!tokens) {
    const codeRaw = (cust.customerCode || '').toLowerCase();
    const codeEng = bengaliToEnglishDigits(codeRaw).toLowerCase();
    const codeBeng = toBengaliNumber(codeEng);
    const codeStripped = codeEng.replace(/^[cp][-_]?/, '').trim();
    const mobileClean = (cust.mobile || '').replace(/[^0-9০-৯]/g, '');
    const mobileEng = bengaliToEnglishDigits(mobileClean);
    const mobileBeng = toBengaliNumber(mobileEng);

    tokens = {
      customerId: cust.customerId,
      nameLower: (cust.name || '').toLowerCase(),
      codeRaw,
      codeEng,
      codeBeng,
      codeStripped,
      mobileClean: `${mobileClean} ${mobileEng} ${mobileBeng}`,
      addressLower: (cust.address || '').toLowerCase()
    };
    customerSearchTokensMap.set(cust.customerId, tokens);
  }
  return tokens;
}

/**
 * High-performance filtered customer retrieval with pre-indexed tokens
 */
function getFilteredCustomers(): Customer[] {
  const customers = storageService.getCustomers();
  const activeStatusFilter = storageService.getBakiStatusFilter();
  const searchQuery = storageService.getBakiSearchQuery().trim();

  let qClean = '';
  let qEng = '';
  let qBeng = '';
  let qStripped = '';
  if (searchQuery) {
    qClean = searchQuery.toLowerCase();
    qEng = bengaliToEnglishDigits(qClean).toLowerCase();
    qBeng = toBengaliNumber(qEng);
    qStripped = qEng.replace(/^[cp][-_]?/, '').trim();
  }

  return customers.filter((cust) => {
    // Ultra-fast tokenized text search (0.1ms)
    if (searchQuery) {
      const t = getCustomerSearchTokens(cust);
      const isMatch =
        t.nameLower.includes(qClean) ||
        t.codeRaw.includes(qClean) ||
        t.codeEng.includes(qEng) ||
        t.codeBeng.includes(qBeng) ||
        (qStripped.length > 0 && t.codeStripped.includes(qStripped)) ||
        t.mobileClean.includes(qClean) ||
        t.mobileClean.includes(qEng) ||
        t.addressLower.includes(qClean);
      if (!isMatch) return false;
    }

    // Status filter only if active
    if (activeStatusFilter !== 'all') {
      const custSummary = storageService.getWholesalerDueSummary(cust.customerId);
      if (activeStatusFilter === 'unpaid' && custSummary.status !== 'unpaid') return false;
      if (activeStatusFilter === 'partial' && custSummary.status !== 'partial') return false;
      if (activeStatusFilter === 'cleared' && custSummary.status !== 'cleared') return false;
    }

    return true;
  });
}

// ---------------------------------------------------------------------------
// View model (consumed by React components via useBakiData)
// ---------------------------------------------------------------------------

export type BakiDueStatus = 'unpaid' | 'partial' | 'cleared';

export interface BakiCardViewModel {
  customer: Customer;
  code: string;
  status: BakiDueStatus;
  totalDue: number;
  totalPaid: number;
  balance: number;
  isSelected: boolean;
}

export interface BakiPanelViewModel {
  customer: Customer;
  code: string;
  totalDue: number;
  totalPaid: number;
  balance: number;
  allDueCount: number;
  allPaymentCount: number;
  dateOption: BakiDateRangeOption;
  dateOptionLabel: string;
  customStartDate: string;
  customEndDate: string;
  periodDueTotal: number;
  periodPaidTotal: number;
  periodDiff: number;
  periodDueCount: number;
  periodPaymentCount: number;
  visibleDues: DueEntry[];
  visiblePayments: PaymentEntry[];
  hasTruncated: boolean;
  totalHiddenCount: number;
  showAll: boolean;
}

export interface BakiViewModel {
  arotBannerLine: string;
  formattedToday: string;
  summary: ReturnType<typeof storageService.getOverallDueSummary>;
  customerCount: number;
  statusFilter: DueStatusFilter;
  cards: BakiCardViewModel[];
  filteredCount: number;
  remainingCards: number;
  panel: BakiPanelViewModel | null;
}

let bakiStateVersion = 0;
let cachedViewModel: { version: number; vm: BakiViewModel } | null = null;
let bakiSearchDebounceTimer: ReturnType<typeof setTimeout> | null = null;

/** Re-render every React component that shows baki data. */
function refreshBakiView(): void {
  bakiStateVersion++;
  invalidateView('baki');
}

/**
 * Main render entry for the "বাকি হিসাব" view (kept for main.ts / navigation).
 * Ensures a valid selected wholesaler, then re-renders the React view.
 */
export function renderBakiView(): void {
  const customers = storageService.getCustomers();
  let selectedId = storageService.getSelectedBakiCustomerId();
  if (!selectedId || !customers.some((c) => c.customerId === selectedId)) {
    const filteredCustomers = getFilteredCustomers();
    if (filteredCustomers.length > 0) {
      selectedId = filteredCustomers[0].customerId;
      storageService.setSelectedBakiCustomerId(selectedId);
    } else if (customers.length > 0) {
      selectedId = customers[0].customerId;
      storageService.setSelectedBakiCustomerId(selectedId);
    }
  }
  refreshBakiView();
}

/**
 * Re-render after a list/selection change: keeps the selected wholesaler only if it
 * is still part of the filtered list, otherwise selects the first filtered one.
 */
function updateBakiCardsAndSelectionOnly(preserveSelected = true): void {
  const filteredCustomers = getFilteredCustomers();
  let selectedId = storageService.getSelectedBakiCustomerId();

  if (!preserveSelected || !selectedId || !filteredCustomers.some((c) => c.customerId === selectedId)) {
    if (filteredCustomers.length > 0) {
      selectedId = filteredCustomers[0].customerId;
      storageService.setSelectedBakiCustomerId(selectedId);
    } else {
      storageService.setSelectedBakiCustomerId(null);
    }
  }
  refreshBakiView();
}

const BAKI_CARD_RENDER_LIMIT = 40;
let bakiCardRenderLimit = BAKI_CARD_RENDER_LIMIT;

export function loadMoreBakiCards(): void {
  bakiCardRenderLimit += 40;
  updateBakiCardsAndSelectionOnly(true);
}

function getDateOptionLabel(): string {
  if (currentBakiDateRangeOption === 'current_month') return 'চলতি মাসের হিসাব';
  if (currentBakiDateRangeOption === 'custom') {
    return `কাস্টম তারিখ: ${customStartDate ? toBengaliNumber(customStartDate) : 'শুরু'} হতে ${customEndDate ? toBengaliNumber(customEndDate) : 'আজ'}`;
  }
  return 'সারাজীবনের সম্পূর্ণ হিসাব';
}

function buildPanelViewModel(cust: Customer): BakiPanelViewModel {
  const summ = storageService.getWholesalerDueSummary(cust.customerId);
  const ledger = storageService.getDueLedger(cust.customerId);
  const allDues = ledger.dueEntries || [];
  const allPayments = ledger.paymentEntries || [];

  // Filter entries for the selected period (lifetime balance stays intact)
  const periodDues = filterEntriesByDate(allDues);
  const periodPayments = filterEntriesByDate(allPayments);
  const periodDueTotal = periodDues.reduce((s, d) => s + (Number(d.amount) || 0), 0);
  const periodPaidTotal = periodPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const periodDiff = Math.round((periodDueTotal - periodPaidTotal) * 100) / 100;

  const visibleDues = showAllBakiPanelEntries ? periodDues : periodDues.slice(0, BAKI_LEDGER_PREVIEW_LIMIT);
  const visiblePayments = showAllBakiPanelEntries ? periodPayments : periodPayments.slice(0, BAKI_LEDGER_PREVIEW_LIMIT);

  return {
    customer: cust,
    code: toBengaliNumber(formatCustomerCode(cust.customerCode)),
    totalDue: summ.totalDue,
    totalPaid: summ.totalPaid,
    balance: summ.balance,
    allDueCount: allDues.length,
    allPaymentCount: allPayments.length,
    dateOption: currentBakiDateRangeOption,
    dateOptionLabel: getDateOptionLabel(),
    customStartDate,
    customEndDate,
    periodDueTotal,
    periodPaidTotal,
    periodDiff,
    periodDueCount: periodDues.length,
    periodPaymentCount: periodPayments.length,
    visibleDues,
    visiblePayments,
    hasTruncated: periodDues.length > BAKI_LEDGER_PREVIEW_LIMIT || periodPayments.length > BAKI_LEDGER_PREVIEW_LIMIT,
    totalHiddenCount:
      Math.max(0, periodDues.length - visibleDues.length) + Math.max(0, periodPayments.length - visiblePayments.length),
    showAll: showAllBakiPanelEntries,
  };
}

/** Pure data for the baki view (no DOM). Cached until the next refresh. */
export function getBakiViewModel(): BakiViewModel {
  if (cachedViewModel && cachedViewModel.version === bakiStateVersion) return cachedViewModel.vm;

  const customers = storageService.getCustomers();
  const filteredCustomers = getFilteredCustomers();
  const selectedId = storageService.getSelectedBakiCustomerId();
  const visibleCustomers = filteredCustomers.slice(0, bakiCardRenderLimit);
  const selectedCustomer = selectedId ? storageService.findCustomerById(selectedId) : undefined;

  const vm: BakiViewModel = {
    arotBannerLine: storageService.getFormattedArotBannerLine(),
    formattedToday: getFormattedBengaliDate(),
    summary: storageService.getOverallDueSummary(),
    customerCount: customers.length,
    statusFilter: storageService.getBakiStatusFilter(),
    cards: visibleCustomers.map((cust) => {
      const summ = storageService.getWholesalerDueSummary(cust.customerId);
      return {
        customer: cust,
        code: toBengaliNumber(formatCustomerCode(cust.customerCode)),
        status: summ.status,
        totalDue: summ.totalDue,
        totalPaid: summ.totalPaid,
        balance: summ.balance,
        isSelected: cust.customerId === selectedId,
      };
    }),
    filteredCount: filteredCustomers.length,
    remainingCards: filteredCustomers.length - visibleCustomers.length,
    panel: selectedCustomer ? buildPanelViewModel(selectedCustomer) : null,
  };
  cachedViewModel = { version: bakiStateVersion, vm };
  return vm;
}

/** Current search text (updates immediately, independent of the debounced list refresh). */
export function getBakiSearchText(): string {
  return storageService.getBakiSearchQuery();
}

/**
 * Handle Wholesaler Selection in Baki View
 */
export function selectBakiWholesaler(customerId: string): void {
  showAllBakiPanelEntries = false;
  storageService.setSelectedBakiCustomerId(customerId);
  updateBakiCardsAndSelectionOnly(true);
}

/**
 * Handle Search Query (input updates instantly, list refresh is debounced)
 */
export function handleBakiSearch(val: string): void {
  storageService.setBakiSearchQuery(val);
  bakiCardRenderLimit = BAKI_CARD_RENDER_LIMIT;
  invalidateView('baki-search');
  if (bakiSearchDebounceTimer) {
    clearTimeout(bakiSearchDebounceTimer);
  }
  bakiSearchDebounceTimer = setTimeout(() => {
    updateBakiCardsAndSelectionOnly(true);
  }, 150);
}

/**
 * Clear Search Query instantly
 */
export function clearBakiSearch(): void {
  if (bakiSearchDebounceTimer) {
    clearTimeout(bakiSearchDebounceTimer);
    bakiSearchDebounceTimer = null;
  }
  bakiCardRenderLimit = BAKI_CARD_RENDER_LIMIT;
  storageService.setBakiSearchQuery('');
  invalidateView('baki-search');
  document.getElementById('baki-search-input')?.focus();
  updateBakiCardsAndSelectionOnly(true);
}

/**
 * Handle Status Filter (all, unpaid, partial, cleared)
 */
export function handleBakiStatusFilter(filter: DueStatusFilter): void {
  bakiCardRenderLimit = BAKI_CARD_RENDER_LIMIT;
  showAllBakiPanelEntries = false;
  storageService.setBakiStatusFilter(filter);
  renderBakiView();
}

/**
 * Handle 3-option Date Filter ('current_month' | 'custom' | 'lifetime')
 */
export function handleBakiDateOption(option: BakiDateRangeOption): void {
  showAllBakiPanelEntries = false;
  currentBakiDateRangeOption = option;
  if (option === 'current_month') {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    customStartDate = `${y}-${m}-01`;
    const d = String(now.getDate()).padStart(2, '0');
    customEndDate = `${y}-${m}-${d}`;
  }
  updateBakiCardsAndSelectionOnly(true);
}

/**
 * Handle Custom Date Range Change
 */
export function handleBakiCustomDateChange(start: string, end: string): void {
  showAllBakiPanelEntries = false;
  customStartDate = start;
  customEndDate = end;
  updateBakiCardsAndSelectionOnly(true);
}

/**
 * =========================================================================
 * Keyboard Arrow Navigation Between Table Form Fields
 * In data entry tables: Left/Right arrow keys navigate between adjacent fields
 * (date <-> amount <-> description) when caret is at the beginning/end,
 * preserving normal cursor movement inside text, text selection, and Tab/Shift+Tab.
 * =========================================================================
 */
export function handleBakiCellKeyDown(e: KeyboardEvent): void {
  const target = e.target as HTMLInputElement;
  if (!target || target.tagName !== 'INPUT') return;

  const key = e.key;
  if (key !== 'ArrowLeft' && key !== 'ArrowRight') return;

  // If text is selected by user, let standard browser behavior deselect without jumping
  if (target.selectionStart !== target.selectionEnd) return;

  const val = target.value;
  const pos = target.selectionStart ?? 0;

  const tr = target.closest('tr');
  if (!tr) return;

  const inputs = Array.from(tr.querySelectorAll<HTMLInputElement>('input.input-text'));
  const currentIndex = inputs.indexOf(target);
  if (currentIndex === -1) return;

  if (key === 'ArrowRight' && pos === val.length) {
    // Caret is at the very end: navigate to next input if available
    if (currentIndex < inputs.length - 1) {
      e.preventDefault();
      const nextInput = inputs[currentIndex + 1];
      nextInput.focus();
      nextInput.setSelectionRange(0, 0);
    }
  } else if (key === 'ArrowLeft' && pos === 0) {
    // Caret is at the very beginning: navigate to previous input if available
    if (currentIndex > 0) {
      e.preventDefault();
      const prevInput = inputs[currentIndex - 1];
      prevInput.focus();
      prevInput.setSelectionRange(prevInput.value.length, prevInput.value.length);
    }
  }
}

/**
 * =========================================================================
 * SECTION 4: Detailed Due and Payment Form ("বাকি ও জমা ছক" Modal - Reference 1)
 * Modal open/close keeps the `.active` class mechanism; contents are rendered by
 * React (BakiModals) from getBakiModalViewModel() and refreshed via invalidateView('baki-modal').
 * =========================================================================
 */

/** Form state for the quick "manual due" / "payment" modals. */
export interface QuickEntryForm {
  customerId: string;
  date: string;
  amount: string;
  description: string;
}

export type QuickEntryKind = 'due' | 'payment';

const quickEntryForms: Record<QuickEntryKind, QuickEntryForm> = {
  due: { customerId: '', date: '', amount: '', description: '' },
  payment: { customerId: '', date: '', amount: '', description: '' },
};

let pendingBakiDeleteType: 'due' | 'payment' | null = null;
let pendingBakiDeleteIdx: number | null = null;

export interface BakiModalViewModel {
  ledger: ModalWorkingLedger | null;
  customer: Customer | undefined;
  customerCode: string;
  totals: { totalDue: number; totalPaid: number; balance: number };
  pendingDelete: { type: 'due' | 'payment'; entry: DueEntry | PaymentEntry } | null;
  customers: Customer[];
  forms: Record<QuickEntryKind, QuickEntryForm>;
}

function refreshBakiModals(): void {
  invalidateView('baki-modal');
}

/** Pure data for all baki modals (no DOM). */
export function getBakiModalViewModel(): BakiModalViewModel {
  const customer = activeModalLedger ? storageService.findCustomerById(activeModalLedger.customerId) : undefined;
  let pendingDelete: BakiModalViewModel['pendingDelete'] = null;
  if (activeModalLedger && pendingBakiDeleteType !== null && pendingBakiDeleteIdx !== null) {
    const entry =
      pendingBakiDeleteType === 'due'
        ? activeModalLedger.dueEntries[pendingBakiDeleteIdx]
        : activeModalLedger.paymentEntries[pendingBakiDeleteIdx];
    if (entry) pendingDelete = { type: pendingBakiDeleteType, entry };
  }
  return {
    ledger: activeModalLedger,
    customer,
    customerCode: customer ? toBengaliNumber(formatCustomerCode(customer.customerCode)) : '',
    totals: calculateWorkingTotals(),
    pendingDelete,
    customers: storageService.getCustomers(),
    forms: quickEntryForms,
  };
}

export function openBakiDetailModal(customerId: string): void {
  const cust = storageService.findCustomerById(customerId);
  if (!cust) return;

  const rawLedger = storageService.getDueLedger(customerId);
  // Deep clone to allow non-destructive editing until saved (excluding deleted entries)
  activeModalLedger = {
    customerId: cust.customerId,
    dueEntries: JSON.parse(JSON.stringify((rawLedger.dueEntries || []).filter((d) => !d.isDeleted))),
    paymentEntries: JSON.parse(JSON.stringify((rawLedger.paymentEntries || []).filter((p) => !p.isDeleted)))
  };

  const modal = document.getElementById('baki-detail-modal');
  if (!modal) return;

  refreshBakiModals();
  modal.classList.add('active');
}

export function closeBakiDetailModal(): void {
  activeModalLedger = null;
  const modal = document.getElementById('baki-detail-modal');
  if (modal) modal.classList.remove('active');
  refreshBakiModals();
}

function calculateWorkingTotals(): { totalDue: number; totalPaid: number; balance: number } {
  if (!activeModalLedger) return { totalDue: 0, totalPaid: 0, balance: 0 };
  const totalDue = activeModalLedger.dueEntries.reduce((sum, d) => sum + (Number(d.amount) || 0), 0);
  const totalPaid = activeModalLedger.paymentEntries.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const balance = Math.round((totalDue - totalPaid) * 100) / 100;
  return {
    totalDue: Math.round(totalDue * 100) / 100,
    totalPaid: Math.round(totalPaid * 100) / 100,
    balance
  };
}

/** Scroll to and focus the amount input of the newest row (rendered by React). */
function focusNewRowAmount(kind: 'due' | 'pay', idx: number): void {
  setTimeout(() => {
    const input = document.querySelector<HTMLInputElement>(`input[data-${kind}-amount-idx="${idx}"]`);
    if (input) {
      input.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      input.focus();
      input.select();
    }
  }, 60);
}

export function addWorkingDueRow(): void {
  if (!storageService.canPerformAction('baki', 'edit')) {
    showToast('বাকি এন্ট্রি যোগ বা সম্পাদনার অনুমতি নেই।', 'warning');
    return;
  }
  if (!activeModalLedger) {
    const selectedId = storageService.getSelectedBakiCustomerId();
    if (selectedId) {
      openBakiDetailModal(selectedId);
    } else {
      const allCusts = storageService.getCustomers();
      if (allCusts.length > 0) openBakiDetailModal(allCusts[0].customerId);
    }
  }
  if (!activeModalLedger) return;

  const newRow: DueEntry = {
    id: 'due_w_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
    customerId: activeModalLedger.customerId,
    serial: activeModalLedger.dueEntries.length + 1,
    date: getFormattedToday(),
    amount: 0,
    description: '',
    createdAt: new Date().toISOString()
  };
  activeModalLedger.dueEntries.push(newRow);
  refreshBakiModals();
  focusNewRowAmount('due', activeModalLedger.dueEntries.length - 1);
}

function openBakiDeleteModal(type: 'due' | 'payment', idx: number): void {
  pendingBakiDeleteType = type;
  pendingBakiDeleteIdx = idx;
  refreshBakiModals();
  const modal = document.getElementById('modal-baki-delete-confirm');
  if (modal) modal.classList.add('active');
}

export function requestDeleteWorkingDueRow(idx: number): void {
  if (!storageService.canPerformAction('baki', 'delete')) {
    showToast('বাকি হিসাব ডিলিট করার অনুমতি নেই।', 'warning');
    return;
  }
  if (!activeModalLedger || !activeModalLedger.dueEntries[idx]) return;
  openBakiDeleteModal('due', idx);
}

export function requestDeleteWorkingPayRow(idx: number): void {
  if (!storageService.canPerformAction('baki', 'delete')) {
    showToast('জমা হিসাব ডিলিট করার অনুমতি নেই।', 'warning');
    return;
  }
  if (!activeModalLedger || !activeModalLedger.paymentEntries[idx]) return;
  openBakiDeleteModal('payment', idx);
}

export function closeBakiDeleteModal(): void {
  const modal = document.getElementById('modal-baki-delete-confirm');
  if (modal) modal.classList.remove('active');
  pendingBakiDeleteType = null;
  pendingBakiDeleteIdx = null;
  refreshBakiModals();
}

export function confirmBakiDeleteAction(): void {
  if (!storageService.canPerformAction('baki', 'delete') || !activeModalLedger || pendingBakiDeleteIdx === null || pendingBakiDeleteType === null) {
    closeBakiDeleteModal();
    return;
  }

  const idx = pendingBakiDeleteIdx;
  const type = pendingBakiDeleteType;
  const custId = activeModalLedger.customerId;

  if (type === 'due') {
    if (idx >= 0 && idx < activeModalLedger.dueEntries.length) {
      const entry = activeModalLedger.dueEntries[idx];
      if (entry && entry.id && !entry.id.startsWith('due_w_')) {
        storageService.deleteDueEntry(custId, entry.id);
      }
      activeModalLedger.dueEntries.splice(idx, 1);
    }
  } else if (type === 'payment') {
    if (idx >= 0 && idx < activeModalLedger.paymentEntries.length) {
      const entry = activeModalLedger.paymentEntries[idx];
      if (entry && entry.id && !entry.id.startsWith('pay_w_')) {
        storageService.deletePaymentEntry(custId, entry.id);
      }
      activeModalLedger.paymentEntries.splice(idx, 1);
    }
  }

  // Auto-save the updated ledger so lists and totals are in sync immediately
  const validDues = activeModalLedger.dueEntries.filter(
    (d) => Number(d.amount) > 0 || (d.description && d.description.trim().length > 0)
  );
  const validPays = activeModalLedger.paymentEntries.filter(
    (p) => Number(p.amount) > 0 || (p.description && p.description.trim().length > 0)
  );
  storageService.saveDueLedger(custId, validDues, validPays);

  updateBakiCardsAndSelectionOnly(true);

  closeBakiDeleteModal();
  showToast(type === 'due' ? 'বাকি হিসাবটি সফলভাবে ডিলিট করা হয়েছে' : 'জমা হিসাবটি সফলভাবে ডিলিট করা হয়েছে', 'success');
}

export function removeWorkingDueRow(idx: number): void {
  requestDeleteWorkingDueRow(idx);
}

export function updateWorkingDueField(idx: number, field: keyof DueEntry, val: string): void {
  if (!storageService.canPerformAction('baki', 'edit')) return;
  if (!activeModalLedger) return;
  const entry = activeModalLedger.dueEntries[idx];
  if (!entry) return;

  if (field === 'amount') {
    const num = Number(parseBengaliOrEnglishNumber(val)) || 0;
    entry.amount = num;
  } else if (field === 'date') {
    entry.date = val.trim();
  } else if (field === 'description') {
    entry.description = val.trim();
  }
  refreshBakiModals();
}

export function addWorkingPayRow(): void {
  if (!storageService.canPerformAction('baki', 'edit')) {
    showToast('জমা এন্ট্রি যোগ বা সম্পাদনার অনুমতি নেই।', 'warning');
    return;
  }
  if (!activeModalLedger) {
    const selectedId = storageService.getSelectedBakiCustomerId();
    if (selectedId) {
      openBakiDetailModal(selectedId);
    } else {
      const allCusts = storageService.getCustomers();
      if (allCusts.length > 0) {
        openBakiDetailModal(allCusts[0].customerId);
      } else {
        showToast('প্রথমে একজন পাইকার নির্বাচন করুন', 'info');
        return;
      }
    }
  }
  if (!activeModalLedger) return;
  const newRow: PaymentEntry = {
    id: 'pay_w_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
    customerId: activeModalLedger.customerId,
    serial: activeModalLedger.paymentEntries.length + 1,
    date: getFormattedToday(),
    amount: 0,
    description: 'নগদ জমা',
    createdAt: new Date().toISOString()
  };
  activeModalLedger.paymentEntries.push(newRow);
  refreshBakiModals();
  focusNewRowAmount('pay', activeModalLedger.paymentEntries.length - 1);
}

export function removeWorkingPayRow(idx: number): void {
  requestDeleteWorkingPayRow(idx);
}

export function updateWorkingPayField(idx: number, field: keyof PaymentEntry, val: string): void {
  if (!storageService.canPerformAction('baki', 'edit')) return;
  if (!activeModalLedger) return;
  const entry = activeModalLedger.paymentEntries[idx];
  if (!entry) return;

  if (field === 'amount') {
    const num = Number(parseBengaliOrEnglishNumber(val)) || 0;
    entry.amount = num;
  } else if (field === 'date') {
    entry.date = val.trim();
  } else if (field === 'description') {
    entry.description = val.trim();
  }
  refreshBakiModals();
}

export function saveWorkingLedger(): void {
  if (!storageService.canPerformAction('baki', 'edit')) {
    showToast('বাকি খাতা সংরক্ষণের অনুমতি নেই।', 'warning');
    return;
  }
  if (!activeModalLedger) return;

  const validDues = activeModalLedger.dueEntries.filter(
    (d) => Number(d.amount) > 0 || (d.description && d.description.trim().length > 0)
  );
  const validPays = activeModalLedger.paymentEntries.filter(
    (p) => Number(p.amount) > 0 || (p.description && p.description.trim().length > 0)
  );

  const sortedDues = storageService.sortEntriesAscending(validDues);
  const sortedPays = storageService.sortEntriesAscending(validPays);

  storageService.saveDueLedger(activeModalLedger.customerId, sortedDues, sortedPays);
  const cust = storageService.findCustomerById(activeModalLedger.customerId);
  const name = cust ? cust.name : 'পাইকার';

  closeBakiDetailModal();
  updateBakiCardsAndSelectionOnly(true);
  showToast(`${name}-এর বাকি ও জমা হিসাব সফলভাবে সংরক্ষিত হয়েছে!`, 'success');
}

/**
 * =========================================================================
 * Quick Add Modals: Manual Due & Payment
 * =========================================================================
 */
export function updateQuickEntryForm(kind: QuickEntryKind, patch: Partial<QuickEntryForm>): void {
  Object.assign(quickEntryForms[kind], patch);
  refreshBakiModals();
}

function resetQuickEntryForm(kind: QuickEntryKind, preselectedCustomerId: string | undefined, description: string): void {
  const customers = storageService.getCustomers();
  const customerId =
    preselectedCustomerId && customers.some((c) => c.customerId === preselectedCustomerId)
      ? preselectedCustomerId
      : customers[0]?.customerId || '';
  quickEntryForms[kind] = { customerId, date: getFormattedToday(), amount: '', description };
  refreshBakiModals();
}

export function openManualDueModal(preselectedCustomerId?: string): void {
  if (!storageService.canPerformAction('baki', 'create')) {
    showToast('নতুন বাকি এন্ট্রি করার অনুমতি নেই।', 'warning');
    return;
  }
  const modal = document.getElementById('add-manual-due-modal');
  if (!modal) return;

  resetQuickEntryForm('due', preselectedCustomerId, 'ম্যানুয়াল বাকি এন্ট্রি');

  modal.classList.add('active');
  setTimeout(() => {
    document.getElementById('manual-due-amount-input')?.focus();
  }, 60);
}

export function closeManualDueModal(): void {
  const modal = document.getElementById('add-manual-due-modal');
  if (modal) modal.classList.remove('active');
}

export function confirmAddManualDue(): void {
  if (!storageService.canPerformAction('baki', 'create')) {
    closeManualDueModal();
    return;
  }
  const form = quickEntryForms.due;

  const customerId = form.customerId;
  if (!customerId) {
    toast.warning('অনুগ্রহ করে পাইকার নির্বাচন করুন!');
    return;
  }

  const amount = Number(parseBengaliOrEnglishNumber(form.amount.trim())) || 0;
  if (amount <= 0) {
    toast.warning('সঠিক টাকার অঙ্ক লিখুন!');
    document.getElementById('manual-due-amount-input')?.focus();
    return;
  }

  const date = form.date.trim();
  const desc = form.description.trim();
  const targetDateFormatted = toDisplayDate(date);

  // Duplicate check to prevent accidental multiple entries
  const ledger = storageService.getDueLedger(customerId);
  const targetKey = toCanonicalDateKey(targetDateFormatted);
  const duplicate = ledger.dueEntries.find(
    (d) => toCanonicalDateKey(d.date) === targetKey && Math.abs(Number(d.amount) - amount) < 0.01 && d.description === desc
  );
  if (duplicate) {
    const ok = confirm(`সতর্কতা: ${targetDateFormatted} তারিখে এই পাইকারের ৳ ${toBengaliNumber(amount)}-এর একটি বাকি রেকর্ড ইতিমধ্যে বিদ্যমান। আপনি কি নিশ্চিত যে এটি আরেকটি নতুন এন্ট্রি?`);
    if (!ok) return;
  }

  storageService.addDueEntry(customerId, {
    date: targetDateFormatted,
    amount,
    description: desc || 'ম্যানুয়াল বাকি'
  });

  const cust = storageService.findCustomerById(customerId);
  storageService.setSelectedBakiCustomerId(customerId);
  closeManualDueModal();
  updateBakiCardsAndSelectionOnly(true);
  showToast(`${cust ? cust.name : 'পাইকার'}-এর হিসাবে ৳ ${toBengaliNumber(amount)} বাকি যুক্ত হয়েছে!`, 'success');
}

export function openAddPaymentModal(preselectedCustomerId?: string): void {
  if (!storageService.canPerformAction('baki', 'create')) {
    showToast('নতুন জমা এন্ট্রি করার অনুমতি নেই।', 'warning');
    return;
  }
  const modal = document.getElementById('add-payment-modal');
  if (!modal) return;

  resetQuickEntryForm('payment', preselectedCustomerId, 'নগদ জমা / ক্যাশ আদায়');

  modal.classList.add('active');
  setTimeout(() => {
    document.getElementById('payment-amount-input')?.focus();
  }, 60);
}

export function closeAddPaymentModal(): void {
  const modal = document.getElementById('add-payment-modal');
  if (modal) modal.classList.remove('active');
}

export function confirmAddPayment(): void {
  if (!storageService.canPerformAction('baki', 'create')) {
    closeAddPaymentModal();
    return;
  }
  const form = quickEntryForms.payment;

  const customerId = form.customerId;
  if (!customerId) {
    toast.warning('অনুগ্রহ করে পাইকার নির্বাচন করুন!');
    return;
  }

  const amount = Number(parseBengaliOrEnglishNumber(form.amount.trim())) || 0;
  if (amount <= 0) {
    toast.warning('সঠিক জমার টাকার অঙ্ক লিখুন!');
    document.getElementById('payment-amount-input')?.focus();
    return;
  }

  const date = form.date.trim();
  const desc = form.description.trim();
  const targetDateFormatted = toDisplayDate(date);

  // Duplicate check to prevent accidental multiple payment entries
  const ledger = storageService.getDueLedger(customerId);
  const targetKey = toCanonicalDateKey(targetDateFormatted);
  const duplicate = ledger.paymentEntries.find(
    (p) => toCanonicalDateKey(p.date) === targetKey && Math.abs(Number(p.amount) - amount) < 0.01 && p.description === desc
  );
  if (duplicate) {
    const ok = confirm(`সতর্কতা: ${targetDateFormatted} তারিখে এই পাইকারের ৳ ${toBengaliNumber(amount)}-এর একটি জমা রেকর্ড ইতিমধ্যে বিদ্যমান। আপনি কি নিশ্চিত যে এটি আরেকটি নতুন এন্ট্রি?`);
    if (!ok) return;
  }

  storageService.addPaymentEntry(customerId, {
    date: targetDateFormatted,
    amount,
    description: desc || 'নগদ জমা'
  });

  const cust = storageService.findCustomerById(customerId);
  storageService.setSelectedBakiCustomerId(customerId);
  closeAddPaymentModal();
  updateBakiCardsAndSelectionOnly(true);
  showToast(`${cust ? cust.name : 'পাইকার'}-এর হিসাবে ৳ ${toBengaliNumber(amount)} জমা সফল হয়েছে!`, 'success');
}

const inFlightSingleKotiyanTransfers = new Set<string>();

/**
 * Handle Individual Transfer (Retained for backwards compatibility)
 */
export function handleTransferKotiyanToDue(
  customerId: string,
  customerName: string,
  amount: number
): void {
  if (!storageService.canUseKotiyanToBaki() || !storageService.canPerformAction('baki', 'manage')) {
    showToast('অননুমোদিত: খতিয়ান থেকে বাকি হিসাবে এন্ট্রি করার অনুমতি নেই।', 'error');
    return;
  }
  if (amount <= 0) {
    showToast(`${customerName}-এর খতিয়ানের পরিমাণ শূন্য, এন্ট্রি করা যাবে না।`, 'warning');
    return;
  }

  const todayDate = getFormattedBengaliDate();
  const canonicalDateKey = toCanonicalDateKey(new Date());
  const dateKey = todayDate.replace(/\s+/g, '_');
  const custIdent = customerId || customerName.trim().toLowerCase();
  const kotiyanRef = `kotiyan_${dateKey}_${custIdent}`;
  const lockKey = `${canonicalDateKey}_${custIdent}`;

  if (inFlightSingleKotiyanTransfers.has(lockKey)) {
    showToast('বাকি এন্ট্রি প্রক্রিয়াধীন রয়েছে। অনুগ্রহ করে অপেক্ষা করুন।', 'warning');
    return;
  }

  inFlightSingleKotiyanTransfers.add(lockKey);
  try {
    const res = storageService.transferKotiyanToDue(customerId, customerName, amount, todayDate, kotiyanRef, {
      canonicalDateKey,
      scopeKey: canonicalDateKey === toCanonicalDateKey(new Date()) ? 'today' : `single:${canonicalDateKey}`,
    });

    if (res.alreadyInProgress || res.alreadyTransferred) {
      showToast(res.message, 'warning');
    } else if (res.success) {
      showToast(res.message, 'success');
      const { renderKotiyanView } = window as unknown as { renderKotiyanView?: () => void };
      if (typeof renderKotiyanView === 'function') {
        renderKotiyanView();
      }
    } else {
      showToast(res.message, 'error');
    }
  } finally {
    inFlightSingleKotiyanTransfers.delete(lockKey);
  }
}

export {
  openWholesalerStatementModal,
  closeWholesalerStatementModal,
  handleStatementOptionChange,
  handlePrintWholesalerStatement
};

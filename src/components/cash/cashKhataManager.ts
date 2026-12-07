/**
 * Cash Khata (ক্যাশ খাতা) Manager
 * Manages daily cash collection receipts from wholesalers and daily shop expenses.
 * Provides a single primary button "সব জমা বাকি হিসাবে পাঠান" to transfer eligible
 * actual received payments to wholesalers' Due ledgers, strictly keeping expenses
 * isolated within internal cash flow.
 */

import { invalidateView } from '@/src/lib/viewStore';
import { storageService } from '../../services/storage/storageService';
import {
  toBengaliNumber,
  englishToBengaliDigits,
  bengaliToEnglishDigits,
  parseBengaliOrEnglishNumber,
  getFormattedToday,
  toDisplayDate,
  toCanonicalDateKey,
  parseDateStringToDate
} from '../../utils/bengali';
import { showToast } from '../baki/bakiManager';
import type { CashKhataReceipt, CashKhataExpense, Customer } from '../../types/index';

export type CashDateMode = 'today' | 'month' | 'custom' | 'all';
export type ExpenseTab = 'all' | 'daily' | 'howlad' | 'chalan_payment';

let currentCashDateMode: CashDateMode = 'today';
let currentCashCustomDate: string = getFormattedToday();
let currentExpenseTab: ExpenseTab = 'all';
const CASH_TABLE_PAGE_SIZE = 50;
let cashReceiptLimit = CASH_TABLE_PAGE_SIZE;
let cashExpenseLimit = CASH_TABLE_PAGE_SIZE;

// Editing state
let editingReceiptId: string | null = null;
let editingExpenseId: string | null = null;
let pendingDeleteReceiptId: string | null = null;
let pendingDeleteExpenseId: string | null = null;

export function loadMoreCashReceipts(): void {
  cashReceiptLimit += CASH_TABLE_PAGE_SIZE;
  renderCashKhataView();
}

export function loadMoreCashExpenses(): void {
  cashExpenseLimit += CASH_TABLE_PAGE_SIZE;
  renderCashKhataView();
}

export function getExpenseCategoryType(e: CashKhataExpense): 'daily' | 'howlad' | 'chalan_payment' {
  if (e.expenseType) return e.expenseType;
  const cat = (e.category || '').toLowerCase();
  const desc = (e.description || '').toLowerCase();
  if (cat.includes('হাওলাত') || desc.includes('হাওলাত')) return 'howlad';
  if (cat.includes('চালান') || desc.includes('চালান')) return 'chalan_payment';
  return 'daily';
}

export function setExpenseTab(tab: ExpenseTab): void {
  currentExpenseTab = tab;
  cashExpenseLimit = CASH_TABLE_PAGE_SIZE;
  renderCashKhataView();
}

export function getEffectiveCashDateFilter(): string | undefined {
  if (currentCashDateMode === 'today') {
    return getFormattedToday();
  }
  if (currentCashDateMode === 'custom') {
    return currentCashCustomDate.trim() || undefined;
  }
  return undefined;
}

export function setCashFilterMode(mode: CashDateMode, customDate?: string): void {
  currentCashDateMode = mode;
  cashReceiptLimit = CASH_TABLE_PAGE_SIZE;
  cashExpenseLimit = CASH_TABLE_PAGE_SIZE;
  if (customDate !== undefined) {
    currentCashCustomDate = customDate;
  }
  renderCashKhataView();
}

/**
 * Filter items by date mode using canonical keys to prevent format or timezone mismatches
 */
function filterByCurrentMode<T extends { date: string }>(items: T[]): T[] {
  if (currentCashDateMode === 'all') {
    return [...items];
  }
  if (currentCashDateMode === 'today') {
    const todayKey = toCanonicalDateKey(new Date());
    return items.filter((it) => toCanonicalDateKey(it.date) === todayKey);
  }
  if (currentCashDateMode === 'custom') {
    const targetKey = toCanonicalDateKey(currentCashCustomDate.trim());
    if (!targetKey) return [...items];
    return items.filter((it) => toCanonicalDateKey(it.date) === targetKey);
  }
  if (currentCashDateMode === 'month') {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();
    return items.filter((it) => {
      const d = parseDateStringToDate(it.date);
      if (!d) return false;
      return d.getFullYear() === curYear && d.getMonth() === curMonth;
    });
  }
  return [...items];
}

export interface CashViewModel {
  dateMode: CashDateMode;
  customDate: string;
  expenseTab: ExpenseTab;
  bannerLine: string;
  filteredReceipts: CashKhataReceipt[];
  visibleReceipts: CashKhataReceipt[];
  remainingReceipts: number;
  totalReceived: number;
  receivedCount: number;
  totalPending: number;
  pendingCount: number;
  eligibleTransferCount: number;
  filteredExpenseCount: number;
  displayedExpenses: CashKhataExpense[];
  visibleExpenses: CashKhataExpense[];
  remainingExpenses: number;
  dailyTotal: number;
  howladTotal: number;
  chalanTotal: number;
  totalExpense: number;
  netCash: number;
  cumulativeBalance: number;
}

/** Pure data for the React Cash Khata view (CashView.tsx). */
export function getCashViewModel(): CashViewModel {
  const allReceipts = storageService.getCashReceipts();
  const allExpenses = storageService.getCashExpenses();
  const filteredReceipts = filterByCurrentMode(allReceipts);
  const filteredExpenses = filterByCurrentMode(allExpenses);

  let totalReceived = 0;
  let receivedCount = 0;
  let totalPending = 0;
  let pendingCount = 0;
  let eligibleTransferCount = 0;
  for (const r of filteredReceipts) {
    const amt = Number(r.amount) || 0;
    if (r.status === 'received') {
      receivedCount++;
      totalReceived += amt;
      if (!r.isTransferredToDue && amt > 0) eligibleTransferCount++;
    } else if (r.status === 'pending') {
      pendingCount++;
      totalPending += amt;
    }
  }

  const byType: Record<'daily' | 'howlad' | 'chalan_payment', CashKhataExpense[]> = { daily: [], howlad: [], chalan_payment: [] };
  const totals = { daily: 0, howlad: 0, chalan_payment: 0 };
  for (const e of filteredExpenses) {
    const t = getExpenseCategoryType(e);
    byType[t].push(e);
    totals[t] += Number(e.amount) || 0;
  }
  const totalExpense = Math.round((totals.daily + totals.howlad + totals.chalan_payment) * 100) / 100;
  const netCash = Math.round((totalReceived - totalExpense) * 100) / 100;
  const displayedExpenses = currentExpenseTab === 'all' ? filteredExpenses : byType[currentExpenseTab];

  let allTimeReceived = 0;
  for (const r of allReceipts) if (r.status === 'received') allTimeReceived += Number(r.amount) || 0;
  let allTimeExpense = 0;
  for (const e of allExpenses) allTimeExpense += Number(e.amount) || 0;

  const visibleReceipts = filteredReceipts.slice(0, cashReceiptLimit);
  const visibleExpenses = displayedExpenses.slice(0, cashExpenseLimit);
  return {
    dateMode: currentCashDateMode,
    customDate: currentCashCustomDate,
    expenseTab: currentExpenseTab,
    bannerLine: storageService.getFormattedArotBannerLine(),
    filteredReceipts,
    visibleReceipts,
    remainingReceipts: filteredReceipts.length - visibleReceipts.length,
    totalReceived,
    receivedCount,
    totalPending,
    pendingCount,
    eligibleTransferCount,
    filteredExpenseCount: filteredExpenses.length,
    displayedExpenses,
    visibleExpenses,
    remainingExpenses: displayedExpenses.length - visibleExpenses.length,
    dailyTotal: totals.daily,
    howladTotal: totals.howlad,
    chalanTotal: totals.chalan_payment,
    totalExpense,
    netCash,
    cumulativeBalance: Math.round((allTimeReceived - allTimeExpense) * 100) / 100,
  };
}

/** Re-render the React Cash Khata view. */
export function renderCashKhataView(): void {
  invalidateView('cash');
}

/**
 * Handle Single Primary Transfer Button: "সব জমা বাকি হিসাবে পাঠান"
 */
export function handleTransferAllCashReceiptsToDue(): void {
  if (!storageService.canPerformAction('cash', 'manage')) {
    showToast('ক্যাশ জমা বাকি হিসাবে পাঠানোর অনুমতি নেই।', 'warning');
    return;
  }
  const dateFilter = getEffectiveCashDateFilter();
  const res = storageService.transferCashKhataPaymentsToDue(dateFilter);

  if (res.alreadyTransferred) {
    showToast(res.message, 'warning');
  } else if (res.success) {
    showToast(res.message, 'success');
    renderCashKhataView();
  } else {
    showToast(res.message, 'error');
  }
}

/**
 * Quick filter switch
 */
export function setCashDateFilterMode(mode: CashDateMode): void {
  currentCashDateMode = mode;
  cashReceiptLimit = CASH_TABLE_PAGE_SIZE;
  cashExpenseLimit = CASH_TABLE_PAGE_SIZE;
  renderCashKhataView();
}

export function handleCashCustomDateChange(val: string): void {
  currentCashCustomDate = val;
}

export function applyCashCustomDate(): void {
  currentCashDateMode = 'custom';
  cashReceiptLimit = CASH_TABLE_PAGE_SIZE;
  cashExpenseLimit = CASH_TABLE_PAGE_SIZE;
  renderCashKhataView();
}

/**
 * Toggle Receipt Status (received <-> pending)
 */
export function toggleCashReceiptStatus(receiptId: string): void {
  if (!storageService.canPerformAction('cash', 'edit')) {
    showToast('ক্যাশ জমা স্ট্যাটাস পরিবর্তনের অনুমতি নেই।', 'warning');
    return;
  }
  const receipts = storageService.getCashReceipts();
  const target = receipts.find((r) => r.id === receiptId);
  if (!target) return;

  const nextStatus = target.status === 'received' ? 'pending' : 'received';
  storageService.updateCashReceipt(receiptId, { status: nextStatus });
  showToast(`জমা স্ট্যাটাস পরিবর্তিত হয়েছে: ${nextStatus === 'received' ? 'আদায়কৃত' : 'অপেক্ষমাণ'}`, 'info');
  renderCashKhataView();
}

// Active selected customer in Cash Receipt Modal (rendered by CashReceiptCustomerPicker)
let activeReceiptCustomerId: string | null = null;
let receiptCustSearch = '';

function refreshReceiptPicker(): void {
  invalidateView('cash-receipt-picker');
}

export interface CashReceiptPickerModel {
  search: string;
  customers: Customer[];
  /** null when the search box is empty (dropdown hidden). */
  matches: Customer[] | null;
  selected: Customer | null;
  selectedId: string;
}

function matchReceiptCustomers(customers: Customer[], keyword: string): Customer[] {
  const q = (keyword || '').trim().toLowerCase();
  const qEng = bengaliToEnglishDigits(q);
  const qBeng = englishToBengaliDigits(q);
  const qStripped = qEng.replace(/^c[-_]?/i, '').replace(/^0+/, '');

  return customers.filter((c) => {
    const name = (c.name || '').toLowerCase();
    const addr = (c.address || '').toLowerCase();
    const mob = (c.mobile || '').toLowerCase();

    const codeRaw = (c.customerCode || '').toLowerCase();
    const codeEng = bengaliToEnglishDigits(codeRaw);
    const codeBeng = englishToBengaliDigits(codeRaw);
    const codeStripped = codeEng.replace(/^c[-_]?/i, '').replace(/^0+/, '');

    return (
      name.includes(q) ||
      addr.includes(q) ||
      mob.includes(q) ||
      mob.includes(qEng) ||
      codeRaw.includes(q) ||
      codeEng.includes(qEng) ||
      codeBeng.includes(qBeng) ||
      (qStripped.length > 0 && codeStripped === qStripped) ||
      (qStripped.length > 0 && codeStripped.startsWith(qStripped))
    );
  });
}

/** Pure model for the customer picker inside the cash receipt modal. */
export function getCashReceiptPickerModel(): CashReceiptPickerModel {
  const customers = storageService.getCustomers();
  const q = receiptCustSearch.trim();
  return {
    search: receiptCustSearch,
    customers,
    matches: q ? matchReceiptCustomers(customers, q).slice(0, 15) : null,
    selected: activeReceiptCustomerId ? storageService.findCustomerById(activeReceiptCustomerId) || null : null,
    selectedId: activeReceiptCustomerId || '',
  };
}

/**
 * Handle wholesaler search in Cash Receipt Modal
 * Supports Bengali & English digits for codes, customer names, addresses, and mobile numbers
 */
export function handleCashReceiptCustSearch(keyword: string): void {
  receiptCustSearch = keyword || '';
  refreshReceiptPicker();
}

/**
 * Select a customer in Cash Receipt Modal
 */
export function selectCashReceiptCustomer(customerId: string): void {
  activeReceiptCustomerId = customerId;
  receiptCustSearch = '';
  refreshReceiptPicker();
}

/**
 * Clear selected customer and refocus search
 */
export function clearCashReceiptSelectedCust(): void {
  activeReceiptCustomerId = null;
  receiptCustSearch = '';
  refreshReceiptPicker();
  setTimeout(() => (document.getElementById('cash-receipt-cust-search') as HTMLInputElement | null)?.focus(), 0);
}

/**
 * Handle direct change from fallback select
 */
export function handleCashReceiptSelectChange(val: string): void {
  if (val) {
    selectCashReceiptCustomer(val);
  } else {
    clearCashReceiptSelectedCust();
  }
}

/**
 * Open Modal: Add Cash Receipt
 */
export function openAddCashReceiptModal(): void {
  if (!storageService.canPerformAction('cash', 'create')) {
    showToast('নতুন ক্যাশ জমা এন্ট্রি করার অনুমতি নেই।', 'warning');
    return;
  }
  editingReceiptId = null;
  activeReceiptCustomerId = null;
  const modal = document.getElementById('modal-cash-receipt');
  if (!modal) return;

  const titleEl = document.getElementById('modal-cash-receipt-title');
  if (titleEl) titleEl.textContent = 'পাইকারের নতুন জমা এন্ট্রি';

  // Clear search and selected UI
  clearCashReceiptSelectedCust();

  // If customers exist, default to none or first
  const dateInput = document.getElementById('cash-receipt-date-input') as HTMLInputElement | null;
  if (dateInput) dateInput.value = currentCashCustomDate.trim() || getFormattedToday();

  const amountInput = document.getElementById('cash-receipt-amount-input') as HTMLInputElement | null;
  if (amountInput) amountInput.value = '';

  const descInput = document.getElementById('cash-receipt-desc-input') as HTMLInputElement | null;
  if (descInput) descInput.value = 'নগদ আদায়';

  const statusSelect = document.getElementById('cash-receipt-status-select') as HTMLSelectElement | null;
  if (statusSelect) statusSelect.value = 'received';

  modal.classList.add('active');
}

/**
 * Open Modal: Edit Cash Receipt
 */
export function openEditCashReceiptModal(receiptId: string): void {
  if (!storageService.canPerformAction('cash', 'edit')) {
    showToast('ক্যাশ জমা সম্পাদনার অনুমতি নেই।', 'warning');
    return;
  }
  const receipts = storageService.getCashReceipts();
  const target = receipts.find((r) => r.id === receiptId);
  if (!target) return;

  editingReceiptId = receiptId;
  const modal = document.getElementById('modal-cash-receipt');
  if (!modal) return;

  const titleEl = document.getElementById('modal-cash-receipt-title');
  if (titleEl) titleEl.textContent = 'জমা এন্ট্রি সংশোধন করুন';

  // Select target customer in search display
  selectCashReceiptCustomer(target.customerId);

  const dateInput = document.getElementById('cash-receipt-date-input') as HTMLInputElement | null;
  if (dateInput) dateInput.value = toDisplayDate(target.date, true) || target.date;

  const amountInput = document.getElementById('cash-receipt-amount-input') as HTMLInputElement | null;
  if (amountInput) amountInput.value = toBengaliNumber(target.amount);

  const descInput = document.getElementById('cash-receipt-desc-input') as HTMLInputElement | null;
  if (descInput) descInput.value = target.description;

  const statusSelect = document.getElementById('cash-receipt-status-select') as HTMLSelectElement | null;
  if (statusSelect) statusSelect.value = target.status;

  modal.classList.add('active');
}

export function closeCashReceiptModal(): void {
  const modal = document.getElementById('modal-cash-receipt');
  if (modal) modal.classList.remove('active');
  editingReceiptId = null;
  activeReceiptCustomerId = null;
}

export function confirmSaveCashReceipt(): void {
  if (!storageService.canPerformAction('cash', editingReceiptId ? 'edit' : 'create')) {
    showToast('ক্যাশ জমা সংরক্ষণের অনুমতি নেই।', 'warning');
    closeCashReceiptModal();
    return;
  }
  const dateInput = document.getElementById('cash-receipt-date-input') as HTMLInputElement | null;
  const amountInput = document.getElementById('cash-receipt-amount-input') as HTMLInputElement | null;
  const descInput = document.getElementById('cash-receipt-desc-input') as HTMLInputElement | null;
  const statusSelect = document.getElementById('cash-receipt-status-select') as HTMLSelectElement | null;

  const customerId = activeReceiptCustomerId;
  const customer = storageService.findCustomerById(customerId || '');
  if (!customer) {
    showToast('অনুগ্রহ করে সঠিক পাইকার নির্বাচন করুন', 'error');
    return;
  }

  const rawAmount = parseBengaliOrEnglishNumber(amountInput?.value);
  const amount = typeof rawAmount === 'number' ? rawAmount : 0;
  if (amount <= 0) {
    showToast('অনুগ্রহ করে বৈধ জমার টাকার পরিমাণ লিখুন', 'error');
    return;
  }

  const date = (dateInput?.value || '').trim() || getFormattedToday();
  const description = (descInput?.value || 'নগদ আদায়').trim();
  const status = (statusSelect?.value as 'received' | 'pending') || 'received';

  if (editingReceiptId) {
    storageService.updateCashReceipt(editingReceiptId, {
      customerId: customer.customerId,
      customerName: customer.name,
      customerCode: customer.customerCode,
      date,
      amount,
      description,
      status
    });
    showToast('জমা এন্ট্রি সফলভাবে আপডেট করা হয়েছে', 'success');
  } else {
    storageService.addCashReceipt({
      customerId: customer.customerId,
      customerName: customer.name,
      customerCode: customer.customerCode,
      date,
      amount,
      description,
      status
    });
    showToast('নতুন জমা সফলভাবে এন্ট্রি হয়েছে', 'success');
  }

  closeCashReceiptModal();
  renderCashKhataView();
}

/**
 * Delete Cash Receipt
 */
export function openDeleteCashReceiptModal(receiptId: string): void {
  if (!storageService.canPerformAction('cash', 'delete')) {
    showToast('ক্যাশ জমা মোছার অনুমতি নেই।', 'warning');
    return;
  }
  pendingDeleteReceiptId = receiptId;
  const modal = document.getElementById('modal-cash-delete-confirm');
  if (!modal) return;
  const textEl = document.getElementById('cash-delete-confirm-text');
  if (textEl) textEl.textContent = 'আপনি কি এই জমা এন্ট্রিটি মুছে ফেলতে চান? এটি স্থায়ীভাবে বাতিল হবে না তবে তালিকা থেকে সরানো হবে।';
  modal.classList.add('active');
}

export function confirmDeleteCashItem(): void {
  if (!storageService.canPerformAction('cash', 'delete')) {
    closeCashDeleteModal();
    return;
  }
  if (pendingDeleteReceiptId) {
    storageService.deleteCashReceipt(pendingDeleteReceiptId);
    showToast('জমা এন্ট্রি সফলভাবে মুছে ফেলা হয়েছে', 'info');
    pendingDeleteReceiptId = null;
  } else if (pendingDeleteExpenseId) {
    storageService.deleteCashExpense(pendingDeleteExpenseId);
    showToast('খরচের এন্ট্রি সফলভাবে মুছে ফেলা হয়েছে', 'info');
    pendingDeleteExpenseId = null;
  }
  closeCashDeleteModal();
  renderCashKhataView();
}

export function closeCashDeleteModal(): void {
  const modal = document.getElementById('modal-cash-delete-confirm');
  if (modal) modal.classList.remove('active');
  pendingDeleteReceiptId = null;
  pendingDeleteExpenseId = null;
}

/**
 * Handle expense type select change in modal
 */
export function handleExpenseTypeSelectChange(newType?: string): void {
  const typeSelect = document.getElementById('cash-expense-type-select') as HTMLSelectElement | null;
  const currentType = newType || typeSelect?.value || 'daily';
  if (typeSelect && newType) typeSelect.value = newType;

  const catGroup = document.getElementById('cash-expense-cat-group');
  const catSelect = document.getElementById('cash-expense-cat-select') as HTMLSelectElement | null;
  const descInput = document.getElementById('cash-expense-desc-input') as HTMLInputElement | null;
  const descLabel = document.getElementById('cash-expense-desc-label');

  if (currentType === 'howlad') {
    if (descLabel) descLabel.textContent = 'হাওলাত গ্রহীতার নাম ও বিবরণ';
    if (descInput) descInput.placeholder = 'যেমন: সুমন বেপারি / ম্যানেজার রহিম';
    if (catGroup) catGroup.style.display = 'none';
  } else if (currentType === 'chalan_payment') {
    if (descLabel) descLabel.textContent = 'চালান বিবরণ / বেপারির নাম';
    if (descInput) descInput.placeholder = 'যেমন: চালান #১২৩ / কুষ্টিয়া চালান পেমেন্ট';
    if (catGroup) catGroup.style.display = 'none';
  } else {
    if (descLabel) descLabel.textContent = 'খরচের সংক্ষিপ্ত বিবরণ / মন্তব্য';
    if (descInput) descInput.placeholder = 'যেমন: বিকালের নাস্তা বা কুলি খরচ';
    if (catGroup) catGroup.style.display = 'block';
  }
}

/**
 * Open Modal: Add Cash Expense
 */
export function openAddCashExpenseModal(presetType?: 'daily' | 'howlad' | 'chalan_payment'): void {
  if (!storageService.canPerformAction('cash', 'create')) {
    showToast('নতুন খরচ এন্ট্রির অনুমতি নেই।', 'warning');
    return;
  }
  editingExpenseId = null;
  const modal = document.getElementById('modal-cash-expense');
  if (!modal) return;

  const targetType = presetType || (currentExpenseTab === 'all' ? 'daily' : currentExpenseTab);

  const titleEl = document.getElementById('modal-cash-expense-title');
  if (titleEl) {
    if (targetType === 'howlad') titleEl.textContent = 'নতুন হাওলাত প্রদান এন্ট্রি';
    else if (targetType === 'chalan_payment') titleEl.textContent = 'নতুন চালান পেমেন্ট এন্ট্রি';
    else titleEl.textContent = 'নতুন দৈনিক খরচ যোগ করুন';
  }

  const typeSelect = document.getElementById('cash-expense-type-select') as HTMLSelectElement | null;
  if (typeSelect) typeSelect.value = targetType;

  const catSelect = document.getElementById('cash-expense-cat-select') as HTMLSelectElement | null;
  if (catSelect) catSelect.value = 'নাস্তা ও চা';

  const dateInput = document.getElementById('cash-expense-date-input') as HTMLInputElement | null;
  if (dateInput) dateInput.value = currentCashCustomDate.trim() || getFormattedToday();

  const amountInput = document.getElementById('cash-expense-amount-input') as HTMLInputElement | null;
  if (amountInput) amountInput.value = '';

  const descInput = document.getElementById('cash-expense-desc-input') as HTMLInputElement | null;
  if (descInput) descInput.value = '';

  const noteInput = document.getElementById('cash-expense-note-input') as HTMLInputElement | null;
  if (noteInput) noteInput.value = '';

  handleExpenseTypeSelectChange(targetType);
  modal.classList.add('active');
}

/**
 * Open Modal: Edit Cash Expense
 */
export function openEditCashExpenseModal(expenseId: string): void {
  if (!storageService.canPerformAction('cash', 'edit')) {
    showToast('খরচ এন্ট্রি সম্পাদনার অনুমতি নেই।', 'warning');
    return;
  }
  const expenses = storageService.getCashExpenses();
  const target = expenses.find((e) => e.id === expenseId);
  if (!target) return;

  editingExpenseId = expenseId;
  const modal = document.getElementById('modal-cash-expense');
  if (!modal) return;

  const detectedType = target.expenseType || getExpenseCategoryType(target);

  const titleEl = document.getElementById('modal-cash-expense-title');
  if (titleEl) {
    if (detectedType === 'howlad') titleEl.textContent = 'হাওলাত এন্ট্রি সংশোধন করুন';
    else if (detectedType === 'chalan_payment') titleEl.textContent = 'চালান পেমেন্ট সংশোধন করুন';
    else titleEl.textContent = 'খরচ এন্ট্রি সংশোধন করুন';
  }

  const typeSelect = document.getElementById('cash-expense-type-select') as HTMLSelectElement | null;
  if (typeSelect) typeSelect.value = detectedType;

  const catSelect = document.getElementById('cash-expense-cat-select') as HTMLSelectElement | null;
  if (catSelect) catSelect.value = target.category || 'নাস্তা ও চা';

  const dateInput = document.getElementById('cash-expense-date-input') as HTMLInputElement | null;
  if (dateInput) dateInput.value = toDisplayDate(target.date, true) || target.date;

  const amountInput = document.getElementById('cash-expense-amount-input') as HTMLInputElement | null;
  if (amountInput) amountInput.value = toBengaliNumber(target.amount);

  const descInput = document.getElementById('cash-expense-desc-input') as HTMLInputElement | null;
  if (descInput) descInput.value = target.description;

  const noteInput = document.getElementById('cash-expense-note-input') as HTMLInputElement | null;
  if (noteInput) noteInput.value = target.note || '';

  handleExpenseTypeSelectChange(detectedType);
  modal.classList.add('active');
}

export function closeCashExpenseModal(): void {
  const modal = document.getElementById('modal-cash-expense');
  if (modal) modal.classList.remove('active');
  editingExpenseId = null;
}

export function confirmSaveCashExpense(): void {
  if (!storageService.canPerformAction('cash', editingExpenseId ? 'edit' : 'create')) {
    showToast('খরচ এন্ট্রি সংরক্ষণের অনুমতি নেই।', 'warning');
    closeCashExpenseModal();
    return;
  }
  const typeSelect = document.getElementById('cash-expense-type-select') as HTMLSelectElement | null;
  const catSelect = document.getElementById('cash-expense-cat-select') as HTMLSelectElement | null;
  const dateInput = document.getElementById('cash-expense-date-input') as HTMLInputElement | null;
  const amountInput = document.getElementById('cash-expense-amount-input') as HTMLInputElement | null;
  const descInput = document.getElementById('cash-expense-desc-input') as HTMLInputElement | null;
  const noteInput = document.getElementById('cash-expense-note-input') as HTMLInputElement | null;

  const rawAmount = parseBengaliOrEnglishNumber(amountInput?.value);
  const amount = typeof rawAmount === 'number' ? rawAmount : 0;
  if (amount <= 0) {
    showToast('অনুগ্রহ করে বৈধ খরচের টাকার পরিমাণ লিখুন', 'error');
    return;
  }

  const expenseType = (typeSelect?.value as 'daily' | 'howlad' | 'chalan_payment') || 'daily';
  let category = 'দৈনিক খরচ';
  if (expenseType === 'howlad') category = 'হাওলাত';
  else if (expenseType === 'chalan_payment') category = 'চালান পেমেন্ট';
  else category = (catSelect?.value || 'দৈনিক খরচ').trim();

  const date = toDisplayDate((dateInput?.value || '').trim() || getFormattedToday());
  const description = (descInput?.value || category).trim();
  const note = (noteInput?.value || '').trim();

  if (editingExpenseId) {
    storageService.updateCashExpense(editingExpenseId, {
      category,
      date,
      amount,
      description,
      expenseType,
      note,
      chalanRef: expenseType === 'chalan_payment' ? description : undefined
    });
    showToast('খরচের এন্ট্রি সফলভাবে আপডেট হয়েছে', 'success');
  } else {
    storageService.addCashExpense({
      category,
      date,
      amount,
      description,
      expenseType,
      note,
      chalanRef: expenseType === 'chalan_payment' ? description : undefined
    });
    showToast('নতুন এন্ট্রি সফলভাবে যোগ হয়েছে', 'success');
  }

  closeCashExpenseModal();
  renderCashKhataView();
}

/**
 * Delete Cash Expense
 */
export function openDeleteCashExpenseModal(expenseId: string): void {
  if (!storageService.canPerformAction('cash', 'delete')) {
    showToast('খরচ এন্ট্রি মোছার অনুমতি নেই।', 'warning');
    return;
  }
  pendingDeleteExpenseId = expenseId;
  const modal = document.getElementById('modal-cash-delete-confirm');
  if (!modal) return;
  const textEl = document.getElementById('cash-delete-confirm-text');
  if (textEl) textEl.textContent = 'আপনি কি এই খরচের এন্ট্রিটি মুছে ফেলতে চান?';
  modal.classList.add('active');
}

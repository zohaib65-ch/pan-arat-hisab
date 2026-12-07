/**
 * Cash Khata (ক্যাশ খাতা) Manager
 * Manages daily cash collection receipts from wholesalers and daily shop expenses.
 * Provides a single primary button "সব জমা বাকি হিসাবে পাঠান" to transfer eligible
 * actual received payments to wholesalers' Due ledgers, strictly keeping expenses
 * isolated within internal cash flow.
 */

import { icon } from '@/src/lib/icons';
import { storageService } from '../../services/storage/storageService';
import {
  toBengaliNumber,
  englishToBengaliDigits,
  bengaliToEnglishDigits,
  getFormattedBengaliDate,
  parseBengaliOrEnglishNumber,
  getFormattedToday,
  escapeHtml,
  toDisplayDate,
  toCanonicalDateKey,
  parseDateStringToDate
} from '../../utils/bengali';
import { showToast } from '../baki/bakiManager';
import type { CashKhataReceipt, CashKhataExpense } from '../../types/index';

type CashDateMode = 'today' | 'month' | 'custom' | 'all';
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

/**
 * Main render function for Cash Khata View
 */
export function renderCashKhataView(): void {
  const container = document.getElementById('view-cash');
  if (!container) return;

  const allReceipts = storageService.getCashReceipts();
  const allExpenses = storageService.getCashExpenses();

  const filteredReceipts = filterByCurrentMode(allReceipts);
  const filteredExpenses = filterByCurrentMode(allExpenses);

  // Single-pass live filtered summary for receipts
  let totalReceived = 0;
  let receivedCount = 0;
  let totalPending = 0;
  let pendingCount = 0;
  const eligibleTransfers: CashKhataReceipt[] = [];

  for (let i = 0; i < filteredReceipts.length; i++) {
    const r = filteredReceipts[i];
    const amt = Number(r.amount) || 0;
    if (r.status === 'received') {
      receivedCount++;
      totalReceived += amt;
      if (!r.isTransferredToDue && amt > 0) {
        eligibleTransfers.push(r);
      }
    } else if (r.status === 'pending') {
      pendingCount++;
      totalPending += amt;
    }
  }

  // Single-pass partition & summation for filtered expenses
  const dailyExpenses: CashKhataExpense[] = [];
  const howladExpenses: CashKhataExpense[] = [];
  const chalanExpenses: CashKhataExpense[] = [];
  let dailyTotal = 0;
  let howladTotal = 0;
  let chalanTotal = 0;

  for (let i = 0; i < filteredExpenses.length; i++) {
    const e = filteredExpenses[i];
    const amt = Number(e.amount) || 0;
    const catType = getExpenseCategoryType(e);
    if (catType === 'howlad') {
      howladExpenses.push(e);
      howladTotal += amt;
    } else if (catType === 'chalan_payment') {
      chalanExpenses.push(e);
      chalanTotal += amt;
    } else {
      dailyExpenses.push(e);
      dailyTotal += amt;
    }
  }

  const totalExpense = Math.round((dailyTotal + howladTotal + chalanTotal) * 100) / 100;
  const netCash = Math.round((totalReceived - totalExpense) * 100) / 100;

  // Filter expenses according to selected division sub-tab
  const displayedExpenses =
    currentExpenseTab === 'daily'
      ? dailyExpenses
      : currentExpenseTab === 'howlad'
      ? howladExpenses
      : currentExpenseTab === 'chalan_payment'
      ? chalanExpenses
      : filteredExpenses;

  // Single-pass cumulative all-time totals
  let allTimeReceived = 0;
  for (let i = 0; i < allReceipts.length; i++) {
    const r = allReceipts[i];
    if (r.status === 'received') {
      allTimeReceived += Number(r.amount) || 0;
    }
  }
  let allTimeExpense = 0;
  for (let i = 0; i < allExpenses.length; i++) {
    allTimeExpense += Number(allExpenses[i].amount) || 0;
  }
  const cumulativeBalance = Math.round((allTimeReceived - allTimeExpense) * 100) / 100;

  const hasEligibleTransfers = eligibleTransfers.length > 0;
  const visibleReceipts = filteredReceipts.slice(0, cashReceiptLimit);
  const remainingReceipts = filteredReceipts.length - visibleReceipts.length;
  const visibleExpenses = displayedExpenses.slice(0, cashExpenseLimit);
  const remainingExpenses = displayedExpenses.length - visibleExpenses.length;

  container.innerHTML = `
    <div class="cash-screen-content" style="max-width: 1400px; margin: 0 auto; padding-bottom: 40px;">
      <!-- Page Header -->
      <header class="section-header gap-3 flex flex-col mb-4 sm:flex-row sm:justify-between sm:items-center" style="margin-bottom: 16px; background: #ffffff; padding: 14px 20px; border-radius: 8px; border: 1.5px solid #86efac; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
        <div class="section-title-wrap">
          <div style="display: flex; align-items: center; gap: 8px;">
            <span style="font-size: 24px;">${icon('banknote')}</span>
            <div>
              <h2 class="section-title text-[20px] font-extrabold text-[#0f172a]" style="margin: 0; font-size: 22px; font-weight: 800; color: #14532d;">
                ক্যাশ খাতা (দৈনিক নগদ লেনদেন)
              </h2>
              <div style="font-size: 13px; font-weight: 700; color: #15803d; margin-top: 3px;">
                ${escapeHtml(storageService.getFormattedArotBannerLine())}
              </div>
              <p style="margin: 2px 0 0 0; font-size: 13px; color: #475569; font-weight: 600;">
                পাইকারের নগদ জমা আদায় ও আড়তের অভ্যন্তরীণ খরচের সম্পূর্ণ হিসাব খাতা
              </p>
            </div>
          </div>
        </div>
        <div class="section-actions gap-2.5 flex flex-wrap items-center" style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
          <button
            type="button"
            class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
            onclick="openAddCashExpenseModal()"
            style="background: #fff1f2; border: 1.5px solid #fecdd3; color: #be123c; font-weight: 700; font-size: 13.5px;"
          >
            <span>- নতুন খরচ যোগ করুন</span>
          </button>
          <button
            type="button"
            class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
            onclick="openAddCashReceiptModal()"
            style="background: #f0fdf4; border: 1.5px solid #86efac; color: #166534; font-weight: 700; font-size: 13.5px;"
          >
            <span>+ নতুন জমা এন্ট্রি</span>
          </button>
          <button
            type="button"
            class="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]"
            id="btn-transfer-cash-to-due"
            onclick="handleTransferAllCashReceiptsToDue()"
            style="background-color: #15803d; border-color: #14532d; font-weight: 800; font-size: 14px; padding: 8px 18px; box-shadow: 0 2px 6px rgba(21,128,61,0.25);"
            title="নির্বাচিত তারিখের সকল আদায়কৃত নগদ জমা পাইকারদের বাকি লেজারে পাঠান"
          >
            <span>সব জমা বাকি হিসাবে পাঠান</span>
          </button>
        </div>
      </header>

      <!-- Top 3 Live Summary Cards -->
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px; margin-bottom: 16px;">
        <!-- Card 1: Total Received -->
        <div style="background: #ffffff; border: 2px solid #86efac; border-radius: 8px; padding: 16px 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.03);">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
            <span style="font-size: 14px; font-weight: 700; color: #166534;">মোট টাকা পাওয়া গেছে</span>
            <span style="background: #dcfce7; color: #15803d; font-size: 12px; font-weight: 800; padding: 2px 8px; border-radius: 12px;">
              ${toBengaliNumber(receivedCount)} টি জমা
            </span>
          </div>
          <div style="font-size: 26px; font-weight: 800; color: #15803d; line-height: 1.2;">
            ৳ ${toBengaliNumber(totalReceived.toLocaleString('en-US'))}
          </div>
          ${
            totalPending > 0
              ? `<div style="margin-top: 6px; font-size: 12px; font-weight: 600; color: #d97706;">
                  অপেক্ষমাণ জমা: ৳ ${toBengaliNumber(totalPending.toLocaleString('en-US'))} (${toBengaliNumber(
                  pendingCount
                )} টি)
                </div>`
              : `<div style="margin-top: 6px; font-size: 12px; font-weight: 600; color: #64748b;">
                  সকল জমা সফলভাবে আদায়কৃত
                </div>`
          }
        </div>

        <!-- Card 2: Total Expenses -->
        <div style="background: #ffffff; border: 2px solid #fecdd3; border-radius: 8px; padding: 16px 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.03);">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
            <span style="font-size: 14px; font-weight: 700; color: #9f1239;">মোট খরচ হয়েছে</span>
            <span style="background: #ffe4e6; color: #be123c; font-size: 12px; font-weight: 800; padding: 2px 8px; border-radius: 12px;">
              ${toBengaliNumber(filteredExpenses.length)} টি খাত
            </span>
          </div>
          <div style="font-size: 26px; font-weight: 800; color: #be123c; line-height: 1.2;">
            ৳ ${toBengaliNumber(totalExpense.toLocaleString('en-US'))}
          </div>
          <div style="margin-top: 6px; font-size: 12px; font-weight: 600; color: #64748b;">
            আড়তের অভ্যন্তরীণ দৈনিক পরিচালনা ব্যয়
          </div>
        </div>

        <!-- Card 3: Net Cash Balance in Hand -->
        <div style="background: ${
          netCash >= 0 ? '#f0fdf4' : '#fef2f2'
        }; border: 2px solid ${netCash >= 0 ? '#22c55e' : '#ef4444'}; border-radius: 8px; padding: 16px 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.03);">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
            <span style="font-size: 14px; font-weight: 800; color: ${netCash >= 0 ? '#14532d' : '#991b1b'};">
              অবশিষ্ট ক্যাশ (= পাওয়া গেছে − খরচ)
            </span>
            <span style="background: ${netCash >= 0 ? '#15803d' : '#b91c1c'}; color: #ffffff; font-size: 11.5px; font-weight: 800; padding: 2px 8px; border-radius: 12px;">
              ${netCash >= 0 ? 'ক্যাশ উদ্বৃত্ত' : 'ক্যাশ ঘাটতি'}
            </span>
          </div>
          <div style="font-size: 28px; font-weight: 800; color: ${
            netCash >= 0 ? '#14532d' : '#b91c1c'
          }; line-height: 1.2;">
            ৳ ${toBengaliNumber(Math.abs(netCash).toLocaleString('en-US'))} ${netCash < 0 ? '(ঘাটতি)' : ''}
          </div>
          <div style="margin-top: 6px; font-size: 12.5px; font-weight: 700; color: #166534;">
            সার্বক্ষণিক মোট অবশিষ্ট ক্যাশ: <strong>৳ ${toBengaliNumber(cumulativeBalance.toLocaleString('en-US'))}</strong>
          </div>
        </div>
      </div>

      <!-- Filter Toolbar -->
      <div style="background: #ffffff; border: 1.5px solid #cbd5e1; border-radius: 8px; padding: 12px 18px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;">
        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
          <span style="font-size: 13.5px; font-weight: 700; color: #334155;">ফিল্টার:</span>
          <button
            type="button"
            class="btn ${currentCashDateMode === 'today' ? 'btn-primary bg-[#166534] text-[#ffffff] [border:1px_solid_#14532d] [&&]:border-[#14532d] [&&]:font-bold hover:bg-[#14532d] hover:border-[#14532d]' : 'btn-secondary bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] hover:bg-[#f8fafc] [&&]:hover:border-[#94a3b8]'} btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10"
            onclick="setCashDateFilterMode('today')"
            style="${currentCashDateMode === 'today' ? 'background: #15803d; border-color: #14532d;' : ''}"
          >
            আজকের হিসাব
          </button>
          <button
            type="button"
            class="btn ${currentCashDateMode === 'month' ? 'btn-primary bg-[#166534] text-[#ffffff] [border:1px_solid_#14532d] [&&]:border-[#14532d] [&&]:font-bold hover:bg-[#14532d] hover:border-[#14532d]' : 'btn-secondary bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] hover:bg-[#f8fafc] [&&]:hover:border-[#94a3b8]'} btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10"
            onclick="setCashDateFilterMode('month')"
            style="${currentCashDateMode === 'month' ? 'background: #15803d; border-color: #14532d;' : ''}"
          >
            চলতি মাসের হিসাব
          </button>
          <button
            type="button"
            class="btn ${currentCashDateMode === 'all' ? 'btn-primary bg-[#166534] text-[#ffffff] [border:1px_solid_#14532d] [&&]:border-[#14532d] [&&]:font-bold hover:bg-[#14532d] hover:border-[#14532d]' : 'btn-secondary bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] hover:bg-[#f8fafc] [&&]:hover:border-[#94a3b8]'} btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10"
            onclick="setCashDateFilterMode('all')"
            style="${currentCashDateMode === 'all' ? 'background: #15803d; border-color: #14532d;' : ''}"
          >
            সারাজীবনের হিসাব
          </button>
        </div>

        <!-- Custom Date input -->
        <div style="display: flex; align-items: center; gap: 8px;">
          <span style="font-size: 13px; font-weight: 700; color: #475569;">নির্দিষ্ট তারিখ:</span>
          <input
            type="text"
            id="cash-custom-date-input"
            class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
            value="${escapeHtml(currentCashCustomDate)}"
            placeholder="যেমন: ০১ জানুয়ারি ২০২৬"
            style="width: 170px; height: 32px; font-size: 13px; font-weight: 700; padding: 3px 8px;"
            onchange="handleCashCustomDateChange(this.value)"
          />
          <button
            type="button"
            class="btn btn-secondary btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
            onclick="applyCashCustomDate()"
            style="font-weight: 700; color: #166534; border-color: #86efac;"
          >
            খুঁজুন
          </button>
        </div>
      </div>

      <!-- Main Dual Tables: Part A & Part B -->
      <div style="display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 20px; align-items: start;">
        <!-- PART A: পাইকারের জমা (নগদ আদায়) -->
        <div style="background: #ffffff; border: 1.5px solid #86efac; border-radius: 8px; padding: 16px 18px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; border-bottom: 1.5px solid #dcfce7; padding-bottom: 8px;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="font-size: 18px;">${icon('inbox')}</span>
              <div>
                <h3 style="margin: 0; font-size: 16.5px; font-weight: 800; color: #14532d;">
                  পার্ট ক: পাইকারের জমা (নগদ আদায়)
                </h3>
                <span style="font-size: 12px; color: #64748b; font-weight: 600;">
                  পাইকারদের থেকে নগদ গ্রহণকৃত টাকার হিসাব
                </span>
              </div>
            </div>
            <button
              type="button"
              class="btn btn-secondary btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
              onclick="openAddCashReceiptModal()"
              style="background: #f0fdf4; border: 1px solid #86efac; color: #166534; font-weight: 700;"
            >
              + নতুন জমা
            </button>
          </div>

          <div class="table-wrapper w-full max-w-full overflow-y-visible [-webkit-overflow-scrolling:touch] block overflow-x-auto!" style="overflow-x: auto; max-height: 520px; overflow-y: auto;">
            <table class="cust-table w-full border-collapse text-left text-[13px] [&_th]:py-1.75 [&_th]:px-1.25 [&_th]:bg-[#f8fafc] [&_th]:text-[#14532d] [&_th]:font-extrabold [&_th]:text-[13.5px] [&_th]:[border-bottom:1.5px_solid_#cbd5e1] [&_th]:whitespace-nowrap [&_th]:leading-[1.35] [&_th]:align-middle! [&&_td]:p-1 [&&_td]:[border-bottom:1px_solid_#f1f5f9] [&_td]:align-middle [&_tr:hover_td]:bg-[#fafbfc]" style="width: 100%; border-collapse: collapse;">
              <thead>
                <tr style="background: #f0fdf4; color: #166534;">
                  <th style="width: 38px; text-align: center;">ক্রঃ</th>
                  <th style="width: 100px; text-align: left;">তারিখ</th>
                  <th style="text-align: left;">পাইকার (কোড)</th>
                  <th style="width: 95px; text-align: right;">টাকা (৳)</th>
                  <th style="width: 80px; text-align: center;">স্ট্যাটাস</th>
                  <th style="width: 90px; text-align: center;">বাকি লেজার</th>
                  <th style="width: 70px; text-align: center;">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody>
                ${
                  filteredReceipts.length === 0
                    ? `<tr><td colspan="7" style="text-align: center; color: #94a3b8; padding: 24px; font-weight: 600;">এই তারিখে কোনো পাইকারের জমা এন্ট্রি পাওয়া যায়নি</td></tr>`
                    : visibleReceipts
                        .map((r, idx) => {
                          const isReceived = r.status === 'received';
                          return `
                        <tr style="border-bottom: 1px solid #f1f5f9;">
                          <td style="text-align: center; font-weight: 700; color: #475569;">
                            ${toBengaliNumber(idx + 1)}
                          </td>
                          <td style="font-size: 12.5px; font-weight: 600; color: #0f172a; white-space: nowrap;">
                            ${escapeHtml(toBengaliNumber(r.date))}
                          </td>
                          <td>
                            <div style="font-weight: 800; color: #0f172a; font-size: 13.5px;">
                              ${escapeHtml(r.customerName)}
                            </div>
                            <div style="font-size: 11px; color: #64748b; font-weight: 700;">
                              কোড: ${toBengaliNumber(r.customerCode)} • ${escapeHtml(r.description || 'নগদ আদায়')}
                            </div>
                          </td>
                          <td style="text-align: right; font-size: 14.5px; font-weight: 800; color: #15803d; white-space: nowrap;">
                            ৳ ${toBengaliNumber(r.amount.toLocaleString('en-US'))}
                          </td>
                          <td style="text-align: center;">
                            <button
                              type="button"
                              onclick="toggleCashReceiptStatus('${r.id}')"
                              style="border: none; cursor: pointer; border-radius: 4px; padding: 2px 6px; font-size: 11px; font-weight: 700; background: ${
                                isReceived ? '#dcfce7' : '#fef3c7'
                              }; color: ${isReceived ? '#15803d' : '#b45309'};"
                              title="ক্লিক করে স্ট্যাটাস পরিবর্তন করুন"
                            >
                              ${isReceived ? '' + icon('check') + ' আদায়কৃত' : '' + icon('hourglass') + ' অপেক্ষমাণ'}
                            </button>
                          </td>
                          <td style="text-align: center;">
                            ${
                              r.isTransferredToDue
                                ? `<span style="font-size: 11px; font-weight: 700; color: #166534; background: #eefdf2; padding: 2px 6px; border-radius: 4px; border: 1px solid #86efac;" title="বাকি লেজারে যোগ হয়েছে">${icon('check')} পাঠানো হয়েছে</span>`
                                : `<span style="font-size: 11px; font-weight: 700; color: #d97706; background: #fffbeb; padding: 2px 6px; border-radius: 4px; border: 1px solid #fde68a;" title="বাকি লেজারে এখনো পাঠানো হয়নি">অপেক্ষমাণ</span>`
                            }
                          </td>
                          <td style="text-align: center; white-space: nowrap;">
<div style="display: inline-flex; align-items: center; gap: 6px;">
                            <button
                              type="button"
                              class="btn-row-action"
                              onclick="openEditCashReceiptModal('${r.id}')"
                              style="border: none; background: transparent; cursor: pointer; color: #166534; font-size: 13px; padding: 2px 4px;"
                              title="সম্পাদনা"
                            >
                              ${icon('pencil')}
                            </button>
                            <button
                              type="button"
                              class="btn-row-action"
                              onclick="openDeleteCashReceiptModal('${r.id}')"
                              style="border: none; background: transparent; cursor: pointer; color: #ef4444; font-size: 13px; padding: 2px 4px;"
                              title="মুছে ফেলুন"
                            >
                              ${icon('trash')}
                            </button>
</div>
                          </td>
                        </tr>
                      `;
                        })
                        .join('')
                }
              </tbody>
            </table>
            ${
              remainingReceipts > 0
                ? `<div style="padding: 10px; text-align: center; background: #f8fafc; border-top: 1px solid #e2e8f0;">
                    <button
                      type="button"
                      class="btn btn-secondary btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
                      onclick="window.loadMoreCashReceipts ? window.loadMoreCashReceipts() : null"
                      style="font-weight: 700; color: #166534; background: #f0fdf4; border-color: #86efac; padding: 5px 16px;"
                    >
                      আরও ${toBengaliNumber(remainingReceipts)}টি জমা দেখুন (${toBengaliNumber(visibleReceipts.length)}/${toBengaliNumber(filteredReceipts.length)})
                    </button>
                  </div>`
                : ''
            }
          </div>
          <div style="margin-top: 10px; display: flex; justify-content: space-between; align-items: center; border-top: 1.5px solid #dcfce7; padding-top: 8px;">
            <span style="font-size: 13px; font-weight: 700; color: #166534;">
              মোট আদায়: <strong>৳ ${toBengaliNumber(totalReceived.toLocaleString('en-US'))}</strong>
            </span>
            ${
              hasEligibleTransfers
                ? `<span style="font-size: 12px; font-weight: 700; color: #15803d; background: #dcfce7; padding: 3px 8px; border-radius: 4px;">
                    ${toBengaliNumber(eligibleTransfers.length)} টি জমা বাকি লেজারে পাঠানোর জন্য প্রস্তুত
                  </span>`
                : `<span style="font-size: 12px; font-weight: 600; color: #64748b;">
                    সব আদায়কৃত জমা ইতিমধ্যে বাকি লেজারে হালনাগাদ রয়েছে
                  </span>`
            }
          </div>
        </div>

        <!-- PART B: দৈনিক আড়ত খরচ ও লেনদেন (৩টি বিভাগ) -->
        <div style="background: #ffffff; border: 1.5px solid #fecdd3; border-radius: 8px; padding: 16px 18px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
          <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px; border-bottom: 1.5px solid #ffe4e6; padding-bottom: 8px; flex-wrap: wrap; gap: 8px;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="font-size: 18px;">${icon('upload')}</span>
              <div>
                <h3 style="margin: 0; font-size: 16.5px; font-weight: 800; color: #9f1239;">
                  পার্ট খ: দৈনিক আড়ত খরচ (৩টি বিভাগ)
                </h3>
                <span style="font-size: 11.5px; color: #64748b; font-weight: 600;">
                  ১. দৈনিক খরচ • ২. হাওলাত • ৩. চালান পেমেন্ট
                </span>
              </div>
            </div>
            <div style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap;">
              <button
                type="button"
                class="btn btn-secondary btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
                onclick="openAddCashExpenseModal('daily')"
                style="background: #fff1f2; border: 1px solid #fecdd3; color: #be123c; font-weight: 700; font-size: 12px;"
              >
                + দৈনিক খরচ
              </button>
              <button
                type="button"
                class="btn btn-secondary btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
                onclick="openAddCashExpenseModal('howlad')"
                style="background: #fffbeb; border: 1px solid #fde68a; color: #b45309; font-weight: 700; font-size: 12px;"
              >
                + হাওলাত
              </button>
              <button
                type="button"
                class="btn btn-secondary btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
                onclick="openAddCashExpenseModal('chalan_payment')"
                style="background: #faf5ff; border: 1px solid #e9d5ff; color: #6b21a8; font-weight: 700; font-size: 12px;"
              >
                + চালান পেমেন্ট
              </button>
            </div>
          </div>

          <!-- Department Sub-Tabs -->
          <div style="display: flex; gap: 6px; margin-bottom: 10px; flex-wrap: wrap;">
            <button
              type="button"
              onclick="setExpenseTab('all')"
              style="padding: 4px 10px; font-size: 12px; font-weight: 700; border-radius: 4px; border: 1px solid #fca5a5; cursor: pointer; background: ${
                currentExpenseTab === 'all' ? '#9f1239' : '#ffffff'
              }; color: ${currentExpenseTab === 'all' ? '#ffffff' : '#9f1239'};"
            >
              সকল খরচ (${toBengaliNumber(filteredExpenses.length)})
            </button>
            <button
              type="button"
              onclick="setExpenseTab('daily')"
              style="padding: 4px 10px; font-size: 12px; font-weight: 700; border-radius: 4px; border: 1px solid #fca5a5; cursor: pointer; background: ${
                currentExpenseTab === 'daily' ? '#be123c' : '#ffffff'
              }; color: ${currentExpenseTab === 'daily' ? '#ffffff' : '#be123c'};"
            >
              ১. দৈনিক খরচ (৳ ${toBengaliNumber(dailyTotal.toLocaleString('en-US'))})
            </button>
            <button
              type="button"
              onclick="setExpenseTab('howlad')"
              style="padding: 4px 10px; font-size: 12px; font-weight: 700; border-radius: 4px; border: 1px solid #fde68a; cursor: pointer; background: ${
                currentExpenseTab === 'howlad' ? '#b45309' : '#ffffff'
              }; color: ${currentExpenseTab === 'howlad' ? '#ffffff' : '#b45309'};"
            >
              ২. হাওলাত (৳ ${toBengaliNumber(howladTotal.toLocaleString('en-US'))})
            </button>
            <button
              type="button"
              onclick="setExpenseTab('chalan_payment')"
              style="padding: 4px 10px; font-size: 12px; font-weight: 700; border-radius: 4px; border: 1px solid #e9d5ff; cursor: pointer; background: ${
                currentExpenseTab === 'chalan_payment' ? '#6b21a8' : '#ffffff'
              }; color: ${currentExpenseTab === 'chalan_payment' ? '#ffffff' : '#6b21a8'};"
            >
              ৩. চালান পেমেন্ট (৳ ${toBengaliNumber(chalanTotal.toLocaleString('en-US'))})
            </button>
          </div>

          <div class="table-wrapper w-full max-w-full overflow-y-visible [-webkit-overflow-scrolling:touch] block overflow-x-auto!" style="overflow-x: auto; max-height: 480px; overflow-y: auto;">
            <table class="cust-table w-full border-collapse text-left text-[13px] [&_th]:py-1.75 [&_th]:px-1.25 [&_th]:bg-[#f8fafc] [&_th]:text-[#14532d] [&_th]:font-extrabold [&_th]:text-[13.5px] [&_th]:[border-bottom:1.5px_solid_#cbd5e1] [&_th]:whitespace-nowrap [&_th]:leading-[1.35] [&_th]:align-middle! [&&_td]:p-1 [&&_td]:[border-bottom:1px_solid_#f1f5f9] [&_td]:align-middle [&_tr:hover_td]:bg-[#fafbfc]" style="width: 100%; border-collapse: collapse;">
              <thead>
                <tr style="background: #fff1f2; color: #9f1239;">
                  <th style="width: 36px; text-align: center;">ক্রঃ</th>
                  <th style="width: 85px; text-align: left;">তারিখ</th>
                  <th style="width: 110px; text-align: left;">বিভাগ ও খাত</th>
                  <th style="text-align: left;">বিবরণ / নোট</th>
                  <th style="width: 85px; text-align: right;">টাকা (৳)</th>
                  <th style="width: 55px; text-align: center;">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody>
                ${
                  displayedExpenses.length === 0
                    ? `<tr><td colspan="6" style="text-align: center; color: #94a3b8; padding: 24px; font-weight: 600;">কোনো খরচের এন্ট্রি পাওয়া যায়নি</td></tr>`
                    : visibleExpenses
                        .map((e, idx) => {
                          const expType = getExpenseCategoryType(e);
                          let typeBadgeHtml = '';
                          if (expType === 'howlad') {
                            typeBadgeHtml = `<span style="font-size: 11px; font-weight: 800; background: #fef3c7; color: #92400e; padding: 2px 6px; border-radius: 4px; border: 1px solid #fde68a;">হাওলাত</span>`;
                          } else if (expType === 'chalan_payment') {
                            typeBadgeHtml = `<span style="font-size: 11px; font-weight: 800; background: #f3e8ff; color: #6b21a8; padding: 2px 6px; border-radius: 4px; border: 1px solid #d8b4fe;">চালান পেমেন্ট</span>`;
                          } else {
                            typeBadgeHtml = `<span style="font-size: 11px; font-weight: 800; background: #ffe4e6; color: #9f1239; padding: 2px 6px; border-radius: 4px; border: 1px solid #fecdd3;">${escapeHtml(
                              e.category
                            )}</span>`;
                          }

                          return `
                        <tr style="border-bottom: 1px solid #f1f5f9;">
                          <td style="text-align: center; font-weight: 700; color: #475569;">
                            ${toBengaliNumber(idx + 1)}
                          </td>
                          <td style="font-size: 12px; font-weight: 600; color: #0f172a; white-space: nowrap;">
                            ${escapeHtml(toDisplayDate(e.date, true))}
                          </td>
                          <td>
                            ${typeBadgeHtml}
                          </td>
                          <td style="font-size: 12.5px; font-weight: 600; color: #0f172a;">
                            ${escapeHtml(e.description || e.category)}
                            ${e.note ? `<div style="font-size: 11px; color: #64748b; font-style: italic;">নোট: ${escapeHtml(e.note)}</div>` : ''}
                            <div style="font-size: 10.5px; color: #94a3b8;">দ্বারা: ${escapeHtml(
                              e.recordedBy || 'মননা'
                            )}</div>
                          </td>
                          <td style="text-align: right; font-size: 14.5px; font-weight: 800; color: #be123c; white-space: nowrap;">
                            ৳ ${toBengaliNumber(e.amount.toLocaleString('en-US'))}
                          </td>
                          <td style="text-align: center; white-space: nowrap;">
<div style="display: inline-flex; align-items: center; gap: 6px;">
                            <button
                              type="button"
                              class="btn-row-action"
                              onclick="openEditCashExpenseModal('${e.id}')"
                              style="border: none; background: transparent; cursor: pointer; color: #166534; font-size: 13px; padding: 2px 4px;"
                              title="সম্পাদনা"
                            >
                              ${icon('pencil')}
                            </button>
                            <button
                              type="button"
                              class="btn-row-action"
                              onclick="openDeleteCashExpenseModal('${e.id}')"
                              style="border: none; background: transparent; cursor: pointer; color: #ef4444; font-size: 13px; padding: 2px 4px;"
                              title="মুছে ফেলুন"
                            >
                              ${icon('trash')}
                            </button>
</div>
                          </td>
                        </tr>
                      `;
                        })
                        .join('')
                }
              </tbody>
            </table>
            ${
              remainingExpenses > 0
                ? `<div style="padding: 10px; text-align: center; background: #fff8f8; border-top: 1px solid #fecdd3;">
                    <button
                      type="button"
                      class="btn btn-secondary btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
                      onclick="window.loadMoreCashExpenses ? window.loadMoreCashExpenses() : null"
                      style="font-weight: 700; color: #9f1239; background: #fff1f2; border-color: #fecdd3; padding: 5px 16px;"
                    >
                      আরও ${toBengaliNumber(remainingExpenses)}টি খরচ দেখুন (${toBengaliNumber(visibleExpenses.length)}/${toBengaliNumber(displayedExpenses.length)})
                    </button>
                  </div>`
                : ''
            }
          </div>

          <!-- 3 Separate Department Sub-totals Box -->
          <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-top: 10px; padding: 8px 10px; background: #fff1f2; border: 1px solid #fecdd3; border-radius: 6px; font-size: 12px; font-weight: 700;">
            <div>১. দৈনিক খরচ: <strong style="color: #9f1239;">৳ ${toBengaliNumber(dailyTotal.toLocaleString('en-US'))}</strong></div>
            <div>২. হাওলাত: <strong style="color: #b45309;">৳ ${toBengaliNumber(howladTotal.toLocaleString('en-US'))}</strong></div>
            <div>৩. চালান পেমেন্ট: <strong style="color: #6b21a8;">৳ ${toBengaliNumber(chalanTotal.toLocaleString('en-US'))}</strong></div>
          </div>

          <div style="margin-top: 8px; display: flex; justify-content: flex-end; align-items: center; border-top: 1.5px solid #ffe4e6; padding-top: 8px;">
            <span style="font-size: 13.5px; font-weight: 800; color: #9f1239;">
              সর্বমোট খরচ (= ১ + ২ + ৩): <strong>৳ ${toBengaliNumber(totalExpense.toLocaleString('en-US'))}</strong>
            </span>
          </div>
        </div>
      </div>
    </div>
  `;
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

// Active selected customer in Cash Receipt Modal
let activeReceiptCustomerId: string | null = null;

/**
 * Handle wholesaler search in Cash Receipt Modal
 * Supports Bengali & English digits for codes, customer names, addresses, and mobile numbers
 */
export function handleCashReceiptCustSearch(keyword: string): void {
  const resultsContainer = document.getElementById('cash-receipt-cust-results');
  if (!resultsContainer) return;

  const q = (keyword || '').trim().toLowerCase();
  const customers = storageService.getCustomers();

  if (!q) {
    resultsContainer.style.display = 'none';
    resultsContainer.innerHTML = '';
    return;
  }

  const qEng = bengaliToEnglishDigits(q);
  const qBeng = englishToBengaliDigits(q);
  const qStripped = qEng.replace(/^c[-_]?/i, '').replace(/^0+/, '');

  const matches = customers.filter((c) => {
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

  if (matches.length === 0) {
    resultsContainer.innerHTML = `
      <div style="padding: 10px; font-size: 13px; color: #94a3b8; text-align: center;">
        কোনো পাইকার পাওয়া যায়নি ("${escapeHtml(keyword)}")
      </div>
    `;
    resultsContainer.style.display = 'block';
    return;
  }

  resultsContainer.innerHTML = matches
    .slice(0, 15)
    .map(
      (c) => `
      <div
        onclick="selectCashReceiptCustomer('${c.customerId}')"
        style="
          padding: 8px 10px;
          border-bottom: 1px solid #f1f5f9;
          cursor: pointer;
          display: flex;
          justify-content: space-between;
          align-items: center;
          transition: background 0.15s;
        "
        onmouseover="this.style.background='#f0fdf4'"
        onmouseout="this.style.background='transparent'"
      >
        <div>
          <div style="font-weight: 700; font-size: 13.5px; color: #0f172a;">
            ${escapeHtml(c.name)}
          </div>
          <div style="font-size: 11.5px; color: #64748b; margin-top: 2px;">
            ${c.address ? `<span>${icon('mapPin')} ${escapeHtml(c.address)}</span>` : ''}
            ${c.mobile ? `<span style="margin-left: 6px;">${icon('phone')} ${toBengaliNumber(c.mobile)}</span>` : ''}
          </div>
        </div>
        <span style="font-size: 11.5px; font-weight: 800; background: #e0f2fe; color: #0369a1; padding: 2px 7px; border-radius: 4px; border: 1px solid #bae6fd;">
          কোড: ${toBengaliNumber(c.customerCode)}
        </span>
      </div>
    `
    )
    .join('');

  resultsContainer.style.display = 'block';
}

/**
 * Select a customer in Cash Receipt Modal
 */
export function selectCashReceiptCustomer(customerId: string): void {
  activeReceiptCustomerId = customerId;
  const customer = storageService.findCustomerById(customerId);

  // Sync hidden or fallback select element
  const custSelect = document.getElementById('cash-receipt-cust-select') as HTMLSelectElement | null;
  if (custSelect) {
    custSelect.value = customerId;
  }

  // Update selected display
  const displayBox = document.getElementById('cash-receipt-selected-cust-display');
  const searchInput = document.getElementById('cash-receipt-cust-search') as HTMLInputElement | null;
  const resultsContainer = document.getElementById('cash-receipt-cust-results');

  if (resultsContainer) {
    resultsContainer.style.display = 'none';
  }
  if (searchInput) {
    searchInput.value = '';
  }

  if (displayBox && customer) {
    displayBox.style.display = 'flex';
    displayBox.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px;">
        <span style="font-size: 18px;">${icon('user')}</span>
        <div>
          <div style="font-weight: 800; font-size: 14px; color: #14532d;">
            ${escapeHtml(customer.name)}
          </div>
          <div style="font-size: 12px; color: #475569;">
            কোড: <strong>${toBengaliNumber(customer.customerCode)}</strong>
            ${customer.address ? ` • ঠিকানা: <strong>${escapeHtml(customer.address)}</strong>` : ''}
          </div>
        </div>
      </div>
      <button
        type="button"
        onclick="clearCashReceiptSelectedCust()"
        style="
          background: #ffffff;
          border: 1px solid #f87171;
          color: #dc2626;
          border-radius: 4px;
          padding: 3px 8px;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
        "
        title="পাইকার পরিবর্তন করুন"
      >
        পরিবর্তন
      </button>
    `;
  }
}

/**
 * Clear selected customer and refocus search
 */
export function clearCashReceiptSelectedCust(): void {
  activeReceiptCustomerId = null;
  const displayBox = document.getElementById('cash-receipt-selected-cust-display');
  if (displayBox) {
    displayBox.style.display = 'none';
    displayBox.innerHTML = '';
  }
  const custSelect = document.getElementById('cash-receipt-cust-select') as HTMLSelectElement | null;
  if (custSelect) {
    custSelect.value = '';
  }
  const searchInput = document.getElementById('cash-receipt-cust-search') as HTMLInputElement | null;
  if (searchInput) {
    searchInput.value = '';
    searchInput.focus();
  }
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

  const customers = storageService.getCustomers();
  const custSelect = document.getElementById('cash-receipt-cust-select') as HTMLSelectElement | null;
  if (custSelect) {
    custSelect.innerHTML = `<option value="">-- পাইকার নির্বাচন করুন --</option>` + customers
      .map(
        (c) => `
      <option value="${c.customerId}">${escapeHtml(c.name)} (কোড: ${toBengaliNumber(c.customerCode)})</option>
    `
      )
      .join('');
  }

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

  const customers = storageService.getCustomers();
  const custSelect = document.getElementById('cash-receipt-cust-select') as HTMLSelectElement | null;
  if (custSelect) {
    custSelect.innerHTML = `<option value="">-- পাইকার নির্বাচন করুন --</option>` + customers
      .map(
        (c) => `
      <option value="${c.customerId}" ${c.customerId === target.customerId ? 'selected' : ''}>
        ${escapeHtml(c.name)} (কোড: ${toBengaliNumber(c.customerCode)})
      </option>
    `
      )
      .join('');
  }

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
  const custSelect = document.getElementById('cash-receipt-cust-select') as HTMLSelectElement | null;
  const dateInput = document.getElementById('cash-receipt-date-input') as HTMLInputElement | null;
  const amountInput = document.getElementById('cash-receipt-amount-input') as HTMLInputElement | null;
  const descInput = document.getElementById('cash-receipt-desc-input') as HTMLInputElement | null;
  const statusSelect = document.getElementById('cash-receipt-status-select') as HTMLSelectElement | null;

  const customerId = activeReceiptCustomerId || custSelect?.value;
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

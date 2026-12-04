/**
 * Baki (বাকি হিসাব) Manager
 * Wholesaler Due & Payment Ledger Management System
 * Follows the layout of Reference Screenshot 2 (Baki Overview)
 * and Reference Screenshot 1 (Detailed Due and Payment Form - "বাকি ও জমা ছক").
 *
 * Includes:
 * 1. Targeted DOM updates for search to eliminate typing focus/caret loss
 * 2. Full bilingual numeral & character normalization in search
 * 3. Exactly 3 Due-History Date Options ("চলতি মাসের হিসাব", "কাস্টম তারিখ", "সারাজীবনের হিসাব")
 *    where wholesaler's lifetime balance remains intact and is never altered
 * 4. Keyboard Arrow Navigation between table form fields in the modal
 * 5. Single master Kotiyan transfer support
 */

import { storageService } from '../../services/storage/storageService';
import {
  toBengaliNumber,
  getFormattedBengaliDate,
  getFormattedToday,
  escapeHtml,
  parseBengaliOrEnglishNumber,
  bengaliToEnglishDigits,
  BENGALI_MONTHS,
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

const BENGALI_MONTH_MAP: Record<string, number> = {
  'জানুয়ারি': 0,
  'ফেব্রুয়ারি': 1,
  'মার্চ': 2,
  'এপ্রিল': 3,
  'মে': 4,
  'জুন': 5,
  'জুলাই': 6,
  'আগস্ট': 7,
  'সেপ্টেম্বর': 8,
  'অক্টোবর': 9,
  'নভেম্বর': 10,
  'ডিসেম্বর': 11
};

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
 * Toast Notification Helper
 */
export function showToast(message: string, type: 'success' | 'warning' | 'error' | 'info' = 'success'): void {
  let toastContainer = document.getElementById('baki-toast-container');
  if (!toastContainer) {
    toastContainer = document.createElement('div');
    toastContainer.id = 'baki-toast-container';
    toastContainer.style.position = 'fixed';
    toastContainer.style.top = '20px';
    toastContainer.style.right = '20px';
    toastContainer.style.zIndex = '99999';
    toastContainer.style.display = 'flex';
    toastContainer.style.flexDirection = 'column';
    toastContainer.style.gap = '8px';
    toastContainer.style.maxWidth = '420px';
    toastContainer.style.pointerEvents = 'none';
    document.body.appendChild(toastContainer);
  }

  const toast = document.createElement('div');
  toast.style.pointerEvents = 'auto';
  toast.style.padding = '12px 16px';
  toast.style.borderRadius = '8px';
  toast.style.boxShadow = '0 10px 25px -5px rgba(0, 0, 0, 0.2)';
  toast.style.fontSize = '14px';
  toast.style.fontWeight = '700';
  toast.style.display = 'flex';
  toast.style.alignItems = 'center';
  toast.style.gap = '10px';
  toast.style.transition = 'all 0.3s ease';
  toast.style.transform = 'translateY(-10px)';
  toast.style.opacity = '0';

  if (type === 'success') {
    toast.style.backgroundColor = '#14532d';
    toast.style.color = '#ffffff';
    toast.style.border = '1px solid #16a34a';
    toast.innerHTML = `<span style="font-size: 18px;">✓</span> <span>${escapeHtml(message)}</span>`;
  } else if (type === 'warning') {
    toast.style.backgroundColor = '#78350f';
    toast.style.color = '#ffffff';
    toast.style.border = '1px solid #f59e0b';
    toast.innerHTML = `<span style="font-size: 18px;">⚠️</span> <span>${escapeHtml(message)}</span>`;
  } else if (type === 'error') {
    toast.style.backgroundColor = '#7f1d1d';
    toast.style.color = '#ffffff';
    toast.style.border = '1px solid #ef4444';
    toast.innerHTML = `<span style="font-size: 18px;">✕</span> <span>${escapeHtml(message)}</span>`;
  } else {
    toast.style.backgroundColor = '#0f172a';
    toast.style.color = '#ffffff';
    toast.style.border = '1px solid #334155';
    toast.innerHTML = `<span style="font-size: 18px;">ℹ</span> <span>${escapeHtml(message)}</span>`;
  }

  toastContainer.appendChild(toast);

  // Animate in
  requestAnimationFrame(() => {
    toast.style.transform = 'translateY(0)';
    toast.style.opacity = '1';
  });

  // Remove after 3.5s
  setTimeout(() => {
    toast.style.transform = 'translateY(-10px)';
    toast.style.opacity = '0';
    setTimeout(() => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 300);
  }, 3500);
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

/**
 * Main Render Function for "বাকি হিসাব" View (Follows Reference Screenshot 2)
 */
export function renderBakiView(): void {
  const container = document.getElementById('view-baki');
  if (!container) return;

  const customers = storageService.getCustomers();
  const summary = storageService.getOverallDueSummary();
  const activeStatusFilter = storageService.getBakiStatusFilter();
  const searchQuery = storageService.getBakiSearchQuery();
  const formattedToday = getFormattedBengaliDate();

  const filteredCustomers = getFilteredCustomers();

  // Maintain selected customer
  let selectedId = storageService.getSelectedBakiCustomerId();
  if (!selectedId || !customers.some((c) => c.customerId === selectedId)) {
    if (filteredCustomers.length > 0) {
      selectedId = filteredCustomers[0].customerId;
      storageService.setSelectedBakiCustomerId(selectedId);
    } else if (customers.length > 0) {
      selectedId = customers[0].customerId;
      storageService.setSelectedBakiCustomerId(selectedId);
    } else {
      selectedId = null;
    }
  }

  const selectedCustomer = selectedId ? storageService.findCustomerById(selectedId) : undefined;
  const selectedSummary = selectedCustomer ? storageService.getWholesalerDueSummary(selectedCustomer.customerId) : null;
  const selectedLedger = selectedCustomer ? storageService.getDueLedger(selectedCustomer.customerId) : null;

  // Build the complete Page HTML matching Reference 2 layout
  container.innerHTML = `
    <!-- Top Header Section -->
    <header class="section-header gap-3 flex flex-col mb-4 sm:flex-row sm:justify-between sm:items-center" style="margin-bottom: 16px;">
      <div>
        <h2 class="section-title text-[20px] font-extrabold text-[#0f172a]" style="display: flex; align-items: center; gap: 8px;">
          <span>বাকি হিসাব</span>
          <span style="font-size: 13px; font-weight: 700; color: #166534; background: #f0fdf4; border: 1px solid #86efac; padding: 2px 8px; border-radius: 6px;">
            খতিয়ান ও বাকি সমন্বয়
          </span>
        </h2>
        <div style="font-size: 13px; font-weight: 700; color: #15803d; margin-top: 3px;">
          ${escapeHtml(storageService.getFormattedArotBannerLine())}
        </div>
        <p style="font-size: 13px; color: #64748b; margin-top: 2px;">
          পাইকারদের দৈনিক খতিয়ানের বাকি, নগদ আদায় ও চলতি জের বিবরণী
        </p>
      </div>
      <div class="section-actions gap-2.5 flex flex-wrap items-center" style="gap: 10px; flex-wrap: wrap;">
        <div class="date-badge py-1.75 px-3 gap-1.5 inline-flex items-center bg-[#f0fdf4] [border:1px_solid_#bbf7d0] [&&]:rounded-md text-[13.5px] font-semibold text-[#166534] not-print:[#view-toka_&]:py-2! not-print:[#view-toka_&]:px-3.5! not-print:[#view-toka_&]:text-[15px]! not-print:[#view-toka_&]:font-bold!" style="background: #f0fdf4; border: 1.5px solid #86efac; color: #14532d; font-weight: 700;">
          <span>📅 ${formattedToday}</span>
        </div>
        <button
          type="button"
          class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
          onclick="openLegacyImportModal()"
          style="background-color: #ecfdf5; border: 1.5px solid #6ee7b7; color: #047857; font-weight: 700; display: inline-flex; align-items: center; gap: 6px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);"
          title="amararot.com থেকে কপি করা বাকি বা জমা হিসাব পেস্ট করে এক ক্লিকে ইমপোর্ট করুন"
        >
          <span>📥 পুরোনো বাকি/জমা ইমপোর্ট (Copy-Paste)</span>
        </button>
        <button
          type="button"
          class="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]"
          onclick="openManualDueModal()"
          style="background-color: #15803d; border-color: #14532d; font-weight: 700; display: inline-flex; align-items: center; gap: 6px; box-shadow: 0 1px 3px rgba(0,0,0,0.1);"
        >
          <span>+ নতুন ম্যানুয়াল বাকি</span>
        </button>
      </div>
    </header>

    <!-- Summary Cards (Section B) with Bengali numerals -->
    <section class="baki-summary-grid" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; margin-bottom: 20px;">
      <!-- মোট বাকি -->
      <div class="baki-metric-card" style="background: #ffffff; border: 1.5px solid #cbd5e1; border-top: 3.5px solid #dc2626; border-radius: 8px; padding: 12px 14px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
        <div style="font-size: 12px; font-weight: 700; color: #64748b; margin-bottom: 4px;">মোট বাকি</div>
        <div style="font-size: 20px; font-weight: 800; color: #b91c1c;">৳ ${toBengaliNumber(summary.totalDue.toLocaleString('en-US'))}</div>
        <div style="font-size: 11px; color: #94a3b8; margin-top: 2px;">খতিয়ান ও ম্যানুয়াল বাকি</div>
      </div>

      <!-- মোট জমা / আদায় -->
      <div class="baki-metric-card" style="background: #ffffff; border: 1.5px solid #cbd5e1; border-top: 3.5px solid #059669; border-radius: 8px; padding: 12px 14px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
        <div style="font-size: 12px; font-weight: 700; color: #64748b; margin-bottom: 4px;">মোট জমা / আদায়</div>
        <div style="font-size: 20px; font-weight: 800; color: #059669;">৳ ${toBengaliNumber(summary.totalPaid.toLocaleString('en-US'))}</div>
        <div style="font-size: 11px; color: #94a3b8; margin-top: 2px;">ক্যাশ ও ব্যাংক আদায়</div>
      </div>

      <!-- আদায় বাকি / অবশিষ্ট বাকি -->
      <div class="baki-metric-card" style="background: #f0fdf4; border: 1.5px solid #86efac; border-top: 3.5px solid #15803d; border-radius: 8px; padding: 12px 14px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
        <div style="font-size: 12px; font-weight: 700; color: #166534; margin-bottom: 4px;">আদায় বাকি (অবশিষ্ট)</div>
        <div style="font-size: 22px; font-weight: 800; color: #14532d;">৳ ${toBengaliNumber(summary.totalBalance.toLocaleString('en-US'))}</div>
        <div style="font-size: 11px; color: #166534; margin-top: 2px;">বর্তমানে অপরিশোধিত জের</div>
      </div>

      <!-- হিসাবের পাইকার -->
      <div class="baki-metric-card" style="background: #ffffff; border: 1.5px solid #cbd5e1; border-top: 3.5px solid #0284c7; border-radius: 8px; padding: 12px 14px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
        <div style="font-size: 12px; font-weight: 700; color: #64748b; margin-bottom: 4px;">হিসাবের পাইকার</div>
        <div style="font-size: 20px; font-weight: 800; color: #0284c7;">${toBengaliNumber(customers.length)} জন</div>
        <div style="font-size: 11px; color: #94a3b8; margin-top: 2px;">বাকি সহ: ${toBengaliNumber(summary.totalWholesalersWithDue)} জন</div>
      </div>

      <!-- আনপেইড -->
      <div class="baki-metric-card" style="background: #ffffff; border: 1.5px solid #cbd5e1; border-top: 3.5px solid #ef4444; border-radius: 8px; padding: 12px 14px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
        <div style="font-size: 12px; font-weight: 700; color: #64748b; margin-bottom: 4px;">আনপেইড</div>
        <div style="font-size: 20px; font-weight: 800; color: #dc2626;">${toBengaliNumber(summary.unpaidCount)} জন</div>
        <div style="font-size: 11px; color: #94a3b8; margin-top: 2px;">কোনো জমা নেই</div>
      </div>

      <!-- আংশিক পেইড -->
      <div class="baki-metric-card" style="background: #ffffff; border: 1.5px solid #cbd5e1; border-top: 3.5px solid #f59e0b; border-radius: 8px; padding: 12px 14px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
        <div style="font-size: 12px; font-weight: 700; color: #64748b; margin-bottom: 4px;">আংশিক পেইড</div>
        <div style="font-size: 20px; font-weight: 800; color: #d97706;">${toBengaliNumber(summary.partialCount)} জন</div>
        <div style="font-size: 11px; color: #94a3b8; margin-top: 2px;">কিছু বাকি অবশিষ্ট</div>
      </div>

      <!-- ক্লিয়ার করা হিসাব -->
      <div class="baki-metric-card" style="background: #ffffff; border: 1.5px solid #cbd5e1; border-top: 3.5px solid #10b981; border-radius: 8px; padding: 12px 14px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
        <div style="font-size: 12px; font-weight: 700; color: #64748b; margin-bottom: 4px;">ক্লিয়ার করা হিসাব</div>
        <div style="font-size: 20px; font-weight: 800; color: #059669;">${toBengaliNumber(summary.clearedCount)} জন</div>
        <div style="font-size: 11px; color: #94a3b8; margin-top: 2px;">বাকি শূন্য / পরিশোধিত</div>
      </div>
    </section>

    <!-- Filter & Search Toolbar -->
    <div class="cust-filter-bar py-3.5 px-4 gap-3 flex flex-col bg-[#f8fafc] [border:1px_solid_#e2e8f0] [&&]:rounded-lg mb-5 sm:flex-row sm:justify-between sm:items-center print:hidden!" style="margin-bottom: 16px;">
      <div class="cust-search-wrap relative flex-1 max-w-105 print:hidden!" style="max-width: 440px; position: relative;">
        <input
          type="text"
          id="baki-search-input"
          class="cust-search-input py-2 w-full pr-3 pl-8.5 text-[14px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-md [outline:none] bg-[#ffffff]"
          placeholder="পাইকারের নাম, কোড, মোবাইল বা ঠিকানা খুঁজুন..."
          value="${escapeHtml(searchQuery)}"
          oninput="handleBakiSearch(this.value)"
          autocomplete="off"
        />
        <button
          type="button"
          id="baki-search-clear-btn"
          onclick="clearBakiSearch()"
          style="position: absolute; right: 10px; top: 50%; transform: translateY(-50%); background: none; border: none; font-size: 14px; color: #94a3b8; cursor: pointer; padding: 4px; display: ${searchQuery ? 'block' : 'none'};"
          title="সার্চ মুছুন"
        >✕</button>
      </div>
      <div class="cust-filter-tabs gap-1.5 inline-flex">
        <button type="button" class="filter-chip ${activeStatusFilter === 'all' ? 'active' : ''} py-1.5 px-3 text-[13px] font-medium [font-family:inherit] bg-[#ffffff] [border:1px_solid_#cbd5e1] [&&]:rounded-md text-[#475569] cursor-pointer [&.active]:bg-[#0f172a] [&.active]:text-[#ffffff] [&.active]:border-[#0f172a]" onclick="handleBakiStatusFilter('all')">
          সকল (${toBengaliNumber(customers.length)})
        </button>
        <button type="button" class="filter-chip ${activeStatusFilter === 'unpaid' ? 'active' : ''} py-1.5 px-3 text-[13px] font-medium [font-family:inherit] bg-[#ffffff] [border:1px_solid_#cbd5e1] [&&]:rounded-md text-[#475569] cursor-pointer [&.active]:bg-[#0f172a] [&.active]:text-[#ffffff] [&.active]:border-[#0f172a]" onclick="handleBakiStatusFilter('unpaid')">
          আনপেইড (${toBengaliNumber(summary.unpaidCount)})
        </button>
        <button type="button" class="filter-chip ${activeStatusFilter === 'partial' ? 'active' : ''} py-1.5 px-3 text-[13px] font-medium [font-family:inherit] bg-[#ffffff] [border:1px_solid_#cbd5e1] [&&]:rounded-md text-[#475569] cursor-pointer [&.active]:bg-[#0f172a] [&.active]:text-[#ffffff] [&.active]:border-[#0f172a]" onclick="handleBakiStatusFilter('partial')">
          আংশিক পেইড (${toBengaliNumber(summary.partialCount)})
        </button>
        <button type="button" class="filter-chip ${activeStatusFilter === 'cleared' ? 'active' : ''} py-1.5 px-3 text-[13px] font-medium [font-family:inherit] bg-[#ffffff] [border:1px_solid_#cbd5e1] [&&]:rounded-md text-[#475569] cursor-pointer [&.active]:bg-[#0f172a] [&.active]:text-[#ffffff] [&.active]:border-[#0f172a]" onclick="handleBakiStatusFilter('cleared')">
          ক্লিয়ার (${toBengaliNumber(summary.clearedCount)})
        </button>
      </div>
    </div>

    <!-- Main Dual Layout: Wholesalers List (Left) + Selected Wholesaler Panel (Right) -->
    <div class="baki-main-layout" style="display: grid; grid-template-columns: minmax(320px, 1fr) minmax(380px, 1.45fr); gap: 16px; align-items: start;">
      <!-- Left Column: Wholesalers Cards List Sub-container -->
      <div class="baki-wholesaler-list-col" id="baki-wholesaler-list-container" style="display: flex; flex-direction: column; gap: 10px; max-height: 720px; overflow-y: auto; padding-right: 4px;">
        ${renderWholesalerCardsList(filteredCustomers, selectedId)}
      </div>

      <!-- Right Column: Selected Wholesaler Details Panel Sub-container -->
      <div class="baki-selected-panel-col" id="baki-selected-panel-col">
        ${renderSelectedWholesalerPanel(selectedCustomer, selectedSummary, selectedLedger)}
      </div>
    </div>
  `;

  lastRenderedBakiPanelCustomerId = selectedId;
}

let lastRenderedBakiPanelCustomerId: string | null = null;
let bakiSearchDebounceTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Targeted update for cards and selected panel without re-rendering search input
 * (Crucial to completely prevent caret/focus loss while typing in Bengali/English)
 */
function updateBakiCardsAndSelectionOnly(preserveSelected = true): void {
  const listContainer = document.getElementById('baki-wholesaler-list-container');
  const panelCol = document.getElementById('baki-selected-panel-col');

  // If container not in DOM, do full render
  if (!listContainer || !panelCol) {
    renderBakiView();
    return;
  }

  const filteredCustomers = getFilteredCustomers();
  let selectedId = storageService.getSelectedBakiCustomerId();

  if (!preserveSelected || !selectedId || !filteredCustomers.some((c) => c.customerId === selectedId)) {
    if (filteredCustomers.length > 0) {
      selectedId = filteredCustomers[0].customerId;
      storageService.setSelectedBakiCustomerId(selectedId);
    } else {
      selectedId = null;
      storageService.setSelectedBakiCustomerId(null);
    }
  }

  listContainer.innerHTML = renderWholesalerCardsList(filteredCustomers, selectedId);

  // Only re-render right panel when selected customer has actually changed or panel is empty
  if (selectedId !== lastRenderedBakiPanelCustomerId || panelCol.children.length === 0) {
    const selectedCustomer = selectedId ? storageService.findCustomerById(selectedId) : undefined;
    const selectedSummary = selectedCustomer ? storageService.getWholesalerDueSummary(selectedCustomer.customerId) : null;
    const selectedLedger = selectedCustomer ? storageService.getDueLedger(selectedCustomer.customerId) : null;

    panelCol.innerHTML = renderSelectedWholesalerPanel(selectedCustomer, selectedSummary, selectedLedger);
    lastRenderedBakiPanelCustomerId = selectedId;
  }
}

const BAKI_CARD_RENDER_LIMIT = 40;
let bakiCardRenderLimit = BAKI_CARD_RENDER_LIMIT;

export function loadMoreBakiCards(): void {
  bakiCardRenderLimit += 40;
  updateBakiCardsAndSelectionOnly(true);
}
if (typeof window !== 'undefined') {
  (window as any).loadMoreBakiCards = loadMoreBakiCards;
}

/**
 * Render Left-hand Wholesaler Cards List (Chunked)
 */
function renderWholesalerCardsList(customers: Customer[], selectedId: string | null): string {
  if (customers.length === 0) {
    return `
      <div style="background: #ffffff; border: 1px dashed #cbd5e1; border-radius: 8px; padding: 36px 16px; text-align: center; color: #64748b;">
        <div style="font-size: 32px; margin-bottom: 8px;">🔍</div>
        <div style="font-weight: 800; font-size: 15px; color: #0f172a;">কোনো পাইকার পাওয়া যায়নি</div>
        <div style="font-size: 12.5px; color: #64748b; margin-top: 4px;">ভিন্ন নাম, কোড বা মোবাইল নম্বর দিয়ে খুঁজুন</div>
      </div>
    `;
  }

  const visibleCustomers = customers.slice(0, bakiCardRenderLimit);
  const remainingCount = customers.length - visibleCustomers.length;

  const cardsHtml = visibleCustomers
    .map((cust) => {
      const isSelected = cust.customerId === selectedId;
      const summ = storageService.getWholesalerDueSummary(cust.customerId);

      let statusBadgeHtml = '';
      if (summ.status === 'unpaid') {
        statusBadgeHtml = `<span style="font-size: 11px; font-weight: 800; color: #dc2626; background: #fee2e2; border: 1px solid #fca5a5; padding: 2px 7px; border-radius: 10px;">আনপেইড</span>`;
      } else if (summ.status === 'partial') {
        statusBadgeHtml = `<span style="font-size: 11px; font-weight: 800; color: #b45309; background: #fef3c7; border: 1px solid #fde68a; padding: 2px 7px; border-radius: 10px;">আংশিক পেইড</span>`;
      } else {
        statusBadgeHtml = `<span style="font-size: 11px; font-weight: 800; color: #15803d; background: #dcfce7; border: 1px solid #bbf7d0; padding: 2px 7px; border-radius: 10px;">ক্লিয়ার</span>`;
      }

      return `
        <div
          class="baki-cust-card ${isSelected ? 'is-selected' : ''} not-print:contain-[layout_style] not-print:[content-visibility:auto] not-print:[contain-intrinsic-size:260px]"
          onclick="selectBakiWholesaler('${cust.customerId}')"
          style="
            background: #ffffff;
            border: 2px solid ${isSelected ? '#15803d' : '#cbd5e1'};
            background-color: ${isSelected ? '#f0fdf4' : '#ffffff'};
            border-radius: 8px;
            padding: 12px 14px;
            cursor: pointer;
            transition: all 0.15s ease;
            box-shadow: ${isSelected ? '0 4px 12px rgba(22, 101, 52, 0.12)' : '0 1px 3px rgba(0,0,0,0.03)'};
          "
        >
          <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; margin-bottom: 6px;">
            <div>
              <div style="font-size: 16px; font-weight: 800; color: #0f172a; line-height: 1.25;">
                ${escapeHtml(cust.name)}
              </div>
              <div style="font-size: 12px; color: #64748b; margin-top: 2px; display: flex; align-items: center; gap: 6px;">
                <span class="code-badge py-0.5 px-1.5 [font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace] text-[12.5px] font-bold text-[#0284c7] bg-[#f0f9ff] [border:1px_solid_#bae6fd] [&&]:rounded-sm" style="font-size: 11px;">কোড: ${toBengaliNumber(formatCustomerCode(cust.customerCode))}</span>
                ${cust.address ? `<span>• ${escapeHtml(cust.address)}</span>` : ''}
              </div>
            </div>
            <div>
              ${statusBadgeHtml}
            </div>
          </div>

          <!-- Financial Snapshot line (Lifetime totals) -->
          <div style="display: grid; grid-template-columns: 1fr 1fr 1.2fr; gap: 6px; background: ${isSelected ? '#ffffff' : '#f8fafc'}; border: 1px solid ${isSelected ? '#bbf7d0' : '#e2e8f0'}; border-radius: 6px; padding: 6px 8px; margin-top: 8px;">
            <div>
              <div style="font-size: 10.5px; color: #64748b; font-weight: 600;">বাকি</div>
              <div style="font-size: 13.5px; font-weight: 800; color: #b91c1c;">৳ ${toBengaliNumber(summ.totalDue.toLocaleString('en-US'))}</div>
            </div>
            <div>
              <div style="font-size: 10.5px; color: #64748b; font-weight: 600;">জমা</div>
              <div style="font-size: 13.5px; font-weight: 800; color: #059669;">৳ ${toBengaliNumber(summ.totalPaid.toLocaleString('en-US'))}</div>
            </div>
            <div>
              <div style="font-size: 10.5px; color: #166534; font-weight: 700;">অবশিষ্ট বাকি</div>
              <div style="font-size: 14.5px; font-weight: 800; color: #14532d;">৳ ${toBengaliNumber(summ.balance.toLocaleString('en-US'))}</div>
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  const loadMoreHtml = remainingCount > 0 ? `
    <div style="text-align: center; padding: 10px 4px;">
      <button
        type="button"
        onclick="window.loadMoreBakiCards ? window.loadMoreBakiCards() : null"
        class="btn btn-secondary btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
        style="width: 100%; padding: 8px 12px; font-weight: 700; color: #166534; background: #f0fdf4; border: 1.5px solid #86efac; border-radius: 6px; cursor: pointer; font-size: 13px;"
      >
        ⬇️ আরও ${toBengaliNumber(remainingCount)} জন পাইকার দেখুন
      </button>
    </div>
  ` : '';

  return cardsHtml + loadMoreHtml;
}

/**
 * Render Right-hand Selected Wholesaler Details Panel (Section D)
 * Supports the 3 Date Filter Options while PRESERVING actual lifetime balance intact!
 */
function renderSelectedWholesalerPanel(
  cust: Customer | undefined,
  summ: { totalDue: number; totalPaid: number; balance: number; status: 'unpaid' | 'partial' | 'cleared' } | null,
  ledger: { customerId: string; dueEntries: DueEntry[]; paymentEntries: PaymentEntry[] } | null
): string {
  if (!cust || !summ || !ledger) {
    return `
      <div style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 8px; padding: 40px 20px; text-align: center; color: #64748b;">
        <div style="font-size: 32px; margin-bottom: 8px;">📋</div>
        <div style="font-weight: 700; font-size: 16px;">পাইকার নির্বাচন করুন</div>
        <div style="font-size: 13px; color: #94a3b8; margin-top: 4px;">বিস্তারিত হিসাব দেখতে বামের তালিকা থেকে যেকোনো পাইকার নির্বাচন করুন</div>
      </div>
    `;
  }

  const allDues = ledger.dueEntries || [];
  const allPayments = ledger.paymentEntries || [];

  // Filter entries for the selected period
  const periodDues = filterEntriesByDate(allDues);
  const periodPayments = filterEntriesByDate(allPayments);

  const periodDueTotal = periodDues.reduce((s, d) => s + (Number(d.amount) || 0), 0);
  const periodPaidTotal = periodPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const periodDiff = Math.round((periodDueTotal - periodPaidTotal) * 100) / 100;

  // Bengali label for the active date option
  let dateOptionLabel = 'সারাজীবনের সম্পূর্ণ হিসাব';
  if (currentBakiDateRangeOption === 'current_month') {
    dateOptionLabel = 'চলতি মাসের হিসাব';
  } else if (currentBakiDateRangeOption === 'custom') {
    dateOptionLabel = `কাস্টম তারিখ: ${customStartDate ? toBengaliNumber(customStartDate) : 'শুরু'} হতে ${customEndDate ? toBengaliNumber(customEndDate) : 'আজ'}`;
  }

  return `
    <div style="background: #ffffff; border: 1.5px solid #86efac; border-radius: 8px; box-shadow: 0 4px 14px rgba(0,0,0,0.05); overflow: hidden;">
      <!-- Panel Header -->
      <div style="background: linear-gradient(to right, #f0fdf4, #e8f5e9); border-bottom: 1.5px solid #86efac; padding: 16px 20px;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 10px;">
          <div>
            <div style="display: flex; align-items: center; gap: 8px;">
              <h3 style="font-size: 22px; font-weight: 800; color: #14532d; margin: 0;">
                ${escapeHtml(cust.name)}
              </h3>
              <span class="code-badge py-0.5 px-1.5 [font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace] text-[12.5px] font-bold text-[#0284c7] bg-[#f0f9ff] [border:1px_solid_#bae6fd] [&&]:rounded-sm" style="font-size: 12px; font-weight: 800; background: #14532d; color: #ffffff; border-color: #14532d;">
                কোড: ${toBengaliNumber(formatCustomerCode(cust.customerCode))}
              </span>
            </div>
            <div style="font-size: 13px; color: #475569; margin-top: 4px; display: flex; gap: 12px; flex-wrap: wrap;">
              <span>📍 ঠিকানা: <strong>${cust.address ? escapeHtml(cust.address) : 'উল্লেখ নেই'}</strong></span>
              <span>📞 মোবাইল: <strong>${cust.mobile ? toBengaliNumber(escapeHtml(cust.mobile)) : 'উল্লেখ নেই'}</strong></span>
            </div>
          </div>
          <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
            <button
              type="button"
              class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
              onclick="openLegacyImportModal('${cust.customerId}')"
              style="
                padding: 9px 14px;
                font-size: 13.5px;
                font-weight: 700;
                background-color: #ecfdf5;
                border: 1.5px solid #6ee7b7;
                color: #047857;
                display: inline-flex;
                align-items: center;
                gap: 5px;
                cursor: pointer;
              "
              title="এই পাইকারের জন্য amararot.com থেকে কপি করা বাকি বা জমা হিসাব ইমপোর্ট করুন"
            >
              <span>📥 ইমপোর্ট</span>
            </button>
            <button
              type="button"
              class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
              onclick="openWholesalerStatementModal('${cust.customerId}')"
              style="
                padding: 9px 16px;
                font-size: 14px;
                font-weight: 700;
                background-color: #ffffff;
                border: 1.5px solid #15803d;
                color: #15803d;
                box-shadow: 0 1px 3px rgba(0,0,0,0.04);
                display: inline-flex;
                align-items: center;
                gap: 6px;
                cursor: pointer;
              "
              title="পাইকারের পূর্ণাঙ্গ লেজার বা নির্দিষ্ট দিনের হিসাব স্টেটমেন্ট প্রিন্ট করুন"
            >
              <span>🖨️ স্টেটমেন্ট প্রিন্ট</span>
            </button>
            <button
              type="button"
              class="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]"
              onclick="openBakiDetailModal('${cust.customerId}')"
              style="
                padding: 9px 18px;
                font-size: 14.5px;
                font-weight: 800;
                background-color: #15803d;
                border-color: #14532d;
                box-shadow: 0 2px 6px rgba(21, 128, 61, 0.25);
                display: inline-flex;
                align-items: center;
                gap: 6px;
              "
              title="সম্পূর্ণ বাকি ও জমা ছক দেখুন ও সম্পাদনা করুন"
            >
              <span>👁️ হিসাব দেখুন</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Financial Overview (3 Primary Metric Cards - Lifetime balance strictly preserved) -->
      <div style="padding: 16px 20px;">
        <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-bottom: 14px;">
          <!-- মোট বাকি (সারাজীবন) -->
          <div style="background: #fef2f2; border: 1.5px solid #fca5a5; border-radius: 8px; padding: 12px 14px; text-align: center;">
            <div style="font-size: 12px; font-weight: 700; color: #991b1b;">মোট বাকি (সারাজীবন)</div>
            <div style="font-size: 22px; font-weight: 800; color: #dc2626; margin-top: 2px;">
              ৳ ${toBengaliNumber(summ.totalDue.toLocaleString('en-US'))}
            </div>
            <div style="font-size: 11px; color: #b91c1c; margin-top: 2px;">
              সর্বমোট ${toBengaliNumber(allDues.length)} টি এন্ট্রি
            </div>
          </div>

          <!-- মোট জমা (সারাজীবন) -->
          <div style="background: #f0fdf4; border: 1.5px solid #86efac; border-radius: 8px; padding: 12px 14px; text-align: center;">
            <div style="font-size: 12px; font-weight: 700; color: #166534;">মোট জমা (সারাজীবন)</div>
            <div style="font-size: 22px; font-weight: 800; color: #15803d; margin-top: 2px;">
              ৳ ${toBengaliNumber(summ.totalPaid.toLocaleString('en-US'))}
            </div>
            <div style="font-size: 11px; color: #166534; margin-top: 2px;">
              সর্বমোট ${toBengaliNumber(allPayments.length)} টি এন্ট্রি
            </div>
          </div>

          <!-- অবশিষ্ট বাকি (স্থায়ী জের) -->
          <div style="background: #ecfdf5; border: 2px solid #16a34a; border-radius: 8px; padding: 12px 14px; text-align: center;">
            <div style="font-size: 12px; font-weight: 800; color: #14532d;">অবশিষ্ট বাকি (স্থায়ী জের)</div>
            <div style="font-size: 24px; font-weight: 900; color: #14532d; margin-top: 2px;">
              ৳ ${toBengaliNumber(summ.balance.toLocaleString('en-US'))}
            </div>
            <div style="font-size: 11px; font-weight: 700; color: #15803d; margin-top: 2px;">
              আদায়যোগ্য নেট জের (অপরিবর্তনীয়)
            </div>
          </div>
        </div>

        <!-- THREE Due-History Date Options Toolbar -->
        <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 14px; margin-bottom: 16px;">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: ${currentBakiDateRangeOption === 'custom' ? '10px' : '0'};">
            <div style="font-size: 12.5px; font-weight: 700; color: #334155; display: flex; align-items: center; gap: 6px;">
              <span>📅 লেজার সময়কাল নির্বাচন:</span>
              <span style="color: #166534; font-weight: 800;">${dateOptionLabel}</span>
            </div>
            <div style="display: inline-flex; gap: 6px; background: #e2e8f0; padding: 3px; border-radius: 6px;">
              <button
                type="button"
                class="filter-chip ${currentBakiDateRangeOption === 'current_month' ? 'active' : ''} py-1.5 px-3 text-[13px] font-medium [font-family:inherit] bg-[#ffffff] [border:1px_solid_#cbd5e1] [&&]:rounded-md text-[#475569] cursor-pointer [&.active]:bg-[#0f172a] [&.active]:text-[#ffffff] [&.active]:border-[#0f172a]"
                onclick="handleBakiDateOption('current_month')"
                style="padding: 4px 10px; font-size: 12px; border-radius: 4px;"
              >
                চলতি মাসের হিসাব
              </button>
              <button
                type="button"
                class="filter-chip ${currentBakiDateRangeOption === 'custom' ? 'active' : ''} py-1.5 px-3 text-[13px] font-medium [font-family:inherit] bg-[#ffffff] [border:1px_solid_#cbd5e1] [&&]:rounded-md text-[#475569] cursor-pointer [&.active]:bg-[#0f172a] [&.active]:text-[#ffffff] [&.active]:border-[#0f172a]"
                onclick="handleBakiDateOption('custom')"
                style="padding: 4px 10px; font-size: 12px; border-radius: 4px;"
              >
                কাস্টম তারিখ
              </button>
              <button
                type="button"
                class="filter-chip ${currentBakiDateRangeOption === 'lifetime' ? 'active' : ''} py-1.5 px-3 text-[13px] font-medium [font-family:inherit] bg-[#ffffff] [border:1px_solid_#cbd5e1] [&&]:rounded-md text-[#475569] cursor-pointer [&.active]:bg-[#0f172a] [&.active]:text-[#ffffff] [&.active]:border-[#0f172a]"
                onclick="handleBakiDateOption('lifetime')"
                style="padding: 4px 10px; font-size: 12px; border-radius: 4px;"
              >
                সারাজীবনের হিসাব
              </button>
            </div>
          </div>

          ${
            currentBakiDateRangeOption === 'custom'
              ? `
              <div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 12px;">
                <div style="display: flex; align-items: center; gap: 6px; font-size: 12.5px;">
                  <span style="color: #475569; font-weight: 600;">শুরু তারিখ:</span>
                  <input
                    type="date"
                    class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
                    value="${customStartDate}"
                    onchange="handleBakiCustomDateChange(this.value, '${customEndDate}')"
                    style="height: 30px; font-size: 12px; padding: 2px 6px;"
                  />
                </div>
                <div style="display: flex; align-items: center; gap: 6px; font-size: 12.5px;">
                  <span style="color: #475569; font-weight: 600;">শেষ তারিখ:</span>
                  <input
                    type="date"
                    class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
                    value="${customEndDate}"
                    onchange="handleBakiCustomDateChange('${customStartDate}', this.value)"
                    style="height: 30px; font-size: 12px; padding: 2px 6px;"
                  />
                </div>
                <button
                  type="button"
                  class="btn btn-secondary btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
                  onclick="handleBakiCustomDateChange('', '')"
                  style="font-size: 11.5px; padding: 3px 8px;"
                >
                  ক্লিয়ার
                </button>
              </div>
            `
              : ''
          }

          <!-- Period Summary Strip -->
          <div style="margin-top: 8px; font-size: 12px; color: #475569; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 6px; border-top: 1px dashed #cbd5e1; padding-top: 6px;">
            <div>
              সময়কালের বাকি: <strong style="color: #b91c1c;">৳ ${toBengaliNumber(periodDueTotal.toLocaleString('en-US'))}</strong> (${toBengaliNumber(periodDues.length)} টি)
              | জমা: <strong style="color: #15803d;">৳ ${toBengaliNumber(periodPaidTotal.toLocaleString('en-US'))}</strong> (${toBengaliNumber(periodPayments.length)} টি)
            </div>
            <div>
              সময়কালীন পরিবর্তন: <strong style="color: #0f172a;">৳ ${toBengaliNumber(periodDiff.toLocaleString('en-US'))}</strong>
            </div>
          </div>
        </div>

        <!-- Quick Action Buttons -->
        <div style="display: flex; gap: 10px; margin-bottom: 18px; flex-wrap: wrap;">
          <button
            type="button"
            class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
            onclick="openManualDueModal('${cust.customerId}')"
            style="flex: 1; padding: 8px 14px; font-weight: 700; border-color: #cbd5e1;"
          >
            + নতুন বাকি যোগ করুন
          </button>
          <button
            type="button"
            class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
            onclick="openAddPaymentModal('${cust.customerId}')"
            style="flex: 1; padding: 8px 14px; font-weight: 700; border-color: #86efac; color: #166534; background: #f0fdf4;"
          >
            + টাকা জমা / আদায় নিন
          </button>
          <button
            type="button"
            class="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]"
            onclick="openBakiDetailModal('${cust.customerId}')"
            style="flex: 1.2; padding: 8px 14px; font-weight: 800; background: #15803d;"
          >
            সম্পূর্ণ ছক এডিট করুন
          </button>
        </div>

        <!-- Filtered Records Split Preview -->
        ${(() => {
          const visibleDues = showAllBakiPanelEntries ? periodDues : periodDues.slice(0, BAKI_LEDGER_PREVIEW_LIMIT);
          const visiblePayments = showAllBakiPanelEntries ? periodPayments : periodPayments.slice(0, BAKI_LEDGER_PREVIEW_LIMIT);
          const hasTruncated =
            periodDues.length > BAKI_LEDGER_PREVIEW_LIMIT || periodPayments.length > BAKI_LEDGER_PREVIEW_LIMIT;
          const totalHiddenCount =
            Math.max(0, periodDues.length - visibleDues.length) +
            Math.max(0, periodPayments.length - visiblePayments.length);

          return `
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; align-items: start;">
              <!-- Dues in selected period -->
              <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px 12px;">
                <div style="font-size: 13px; font-weight: 800; color: #b91c1c; margin-bottom: 6px; display: flex; justify-content: space-between;">
                  <span>বাকি এন্ট্রি সমূহ (${toBengaliNumber(periodDues.length)} টি)</span>
                  <span style="font-size: 11px; color: #64748b; font-weight: 600;">মোট: ৳ ${toBengaliNumber(periodDueTotal.toLocaleString('en-US'))}</span>
                </div>
                <div style="max-height: 220px; overflow-y: auto;">
                  ${
                    periodDues.length === 0
                      ? '<div style="font-size: 12px; color: #94a3b8; text-align: center; padding: 20px;">এই সময়কালে কোনো বাকি এন্ট্রি নেই</div>'
                      : `<table style="width: 100%; font-size: 12px; border-collapse: collapse;">
                          <thead>
                            <tr style="border-bottom: 1px solid #cbd5e1; color: #64748b;">
                              <th style="text-align: left; padding: 4px;">তারিখ</th>
                              <th style="text-align: left; padding: 4px;">বিবরণ</th>
                              <th style="text-align: right; padding: 4px;">টাকা</th>
                            </tr>
                          </thead>
                          <tbody>
                            ${visibleDues
                              .map(
                                (d) => `
                              <tr style="border-bottom: 1px solid #f1f5f9;">
                                <td style="padding: 4px; color: #475569;">${escapeHtml(d.date)}</td>
                                <td style="padding: 4px; color: #0f172a; font-weight: 600;">${escapeHtml(d.description)}</td>
                                <td style="padding: 4px; text-align: right; font-weight: 800; color: #dc2626;">৳ ${toBengaliNumber(d.amount.toLocaleString('en-US'))}</td>
                              </tr>
                            `
                              )
                              .join('')}
                          </tbody>
                        </table>`
                  }
                </div>
              </div>

              <!-- Payments in selected period -->
              <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px 12px;">
                <div style="font-size: 13px; font-weight: 800; color: #166534; margin-bottom: 6px; display: flex; justify-content: space-between;">
                  <span>জমা / আদায় সমূহ (${toBengaliNumber(periodPayments.length)} টি)</span>
                  <span style="font-size: 11px; color: #64748b; font-weight: 600;">মোট: ৳ ${toBengaliNumber(periodPaidTotal.toLocaleString('en-US'))}</span>
                </div>
                <div style="max-height: 220px; overflow-y: auto;">
                  ${
                    periodPayments.length === 0
                      ? '<div style="font-size: 12px; color: #94a3b8; text-align: center; padding: 20px;">এই সময়কালে কোনো জমা এন্ট্রি নেই</div>'
                      : `<table style="width: 100%; font-size: 12px; border-collapse: collapse;">
                          <thead>
                            <tr style="border-bottom: 1px solid #cbd5e1; color: #64748b;">
                              <th style="text-align: left; padding: 4px;">তারিখ</th>
                              <th style="text-align: left; padding: 4px;">বিবরণ</th>
                              <th style="text-align: right; padding: 4px;">টাকা</th>
                            </tr>
                          </thead>
                          <tbody>
                            ${visiblePayments
                              .map(
                                (p) => `
                              <tr style="border-bottom: 1px solid #f1f5f9;">
                                <td style="padding: 4px; color: #475569;">${escapeHtml(p.date)}</td>
                                <td style="padding: 4px; color: #0f172a; font-weight: 600;">${escapeHtml(p.description)}</td>
                                <td style="padding: 4px; text-align: right; font-weight: 800; color: #059669;">৳ ${toBengaliNumber(p.amount.toLocaleString('en-US'))}</td>
                              </tr>
                            `
                              )
                              .join('')}
                          </tbody>
                        </table>`
                  }
                </div>
              </div>
            </div>
            ${
              hasTruncated
                ? `<div style="margin-top: 10px; text-align: center;">
                    <button
                      type="button"
                      class="btn btn-secondary btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
                      onclick="window.toggleShowAllBakiPanelEntries ? window.toggleShowAllBakiPanelEntries() : null"
                      style="font-size: 12px; font-weight: 700; color: #166534; background: #f0fdf4; border-color: #86efac; padding: 4px 14px;"
                    >
                      ${
                        showAllBakiPanelEntries
                          ? 'সংক্ষিপ্ত তালিকা দেখুন (প্রথম ৫০টি)'
                          : `আরও ${toBengaliNumber(totalHiddenCount)}টি এন্ট্রি দেখুন`
                      }
                    </button>
                  </div>`
                : ''
            }
          `;
        })()}
      </div>
    </div>
  `;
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
 * Handle Search Query with targeted DOM update (eliminates caret/focus disruption and input lag)
 */
export function handleBakiSearch(val: string): void {
  storageService.setBakiSearchQuery(val);
  bakiCardRenderLimit = BAKI_CARD_RENDER_LIMIT;
  const clearBtn = document.getElementById('baki-search-clear-btn');
  if (clearBtn) {
    clearBtn.style.display = val.trim().length > 0 ? 'block' : 'none';
  }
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
  const searchInput = document.getElementById('baki-search-input') as HTMLInputElement | null;
  if (searchInput) {
    searchInput.value = '';
    searchInput.focus();
  }
  const clearBtn = document.getElementById('baki-search-clear-btn');
  if (clearBtn) {
    clearBtn.style.display = 'none';
  }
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
 * =========================================================================
 */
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

  renderBakiModalContent(cust);
  modal.classList.add('active');
}

export function closeBakiDetailModal(): void {
  activeModalLedger = null;
  const modal = document.getElementById('baki-detail-modal');
  if (modal) modal.classList.remove('active');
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

function renderBakiModalContent(cust: Customer): void {
  if (!activeModalLedger) return;

  const totals = calculateWorkingTotals();

  // Header Elements (Displaying lifetime totals in Bengali digits)
  const titleEl = document.getElementById('baki-modal-customer-name');
  const badgeDueEl = document.getElementById('baki-modal-badge-due');
  const badgePaidEl = document.getElementById('baki-modal-badge-paid');
  const badgeBalanceEl = document.getElementById('baki-modal-badge-balance');

  if (titleEl) {
    titleEl.textContent = `${cust.name} (কোড: ${toBengaliNumber(formatCustomerCode(cust.customerCode))})`;
  }
  if (badgeDueEl) {
    badgeDueEl.textContent = `মোট বাকি: ৳ ${toBengaliNumber(totals.totalDue.toLocaleString('en-US'))}`;
  }
  if (badgePaidEl) {
    badgePaidEl.textContent = `মোট জমা: ৳ ${toBengaliNumber(totals.totalPaid.toLocaleString('en-US'))}`;
  }
  if (badgeBalanceEl) {
    badgeBalanceEl.textContent = `অবশিষ্ট বাকি: ৳ ${toBengaliNumber(totals.balance.toLocaleString('en-US'))}`;
  }

  // Render Due Table Rows with Arrow Key Navigation
  const dueTbody = document.getElementById('baki-modal-due-tbody');
  if (dueTbody) {
    if (activeModalLedger.dueEntries.length === 0) {
      dueTbody.innerHTML = `
        <tr>
          <td colspan="5" style="text-align: center; color: #94a3b8; padding: 24px;">
            কোনো বাকি এন্ট্রি নেই। নিচের 'রো যোগ করুন' বাটনে ক্লিক করুন।
          </td>
        </tr>
      `;
    } else {
      dueTbody.innerHTML = activeModalLedger.dueEntries
        .map(
          (entry, idx) => `
          <tr data-due-idx="${idx}" style="border-bottom: 1px solid #f1f5f9;">
            <td style="width: 45px; text-align: center; font-weight: 700; color: #475569; padding: 6px 4px;">
              ${toBengaliNumber(idx + 1)}
            </td>
            <td style="width: 125px; padding: 4px;">
              <input
                type="text"
                class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
                value="${escapeHtml(toDisplayDate(entry.date, true) || entry.date || '')}"
                placeholder="তারিখ"
                onchange="updateWorkingDueField(${idx}, 'date', this.value)"
                onkeydown="handleBakiCellKeyDown(event)"
                style="height: 32px; font-size: 13px; padding: 2px 6px;"
              />
            </td>
            <td style="width: 110px; padding: 4px;">
              <input
                type="text"
                inputmode="decimal"
                class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
                value="${entry.amount !== undefined && entry.amount !== null ? toBengaliNumber(entry.amount) : ''}"
                placeholder="টাকা"
                oninput="updateWorkingDueField(${idx}, 'amount', this.value)"
                onkeydown="handleBakiCellKeyDown(event)"
                style="height: 32px; font-size: 14.5px; font-weight: 800; color: #b91c1c; text-align: right; padding: 2px 6px;"
              />
            </td>
            <td style="padding: 4px;">
              <input
                type="text"
                class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
                value="${escapeHtml(entry.description || '')}"
                placeholder="বিবরণ / নোট"
                onchange="updateWorkingDueField(${idx}, 'description', this.value)"
                onkeydown="handleBakiCellKeyDown(event)"
                style="height: 32px; font-size: 13px; padding: 2px 6px;"
              />
            </td>
            <td style="width: 45px; text-align: center; padding: 4px;">
              <button
                type="button"
                class="btn-row-delete [#chalan-items-table_&]:w-8.5! [#chalan-items-table_&]:h-8.5! [#chalan-items-table_&]:text-[16px]! max-lg:[#chalan-items-table_&]:w-9.5! max-lg:[#chalan-items-table_&]:h-9.5! max-lg:[#chalan-items-table_&]:text-[17px]! p-1 bg-transparent [border:none] text-[#94a3b8] cursor-pointer [&&]:rounded-sm inline-flex items-center justify-center [transition:color_0.15s_ease,background-color_0.15s_ease] text-[14px] w-6.5 h-6.5 hover:text-[#ef4444] hover:bg-[#fee2e2] print:hidden! not-print:[#view-toka_&]:w-7 not-print:[#view-toka_&]:h-7 not-print:[#view-toka_&]:text-[16px] not-print:[#view-toka_&]:mt-1.5"
                onclick="requestDeleteWorkingDueRow(${idx})"
                title="মুছে ফেলুন"
                style="color: #ef4444;"
              >
                ✕
              </button>
            </td>
          </tr>
        `
        )
        .join('');
    }
  }

  // Render Payment Table Rows with Arrow Key Navigation
  const payTbody = document.getElementById('baki-modal-payment-tbody');
  if (payTbody) {
    if (activeModalLedger.paymentEntries.length === 0) {
      payTbody.innerHTML = `
        <tr>
          <td colspan="4" style="text-align: center; color: #94a3b8; padding: 24px;">
            কোনো জমা এন্ট্রি নেই। নিচের 'রো যোগ করুন' বাটনে ক্লিক করুন।
          </td>
        </tr>
      `;
    } else {
      payTbody.innerHTML = activeModalLedger.paymentEntries
        .map(
          (entry, idx) => `
          <tr data-pay-idx="${idx}" style="border-bottom: 1px solid #f1f5f9;">
            <td style="width: 125px; padding: 4px;">
              <input
                type="text"
                class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
                value="${escapeHtml(toDisplayDate(entry.date, true) || entry.date || '')}"
                placeholder="তারিখ"
                onchange="updateWorkingPayField(${idx}, 'date', this.value)"
                onkeydown="handleBakiCellKeyDown(event)"
                style="height: 32px; font-size: 13px; padding: 2px 6px;"
              />
            </td>
            <td style="width: 110px; padding: 4px;">
              <input
                type="text"
                inputmode="decimal"
                class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
                value="${entry.amount !== undefined && entry.amount !== null ? toBengaliNumber(entry.amount) : ''}"
                placeholder="টাকা"
                oninput="updateWorkingPayField(${idx}, 'amount', this.value)"
                onkeydown="handleBakiCellKeyDown(event)"
                style="height: 32px; font-size: 14.5px; font-weight: 800; color: #15803d; text-align: right; padding: 2px 6px;"
              />
            </td>
            <td style="padding: 4px;">
              <input
                type="text"
                class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
                value="${escapeHtml(entry.description || '')}"
                placeholder="বিবরণ (যেমন: নগদ জমা)"
                onchange="updateWorkingPayField(${idx}, 'description', this.value)"
                onkeydown="handleBakiCellKeyDown(event)"
                style="height: 32px; font-size: 13px; padding: 2px 6px;"
              />
            </td>
            <td style="width: 45px; text-align: center; padding: 4px;">
              <button
                type="button"
                class="btn-row-delete [#chalan-items-table_&]:w-8.5! [#chalan-items-table_&]:h-8.5! [#chalan-items-table_&]:text-[16px]! max-lg:[#chalan-items-table_&]:w-9.5! max-lg:[#chalan-items-table_&]:h-9.5! max-lg:[#chalan-items-table_&]:text-[17px]! p-1 bg-transparent [border:none] text-[#94a3b8] cursor-pointer [&&]:rounded-sm inline-flex items-center justify-center [transition:color_0.15s_ease,background-color_0.15s_ease] text-[14px] w-6.5 h-6.5 hover:text-[#ef4444] hover:bg-[#fee2e2] print:hidden! not-print:[#view-toka_&]:w-7 not-print:[#view-toka_&]:h-7 not-print:[#view-toka_&]:text-[16px] not-print:[#view-toka_&]:mt-1.5"
                onclick="requestDeleteWorkingPayRow(${idx})"
                title="মুছে ফেলুন"
                style="color: #ef4444;"
              >
                ✕
              </button>
            </td>
          </tr>
        `
        )
        .join('');
    }
  }

  // Update Footer totals
  const footDue = document.getElementById('baki-modal-foot-due');
  const footPaid = document.getElementById('baki-modal-foot-paid');
  const footBal = document.getElementById('baki-modal-foot-balance');
  if (footDue) footDue.textContent = `৳ ${toBengaliNumber(totals.totalDue.toLocaleString('en-US'))}`;
  if (footPaid) footPaid.textContent = `৳ ${toBengaliNumber(totals.totalPaid.toLocaleString('en-US'))}`;
  if (footBal) footBal.textContent = `৳ ${toBengaliNumber(totals.balance.toLocaleString('en-US'))}`;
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

  const cust = storageService.findCustomerById(activeModalLedger.customerId);
  if (cust) {
    renderBakiModalContent(cust);
    setTimeout(() => {
      if (!activeModalLedger) return;
      const lastIdx = activeModalLedger.dueEntries.length - 1;
      const rowTr = document.querySelector(`tr[data-due-idx="${lastIdx}"]`);
      if (rowTr) {
        rowTr.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        const inputAmount = rowTr.querySelector('input[inputmode="decimal"]') as HTMLInputElement | null;
        if (inputAmount) {
          inputAmount.focus();
          inputAmount.select();
        }
      }
    }, 60);
  }
}

let pendingBakiDeleteType: 'due' | 'payment' | null = null;
let pendingBakiDeleteIdx: number | null = null;

export function requestDeleteWorkingDueRow(idx: number): void {
  if (!storageService.canPerformAction('baki', 'delete')) {
    showToast('বাকি হিসাব ডিলিট করার অনুমতি নেই।', 'warning');
    return;
  }
  if (!activeModalLedger) return;
  const entry = activeModalLedger.dueEntries[idx];
  if (!entry) return;

  pendingBakiDeleteType = 'due';
  pendingBakiDeleteIdx = idx;

  const modal = document.getElementById('modal-baki-delete-confirm');
  const confirmTextEl = document.getElementById('baki-delete-confirm-text');
  const previewEl = document.getElementById('baki-delete-item-preview');

  if (confirmTextEl) {
    confirmTextEl.textContent = 'আপনি কি নিশ্চিত যে এই বাকি হিসাবটি ডিলিট করতে চান?';
  }
  if (previewEl) {
    const formattedDate = entry.date ? toDisplayDate(entry.date, true) : 'তারিখ নেই';
    const formattedAmount = entry.amount ? `৳ ${toBengaliNumber(entry.amount.toLocaleString('en-US'))}` : '৳ ০';
    const desc = escapeHtml(entry.description || 'বাকি এন্ট্রি');
    previewEl.innerHTML = `বিবরণ: <strong>${desc}</strong> • তারিখ: <strong>${formattedDate}</strong> • পরিমাণ: <strong style="color: #b91c1c;">${formattedAmount}</strong>`;
  }

  if (modal) modal.classList.add('active');
}

export function requestDeleteWorkingPayRow(idx: number): void {
  if (!storageService.canPerformAction('baki', 'delete')) {
    showToast('জমা হিসাব ডিলিট করার অনুমতি নেই।', 'warning');
    return;
  }
  if (!activeModalLedger) return;
  const entry = activeModalLedger.paymentEntries[idx];
  if (!entry) return;

  pendingBakiDeleteType = 'payment';
  pendingBakiDeleteIdx = idx;

  const modal = document.getElementById('modal-baki-delete-confirm');
  const confirmTextEl = document.getElementById('baki-delete-confirm-text');
  const previewEl = document.getElementById('baki-delete-item-preview');

  if (confirmTextEl) {
    confirmTextEl.textContent = 'আপনি কি নিশ্চিত যে এই বাকি হিসাবটি ডিলিট করতে চান?';
  }
  if (previewEl) {
    const formattedDate = entry.date ? toDisplayDate(entry.date, true) : 'তারিখ নেই';
    const formattedAmount = entry.amount ? `৳ ${toBengaliNumber(entry.amount.toLocaleString('en-US'))}` : '৳ ০';
    const desc = escapeHtml(entry.description || 'জমা এন্ট্রি');
    previewEl.innerHTML = `বিবরণ: <strong>${desc}</strong> • তারিখ: <strong>${formattedDate}</strong> • পরিমাণ: <strong style="color: #15803d;">${formattedAmount}</strong>`;
  }

  if (modal) modal.classList.add('active');
}

export function closeBakiDeleteModal(): void {
  const modal = document.getElementById('modal-baki-delete-confirm');
  if (modal) modal.classList.remove('active');
  pendingBakiDeleteType = null;
  pendingBakiDeleteIdx = null;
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

  const cust = storageService.findCustomerById(custId);
  if (cust) renderBakiModalContent(cust);
  lastRenderedBakiPanelCustomerId = null;
  updateBakiCardsAndSelectionOnly(true);

  closeBakiDeleteModal();
  showToast(type === 'due' ? 'বাকি হিসাবটি সফলভাবে ডিলিট করা হয়েছে' : 'জমা হিসাবটি সফলভাবে ডিলিট করা হয়েছে', 'success');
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

  const totals = calculateWorkingTotals();
  const badgeDueEl = document.getElementById('baki-modal-badge-due');
  const badgeBalanceEl = document.getElementById('baki-modal-badge-balance');
  const footDue = document.getElementById('baki-modal-foot-due');
  const footBal = document.getElementById('baki-modal-foot-balance');

  if (badgeDueEl) badgeDueEl.textContent = `মোট বাকি: ৳ ${toBengaliNumber(totals.totalDue.toLocaleString('en-US'))}`;
  if (badgeBalanceEl) badgeBalanceEl.textContent = `অবশিষ্ট বাকি: ৳ ${toBengaliNumber(totals.balance.toLocaleString('en-US'))}`;
  if (footDue) footDue.textContent = `৳ ${toBengaliNumber(totals.totalDue.toLocaleString('en-US'))}`;
  if (footBal) footBal.textContent = `৳ ${toBengaliNumber(totals.balance.toLocaleString('en-US'))}`;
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

  const cust = storageService.findCustomerById(activeModalLedger.customerId);
  if (cust) {
    renderBakiModalContent(cust);
    setTimeout(() => {
      if (!activeModalLedger) return;
      const lastIdx = activeModalLedger.paymentEntries.length - 1;
      const rowTr = document.querySelector(`tr[data-pay-idx="${lastIdx}"]`);
      if (rowTr) {
        rowTr.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        const inputAmount = rowTr.querySelector('input[inputmode="decimal"]') as HTMLInputElement | null;
        if (inputAmount) {
          inputAmount.focus();
          inputAmount.select();
        }
      }
    }, 60);
  }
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

  const totals = calculateWorkingTotals();
  const badgePaidEl = document.getElementById('baki-modal-badge-paid');
  const badgeBalanceEl = document.getElementById('baki-modal-badge-balance');
  const footPaid = document.getElementById('baki-modal-foot-paid');
  const footBal = document.getElementById('baki-modal-foot-balance');

  if (badgePaidEl) badgePaidEl.textContent = `মোট জমা: ৳ ${toBengaliNumber(totals.totalPaid.toLocaleString('en-US'))}`;
  if (badgeBalanceEl) badgeBalanceEl.textContent = `অবশিষ্ট বাকি: ৳ ${toBengaliNumber(totals.balance.toLocaleString('en-US'))}`;
  if (footPaid) footPaid.textContent = `৳ ${toBengaliNumber(totals.totalPaid.toLocaleString('en-US'))}`;
  if (footBal) footBal.textContent = `৳ ${toBengaliNumber(totals.balance.toLocaleString('en-US'))}`;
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
  lastRenderedBakiPanelCustomerId = null;
  updateBakiCardsAndSelectionOnly(true);
  showToast(`${name}-এর বাকি ও জমা হিসাব সফলভাবে সংরক্ষিত হয়েছে!`, 'success');
}

/**
 * =========================================================================
 * Quick Add Modals: Manual Due & Payment
 * =========================================================================
 */
export function openManualDueModal(preselectedCustomerId?: string): void {
  if (!storageService.canPerformAction('baki', 'create')) {
    showToast('নতুন বাকি এন্ট্রি করার অনুমতি নেই।', 'warning');
    return;
  }
  const modal = document.getElementById('add-manual-due-modal');
  if (!modal) return;

  const select = document.getElementById('manual-due-cust-select') as HTMLSelectElement | null;
  const dateInput = document.getElementById('manual-due-date-input') as HTMLInputElement | null;
  const amountInput = document.getElementById('manual-due-amount-input') as HTMLInputElement | null;
  const descInput = document.getElementById('manual-due-desc-input') as HTMLInputElement | null;

  const customers = storageService.getCustomers();
  if (select) {
    select.innerHTML = customers
      .map(
        (c) => `<option value="${c.customerId}" ${c.customerId === preselectedCustomerId ? 'selected' : ''}>
          ${escapeHtml(c.name)} (${formatCustomerCode(c.customerCode)})
        </option>`
      )
      .join('');
  }

  if (dateInput) dateInput.value = getFormattedToday();
  if (amountInput) amountInput.value = '';
  if (descInput) descInput.value = 'ম্যানুয়াল বাকি এন্ট্রি';

  modal.classList.add('active');
  setTimeout(() => {
    if (amountInput) amountInput.focus();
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
  const select = document.getElementById('manual-due-cust-select') as HTMLSelectElement | null;
  const dateInput = document.getElementById('manual-due-date-input') as HTMLInputElement | null;
  const amountInput = document.getElementById('manual-due-amount-input') as HTMLInputElement | null;
  const descInput = document.getElementById('manual-due-desc-input') as HTMLInputElement | null;

  const customerId = select ? select.value : '';
  if (!customerId) {
    alert('অনুগ্রহ করে পাইকার নির্বাচন করুন!');
    return;
  }

  const rawAmount = amountInput ? amountInput.value.trim() : '';
  const amount = Number(parseBengaliOrEnglishNumber(rawAmount)) || 0;
  if (amount <= 0) {
    alert('সঠিক টাকার অঙ্ক লিখুন!');
    if (amountInput) amountInput.focus();
    return;
  }

  const date = dateInput ? dateInput.value.trim() : getFormattedToday();
  const desc = descInput ? descInput.value.trim() : 'ম্যানুয়াল বাকি এন্ট্রি';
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
    description: desc || 'ম্যানুয়াল বাকি'
  });

  const cust = storageService.findCustomerById(customerId);
  storageService.setSelectedBakiCustomerId(customerId);
  closeManualDueModal();
  lastRenderedBakiPanelCustomerId = null;
  updateBakiCardsAndSelectionOnly(true);
  showToast(`${cust ? cust.name : 'পাইকার'}-এর হিসাবে ৳ ${toBengaliNumber(amount)} বাকি যুক্ত হয়েছে!`, 'success');
}

export function openAddPaymentModal(preselectedCustomerId?: string): void {
  if (!storageService.canPerformAction('baki', 'create')) {
    showToast('নতুন জমা এন্ট্রি করার অনুমতি নেই।', 'warning');
    return;
  }
  const modal = document.getElementById('add-payment-modal');
  if (!modal) return;

  const select = document.getElementById('payment-cust-select') as HTMLSelectElement | null;
  const dateInput = document.getElementById('payment-date-input') as HTMLInputElement | null;
  const amountInput = document.getElementById('payment-amount-input') as HTMLInputElement | null;
  const descInput = document.getElementById('payment-desc-input') as HTMLInputElement | null;

  const customers = storageService.getCustomers();
  if (select) {
    select.innerHTML = customers
      .map(
        (c) => `<option value="${c.customerId}" ${c.customerId === preselectedCustomerId ? 'selected' : ''}>
          ${escapeHtml(c.name)} (${formatCustomerCode(c.customerCode)})
        </option>`
      )
      .join('');
  }

  if (dateInput) dateInput.value = getFormattedToday();
  if (amountInput) amountInput.value = '';
  if (descInput) descInput.value = 'নগদ জমা / ক্যাশ আদায়';

  modal.classList.add('active');
  setTimeout(() => {
    if (amountInput) amountInput.focus();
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
  const select = document.getElementById('payment-cust-select') as HTMLSelectElement | null;
  const dateInput = document.getElementById('payment-date-input') as HTMLInputElement | null;
  const amountInput = document.getElementById('payment-amount-input') as HTMLInputElement | null;
  const descInput = document.getElementById('payment-desc-input') as HTMLInputElement | null;

  const customerId = select ? select.value : '';
  if (!customerId) {
    alert('অনুগ্রহ করে পাইকার নির্বাচন করুন!');
    return;
  }

  const rawAmount = amountInput ? amountInput.value.trim() : '';
  const amount = Number(parseBengaliOrEnglishNumber(rawAmount)) || 0;
  if (amount <= 0) {
    alert('সঠিক জমার টাকার অঙ্ক লিখুন!');
    if (amountInput) amountInput.focus();
    return;
  }

  const date = dateInput ? dateInput.value.trim() : getFormattedToday();
  const desc = descInput ? descInput.value.trim() : 'নগদ জমা';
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
  lastRenderedBakiPanelCustomerId = null;
  updateBakiCardsAndSelectionOnly(true);
  showToast(`${cust ? cust.name : 'পাইকার'}-এর হিসাবে ৳ ${toBengaliNumber(amount)} জমা সফল হয়েছে!`, 'success');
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


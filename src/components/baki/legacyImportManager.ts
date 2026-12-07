/**
 * Legacy Due & Payment Copy-Paste Import Manager (amararot.com Import)
 * Implements historical Due and Payment import with:
 * - Robust parser accepting Bengali & English numbers, flexible line formats, DD/MM/YYYY dates
 * - Automatic detection of composite rows with both Due and Payment columns
 * - Interactive validation & preview table (editable cells, duplicate warnings, error flags)
 * - Searchable customer selection (Party ID binding)
 * - Chronological ascending sort by date upon saving
 * - Audit log & Batch ID tracking with duplicate protection
 */

import { icon } from '@/src/lib/icons';
import { storageService } from '../../services/storage/storageService';
import {
  toBengaliNumber,
  parseBengaliOrEnglishNumber,
  englishToBengaliDigits,
  bengaliToEnglishDigits,
  escapeHtml,
  toDisplayDate,
  toCanonicalDateKey,
  parseDateStringToDate
} from '../../utils/bengali';
import { formatCustomerCode } from '../../utils/calculations';
import { showToast, renderBakiView } from './bakiManager';
import type { Customer, DueEntry, PaymentEntry } from '../../types/index';

export interface ParsedImportRow {
  id: string;
  serial: number;
  date: string;
  amount: number;
  type: 'due' | 'payment';
  description: string;
  isMissingDescription: boolean;
  hasDuplicateWarning: boolean;
  isValid: boolean;
  errorMessage?: string;
}

let activeImportType: 'due' | 'payment' = 'due';
let targetCustomerId: string = '';
let parsedRows: ParsedImportRow[] = [];
let lastExecutedBatchId: string = '';

export function openLegacyImportModal(preselectedCustId?: string): void {
  if (!storageService.canPerformAction('baki', 'create')) {
    showToast('বকেয়া ইম্পোর্ট করার অনুমতি নেই।', 'warning');
    return;
  }
  const modal = document.getElementById('modal-legacy-import');
  if (!modal) return;

  const customers = storageService.getCustomers();
  targetCustomerId = preselectedCustId || (customers.length > 0 ? customers[0].customerId : '');

  // Reset state
  parsedRows = [];
  activeImportType = 'due';

  const textarea = (document.getElementById('import-paste-textarea') ||
    document.getElementById('legacy-import-textarea')) as HTMLTextAreaElement | null;
  if (textarea) textarea.value = '';

  const searchInput = document.getElementById('import-customer-search-input') as HTMLInputElement | null;
  if (searchInput) searchInput.value = '';

  populateCustomerDropdown(customers, targetCustomerId);
  updateImportTypeTabsUI();
  hidePreviewTable();

  modal.classList.add('active');
}

export function closeLegacyImportModal(): void {
  const modal = document.getElementById('modal-legacy-import');
  if (modal) modal.classList.remove('active');
  parsedRows = [];
}

export function populateCustomerDropdown(customers: Customer[], selectedId: string): void {
  const custSelect = (document.getElementById('import-customer-select') ||
    document.getElementById('legacy-import-cust-select')) as HTMLSelectElement | null;
  if (!custSelect) return;

  custSelect.innerHTML = customers
    .map(
      (c) => `
      <option value="${c.customerId}" ${c.customerId === selectedId ? 'selected' : ''}>
        ${escapeHtml(c.name)} (কোড: ${toBengaliNumber(formatCustomerCode(c.customerCode))}) ${c.address ? `• ${escapeHtml(c.address)}` : ''}
      </option>
    `
    )
    .join('');
}

export function handleLegacyImportCustSearch(query: string): void {
  const customers = storageService.getCustomers();
  const q = (query || '').trim().toLowerCase();
  const qBengali = englishToBengaliDigits(q);
  const qEng = bengaliToEnglishDigits(q);

  const filtered = customers.filter((c) => {
    if (!q) return true;
    const name = (c.name || '').toLowerCase();
    const code = String(c.customerCode || '').toLowerCase();
    const codeBengali = toBengaliNumber(c.customerCode);
    const addr = (c.address || '').toLowerCase();
    return (
      name.includes(q) ||
      code.includes(qEng) ||
      codeBengali.includes(qBengali) ||
      addr.includes(q)
    );
  });

  const custSelect = (document.getElementById('import-customer-select') ||
    document.getElementById('legacy-import-cust-select')) as HTMLSelectElement | null;

  if (filtered.length > 0) {
    populateCustomerDropdown(filtered, filtered[0].customerId);
    targetCustomerId = filtered[0].customerId;
  } else {
    populateCustomerDropdown(customers, targetCustomerId);
  }
}

export function setLegacyImportType(type: 'due' | 'payment'): void {
  activeImportType = type;
  updateImportTypeTabsUI();
  if (parsedRows.length > 0) {
    parseAndValidatePastedText();
  }
}

function updateImportTypeTabsUI(): void {
  const tabDueBtn = (document.getElementById('import-type-btn-due') ||
    document.getElementById('legacy-import-tab-due')) as HTMLButtonElement | null;
  const tabPayBtn = (document.getElementById('import-type-btn-payment') ||
    document.getElementById('legacy-import-tab-pay')) as HTMLButtonElement | null;
  const textarea = (document.getElementById('import-paste-textarea') ||
    document.getElementById('legacy-import-textarea')) as HTMLTextAreaElement | null;

  if (activeImportType === 'due') {
    if (tabDueBtn) {
      tabDueBtn.style.backgroundColor = '#fee2e2';
      tabDueBtn.style.borderColor = '#ef4444';
      tabDueBtn.style.color = '#b91c1c';
      tabDueBtn.style.borderWidth = '2px';
    }
    if (tabPayBtn) {
      tabPayBtn.style.backgroundColor = '#ffffff';
      tabPayBtn.style.borderColor = '#cbd5e1';
      tabPayBtn.style.color = '#475569';
      tabPayBtn.style.borderWidth = '1.5px';
    }
    if (textarea && !textarea.value) {
      textarea.placeholder = `amararot.com থেকে টেবিল বা টেক্সট পেস্ট করুন। যেমন:\n1\t15/09/2026\t5000\tবাকি\t18/09/2026\t2000\tজমা\n\nঅথবা ব্লক:\n15/09/2026\n5000\nপূর্বের বাকি`;
    }
  } else {
    if (tabPayBtn) {
      tabPayBtn.style.backgroundColor = '#dcfce7';
      tabPayBtn.style.borderColor = '#15803d';
      tabPayBtn.style.color = '#15803d';
      tabPayBtn.style.borderWidth = '2px';
    }
    if (tabDueBtn) {
      tabDueBtn.style.backgroundColor = '#ffffff';
      tabDueBtn.style.borderColor = '#cbd5e1';
      tabDueBtn.style.color = '#475569';
      tabDueBtn.style.borderWidth = '1.5px';
    }
    if (textarea && !textarea.value) {
      textarea.placeholder = `amararot.com থেকে টেবিল বা টেক্সট পেস্ট করুন। যেমন:\n1\t24/09/2026\t200000\tনগদ জমা\n2\t26/09/2026\t142000\tব্যাংক জমা`;
    }
  }
}

export function handleImportCustomerChange(newCustId: string): void {
  targetCustomerId = newCustId;
  if (parsedRows.length > 0) {
    checkDuplicateWarnings();
    renderPreviewTable();
  }
}

/**
 * Helper to check if a token is a date
 */
function isDateString(str: string): boolean {
  if (!str) return false;
  const clean = bengaliToEnglishDigits(str.trim());
  return /^\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4}$/.test(clean);
}

/**
 * Standardize date to DD/MM/YYYY
 */
function normalizeDateString(str: string): string {
  const clean = bengaliToEnglishDigits(str.trim());
  const parts = clean.split(/[\/\-\.]/);
  if (parts.length === 3) {
    const day = parts[0].padStart(2, '0');
    const month = parts[1].padStart(2, '0');
    let year = parts[2];
    if (year.length === 2) year = '20' + year;
    return `${day}/${month}/${year}`;
  }
  return str;
}

/**
 * Helper to check if a token is numeric
 */
function isNumericString(str: string): boolean {
  if (!str) return false;
  const clean = str.replace(/[,\s৳tkTK]/g, '');
  const parsed = parseBengaliOrEnglishNumber(clean);
  return typeof parsed === 'number' && !isNaN(parsed) && parsed > 0;
}

function parseNumericVal(str: string): number {
  const clean = str.replace(/[,\s৳tkTK]/g, '');
  const parsed = parseBengaliOrEnglishNumber(clean);
  return typeof parsed === 'number' && !isNaN(parsed) ? parsed : 0;
}

/**
 * Check if a row is a table header row (e.g. "ক্রমিক", "বাকি তারিখ", "জমা", etc.)
 */
function isHeaderLine(line: string): boolean {
  const lower = line.toLowerCase();
  const headerKeywords = ['ক্রমিক', 'বাকি তারিখ', 'জমা তারিখ', 'বাকি টাকা', 'জমা টাকা', 'বিবরণ', 'তারিখ', 'sl', 'date', 'amount', 'due date', 'pay date'];
  let keywordMatchCount = 0;
  for (const kw of headerKeywords) {
    if (lower.includes(kw)) keywordMatchCount++;
  }
  return keywordMatchCount >= 2;
}

/**
 * Intelligent Multi-format Parser for amararot.com Copy-Pasted text
 * Handles:
 * 1. Side-by-side composite rows with both Due and Payment columns
 * 2. Single-entry rows (Due or Payment)
 * 3. Multi-line blocks
 * 4. Bengali and English digits
 */
export function parseAndValidatePastedText(): void {
  const textarea = (document.getElementById('import-paste-textarea') ||
    document.getElementById('legacy-import-textarea')) as HTMLTextAreaElement | null;
  const rawText = (textarea?.value || '').trim();

  if (!rawText) {
    showToast('অনুগ্রহ করে amararot.com থেকে কপি করা টেক্সট পেস্ট করুন', 'warning');
    return;
  }

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !isHeaderLine(l));

  if (lines.length === 0) {
    showToast('কোনো কার্যকর ডেটা পাওয়া যায়নি', 'warning');
    return;
  }

  const detectedItems: Array<{
    serial?: number;
    date: string;
    amount: number;
    type: 'due' | 'payment';
    description: string;
  }> = [];

  // Check if text is tabular (tab, multiple spaces, comma or pipe separated)
  const isTabular = lines.some((l) => l.includes('\t') || l.includes('   ') || l.includes('|') || l.includes(','));

  if (isTabular) {
    lines.forEach((line) => {
      // Split by tab, pipe, comma, or 2+ spaces
      const tokens = line
        .split(/[\t|,]+|\s{2,}/)
        .map((t) => t.trim())
        .filter((t) => t.length > 0);

      if (tokens.length === 0) return;

      // Extract all date tokens and numeric tokens in this line
      const datesFound: Array<{ token: string; index: number }> = [];
      const numbersFound: Array<{ num: number; index: number; raw: string }> = [];
      const textTokens: Array<{ text: string; index: number }> = [];

      tokens.forEach((t, idx) => {
        if (isDateString(t)) {
          datesFound.push({ token: normalizeDateString(t), index: idx });
        } else if (isNumericString(t)) {
          const val = parseNumericVal(t);
          numbersFound.push({ num: val, index: idx, raw: t });
        } else {
          textTokens.push({ text: t, index: idx });
        }
      });

      // CASE A: Composite row with 2 dates and at least 2 amounts (Due + Payment side-by-side)
      if (datesFound.length >= 2 && numbersFound.length >= 2) {
        const dueDate = datesFound[0].token;
        const payDate = datesFound[1].token;

        // Candidate amounts: filter out likely small serial numbers (< 100) if larger amounts exist
        const nonSerialNums = numbersFound.filter((n) => n.num > 100);
        const amountsToUse = nonSerialNums.length >= 2 ? nonSerialNums : numbersFound;

        const dueAmount = amountsToUse[0]?.num || 0;
        const payAmount = amountsToUse[1]?.num || 0;

        let dueDesc = 'পূর্বের বাকি (আমদানি)';
        let payDesc = 'নগদ জমা (আমদানি)';

        // Match description text before payDate to dueDesc, and after to payDesc
        const desc1 = textTokens.filter((t) => t.index < datesFound[1].index).map((t) => t.text).join(' ');
        const desc2 = textTokens.filter((t) => t.index >= datesFound[1].index).map((t) => t.text).join(' ');

        if (desc1.trim()) dueDesc = desc1.trim();
        if (desc2.trim()) payDesc = desc2.trim();

        if (dueAmount > 0) {
          detectedItems.push({
            date: dueDate,
            amount: dueAmount,
            type: 'due',
            description: dueDesc
          });
        }
        if (payAmount > 0) {
          detectedItems.push({
            date: payDate,
            amount: payAmount,
            type: 'payment',
            description: payDesc
          });
        }
        return;
      }

      // CASE B: Single date, but line has 1 date and 1 or more amounts
      if (datesFound.length === 1 && numbersFound.length >= 1) {
        const theDate = datesFound[0].token;
        // If there is a serial number at start, pick the amount
        let theAmount = numbersFound[numbersFound.length - 1].num;
        if (numbersFound.length > 1) {
          const nonSerial = numbersFound.filter((n) => n.num > 100);
          if (nonSerial.length > 0) {
            theAmount = nonSerial[0].num;
          }
        }

        const combinedText = textTokens.map((t) => t.text).join(' ');
        let detectedType: 'due' | 'payment' = activeImportType;

        const lowDesc = (combinedText + ' ' + line).toLowerCase();
        if (lowDesc.includes('পেমেন্ট') || lowDesc.includes('জমা') || lowDesc.includes('আদায়') || lowDesc.includes('payment')) {
          detectedType = 'payment';
        } else if (lowDesc.includes('বাকি') || lowDesc.includes('due')) {
          detectedType = 'due';
        }

        if (theAmount > 0) {
          detectedItems.push({
            date: theDate,
            amount: theAmount,
            type: detectedType,
            description: combinedText || (detectedType === 'due' ? 'ম্যানুয়াল বাকি' : 'নগদ জমা')
          });
        }
        return;
      }

      // CASE C: Fallback by token matching
      let fallbackDate = '';
      let fallbackAmount = 0;
      let fallbackDesc = '';
      tokens.forEach((t) => {
        if (!fallbackDate && isDateString(t)) {
          fallbackDate = normalizeDateString(t);
        } else if (!fallbackAmount && isNumericString(t)) {
          const n = parseNumericVal(t);
          if (n > 50) fallbackAmount = n;
        } else {
          fallbackDesc += (fallbackDesc ? ' ' : '') + t;
        }
      });

      if (fallbackDate && fallbackAmount > 0) {
        let detectedType: 'due' | 'payment' = activeImportType;
        const low = fallbackDesc.toLowerCase();
        if (low.includes('পেমেন্ট') || low.includes('জমা') || low.includes('আদায়')) {
          detectedType = 'payment';
        } else if (low.includes('বাকি')) {
          detectedType = 'due';
        }
        detectedItems.push({
          date: fallbackDate,
          amount: fallbackAmount,
          type: detectedType,
          description: fallbackDesc || (detectedType === 'due' ? 'ম্যানুয়াল বাকি' : 'নগদ জমা')
        });
      }
    });
  } else {
    // Block Parser: Lines grouped into records
    let curDate = '';
    let curAmount = 0;
    let curDesc = '';
    let curType: 'due' | 'payment' = activeImportType;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      if (isDateString(line)) {
        if (curDate && curAmount > 0) {
          detectedItems.push({
            date: curDate,
            amount: curAmount,
            type: curType,
            description: curDesc || (curType === 'due' ? 'ম্যানুয়াল বাকি' : 'নগদ জমা')
          });
          curDate = '';
          curAmount = 0;
          curDesc = '';
          curType = activeImportType;
        }
        curDate = normalizeDateString(line);
      } else if (isNumericString(line) && curDate && !curAmount) {
        curAmount = parseNumericVal(line);
      } else if (curDate && curAmount > 0) {
        curDesc = line;
        const low = line.toLowerCase();
        if (low.includes('পেমেন্ট') || low.includes('জমা') || low.includes('আদায়')) {
          curType = 'payment';
        } else if (low.includes('বাকি')) {
          curType = 'due';
        }
        detectedItems.push({
          date: curDate,
          amount: curAmount,
          type: curType,
          description: curDesc
        });
        curDate = '';
        curAmount = 0;
        curDesc = '';
        curType = activeImportType;
      }
    }

    if (curDate && curAmount > 0) {
      detectedItems.push({
        date: curDate,
        amount: curAmount,
        type: curType,
        description: curDesc || (curType === 'due' ? 'ম্যানুয়াল বাকি' : 'নগদ জমা')
      });
    }
  }

  if (detectedItems.length === 0) {
    showToast('সতর্কতা: কোনো বৈধ তারিখ ও টাকার অঙ্ক শনাক্ত করা যায়নি। অনুগ্রহ করে ফরম্যাট যাচাই করুন।', 'error');
    return;
  }

  // Convert to ParsedImportRow format
  parsedRows = detectedItems.map((item, idx) => {
    const isMissingDesc = !item.description || item.description.trim() === '';
    const isValid = Boolean(item.date && item.amount && item.amount > 0);
    return {
      id: `row_${Date.now()}_${idx}_${Math.random().toString(36).substr(2, 4)}`,
      serial: idx + 1,
      date: item.date || '',
      amount: item.amount || 0,
      type: item.type,
      description: item.description || '',
      isMissingDescription: isMissingDesc,
      hasDuplicateWarning: false,
      isValid,
      errorMessage: !isValid ? 'তারিখ বা টাকার অঙ্ক সঠিক নয়' : undefined
    };
  });

  checkDuplicateWarnings();
  renderPreviewTable();
  showToast(`${toBengaliNumber(parsedRows.length)} টি লেনদেন শনাক্ত করা হয়েছে! প্রিভিউ যাচাই করুন।`, 'info');
}

function checkDuplicateWarnings(): void {
  if (!targetCustomerId) return;
  const ledger = storageService.getDueLedger(targetCustomerId);

  parsedRows.forEach((row) => {
    if (row.type === 'due') {
      const isDup = ledger.dueEntries.some(
        (d) => toCanonicalDateKey(d.date) === toCanonicalDateKey(row.date) && Math.abs(d.amount - row.amount) < 0.01
      );
      row.hasDuplicateWarning = isDup;
    } else {
      const isDup = ledger.paymentEntries.some(
        (p) => toCanonicalDateKey(p.date) === toCanonicalDateKey(row.date) && Math.abs(p.amount - row.amount) < 0.01
      );
      row.hasDuplicateWarning = isDup;
    }
  });
}

function renderPreviewTable(): void {
  const container = document.getElementById('import-preview-section');
  const confirmBtn = document.getElementById('btn-confirm-legacy-import') as HTMLButtonElement | null;
  if (!container) return;

  container.style.display = 'block';

  const validCount = parsedRows.filter((r) => r.isValid).length;
  const warnCount = parsedRows.filter((r) => r.hasDuplicateWarning || r.isMissingDescription).length;
  const dueCount = parsedRows.filter((r) => r.isValid && r.type === 'due').length;
  const payCount = parsedRows.filter((r) => r.isValid && r.type === 'payment').length;
  const dueSum = parsedRows.filter((r) => r.isValid && r.type === 'due').reduce((s, r) => s + r.amount, 0);
  const paySum = parsedRows.filter((r) => r.isValid && r.type === 'payment').reduce((s, r) => s + r.amount, 0);

  if (confirmBtn) {
    confirmBtn.disabled = validCount === 0;
  }

  container.innerHTML = `
    <div style="background: #ffffff; border: 1.5px solid #cbd5e1; border-radius: 8px; padding: 12px; margin-bottom: 10px;">
      <!-- Summary Bar -->
      <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 12px;">
        <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
          <span style="background: #f0fdf4; color: #166534; border: 1.5px solid #86efac; padding: 4px 10px; border-radius: 6px; font-weight: 800; font-size: 13px;">
            মোট শনাক্ত: ${toBengaliNumber(parsedRows.length)} টি
          </span>
          <span style="background: #fee2e2; color: #b91c1c; border: 1px solid #fca5a5; padding: 4px 8px; border-radius: 6px; font-weight: 700; font-size: 12.5px;">
            ${icon('dotRed')} বাকি: ${toBengaliNumber(dueCount)} টি (৳ ${toBengaliNumber(dueSum.toLocaleString('en-US'))})
          </span>
          <span style="background: #dcfce7; color: #15803d; border: 1px solid #86efac; padding: 4px 8px; border-radius: 6px; font-weight: 700; font-size: 12.5px;">
            ${icon('dotGreen')} জমা: ${toBengaliNumber(payCount)} টি (৳ ${toBengaliNumber(paySum.toLocaleString('en-US'))})
          </span>
          ${
            warnCount > 0
              ? `<span style="background: #fef3c7; color: #92400e; border: 1px solid #fde68a; padding: 4px 8px; border-radius: 6px; font-weight: 700; font-size: 12px;">
                  ${icon('alert')} সতর্কতা: ${toBengaliNumber(warnCount)} টি
                </span>`
              : ''
          }
        </div>
        <button
          type="button"
          class="btn btn-secondary btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
          onclick="window.addEmptyImportRow()"
          style="font-size: 12px; font-weight: 700; padding: 4px 10px;"
        >
          + নতুন সারি যোগ করুন
        </button>
      </div>

      <!-- Preview Table -->
      <div style="max-height: 280px; overflow-y: auto; border: 1px solid #e2e8f0; border-radius: 6px;">
        <table style="width: 100%; border-collapse: collapse; font-size: 12.5px;">
          <thead style="background: #f1f5f9; position: sticky; top: 0; z-index: 10;">
            <tr style="border-bottom: 1.5px solid #cbd5e1; text-align: left; color: #475569;">
              <th style="padding: 6px 8px; width: 45px; text-align: center;">ক্র</th>
              <th style="padding: 6px 8px; width: 120px;">তারিখ</th>
              <th style="padding: 6px 8px; width: 110px; text-align: right;">টাকার পরিমাণ (৳)</th>
              <th style="padding: 6px 8px; width: 100px;">ধরন</th>
              <th style="padding: 6px 8px;">বিবরণ</th>
              <th style="padding: 6px 8px; width: 115px; text-align: center;">অবস্থা</th>
              <th style="padding: 6px 8px; width: 40px; text-align: center;">বাদ</th>
            </tr>
          </thead>
          <tbody>
            ${parsedRows
              .map((row, idx) => {
                let statusHtml = '';
                if (!row.isValid) {
                  statusHtml = `<span style="color: #dc2626; font-weight: 800; font-size: 11px; background: #fee2e2; border: 1px solid #fca5a5; padding: 2px 4px; border-radius: 4px;">${icon('circleX')} ত্রুটি</span>`;
                } else if (row.hasDuplicateWarning) {
                  statusHtml = `<span style="color: #b45309; font-weight: 700; font-size: 11px; background: #fef3c7; border: 1px solid #fde68a; padding: 2px 4px; border-radius: 4px;" title="একই তারিখ ও টাকার অঙ্ক বিদ্যমান">${icon('alert')} ডুপ্লিকেট?</span>`;
                } else if (row.isMissingDescription) {
                  statusHtml = `<span style="color: #92400e; font-weight: 700; font-size: 11px; background: #ffedd5; border: 1px solid #fed7aa; padding: 2px 4px; border-radius: 4px;">${icon('alert')} নোট নেই</span>`;
                } else {
                  statusHtml = `<span style="color: #15803d; font-weight: 700; font-size: 11px; background: #dcfce7; border: 1px solid #bbf7d0; padding: 2px 4px; border-radius: 4px;">${icon('check')} সঠিক</span>`;
                }

                return `
                  <tr style="border-bottom: 1px solid #f1f5f9; background: ${row.hasDuplicateWarning ? '#fffbeb' : '#ffffff'};">
                    <td style="padding: 4px 6px; text-align: center; font-weight: 700; color: #64748b;">
                      ${toBengaliNumber(idx + 1)}
                    </td>
                    <td style="padding: 4px 6px;">
                      <input
                        type="text"
                        class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
                        value="${escapeHtml(row.date)}"
                        onchange="window.updateImportRowField('${row.id}', 'date', this.value)"
                        style="font-size: 12px; padding: 2px 4px; width: 100%; font-weight: 600;"
                      />
                    </td>
                    <td style="padding: 4px 6px;">
                      <input
                        type="text"
                        class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
                        value="${row.amount}"
                        onchange="window.updateImportRowField('${row.id}', 'amount', this.value)"
                        style="font-size: 13px; padding: 2px 4px; width: 100%; font-weight: 800; text-align: right; color: ${row.type === 'due' ? '#b91c1c' : '#15803d'};"
                      />
                    </td>
                    <td style="padding: 4px 6px;">
                      <select
                        class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
                        onchange="window.updateImportRowField('${row.id}', 'type', this.value)"
                        style="font-size: 12px; padding: 2px 4px; width: 100%; font-weight: 700; color: ${row.type === 'due' ? '#b91c1c' : '#15803d'};"
                      >
                        <option value="due" ${row.type === 'due' ? 'selected' : ''}>বাকি</option>
                        <option value="payment" ${row.type === 'payment' ? 'selected' : ''}>জমা</option>
                      </select>
                    </td>
                    <td style="padding: 4px 6px;">
                      <input
                        type="text"
                        class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
                        value="${escapeHtml(row.description)}"
                        placeholder="বিবরণ..."
                        onchange="window.updateImportRowField('${row.id}', 'description', this.value)"
                        style="font-size: 12px; padding: 2px 4px; width: 100%;"
                      />
                    </td>
                    <td style="padding: 4px 6px; text-align: center;">
                      ${statusHtml}
                    </td>
                    <td style="padding: 4px 6px; text-align: center;">
                      <button
                        type="button"
                        class="btn-row-delete [#chalan-items-table_&]:w-8.5! [#chalan-items-table_&]:h-8.5! [#chalan-items-table_&]:text-[16px]! max-lg:[#chalan-items-table_&]:w-9.5! max-lg:[#chalan-items-table_&]:h-9.5! max-lg:[#chalan-items-table_&]:text-[17px]! p-1 bg-transparent [border:none] text-[#94a3b8] cursor-pointer [&&]:rounded-sm inline-flex items-center justify-center [transition:color_0.15s_ease,background-color_0.15s_ease] text-[14px] w-6.5 h-6.5 hover:text-[#ef4444] hover:bg-[#fee2e2] print:hidden! not-print:[#view-toka_&]:w-7 not-print:[#view-toka_&]:h-7 not-print:[#view-toka_&]:text-[16px] not-print:[#view-toka_&]:mt-1.5"
                        onclick="window.deleteImportRow('${row.id}')"
                        title="এই সারিটি বাদ দিন"
                        style="color: #ef4444; border: none; background: transparent; cursor: pointer; font-size: 14px;"
                      >
                        ${icon('x')}
                      </button>
                    </td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function hidePreviewTable(): void {
  const container = document.getElementById('import-preview-section');
  const confirmBtn = document.getElementById('btn-confirm-legacy-import') as HTMLButtonElement | null;
  if (container) container.style.display = 'none';
  if (confirmBtn) confirmBtn.disabled = true;
}

export function updateImportRowField(
  rowId: string,
  field: 'date' | 'amount' | 'type' | 'description',
  value: string
): void {
  const row = parsedRows.find((r) => r.id === rowId);
  if (!row) return;

  if (field === 'date') {
    row.date = value.trim();
    row.isValid = isDateString(row.date) && row.amount > 0;
  } else if (field === 'amount') {
    const parsed = Number(parseBengaliOrEnglishNumber(value));
    row.amount = !isNaN(parsed) && parsed > 0 ? parsed : 0;
    row.isValid = isDateString(row.date) && row.amount > 0;
  } else if (field === 'type') {
    row.type = value === 'payment' ? 'payment' : 'due';
  } else if (field === 'description') {
    row.description = value.trim();
    row.isMissingDescription = !row.description;
  }

  checkDuplicateWarnings();
  renderPreviewTable();
}

export function deleteImportRow(rowId: string): void {
  parsedRows = parsedRows.filter((r) => r.id !== rowId);
  checkDuplicateWarnings();
  renderPreviewTable();
}

export function addEmptyImportRow(): void {
  const newRow: ParsedImportRow = {
    id: `row_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
    serial: parsedRows.length + 1,
    date: toDisplayDate(new Date(), false),
    amount: 1000,
    type: activeImportType,
    description: activeImportType === 'due' ? 'ম্যানুয়াল বাকি' : 'নগদ জমা',
    isMissingDescription: false,
    hasDuplicateWarning: false,
    isValid: true
  };
  parsedRows.push(newRow);
  checkDuplicateWarnings();
  renderPreviewTable();
}

/**
 * Confirm and Save Imported Rows to Customer's Due & Payment Ledgers
 * Sorts them chronologically in ascending order
 */
export function confirmSaveLegacyImport(): void {
  if (!storageService.canPerformAction('baki', 'create')) {
    showToast('বকেয়া ইম্পোর্ট সংরক্ষণের অনুমতি নেই।', 'warning');
    closeLegacyImportModal();
    return;
  }
  const cust = storageService.findCustomerById(targetCustomerId);
  if (!cust) {
    showToast('অনুগ্রহ করে সঠিক পাইকার নির্বাচন করুন', 'error');
    return;
  }

  const validRows = parsedRows.filter((r) => r.isValid && r.amount > 0 && r.date);
  if (validRows.length === 0) {
    showToast('সেভ করার মতো কোনো বৈধ সারি পাওয়া যায়নি!', 'error');
    return;
  }

  const batchId = `imp_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
  if (lastExecutedBatchId === batchId) {
    showToast('এই ব্যাচটি ইতিমধ্যে সেভ করা হয়েছে!', 'warning');
    return;
  }

  const beforeSummary = storageService.getWholesalerDueSummary(cust.customerId);
  const ledger = storageService.getDueLedger(cust.customerId);
  const nowIso = new Date().toISOString();

  let dueImportCount = 0;
  let paymentImportCount = 0;
  let dueImportTotal = 0;
  let paymentImportTotal = 0;

  validRows.forEach((r, idx) => {
    if (r.type === 'due') {
      const newDue: DueEntry = {
        id: `due_imp_${Date.now()}_${idx}_${Math.random().toString(36).substr(2, 3)}`,
        customerId: cust.customerId,
        serial: ledger.dueEntries.length + 1,
        date: toDisplayDate(r.date),
        amount: Math.round(r.amount * 100) / 100,
        description: r.description ? r.description.trim() : 'ম্যানুয়াল বাকি (আমদানি)',
        createdAt: nowIso,
        importBatchId: batchId,
        source: 'legacy_import'
      };
      ledger.dueEntries.push(newDue);
      dueImportCount++;
      dueImportTotal += newDue.amount;
    } else {
      const newPay: PaymentEntry = {
        id: `pay_imp_${Date.now()}_${idx}_${Math.random().toString(36).substr(2, 3)}`,
        customerId: cust.customerId,
        serial: ledger.paymentEntries.length + 1,
        date: toDisplayDate(r.date),
        amount: Math.round(r.amount * 100) / 100,
        description: r.description ? r.description.trim() : 'ম্যানুয়াল পেমেন্ট (আমদানি)',
        createdAt: nowIso,
        importBatchId: batchId,
        source: 'legacy_import'
      };
      ledger.paymentEntries.push(newPay);
      paymentImportCount++;
      paymentImportTotal += newPay.amount;
    }
  });

  // Sort chronologically ascending and re-index serial numbers
  ledger.dueEntries = storageService.sortEntriesAscending(ledger.dueEntries);
  ledger.dueEntries.forEach((e, idx) => {
    e.serial = idx + 1;
  });
  ledger.paymentEntries = storageService.sortEntriesAscending(ledger.paymentEntries);
  ledger.paymentEntries.forEach((e, idx) => {
    e.serial = idx + 1;
  });

  storageService.saveDueLedgers();
  storageService.recordAudit(
    'LEGACY_IMPORT',
    batchId,
    null,
    {
      customerId: cust.customerId,
      customerName: cust.name,
      dueCount: dueImportCount,
      dueTotal: dueImportTotal,
      paymentCount: paymentImportCount,
      paymentTotal: paymentImportTotal
    }
  );

  lastExecutedBatchId = batchId;
  closeLegacyImportModal();
  renderBakiView();

  const afterSummary = storageService.getWholesalerDueSummary(cust.customerId);

  showToast(
    `${cust.name}-এর একাউন্টে ${toBengaliNumber(dueImportCount + paymentImportCount)} টি লেনদেন সফলভাবে আমদানি করা হয়েছে!`,
    'success'
  );

  openImportResultModal({
    customerName: cust.name,
    customerCode: cust.customerCode,
    batchId,
    dueCount: dueImportCount,
    paymentCount: paymentImportCount,
    dueTotal: dueImportTotal,
    paymentTotal: paymentImportTotal,
    beforeNet: beforeSummary.balance,
    afterNet: afterSummary.balance
  });
}

function openImportResultModal(data: {
  customerName: string;
  customerCode: string;
  batchId: string;
  dueCount: number;
  paymentCount: number;
  dueTotal: number;
  paymentTotal: number;
  beforeNet: number;
  afterNet: number;
}): void {
  const modal = document.getElementById('modal-legacy-import-result');
  if (!modal) return;

  const contentEl =
    document.getElementById('import-result-modal-body') ||
    document.getElementById('legacy-import-result-content');

  if (contentEl) {
    contentEl.innerHTML = `
      <div style="text-align: center; margin-bottom: 14px;">
        <div style="font-size: 38px;">${icon('party')}</div>
        <h3 style="font-size: 18px; font-weight: 800; color: #15803d; margin: 6px 0;">আমদানি সফলভাবে সম্পন্ন হয়েছে!</h3>
        <p style="font-size: 13px; color: #475569;">
          পাইকার <strong>${escapeHtml(data.customerName)}</strong> (কোড: ${toBengaliNumber(formatCustomerCode(data.customerCode))})-এর লেনদেন ইতিহাসে তথ্য সংরক্ষিত হয়েছে।
        </p>
      </div>
      <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; font-size: 13px; line-height: 1.6; margin-bottom: 14px;">
        <div style="display: flex; justify-content: space-between;">
          <span>মোট আমদানি করা বাকি এন্ট্রি:</span>
          <strong>${toBengaliNumber(data.dueCount)} টি (৳ ${toBengaliNumber(data.dueTotal.toLocaleString('en-US'))})</strong>
        </div>
        <div style="display: flex; justify-content: space-between;">
          <span>মোট আমদানি করা জমা এন্ট্রি:</span>
          <strong>${toBengaliNumber(data.paymentCount)} টি (৳ ${toBengaliNumber(data.paymentTotal.toLocaleString('en-US'))})</strong>
        </div>
        <div style="border-top: 1px dashed #cbd5e1; margin: 8px 0; padding-top: 8px;"></div>
        <div style="display: flex; justify-content: space-between;">
          <span>পূর্বের নিট বাকি:</span>
          <span style="font-weight: 700;">৳ ${toBengaliNumber(data.beforeNet.toLocaleString('en-US'))}</span>
        </div>
        <div style="display: flex; justify-content: space-between; font-size: 14.5px; font-weight: 800; color: #15803d;">
          <span>নতুন চূড়ান্ত নিট বাকি:</span>
          <span>৳ ${toBengaliNumber(data.afterNet.toLocaleString('en-US'))}</span>
        </div>
        <div style="font-size: 11px; color: #94a3b8; margin-top: 6px;">
          ব্যাচ আইডি: ${escapeHtml(data.batchId)}
        </div>
      </div>
    `;
  }
  modal.classList.add('active');
}

export function closeImportResultModal(): void {
  const modal = document.getElementById('modal-legacy-import-result');
  if (modal) modal.classList.remove('active');
}

// Global window registrations
if (typeof window !== 'undefined') {
  const g = window as any;
  g.openLegacyImportModal = openLegacyImportModal;
  g.closeLegacyImportModal = closeLegacyImportModal;
  g.setLegacyImportType = setLegacyImportType;
  g.handleImportCustomerChange = handleImportCustomerChange;
  g.handleLegacyImportCustSearch = handleLegacyImportCustSearch;
  g.parseAndValidatePastedText = parseAndValidatePastedText;
  g.updateImportRowField = updateImportRowField;
  g.deleteImportRow = deleteImportRow;
  g.addEmptyImportRow = addEmptyImportRow;
  g.confirmSaveLegacyImport = confirmSaveLegacyImport;
  g.closeImportResultModal = closeImportResultModal;
}

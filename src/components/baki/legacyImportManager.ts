/**
 * Legacy Due & Payment Copy-Paste Import Manager (amararot.com Import)
 * Implements historical Due and Payment import with:
 * - Robust parser accepting Bengali & English numbers, flexible line formats, DD/MM/YYYY dates
 * - Automatic detection of composite rows with both Due and Payment columns
 * - Interactive validation & preview table (editable cells, duplicate warnings, error flags)
 * - Searchable customer selection (Party ID binding)
 * - Chronological ascending sort by date upon saving
 * - Audit log & Batch ID tracking with duplicate protection
 *
 * The modal contents are rendered by React (LegacyImportModal) from getLegacyImportViewModel();
 * state changes call invalidateView('baki-import').
 */

import { invalidateView } from '@/src/lib/viewStore';
import { storageService } from '../../services/storage/storageService';
import {
  toBengaliNumber,
  parseBengaliOrEnglishNumber,
  englishToBengaliDigits,
  bengaliToEnglishDigits,
  toDisplayDate,
  toCanonicalDateKey
} from '../../utils/bengali';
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

export interface ImportResultData {
  customerName: string;
  customerCode: string;
  batchId: string;
  dueCount: number;
  paymentCount: number;
  dueTotal: number;
  paymentTotal: number;
  beforeNet: number;
  afterNet: number;
}

export interface LegacyImportViewModel {
  importType: 'due' | 'payment';
  targetCustomerId: string;
  customerOptions: Customer[];
  searchQuery: string;
  pasteText: string;
  previewVisible: boolean;
  rows: ParsedImportRow[];
  validCount: number;
  warnCount: number;
  dueCount: number;
  payCount: number;
  dueSum: number;
  paySum: number;
  result: ImportResultData | null;
}

let activeImportType: 'due' | 'payment' = 'due';
let targetCustomerId: string = '';
let parsedRows: ParsedImportRow[] = [];
let lastExecutedBatchId: string = '';
let customerSearchQuery = '';
let customerOptions: Customer[] = [];
let pasteText = '';
let previewVisible = false;
let importResult: ImportResultData | null = null;

function refreshImportModal(): void {
  invalidateView('baki-import');
}

/** Pure data for the legacy import + result modals (no DOM). */
export function getLegacyImportViewModel(): LegacyImportViewModel {
  const valid = parsedRows.filter((r) => r.isValid);
  const dues = valid.filter((r) => r.type === 'due');
  const pays = valid.filter((r) => r.type === 'payment');
  return {
    importType: activeImportType,
    targetCustomerId,
    customerOptions,
    searchQuery: customerSearchQuery,
    pasteText,
    previewVisible,
    rows: parsedRows,
    validCount: valid.length,
    warnCount: parsedRows.filter((r) => r.hasDuplicateWarning || r.isMissingDescription).length,
    dueCount: dues.length,
    payCount: pays.length,
    dueSum: dues.reduce((s, r) => s + r.amount, 0),
    paySum: pays.reduce((s, r) => s + r.amount, 0),
    result: importResult,
  };
}

export function setLegacyImportPasteText(text: string): void {
  pasteText = text;
  refreshImportModal();
}

export function openLegacyImportModal(preselectedCustId?: string): void {
  if (!storageService.canPerformAction('baki', 'create')) {
    showToast('বকেয়া ইম্পোর্ট করার অনুমতি নেই।', 'warning');
    return;
  }
  const modal = document.getElementById('modal-legacy-import');
  if (!modal) return;

  const customers = storageService.getCustomers();
  targetCustomerId = preselectedCustId || (customers.length > 0 ? customers[0].customerId : '');

  // Reset state
  parsedRows = [];
  activeImportType = 'due';
  pasteText = '';
  customerSearchQuery = '';
  previewVisible = false;

  populateCustomerDropdown(customers, targetCustomerId);

  modal.classList.add('active');
}

export function closeLegacyImportModal(): void {
  const modal = document.getElementById('modal-legacy-import');
  if (modal) modal.classList.remove('active');
  parsedRows = [];
  refreshImportModal();
}

export function populateCustomerDropdown(customers: Customer[], selectedId: string): void {
  customerOptions = customers;
  targetCustomerId = selectedId;
  refreshImportModal();
}

export function handleLegacyImportCustSearch(query: string): void {
  customerSearchQuery = query;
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

  if (filtered.length > 0) {
    populateCustomerDropdown(filtered, filtered[0].customerId);
  } else {
    populateCustomerDropdown(customers, targetCustomerId);
  }
}

export function setLegacyImportType(type: 'due' | 'payment'): void {
  activeImportType = type;
  refreshImportModal();
  if (parsedRows.length > 0) {
    parseAndValidatePastedText();
  }
}

export function handleImportCustomerChange(newCustId: string): void {
  targetCustomerId = newCustId;
  if (parsedRows.length > 0) {
    checkDuplicateWarnings();
    renderPreviewTable();
  } else {
    refreshImportModal();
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
  const rawText = (pasteText || '').trim();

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
  previewVisible = true;
  refreshImportModal();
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
function openImportResultModal(data: ImportResultData): void {
  const modal = document.getElementById('modal-legacy-import-result');
  if (!modal) return;
  importResult = data;
  refreshImportModal();
  modal.classList.add('active');
}

export function closeImportResultModal(): void {
  const modal = document.getElementById('modal-legacy-import-result');
  if (modal) modal.classList.remove('active');
}

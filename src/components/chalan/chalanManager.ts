/**
 * Chalan (কাঁচি বিক্রয় চালান) Manager
 * Implements Kachi-specific sales chalan with:
 * - Direct opening from specific Kachi
 * - 4-column sales table: দর, বিরা, মোট টাকা
 * - Auto-calculated 12% commission
 * - User-editable expenses: পানি, হাসিল, ভাড়া, বেচাল, অন্যান্য
 * - Clear calculation: পণ্যমূল্য - মোট কর্তন + বৃদ্ধি - হাওলাদ = সর্বমোট টাকা
 * - Two identical copies on single physical A4 page
 */

import { toast } from 'sonner';
import { icon } from '@/src/lib/icons';
import { storageService } from '../../services/storage/storageService';
import { authService } from '../../services/auth/authService';
import {
  toBengaliNumber,
  getFormattedBengaliDate,
  getFormattedBengaliTime,
  parseBengaliOrEnglishNumber,
  englishToBengaliDigits,
  bengaliToEnglishDigits,
  escapeHtml,
  getFormattedToday
} from '../../utils/bengali';
import {
  calculateChalanCommission,
  calculateTotalChalanDeductions,
  calculateChalanAfterKorton,
  calculateChalanAfterHowlad,
  calculateChalanWithBriddhi,
  calculateChalanFinalGrandTotal,
  calculateChalanGrandTotal,
  formatCurrency
} from '../../utils/calculations';
import { switchView } from '../common/navigation';
import type {
  Kachi,
  ChalanDeductions,
  ChalanRow,
  ChalanSupplierInfo,
  ChalanPermissionConfig,
  ChalanRecord,
  UserRole
} from '../../types/index';

export const CHALAN_EXPENSE_FIELDS: Array<{ key: keyof ChalanDeductions; label: string }> = [
  { key: 'pani', label: 'পানি' },
  { key: 'hasil', label: 'হাসিল' },
  { key: 'bhara', label: 'ভাড়া' },
  { key: 'bechal', label: 'বেচাল' },
  { key: 'onnano', label: 'কুলি' },
];

// --- Chalan Hub State ---
const CHALAN_HUB_PAGE_SIZE = 50;
let chalanActiveSubView: 'hub' | 'sheet' = 'hub';
let chalanDateFilterMode: 'today' | 'all' | 'custom' | 'range' = 'today';
let chalanCustomDateVal = '';
let chalanDateRangeVal: { from: string; to: string } = { from: '', to: '' };
let chalanStaffFilterVal = 'all';
let chalanSearchQueryVal = '';
let chalanHubRenderLimit = CHALAN_HUB_PAGE_SIZE;
let chalanSearchDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let pendingChalanPrintSync: { timer: ReturnType<typeof setTimeout> | null; kachiId: string } | null = null;
let isModeratorPermsOpen = false;
let chalanLastRenderedUserId: string | null = null;

export function flushPendingChalanPrintRender(): void {
  if (!pendingChalanPrintSync) return;
  if (pendingChalanPrintSync.timer) {
    clearTimeout(pendingChalanPrintSync.timer);
  }
  const targetKachiId = pendingChalanPrintSync.kachiId;
  pendingChalanPrintSync = null;
  const kachi = storageService.findKachiById(targetKachiId);
  if (kachi && storageService.canAccessKachiForCurrentUser(kachi)) {
    renderChalanPrintCopies(kachi);
  }
}

function scheduleChalanPrintCopiesSync(kachiId: string): void {
  if (pendingChalanPrintSync?.timer) {
    clearTimeout(pendingChalanPrintSync.timer);
  }
  const timer = setTimeout(() => {
    pendingChalanPrintSync = null;
    const kachi = storageService.findKachiById(kachiId);
    if (kachi && storageService.canAccessKachiForCurrentUser(kachi)) {
      renderChalanPrintCopies(kachi);
    }
  }, 180);
  pendingChalanPrintSync = { timer, kachiId };
}

export function loadMoreChalanHubRows(): void {
  chalanHubRenderLimit += CHALAN_HUB_PAGE_SIZE;
  renderChalanHubRowsOnly();
}

export function openChalanHub(): void {
  chalanActiveSubView = 'hub';
  renderChalanView(undefined, 'hub');
}

export function openChalanSheet(kachiId: string): void {
  if (!storageService.canPerformAction('chalan', 'view')) {
    toast.warning('আপনার অ্যাকাউন্টে চালান দেখার অনুমতি নেই।');
    return;
  }
  const targetKachi = storageService.findKachiById(kachiId);
  if (targetKachi && !storageService.canAccessKachiForCurrentUser(targetKachi)) {
    toast.warning('অননুমোদিত: অন্য স্টাফের চালান দেখা বা পরিবর্তন করা যাবে না।');
    chalanActiveSubView = 'hub';
    renderChalanView(undefined, 'hub');
    return;
  }
  chalanActiveSubView = 'sheet';
  storageService.setSelectedChalanKachiId(kachiId);
  renderChalanView(kachiId, 'sheet');
}

export function printChalanDirect(kachiId: string): void {
  if (!storageService.canPerformAction('chalan', 'print')) {
    toast.warning('আপনার অ্যাকাউন্টে চালান প্রিন্ট করার অনুমতি নেই।');
    return;
  }
  const targetKachi = storageService.findKachiById(kachiId);
  if (!targetKachi || !storageService.canAccessKachiForCurrentUser(targetKachi)) {
    toast.warning('অননুমোদিত: অন্য স্টাফের চালান প্রিন্ট করা যাবে না।');
    return;
  }
  storageService.setSelectedChalanKachiId(kachiId);
  renderChalanView(kachiId, 'sheet');
  setTimeout(() => {
    handleChalanPrint();
  }, 150);
}

export function setChalanDateFilterMode(mode: 'today' | 'all' | 'custom' | 'range'): void {
  chalanDateFilterMode = mode;
  chalanHubRenderLimit = CHALAN_HUB_PAGE_SIZE;
  renderChalanHub();
}

export function applyChalanCustomDate(val: string): void {
  chalanCustomDateVal = (val || '').trim();
  chalanHubRenderLimit = CHALAN_HUB_PAGE_SIZE;
  renderChalanHub();
}

export function applyChalanDateRange(from: string, to: string): void {
  chalanDateRangeVal = { from: (from || '').trim(), to: (to || '').trim() };
  chalanHubRenderLimit = CHALAN_HUB_PAGE_SIZE;
  renderChalanHub();
}

export function setChalanStaffFilter(staff: string): void {
  chalanStaffFilterVal = (staff || 'all').trim();
  chalanHubRenderLimit = CHALAN_HUB_PAGE_SIZE;
  renderChalanHub();
}

export function setChalanSearchQuery(query: string): void {
  chalanSearchQueryVal = (query || '').trim();
  chalanHubRenderLimit = CHALAN_HUB_PAGE_SIZE;

  const searchInput = document.getElementById('chalan-search-input') as HTMLInputElement | null;
  if (searchInput && query === '' && searchInput.value !== '') {
    searchInput.value = '';
    searchInput.focus();
  }
  const resetBtn = document.getElementById('chalan-search-reset-btn');
  if (resetBtn) {
    resetBtn.style.display = chalanSearchQueryVal ? 'inline-flex' : 'none';
  }

  if (chalanSearchDebounceTimer) {
    clearTimeout(chalanSearchDebounceTimer);
    chalanSearchDebounceTimer = null;
  }

  const hasHubDom = Boolean(document.getElementById('chalan-hub-tbody'));
  if (!hasHubDom) {
    renderChalanHub();
    return;
  }

  if (!chalanSearchQueryVal) {
    renderChalanHubRowsOnly();
    return;
  }

  chalanSearchDebounceTimer = setTimeout(() => {
    chalanSearchDebounceTimer = null;
    renderChalanHubRowsOnly();
  }, 100);
}

export function toggleModeratorPermsPanel(): void {
  isModeratorPermsOpen = !isModeratorPermsOpen;
  renderChalanHub();
}

export function handleToggleModeratorPerm(permKey: keyof ChalanPermissionConfig, val: boolean): void {
  storageService.saveModeratorChalanPermissions({ [permKey]: val });
  renderChalanHub();
}

function formatCurrencyBengali(amount: number | string): string {
  const parsed = typeof amount === 'number' ? amount : (parseBengaliOrEnglishNumber(amount) || 0);
  const val = typeof parsed === 'number' && !isNaN(parsed) ? parsed : 0;
  const formatted = val.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return toBengaliNumber(formatted);
}

export function formatPrintNumberBengali(amount: number | string | null | undefined): string {
  if (amount === null || amount === undefined || amount === '') return '০';
  const parsed = typeof amount === 'number' ? amount : (parseBengaliOrEnglishNumber(amount) || 0);
  const num = typeof parsed === 'number' && !isNaN(parsed) ? parsed : 0;
  if (num === 0) return '০';
  const hasDecimals = num % 1 !== 0;
  const formatted = hasDecimals
    ? num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : num.toLocaleString('en-US');
  return toBengaliNumber(formatted);
}

export function formatPrintDeductionVal(amount: number | string | null | undefined): string {
  if (amount === null || amount === undefined || String(amount).trim() === '') return '';
  const parsed = typeof amount === 'number' ? amount : parseBengaliOrEnglishNumber(amount);
  if (typeof parsed !== 'number' || isNaN(parsed)) return '';
  const num: number = parsed;
  const hasDecimals = num % 1 !== 0;
  const formatted = hasDecimals
    ? num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : num.toLocaleString('en-US');
  return toBengaliNumber(formatted);
}

export function openChalanView(kachiId?: string, forcedMode?: 'hub' | 'sheet'): void {
  if (!storageService.canPerformAction('chalan', 'view')) {
    toast.warning('আপনার অ্যাকাউন্টে চালান দেখার অনুমতি নেই।');
    return;
  }
  if (kachiId) {
    const targetKachi = storageService.findKachiById(kachiId);
    if (targetKachi && !storageService.canAccessKachiForCurrentUser(targetKachi)) {
      toast.warning('অননুমোদিত: অন্য স্টাফের চালান দেখা বা পরিবর্তন করা যাবে না।');
      return;
    }
    chalanActiveSubView = 'sheet';
    storageService.setSelectedChalanKachiId(kachiId);
  } else if (forcedMode) {
    chalanActiveSubView = forcedMode;
  } else {
    chalanActiveSubView = 'hub';
  }
  switchView('chalan', kachiId);
}

export function updateChalanLiveCalculations(kachiId: string): void {
  const kachi = storageService.findKachiById(kachiId);
  if (!kachi || !storageService.canAccessKachiForCurrentUser(kachi)) return;

  const workingRows = storageService.getChalanWorkingRows(kachiId);
  let totalBira = 0;
  let ponnoMulya = 0;

  workingRows.forEach((r) => {
    const q = Number(parseBengaliOrEnglishNumber(r.quantity)) || 0;
    const rate = Number(parseBengaliOrEnglishNumber(r.rate)) || 0;
    totalBira += q;
    ponnoMulya += q * rate;
  });

  const deductions = storageService.getChalanDeductions(kachiId);
  const rawPct = deductions.commissionPercent !== undefined && deductions.commissionPercent !== ''
    ? Number(parseBengaliOrEnglishNumber(deductions.commissionPercent))
    : 12;
  const pct = !isNaN(rawPct) && rawPct >= 0 ? rawPct : 12;
  const commission = calculateChalanCommission(ponnoMulya, pct);
  const totalDeductions = calculateTotalChalanDeductions(commission, deductions);

  const afterKorton = calculateChalanAfterKorton(ponnoMulya, totalDeductions);
  const numHowlad = Number(parseBengaliOrEnglishNumber(deductions.howlad)) || 0;
  const numBriddhi = Number(parseBengaliOrEnglishNumber(deductions.briddhi)) || 0;
  const afterHowlad = calculateChalanAfterHowlad(afterKorton, numHowlad);
  const withBriddhi = calculateChalanWithBriddhi(afterKorton, numBriddhi);
  const sorbomot = calculateChalanGrandTotal(ponnoMulya, totalDeductions, numBriddhi, numHowlad);

  const komishonDisplay = (document.getElementById('deduct-commission-display') ||
    document.getElementById('deduct-komishon-input')) as HTMLInputElement | null;
  if (komishonDisplay) {
    komishonDisplay.value = formatCurrencyBengali(commission);
  }

  const pctBengali = toBengaliNumber(pct);
  const badgeTag = document.getElementById('deduct-commission-rate-tag');
  if (badgeTag) badgeTag.textContent = `হার: ${pctBengali}%`;
  const badgeHeader = document.getElementById('chalan-commission-badge-text');
  if (badgeHeader) badgeHeader.textContent = `কমিশন: ${pctBengali}%`;
  const hintEl = document.getElementById('deduct-commission-hint');
  if (hintEl) hintEl.textContent = `মোট পণ্যমূল্যের ${pctBengali}% কমিশন`;

  const statRows = document.getElementById('chalan-stat-rows');
  const statQty = document.getElementById('chalan-stat-qty');
  const statTotal = document.getElementById('chalan-stat-total');
  if (statRows) statRows.textContent = toBengaliNumber(workingRows.length) + ' টি';
  if (statQty) statQty.textContent = toBengaliNumber(totalBira);
  if (statTotal) statTotal.textContent = '৳ ' + formatCurrencyBengali(ponnoMulya);

  const footerBira = document.getElementById('chalan-total-bira-display');
  const footerPonno = document.getElementById('chalan-ponno-mulya-display');
  if (footerBira) footerBira.textContent = toBengaliNumber(totalBira);
  if (footerPonno) footerPonno.textContent = '৳ ' + formatCurrencyBengali(ponnoMulya);

  const inlineAfterKorton = document.getElementById('chalan-after-korton-inline');
  if (inlineAfterKorton) inlineAfterKorton.textContent = '৳ ' + formatCurrencyBengali(afterKorton);

  const summaryPonno = document.getElementById('chalan-summary-ponno');
  const summaryBiraNote = document.getElementById('chalan-summary-bira-note');
  const summaryKorton = document.getElementById('chalan-summary-korton');
  const summaryKortonNote = document.getElementById('chalan-summary-korton-note');
  const summaryAfterKorton = document.getElementById('chalan-summary-after-korton');
  const summaryBriddhi = document.getElementById('chalan-summary-briddhi');
  const summaryWithBriddhi = document.getElementById('chalan-summary-with-briddhi');
  const summaryHowlad = document.getElementById('chalan-summary-howlad');
  const summaryAfterHowlad = document.getElementById('chalan-summary-after-howlad');
  const summarySorbomot = document.getElementById('chalan-summary-sorbomot');

  if (summaryPonno) summaryPonno.textContent = '৳ ' + formatCurrencyBengali(ponnoMulya);
  if (summaryBiraNote) summaryBiraNote.textContent = `মোট বিরা: ${toBengaliNumber(totalBira)}`;
  if (summaryKorton) summaryKorton.textContent = '৳ ' + formatCurrencyBengali(totalDeductions);
  if (summaryKortonNote) summaryKortonNote.textContent = `কমিশন (${pctBengali}%) + খরচ`;
  if (summaryAfterKorton) summaryAfterKorton.textContent = '৳ ' + formatCurrencyBengali(afterKorton);
  if (summaryHowlad) summaryHowlad.textContent = '৳ ' + formatCurrencyBengali(numHowlad);
  if (summaryAfterHowlad) summaryAfterHowlad.textContent = '৳ ' + formatCurrencyBengali(afterHowlad);
  if (summaryBriddhi) summaryBriddhi.textContent = '৳ ' + formatCurrencyBengali(numBriddhi);
  if (summaryWithBriddhi) summaryWithBriddhi.textContent = '৳ ' + formatCurrencyBengali(withBriddhi);
  if (summarySorbomot) summarySorbomot.textContent = '৳ ' + formatCurrencyBengali(sorbomot);

  scheduleChalanPrintCopiesSync(kachiId);
}

export function handleDeductionChange(field: keyof ChalanDeductions, value: string): void {
  if (!storageService.canPerformAction('chalan', 'edit')) return;
  const kachiId = storageService.getSelectedChalanKachiId();
  if (!kachiId || !storageService.canAccessKachiForCurrentUser(storageService.findKachiById(kachiId))) return;

  const bengaliVal = englishToBengaliDigits(value).replace(/[^০-৯0-9.,\-]/g, '');
  const inputElem = (field === 'commissionPercent'
    ? document.getElementById('deduct-commission-percent-input')
    : document.getElementById(`deduct-${field}-input`)) as HTMLInputElement | null;

  if (inputElem && inputElem.value !== bengaliVal) {
    const selStart = inputElem.selectionStart;
    inputElem.value = bengaliVal;
    if (selStart !== null) {
      inputElem.setSelectionRange(selStart, selStart);
    }
  }

  if (field === 'onnano' || field === 'kuli') {
    storageService.saveChalanDeductions(kachiId, { onnano: bengaliVal, kuli: bengaliVal });
  } else {
    storageService.saveChalanDeductions(kachiId, { [field]: bengaliVal });
  }
  updateChalanLiveCalculations(kachiId);
}

export function handleChalanRowQtyChange(rowId: string, value: string): void {
  if (!storageService.canPerformAction('chalan', 'edit')) return;
  const kachiId = storageService.getSelectedChalanKachiId();
  if (!kachiId || !storageService.canAccessKachiForCurrentUser(storageService.findKachiById(kachiId))) return;

  const workingRows = storageService.getChalanWorkingRows(kachiId);
  const row = workingRows.find((r) => r.id === rowId);
  if (!row) return;

  const bengaliVal = englishToBengaliDigits(value).replace(/[^০-৯0-9.,]/g, '');
  const inputElem = document.getElementById(`chalan-row-qty-${rowId}`) as HTMLInputElement | null;
  if (inputElem && inputElem.value !== bengaliVal) {
    const selStart = inputElem.selectionStart;
    inputElem.value = bengaliVal;
    if (selStart !== null) {
      inputElem.setSelectionRange(selStart, selStart);
    }
  }

  row.quantity = bengaliVal;
  storageService.saveChalanWorkingRows(kachiId, workingRows);

  const q = Number(parseBengaliOrEnglishNumber(row.quantity)) || 0;
  const rate = Number(parseBengaliOrEnglishNumber(row.rate)) || 0;
  const rowTotalEl = document.getElementById(`chalan-row-total-${rowId}`);
  if (rowTotalEl) {
    rowTotalEl.textContent = '৳ ' + formatCurrencyBengali(q * rate);
  }

  updateChalanLiveCalculations(kachiId);
}

export function handleChalanSupplierInfoChange(field: keyof ChalanSupplierInfo, value: string): void {
  if (!storageService.canPerformAction('chalan', 'edit')) return;
  const kachiId = storageService.getSelectedChalanKachiId();
  if (!kachiId || !storageService.canAccessKachiForCurrentUser(storageService.findKachiById(kachiId))) return;

  let cleanVal = value;
  if (field === 'phone') {
    cleanVal = englishToBengaliDigits(value).replace(/[^০-৯0-9+\-,\s]/g, '');
    const phoneInput = document.getElementById('chalan-meta-phone-input') as HTMLInputElement | null;
    if (phoneInput && phoneInput.value !== cleanVal) {
      phoneInput.value = cleanVal;
    }
  }
  storageService.saveChalanSupplierInfo(kachiId, { [field]: cleanVal });
  updateChalanLiveCalculations(kachiId);
}

export function handleChalanCellKeyDown(
  e: KeyboardEvent,
  rowId: string,
  colIndex: number
): void {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter'].indexOf(e.key) === -1) {
    return;
  }
  const kachiId = storageService.getSelectedChalanKachiId();
  if (!kachiId) return;

  const workingRows = storageService.getChalanWorkingRows(kachiId);
  const currentRowIdx = workingRows.findIndex((r) => r.id === rowId);
  if (currentRowIdx === -1) return;

  const currentInput = e.target as HTMLInputElement;
  const cursorAtStart = currentInput.selectionStart === 0 && currentInput.selectionEnd === 0;
  const cursorAtEnd =
    currentInput.selectionStart === currentInput.value.length &&
    currentInput.selectionEnd === currentInput.value.length;

  let targetRowIdx = currentRowIdx;
  let targetColIdx = colIndex;

  if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (currentRowIdx > 0) {
      targetRowIdx = currentRowIdx - 1;
    }
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (currentRowIdx < workingRows.length - 1) {
      targetRowIdx = currentRowIdx + 1;
    }
  } else if (e.key === 'ArrowLeft' && cursorAtStart) {
    if (colIndex === 1) {
      e.preventDefault();
      targetColIdx = 0;
    } else if (currentRowIdx > 0) {
      e.preventDefault();
      targetRowIdx = currentRowIdx - 1;
      targetColIdx = 1;
    }
  } else if (e.key === 'ArrowRight' && cursorAtEnd) {
    if (colIndex === 0) {
      e.preventDefault();
      targetColIdx = 1;
    } else if (currentRowIdx < workingRows.length - 1) {
      e.preventDefault();
      targetRowIdx = currentRowIdx + 1;
      targetColIdx = 0;
    }
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (colIndex === 0) {
      targetColIdx = 1;
    } else if (currentRowIdx < workingRows.length - 1) {
      targetRowIdx = currentRowIdx + 1;
      targetColIdx = 0;
    }
  } else {
    return;
  }

  const targetRow = workingRows[targetRowIdx];
  if (!targetRow) return;

  const targetId = targetColIdx === 0 ? `chalan-row-qty-${targetRow.id}` : `chalan-row-rate-${targetRow.id}`;
  const targetElem = document.getElementById(targetId) as HTMLInputElement | null;
  if (targetElem) {
    targetElem.focus();
    targetElem.select();
    targetElem.scrollIntoView({ block: 'nearest', behavior: 'auto' });
  }
}

export function handleChalanRowRateChange(rowId: string, value: string): void {
  if (!storageService.canPerformAction('chalan', 'edit')) return;
  const kachiId = storageService.getSelectedChalanKachiId();
  if (!kachiId || !storageService.canAccessKachiForCurrentUser(storageService.findKachiById(kachiId))) return;

  const workingRows = storageService.getChalanWorkingRows(kachiId);
  const row = workingRows.find((r) => r.id === rowId);
  if (!row) return;

  const bengaliVal = englishToBengaliDigits(value).replace(/[^০-৯0-9.,]/g, '');
  const inputElem = document.getElementById(`chalan-row-rate-${rowId}`) as HTMLInputElement | null;
  if (inputElem && inputElem.value !== bengaliVal) {
    const selStart = inputElem.selectionStart;
    inputElem.value = bengaliVal;
    if (selStart !== null) {
      inputElem.setSelectionRange(selStart, selStart);
    }
  }

  row.rate = bengaliVal;
  storageService.saveChalanWorkingRows(kachiId, workingRows);

  const q = Number(parseBengaliOrEnglishNumber(row.quantity)) || 0;
  const rate = Number(parseBengaliOrEnglishNumber(row.rate)) || 0;
  const rowTotalEl = document.getElementById(`chalan-row-total-${rowId}`);
  if (rowTotalEl) {
    rowTotalEl.textContent = '৳ ' + formatCurrencyBengali(q * rate);
  }

  updateChalanLiveCalculations(kachiId);
}

export function handleChalanAddRow(): void {
  if (!storageService.canPerformAction('chalan', 'edit')) {
    toast.warning('অননুমোদিত: চালান সম্পাদনার অনুমতি নেই।');
    return;
  }
  const kachiId = storageService.getSelectedChalanKachiId();
  if (!kachiId || !storageService.canAccessKachiForCurrentUser(storageService.findKachiById(kachiId))) return;

  const workingRows = storageService.getChalanWorkingRows(kachiId);
  const newRow: ChalanRow = {
    id: 'crow_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
    quantity: '',
    rate: '',
    biraToka: '',
    recordedBy: storageService.getActiveAuthorName(),
  };
  workingRows.push(newRow);
  storageService.saveChalanWorkingRows(kachiId, workingRows);
  renderChalanView(kachiId);
}

interface ChalanDagClickTrack {
  rowId: string;
  time: number;
  timer: any;
}

let chalanClickTracker: ChalanDagClickTrack | null = null;
let lastChalanDblClickTime = 0;
let lastChalanDblClickRowId = '';

export function updateChalanDagLines(kachiId: string): void {
  const workingRows = storageService.getChalanWorkingRows(kachiId);
  workingRows.forEach((r, idx) => {
    const isMarked = Boolean(r.isSameDag);
    const isGroupStart = Boolean(r.isDagGroupStart);

    let connectUp = false;
    if (isMarked && !isGroupStart && idx > 0) {
      const prevRow = workingRows[idx - 1];
      if (prevRow && prevRow.isSameDag) {
        connectUp = true;
      }
    }
    let connectDown = false;
    if (isMarked && idx < workingRows.length - 1) {
      const nextRow = workingRows[idx + 1];
      if (nextRow && nextRow.isSameDag && !nextRow.isDagGroupStart) {
        connectDown = true;
      }
    }

    const dagClasses = [
      'btn-same-dag-vertical [#chalan-items-table_&]:h-10.5! [#chalan-items-table_&]:min-h-10.5! [#chalan-items-table_&]:w-4! [#chalan-items-table_&]:min-w-4! max-lg:[#chalan-items-table_&]:h-11.5! max-lg:[#chalan-items-table_&]:min-h-11.5! max-lg:[#chalan-items-table_&]:w-4.5! max-lg:[#chalan-items-table_&]:min-w-4.5! p-0 inline-flex items-stretch justify-center w-3.5 min-w-3.5 h-8.5 min-h-8.5 bg-transparent [border:none] cursor-pointer [outline:none] relative shrink-0 [transition:background-color_0.15s_ease] hover:bg-[rgba(22,163,74,0.08)] hover:rounded-[3px] not-print:[#view-toka_&]:h-10.5 not-print:[#view-toka_&]:min-h-10.5',
      isMarked ? 'is-active' : '',
      isGroupStart ? 'is-group-start' : '',
      connectUp ? 'conn-up' : '',
      connectDown ? 'conn-down' : '',
    ].filter(Boolean).join(' ');

    const btn = document.getElementById(`chalan-same-dag-btn-${r.id}`);
    if (btn) {
      btn.className = dagClasses;
      btn.title = isMarked
        ? (isGroupStart ? 'গ্রুপ শুরু (একই দাগ)' : 'একই দাগে যুক্ত')
        : 'একই দাগ চিহ্নিত করতে ক্লিক করুন';
    }
  });
}

export function handleToggleChalanSameDagMark(rowId: string, event?: Event): void {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  const now = Date.now();
  if (
    chalanClickTracker &&
    chalanClickTracker.rowId === rowId &&
    now - chalanClickTracker.time < 350
  ) {
    clearTimeout(chalanClickTracker.timer);
    chalanClickTracker = null;
    executeChalanSameDagDblClick(rowId);
    return;
  }

  if (chalanClickTracker) {
    clearTimeout(chalanClickTracker.timer);
    const prevRowId = chalanClickTracker.rowId;
    chalanClickTracker = null;
    const kachiId = storageService.getSelectedChalanKachiId();
    if (kachiId) {
      storageService.toggleChalanRowSameDag(kachiId, prevRowId);
      updateChalanDagLines(kachiId);
    }
  }

  const timer = setTimeout(() => {
    if (chalanClickTracker && chalanClickTracker.rowId === rowId) {
      chalanClickTracker = null;
      const kachiId = storageService.getSelectedChalanKachiId();
      if (!kachiId) return;
      storageService.toggleChalanRowSameDag(kachiId, rowId);
      updateChalanDagLines(kachiId);
    }
  }, 280);

  chalanClickTracker = { rowId, time: now, timer };
}

export function handleChalanSameDagDblClick(rowId: string, event?: Event): void {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  const now = Date.now();
  if (lastChalanDblClickRowId === rowId && now - lastChalanDblClickTime < 400) {
    return;
  }
  if (chalanClickTracker) {
    clearTimeout(chalanClickTracker.timer);
    chalanClickTracker = null;
  }
  executeChalanSameDagDblClick(rowId);
}

function executeChalanSameDagDblClick(rowId: string): void {
  lastChalanDblClickTime = Date.now();
  lastChalanDblClickRowId = rowId;
  const kachiId = storageService.getSelectedChalanKachiId();
  if (!kachiId) return;
  storageService.toggleChalanRowDagGroupStart(kachiId, rowId);
  updateChalanDagLines(kachiId);
}

if (typeof window !== 'undefined') {
  (window as any).handleToggleChalanSameDagMark = handleToggleChalanSameDagMark;
  (window as any).handleChalanSameDagDblClick = handleChalanSameDagDblClick;
  (window as any).updateChalanDagLines = updateChalanDagLines;
}

export function handleChalanDeleteRow(rowId: string): void {
  if (!storageService.canPerformAction('chalan', 'delete')) {
    toast.warning('অননুমোদিত: চালানের রো মোছার অনুমতি নেই।');
    return;
  }
  const kachiId = storageService.getSelectedChalanKachiId();
  if (!kachiId || !storageService.canAccessKachiForCurrentUser(storageService.findKachiById(kachiId))) return;
  let workingRows = storageService.getChalanWorkingRows(kachiId);
  workingRows = workingRows.filter((r) => r.id !== rowId);
  storageService.saveChalanWorkingRows(kachiId, workingRows);
  renderChalanView(kachiId);
}

export function handleChalanResetFromToka(): void {
  if (!storageService.canPerformAction('chalan', 'edit')) {
    toast.warning('অননুমোদিত: চালান সম্পাদনার অনুমতি নেই।');
    return;
  }
  const kachiId = storageService.getSelectedChalanKachiId();
  if (!kachiId || !storageService.canAccessKachiForCurrentUser(storageService.findKachiById(kachiId))) return;
  storageService.resetChalanWorkingRows(kachiId);
  renderChalanView(kachiId);
}

function getFilteredChalanHubData() {
  const currentUserRole = storageService.getCurrentUserRole();
  const activeStaff = storageService.getActiveAuthorName();

  let dateFilterArg: string | undefined = undefined;
  let dateRangeArg: { from: string; to: string } | undefined = undefined;

  if (chalanDateFilterMode === 'today') {
    dateFilterArg = getFormattedToday();
  } else if (chalanDateFilterMode === 'all') {
    dateFilterArg = 'all';
  } else if (chalanDateFilterMode === 'custom') {
    dateFilterArg = chalanCustomDateVal || getFormattedToday();
  } else if (chalanDateFilterMode === 'range') {
    dateRangeArg = chalanDateRangeVal;
  }

  const rawRecords = storageService.getAllChalanRecords({
    staffName: chalanStaffFilterVal,
    date: dateFilterArg,
    dateRange: dateRangeArg,
    searchQuery: chalanSearchQueryVal,
    role: currentUserRole,
    activeStaff
  });
  const records = authService.isAuthenticated()
    ? rawRecords.filter((r) => {
        const parentKachi = storageService.findKachiById(r.kachiId);
        return (
          (parentKachi && storageService.canAccessKachiForCurrentUser(parentKachi)) ||
          authService.canAccessOwnedRecord(r, parentKachi)
        );
      })
    : rawRecords;

  let totalBira = 0;
  let totalPonno = 0;
  let totalGrand = 0;
  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    totalBira += rec.totalBira;
    totalPonno += rec.ponnoMulya;
    totalGrand += rec.grandTotal;
  }

  return {
    records,
    totalChalans: records.length,
    totalBira,
    totalPonno,
    totalGrand
  };
}

function buildChalanHubRowsAndFooter(
  records: ChalanRecord[],
  totalBira: number,
  totalPonno: number,
  totalGrand: number
): { tbodyHtml: string; tfootHtml: string; loadMoreHtml: string } {
  const visibleRecords = records.slice(0, chalanHubRenderLimit);
  const remaining = records.length - visibleRecords.length;

  const tbodyHtml =
    records.length === 0
      ? `
        <tr>
          <td colspan="10" style="text-align: center; padding: 36px 20px; color: #64748b; background: #f8fafc;">
            <div style="font-size: 28px; margin-bottom: 6px;">${icon('fileText')}</div>
            <div style="font-weight: 700; font-size: 15px; color: #334155;">কোনো চালান পাওয়া যায়নি</div>
            <div style="font-size: 13px; color: #94a3b8; margin-top: 4px;">নির্বাচিত ফিল্টার বা সার্চ দিয়ে কোনো চালান মিলেনি।</div>
          </td>
        </tr>
      `
      : visibleRecords
          .map((rec, rIdx) => {
            const bg = rIdx % 2 === 0 ? '#ffffff' : '#fafaf9';
            const sName = rec.supplierInfo.name || rec.kachiName;
            const sPhone = rec.supplierInfo.phone ? toBengaliNumber(rec.supplierInfo.phone) : '';
            const sAddr = rec.supplierInfo.address || '';

            return `
              <tr style="border-bottom: 1px solid #f1f5f9; background: ${bg};" onmouseover="this.style.background='#f0fdf4';" onmouseout="this.style.background='${bg}';">
                <td style="text-align: center; padding: 10px 12px; font-weight: 800; color: #166534;">
                  <span style="background: #eefdf2; border: 1px solid #86efac; padding: 2px 8px; border-radius: 4px; font-size: 12.5px;">
                    ${escapeHtml(rec.chalanNo)}
                  </span>
                </td>
                <td style="text-align: center; padding: 10px 12px; font-size: 12.5px; font-weight: 600; color: #475569;">
                  ${escapeHtml(rec.date)}
                </td>
                <td style="padding: 10px 12px; font-weight: 700; color: #0f172a;">
                  ${escapeHtml(rec.kachiName)}
                </td>
                <td style="padding: 10px 12px; font-weight: 700; color: #0369a1;">
                  ${icon('user')} ${escapeHtml(rec.assignedStaffName)}
                </td>
                <td style="padding: 10px 12px;">
                  <div style="font-weight: 700; color: #0f172a;">${escapeHtml(sName)}</div>
                  ${sAddr ? `<div style="font-size: 11.5px; color: #64748b;">${icon('mapPin')} ${escapeHtml(sAddr)}</div>` : ''}
                  ${sPhone ? `<div style="font-size: 11.5px; color: #64748b;">${icon('phone')} ${sPhone}</div>` : ''}
                </td>
                <td style="text-align: right; padding: 10px 12px; font-weight: 800; color: #0f172a;">
                  ${toBengaliNumber(rec.totalBira)}
                </td>
                <td style="text-align: right; padding: 10px 12px; font-weight: 700; color: #475569;">
                  ৳ ${formatCurrencyBengali(rec.ponnoMulya)}
                </td>
                <td style="text-align: right; padding: 10px 12px; font-weight: 700; color: #b91c1c;">
                  ৳ ${formatCurrencyBengali(rec.totalDeductions)}
                </td>
                <td style="text-align: right; padding: 10px 12px; font-weight: 800; font-size: 15px; color: #15803d;">
                  ৳ ${formatCurrencyBengali(rec.grandTotal)}
                </td>
                <td style="text-align: center; padding: 10px 12px;">
                  <div style="display: inline-flex; gap: 6px; align-items: center;">
                    <button
                      type="button"
                      class="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]"
                      onclick="window.openChalanSheet('${escapeHtml(rec.kachiId)}')"
                      style="padding: 4px 9px; font-size: 12px; font-weight: 700;"
                      title="এই চালানটি খুলুন ও বিস্তারিত দেখুন"
                    >
                      খুলুন
                    </button>
                    <button
                      type="button"
                      class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
                      onclick="window.printChalanDirect('${escapeHtml(rec.kachiId)}')"
                      style="padding: 4px 9px; font-size: 12px; font-weight: 700;"
                      title="এই চালানটি সরাসরি প্রিন্ট করুন"
                    >
                      ${icon('printer')} প্রিন্ট
                    </button>
                  </div>
                </td>
              </tr>
            `;
          })
          .join('');

  const tfootHtml = `
    <tr style="background: #f0fdf4; border-top: 2px solid #86efac; font-weight: 800;">
      <td colspan="5" style="text-align: right; padding: 12px 14px; font-size: 14px; color: #166534;">
        সর্বমোট (${toBengaliNumber(records.length)}টি চালান):
      </td>
      <td style="text-align: right; padding: 12px 14px; font-size: 15px; color: #0284c7;">
        ${toBengaliNumber(totalBira)}
      </td>
      <td style="text-align: right; padding: 12px 14px; font-size: 14px; color: #475569;">
        ৳ ${formatCurrencyBengali(totalPonno)}
      </td>
      <td></td>
      <td style="text-align: right; padding: 12px 14px; font-size: 16px; color: #15803d;">
        ৳ ${formatCurrencyBengali(totalGrand)}
      </td>
      <td></td>
    </tr>
  `;

  const loadMoreHtml =
    remaining > 0
      ? `
        <div style="padding: 12px; text-align: center; background: #f8fafc; border-top: 1px solid #e2e8f0;">
          <button
            type="button"
            class="btn btn-secondary btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
            onclick="window.loadMoreChalanHubRows()"
            style="font-weight: 700; color: #166534; border-color: #86efac; background: #f0fdf4; padding: 6px 18px;"
          >
            আরও ${toBengaliNumber(remaining)}টি চালান দেখুন (${toBengaliNumber(visibleRecords.length)}/${toBengaliNumber(records.length)})
          </button>
        </div>
      `
      : '';

  return { tbodyHtml, tfootHtml, loadMoreHtml };
}

function renderChalanHubRowsOnly(): void {
  const tbody = document.getElementById('chalan-hub-tbody');
  const tfoot = document.getElementById('chalan-hub-tfoot');
  if (!tbody || !tfoot) {
    renderChalanHub();
    return;
  }

  const { records, totalChalans, totalBira, totalPonno, totalGrand } = getFilteredChalanHubData();
  const { tbodyHtml, tfootHtml, loadMoreHtml } = buildChalanHubRowsAndFooter(records, totalBira, totalPonno, totalGrand);

  tbody.innerHTML = tbodyHtml;
  tfoot.innerHTML = tfootHtml;

  const loadMoreWrap = document.getElementById('chalan-hub-load-more-wrap');
  if (loadMoreWrap) loadMoreWrap.innerHTML = loadMoreHtml;

  const statCount = document.getElementById('chalan-hub-stat-count');
  const statBira = document.getElementById('chalan-hub-stat-bira');
  const statPonno = document.getElementById('chalan-hub-stat-ponno');
  const statGrand = document.getElementById('chalan-hub-stat-grand');
  if (statCount) statCount.textContent = `${toBengaliNumber(totalChalans)} টি`;
  if (statBira) statBira.textContent = `${toBengaliNumber(totalBira)} বীরা`;
  if (statPonno) statPonno.textContent = `৳ ${formatCurrencyBengali(totalPonno)}`;
  if (statGrand) statGrand.textContent = `৳ ${formatCurrencyBengali(totalGrand)}`;
}

export function renderChalanHub(): void {
  const container = document.getElementById('chalan-hub-container');
  if (!container) return;

  const currentUserRole = storageService.getCurrentUserRole();
  const authUser = authService.getCurrentUser();
  const activeStaff = storageService.getActiveAuthorName();
  const canViewAll = storageService.canUserViewAllChalans(currentUserRole);
  const modPerms = storageService.getModeratorChalanPermissions();

  const { records, totalChalans, totalBira, totalPonno, totalGrand } = getFilteredChalanHubData();
  const { tbodyHtml, tfootHtml, loadMoreHtml } = buildChalanHubRowsAndFooter(records, totalBira, totalPonno, totalGrand);

  const allStaff = storageService.getStaffList();
  const staffOptionsHtml = allStaff
    .map((s) => `<option value="${escapeHtml(s)}" ${chalanStaffFilterVal === s ? 'selected' : ''}>${escapeHtml(s)}</option>`)
    .join('');

  // Role banner text
  let roleBannerHtml = '';
  const isAdminBanner = authUser
    ? authUser.role === 'platform_super_admin' || authUser.role === 'arot_admin'
    : currentUserRole === 'super_admin';
  const isModBanner = authUser ? authUser.role === 'moderator' : currentUserRole === 'moderator';
  if (isAdminBanner) {
    roleBannerHtml = `
      <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
        <span class="role-badge badge-admin py-0.5 px-1.5 text-[11px] font-bold rounded-sm bg-[#f1f5f9] text-[#334155] [&.badge-admin]:bg-[#fef3c7] [&.badge-admin]:text-[#92400e] [&.badge-admin]:[border:1px_solid_#fde68a] [&.badge-employee]:bg-[#e0f2fe] [&.badge-employee]:text-[#0369a1] [&.badge-employee]:[border:1px_solid_#bae6fd] print:hidden!" style="font-size: 12.5px; padding: 4px 10px;">${authUser?.role === 'arot_admin' ? 'আড়ত অ্যাডমিন' : 'সুপার অ্যাডমিন'}</span>
        <span style="font-size: 13px; font-weight: 700; color: #166534; background: #f0fdf4; border: 1px solid #86efac; padding: 3px 8px; border-radius: 5px;">
          আড়তের সকল স্টাফের কেন্দ্রীয় চালান সংরক্ষণাগার (View All Staff Chalan)
        </span>
      </div>
    `;
  } else if (isModBanner) {
    roleBannerHtml = `
      <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
        <span class="role-badge py-0.5 px-1.5 text-[11px] font-bold rounded-sm bg-[#f1f5f9] text-[#334155] [&.badge-admin]:bg-[#fef3c7] [&.badge-admin]:text-[#92400e] [&.badge-admin]:[border:1px_solid_#fde68a] [&.badge-employee]:bg-[#e0f2fe] [&.badge-employee]:text-[#0369a1] [&.badge-employee]:[border:1px_solid_#bae6fd] print:hidden!" style="background: #0284c7; color: #ffffff; font-size: 12.5px; padding: 4px 10px;">মডারেটর</span>
        <span style="font-size: 13px; font-weight: 700; color: ${canViewAll ? '#166534' : '#b45309'}; background: ${canViewAll ? '#f0fdf4' : '#fffbeb'}; border: 1px solid ${canViewAll ? '#86efac' : '#fde68a'}; padding: 3px 8px; border-radius: 5px;">
          ${canViewAll ? 'অনুমতিপ্রাপ্ত: সকল স্টাফের চালান দর্শন সক্রিয় (View All Staff Chalan)' : 'অনুমতি নেই: শুধুমাত্র নিজস্ব চালান দর্শন (View Own Chalan)'}
        </span>
      </div>
    `;
  } else {
    roleBannerHtml = `
      <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
        <span class="role-badge badge-employee py-0.5 px-1.5 text-[11px] font-bold rounded-sm bg-[#f1f5f9] text-[#334155] [&.badge-admin]:bg-[#fef3c7] [&.badge-admin]:text-[#92400e] [&.badge-admin]:[border:1px_solid_#fde68a] [&.badge-employee]:bg-[#e0f2fe] [&.badge-employee]:text-[#0369a1] [&.badge-employee]:[border:1px_solid_#bae6fd] print:hidden!" style="font-size: 12.5px; padding: 4px 10px;">স্টাফ / লেখক: ${escapeHtml(activeStaff)}</span>
        <span style="font-size: 13px; font-weight: 700; color: #166534; background: #f0fdf4; border: 1px solid #86efac; padding: 3px 8px; border-radius: 5px;">
          শুধুমাত্র আপনার তৈরি করা কাঁচির চালান (View Own Chalan)
        </span>
      </div>
    `;
  }

  container.innerHTML = `
    <div class="ledger-paper-card p-6 bg-[#ffffff] [border:1px_solid_#cbd5e1] [&&]:rounded-lg mb-6 [box-shadow:0_1px_4px_rgba(0,0,0,0.05)]" style="margin-bottom: 24px; padding: 22px;">
      <!-- Header -->
      <div class="ledger-paper-header gap-3 flex flex-col pb-4 [border-bottom:1px_solid_#e2e8f0] mb-4.5 sm:flex-row sm:justify-between sm:items-center" style="border-bottom: 2px solid #86efac; padding-bottom: 16px; margin-bottom: 20px;">
        <div>
          <div style="margin-bottom: 6px;">
            ${roleBannerHtml}
          </div>
          <div style="font-size: 13.5px; font-weight: 700; color: #15803d; margin-bottom: 2px;">
            ${escapeHtml(storageService.getFormattedArotBannerLine())}
          </div>
          <h2 class="ledger-paper-title text-[22px] font-bold text-[#0f172a]" style="color: #14532d; font-size: 24px;">কেন্দ্রীয় আড়ত চালান ব্যবস্থাপনা ও আর্কাইভ</h2>
          <p class="ledger-paper-subtitle text-[13.5px] text-[#64748b]" style="font-size: 13.5px; color: #475569;">
            আড়তের সকল স্টাফের তৈরি করা বিক্রয় চালানের কেন্দ্রীয় ডিজিটাল সংরক্ষণ ও পুনঃমুদ্রণ
          </p>
        </div>
        <div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
          ${currentUserRole === 'super_admin' ? `
            <button
              type="button"
              class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
              onclick="window.toggleModeratorPermsPanel()"
              style="font-weight: 700; font-size: 13px; display: inline-flex; align-items: center; gap: 6px;"
            >
              ${icon('settings')} মডারেটর পারমিশন সেটিংস ${isModeratorPermsOpen ? '▲' : '▼'}
            </button>
          ` : ''}
          <button
            type="button"
            class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
            onclick="window.switchView('toka')"
            style="font-weight: 700; font-size: 13px;"
          >
            ← দৈনিক টোকায় ফিরুন
          </button>
        </div>
      </div>

      <!-- Admin Moderator Permission Config Panel -->
      ${currentUserRole === 'super_admin' && isModeratorPermsOpen ? `
        <div style="background: #faf5ff; border: 1.5px solid #d8b4fe; border-radius: 8px; padding: 16px 20px; margin-bottom: 22px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; border-bottom: 1px dashed #d8b4fe; padding-bottom: 8px;">
            <h4 style="font-size: 15px; font-weight: 800; color: #581c87; margin: 0;">
              ${icon('shield')} মডারেটর (Moderator) ভূমিকা পারমিশন নিয়ন্ত্রণ
            </h4>
            <span style="font-size: 12px; color: #6b21a8; font-weight: 600;">সুপার অ্যাডমিন দ্বারা সংরক্ষিত</span>
          </div>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px;">
            <label style="display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 700; color: #3b0764; cursor: pointer;">
              <input
                type="checkbox"
                ${modPerms.canViewAllStaffChalan ? 'checked' : ''}
                onchange="window.handleToggleModeratorPerm('canViewAllStaffChalan', this.checked)"
                style="width: 17px; height: 17px; cursor: pointer;"
              />
              <span>সকল স্টাফের চালান দেখতে পারবে (View All Staff Chalan)</span>
            </label>
            <label style="display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 700; color: #3b0764; cursor: pointer;">
              <input
                type="checkbox"
                ${modPerms.canCreateChalan ? 'checked' : ''}
                onchange="window.handleToggleModeratorPerm('canCreateChalan', this.checked)"
                style="width: 17px; height: 17px; cursor: pointer;"
              />
              <span>নতুন চালান তৈরি করতে পারবে (Create Chalan)</span>
            </label>
            <label style="display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 700; color: #3b0764; cursor: pointer;">
              <input
                type="checkbox"
                ${modPerms.canEditChalan ? 'checked' : ''}
                onchange="window.handleToggleModeratorPerm('canEditChalan', this.checked)"
                style="width: 17px; height: 17px; cursor: pointer;"
              />
              <span>চালান এডিট করতে পারবে (Edit Chalan)</span>
            </label>
            <label style="display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 700; color: #3b0764; cursor: pointer;">
              <input
                type="checkbox"
                ${modPerms.canDeleteChalan ? 'checked' : ''}
                onchange="window.handleToggleModeratorPerm('canDeleteChalan', this.checked)"
                style="width: 17px; height: 17px; cursor: pointer;"
              />
              <span>চালান বাতিল / মুছতে পারবে (Delete Chalan)</span>
            </label>
            <label style="display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 700; color: #3b0764; cursor: pointer;">
              <input
                type="checkbox"
                ${modPerms.canPrintChalan ? 'checked' : ''}
                onchange="window.handleToggleModeratorPerm('canPrintChalan', this.checked)"
                style="width: 17px; height: 17px; cursor: pointer;"
              />
              <span>চালান প্রিন্ট করতে পারবে (Print Chalan)</span>
            </label>
          </div>
        </div>
      ` : ''}

      <!-- Stats Bar -->
      <div class="ledger-stats-bar py-3.5 px-4 gap-3 grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] bg-[#f8fafc] [border:1px_solid_#e2e8f0] [&&]:rounded-md mb-5 print:hidden!" style="background: #f0fdf4; border: 1.5px solid #86efac; border-radius: 8px; padding: 16px 20px; margin-bottom: 22px;">
        <div class="ledger-stat-box gap-0.5 flex flex-col">
          <span class="ledger-stat-label text-[12px] text-[#64748b] font-medium" style="color: #166534; font-weight: 700;">মোট চালান সংখ্যা</span>
          <span class="ledger-stat-val text-[17px] font-bold text-[#0f172a]" id="chalan-hub-stat-count" style="color: #0f172a; font-size: 22px;">${toBengaliNumber(totalChalans)} টি</span>
        </div>
        <div class="ledger-stat-box gap-0.5 flex flex-col">
          <span class="ledger-stat-label text-[12px] text-[#64748b] font-medium" style="color: #166534; font-weight: 700;">মোট বিক্রিত বিরা</span>
          <span class="ledger-stat-val text-[17px] font-bold text-[#0f172a]" id="chalan-hub-stat-bira" style="color: #0284c7; font-size: 22px; font-weight: 800;">${toBengaliNumber(totalBira)} বীরা</span>
        </div>
        <div class="ledger-stat-box gap-0.5 flex flex-col">
          <span class="ledger-stat-label text-[12px] text-[#64748b] font-medium" style="color: #166534; font-weight: 700;">সর্বমোট পণ্যমূল্য</span>
          <span class="ledger-stat-val text-[17px] font-bold text-[#0f172a]" id="chalan-hub-stat-ponno" style="color: #059669; font-size: 22px; font-weight: 800;">৳ ${formatCurrencyBengali(totalPonno)}</span>
        </div>
        <div class="ledger-stat-box gap-0.5 flex flex-col">
          <span class="ledger-stat-label text-[12px] text-[#64748b] font-medium" style="color: #166534; font-weight: 700;">সর্বমোট চালানের টাকা</span>
          <span class="ledger-stat-val text-[17px] font-bold text-[#0f172a]" id="chalan-hub-stat-grand" style="color: #15803d; font-size: 24px; font-weight: 800;">৳ ${formatCurrencyBengali(totalGrand)}</span>
        </div>
      </div>

      <!-- Filters & Search Bar -->
      <div style="background: #ffffff; border: 1.5px solid #cbd5e1; border-radius: 8px; padding: 14px 18px; margin-bottom: 20px;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 14px; flex-wrap: wrap;">
          <!-- Date Filter Segment -->
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <span style="font-size: 13px; font-weight: 700; color: #166534;">${icon('calendar')} তারিখ ফিল্টার:</span>
            <div style="display: inline-flex; border: 1.5px solid #16a34a; border-radius: 6px; overflow: hidden; background: #ffffff;">
              <button
                type="button"
                class="btn-date-filter not-print:[#view-toka_&]:py-1.5! not-print:[#view-toka_&]:px-3.5! not-print:[#view-toka_&]:text-[14.5px]! not-print:[#view-toka_&]:font-bold!"
                onclick="window.setChalanDateFilterMode('today')"
                style="border: none; background: ${chalanDateFilterMode === 'today' ? '#15803d' : 'transparent'}; color: ${chalanDateFilterMode === 'today' ? '#ffffff' : '#166534'}; padding: 5px 12px; font-size: 12.5px; font-weight: 700; cursor: pointer;"
              >
                আজকের চালান
              </button>
              <button
                type="button"
                class="btn-date-filter not-print:[#view-toka_&]:py-1.5! not-print:[#view-toka_&]:px-3.5! not-print:[#view-toka_&]:text-[14.5px]! not-print:[#view-toka_&]:font-bold!"
                onclick="window.setChalanDateFilterMode('all')"
                style="border: none; background: ${chalanDateFilterMode === 'all' ? '#15803d' : 'transparent'}; color: ${chalanDateFilterMode === 'all' ? '#ffffff' : '#166534'}; padding: 5px 12px; font-size: 12.5px; font-weight: 700; cursor: pointer;"
              >
                সব চালান
              </button>
              <button
                type="button"
                class="btn-date-filter not-print:[#view-toka_&]:py-1.5! not-print:[#view-toka_&]:px-3.5! not-print:[#view-toka_&]:text-[14.5px]! not-print:[#view-toka_&]:font-bold!"
                onclick="window.setChalanDateFilterMode('custom')"
                style="border: none; background: ${chalanDateFilterMode === 'custom' ? '#15803d' : 'transparent'}; color: ${chalanDateFilterMode === 'custom' ? '#ffffff' : '#166534'}; padding: 5px 12px; font-size: 12.5px; font-weight: 700; cursor: pointer;"
              >
                নির্দিষ্ট তারিখ
              </button>
              <button
                type="button"
                class="btn-date-filter not-print:[#view-toka_&]:py-1.5! not-print:[#view-toka_&]:px-3.5! not-print:[#view-toka_&]:text-[14.5px]! not-print:[#view-toka_&]:font-bold!"
                onclick="window.setChalanDateFilterMode('range')"
                style="border: none; background: ${chalanDateFilterMode === 'range' ? '#15803d' : 'transparent'}; color: ${chalanDateFilterMode === 'range' ? '#ffffff' : '#166534'}; padding: 5px 12px; font-size: 12.5px; font-weight: 700; cursor: pointer;"
              >
                তারিখের পরিসীমা (Range)
              </button>
            </div>

            <!-- Custom Date Input -->
            ${chalanDateFilterMode === 'custom' ? `
              <div style="display: inline-flex; align-items: center; gap: 6px;">
                <input
                  type="text"
                  id="chalan-custom-date-input"
                  class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
                  placeholder="DD/MM/YYYY"
                  value="${escapeHtml(chalanCustomDateVal)}"
                  onchange="window.applyChalanCustomDate(this.value)"
                  style="width: 125px; padding: 4px 8px; font-size: 12.5px; font-weight: 700;"
                />
              </div>
            ` : ''}

            <!-- Date Range Inputs -->
            ${chalanDateFilterMode === 'range' ? `
              <div style="display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                <input
                  type="text"
                  id="chalan-range-from-input"
                  class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
                  placeholder="শুরু: DD/MM/YYYY"
                  value="${escapeHtml(chalanDateRangeVal.from)}"
                  style="width: 135px; padding: 4px 8px; font-size: 12px; font-weight: 700;"
                />
                <span style="font-size: 12px; font-weight: 700;">থেকে</span>
                <input
                  type="text"
                  id="chalan-range-to-input"
                  class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
                  placeholder="শেষ: DD/MM/YYYY"
                  value="${escapeHtml(chalanDateRangeVal.to)}"
                  style="width: 135px; padding: 4px 8px; font-size: 12px; font-weight: 700;"
                />
                <button
                  type="button"
                  class="btn btn-secondary btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
                  onclick="window.applyChalanDateRange((document.getElementById('chalan-range-from-input') as HTMLInputElement).value, (document.getElementById('chalan-range-to-input') as HTMLInputElement).value)"
                  style="padding: 4px 10px; font-size: 12px;"
                >
                  ফিল্টার
                </button>
              </div>
            ` : ''}
          </div>

          <!-- Staff Dropdown (if authorized) -->
          ${canViewAll ? `
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="font-size: 13px; font-weight: 700; color: #166534;">লেখক/স্টাফ:</span>
              <select
                id="chalan-staff-filter-select"
                class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
                onchange="window.setChalanStaffFilter(this.value)"
                style="padding: 5px 10px; font-size: 13px; font-weight: 700; cursor: pointer; min-width: 130px;"
              >
                <option value="all" ${chalanStaffFilterVal === 'all' ? 'selected' : ''}>সব স্টাফ (আড়ত)</option>
                ${staffOptionsHtml}
              </select>
            </div>
          ` : ''}
        </div>

        <!-- Live Search Box -->
        <div style="margin-top: 12px; display: flex; gap: 10px; align-items: center;">
          <input
            type="text"
            id="chalan-search-input"
            class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
            placeholder="চালান নং, কাঁচির নাম, মহাজন, ঠিকানা, মোবাইল বা স্টাফের নাম দিয়ে খুঁজুন..."
            value="${escapeHtml(chalanSearchQueryVal)}"
            oninput="window.setChalanSearchQuery(this.value)"
            style="flex: 1; padding: 8px 12px; font-size: 13.5px; font-weight: 600; border-radius: 6px;"
          />
          <button
            type="button"
            id="chalan-search-reset-btn"
            class="btn btn-secondary btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
            onclick="window.setChalanSearchQuery('')"
            style="padding: 6px 12px; font-size: 12px; display: ${chalanSearchQueryVal ? 'inline-flex' : 'none'};"
          >
            রিসেট
          </button>
        </div>
      </div>

      <!-- Chalan Table -->
      <div style="border: 1.5px solid #cbd5e1; border-radius: 8px; overflow-x: auto; background: #ffffff;">
        <table style="width: 100%; border-collapse: collapse; font-size: 13.5px;">
          <thead>
            <tr style="background: #f1f5f9; color: #1e293b; border-bottom: 1.5px solid #cbd5e1;">
              <th style="padding: 10px 12px; width: 110px; text-align: center; font-weight: 800;">চালান নং</th>
              <th style="padding: 10px 12px; width: 120px; text-align: center; font-weight: 800;">তারিখ</th>
              <th style="padding: 10px 12px; width: 130px; text-align: left; font-weight: 800;">কাঁচির নাম</th>
              <th style="padding: 10px 12px; width: 110px; text-align: left; font-weight: 800;">লেখক / স্টাফ</th>
              <th style="padding: 10px 12px; text-align: left; font-weight: 800;">মহাজন / পার্টি</th>
              <th style="padding: 10px 12px; width: 85px; text-align: right; font-weight: 800;">মোট বিরা</th>
              <th style="padding: 10px 12px; width: 110px; text-align: right; font-weight: 800;">পণ্যমূল্য</th>
              <th style="padding: 10px 12px; width: 110px; text-align: right; font-weight: 800;">কর্তন</th>
              <th style="padding: 10px 12px; width: 130px; text-align: right; font-weight: 800; color: #15803d;">সর্বমোট টাকা</th>
              <th style="padding: 10px 12px; width: 160px; text-align: center; font-weight: 800;">অ্যাকশন</th>
            </tr>
          </thead>
          <tbody id="chalan-hub-tbody">
            ${tbodyHtml}
          </tbody>
          <tfoot id="chalan-hub-tfoot">
            ${tfootHtml}
          </tfoot>
        </table>
        <div id="chalan-hub-load-more-wrap">${loadMoreHtml}</div>
      </div>
    </div>
  `;
}

export function renderChalanView(kachiId?: string, forcedMode?: 'hub' | 'sheet'): void {
  const hubContainer = document.getElementById('chalan-hub-container');
  const sheetContainer = document.getElementById('chalan-sheet-container');
  const activeAuthUserId = authService.getCurrentUser()?.userId || null;
  if (activeAuthUserId !== chalanLastRenderedUserId) {
    chalanLastRenderedUserId = activeAuthUserId;
    chalanStaffFilterVal = 'all';
    chalanSearchQueryVal = '';
    chalanActiveSubView = forcedMode || (kachiId ? 'sheet' : 'hub');
    if (hubContainer) hubContainer.innerHTML = '';
  } else if (forcedMode) {
    chalanActiveSubView = forcedMode;
  } else if (kachiId) {
    chalanActiveSubView = 'sheet';
  }

  if (chalanActiveSubView === 'hub') {
    if (hubContainer) hubContainer.style.display = 'block';
    if (sheetContainer) sheetContainer.style.display = 'none';
    renderChalanHub();
    return;
  }

  // Active mode is 'sheet': check requested kachi ownership BEFORE rendering sheet
  if (kachiId) {
    const requestedKachi = storageService.findKachiById(kachiId);
    if (requestedKachi && !storageService.canAccessKachiForCurrentUser(requestedKachi)) {
      toast.warning('অননুমোদিত: অন্য স্টাফের চালান দেখা বা পরিবর্তন করা যাবে না।');
      chalanActiveSubView = 'hub';
      if (hubContainer) hubContainer.style.display = 'block';
      if (sheetContainer) sheetContainer.style.display = 'none';
      renderChalanHub();
      return;
    }
  }

  const kachis = storageService
    .getKachis()
    .filter((k) => !k.isVoided && storageService.canAccessKachiForCurrentUser(k));
  const preferredId = kachiId || storageService.getSelectedChalanKachiId();
  const kachi =
    (preferredId ? kachis.find((k) => k.id === preferredId) : undefined) || kachis[0];
  if (!kachi) {
    chalanActiveSubView = 'hub';
    if (hubContainer) hubContainer.style.display = 'block';
    if (sheetContainer) sheetContainer.style.display = 'none';
    renderChalanHub();
    return;
  }
  storageService.setSelectedChalanKachiId(kachi.id);

  if (hubContainer) hubContainer.style.display = 'none';
  if (sheetContainer) sheetContainer.style.display = 'block';

  const switcher = document.getElementById('chalan-kachi-switcher') as HTMLSelectElement | null;
  if (switcher) {
    switcher.innerHTML = '';
    kachis.forEach((k) => {
      const opt = document.createElement('option');
      opt.value = k.id;
      opt.textContent = `কাঁচি: ${k.name}`;
      if (k.id === kachi.id) opt.selected = true;
      switcher.appendChild(opt);
    });
  }

  const titleDisplay = document.getElementById('chalan-title-display');
  const kachiTag = document.getElementById('chalan-kachi-tag');
  const roleTag = document.getElementById('chalan-role-tag');
  const dateSubtitle = document.getElementById('chalan-date-subtitle');

  if (titleDisplay) titleDisplay.textContent = `কাঁচি চালান: ${kachi.name}`;
  if (kachiTag) kachiTag.textContent = `কাঁচি: ${kachi.name}`;

  const currentUserRole = storageService.getCurrentUserRole();
  const authUser = authService.getCurrentUser();
  if (roleTag) {
    if (authUser?.role === 'platform_super_admin') {
      roleTag.textContent = authService.isReadOnlyInspection() ? 'সুপার অ্যাডমিন (রিড-অনলি)' : 'সুপার অ্যাডমিন (সম্পাদনা)';
      roleTag.className = 'role-badge badge-admin py-0.5 px-1.5 text-[11px] font-bold rounded-sm bg-[#f1f5f9] text-[#334155] [&.badge-admin]:bg-[#fef3c7] [&.badge-admin]:text-[#92400e] [&.badge-admin]:[border:1px_solid_#fde68a] [&.badge-employee]:bg-[#e0f2fe] [&.badge-employee]:text-[#0369a1] [&.badge-employee]:[border:1px_solid_#bae6fd] print:hidden!';
    } else if (authUser?.role === 'arot_admin' || currentUserRole === 'super_admin') {
      roleTag.textContent = 'আড়ত অ্যাডমিন';
      roleTag.className = 'role-badge badge-admin py-0.5 px-1.5 text-[11px] font-bold rounded-sm bg-[#f1f5f9] text-[#334155] [&.badge-admin]:bg-[#fef3c7] [&.badge-admin]:text-[#92400e] [&.badge-admin]:[border:1px_solid_#fde68a] [&.badge-employee]:bg-[#e0f2fe] [&.badge-employee]:text-[#0369a1] [&.badge-employee]:[border:1px_solid_#bae6fd] print:hidden!';
    } else if (authUser?.role === 'moderator' || currentUserRole === 'moderator') {
      roleTag.textContent = 'মডারেটর';
      roleTag.className = 'role-badge badge-employee py-0.5 px-1.5 text-[11px] font-bold rounded-sm bg-[#f1f5f9] text-[#334155] [&.badge-admin]:bg-[#fef3c7] [&.badge-admin]:text-[#92400e] [&.badge-admin]:[border:1px_solid_#fde68a] [&.badge-employee]:bg-[#e0f2fe] [&.badge-employee]:text-[#0369a1] [&.badge-employee]:[border:1px_solid_#bae6fd] print:hidden!';
    } else {
      roleTag.textContent = 'স্টাফ';
      roleTag.className = 'role-badge badge-employee py-0.5 px-1.5 text-[11px] font-bold rounded-sm bg-[#f1f5f9] text-[#334155] [&.badge-admin]:bg-[#fef3c7] [&.badge-admin]:text-[#92400e] [&.badge-admin]:[border:1px_solid_#fde68a] [&.badge-employee]:bg-[#e0f2fe] [&.badge-employee]:text-[#0369a1] [&.badge-employee]:[border:1px_solid_#bae6fd] print:hidden!';
    }
  }

  const formattedToday = getFormattedBengaliDate();
  const formattedTimeNow = getFormattedBengaliTime();
  if (dateSubtitle) {
    dateSubtitle.textContent = `তারিখ: ${formattedToday} (${formattedTimeNow})`;
  }

  const supplierInfo = storageService.getChalanSupplierInfo(kachi.id);
  const nameInput = document.getElementById('chalan-meta-name-input') as HTMLInputElement | null;
  const phoneInput = document.getElementById('chalan-meta-phone-input') as HTMLInputElement | null;
  const addressInput = document.getElementById('chalan-meta-address-input') as HTMLInputElement | null;

  const cleanMetaPhone = (supplierInfo.phone || '').trim() === '০১XXXXXXXXX' ? '' : (supplierInfo.phone || '').trim();
  if (nameInput) nameInput.value = supplierInfo.name || '';
  if (phoneInput) phoneInput.value = cleanMetaPhone ? toBengaliNumber(cleanMetaPhone) : '';
  if (addressInput) addressInput.value = supplierInfo.address || '';

  const restrictSourceRows =
    authService.isAuthenticated() &&
    !storageService.canUserViewAllChalans(currentUserRole) &&
    !authService.canAccessOwnedRecord(kachi);
  const sourceActiveRows = kachi.rows.filter(
    (r) => !r.isVoided && (!restrictSourceRows || storageService.canAccessRowForCurrentUser(r))
  );
  let srcTotalBira = 0;
  let srcTotalAmount = 0;

  sourceActiveRows.forEach((r) => {
    const q = Number(parseBengaliOrEnglishNumber(r.quantity)) || 0;
    const rate = Number(parseBengaliOrEnglishNumber(r.rate)) || 0;
    srcTotalBira += q;
    srcTotalAmount += q * rate;
  });

  const srcNameEl = document.getElementById('source-toka-kachi-name');
  const srcBiraEl = document.getElementById('source-toka-total-bira');
  const srcAmountEl = document.getElementById('source-toka-total-amount');
  const srcTbody = document.getElementById('source-toka-tbody');

  if (srcNameEl) srcNameEl.textContent = kachi.name;
  if (srcBiraEl) srcBiraEl.textContent = toBengaliNumber(srcTotalBira);
  if (srcAmountEl) srcAmountEl.textContent = '৳ ' + formatCurrencyBengali(srcTotalAmount);

  if (srcTbody) {
    srcTbody.innerHTML = '';
    if (sourceActiveRows.length === 0) {
      srcTbody.innerHTML = `
        <tr>
          <td colspan="5" style="text-align: center; color: #94a3b8; padding: 16px; font-size: 13px;">
            টোকাতে কোনো এন্ট্রি নেই
          </td>
        </tr>
      `;
    } else {
      sourceActiveRows.forEach((r) => {
        const q = Number(parseBengaliOrEnglishNumber(r.quantity)) || 0;
        const rate = Number(parseBengaliOrEnglishNumber(r.rate)) || 0;
        const total = q * rate;
        const biraTokaVal = r.biraToka ? toBengaliNumber(r.biraToka) : '-';
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td class="src-toka-cell-dag" style="text-align: center; font-weight: 700; color: #166534;">${escapeHtml(biraTokaVal)}</td>
          <td class="src-toka-cell-cust [#source-toka-table_&]:text-[15.5px]! [#source-toka-table_&]:font-bold! max-lg:[#source-toka-table_&]:text-[16.5px]!" style="font-weight: 700; color: #0f172a;">${escapeHtml(r.customer || 'নাম নেই')}</td>
          <td class="src-toka-cell-qty [#source-toka-table_&]:text-[15.5px]! [#source-toka-table_&]:font-extrabold! max-lg:[#source-toka-table_&]:text-[16.5px]!" style="text-align: right; font-weight: 800; color: #0f172a;">${toBengaliNumber(q)}</td>
          <td class="src-toka-cell-rate" style="text-align: right; font-weight: 700; color: #0f172a;">৳ ${toBengaliNumber(rate)}</td>
          <td class="src-toka-cell-total [#source-toka-table_&]:text-[15.5px]! [#source-toka-table_&]:font-extrabold! max-lg:[#source-toka-table_&]:text-[16.5px]!" style="text-align: right; font-weight: 800; color: #166534;">৳ ${formatCurrencyBengali(total)}</td>
        `;
        srcTbody.appendChild(tr);
      });
    }
  }

  const workingRows = storageService.getChalanWorkingRows(kachi.id);
  const tbody = document.getElementById('chalan-tbody');
  if (tbody) {
    tbody.innerHTML = '';
    if (workingRows.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="4" style="text-align: center; color: #94a3b8; padding: 24px; font-size: 14px;">
            কোনো রো নেই। "+ নতুন রো" বাটনে ক্লিক করুন।
          </td>
        </tr>
      `;
    } else {
      workingRows.forEach((r, idx) => {
        const q = Number(parseBengaliOrEnglishNumber(r.quantity)) || 0;
        const rate = Number(parseBengaliOrEnglishNumber(r.rate)) || 0;
        const rowTotal = q * rate;
        const qtyDisplay = r.quantity !== '' && r.quantity !== undefined && r.quantity !== null
          ? toBengaliNumber(r.quantity)
          : '';
        const rateDisplay = r.rate !== '' && r.rate !== undefined && r.rate !== null
          ? toBengaliNumber(r.rate)
          : '';

        const isMarked = Boolean(r.isSameDag);
        const isGroupStart = Boolean(r.isDagGroupStart);

        let connectUp = false;
        if (isMarked && !isGroupStart && idx > 0) {
          const prevRow = workingRows[idx - 1];
          if (prevRow && prevRow.isSameDag) {
            connectUp = true;
          }
        }
        let connectDown = false;
        if (isMarked && idx < workingRows.length - 1) {
          const nextRow = workingRows[idx + 1];
          if (nextRow && nextRow.isSameDag && !nextRow.isDagGroupStart) {
            connectDown = true;
          }
        }

        const dagClasses = [
          'btn-same-dag-vertical [#chalan-items-table_&]:h-10.5! [#chalan-items-table_&]:min-h-10.5! [#chalan-items-table_&]:w-4! [#chalan-items-table_&]:min-w-4! max-lg:[#chalan-items-table_&]:h-11.5! max-lg:[#chalan-items-table_&]:min-h-11.5! max-lg:[#chalan-items-table_&]:w-4.5! max-lg:[#chalan-items-table_&]:min-w-4.5! p-0 inline-flex items-stretch justify-center w-3.5 min-w-3.5 h-8.5 min-h-8.5 bg-transparent [border:none] cursor-pointer [outline:none] relative shrink-0 [transition:background-color_0.15s_ease] hover:bg-[rgba(22,163,74,0.08)] hover:rounded-[3px] not-print:[#view-toka_&]:h-10.5 not-print:[#view-toka_&]:min-h-10.5',
          isMarked ? 'is-active' : '',
          isGroupStart ? 'is-group-start' : '',
          connectUp ? 'conn-up' : '',
          connectDown ? 'conn-down' : '',
        ].filter(Boolean).join(' ');

        const tr = document.createElement('tr');
        tr.id = `chalan-row-wrap-${r.id}`;
        tr.innerHTML = `
          <td class="col-qty w-19.5 min-w-19.5 max-w-19.5 box-border align-top! not-print:[#view-toka_&]:w-22.5 not-print:[#view-toka_&]:min-w-22.5 not-print:[#view-toka_&]:max-w-22.5 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:w-26 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:min-w-24 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:max-w-30 not-print:lg:[#view-toka_.kachi-card.is-horizontally-full_&]:w-30" style="text-align: right; width: 140px;">
            <div class="bira-input-with-dag-wrap gap-1 flex items-center justify-end relative w-full">
              <input
                type="text"
                inputmode="decimal"
                id="chalan-row-qty-${r.id}"
                class="input-num input-qty-rate w-full [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] text-right tracking-[0.02em] [font-variant-numeric:tabular-nums] py-0.75! px-1.5! m-0! h-8.5! min-h-8.5! max-h-8.5! text-[16.5px]! text-[#0f172a]! box-border! font-extrabold! [#chalan-items-table_&]:py-1.25! [#chalan-items-table_&]:px-2.5! [#chalan-items-table_&]:h-10.5! [#chalan-items-table_&]:min-h-10.5! [#chalan-items-table_&]:max-h-10.5! [#chalan-items-table_&]:text-[17.5px]! [#chalan-items-table_&]:font-extrabold! [#chalan-items-table_&]:[border-width:1.5px]! [#chalan-items-table_&]:rounded-md! max-lg:[#chalan-items-table_&]:py-1.5! max-lg:[#chalan-items-table_&]:px-3! max-lg:[#chalan-items-table_&]:h-11.5! max-lg:[#chalan-items-table_&]:min-h-11.5! max-lg:[#chalan-items-table_&]:max-h-11.5! max-lg:[#chalan-items-table_&]:text-[18.5px]! [.bira-input-with-dag-wrap_&]:flex-[1_1_auto] [.bira-input-with-dag-wrap_&]:min-w-0 not-print:[#view-toka_&]:py-1! not-print:[#view-toka_&]:px-1.75! not-print:[#view-toka_&]:h-10.5! not-print:[#view-toka_&]:min-h-10.5! not-print:[#view-toka_&]:max-h-10.5! not-print:[#view-toka_&]:text-[19px]! not-print:[#view-toka_&]:font-extrabold!"
                value="${escapeHtml(qtyDisplay)}"
                placeholder="০০"
                oninput="window.handleChalanRowQtyChange('${r.id}', this.value)"
                onkeydown="window.handleChalanCellKeyDown(event, '${r.id}', 0)"
                ondblclick="window.handleChalanSameDagDblClick('${r.id}', event)"
              />
              <button
                type="button"
                tabindex="-1"
                class="${dagClasses}"
                id="chalan-same-dag-btn-${r.id}"
                title="${isMarked ? (isGroupStart ? 'গ্রুপ শুরু (একই দাগ)' : 'একই দাগে যুক্ত') : 'একই দাগ চিহ্নিত করতে ক্লিক করুন'}"
                onmousedown="event.preventDefault(); event.stopPropagation();"
                onclick="window.handleToggleChalanSameDagMark('${r.id}', event)"
                ondblclick="window.handleChalanSameDagDblClick('${r.id}', event)"
              >
                <span class="same-dag-v-line m-auto block w-0.75 h-4.5 bg-[#cbd5e1] rounded-xs [transition:background-color_0.15s_ease,width_0.15s_ease] [.btn-same-dag-vertical.is-active_&]:bg-[#16a34a] [.btn-same-dag-vertical.is-active_&]:w-1 [.btn-same-dag-vertical.is-active_&]:[box-shadow:0_0_2px_rgba(22,163,74,0.5)] [.btn-same-dag-vertical.is-active_&]:z-2 [.btn-same-dag-vertical.is-active:not(.conn-up):not(.conn-down)_&]:my-auto [.btn-same-dag-vertical.is-active:not(.conn-up):not(.conn-down)_&]:h-5 [.btn-same-dag-vertical.is-active:not(.conn-up):not(.conn-down)_&]:rounded-[3px] [.btn-same-dag-vertical.is-active:not(.conn-up).conn-down_&&]:h-[calc(50%+8px)] [.btn-same-dag-vertical.is-active:not(.conn-up).conn-down_&&]:mt-auto [.btn-same-dag-vertical.is-active:not(.conn-up).conn-down_&&]:-mb-1.25 [.btn-same-dag-vertical.is-active:not(.conn-up).conn-down_&&]:rounded-tl-[3px] [.btn-same-dag-vertical.is-active:not(.conn-up).conn-down_&&]:rounded-tr-[3px] [.btn-same-dag-vertical.is-active.conn-up:not(.conn-down)_&&&]:h-[calc(50%+8px)] [.btn-same-dag-vertical.is-active.conn-up:not(.conn-down)_&&&]:-mt-1.25 [.btn-same-dag-vertical.is-active.conn-up:not(.conn-down)_&&&]:mb-auto [.btn-same-dag-vertical.is-active.conn-up:not(.conn-down)_&&]:rounded-bl-[3px] [.btn-same-dag-vertical.is-active.conn-up:not(.conn-down)_&&]:rounded-br-[3px] [.btn-same-dag-vertical.is-active.conn-up.conn-down_&&&&]:-my-1.25 [.btn-same-dag-vertical.is-active.conn-up.conn-down_&&&&]:h-[calc(100%+10px)] [.btn-same-dag-vertical.is-active.conn-up.conn-down_&&&]:rounded-none"></span>
              </button>
            </div>
          </td>
          <td class="col-rate w-20.5 min-w-20.5 max-w-20.5 box-border align-top! not-print:[#view-toka_&]:w-23.5 not-print:[#view-toka_&]:min-w-23.5 not-print:[#view-toka_&]:max-w-23.5 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:w-27 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:min-w-24.5 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:max-w-31 not-print:lg:[#view-toka_.kachi-card.is-horizontally-full_&]:w-31" style="text-align: right; width: 130px;">
            <input
              type="text"
              inputmode="decimal"
              id="chalan-row-rate-${r.id}"
              class="input-num input-qty-rate w-full [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] text-right tracking-[0.02em] [font-variant-numeric:tabular-nums] py-0.75! px-1.5! m-0! h-8.5! min-h-8.5! max-h-8.5! text-[16.5px]! text-[#0f172a]! box-border! font-extrabold! [#chalan-items-table_&]:py-1.25! [#chalan-items-table_&]:px-2.5! [#chalan-items-table_&]:h-10.5! [#chalan-items-table_&]:min-h-10.5! [#chalan-items-table_&]:max-h-10.5! [#chalan-items-table_&]:text-[17.5px]! [#chalan-items-table_&]:font-extrabold! [#chalan-items-table_&]:[border-width:1.5px]! [#chalan-items-table_&]:rounded-md! max-lg:[#chalan-items-table_&]:py-1.5! max-lg:[#chalan-items-table_&]:px-3! max-lg:[#chalan-items-table_&]:h-11.5! max-lg:[#chalan-items-table_&]:min-h-11.5! max-lg:[#chalan-items-table_&]:max-h-11.5! max-lg:[#chalan-items-table_&]:text-[18.5px]! [.bira-input-with-dag-wrap_&]:flex-[1_1_auto] [.bira-input-with-dag-wrap_&]:min-w-0 not-print:[#view-toka_&]:py-1! not-print:[#view-toka_&]:px-1.75! not-print:[#view-toka_&]:h-10.5! not-print:[#view-toka_&]:min-h-10.5! not-print:[#view-toka_&]:max-h-10.5! not-print:[#view-toka_&]:text-[19px]! not-print:[#view-toka_&]:font-extrabold!"
              value="${escapeHtml(rateDisplay)}"
              placeholder="দর"
              oninput="window.handleChalanRowRateChange('${r.id}', this.value)"
              onkeydown="window.handleChalanCellKeyDown(event, '${r.id}', 1)"
            />
          </td>
          <td id="chalan-row-total-${r.id}" style="text-align: right; font-weight: 800; font-size: 15px; color: #0369a1; width: 150px;">
            ৳ ${formatCurrencyBengali(rowTotal)}
          </td>
          <td style="text-align: center; width: 45px;">
            <button
              type="button"
              class="btn-row-delete [#chalan-items-table_&]:w-8.5! [#chalan-items-table_&]:h-8.5! [#chalan-items-table_&]:text-[16px]! max-lg:[#chalan-items-table_&]:w-9.5! max-lg:[#chalan-items-table_&]:h-9.5! max-lg:[#chalan-items-table_&]:text-[17px]! p-1 bg-transparent [border:none] text-[#94a3b8] cursor-pointer [&&]:rounded-sm inline-flex items-center justify-center [transition:color_0.15s_ease,background-color_0.15s_ease] text-[14px] w-6.5 h-6.5 hover:text-[#ef4444] hover:bg-[#fee2e2] print:hidden! not-print:[#view-toka_&]:w-7 not-print:[#view-toka_&]:h-7 not-print:[#view-toka_&]:text-[16px] not-print:[#view-toka_&]:mt-1.5"
              title="রো মুছুন"
              onclick="window.handleChalanDeleteRow('${r.id}')"
            >
              ${icon('x')}
            </button>
          </td>
        `;
        tbody.appendChild(tr);
      });
    }
  }

  const deductions = storageService.getChalanDeductions(kachi.id);
  const pctInput = document.getElementById('deduct-commission-percent-input') as HTMLInputElement | null;
  if (pctInput) {
    pctInput.value = deductions.commissionPercent !== undefined && deductions.commissionPercent !== ''
      ? toBengaliNumber(deductions.commissionPercent)
      : '১২';
  }

  CHALAN_EXPENSE_FIELDS.forEach(({ key }) => {
    const input = document.getElementById(`deduct-${key}-input`) as HTMLInputElement | null;
    if (input) {
      const val = deductions[key];
      input.value = val !== undefined && val !== null ? toBengaliNumber(val) : '';
    }
  });

  const briddhiInput = document.getElementById('deduct-briddhi-input') as HTMLInputElement | null;
  if (briddhiInput) {
    briddhiInput.value = deductions.briddhi !== undefined && deductions.briddhi !== null ? toBengaliNumber(deductions.briddhi) : '';
  }

  const howladInput = document.getElementById('deduct-howlad-input') as HTMLInputElement | null;
  if (howladInput) {
    howladInput.value = deductions.howlad !== undefined && deductions.howlad !== null ? toBengaliNumber(deductions.howlad) : '';
  }

  const statName = document.getElementById('chalan-stat-name');
  if (statName) statName.textContent = kachi.name;

  updateChalanLiveCalculations(kachi.id);
}

export function generateChalanCopyHtml(
  kachi: Kachi,
  formattedDate: string,
  formattedTime: string,
  copyLabel: string,
  ponnoMulya: number,
  commission: number,
  deductions: ChalanDeductions,
  totalDeductions: number,
  sorbomot: number,
  pageNum: number = 1,
  totalPages?: number,
  totalBira?: number,
  afterKorton?: number,
  withBriddhi?: number
): string {
  const activeRows = storageService.getChalanWorkingRows(kachi.id);
  const chalanNo = storageService.getOrCreateChalanNumber(kachi.id);
  const computedTotalPages = totalPages ?? Math.max(1, Math.ceil(activeRows.length / CHALAN_PAGE_MAX_TRANSACTIONS));
  const startIdx = (pageNum - 1) * CHALAN_PAGE_MAX_TRANSACTIONS;
  const endIdx = Math.min(pageNum * CHALAN_PAGE_MAX_TRANSACTIONS, activeRows.length);
  const pageRows = activeRows.slice(startIdx, endIdx);
  const isFinalPage = pageNum === computedTotalPages;

  const data: StandaloneChalanPageData = {
    kachi,
    activeRows,
    pageRows,
    pageNum,
    totalPages: computedTotalPages,
    isFinalPage,
    pageStartRowIdx: startIdx,
    totalBira,
    ponnoMulya,
    commission,
    deductions,
    totalDeductions,
    afterKorton,
    withBriddhi,
    sorbomot,
    chalanNo,
    formattedDate,
    formattedTime,
  };

  const resolvedLabel = (copyLabel === 'আড়তের কপি' || copyLabel === 'দোকানের কপি' || copyLabel === '২য় কপি' || copyLabel === '২য় কপি')
    ? 'আড়তের কপি'
    : 'সরবরাহকারীর কপি';
  return buildSingleCopyHtml(data, resolvedLabel);
}

export function renderChalanPrintCopies(
  kachi: Kachi,
  ponnoMulya?: number,
  commission?: number,
  deductions?: ChalanDeductions,
  totalDeductions?: number,
  sorbomot?: number,
  totalBira?: number,
  afterKorton?: number,
  withBriddhi?: number
): void {
  const container = document.getElementById('chalan-print-container');
  if (!container || !kachi) return;

  const activeRows = storageService.getChalanWorkingRows(kachi.id);
  if (totalBira === undefined) {
    totalBira = activeRows.reduce((sum, r) => sum + (Number(parseBengaliOrEnglishNumber(r.quantity)) || 0), 0);
  }
  if (ponnoMulya === undefined) {
    ponnoMulya = activeRows.reduce(
      (sum, r) =>
        sum + (Number(parseBengaliOrEnglishNumber(r.quantity)) || 0) * (Number(parseBengaliOrEnglishNumber(r.rate)) || 0),
      0
    );
  }
  if (!deductions) {
    deductions = storageService.getChalanDeductions(kachi.id);
  }
  if (commission === undefined) {
    const rawPct = deductions.commissionPercent !== undefined && deductions.commissionPercent !== ''
      ? Number(parseBengaliOrEnglishNumber(deductions.commissionPercent))
      : 12;
    const pct = !isNaN(rawPct) && rawPct >= 0 ? rawPct : 12;
    commission = calculateChalanCommission(ponnoMulya, pct);
  }
  if (totalDeductions === undefined) {
    totalDeductions = calculateTotalChalanDeductions(commission, deductions);
  }
  if (afterKorton === undefined) {
    afterKorton = calculateChalanAfterKorton(ponnoMulya, totalDeductions);
  }
  const numBriddhi = Number(parseBengaliOrEnglishNumber(deductions.briddhi)) || 0;
  if (withBriddhi === undefined) {
    withBriddhi = calculateChalanWithBriddhi(afterKorton, numBriddhi);
  }
  const numHowlad = Number(parseBengaliOrEnglishNumber(deductions.howlad)) || 0;
  if (sorbomot === undefined) {
    sorbomot = calculateChalanGrandTotal(ponnoMulya, totalDeductions, numBriddhi, numHowlad);
  }

  const formattedDate = getFormattedBengaliDate();
  const formattedTime = getFormattedBengaliTime();
  const totalPages = Math.max(1, Math.ceil(activeRows.length / CHALAN_PAGE_MAX_TRANSACTIONS));
  const maxVisualRows = totalPages === 1 && activeRows.length <= CHALAN_COLUMN_CAPACITY
    ? activeRows.length
    : CHALAN_COLUMN_CAPACITY;
  const printCfg = getChalanStyleConfig(maxVisualRows, activeRows.length > CHALAN_COLUMN_CAPACITY);
  syncInPageChalanDynamicPrintStyles(printCfg);

  if (totalPages <= 1) {
    container.classList.remove('multi-page-mode');
    let copy1 = document.getElementById('chalan-copy-1');
    let copy2 = document.getElementById('chalan-copy-2');
    if (!copy1 || !copy2) {
      container.innerHTML = `
        <div class="chalan-print-copy print:[body.is-printing-chalan_&]:w-full! print:[body.is-printing-chalan_&]:h-full! print:[body.is-printing-chalan_&]:min-w-0! print:[body.is-printing-chalan_&]:flex! print:[body.is-printing-chalan_&]:flex-col! print:[#view-chalan.active_&]:w-full! print:[#view-chalan.active_&]:h-full! print:[#view-chalan.active_&]:min-w-0! print:[#view-chalan.active_&]:flex! print:[#view-chalan.active_&]:flex-col!" id="chalan-copy-1"></div>
        <div class="chalan-print-divider">
          <span class="chalan-print-scissors">${icon('scissors')}</span>
        </div>
        <div class="chalan-print-copy print:[body.is-printing-chalan_&]:w-full! print:[body.is-printing-chalan_&]:h-full! print:[body.is-printing-chalan_&]:min-w-0! print:[body.is-printing-chalan_&]:flex! print:[body.is-printing-chalan_&]:flex-col! print:[#view-chalan.active_&]:w-full! print:[#view-chalan.active_&]:h-full! print:[#view-chalan.active_&]:min-w-0! print:[#view-chalan.active_&]:flex! print:[#view-chalan.active_&]:flex-col!" id="chalan-copy-2"></div>
      `;
      copy1 = document.getElementById('chalan-copy-1');
      copy2 = document.getElementById('chalan-copy-2');
    }
    if (copy1 && copy2) {
      copy1.innerHTML = generateChalanCopyHtml(
        kachi,
        formattedDate,
        formattedTime,
        'সরবরাহকারীর কপি',
        ponnoMulya,
        commission,
        deductions,
        totalDeductions,
        sorbomot,
        1,
        1,
        totalBira,
        afterKorton,
        withBriddhi
      );
      copy2.innerHTML = generateChalanCopyHtml(
        kachi,
        formattedDate,
        formattedTime,
        'আড়তের কপি',
        ponnoMulya,
        commission,
        deductions,
        totalDeductions,
        sorbomot,
        1,
        1,
        totalBira,
        afterKorton,
        withBriddhi
      );
      return;
    }
  }

  container.classList.add('multi-page-mode');
  let multiPagesHtml = '';
  for (let p = 1; p <= totalPages; p++) {
    const copy1Html = generateChalanCopyHtml(
      kachi,
      formattedDate,
      formattedTime,
      'সরবরাহকারীর কপি',
      ponnoMulya,
      commission,
      deductions,
      totalDeductions,
      sorbomot,
      p,
      totalPages,
      totalBira,
      afterKorton,
      withBriddhi
    );
    const copy2Html = generateChalanCopyHtml(
      kachi,
      formattedDate,
      formattedTime,
      'আড়তের কপি',
      ponnoMulya,
      commission,
      deductions,
      totalDeductions,
      sorbomot,
      p,
      totalPages,
      totalBira,
      afterKorton,
      withBriddhi
    );

    multiPagesHtml += `
      <div class="chalan-print-page-wrapper print:[body.is-printing-chalan_&]:my-0! print:[body.is-printing-chalan_&]:mx-auto! print:[body.is-printing-chalan_&]:grid! print:[body.is-printing-chalan_&]:grid-cols-[minmax(0,60fr)_auto_minmax(0,40fr)]! print:[body.is-printing-chalan_&]:gap-x-[1.2mm]! print:[body.is-printing-chalan_&]:w-full! print:[body.is-printing-chalan_&]:max-w-[207mm]! print:[body.is-printing-chalan_&]:h-[294.5mm]! print:[body.is-printing-chalan_&]:max-h-[294.5mm]! print:[body.is-printing-chalan_&]:overflow-hidden! print:[body.is-printing-chalan_&]:[page-break-after:always]! print:[body.is-printing-chalan_&]:break-after-page! print:[#view-chalan.active_&]:my-0! print:[#view-chalan.active_&]:mx-auto! print:[#view-chalan.active_&]:grid! print:[#view-chalan.active_&]:grid-cols-[minmax(0,60fr)_auto_minmax(0,40fr)]! print:[#view-chalan.active_&]:gap-x-[1.2mm]! print:[#view-chalan.active_&]:w-full! print:[#view-chalan.active_&]:max-w-[207mm]! print:[#view-chalan.active_&]:h-[294.5mm]! print:[#view-chalan.active_&]:max-h-[294.5mm]! print:[#view-chalan.active_&]:overflow-hidden! print:[#view-chalan.active_&]:[page-break-after:always]! print:[#view-chalan.active_&]:break-after-page! print:[body.is-printing-chalan_&:last-child]:[page-break-after:avoid]! print:[body.is-printing-chalan_&:last-child]:break-after-avoid! print:[#view-chalan.active_&:last-child]:[page-break-after:avoid]! print:[#view-chalan.active_&:last-child]:break-after-avoid!">
        <div class="chalan-print-copy print:[body.is-printing-chalan_&]:w-full! print:[body.is-printing-chalan_&]:h-full! print:[body.is-printing-chalan_&]:min-w-0! print:[body.is-printing-chalan_&]:flex! print:[body.is-printing-chalan_&]:flex-col! print:[#view-chalan.active_&]:w-full! print:[#view-chalan.active_&]:h-full! print:[#view-chalan.active_&]:min-w-0! print:[#view-chalan.active_&]:flex! print:[#view-chalan.active_&]:flex-col!">${copy1Html}</div>
        <div class="chalan-print-divider"><span class="chalan-print-scissors">${icon('scissors')}</span></div>
        <div class="chalan-print-copy print:[body.is-printing-chalan_&]:w-full! print:[body.is-printing-chalan_&]:h-full! print:[body.is-printing-chalan_&]:min-w-0! print:[body.is-printing-chalan_&]:flex! print:[body.is-printing-chalan_&]:flex-col! print:[#view-chalan.active_&]:w-full! print:[#view-chalan.active_&]:h-full! print:[#view-chalan.active_&]:min-w-0! print:[#view-chalan.active_&]:flex! print:[#view-chalan.active_&]:flex-col!">${copy2Html}</div>
      </div>
    `;
  }
  container.innerHTML = multiPagesHtml;
}

export function openChalanSelectorModal(): void {
  if (!storageService.canPerformAction('chalan', 'view')) {
    toast.warning('আপনার অ্যাকাউন্টে চালান দেখার অনুমতি নেই।');
    return;
  }
  const container = document.getElementById('chalan-modal-kachi-list');
  const kachis = storageService
    .getKachis()
    .filter((k) => !k.isVoided && storageService.canAccessKachiForCurrentUser(k));
  if (container) {
    container.innerHTML = '';
    if (kachis.length === 0) {
      container.innerHTML = `
        <div style="text-align: center; padding: 16px; color: #94a3b8;">
          কোনো কাঁচি নেই
        </div>
      `;
    } else {
      kachis.forEach((kachi) => {
        const activeRows = kachi.rows.filter((r) => !r.isVoided);
        let pTotal = 0;
        activeRows.forEach((r) => {
          pTotal += (Number(parseBengaliOrEnglishNumber(r.quantity)) || 0) * (Number(parseBengaliOrEnglishNumber(r.rate)) || 0);
        });

        const cardBtn = document.createElement('button');
        cardBtn.type = 'button';
        cardBtn.className = 'kachi-select-chip not-print:[#select-chalan-modal_&>div>div>div:first-child]:text-[16.5px]! not-print:[#select-chalan-modal_&>div>div>div:last-child]:text-[13.5px]!';
        cardBtn.style.width = '100%';
        cardBtn.style.justifyContent = 'space-between';
        cardBtn.style.padding = '12px 14px';
        cardBtn.innerHTML = `
          <div style="display: flex; align-items: center; gap: 8px; text-align: left;">
            <span style="font-size: 18px;">${icon('fileText')}</span>
            <div>
              <div style="font-weight: 700; color: #0f172a; font-size: 14.5px;">কাঁচি: ${escapeHtml(kachi.name)}</div>
              <div style="font-size: 12px; color: #64748b;">${toBengaliNumber(activeRows.length)} টি এন্ট্রি</div>
            </div>
          </div>
          <div style="text-align: right;">
            <div style="font-weight: 700; color: #0369a1; font-size: 14px;">${formatCurrency(pTotal)}</div>
            <div style="font-size: 11px; color: #64748b;">পণ্যমূল্য</div>
          </div>
        `;
        cardBtn.onclick = function () {
          closeChalanSelectorModal();
          openChalanView(kachi.id);
        };
        container.appendChild(cardBtn);
      });
    }
  }

  const modal = document.getElementById('select-chalan-modal');
  if (modal) modal.classList.add('active');
}

export function closeChalanSelectorModal(): void {
  const modal = document.getElementById('select-chalan-modal');
  if (modal) modal.classList.remove('active');
}

export interface StandaloneChalanData {
  kachi: Kachi;
  activeRows: Array<{ quantity: number | string; rate: number | string; biraToka?: number | string; recordedBy?: string }>;
  totalBira?: number;
  ponnoMulya: number;
  commission: number;
  deductions: ChalanDeductions;
  totalDeductions: number;
  afterKorton?: number;
  withBriddhi?: number;
  sorbomot: number;
  chalanNo: string;
  formattedDate: string;
  formattedTime: string;
}

export interface StandaloneChalanPageData extends StandaloneChalanData {
  pageRows?: Array<{ quantity: number | string; rate: number | string; biraToka?: number | string; recordedBy?: string }>;
  pageIndex?: number;
  pageNum?: number;
  totalPages?: number;
  isFinalPage?: boolean;
  pageStartRowIdx?: number;
}

export const PAN_LEAF_WATERMARK_SVG = `
  <div class="chalan-watermark print:absolute! print:top-[50%]! print:left-[50%]! print:transform-[translate(-50%,-50%)]! print:w-[75%]! print:max-w-62.5! print:pointer-events-none! print:z-0! print:opacity-[0.085]! print:flex! print:items-center! print:justify-center! print:[-webkit-print-color-adjust:exact]! print:[print-color-adjust:exact]!" aria-hidden="true">
    <svg viewBox="0 0 200 250" fill="none" xmlns="http://www.w3.org/2000/svg" class="pan-leaf-svg print:w-full! print:h-auto!">
      <path d="M100 22 C100 8 103 2 101 0 C99 0 97 8 97 22 C58 28 10 68 10 132 C10 188 65 224 100 248 C135 224 190 188 190 132 C190 68 142 28 100 22 Z" fill="#15803d" stroke="#14532d" stroke-width="2"/>
      <path d="M100 22 Q99 130 100 248" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M100 58 Q65 78 30 108" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M100 58 Q135 78 170 108" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M100 92 Q60 118 25 152" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M100 92 Q140 118 175 152" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M100 130 Q65 158 35 192" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M100 130 Q135 158 165 192" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M100 170 Q75 192 55 218" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M100 170 Q125 192 145 218" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round"/>
    </svg>
  </div>
`;

export const PAN_LEAF_HEADER_LOGO_SVG = `
  <svg class="pan-header-logo print:w-6! print:h-7! print:shrink-0! print:inline-block! print:[#view-chalan.active_&]:shrink-0! print:[#view-chalan.active_&]:block!" width="18" height="22" viewBox="0 0 200 250" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M100 22 C100 8 103 2 101 0 C99 0 97 8 97 22 C58 28 10 68 10 132 C10 188 65 224 100 248 C135 224 190 188 190 132 C190 68 142 28 100 22 Z" fill="#16a34a" stroke="#14532d" stroke-width="6"/>
    <path d="M100 26 C64 32 22 68 22 130 C22 178 68 212 100 234 C132 212 178 178 178 130 C178 68 136 32 100 26 Z" fill="#15803d"/>
    <path d="M100 22 Q99 130 100 244" stroke="#dcfce7" stroke-width="5" stroke-linecap="round"/>
    <path d="M100 56 Q65 76 30 106" stroke="#dcfce7" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M100 56 Q135 76 170 106" stroke="#dcfce7" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M100 92 Q60 116 25 150" stroke="#dcfce7" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M100 92 Q140 116 175 150" stroke="#dcfce7" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M100 130 Q65 156 35 190" stroke="#dcfce7" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M100 130 Q135 156 165 190" stroke="#dcfce7" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M100 168 Q76 188 58 212" stroke="#dcfce7" stroke-width="3" stroke-linecap="round"/>
    <path d="M100 168 Q124 188 142 212" stroke="#dcfce7" stroke-width="3" stroke-linecap="round"/>
  </svg>
`;

export interface ChalanCopyVariantStyle {
  copyPadding: string;
  copyBorderWidth: string;
  headerTitleSize: string;
  titleMaxWidthOffset: string;
  panLogoWidth: string;
  panLogoHeight: string;
  headerSubtitleSize: string;
  bismillahSize: string;
  ownerSize: string;
  founderSize: string;
  markaSize: string;
  addressSize: string;
  mobileSize: string;
  identityPadding: string;
  headerPaddingBottom: string;
  headerMarginBottom: string;
  badgeSize: string;
  badgePadding: string;
  metaFontSize: string;
  partyFontSize: string;
  partyPadding: string;
  partyGap: string;
  bodySplitSideWidth: string;
  bodySplitGap: string;
  tableHeaderFontSize: string;
  tableTwoColHeaderFontSize: string;
  tableNumberFontSize: string;
  tableTwoColNumberFontSize: string;
  totalBiraSize: string;
  tableHeaderPadding: string;
  tableCellPadding: string;
  tableTwoColCellPadding: string;
  tableLineHeight: string;
  colQtyWidth: string;
  colRateWidth: string;
  colTotalWidth: string;
  twoColQtyWidth: string;
  twoColRateWidth: string;
  twoColTotalWidth: string;
  tableNumberLetterSpacing: string;
  tableTwoColNumberLetterSpacing: string;
  sectionTitleSize: string;
  sectionTitlePadding: string;
  deductLabelFontSize: string;
  deductValFontSize: string;
  deductCellPadding: string;
  deductTotalPadding: string;
  deductItemMinHeight: string;
  calcBoxPadding: string;
  calcRowPadding: string;
  calcLabelFontSize: string;
  calcValFontSize: string;
  grandTotalLabelSize: string;
  grandTotalFontSize: string;
  grandTotalPadding: string;
  signatureMarginTop: string;
  signatureFontSize: string;
  footerMarginTop: string;
  footerFontSize: string;
  footerBrandingSize: string;
}

export interface ChalanStyleConfig extends ChalanCopyVariantStyle {
  supplier: ChalanCopyVariantStyle;
  shop: ChalanCopyVariantStyle;
  isTwoCol: boolean;
}

export const CHALAN_PAGE_MAX_TRANSACTIONS = 60;
export const CHALAN_COLUMN_CAPACITY = 30;

export function getChalanPreparerName(
  kachi: Kachi,
  activeRows?: Array<{ recordedBy?: string }>
): string {
  // 1. Check activeRows of this chalan (these were initialized from the Kachi's rows)
  if (activeRows && activeRows.length > 0) {
    for (const r of activeRows) {
      if (r.recordedBy && r.recordedBy.trim()) {
        return r.recordedBy.trim();
      }
    }
  }

  // 2. Check kachi.rows directly
  if (kachi && kachi.rows && kachi.rows.length > 0) {
    const nonVoided = kachi.rows.filter((r) => !r.isVoided);
    for (const r of nonVoided) {
      if (r.recordedBy && r.recordedBy.trim()) {
        return r.recordedBy.trim();
      }
    }
    for (const r of kachi.rows) {
      if (r.recordedBy && r.recordedBy.trim()) {
        return r.recordedBy.trim();
      }
    }
  }

  // 3. Check kachi assigned staff
  if (kachi && kachi.assignedStaffName && kachi.assignedStaffName.trim()) {
    return kachi.assignedStaffName.trim();
  }

  // 4. Check if kachi itself has a recordedBy or createdBy attribute
  const anyKachi = kachi as unknown as { recordedBy?: string; createdBy?: string; author?: string };
  if (anyKachi.recordedBy && anyKachi.recordedBy.trim()) return anyKachi.recordedBy.trim();
  if (anyKachi.createdBy && anyKachi.createdBy.trim()) return anyKachi.createdBy.trim();
  if (anyKachi.author && anyKachi.author.trim()) return anyKachi.author.trim();

  // 5. Fall back to current login staff user name if reliable
  const currentStaff = storageService.getStaffUserName();
  if (currentStaff && currentStaff.trim()) {
    return currentStaff.trim();
  }

  return '';
}

export function getChalanStyleConfig(rowCount: number, isTwoCol: boolean = false): ChalanStyleConfig {
  const visualRowCount = Math.min(CHALAN_COLUMN_CAPACITY, Math.max(1, rowCount));

  let supplier: ChalanCopyVariantStyle;
  let shop: ChalanCopyVariantStyle;

  if (!isTwoCol && visualRowCount <= 8) {
    supplier = {
      copyPadding: '1.2mm 1.7mm',
      copyBorderWidth: '1.5px',
      headerTitleSize: '30px',
      titleMaxWidthOffset: '50px',
      panLogoWidth: '22',
      panLogoHeight: '27',
      headerSubtitleSize: '14.5px',
      bismillahSize: '17.5px',
      ownerSize: '17px',
      founderSize: '16.5px',
      markaSize: '16.5px',
      addressSize: '12px',
      mobileSize: '16.5px',
      identityPadding: '1.8px 12px',
      headerPaddingBottom: '1.5px',
      headerMarginBottom: '3px',
      badgeSize: '17px',
      badgePadding: '3px 18px',
      metaFontSize: '16px',
      partyFontSize: '16px',
      partyPadding: '2px 6.5px',
      partyGap: '3px',
      bodySplitSideWidth: '46mm',
      bodySplitGap: '1.3mm',
      tableHeaderFontSize: '18.5px',
      tableTwoColHeaderFontSize: '16px',
      tableNumberFontSize: '25.5px',
      tableTwoColNumberFontSize: '19px',
      totalBiraSize: '19.5px',
      tableHeaderPadding: '4px 3px',
      tableCellPadding: '5px 3px',
      tableTwoColCellPadding: '1.8px 2px',
      tableLineHeight: '1.16',
      colQtyWidth: '22.5%',
      colRateWidth: '25.5%',
      colTotalWidth: '52%',
      twoColQtyWidth: '13.5%',
      twoColRateWidth: '15%',
      twoColTotalWidth: '21.5%',
      tableNumberLetterSpacing: '-0.025em',
      tableTwoColNumberLetterSpacing: '-0.45px',
      sectionTitleSize: '16px',
      sectionTitlePadding: '3.5px 4px',
      deductLabelFontSize: '15px',
      deductValFontSize: '16.2px',
      deductCellPadding: '4.5px 4px',
      deductTotalPadding: '4px 4px',
      deductItemMinHeight: '27px',
      calcBoxPadding: '4.5px 7px',
      calcRowPadding: '2px 5px',
      calcLabelFontSize: '17px',
      calcValFontSize: '20.5px',
      grandTotalLabelSize: '19px',
      grandTotalFontSize: '25px',
      grandTotalPadding: '4.5px 7px',
      signatureMarginTop: '20px',
      signatureFontSize: '15.5px',
      footerMarginTop: '3.5px',
      footerFontSize: '13.5px',
      footerBrandingSize: '13.8px',
    };
    shop = {
      copyPadding: '1.4mm 1.3mm',
      copyBorderWidth: '1.2px',
      headerTitleSize: '18.2px',
      titleMaxWidthOffset: '34px',
      panLogoWidth: '14',
      panLogoHeight: '18',
      headerSubtitleSize: '11.5px',
      bismillahSize: '13.5px',
      ownerSize: '12.8px',
      founderSize: '12.3px',
      markaSize: '12.3px',
      addressSize: '8.1px',
      mobileSize: '12.3px',
      identityPadding: '1.6px 8px',
      headerPaddingBottom: '2px',
      headerMarginBottom: '4px',
      badgeSize: '13px',
      badgePadding: '2.5px 12px',
      metaFontSize: '12.4px',
      partyFontSize: '12.2px',
      partyPadding: '2.2px 5px',
      partyGap: '3px',
      bodySplitSideWidth: '28mm',
      bodySplitGap: '1.2mm',
      tableHeaderFontSize: '14px',
      tableTwoColHeaderFontSize: '12px',
      tableNumberFontSize: '18px',
      tableTwoColNumberFontSize: '13.5px',
      totalBiraSize: '15px',
      tableHeaderPadding: '4px 4.5px',
      tableCellPadding: '7.5px 4.5px',
      tableTwoColCellPadding: '1.5px 2px',
      tableLineHeight: '1.22',
      colQtyWidth: '28%',
      colRateWidth: '32%',
      colTotalWidth: '40%',
      twoColQtyWidth: '13%',
      twoColRateWidth: '14%',
      twoColTotalWidth: '23%',
      tableNumberLetterSpacing: '-0.01em',
      tableTwoColNumberLetterSpacing: '-0.35px',
      sectionTitleSize: '12.4px',
      sectionTitlePadding: '3.2px 3.5px',
      deductLabelFontSize: '11.4px',
      deductValFontSize: '12.2px',
      deductCellPadding: '5.5px 3.5px',
      deductTotalPadding: '3.5px 3.5px',
      deductItemMinHeight: '29px',
      calcBoxPadding: '4.5px 6px',
      calcRowPadding: '2.2px 4px',
      calcLabelFontSize: '13px',
      calcValFontSize: '15.5px',
      grandTotalLabelSize: '14.5px',
      grandTotalFontSize: '18.5px',
      grandTotalPadding: '4px 6px',
      signatureMarginTop: '24px',
      signatureFontSize: '12.4px',
      footerMarginTop: '3.5px',
      footerFontSize: '11.2px',
      footerBrandingSize: '11.8px',
    };
  } else if (!isTwoCol && visualRowCount <= 14) {
    supplier = {
      copyPadding: '0.95mm 1.5mm',
      copyBorderWidth: '1.5px',
      headerTitleSize: '29px',
      titleMaxWidthOffset: '48px',
      panLogoWidth: '21.5',
      panLogoHeight: '26',
      headerSubtitleSize: '13.6px',
      bismillahSize: '16.6px',
      ownerSize: '16.2px',
      founderSize: '15.8px',
      markaSize: '15.8px',
      addressSize: '11.9px',
      mobileSize: '15.8px',
      identityPadding: '1.2px 11px',
      headerPaddingBottom: '0.8px',
      headerMarginBottom: '1.6px',
      badgeSize: '16px',
      badgePadding: '1.8px 15px',
      metaFontSize: '15.2px',
      partyFontSize: '15px',
      partyPadding: '1.2px 5.5px',
      partyGap: '1.6px',
      bodySplitSideWidth: '45.5mm',
      bodySplitGap: '1.3mm',
      tableHeaderFontSize: '17.6px',
      tableTwoColHeaderFontSize: '15.4px',
      tableNumberFontSize: '22.4px',
      tableTwoColNumberFontSize: '18px',
      totalBiraSize: '18.2px',
      tableHeaderPadding: '2.4px 3px',
      tableCellPadding: '1.6px 3px',
      tableTwoColCellPadding: '1.4px 1.8px',
      tableLineHeight: '1.08',
      colQtyWidth: '22.5%',
      colRateWidth: '25.5%',
      colTotalWidth: '52%',
      twoColQtyWidth: '13%',
      twoColRateWidth: '14.5%',
      twoColTotalWidth: '22.5%',
      tableNumberLetterSpacing: '-0.025em',
      tableTwoColNumberLetterSpacing: '-0.45px',
      sectionTitleSize: '15.4px',
      sectionTitlePadding: '2.6px 4px',
      deductLabelFontSize: '14.6px',
      deductValFontSize: '15.8px',
      deductCellPadding: '3.2px 3.8px',
      deductTotalPadding: '2.8px 3.8px',
      deductItemMinHeight: '21.5px',
      calcBoxPadding: '3px 6px',
      calcRowPadding: '1.1px 4.5px',
      calcLabelFontSize: '16px',
      calcValFontSize: '19px',
      grandTotalLabelSize: '18px',
      grandTotalFontSize: '23.2px',
      grandTotalPadding: '3px 6px',
      signatureMarginTop: '9px',
      signatureFontSize: '14.8px',
      footerMarginTop: '2px',
      footerFontSize: '12.8px',
      footerBrandingSize: '13.2px',
    };
    shop = {
      copyPadding: '1.1mm 1.2mm',
      copyBorderWidth: '1.2px',
      headerTitleSize: '18px',
      titleMaxWidthOffset: '34px',
      panLogoWidth: '14',
      panLogoHeight: '18',
      headerSubtitleSize: '11px',
      bismillahSize: '13px',
      ownerSize: '12.4px',
      founderSize: '12px',
      markaSize: '12px',
      addressSize: '8px',
      mobileSize: '12px',
      identityPadding: '1.3px 7.5px',
      headerPaddingBottom: '1.2px',
      headerMarginBottom: '2.5px',
      badgeSize: '12.4px',
      badgePadding: '2px 11px',
      metaFontSize: '12px',
      partyFontSize: '11.8px',
      partyPadding: '1.8px 5px',
      partyGap: '2.2px',
      bodySplitSideWidth: '28mm',
      bodySplitGap: '1.1mm',
      tableHeaderFontSize: '13.4px',
      tableTwoColHeaderFontSize: '11.8px',
      tableNumberFontSize: '16.8px',
      tableTwoColNumberFontSize: '13.2px',
      totalBiraSize: '14.2px',
      tableHeaderPadding: '3px 4px',
      tableCellPadding: '4.5px 4px',
      tableTwoColCellPadding: '1.4px 1.8px',
      tableLineHeight: '1.17',
      colQtyWidth: '28%',
      colRateWidth: '32%',
      colTotalWidth: '40%',
      twoColQtyWidth: '13%',
      twoColRateWidth: '14%',
      twoColTotalWidth: '23%',
      tableNumberLetterSpacing: '-0.01em',
      tableTwoColNumberLetterSpacing: '-0.35px',
      sectionTitleSize: '12px',
      sectionTitlePadding: '2.6px 3px',
      deductLabelFontSize: '11.2px',
      deductValFontSize: '12px',
      deductCellPadding: '4px 3px',
      deductTotalPadding: '3px 3px',
      deductItemMinHeight: '23px',
      calcBoxPadding: '3.2px 5.5px',
      calcRowPadding: '1.6px 3.5px',
      calcLabelFontSize: '12.6px',
      calcValFontSize: '14.8px',
      grandTotalLabelSize: '14px',
      grandTotalFontSize: '17.6px',
      grandTotalPadding: '3.2px 5.5px',
      signatureMarginTop: '16px',
      signatureFontSize: '12px',
      footerMarginTop: '2.5px',
      footerFontSize: '10.8px',
      footerBrandingSize: '11.4px',
    };
  } else if (!isTwoCol && visualRowCount <= 20) {
    supplier = {
      copyPadding: '0.8mm 1.45mm',
      copyBorderWidth: '1.5px',
      headerTitleSize: '28.5px',
      titleMaxWidthOffset: '46px',
      panLogoWidth: '21',
      panLogoHeight: '25.5',
      headerSubtitleSize: '13px',
      bismillahSize: '15.8px',
      ownerSize: '15.4px',
      founderSize: '15px',
      markaSize: '15px',
      addressSize: '11.8px',
      mobileSize: '15px',
      identityPadding: '0.9px 10px',
      headerPaddingBottom: '0.5px',
      headerMarginBottom: '1.2px',
      badgeSize: '15.4px',
      badgePadding: '1.3px 13px',
      metaFontSize: '14.6px',
      partyFontSize: '14.4px',
      partyPadding: '0.85px 5px',
      partyGap: '1.2px',
      bodySplitSideWidth: '45mm',
      bodySplitGap: '1.25mm',
      tableHeaderFontSize: '16.6px',
      tableTwoColHeaderFontSize: '14.6px',
      tableNumberFontSize: '20.5px',
      tableTwoColNumberFontSize: '17px',
      totalBiraSize: '17.2px',
      tableHeaderPadding: '1.7px 2.8px',
      tableCellPadding: '0.5px 2.8px',
      tableTwoColCellPadding: '1px 1.6px',
      tableLineHeight: '1.03',
      colQtyWidth: '22.5%',
      colRateWidth: '25.5%',
      colTotalWidth: '52%',
      twoColQtyWidth: '13%',
      twoColRateWidth: '14.5%',
      twoColTotalWidth: '22.5%',
      tableNumberLetterSpacing: '-0.025em',
      tableTwoColNumberLetterSpacing: '-0.45px',
      sectionTitleSize: '15px',
      sectionTitlePadding: '2.3px 3.5px',
      deductLabelFontSize: '14px',
      deductValFontSize: '15.2px',
      deductCellPadding: '2.4px 3.5px',
      deductTotalPadding: '2.2px 3.5px',
      deductItemMinHeight: '19.5px',
      calcBoxPadding: '1.8px 5.5px',
      calcRowPadding: '0.55px 4px',
      calcLabelFontSize: '15.2px',
      calcValFontSize: '17.8px',
      grandTotalLabelSize: '16.8px',
      grandTotalFontSize: '21.4px',
      grandTotalPadding: '2.1px 5.5px',
      signatureMarginTop: '5.5px',
      signatureFontSize: '14px',
      footerMarginTop: '1.5px',
      footerFontSize: '12.2px',
      footerBrandingSize: '12.8px',
    };
    shop = {
      copyPadding: '1.05mm 1.15mm',
      copyBorderWidth: '1.2px',
      headerTitleSize: '17.8px',
      titleMaxWidthOffset: '33px',
      panLogoWidth: '13.5',
      panLogoHeight: '17.5',
      headerSubtitleSize: '10.8px',
      bismillahSize: '12.6px',
      ownerSize: '12.2px',
      founderSize: '11.8px',
      markaSize: '11.8px',
      addressSize: '8px',
      mobileSize: '11.8px',
      identityPadding: '1.2px 7px',
      headerPaddingBottom: '1px',
      headerMarginBottom: '2px',
      badgeSize: '12.2px',
      badgePadding: '1.8px 10px',
      metaFontSize: '11.6px',
      partyFontSize: '11.5px',
      partyPadding: '1.5px 4.8px',
      partyGap: '2px',
      bodySplitSideWidth: '27.5mm',
      bodySplitGap: '1.05mm',
      tableHeaderFontSize: '13px',
      tableTwoColHeaderFontSize: '11.5px',
      tableNumberFontSize: '15.8px',
      tableTwoColNumberFontSize: '13px',
      totalBiraSize: '13.8px',
      tableHeaderPadding: '2.6px 3.5px',
      tableCellPadding: '3.2px 3.5px',
      tableTwoColCellPadding: '1.4px 1.4px',
      tableLineHeight: '1.14',
      colQtyWidth: '28%',
      colRateWidth: '32%',
      colTotalWidth: '40%',
      twoColQtyWidth: '13%',
      twoColRateWidth: '14%',
      twoColTotalWidth: '23%',
      tableNumberLetterSpacing: '-0.01em',
      tableTwoColNumberLetterSpacing: '-0.35px',
      sectionTitleSize: '11.8px',
      sectionTitlePadding: '2.4px 3px',
      deductLabelFontSize: '11px',
      deductValFontSize: '11.6px',
      deductCellPadding: '3.2px 2.8px',
      deductTotalPadding: '2.6px 2.8px',
      deductItemMinHeight: '21px',
      calcBoxPadding: '2.8px 5px',
      calcRowPadding: '1.3px 3.5px',
      calcLabelFontSize: '12.2px',
      calcValFontSize: '14.2px',
      grandTotalLabelSize: '13.5px',
      grandTotalFontSize: '17px',
      grandTotalPadding: '2.8px 5px',
      signatureMarginTop: '13px',
      signatureFontSize: '11.6px',
      footerMarginTop: '2px',
      footerFontSize: '10.6px',
      footerBrandingSize: '11.2px',
    };
  } else if (!isTwoCol && visualRowCount <= 25) {
    supplier = {
      copyPadding: '0.68mm 1.35mm',
      copyBorderWidth: '1.5px',
      headerTitleSize: '27px',
      titleMaxWidthOffset: '45px',
      panLogoWidth: '19.5',
      panLogoHeight: '24',
      headerSubtitleSize: '12.2px',
      bismillahSize: '14.8px',
      ownerSize: '14.4px',
      founderSize: '14px',
      markaSize: '14px',
      addressSize: '11.4px',
      mobileSize: '14px',
      identityPadding: '0.75px 9px',
      headerPaddingBottom: '0.3px',
      headerMarginBottom: '0.8px',
      badgeSize: '14.4px',
      badgePadding: '1px 11px',
      metaFontSize: '13.6px',
      partyFontSize: '13.2px',
      partyPadding: '0.65px 4.5px',
      partyGap: '0.9px',
      bodySplitSideWidth: '44mm',
      bodySplitGap: '1.2mm',
      tableHeaderFontSize: '15.2px',
      tableTwoColHeaderFontSize: '14px',
      tableNumberFontSize: '17.8px',
      tableTwoColNumberFontSize: '16px',
      totalBiraSize: '16px',
      tableHeaderPadding: '1.2px 2.5px',
      tableCellPadding: '0.18px 2.5px',
      tableTwoColCellPadding: '0.5px 1.4px',
      tableLineHeight: '0.99',
      colQtyWidth: '22.5%',
      colRateWidth: '25.5%',
      colTotalWidth: '52%',
      twoColQtyWidth: '13%',
      twoColRateWidth: '14.5%',
      twoColTotalWidth: '22.5%',
      tableNumberLetterSpacing: '-0.025em',
      tableTwoColNumberLetterSpacing: '-0.45px',
      sectionTitleSize: '14.2px',
      sectionTitlePadding: '2px 3.2px',
      deductLabelFontSize: '13.4px',
      deductValFontSize: '14.6px',
      deductCellPadding: '1.6px 3px',
      deductTotalPadding: '1.8px 3px',
      deductItemMinHeight: '17.5px',
      calcBoxPadding: '1.3px 5px',
      calcRowPadding: '0.35px 4px',
      calcLabelFontSize: '14.2px',
      calcValFontSize: '16.6px',
      grandTotalLabelSize: '15.6px',
      grandTotalFontSize: '19.8px',
      grandTotalPadding: '1.6px 5.5px',
      signatureMarginTop: '3.5px',
      signatureFontSize: '13px',
      footerMarginTop: '1px',
      footerFontSize: '11.6px',
      footerBrandingSize: '12px',
    };
    shop = {
      copyPadding: '0.95mm 1.1mm',
      copyBorderWidth: '1.2px',
      headerTitleSize: '17.5px',
      titleMaxWidthOffset: '33px',
      panLogoWidth: '13',
      panLogoHeight: '17',
      headerSubtitleSize: '10.5px',
      bismillahSize: '12.4px',
      ownerSize: '11.8px',
      founderSize: '11.5px',
      markaSize: '11.5px',
      addressSize: '7.9px',
      mobileSize: '11.5px',
      identityPadding: '1px 6.5px',
      headerPaddingBottom: '0.6px',
      headerMarginBottom: '1.5px',
      badgeSize: '12px',
      badgePadding: '1.5px 10px',
      metaFontSize: '11.3px',
      partyFontSize: '11.2px',
      partyPadding: '1.3px 4.5px',
      partyGap: '1.8px',
      bodySplitSideWidth: '27mm',
      bodySplitGap: '1mm',
      tableHeaderFontSize: '12.4px',
      tableTwoColHeaderFontSize: '11.2px',
      tableNumberFontSize: '14.8px',
      tableTwoColNumberFontSize: '12.4px',
      totalBiraSize: '13px',
      tableHeaderPadding: '2px 3.2px',
      tableCellPadding: '2px 3.2px',
      tableTwoColCellPadding: '1.2px 1.2px',
      tableLineHeight: '1.12',
      colQtyWidth: '28%',
      colRateWidth: '32%',
      colTotalWidth: '40%',
      twoColQtyWidth: '13%',
      twoColRateWidth: '14%',
      twoColTotalWidth: '23%',
      tableNumberLetterSpacing: '-0.01em',
      tableTwoColNumberLetterSpacing: '-0.35px',
      sectionTitleSize: '11.4px',
      sectionTitlePadding: '2.2px 2.8px',
      deductLabelFontSize: '10.6px',
      deductValFontSize: '11.4px',
      deductCellPadding: '2.4px 2.6px',
      deductTotalPadding: '2.2px 2.6px',
      deductItemMinHeight: '19.5px',
      calcBoxPadding: '2.4px 4.5px',
      calcRowPadding: '1px 3px',
      calcLabelFontSize: '11.6px',
      calcValFontSize: '13.5px',
      grandTotalLabelSize: '13px',
      grandTotalFontSize: '16.2px',
      grandTotalPadding: '2.4px 5px',
      signatureMarginTop: '9px',
      signatureFontSize: '11.2px',
      footerMarginTop: '1.8px',
      footerFontSize: '10.4px',
      footerBrandingSize: '11px',
    };
  } else {
    // 26-30 rows OR 31-60 rows (mode-col-2) — strictly fits 1 A4 sheet even with Howlad + Briddhi + long party names
    supplier = {
      copyPadding: '0.6mm 1.3mm',
      copyBorderWidth: '1.5px',
      headerTitleSize: '26.4px',
      titleMaxWidthOffset: '44px',
      panLogoWidth: '19',
      panLogoHeight: '23.5',
      headerSubtitleSize: '11.8px',
      bismillahSize: '14.5px',
      ownerSize: '14px',
      founderSize: '13.6px',
      markaSize: '13.6px',
      addressSize: '11.2px',
      mobileSize: '13.6px',
      identityPadding: '0.65px 9px',
      headerPaddingBottom: '0.2px',
      headerMarginBottom: '0.6px',
      badgeSize: '13.8px',
      badgePadding: '0.9px 11px',
      metaFontSize: '13.2px',
      partyFontSize: '12.8px',
      partyPadding: '0.55px 4.5px',
      partyGap: '0.7px',
      bodySplitSideWidth: '42.5mm',
      bodySplitGap: '1.15mm',
      tableHeaderFontSize: '14.5px',
      tableTwoColHeaderFontSize: '13.8px',
      tableNumberFontSize: '16.2px',
      tableTwoColNumberFontSize: '15.8px',
      totalBiraSize: '15.2px',
      tableHeaderPadding: '1.1px 2.2px',
      tableCellPadding: '0.1px 2.2px',
      tableTwoColCellPadding: '0.25px 1.2px',
      tableLineHeight: '0.98',
      colQtyWidth: '22.5%',
      colRateWidth: '25.5%',
      colTotalWidth: '52%',
      twoColQtyWidth: '13%',
      twoColRateWidth: '14.5%',
      twoColTotalWidth: '22.5%',
      tableNumberLetterSpacing: '-0.025em',
      tableTwoColNumberLetterSpacing: '-0.45px',
      sectionTitleSize: '13.8px',
      sectionTitlePadding: '1.8px 3px',
      deductLabelFontSize: '13px',
      deductValFontSize: '14.2px',
      deductCellPadding: '1.35px 2.8px',
      deductTotalPadding: '1.5px 2.8px',
      deductItemMinHeight: '16.5px',
      calcBoxPadding: '1.2px 4.5px',
      calcRowPadding: '0.25px 3.5px',
      calcLabelFontSize: '13.6px',
      calcValFontSize: '16px',
      grandTotalLabelSize: '15px',
      grandTotalFontSize: '18.8px',
      grandTotalPadding: '1.5px 5px',
      signatureMarginTop: '3px',
      signatureFontSize: '12.8px',
      footerMarginTop: '0.8px',
      footerFontSize: '11.4px',
      footerBrandingSize: '12px',
    };
    shop = {
      copyPadding: '0.85mm 1mm',
      copyBorderWidth: '1.2px',
      headerTitleSize: '17.2px',
      titleMaxWidthOffset: '31px',
      panLogoWidth: '12.5',
      panLogoHeight: '16.5',
      headerSubtitleSize: '10px',
      bismillahSize: '12.2px',
      ownerSize: '11.6px',
      founderSize: '11.3px',
      markaSize: '11.3px',
      addressSize: '7.8px',
      mobileSize: '11.3px',
      identityPadding: '1px 6px',
      headerPaddingBottom: '0.5px',
      headerMarginBottom: '1.2px',
      badgeSize: '11.6px',
      badgePadding: '1.3px 9px',
      metaFontSize: '11.2px',
      partyFontSize: '11px',
      partyPadding: '1.1px 4px',
      partyGap: '1.5px',
      bodySplitSideWidth: '26mm',
      bodySplitGap: '0.9mm',
      tableHeaderFontSize: '12px',
      tableTwoColHeaderFontSize: '11px',
      tableNumberFontSize: '14.2px',
      tableTwoColNumberFontSize: '12.2px',
      totalBiraSize: '12.6px',
      tableHeaderPadding: '1.8px 2.5px',
      tableCellPadding: '1.4px 2.5px',
      tableTwoColCellPadding: '1.5px 1px',
      tableLineHeight: '1.09',
      colQtyWidth: '28%',
      colRateWidth: '32%',
      colTotalWidth: '40%',
      twoColQtyWidth: '13%',
      twoColRateWidth: '14%',
      twoColTotalWidth: '23%',
      tableNumberLetterSpacing: '-0.01em',
      tableTwoColNumberLetterSpacing: '-0.35px',
      sectionTitleSize: '11.2px',
      sectionTitlePadding: '2px 2.5px',
      deductLabelFontSize: '10.2px',
      deductValFontSize: '10.8px',
      deductCellPadding: '2px 2.2px',
      deductTotalPadding: '2px 2.2px',
      deductItemMinHeight: '18.5px',
      calcBoxPadding: '2px 4.5px',
      calcRowPadding: '0.9px 3px',
      calcLabelFontSize: '11.2px',
      calcValFontSize: '12.8px',
      grandTotalLabelSize: '12.5px',
      grandTotalFontSize: '15.4px',
      grandTotalPadding: '2px 4.5px',
      signatureMarginTop: '7px',
      signatureFontSize: '11px',
      footerMarginTop: '1.5px',
      footerFontSize: '10.2px',
      footerBrandingSize: '10.6px',
    };
  }

  return {
    ...supplier,
    supplier,
    shop,
    isTwoCol,
  };
}

function buildCopyVariantScopedCss(sel: string, v: ChalanCopyVariantStyle, imp: string): string {
  return `
    ${sel} {
      padding: ${v.copyPadding}${imp};
      border-width: ${v.copyBorderWidth}${imp};
    }
    ${sel} .chalan-header {
      padding-bottom: ${v.headerPaddingBottom}${imp};
      margin-bottom: ${v.headerMarginBottom}${imp};
    }
    ${sel} .chalan-bismillah {
      font-size: ${v.bismillahSize}${imp};
    }
    ${sel} .pan-header-logo {
      width: ${v.panLogoWidth}px${imp};
      height: ${v.panLogoHeight}px${imp};
    }
    ${sel} .chalan-title-text {
      font-size: ${v.headerTitleSize}${imp};
      max-width: calc(100% - ${v.titleMaxWidthOffset})${imp};
    }
    ${sel} .chalan-identity-box {
      padding: ${v.identityPadding}${imp};
    }
    ${sel} .chalan-identity-box.chalan-owner {
      font-size: ${v.ownerSize}${imp};
    }
    ${sel} .chalan-identity-box.chalan-founder {
      font-size: ${v.founderSize}${imp};
    }
    ${sel} .chalan-marka {
      font-size: ${v.markaSize}${imp};
    }
    ${sel} .chalan-address {
      font-size: ${v.addressSize}${imp};
    }
    ${sel} .chalan-mobile {
      font-size: ${v.mobileSize}${imp};
    }
    ${sel} .chalan-subtitle {
      font-size: ${v.headerSubtitleSize}${imp};
    }
    ${sel} .chalan-info-meta-row {
      font-size: ${v.metaFontSize}${imp};
    }
    ${sel} .chalan-party-container {
      gap: ${v.partyGap}${imp};
    }
    ${sel} .party-label-red,
    ${sel} .party-info-box,
    ${sel} .party-info-text,
    ${sel} .party-lbl-box,
    ${sel} .party-val {
      font-size: ${v.partyFontSize}${imp};
    }
    ${sel} .party-label-red,
    ${sel} .party-info-box,
    ${sel} .party-lbl-box,
    ${sel} .party-val-box {
      padding: ${v.partyPadding}${imp};
    }
    ${sel} .chalan-copy-title-banner {
      font-size: ${v.badgeSize}${imp};
      padding: ${v.badgePadding}${imp};
    }
    ${sel} .chalan-body-split {
      grid-template-columns: minmax(0, 1fr) ${v.bodySplitSideWidth}${imp};
      gap: ${v.bodySplitGap}${imp};
    }
    ${sel} .chalan-table th {
      padding: ${v.tableHeaderPadding}${imp};
      font-size: ${v.tableHeaderFontSize}${imp};
    }
    ${sel} .chalan-table td {
      padding: ${v.tableCellPadding}${imp};
      line-height: ${v.tableLineHeight}${imp};
    }
    ${sel} .chalan-table.mode-col-1 th.col-c-qty,
    ${sel} .chalan-table.mode-col-1 td.col-c-qty {
      width: ${v.colQtyWidth} !important;
      padding: ${v.tableCellPadding}${imp};
    }
    ${sel} .chalan-table.mode-col-1 th.col-c-rate,
    ${sel} .chalan-table.mode-col-1 td.col-c-rate {
      width: ${v.colRateWidth} !important;
      padding: ${v.tableCellPadding}${imp};
    }
    ${sel} .chalan-table.mode-col-1 th.col-c-total,
    ${sel} .chalan-table.mode-col-1 td.col-c-total {
      width: ${v.colTotalWidth} !important;
      padding: ${v.tableCellPadding}${imp};
    }
    ${sel} .chalan-table.mode-col-1 th.col-c-qty,
    ${sel} .chalan-table.mode-col-1 th.col-c-rate,
    ${sel} .chalan-table.mode-col-1 th.col-c-total {
      padding: ${v.tableHeaderPadding}${imp};
    }
    ${sel} .chalan-table.mode-col-1 .col-c-qty,
    ${sel} .chalan-table.mode-col-1 .col-c-rate,
    ${sel} .chalan-table.mode-col-1 .col-c-total {
      font-size: ${v.tableNumberFontSize}${imp};
      letter-spacing: ${v.tableNumberLetterSpacing}${imp};
      font-variant-numeric: tabular-nums !important;
    }
    ${sel} .chalan-table.mode-col-2 th.col-c-qty,
    ${sel} .chalan-table.mode-col-2 td.col-c-qty {
      width: ${v.twoColQtyWidth} !important;
    }
    ${sel} .chalan-table.mode-col-2 th.col-c-rate,
    ${sel} .chalan-table.mode-col-2 td.col-c-rate {
      width: ${v.twoColRateWidth} !important;
    }
    ${sel} .chalan-table.mode-col-2 th.col-c-total,
    ${sel} .chalan-table.mode-col-2 td.col-c-total {
      width: ${v.twoColTotalWidth} !important;
    }
    ${sel} .chalan-table.mode-col-2 th,
    ${sel} .chalan-table.mode-col-2 th.col-c-qty,
    ${sel} .chalan-table.mode-col-2 th.col-c-rate,
    ${sel} .chalan-table.mode-col-2 th.col-c-total {
      padding: ${v.tableHeaderPadding}${imp};
      font-size: ${v.tableTwoColHeaderFontSize}${imp};
    }
    ${sel} .chalan-table.mode-col-2 td,
    ${sel} .chalan-table.mode-col-2 .col-c-qty.col-g1,
    ${sel} .chalan-table.mode-col-2 .col-c-qty.col-g2,
    ${sel} .chalan-table.mode-col-2 .col-c-rate.col-g1,
    ${sel} .chalan-table.mode-col-2 .col-c-rate.col-g2,
    ${sel} .chalan-table.mode-col-2 .col-c-total.col-g1,
    ${sel} .chalan-table.mode-col-2 .col-c-total.col-g2 {
      padding: ${v.tableTwoColCellPadding}${imp};
      line-height: ${v.tableLineHeight}${imp};
      font-size: ${v.tableTwoColNumberFontSize}${imp};
      letter-spacing: ${v.tableTwoColNumberLetterSpacing}${imp};
      font-variant-numeric: tabular-nums !important;
    }
    ${sel} .chalan-total-bira-line {
      font-size: ${v.totalBiraSize}${imp};
    }
    ${sel} .korton-header-bar {
      font-size: ${v.sectionTitleSize}${imp};
      padding: ${v.sectionTitlePadding}${imp};
    }
    ${sel} .korton-list-item {
      padding: ${v.deductCellPadding}${imp};
      min-height: ${v.deductItemMinHeight}${imp};
    }
    ${sel} .korton-item-label,
    ${sel} .korton-total-lbl {
      font-size: ${v.deductLabelFontSize}${imp};
    }
    ${sel} .korton-item-val,
    ${sel} .korton-total-val {
      font-size: ${v.deductValFontSize}${imp};
    }
    ${sel} .korton-total-bar {
      padding: ${v.deductTotalPadding}${imp};
    }
    ${sel} .chalan-total-card {
      padding: ${v.calcBoxPadding}${imp};
    }
    ${sel} .total-row {
      padding: ${v.calcRowPadding}${imp};
    }
    ${sel} .total-label {
      font-size: ${v.calcLabelFontSize}${imp};
    }
    ${sel} .total-val {
      font-size: ${v.calcValFontSize}${imp};
    }
    ${sel} .grand-total-highlight {
      padding: ${v.grandTotalPadding}${imp};
    }
    ${sel} .grand-total-label {
      font-size: ${v.grandTotalLabelSize}${imp};
    }
    ${sel} .grand-total-val {
      font-size: ${v.grandTotalFontSize}${imp};
    }
    ${sel} .chalan-signatures {
      margin-top: ${v.signatureMarginTop}${imp};
    }
    ${sel} .chalan-sig-label {
      font-size: ${v.signatureFontSize}${imp};
    }
    ${sel} .chalan-footer-info {
      margin-top: ${v.footerMarginTop}${imp};
    }
    ${sel} .chalan-footer-line {
      font-size: ${v.footerFontSize}${imp};
    }
    ${sel} .chalan-footer-branding {
      font-size: ${v.footerBrandingSize}${imp};
    }
  `;
}

function syncInPageChalanDynamicPrintStyles(cfg: ChalanStyleConfig): void {
  if (typeof document === 'undefined' || !document.head) return;
  const styleId = 'chalan-dynamic-print-style';
  let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = styleId;
    document.head.appendChild(styleEl);
  }
  const supCss = buildCopyVariantScopedCss('#view-chalan.active .chalan-copy.copy-supplier', cfg.supplier, ' !important');
  const supBodyCss = buildCopyVariantScopedCss('body.is-printing-chalan .chalan-copy.copy-supplier', cfg.supplier, ' !important');
  const shopCss = buildCopyVariantScopedCss('#view-chalan.active .chalan-copy.copy-shop', cfg.shop, ' !important');
  const shopBodyCss = buildCopyVariantScopedCss('body.is-printing-chalan .chalan-copy.copy-shop', cfg.shop, ' !important');
  styleEl.textContent = `@media print {\n${supCss}\n${supBodyCss}\n${shopCss}\n${shopBodyCss}\n}`;
}

export function buildSingleCopyHtml(
  data: StandaloneChalanData | StandaloneChalanPageData,
  copyLabel: 'সরবরাহকারীর কপি' | 'আড়তের কপি' | 'দোকানের কপি' | 'পাইকারের কপি' | string,
  cfg?: ChalanStyleConfig
): string {
  const pageData = data as StandaloneChalanPageData;
  const totalPages = pageData.totalPages ?? Math.max(1, Math.ceil(data.activeRows.length / CHALAN_PAGE_MAX_TRANSACTIONS));
  const pageNum = pageData.pageNum ?? 1;
  const isFinalPage = pageData.isFinalPage ?? (pageNum === totalPages);

  let pageRows = pageData.pageRows;
  if (!pageRows) {
    const startIdx = (pageNum - 1) * CHALAN_PAGE_MAX_TRANSACTIONS;
    const endIdx = Math.min(pageNum * CHALAN_PAGE_MAX_TRANSACTIONS, data.activeRows.length);
    pageRows = data.activeRows.slice(startIdx, endIdx);
  }

  const totalTransactionsOnPage = pageRows.length;

  if (!cfg) {
    const visualRowsOnPage = totalTransactionsOnPage <= CHALAN_COLUMN_CAPACITY
      ? totalTransactionsOnPage
      : CHALAN_COLUMN_CAPACITY;
    cfg = getChalanStyleConfig(visualRowsOnPage, totalTransactionsOnPage > CHALAN_COLUMN_CAPACITY);
  }

  const {
    kachi,
    ponnoMulya,
    commission,
    deductions,
    totalDeductions,
    sorbomot,
    chalanNo,
    formattedDate,
  } = data;

  const isSupplierCopy = copyLabel.includes('সরবরাহকারী') || copyLabel.includes('পাইকার');

  const computedTotalBira = pageData.totalBira !== undefined
    ? pageData.totalBira
    : pageData.activeRows.reduce((sum, r) => sum + (Number(parseBengaliOrEnglishNumber(r.quantity)) || 0), 0);

  // Strictly 1 or 2 column groups up to 60 rows per page:
  // <= 30 rows: mode-col-1 (বীরা | দর | টাকা)
  // 31 - 60 rows: mode-col-2 (Rows 1-30 | Rows 31-60)
  let salesTablesHtml = '';
  if (totalTransactionsOnPage === 0) {
    salesTablesHtml = `
      <table class="chalan-table mode-col-1 print:w-full! print:border-collapse! print:table-fixed! print:mb-0.5! print:[&_tr]:[page-break-inside:avoid]! print:[&_tr]:break-inside-avoid! print:[&_thead]:table-header-group! print:[&_th]:py-[2.2px]! print:[&_th]:px-1! print:[&_th]:bg-[#dc2626]! print:[&_th]:[border-top:1.2px_solid_#b91c1c]! print:[&_th]:[border-bottom:1.2px_solid_#b91c1c]! print:[&_th]:[border-right:1px_solid_rgba(255,255,255,0.4)]! print:[&_th]:font-extrabold! print:[&_th]:text-[#ffffff]! print:[&_th]:leading-[1.18]! print:[&_th]:text-left! print:[&_th]:[-webkit-print-color-adjust:exact]! print:[&_th]:[print-color-adjust:exact]! print:[&&_th:last-child]:[border-right:none]! print:[&&_td]:py-[1.2px]! print:[&&_td]:px-1! print:[&&_td]:text-[#0f172a]! print:[&&_td]:[border-bottom:1px_solid_#e2e8f0]! print:[&&_td]:[border-right:1px_solid_#cbd5e1]! print:[&&_td]:leading-[1.12]! print:[&_td]:align-middle! print:[&_td]:whitespace-nowrap! print:[&&_td]:bg-transparent! print:[&&&_td:last-child]:[border-right:none]! print:[&_tbody_tr:nth-child(even)]:bg-[rgba(247,254,231,0.45)]! print:[&.mode-col-1]:mx-0! print:[&.mode-col-1]:w-full! print:[&.mode-col-1]:mt-0! print:[&.mode-col-1]:mb-0.5! print:[&.mode-col-2]:mx-0! print:[&.mode-col-2]:w-full! print:[&.mode-col-2]:mt-0! print:[&.mode-col-2]:mb-0.5! print:[&.mode-col-2_td]:py-[1.2px]! print:[&.mode-col-2_td]:px-0.5! print:[&.mode-col-2_td]:leading-[1.12]! print:[&.mode-col-2_td]:[font-variant-numeric:tabular-nums]!">
        <thead>
          <tr>
            <th class="col-c-qty print:[.chalan-table.mode-col-1_&]:w-[28%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#0f172a]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[13%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[13%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:text-left! print:pl-1.25! print:pr-0.75! print:text-[12.5px]! print:font-extrabold! print:text-[#ffffff]! print:[.chalan-table.mode-col-2_&]:text-[12.5px]! print:[.chalan-table.mode-col-2_&]:pl-0.75! print:[.chalan-table.mode-col-2_&]:pr-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[22.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[22.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[13%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[13%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px!">বীরা</th>
            <th class="col-c-rate print:[.chalan-table.mode-col-1_&]:w-[32%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#0f172a]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[14%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[14%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:text-left! print:pl-1.25! print:pr-0.75! print:text-[12.5px]! print:font-extrabold! print:text-[#ffffff]! print:[.chalan-table.mode-col-2_&]:text-[12.5px]! print:[.chalan-table.mode-col-2_&]:pl-0.75! print:[.chalan-table.mode-col-2_&]:pr-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[25.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[25.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[14.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[14.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px!">দর</th>
            <th class="col-c-total print:[.chalan-table.mode-col-1_&]:w-[40%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#14532d]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[23%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#14532d]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[23%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#14532d]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:text-left! print:pl-1.25! print:pr-0.75! print:text-[12.5px]! print:font-extrabold! print:text-[#ffffff]! print:[.chalan-table.mode-col-2_&]:text-[12.5px]! print:[.chalan-table.mode-col-2_&]:pl-0.75! print:[.chalan-table.mode-col-2_&]:pr-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[52%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[52%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[22.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[22.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px!">টাকা</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td colspan="3" style="text-align: center; color: #64748b; padding: 6px; font-size: 10px;">
              কোনো বিক্রয় এন্ট্রি নেই
            </td>
          </tr>
        </tbody>
      </table>
      <div class="chalan-total-bira-line print:[#view-chalan.active_&]:text-[14px]! print:[#view-chalan.active_&]:font-extrabold! print:[#view-chalan.active_&]:text-[#0f172a]! print:[#view-chalan.active_&]:text-left! print:[#view-chalan.active_&]:mt-0.5! print:[#view-chalan.active_&]:pl-0.5! print:[#view-chalan.active_&]:leading-[1.2]!">মোট বীরা: <span class="total-bira-val">০</span></div>
    `;
  } else if (totalTransactionsOnPage <= CHALAN_COLUMN_CAPACITY) {
    let rowsHtml = '';
    for (let i = 0; i < totalTransactionsOnPage; i++) {
      const r = pageRows[i];
      const q = Number(parseBengaliOrEnglishNumber(r.quantity)) || 0;
      const rate = Number(parseBengaliOrEnglishNumber(r.rate)) || 0;
      const tot = q * rate;
      rowsHtml += `<tr>
        <td class="col-c-qty print:[.chalan-table.mode-col-1_&]:w-[28%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#0f172a]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[13%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[13%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[22.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[22.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[13%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[13%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px!">${formatPrintNumberBengali(q)}</td>
        <td class="col-c-rate print:[.chalan-table.mode-col-1_&]:w-[32%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#0f172a]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[14%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[14%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[25.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[25.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[14.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[14.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px!">${formatPrintNumberBengali(rate)}</td>
        <td class="col-c-total print:[.chalan-table.mode-col-1_&]:w-[40%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#14532d]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[23%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#14532d]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[23%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#14532d]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[52%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[52%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[22.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[22.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px!">${formatPrintNumberBengali(tot)}</td>
      </tr>`;
    }
    salesTablesHtml = `
      <table class="chalan-table mode-col-1 print:w-full! print:border-collapse! print:table-fixed! print:mb-0.5! print:[&_tr]:[page-break-inside:avoid]! print:[&_tr]:break-inside-avoid! print:[&_thead]:table-header-group! print:[&_th]:py-[2.2px]! print:[&_th]:px-1! print:[&_th]:bg-[#dc2626]! print:[&_th]:[border-top:1.2px_solid_#b91c1c]! print:[&_th]:[border-bottom:1.2px_solid_#b91c1c]! print:[&_th]:[border-right:1px_solid_rgba(255,255,255,0.4)]! print:[&_th]:font-extrabold! print:[&_th]:text-[#ffffff]! print:[&_th]:leading-[1.18]! print:[&_th]:text-left! print:[&_th]:[-webkit-print-color-adjust:exact]! print:[&_th]:[print-color-adjust:exact]! print:[&&_th:last-child]:[border-right:none]! print:[&&_td]:py-[1.2px]! print:[&&_td]:px-1! print:[&&_td]:text-[#0f172a]! print:[&&_td]:[border-bottom:1px_solid_#e2e8f0]! print:[&&_td]:[border-right:1px_solid_#cbd5e1]! print:[&&_td]:leading-[1.12]! print:[&_td]:align-middle! print:[&_td]:whitespace-nowrap! print:[&&_td]:bg-transparent! print:[&&&_td:last-child]:[border-right:none]! print:[&_tbody_tr:nth-child(even)]:bg-[rgba(247,254,231,0.45)]! print:[&.mode-col-1]:mx-0! print:[&.mode-col-1]:w-full! print:[&.mode-col-1]:mt-0! print:[&.mode-col-1]:mb-0.5! print:[&.mode-col-2]:mx-0! print:[&.mode-col-2]:w-full! print:[&.mode-col-2]:mt-0! print:[&.mode-col-2]:mb-0.5! print:[&.mode-col-2_td]:py-[1.2px]! print:[&.mode-col-2_td]:px-0.5! print:[&.mode-col-2_td]:leading-[1.12]! print:[&.mode-col-2_td]:[font-variant-numeric:tabular-nums]!">
        <thead>
          <tr>
            <th class="col-c-qty print:[.chalan-table.mode-col-1_&]:w-[28%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#0f172a]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[13%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[13%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:text-left! print:pl-1.25! print:pr-0.75! print:text-[12.5px]! print:font-extrabold! print:text-[#ffffff]! print:[.chalan-table.mode-col-2_&]:text-[12.5px]! print:[.chalan-table.mode-col-2_&]:pl-0.75! print:[.chalan-table.mode-col-2_&]:pr-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[22.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[22.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[13%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[13%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px!">বীরা</th>
            <th class="col-c-rate print:[.chalan-table.mode-col-1_&]:w-[32%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#0f172a]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[14%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[14%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:text-left! print:pl-1.25! print:pr-0.75! print:text-[12.5px]! print:font-extrabold! print:text-[#ffffff]! print:[.chalan-table.mode-col-2_&]:text-[12.5px]! print:[.chalan-table.mode-col-2_&]:pl-0.75! print:[.chalan-table.mode-col-2_&]:pr-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[25.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[25.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[14.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[14.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px!">দর</th>
            <th class="col-c-total print:[.chalan-table.mode-col-1_&]:w-[40%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#14532d]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[23%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#14532d]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[23%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#14532d]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:text-left! print:pl-1.25! print:pr-0.75! print:text-[12.5px]! print:font-extrabold! print:text-[#ffffff]! print:[.chalan-table.mode-col-2_&]:text-[12.5px]! print:[.chalan-table.mode-col-2_&]:pl-0.75! print:[.chalan-table.mode-col-2_&]:pr-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[52%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[52%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[22.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[22.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px!">টাকা</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
      ${isFinalPage ? `<div class="chalan-total-bira-line print:[#view-chalan.active_&]:text-[14px]! print:[#view-chalan.active_&]:font-extrabold! print:[#view-chalan.active_&]:text-[#0f172a]! print:[#view-chalan.active_&]:text-left! print:[#view-chalan.active_&]:mt-0.5! print:[#view-chalan.active_&]:pl-0.5! print:[#view-chalan.active_&]:leading-[1.2]!">মোট বীরা: <span class="total-bira-val">${formatPrintNumberBengali(computedTotalBira)}</span></div>` : ''}
    `;
  } else {
    const col1 = pageRows.slice(0, CHALAN_COLUMN_CAPACITY);
    const col2 = pageRows.slice(CHALAN_COLUMN_CAPACITY, CHALAN_PAGE_MAX_TRANSACTIONS);
    const visualRowCount = Math.max(col1.length, col2.length);
    let rowsHtml = '';
    for (let i = 0; i < visualRowCount; i++) {
      const r1 = i < col1.length ? col1[i] : null;
      const r2 = i < col2.length ? col2[i] : null;

      const q1 = r1 ? Number(parseBengaliOrEnglishNumber(r1.quantity)) || 0 : null;
      const rate1 = r1 ? Number(parseBengaliOrEnglishNumber(r1.rate)) || 0 : null;
      const tot1 = (q1 !== null && rate1 !== null) ? q1 * rate1 : null;

      const q2 = r2 ? Number(parseBengaliOrEnglishNumber(r2.quantity)) || 0 : null;
      const rate2 = r2 ? Number(parseBengaliOrEnglishNumber(r2.rate)) || 0 : null;
      const tot2 = (q2 !== null && rate2 !== null) ? q2 * rate2 : null;

      const c1Html = r1
        ? `<td class="col-c-qty col-g1 print:[.chalan-table.mode-col-1_&]:w-[28%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#0f172a]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[13%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[13%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[22.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[22.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[13%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[13%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px!">${formatPrintNumberBengali(q1!)}</td><td class="col-c-rate col-g1 print:[.chalan-table.mode-col-1_&]:w-[32%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#0f172a]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[14%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[14%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[25.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[25.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[14.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[14.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px!">${formatPrintNumberBengali(rate1!)}</td><td class="col-c-total col-g1 print:[.chalan-table.mode-col-1_&]:w-[40%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#14532d]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[23%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#14532d]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[23%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#14532d]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[52%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[52%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[22.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[22.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px!">${formatPrintNumberBengali(tot1!)}</td>`
        : `<td class="col-c-qty col-g1 print:[.chalan-table.mode-col-1_&]:w-[28%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#0f172a]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[13%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[13%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[22.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[22.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[13%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[13%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px!"></td><td class="col-c-rate col-g1 print:[.chalan-table.mode-col-1_&]:w-[32%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#0f172a]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[14%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[14%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[25.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[25.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[14.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[14.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px!"></td><td class="col-c-total col-g1 print:[.chalan-table.mode-col-1_&]:w-[40%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#14532d]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[23%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#14532d]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[23%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#14532d]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[52%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[52%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[22.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[22.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px!"></td>`;

      const c2Html = r2
        ? `<td class="col-c-qty col-c-divider col-g2 print:[.chalan-table.mode-col-1_&]:w-[28%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#0f172a]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[13%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[13%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[22.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[22.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[13%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[13%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[border-left:1.5px_solid_#166534]!">${formatPrintNumberBengali(q2!)}</td><td class="col-c-rate col-g2 print:[.chalan-table.mode-col-1_&]:w-[32%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#0f172a]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[14%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[14%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[25.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[25.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[14.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[14.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px!">${formatPrintNumberBengali(rate2!)}</td><td class="col-c-total col-g2 print:[.chalan-table.mode-col-1_&]:w-[40%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#14532d]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[23%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#14532d]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[23%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#14532d]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[52%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[52%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[22.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[22.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px!">${formatPrintNumberBengali(tot2!)}</td>`
        : `<td class="col-c-qty col-c-divider col-g2 print:[.chalan-table.mode-col-1_&]:w-[28%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#0f172a]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[13%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[13%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[22.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[22.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[13%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[13%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[border-left:1.5px_solid_#166534]!"></td><td class="col-c-rate col-g2 print:[.chalan-table.mode-col-1_&]:w-[32%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#0f172a]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[14%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[14%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[25.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[25.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[14.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[14.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px!"></td><td class="col-c-total col-g2 print:[.chalan-table.mode-col-1_&]:w-[40%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#14532d]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[23%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#14532d]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[23%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#14532d]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[52%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[52%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[22.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[22.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px!"></td>`;

      rowsHtml += `<tr>${c1Html}${c2Html}</tr>`;
    }
    salesTablesHtml = `
      <table class="chalan-table mode-col-2 print:w-full! print:border-collapse! print:table-fixed! print:mb-0.5! print:[&_tr]:[page-break-inside:avoid]! print:[&_tr]:break-inside-avoid! print:[&_thead]:table-header-group! print:[&_th]:py-[2.2px]! print:[&_th]:px-1! print:[&_th]:bg-[#dc2626]! print:[&_th]:[border-top:1.2px_solid_#b91c1c]! print:[&_th]:[border-bottom:1.2px_solid_#b91c1c]! print:[&_th]:[border-right:1px_solid_rgba(255,255,255,0.4)]! print:[&_th]:font-extrabold! print:[&_th]:text-[#ffffff]! print:[&_th]:leading-[1.18]! print:[&_th]:text-left! print:[&_th]:[-webkit-print-color-adjust:exact]! print:[&_th]:[print-color-adjust:exact]! print:[&&_th:last-child]:[border-right:none]! print:[&&_td]:py-[1.2px]! print:[&&_td]:px-1! print:[&&_td]:text-[#0f172a]! print:[&&_td]:[border-bottom:1px_solid_#e2e8f0]! print:[&&_td]:[border-right:1px_solid_#cbd5e1]! print:[&&_td]:leading-[1.12]! print:[&_td]:align-middle! print:[&_td]:whitespace-nowrap! print:[&&_td]:bg-transparent! print:[&&&_td:last-child]:[border-right:none]! print:[&_tbody_tr:nth-child(even)]:bg-[rgba(247,254,231,0.45)]! print:[&.mode-col-1]:mx-0! print:[&.mode-col-1]:w-full! print:[&.mode-col-1]:mt-0! print:[&.mode-col-1]:mb-0.5! print:[&.mode-col-2]:mx-0! print:[&.mode-col-2]:w-full! print:[&.mode-col-2]:mt-0! print:[&.mode-col-2]:mb-0.5! print:[&.mode-col-2_td]:py-[1.2px]! print:[&.mode-col-2_td]:px-0.5! print:[&.mode-col-2_td]:leading-[1.12]! print:[&.mode-col-2_td]:[font-variant-numeric:tabular-nums]!">
        <thead>
          <tr>
            <th class="col-c-qty col-g1 print:[.chalan-table.mode-col-1_&]:w-[28%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#0f172a]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[13%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[13%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:text-left! print:pl-1.25! print:pr-0.75! print:text-[12.5px]! print:font-extrabold! print:text-[#ffffff]! print:[.chalan-table.mode-col-2_&]:text-[12.5px]! print:[.chalan-table.mode-col-2_&]:pl-0.75! print:[.chalan-table.mode-col-2_&]:pr-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[22.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[22.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[13%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[13%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px!">বীরা</th>
            <th class="col-c-rate col-g1 print:[.chalan-table.mode-col-1_&]:w-[32%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#0f172a]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[14%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[14%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:text-left! print:pl-1.25! print:pr-0.75! print:text-[12.5px]! print:font-extrabold! print:text-[#ffffff]! print:[.chalan-table.mode-col-2_&]:text-[12.5px]! print:[.chalan-table.mode-col-2_&]:pl-0.75! print:[.chalan-table.mode-col-2_&]:pr-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[25.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[25.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[14.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[14.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px!">দর</th>
            <th class="col-c-total col-g1 print:[.chalan-table.mode-col-1_&]:w-[40%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#14532d]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[23%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#14532d]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[23%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#14532d]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:text-left! print:pl-1.25! print:pr-0.75! print:text-[12.5px]! print:font-extrabold! print:text-[#ffffff]! print:[.chalan-table.mode-col-2_&]:text-[12.5px]! print:[.chalan-table.mode-col-2_&]:pl-0.75! print:[.chalan-table.mode-col-2_&]:pr-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[52%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[52%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[22.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[22.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px!">টাকা</th>
            <th class="col-c-qty col-c-divider col-g2 print:[.chalan-table.mode-col-1_&]:w-[28%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#0f172a]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[13%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[13%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:text-left! print:pl-1.25! print:pr-0.75! print:text-[12.5px]! print:font-extrabold! print:text-[#ffffff]! print:[border-left:1.5px_solid_#ffffff]! print:[.chalan-table.mode-col-2_&]:text-[12.5px]! print:[.chalan-table.mode-col-2_&]:pl-0.75! print:[.chalan-table.mode-col-2_&]:pr-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[22.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[22.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[13%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[13%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px!">বীরা</th>
            <th class="col-c-rate col-g2 print:[.chalan-table.mode-col-1_&]:w-[32%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#0f172a]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[14%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[14%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#0f172a]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:text-left! print:pl-1.25! print:pr-0.75! print:text-[12.5px]! print:font-extrabold! print:text-[#ffffff]! print:[.chalan-table.mode-col-2_&]:text-[12.5px]! print:[.chalan-table.mode-col-2_&]:pl-0.75! print:[.chalan-table.mode-col-2_&]:pr-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[25.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[25.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[14.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[14.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px!">দর</th>
            <th class="col-c-total col-g2 print:[.chalan-table.mode-col-1_&]:w-[40%]! print:[.chalan-table.mode-col-1_&]:text-left! print:[.chalan-table.mode-col-1_&]:text-[14.5px]! print:[.chalan-table.mode-col-1_&]:font-extrabold! print:[.chalan-table.mode-col-1_&]:text-[#14532d]! print:[.chalan-table.mode-col-1_&]:pl-1.25! print:[.chalan-table.mode-col-1_&]:pr-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:w-[23%]! print:[.chalan-table.mode-col-2_&.col-g1]:text-left! print:[.chalan-table.mode-col-2_&.col-g1]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g1]:text-[#14532d]! print:[.chalan-table.mode-col-2_&.col-g1]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g1]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g1]:[letter-spacing:-0.25px]! print:[.chalan-table.mode-col-2_&.col-g2]:w-[23%]! print:[.chalan-table.mode-col-2_&.col-g2]:text-left! print:[.chalan-table.mode-col-2_&.col-g2]:text-[14.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:font-extrabold! print:[.chalan-table.mode-col-2_&.col-g2]:text-[#14532d]! print:[.chalan-table.mode-col-2_&.col-g2]:pl-0.75! print:[.chalan-table.mode-col-2_&.col-g2]:pr-[1.5px]! print:[.chalan-table.mode-col-2_&.col-g2]:[letter-spacing:-0.25px]! print:text-left! print:pl-1.25! print:pr-0.75! print:text-[12.5px]! print:font-extrabold! print:text-[#ffffff]! print:[.chalan-table.mode-col-2_&]:text-[12.5px]! print:[.chalan-table.mode-col-2_&]:pl-0.75! print:[.chalan-table.mode-col-2_&]:pr-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:w-[52%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:w-[52%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pl-[2.2px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-1_&]:pr-[1.8px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:w-[22.5%]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[#view-chalan.active_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:w-[22.5%]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pl-[1.5px]! print:[body.is-printing-chalan_.copy-supplier_.chalan-table.mode-col-2_&]:pr-px!">টাকা</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
      ${isFinalPage ? `<div class="chalan-total-bira-line print:[#view-chalan.active_&]:text-[14px]! print:[#view-chalan.active_&]:font-extrabold! print:[#view-chalan.active_&]:text-[#0f172a]! print:[#view-chalan.active_&]:text-left! print:[#view-chalan.active_&]:mt-0.5! print:[#view-chalan.active_&]:pl-0.5! print:[#view-chalan.active_&]:leading-[1.2]!">মোট বীরা: <span class="total-bira-val">${formatPrintNumberBengali(computedTotalBira)}</span></div>` : ''}
    `;
  }

  const supplierInfo = storageService.getChalanSupplierInfo(kachi.id);
  const rawSupplierName = (supplierInfo.name || '').trim();
  const supplierAddress = (supplierInfo.address || '').trim() || 'গ্রাম/উপজেলা';
  const rawPhoneVal = (supplierInfo.phone || '').trim();
  const supplierPhone = rawPhoneVal === '০১XXXXXXXXX' ? '' : rawPhoneVal;

  let partyDisplayName = kachi.name || 'কাঁচি';
  if (rawSupplierName) {
    if (partyDisplayName !== rawSupplierName && !partyDisplayName.includes(rawSupplierName)) {
      partyDisplayName = `${partyDisplayName} (${rawSupplierName})`;
    } else if (!partyDisplayName) {
      partyDisplayName = rawSupplierName;
    }
  }

  const badgeText = totalPages > 1
    ? `${copyLabel} (পৃষ্ঠা ${toBengaliNumber(pageNum)}/${toBengaliNumber(totalPages)})`
    : copyLabel;

  let bodySectionHtml = '';
  let bottomSectionHtml = '';
  if (isFinalPage) {
    const rawPct = deductions.commissionPercent !== undefined && deductions.commissionPercent !== ''
      ? Number(parseBengaliOrEnglishNumber(deductions.commissionPercent))
      : 12;
    const pct = !isNaN(rawPct) && rawPct >= 0 ? rawPct : 12;
    const pctBengali = toBengaliNumber(pct);
    const commissionLabel = pct === 12 ? 'কমিশন' : `কমিশন (${pctBengali}%)`;

    // Strictly 6 deduction items inside কর্তন বিবরণী + মোট কর্তন bottom bar (matching PDF)
    const rawKuli = (deductions.kuli !== undefined && deductions.kuli !== null && String(deductions.kuli).trim() !== '')
      ? deductions.kuli
      : ((deductions.onnano !== undefined && deductions.onnano !== null && String(deductions.onnano).trim() !== '') ? deductions.onnano : '');

    const deductionItems = [
      { label: 'হাছিল', valText: formatPrintDeductionVal(deductions.hasil) },
      { label: 'কুলি', valText: formatPrintDeductionVal(rawKuli) },
      { label: commissionLabel, valText: formatPrintNumberBengali(commission) },
      { label: 'পানি', valText: formatPrintDeductionVal(deductions.pani) },
      { label: 'ভাড়া', valText: formatPrintDeductionVal(deductions.bhara) },
      { label: 'বেচাল', valText: formatPrintDeductionVal(deductions.bechal) },
    ];

    let deductionsListHtml = '';
    deductionItems.forEach((item) => {
      deductionsListHtml += `
        <div class="korton-list-item print:py-[2.2px]! print:px-0.75! print:gap-0.5! print:flex! print:justify-between! print:items-center! print:[border-bottom:1px_solid_#bbf7d0]! print:bg-[#ffffff]! print:min-h-4.75! print:even:bg-[#f8fdf9]! print:last:[border-bottom:none]!">
          <span class="korton-item-label print:text-[11.2px]! print:font-bold! print:text-[#166534]! print:leading-[1.15]! print:whitespace-nowrap! print:shrink-0!">${item.label}</span>
          <span class="korton-item-val print:text-[11.8px]! print:font-extrabold! print:text-[#14532d]! print:leading-[1.15]! print:whitespace-nowrap! print:text-right!">${item.valText ? `${item.valText}` : '&nbsp;'}</span>
        </div>
      `;
    });

    const computedAfterKorton = pageData.afterKorton !== undefined
      ? pageData.afterKorton
      : calculateChalanAfterKorton(ponnoMulya, totalDeductions);
    const numHowlad = Number(parseBengaliOrEnglishNumber(deductions.howlad)) || 0;
    const computedAfterHowlad = calculateChalanAfterHowlad(computedAfterKorton, numHowlad);
    const numBriddhi = Number(parseBengaliOrEnglishNumber(deductions.briddhi)) || 0;

    bodySectionHtml = `
      <div class="chalan-body-split print:[#view-chalan.active_&]:gap-[1.15mm]! print:[#view-chalan.active_&]:grid! print:[#view-chalan.active_&]:grid-cols-[minmax(0,1fr)_42.5mm]! print:[#view-chalan.active_&]:[align-items:start]! print:[#view-chalan.active_&]:w-full! print:[#view-chalan.active_&]:box-border! print:[body.is-printing-chalan_&]:gap-[1.15mm]! print:[body.is-printing-chalan_&]:grid! print:[body.is-printing-chalan_&]:grid-cols-[minmax(0,1fr)_42.5mm]! print:[body.is-printing-chalan_&]:[align-items:start]! print:[body.is-printing-chalan_&]:w-full! print:[body.is-printing-chalan_&]:box-border! print:[#view-chalan.active_.copy-shop_&]:gap-[0.9mm]! print:[#view-chalan.active_.copy-shop_&]:grid-cols-[minmax(0,1fr)_26mm]! print:[body.is-printing-chalan_.copy-shop_&]:gap-[0.9mm]! print:[body.is-printing-chalan_.copy-shop_&]:grid-cols-[minmax(0,1fr)_26mm]!">
        <div class="chalan-table-wrap print:[#view-chalan.active_&]:w-full! print:[#view-chalan.active_&]:min-w-0! print:[#view-chalan.active_&]:overflow-hidden!">
          ${salesTablesHtml}
        </div>
        <div class="chalan-side-summary print:[#view-chalan.active_&]:w-full! print:[#view-chalan.active_&]:min-w-0! print:[#view-chalan.active_&]:flex! print:[#view-chalan.active_&]:flex-col! print:[#view-chalan.active_&]:bg-[rgba(255,255,255,0.94)]!">
          <div class="chalan-korton-section print:m-0! print:[border:1.2px_solid_#166534]! print:[&&]:rounded-[3px]! print:overflow-hidden! print:bg-[#ffffff]! print:[page-break-inside:avoid]! print:break-inside-avoid!">
            <div class="korton-header-bar print:py-[2.2px]! print:px-0.75! print:block! print:w-full! print:bg-[#14532d]! print:text-[#ffffff]! print:text-[11.8px]! print:font-extrabold! print:text-center! print:leading-[1.2]! print:[-webkit-print-color-adjust:exact]! print:[print-color-adjust:exact]!">কর্তন বিবরণী</div>
            <div class="korton-list print:flex! print:flex-col! print:bg-[#ffffff]!">
              ${deductionsListHtml}
            </div>
            <div class="korton-total-bar print:py-[2.4px]! print:px-0.75! print:gap-0.5! print:flex! print:justify-between! print:items-center! print:bg-[#14532d]! print:text-[#ffffff]! print:font-extrabold! print:[-webkit-print-color-adjust:exact]! print:[print-color-adjust:exact]!">
              <span class="korton-total-lbl print:text-[11.2px]! print:font-extrabold! print:text-[#ffffff]! print:whitespace-nowrap!">মোট কর্তন</span>
              <span class="korton-total-val print:text-[11.8px]! print:font-extrabold! print:text-[#ffffff]! print:whitespace-nowrap! print:text-right! print:[letter-spacing:-0.2px]!">${formatPrintNumberBengali(totalDeductions)}</span>
            </div>
          </div>
        </div>
      </div>
    `;

    const howladPrintRowsHtml = numHowlad > 0 ? `
          <div class="total-row print:py-px! print:px-1! print:gap-1.5! print:flex! print:justify-between! print:items-center! print:min-w-0!">
            <span class="total-label print:text-[12.2px]! print:font-extrabold! print:text-[#166534]! print:leading-[1.18]! print:flex-[1_1_auto]! print:min-w-0! print:whitespace-normal! print:[word-break:break-word]!">(-) হাওলাদ</span>
            <span class="total-val total-val-howlad print:text-[14px]! print:font-extrabold! print:text-[#b91c1c]! print:whitespace-nowrap! print:shrink-0! print:text-right!">${formatPrintNumberBengali(numHowlad)}</span>
          </div>
          <div class="total-row total-row-subtotal print:py-px! print:px-1! print:gap-1.5! print:flex! print:justify-between! print:items-center! print:min-w-0!">
            <span class="total-label print:text-[12.2px]! print:font-extrabold! print:text-[#166534]! print:leading-[1.18]! print:flex-[1_1_auto]! print:min-w-0! print:whitespace-normal! print:[word-break:break-word]!">হাওলাদ বাদে মোট</span>
            <span class="total-val print:text-[14px]! print:font-extrabold! print:text-[#14532d]! print:whitespace-nowrap! print:shrink-0! print:text-right!">${formatPrintNumberBengali(computedAfterHowlad)}</span>
          </div>` : '';

    const briddhiPrintRowHtml = numBriddhi > 0 ? `
          <div class="total-row print:py-px! print:px-1! print:gap-1.5! print:flex! print:justify-between! print:items-center! print:min-w-0!">
            <span class="total-label print:text-[12.2px]! print:font-extrabold! print:text-[#166534]! print:leading-[1.18]! print:flex-[1_1_auto]! print:min-w-0! print:whitespace-normal! print:[word-break:break-word]!">(+) বৃদ্ধি</span>
            <span class="total-val total-val-briddhi print:text-[14px]! print:font-extrabold! print:text-[#6b21a8]! print:whitespace-nowrap! print:shrink-0! print:text-right!">${formatPrintNumberBengali(numBriddhi)}</span>
          </div>` : '';

    bottomSectionHtml = `
      <div class="chalan-bottom-section print:[#view-chalan.active_&]:mt-auto! print:[#view-chalan.active_&]:flex-[0_0_auto]! print:[#view-chalan.active_&]:flex! print:[#view-chalan.active_&]:flex-col! print:[#view-chalan.active_&]:w-full!">
        <div class="chalan-total-card print:py-0.5! print:px-1.25! print:gap-px! print:w-full! print:box-border! print:[border:1.2px_solid_#166534]! print:[&&]:rounded-[3px]! print:bg-[#f0fdf4]! print:flex! print:flex-col! print:[-webkit-print-color-adjust:exact]! print:[print-color-adjust:exact]!">
          <div class="total-row print:py-px! print:px-1! print:gap-1.5! print:flex! print:justify-between! print:items-center! print:min-w-0!">
            <span class="total-label print:text-[12.2px]! print:font-extrabold! print:text-[#166534]! print:leading-[1.18]! print:flex-[1_1_auto]! print:min-w-0! print:whitespace-normal! print:[word-break:break-word]!">পণ্যমূল্য/কাঁচামূল্য</span>
            <span class="total-val print:text-[14px]! print:font-extrabold! print:text-[#14532d]! print:whitespace-nowrap! print:shrink-0! print:text-right!">${formatPrintNumberBengali(ponnoMulya)}</span>
          </div>
          <div class="total-row print:py-px! print:px-1! print:gap-1.5! print:flex! print:justify-between! print:items-center! print:min-w-0!">
            <span class="total-label print:text-[12.2px]! print:font-extrabold! print:text-[#166534]! print:leading-[1.18]! print:flex-[1_1_auto]! print:min-w-0! print:whitespace-normal! print:[word-break:break-word]!">মোট কর্তন</span>
            <span class="total-val print:text-[14px]! print:font-extrabold! print:text-[#14532d]! print:whitespace-nowrap! print:shrink-0! print:text-right!">${formatPrintNumberBengali(totalDeductions)}</span>
          </div>
          <div class="total-row total-row-subtotal print:py-px! print:px-1! print:gap-1.5! print:flex! print:justify-between! print:items-center! print:min-w-0!">
            <span class="total-label print:text-[12.2px]! print:font-extrabold! print:text-[#166534]! print:leading-[1.18]! print:flex-[1_1_auto]! print:min-w-0! print:whitespace-normal! print:[word-break:break-word]!">কর্তন বাদে</span>
            <span class="total-val print:text-[14px]! print:font-extrabold! print:text-[#14532d]! print:whitespace-nowrap! print:shrink-0! print:text-right!">${formatPrintNumberBengali(computedAfterKorton)}</span>
          </div>${howladPrintRowsHtml}${briddhiPrintRowHtml}
          <div class="total-row grand-total-highlight print:py-[2.5px]! print:px-1.5! print:gap-1.5! print:flex! print:justify-between! print:items-center! print:min-w-0! print:bg-[#14532d]! print:text-[#ffffff]! print:rounded-[3px]! print:[-webkit-print-color-adjust:exact]! print:[print-color-adjust:exact]!">
            <span class="grand-total-label print:[#view-kotiyan.active_&]:text-[21px]! print:[#view-kotiyan.active_&]:font-extrabold! print:[#view-kotiyan.active_&]:text-[#ffffff]! print:[body.is-printing-kotiyan_&]:text-[21px]! print:[body.is-printing-kotiyan_&]:font-extrabold! print:[body.is-printing-kotiyan_&]:text-[#ffffff]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[19.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[19.5px]! print:text-[13.4px]! print:text-[#ffffff]! print:font-black! print:whitespace-nowrap!">সর্বমোট</span>
            <span class="grand-total-val print:[#view-kotiyan.active_&]:text-[32px]! print:[#view-kotiyan.active_&]:font-extrabold! print:[#view-kotiyan.active_&]:text-[#ffffff]! print:[body.is-printing-kotiyan_&]:text-[32px]! print:[body.is-printing-kotiyan_&]:font-extrabold! print:[body.is-printing-kotiyan_&]:text-[#ffffff]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[27.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[27.5px]! print:text-[16.8px]! print:text-[#ffffff]! print:font-black! print:whitespace-nowrap!">${formatPrintNumberBengali(sorbomot)}</span>
          </div>
        </div>
        <div class="chalan-signatures print:flex! print:justify-between! print:items-end! print:pt-0.5! print:mt-1.75! print:[page-break-inside:avoid]! print:break-inside-avoid! print:w-full!">
          <div class="chalan-sig-box print:text-center! print:w-[44%]!">
            <div class="chalan-sig-line"></div>
            <div class="chalan-sig-label print:[#view-chalan.active_&]:text-[11.5px]! print:[#view-chalan.active_&]:font-bold! print:[#view-chalan.active_&]:text-[#166534]! print:[body.is-printing-chalan_&]:text-[11.5px]! print:[body.is-printing-chalan_&]:font-bold! print:[body.is-printing-chalan_&]:text-[#166534]!">গ্রহীতার স্বাক্ষর</div>
          </div>
          <div class="chalan-sig-box print:text-center! print:w-[44%]!">
            <div class="chalan-sig-line"></div>
            <div class="chalan-sig-label print:[#view-chalan.active_&]:text-[11.5px]! print:[#view-chalan.active_&]:font-bold! print:[#view-chalan.active_&]:text-[#166534]! print:[body.is-printing-chalan_&]:text-[11.5px]! print:[body.is-printing-chalan_&]:font-bold! print:[body.is-printing-chalan_&]:text-[#166534]!">আড়ৎদারের স্বাক্ষর</div>
          </div>
        </div>
        <div class="chalan-print-footer print:[#view-chalan.active_&]:gap-0! print:[#view-chalan.active_&]:w-full! print:[#view-chalan.active_&]:box-border! print:[#view-chalan.active_&]:text-center! print:[#view-chalan.active_&]:mt-0.5! print:[#view-chalan.active_&]:pt-[1.5px]! print:[#view-chalan.active_&]:[border-top:1px_dashed_#cbd5e1]! print:[#view-chalan.active_&]:flex! print:[#view-chalan.active_&]:flex-col! print:[#view-chalan.active_&]:items-center! print:[#view-chalan.active_&]:justify-center! print:[#view-chalan.active_&]:shrink-0! print:[#view-chalan.active_&]:relative! print:[#view-chalan.active_&]:-top-0.75! print:[#view-chalan.active_&]:z-2! print:[body.is-printing-chalan_&]:gap-0! print:[body.is-printing-chalan_&]:w-full! print:[body.is-printing-chalan_&]:box-border! print:[body.is-printing-chalan_&]:text-center! print:[body.is-printing-chalan_&]:mt-0.5! print:[body.is-printing-chalan_&]:pt-[1.5px]! print:[body.is-printing-chalan_&]:[border-top:1px_dashed_#cbd5e1]! print:[body.is-printing-chalan_&]:flex! print:[body.is-printing-chalan_&]:flex-col! print:[body.is-printing-chalan_&]:items-center! print:[body.is-printing-chalan_&]:justify-center! print:[body.is-printing-chalan_&]:shrink-0! print:[body.is-printing-chalan_&]:relative! print:[body.is-printing-chalan_&]:-top-0.75! print:[body.is-printing-chalan_&]:z-2!">
          <div class="chalan-footer-line chalan-footer-branding print:[#view-chalan.active_&]:text-[11.4px]! print:[#view-chalan.active_&]:font-extrabold! print:[#view-chalan.active_&]:text-[#1e293b]! print:[#view-chalan.active_&]:leading-[1.22]! print:[#view-chalan.active_&]:text-center! print:[#view-chalan.active_&]:tracking-[0.3px]! print:[#view-chalan.active_&]:relative! print:[#view-chalan.active_&]:-top-0.5! print:[body.is-printing-chalan_&]:text-[11.4px]! print:[body.is-printing-chalan_&]:font-extrabold! print:[body.is-printing-chalan_&]:text-[#1e293b]! print:[body.is-printing-chalan_&]:leading-[1.22]! print:[body.is-printing-chalan_&]:text-center! print:[body.is-printing-chalan_&]:tracking-[0.3px]! print:[body.is-printing-chalan_&]:relative! print:[body.is-printing-chalan_&]:-top-0.5!">Powered by amararot</div>
        </div>
      </div>
    `;
  } else {
    bodySectionHtml = `
      <div class="chalan-table-wrap print:[#view-chalan.active_&]:w-full! print:[#view-chalan.active_&]:min-w-0! print:[#view-chalan.active_&]:overflow-hidden!">
        ${salesTablesHtml}
      </div>
    `;
    bottomSectionHtml = `
      <div class="chalan-bottom-section intermediate print:[#view-chalan.active_&]:mt-auto! print:[#view-chalan.active_&]:flex-[0_0_auto]! print:[#view-chalan.active_&]:flex! print:[#view-chalan.active_&]:flex-col! print:[#view-chalan.active_&]:w-full!">
        <div class="chalan-intermediate-bar">
          <span class="intermediate-text">চালান নং: ${toBengaliNumber(chalanNo)}</span>
          <span class="intermediate-pill">চলমান (পৃষ্ঠা ${toBengaliNumber(pageNum)} / ${toBengaliNumber(totalPages)}) ${icon('arrowRight')}</span>
        </div>
      </div>
    `;
  }

  const businessProfile = storageService.getBusinessProfile();
  const bismillahText = (businessProfile.bismillahText || '').trim();
  const aratName = (businessProfile.aratName || '').trim();
  const rawOwnerName = (businessProfile.ownerName || '').trim().replace(/^প্রোঃ\s*/, '');
  const markaText = (businessProfile.marka || '').trim().replace(/^মার্কায়?\s*[- :]\s*/, '');
  const rawAddress = (businessProfile.address || '').trim();
  const cleanAddressCore = rawAddress
    .replace(/^ঠিকানা\s*[- :]\s*/, '')
    .replace(/এক\s*কিলমিটার/g, 'এক কিলোমিটার')
    .replace(/[ .।\s]+$/, '');
  const cleanAddressText = cleanAddressCore ? `${cleanAddressCore}।` : '';
  const rawFounderText = (businessProfile.founder || '').trim().replace(/^প্রতিষ্ঠাতা\s*[:ঃ]?\s*/, '');
  const mobileText = (businessProfile.phone || '').trim();

  return `
    <div class="chalan-copy ${isSupplierCopy ? 'copy-supplier print:py-[1.1mm]! print:px-[1.5mm]! print:[border:1.5px_solid_#064e3b]!' : 'copy-shop print:py-[0.9mm]! print:px-[1mm]! print:[border:1.2px_solid_#166534]!'} print:[#view-chalan.active_&]:py-[1.1mm]! print:[#view-chalan.active_&]:px-[1.3mm]! print:[#view-chalan.active_&]:relative! print:[#view-chalan.active_&]:box-border! print:[#view-chalan.active_&]:w-full! print:[#view-chalan.active_&]:h-[294.5mm]! print:[#view-chalan.active_&]:max-h-[294.5mm]! print:[#view-chalan.active_&]:min-w-0! print:[#view-chalan.active_&]:[border:1.2px_solid_#166534]! print:[#view-chalan.active_&&]:rounded-sm! print:[#view-chalan.active_&]:bg-[#ffffff]! print:[#view-chalan.active_&]:flex! print:[#view-chalan.active_&]:flex-col! print:[#view-chalan.active_&]:overflow-hidden! print:[body.is-printing-chalan_&]:py-[1.1mm]! print:[body.is-printing-chalan_&]:px-[1.3mm]! print:[body.is-printing-chalan_&]:relative! print:[body.is-printing-chalan_&]:box-border! print:[body.is-printing-chalan_&]:w-full! print:[body.is-printing-chalan_&]:h-[294.5mm]! print:[body.is-printing-chalan_&]:max-h-[294.5mm]! print:[body.is-printing-chalan_&]:min-w-0! print:[body.is-printing-chalan_&]:[border:1.2px_solid_#166534]! print:[body.is-printing-chalan_&&]:rounded-sm! print:[body.is-printing-chalan_&]:bg-[#ffffff]! print:[body.is-printing-chalan_&]:flex! print:[body.is-printing-chalan_&]:flex-col! print:[body.is-printing-chalan_&]:overflow-hidden!">
      ${PAN_LEAF_WATERMARK_SVG}
      <div class="chalan-copy-content print:[#view-chalan.active_&]:relative! print:[#view-chalan.active_&]:z-1! print:[#view-chalan.active_&]:flex! print:[#view-chalan.active_&]:flex-col! print:[#view-chalan.active_&]:h-full! print:[#view-chalan.active_&]:min-h-full! print:[#view-chalan.active_&]:w-full! print:[#view-chalan.active_&]:box-border!">
        <div class="chalan-upper-section print:[#view-chalan.active_&]:flex-[0_0_auto]! print:[#view-chalan.active_&]:flex! print:[#view-chalan.active_&]:flex-col! print:[#view-chalan.active_&]:w-full!">
          <div class="chalan-header print:[#view-chalan.active_&]:text-center! print:[#view-chalan.active_&]:[border-bottom:none]! print:[#view-chalan.active_&]:pb-px! print:[#view-chalan.active_&]:mb-[1.5px]!">
            ${bismillahText ? `<div class="chalan-bismillah print:[#view-chalan.active_&]:text-[13.8px]! print:[#view-chalan.active_&]:font-bold! print:[#view-chalan.active_&]:text-[#166534]! print:[#view-chalan.active_&]:text-center!">${escapeHtml(bismillahText)}</div>` : ''}
            <div class="chalan-brand-title print:[#view-chalan.active_&]:p-0! print:[#view-chalan.active_&]:gap-[2.5px]! print:[#view-chalan.active_&]:flex! print:[#view-chalan.active_&]:items-center! print:[#view-chalan.active_&]:justify-center! print:[#view-chalan.active_&]:w-full! print:[#view-chalan.active_&]:box-border!">
              ${PAN_LEAF_HEADER_LOGO_SVG}
              <span class="chalan-title-text print:[#view-chalan.active_&]:text-[22.5px]! print:[#view-chalan.active_&]:font-black! print:[#view-chalan.active_&]:text-[#14532d]! print:[#view-chalan.active_&]:tracking-[-0.04em]! print:[#view-chalan.active_&]:[text-shadow:0.35px_0_0_#14532d]! print:[#view-chalan.active_&]:whitespace-nowrap! print:[#view-chalan.active_&]:max-w-[calc(100%-41px)]! print:[#view-chalan.active_.copy-supplier_&]:text-[26.4px]! print:[#view-chalan.active_.copy-supplier_&]:max-w-[calc(100%-44px)]! print:[body.is-printing-chalan_.copy-supplier_&]:text-[26.4px]! print:[body.is-printing-chalan_.copy-supplier_&]:max-w-[calc(100%-44px)]! print:[#view-chalan.active_.copy-shop_&&]:text-[17.2px]! print:[#view-chalan.active_.copy-shop_&&]:max-w-[calc(100%-31px)]! print:[body.is-printing-chalan_.copy-shop_&&]:text-[17.2px]! print:[body.is-printing-chalan_.copy-shop_&&]:max-w-[calc(100%-31px)]!">${escapeHtml(aratName)}</span>
              ${PAN_LEAF_HEADER_LOGO_SVG}
            </div>
            ${rawOwnerName ? `<div class="chalan-identity-wrap print:my-px! print:mx-auto! print:text-center! print:w-full!">
              <span class="chalan-identity-box chalan-owner print:py-[1.2px]! print:px-2.25! print:my-0! print:mx-auto! print:inline-block! print:w-fit! print:max-w-full! print:rounded-[3px]! print:bg-[#15803d]! print:text-[#ffffff]! print:text-center! print:leading-[1.18]! print:font-extrabold! print:[-webkit-print-color-adjust:exact]! print:[print-color-adjust:exact]! print:[&.chalan-owner]:text-[13.2px]! print:[&.chalan-owner]:font-extrabold! print:[&.chalan-owner]:text-[#ffffff]! print:[&.chalan-owner]:whitespace-nowrap! print:[&&.chalan-founder]:text-[12.8px]! print:[&&.chalan-founder]:font-extrabold! print:[&&.chalan-founder]:text-[#ffffff]! print:[&&.chalan-founder]:whitespace-nowrap!">প্রোঃ ${escapeHtml(rawOwnerName)}</span>
            </div>` : ''}
            ${markaText ? `<div class="chalan-header-line chalan-marka print:[#view-chalan.active_&]:text-[12.8px]! print:[#view-chalan.active_&]:font-extrabold! print:[#view-chalan.active_&]:text-[#166534]!">মার্কা - ${escapeHtml(markaText)}</div>` : ''}
            ${cleanAddressText ? `<div class="chalan-header-line chalan-address print:[#view-chalan.active_&]:p-0! print:[#view-chalan.active_&]:text-[9.6px]! print:[#view-chalan.active_&]:font-bold! print:[#view-chalan.active_&]:text-[#1e293b]! print:[#view-chalan.active_&]:whitespace-nowrap! print:[#view-chalan.active_&]:overflow-visible! print:[#view-chalan.active_&]:text-clip! print:[#view-chalan.active_&]:tracking-tight! print:[#view-chalan.active_&]:leading-[1.2]! print:[#view-chalan.active_.copy-supplier_&]:text-[11.2px]! print:[body.is-printing-chalan_.copy-supplier_&]:text-[11.2px]! print:[#view-chalan.active_.copy-shop_&&]:text-[7.8px]! print:[body.is-printing-chalan_.copy-shop_&&]:text-[7.8px]!">ঠিকানা - ${escapeHtml(cleanAddressText)}</div>` : ''}
            ${rawFounderText ? `<div class="chalan-identity-wrap print:my-px! print:mx-auto! print:text-center! print:w-full!">
              <span class="chalan-identity-box chalan-founder print:py-[1.2px]! print:px-2.25! print:my-0! print:mx-auto! print:inline-block! print:w-fit! print:max-w-full! print:rounded-[3px]! print:bg-[#15803d]! print:text-[#ffffff]! print:text-center! print:leading-[1.18]! print:font-extrabold! print:[-webkit-print-color-adjust:exact]! print:[print-color-adjust:exact]! print:[&.chalan-owner]:text-[13.2px]! print:[&.chalan-owner]:font-extrabold! print:[&.chalan-owner]:text-[#ffffff]! print:[&.chalan-owner]:whitespace-nowrap! print:[&&.chalan-founder]:text-[12.8px]! print:[&&.chalan-founder]:font-extrabold! print:[&&.chalan-founder]:text-[#ffffff]! print:[&&.chalan-founder]:whitespace-nowrap!">প্রতিষ্ঠাতা: ${escapeHtml(rawFounderText)}</span>
            </div>` : ''}
            ${mobileText ? `<div class="chalan-header-line chalan-mobile print:[#view-chalan.active_&]:text-[13px]! print:[#view-chalan.active_&]:font-extrabold! print:[#view-chalan.active_&]:text-[#14532d]! print:[#view-chalan.active_&]:whitespace-nowrap!">মোবাইল: ${escapeHtml(toBengaliNumber(mobileText))}</div>` : ''}
            <div class="chalan-info-meta-row print:py-[0.5px]! print:px-0.75! print:flex! print:justify-between! print:items-center! print:text-[12.2px]! print:font-extrabold! print:text-[#14532d]! print:mb-[1.5px]!">
              <div class="chalan-meta-item chalan-meta-left">
                <span class="info-lbl print:[.kotiyan-print-info-cell-date_&]:text-[14.5px]! print:[.kotiyan-print-info-cell-date_&]:font-bold! print:[.kotiyan-print-info-cell-date_&]:text-[#166534]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_.kotiyan-print-info-cell-date_&]:text-[15.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_.kotiyan-print-info-cell-date_&]:text-[15.5px]! print:text-[#166534]! print:font-extrabold! print:whitespace-nowrap!">চালান নং:</span>
                <span class="info-val print:text-[#0f172a]! print:font-extrabold! print:whitespace-nowrap!">${toBengaliNumber(chalanNo)}</span>
              </div>
              <div class="chalan-meta-item chalan-meta-right">
                <span class="info-lbl print:[.kotiyan-print-info-cell-date_&]:text-[14.5px]! print:[.kotiyan-print-info-cell-date_&]:font-bold! print:[.kotiyan-print-info-cell-date_&]:text-[#166534]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_.kotiyan-print-info-cell-date_&]:text-[15.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_.kotiyan-print-info-cell-date_&]:text-[15.5px]! print:text-[#166534]! print:font-extrabold! print:whitespace-nowrap!">তারিখ:</span>
                <span class="info-val print:text-[#0f172a]! print:font-extrabold! print:whitespace-nowrap!">${formattedDate}</span>
              </div>
            </div>
            <div class="chalan-party-container print:mx-0! print:gap-0.5! print:flex! print:flex-col! print:mt-px! print:mb-[1.5px]! print:w-full! print:box-border!">
              <div class="chalan-party-row print:gap-1! print:flex! print:items-stretch! print:w-full! print:box-border!">
                <span class="party-label-red print:py-[1.2px]! print:px-1.5! print:inline-flex! print:items-center! print:justify-center! print:[border:1.5px_solid_#dc2626]! print:[&&]:rounded-[3px]! print:text-[12.2px]! print:font-extrabold! print:text-[#ffffff]! print:bg-[#b91c1c]! print:whitespace-nowrap! print:shrink-0! print:leading-[1.2]! print:[-webkit-print-color-adjust:exact]! print:[print-color-adjust:exact]!">পার্টির নাম:</span>
                <div class="party-info-box print:py-[1.2px]! print:px-1.5! print:flex! print:items-center! print:bg-[#fef2f2]! print:[border:1.5px_solid_#dc2626]! print:[&&]:rounded-[3px]! print:grow! print:min-w-0! print:box-border! print:leading-[1.2]! print:[-webkit-print-color-adjust:exact]! print:[print-color-adjust:exact]!">
                  <span class="party-info-text print:font-extrabold! print:text-[#0f172a]! print:text-[12.2px]! print:[word-break:break-word]! print:leading-[1.2]!">${escapeHtml(partyDisplayName)}</span>
                </div>
              </div>
              <div class="chalan-party-row print:gap-1! print:flex! print:items-stretch! print:w-full! print:box-border!">
                <span class="party-label-red print:py-[1.2px]! print:px-1.5! print:inline-flex! print:items-center! print:justify-center! print:[border:1.5px_solid_#dc2626]! print:[&&]:rounded-[3px]! print:text-[12.2px]! print:font-extrabold! print:text-[#ffffff]! print:bg-[#b91c1c]! print:whitespace-nowrap! print:shrink-0! print:leading-[1.2]! print:[-webkit-print-color-adjust:exact]! print:[print-color-adjust:exact]!">ঠিকানা:</span>
                <div class="party-info-box print:py-[1.2px]! print:px-1.5! print:flex! print:items-center! print:bg-[#fef2f2]! print:[border:1.5px_solid_#dc2626]! print:[&&]:rounded-[3px]! print:grow! print:min-w-0! print:box-border! print:leading-[1.2]! print:[-webkit-print-color-adjust:exact]! print:[print-color-adjust:exact]!">
                  <span class="party-info-text print:font-extrabold! print:text-[#0f172a]! print:text-[12.2px]! print:[word-break:break-word]! print:leading-[1.2]!">${escapeHtml(supplierAddress)}</span>
                </div>
              </div>
              ${supplierPhone && supplierPhone !== '০১XXXXXXXXX' ? `
              <div class="chalan-party-row party-phone-row print:gap-1! print:flex! print:items-stretch! print:w-full! print:box-border!">
                <span class="party-label-red party-phone-label print:py-[1.2px]! print:px-1.5! print:inline-flex! print:items-center! print:justify-center! print:[border:1.5px_solid_#dc2626]! print:[&&]:rounded-[3px]! print:text-[12.2px]! print:font-extrabold! print:text-[#ffffff]! print:bg-[#b91c1c]! print:whitespace-nowrap! print:shrink-0! print:leading-[1.2]! print:[-webkit-print-color-adjust:exact]! print:[print-color-adjust:exact]!">মোবাইল:</span>
                <div class="party-info-box print:py-[1.2px]! print:px-1.5! print:flex! print:items-center! print:bg-[#fef2f2]! print:[border:1.5px_solid_#dc2626]! print:[&&]:rounded-[3px]! print:grow! print:min-w-0! print:box-border! print:leading-[1.2]! print:[-webkit-print-color-adjust:exact]! print:[print-color-adjust:exact]!">
                  <span class="party-info-text print:font-extrabold! print:text-[#0f172a]! print:text-[12.2px]! print:[word-break:break-word]! print:leading-[1.2]!">${escapeHtml(toBengaliNumber(supplierPhone))}</span>
                </div>
              </div>` : ''}
            </div>
            <div class="chalan-copy-title-row print:my-0.5! print:mx-0! print:flex! print:justify-center! print:items-center! print:w-full! print:box-border! print:text-center!">
              <span class="chalan-copy-title-banner ${isSupplierCopy ? 'banner-supplier print:bg-[#064e3b]! print:text-[#ffffff]! print:[border:1px_solid_#047857]!' : 'banner-shop print:bg-[#15803d]! print:text-[#ffffff]! print:[border:1px_solid_#16a34a]!'} print:py-[1.5px]! print:px-3.5! print:inline-block! print:rounded-[3px]! print:text-[12.8px]! print:font-extrabold! print:bg-[#14532d]! print:text-[#ffffff]! print:tracking-[0.3px]! print:whitespace-nowrap! print:text-center! print:leading-[1.22]! print:[-webkit-print-color-adjust:exact]! print:[print-color-adjust:exact]!">${badgeText}</span>
            </div>
          </div>
          ${bodySectionHtml}
        </div>
        <div class="chalan-empty-space print:[#view-chalan.active_&]:flex-[1_1_auto]! print:[#view-chalan.active_&]:min-h-0!" aria-hidden="true"></div>
        ${bottomSectionHtml}
      </div>
    </div>
  `;
}

export function buildStandaloneChalanHtml(data: StandaloneChalanData): string {
  const activeRows = data.activeRows;
  const N = activeRows.length;
  const totalPages = Math.max(1, Math.ceil(N / CHALAN_PAGE_MAX_TRANSACTIONS));
  const maxVisualRows = totalPages === 1 && N <= CHALAN_COLUMN_CAPACITY
    ? N
    : CHALAN_COLUMN_CAPACITY;
  const cfg = getChalanStyleConfig(maxVisualRows, N > CHALAN_COLUMN_CAPACITY);

  let pagesHtml = '';
  for (let p = 1; p <= totalPages; p++) {
    const startIdx = (p - 1) * CHALAN_PAGE_MAX_TRANSACTIONS;
    const endIdx = Math.min(p * CHALAN_PAGE_MAX_TRANSACTIONS, N);
    const pageRows = activeRows.slice(startIdx, endIdx);
    const isFinalPage = p === totalPages;

    const pageData: StandaloneChalanPageData = {
      ...data,
      pageRows,
      pageNum: p,
      totalPages,
      isFinalPage,
      pageStartRowIdx: startIdx,
    };

    const copy1Html = buildSingleCopyHtml(pageData, 'সরবরাহকারীর কপি', cfg);
    const copy2Html = buildSingleCopyHtml(pageData, 'আড়তের কপি', cfg);

    pagesHtml += `
      <div class="chalan-print-page" ${p === 1 ? 'id="chalan-print-page"' : ''} data-page="${p}">
        ${copy1Html}
        <div class="chalan-vertical-divider">
          <span class="chalan-divider-scissors">${icon('scissors')}</span>
        </div>
        ${copy2Html}
      </div>
    `;
  }

  return `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8">
  <title>বিক্রয় চালান - ${escapeHtml(data.kachi.name)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: A4 portrait;
      margin: 1mm 1.5mm;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    html, body {
      width: 100%;
      min-height: 100%;
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #0f172a;
      font-family: 'Hind Siliguri', 'SolaimanLipi', 'Kalpurush', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .chalan-print-page {
      width: 100%;
      max-width: 207mm;
      height: 294.5mm;
      max-height: 294.5mm;
      margin: 0 auto;
      display: grid;
      grid-template-columns: minmax(0, 60fr) auto minmax(0, 40fr);
      column-gap: 1.2mm;
      align-items: stretch;
      box-sizing: border-box;
      overflow: hidden;
      page-break-after: always;
      break-after: page;
    }
    .chalan-print-page:last-child {
      page-break-after: avoid;
      break-after: avoid;
    }
    @media print {
      .chalan-screen-toolbar, .no-print {
        display: none !important;
      }
      .chalan-print-page {
        width: 100% !important;
        max-width: 207mm !important;
        height: 294.5mm !important;
        max-height: 294.5mm !important;
        margin: 0 auto !important;
        box-shadow: none !important;
      }
      .chalan-print-page:last-child {
        page-break-after: avoid !important;
        break-after: avoid !important;
      }
    }
    .chalan-copy {
      position: relative;
      box-sizing: border-box;
      width: 100%;
      height: 100%;
      max-height: 294.5mm;
      min-width: 0;
      border: ${cfg.copyBorderWidth} solid #166534;
      border-radius: 4px;
      padding: ${cfg.copyPadding};
      background: #ffffff;
      page-break-inside: avoid;
      break-inside: avoid;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .chalan-watermark {
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 75%;
      max-width: 250px;
      pointer-events: none;
      z-index: 0;
      opacity: 0.085;
      display: flex;
      align-items: center;
      justify-content: center;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .pan-leaf-svg {
      width: 100%;
      height: auto;
      display: block;
    }
    .chalan-copy-content {
      position: relative;
      z-index: 1;
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 100%;
      width: 100%;
      box-sizing: border-box;
      background: transparent !important;
    }
    .chalan-upper-section {
      flex: 0 0 auto;
      display: flex;
      flex-direction: column;
      width: 100%;
      background: transparent !important;
    }
    .chalan-body-split {
      display: grid;
      grid-template-columns: minmax(0, 1fr) ${cfg.bodySplitSideWidth};
      gap: ${cfg.bodySplitGap};
      align-items: start;
      width: 100%;
      box-sizing: border-box;
    }
    .chalan-table-wrap {
      width: 100%;
      min-width: 0;
      overflow: hidden;
      background: transparent !important;
    }
    .chalan-total-bira-line {
      font-size: ${cfg.totalBiraSize};
      font-weight: 800;
      color: #0f172a;
      text-align: left;
      margin-top: 3px;
      padding-left: 2px;
      line-height: 1.2;
    }
    .chalan-total-bira-line .total-bira-val {
      font-weight: 900;
      color: #0f172a;
    }
    .chalan-side-summary {
      width: 100%;
      min-width: 0;
      display: flex;
      flex-direction: column;
      background: rgba(255, 255, 255, 0.94);
    }
    .chalan-empty-space {
      flex: 1 1 auto;
      min-height: 0;
      background: transparent !important;
    }
    .chalan-bottom-section {
      margin-top: auto;
      flex: 0 0 auto;
      display: flex;
      flex-direction: column;
      width: 100%;
      background: transparent !important;
    }
    .chalan-vertical-divider {
      width: 0;
      border-left: 1.5px dashed #166534;
      margin: 0;
      position: relative;
      height: 100%;
    }
    .chalan-divider-scissors {
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      background: #ffffff;
      padding: 3px 0;
      font-size: 12px;
      color: #166534;
    }
    .chalan-header {
      text-align: center;
      border-bottom: none;
      padding-bottom: ${cfg.headerPaddingBottom};
      margin-bottom: ${cfg.headerMarginBottom};
    }
    .chalan-bismillah {
      font-size: ${cfg.bismillahSize};
      font-weight: 700;
      color: #166534;
      margin-bottom: 0.5px;
      letter-spacing: 0.15px;
      text-align: center;
    }
    .chalan-brand-title {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 2.5px;
      margin: 0.5px 0;
      text-align: center;
      width: 100%;
      padding: 0;
      box-sizing: border-box;
    }
    .pan-header-logo {
      flex-shrink: 0;
      display: block;
    }
    .chalan-title-text {
      font-size: ${cfg.headerTitleSize};
      font-weight: 900;
      color: #14532d;
      line-height: 1.12;
      text-align: center;
      letter-spacing: -0.04em;
      text-shadow: 0.35px 0 0 #14532d;
      white-space: nowrap;
      max-width: calc(100% - 41px);
    }
    .chalan-header-line {
      text-align: center;
      margin: 0.5px auto;
      line-height: 1.18;
    }
    .chalan-identity-wrap {
      text-align: center;
      margin: 1px auto;
      width: 100%;
    }
    .chalan-identity-box {
      display: inline-block;
      width: fit-content;
      max-width: 100%;
      margin: 0 auto;
      padding: 1.2px 9px;
      border-radius: 3px;
      background: #15803d !important;
      color: #ffffff !important;
      text-align: center;
      line-height: 1.18;
      font-weight: 800;
      box-shadow: 0 1px 2px rgba(21, 128, 61, 0.15);
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .chalan-identity-box.chalan-owner {
      font-size: ${cfg.ownerSize};
      font-weight: 800;
      color: #ffffff !important;
      white-space: nowrap;
    }
    .chalan-identity-box.chalan-founder {
      font-size: ${cfg.founderSize};
      font-weight: 800;
      color: #ffffff !important;
      white-space: nowrap;
    }
    .chalan-marka {
      font-size: ${cfg.markaSize};
      font-weight: 800;
      color: #166534;
      white-space: nowrap !important;
    }
    .chalan-address {
      font-size: ${cfg.addressSize};
      font-weight: 700;
      color: #1e293b;
      white-space: nowrap !important;
      overflow: visible !important;
      text-overflow: clip !important;
      letter-spacing: -0.025em;
      line-height: 1.2;
      padding: 0;
    }
    .chalan-mobile {
      font-size: ${cfg.mobileSize};
      font-weight: 800;
      color: #14532d;
      margin-bottom: 1px;
      white-space: nowrap !important;
    }
    .chalan-subtitle {
      font-size: ${cfg.headerSubtitleSize};
      color: #166534;
      font-weight: 600;
      margin-bottom: 1.5px;
      text-align: center;
    }
    .chalan-info-meta-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0.5px 3px;
      font-size: ${cfg.metaFontSize};
      font-weight: 800;
      color: #14532d;
      margin-bottom: 1.5px;
    }
    .chalan-meta-left {
      text-align: left;
    }
    .chalan-meta-right {
      text-align: right;
    }
    .chalan-party-container {
      display: flex;
      flex-direction: column;
      gap: 2px;
      margin: 1px 0 2px 0;
      width: 100%;
      box-sizing: border-box;
    }
    .chalan-party-row {
      display: flex;
      align-items: stretch;
      gap: 5px;
      width: 100%;
      box-sizing: border-box;
    }
    .party-label-red {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: 1.5px solid #dc2626;
      border-radius: 3px;
      padding: 1.5px 6px;
      font-size: ${cfg.metaFontSize};
      font-weight: 800;
      color: #ffffff !important;
      background: #b91c1c !important;
      white-space: nowrap;
      flex-shrink: 0;
      line-height: 1.25;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .party-info-box {
      display: flex;
      align-items: center;
      background: #fef2f2 !important;
      border: 1.5px solid #dc2626;
      border-radius: 3px;
      padding: 1.5px 6px;
      flex-grow: 1;
      min-width: 0;
      box-sizing: border-box;
      line-height: 1.25;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .party-info-text {
      font-weight: 800;
      color: #0f172a;
      font-size: ${cfg.metaFontSize};
      word-break: break-word;
      line-height: 1.25;
    }
    .party-lbl-box {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: 1.5px solid #dc2626;
      border-radius: 3px;
      padding: 1.5px 6px;
      font-size: ${cfg.metaFontSize};
      font-weight: 800;
      color: #ffffff !important;
      background: #b91c1c !important;
      white-space: nowrap;
      flex-shrink: 0;
      line-height: 1.25;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .party-val-box {
      display: flex;
      align-items: baseline;
      flex-wrap: wrap;
      gap: 4px;
      background: #fef2f2 !important;
      border: 1.5px solid #dc2626;
      border-radius: 3px;
      padding: 1.5px 7px;
      flex-grow: 1;
      min-width: 0;
      box-sizing: border-box;
      line-height: 1.25;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .party-val {
      font-weight: 800;
      color: #0f172a;
      font-size: ${cfg.metaFontSize};
      word-break: break-word;
      line-height: 1.25;
    }
    .party-phone {
      font-size: 0.9em;
      color: #64748b;
      margin-left: 2px;
      white-space: nowrap;
    }
    .chalan-copy-title-row {
      display: flex;
      justify-content: center;
      align-items: center;
      margin: 2px 0 2px 0;
      width: 100%;
      box-sizing: border-box;
      text-align: center;
    }
    .chalan-copy-title-banner {
      display: inline-block;
      padding: 2px 14px;
      border-radius: 3px;
      font-size: ${cfg.badgeSize};
      font-weight: 800;
      background: #14532d;
      color: #ffffff;
      letter-spacing: 0.3px;
      white-space: nowrap;
      text-align: center;
      line-height: 1.3;
      box-shadow: 0 1px 2px rgba(20, 83, 45, 0.12);
    }
    .banner-supplier {
      background: #064e3b !important;
      color: #ffffff !important;
      border: 1px solid #047857;
    }
    .banner-shop {
      background: #15803d !important;
      color: #ffffff !important;
      border: 1px solid #16a34a;
    }
    .copy-supplier {
      border: 1.5px solid #064e3b !important;
    }
    .copy-shop {
      border: 1.2px solid #166534 !important;
    }
    .chalan-info-sec-1 .chalan-badge-wrap {
      display: flex;
      align-items: center;
      justify-content: flex-start;
      margin: 0 0 1.5px 0;
    }
    .chalan-copy-title-badge {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 3px;
      font-size: ${cfg.badgeSize};
      font-weight: 800;
      background: #14532d;
      color: #ffffff;
      letter-spacing: 0.2px;
      white-space: nowrap;
      line-height: 1.25;
    }
    .chalan-info-sec-2 {
      border-right: 1px solid #bbf7d0;
      padding-right: 4px;
    }
    .chalan-info-sec-3 {
      padding-left: 2px;
    }
    .chalan-info-item {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 2.5px;
      line-height: 1.25;
      min-width: 0;
    }
    .chalan-address-item {
      display: block;
      line-height: 1.25;
      word-break: break-word;
      overflow-wrap: break-word;
    }
    .chalan-address-item .info-lbl {
      margin-right: 2px;
    }
    .info-lbl {
      color: #166534;
      font-weight: 800;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .info-val {
      color: #0f172a;
      font-weight: 800;
      white-space: nowrap;
    }
    .info-val-wrap {
      color: #0f172a;
      font-weight: 700;
      word-break: break-word;
      overflow-wrap: break-word;
      white-space: normal;
      display: inline;
    }
    .chalan-address-val {
      color: #0f172a;
      font-weight: 600;
      word-break: break-word;
      overflow-wrap: break-word;
      white-space: normal;
      display: inline;
    }
    .info-sep {
      color: #86efac;
      font-weight: 700;
      font-size: 10px;
      padding: 0 3px;
      user-select: none;
      flex-shrink: 0;
    }
    .chalan-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      margin-bottom: 2px;
    }
    .chalan-table tr {
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .chalan-table thead {
      display: table-header-group;
    }
    .chalan-table th {
      background: #dc2626 !important;
      border-top: 1.2px solid #b91c1c !important;
      border-bottom: 1.2px solid #b91c1c !important;
      border-right: 1px solid rgba(255, 255, 255, 0.4) !important;
      padding: ${cfg.tableHeaderPadding};
      font-weight: 800 !important;
      color: #ffffff !important;
      font-size: ${cfg.tableHeaderFontSize};
      line-height: 1.18;
      text-align: left !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .chalan-table th:last-child {
      border-right: none !important;
    }
    .chalan-table td {
      padding: ${cfg.tableCellPadding};
      color: #0f172a;
      border-bottom: 1px solid #e2e8f0;
      border-right: 1px solid #cbd5e1;
      line-height: ${cfg.tableLineHeight};
      vertical-align: middle;
      white-space: nowrap;
      background-color: transparent !important;
    }
    .chalan-table td:last-child {
      border-right: none;
    }
    .chalan-table tbody tr:nth-child(even) {
      background-color: rgba(247, 254, 231, 0.45);
    }
    .chalan-table tbody tr:nth-child(odd) {
      background-color: transparent;
    }
    /* mode-col-1: 3 columns (1-30 rows) — uses full 100% table width for enlarged readability */
    .chalan-table.mode-col-1 {
      width: 100% !important;
      margin: 0 0 2px 0 !important;
    }
    .chalan-table.mode-col-1 .col-c-qty {
      width: 22.5%;
      text-align: left !important;
      font-size: ${cfg.tableNumberFontSize};
      font-weight: 800;
      color: #0f172a;
      padding: ${cfg.tableCellPadding};
    }
    .chalan-table.mode-col-1 .col-c-rate {
      width: 25.5%;
      text-align: left !important;
      font-size: ${cfg.tableNumberFontSize};
      font-weight: 800;
      color: #0f172a;
      padding: ${cfg.tableCellPadding};
    }
    .chalan-table.mode-col-1 .col-c-total {
      width: 52%;
      text-align: left !important;
      font-size: ${cfg.tableNumberFontSize};
      font-weight: 800;
      color: #14532d;
      padding: ${cfg.tableCellPadding};
    }

    /* mode-col-2: strictly 6 columns (31-60 rows: Col 1 and Col 2 match Column 1 row height, font size, weight & left alignment identically) */
    .chalan-table.mode-col-2 {
      width: 100% !important;
      margin: 0 0 2px 0 !important;
    }
    .chalan-table.mode-col-2 td {
      padding: ${cfg.tableTwoColCellPadding};
      line-height: ${cfg.tableLineHeight};
      font-variant-numeric: tabular-nums;
    }
    .chalan-table.mode-col-2 th {
      padding: ${cfg.tableHeaderPadding};
    }
    .chalan-table.mode-col-2 .col-c-qty.col-g1,
    .chalan-table.mode-col-2 .col-c-qty.col-g2 {
      width: 13.5%;
      text-align: left !important;
      font-size: ${cfg.tableTwoColNumberFontSize};
      font-weight: 800;
      color: #0f172a;
      letter-spacing: -0.45px;
    }
    .chalan-table.mode-col-2 .col-c-rate.col-g1,
    .chalan-table.mode-col-2 .col-c-rate.col-g2 {
      width: 15%;
      text-align: left !important;
      font-size: ${cfg.tableTwoColNumberFontSize};
      font-weight: 800;
      color: #0f172a;
      letter-spacing: -0.45px;
    }
    .chalan-table.mode-col-2 .col-c-total.col-g1,
    .chalan-table.mode-col-2 .col-c-total.col-g2 {
      width: 21.5%;
      text-align: left !important;
      font-size: ${cfg.tableTwoColNumberFontSize};
      font-weight: 800;
      color: #14532d;
      letter-spacing: -0.45px;
    }
    th.col-c-qty, th.col-c-rate, th.col-c-total {
      text-align: left !important;
      font-size: ${cfg.tableHeaderFontSize};
      font-weight: 800 !important;
      color: #ffffff !important;
    }
    .chalan-table.mode-col-2 th.col-c-qty,
    .chalan-table.mode-col-2 th.col-c-rate,
    .chalan-table.mode-col-2 th.col-c-total {
      font-size: ${cfg.tableTwoColHeaderFontSize};
    }
    .col-c-divider {
      border-left: 1.5px solid #166534 !important;
    }
    th.col-c-divider {
      border-left: 1.5px solid #ffffff !important;
    }
    .chalan-table-tfoot td {
      border-top: 1.5px solid #166534 !important;
      border-bottom: none !important;
      padding: 2px 2px !important;
    }
    .tfoot-bira-cell {
      text-align: left !important;
      font-weight: 800 !important;
      color: #14532d !important;
      font-size: 9.5px !important;
      background: #f0fdf4 !important;
      padding: 2px 3px !important;
      vertical-align: middle !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .tfoot-bira-label {
      display: block;
      font-size: 7.5px;
      font-weight: 700;
      color: #166534;
      line-height: 1.05;
      white-space: nowrap;
    }
    .tfoot-bira-val {
      display: block;
      font-weight: 800;
      color: #14532d;
      font-size: 10.5px;
      line-height: 1.1;
      white-space: nowrap;
    }
    .tfoot-empty {
      background: transparent !important;
      border-right: none !important;
    }
    .col-qty {
      text-align: left;
      font-size: ${cfg.tableNumberFontSize};
      font-weight: 700;
      color: #0f172a;
      width: 33%;
      padding-left: 5px !important;
    }
    .col-rate {
      text-align: left;
      font-size: ${cfg.tableNumberFontSize};
      font-weight: 700;
      color: #0f172a;
      width: 33%;
      padding-left: 5px !important;
    }
    .col-total {
      text-align: left;
      font-size: ${cfg.tableNumberFontSize};
      font-weight: 700;
      color: #14532d;
      width: 34%;
      padding-left: 5px !important;
    }
    th.col-qty, th.col-rate, th.col-total {
      text-align: left !important;
      padding-left: 5px !important;
    }
    .col-split-qty {
      text-align: left;
      font-size: ${cfg.tableNumberFontSize};
      font-weight: 700;
      color: #0f172a;
      width: 16%;
      padding-left: 3px !important;
      padding-right: 1px !important;
    }
    .col-split-rate {
      text-align: left;
      font-size: ${cfg.tableNumberFontSize};
      font-weight: 700;
      color: #0f172a;
      width: 16%;
      padding-left: 3px !important;
      padding-right: 1px !important;
    }
    .col-split-total {
      text-align: left;
      font-size: ${cfg.tableNumberFontSize};
      font-weight: 700;
      color: #14532d;
      width: 18%;
      padding-left: 3px !important;
      padding-right: 1px !important;
    }
    th.col-split-qty, th.col-split-rate, th.col-split-total {
      text-align: left !important;
      padding-left: 3px !important;
    }
    .col-split-sep {
      border-left: 1.5px solid #166534 !important;
    }
    th.col-split-sep {
      border-left: 1.5px solid #14532d !important;
    }
    .chalan-korton-section {
      margin: 0;
      border: 1.2px solid #166534;
      border-radius: 3px;
      overflow: hidden;
      background: #ffffff;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .korton-header-bar {
      display: block;
      width: 100%;
      background: #14532d !important;
      color: #ffffff !important;
      font-size: ${cfg.sectionTitleSize};
      font-weight: 800;
      text-align: center;
      padding: 2.5px 4px;
      line-height: 1.2;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    /* Strictly 6 items stacked neatly in vertical sidebar */
    .korton-list {
      display: flex;
      flex-direction: column;
      background: #ffffff;
    }
    .korton-list-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 2px;
      padding: ${cfg.deductCellPadding};
      border-bottom: 1px solid #bbf7d0;
      background: #ffffff;
      min-height: 19px;
    }
    .korton-list-item:nth-child(even) {
      background: #f8fdf9;
    }
    .korton-list-item:last-child {
      border-bottom: none;
    }
    .korton-item-label {
      font-size: ${cfg.deductLabelFontSize};
      font-weight: 700;
      color: #166534;
      line-height: 1.15;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .korton-item-val {
      font-size: ${cfg.deductValFontSize};
      font-weight: 800;
      color: #14532d;
      line-height: 1.15;
      white-space: nowrap;
      text-align: right;
      min-width: 14px;
    }
    .korton-total-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 2px;
      background: #14532d !important;
      color: #ffffff !important;
      padding: 2.6px 2.5px;
      font-weight: 800;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .korton-total-lbl {
      font-size: ${cfg.deductLabelFontSize};
      font-weight: 800;
      color: #ffffff !important;
      white-space: nowrap;
      line-height: 1.15;
    }
    .korton-total-val {
      font-size: ${cfg.deductValFontSize};
      font-weight: 800;
      color: #ffffff !important;
      white-space: nowrap;
      text-align: right;
      line-height: 1.15;
      letter-spacing: -0.2px;
    }
    .chalan-total-card {
      width: 100%;
      box-sizing: border-box;
      border: 1.2px solid #166534;
      border-radius: 3px;
      padding: ${cfg.calcBoxPadding};
      background: #f0fdf4 !important;
      display: flex;
      flex-direction: column;
      gap: 1px;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .total-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 6px;
      padding: 1px 4px;
      min-width: 0;
    }
    .total-row-subtotal {
      background: rgba(21, 128, 61, 0.08);
      border-radius: 2px;
      font-weight: 700;
    }
    .total-label {
      font-size: ${cfg.calcLabelFontSize};
      font-weight: 800;
      color: #166534;
      line-height: 1.18;
      flex: 1 1 auto;
      min-width: 0;
      white-space: normal;
      word-break: break-word;
    }
    .total-val {
      font-size: ${cfg.calcValFontSize};
      font-weight: 800;
      color: #14532d;
      white-space: nowrap;
      flex-shrink: 0;
      text-align: right;
    }
    .total-val-howlad {
      color: #b91c1c;
    }
    .total-val-briddhi {
      color: #6b21a8;
    }
    .total-divider {
      border-top: 1px solid #86efac;
      margin: 1.5px 0;
    }
    .grand-total-highlight {
      background: #14532d !important;
      color: #ffffff !important;
      border-radius: 3px;
      padding: 3px 6px;
      margin-top: 2px;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .grand-total-label {
      font-size: ${cfg.grandTotalLabelSize};
      font-weight: 900;
      color: #ffffff !important;
      white-space: nowrap;
    }
    .grand-total-val {
      font-size: ${cfg.grandTotalFontSize};
      font-weight: 900;
      color: #ffffff !important;
      white-space: nowrap;
      flex-shrink: 0;
      text-align: right;
    }
    .chalan-signatures {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      margin-top: ${cfg.signatureMarginTop};
      padding-top: 2px;
      page-break-inside: avoid;
      break-inside: avoid;
      width: 100%;
    }
    .chalan-sig-box {
      text-align: center;
      width: 44%;
    }
    .chalan-sig-line {
      border-top: 1px dashed #166534;
      margin-bottom: 2px;
    }
    .chalan-sig-label {
      font-size: ${cfg.signatureFontSize};
      font-weight: 700;
      color: #166534;
    }
    .chalan-footer-info {
      margin-top: ${cfg.footerMarginTop};
      padding-top: 2px;
      border-top: 1px dotted #86efac;
      display: flex;
      flex-direction: column;
      gap: 1px;
    }
    .footer-info-line {
      display: flex;
      justify-content: flex-start;
      align-items: baseline;
      gap: 4px;
      font-size: ${cfg.footerFontSize};
      line-height: 1.2;
    }
    .footer-lbl {
      color: #166534;
      font-weight: 600;
      white-space: nowrap;
    }
    .footer-val {
      color: #14532d;
      font-weight: 700;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .chalan-print-footer {
      width: 100%;
      box-sizing: border-box;
      text-align: center;
      margin-top: 2px;
      padding-top: 1.5px;
      border-top: 1px dashed #cbd5e1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 0;
      flex-shrink: 0;
      position: relative;
      top: -3px;
      z-index: 2;
    }
    .chalan-footer-line {
      font-size: ${cfg.footerFontSize};
      font-weight: 700;
      color: #334155;
      line-height: 1.28;
      text-align: center;
      margin: 0;
      width: 100%;
      white-space: normal;
      word-break: break-word;
    }
    .chalan-footer-branding {
      font-size: ${cfg.footerBrandingSize};
      font-weight: 800;
      letter-spacing: 0.3px;
      color: #1e293b;
      position: relative;
      top: -2px;
    }
    .chalan-bottom-section.intermediate {
      margin-top: auto;
      padding: 3px 0 1px 0;
      border-top: 1px dashed #86efac;
    }
    .chalan-intermediate-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 2.5px 5px;
      background: #f0fdf4;
      border: 1px solid #86efac;
      border-radius: 3px;
    }
    .intermediate-text {
      font-size: 9px;
      font-weight: 700;
      color: #166534;
    }
    .intermediate-pill {
      font-size: 8.5px;
      font-weight: 700;
      color: #ffffff;
      background: #15803d;
      padding: 1px 5px;
      border-radius: 2px;
    }
    /* Copy-specific 60% / 40% proportional typography & spacing */
    ${buildCopyVariantScopedCss('.chalan-copy.copy-supplier', cfg.supplier, '')}
    ${buildCopyVariantScopedCss('.chalan-copy.copy-shop', cfg.shop, '')}
    @media print {
      .no-print {
        display: none !important;
      }
    }
    .chalan-screen-toolbar {
      position: sticky;
      top: 0;
      z-index: 9999;
      background: #f8fafc;
      border-bottom: 1.5px solid #cbd5e1;
      padding: 10px 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      margin-bottom: 10px;
    }
    .chalan-tool-btn {
      font-family: inherit;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 7px 16px;
      font-size: 13.5px;
      font-weight: 700;
      border-radius: 6px;
      cursor: pointer;
      border: none;
      transition: all 0.15s ease;
    }
    .chalan-tool-btn-primary {
      background: #15803d;
      color: #ffffff;
    }
    .chalan-tool-btn-primary:hover {
      background: #166534;
    }
    .chalan-tool-btn-close {
      background: #e2e8f0;
      color: #334155;
    }
    .chalan-tool-btn-close:hover {
      background: #cbd5e1;
    }
  </style>
</head>
<body>
  <div class="chalan-screen-toolbar no-print print:hidden!">
    <div style="display: flex; align-items: center; gap: 10px;">
      <button type="button" class="chalan-tool-btn chalan-tool-btn-primary" onclick="window.print()">
        ${icon('printer')} চালান প্রিন্ট করুন (A4 পেজে ২ কপি)
      </button>
      <span style="font-size: 12.5px; font-weight: 700; color: #166534; background: #eefdf2; border: 1px solid #86efac; padding: 4px 10px; border-radius: 4px;">
        পৃষ্ঠা সংখ্যা: <strong>${toBengaliNumber(totalPages)}</strong> | সাইজ: A4 Portrait
      </span>
    </div>
    <button type="button" class="chalan-tool-btn chalan-tool-btn-close" onclick="window.close()">
      ${icon('x')} উইন্ডো বন্ধ করুন
    </button>
  </div>
  ${pagesHtml}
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

let isInitializingPrint = false;

export function showChalanPrintErrorMessage(msg: string): void {
  const errorBanner = document.getElementById('chalan-print-error-banner');
  if (errorBanner) {
    errorBanner.textContent = msg;
    errorBanner.style.display = 'block';
    errorBanner.scrollIntoView({ behavior: 'auto', block: 'nearest' });
    setTimeout(() => {
      if (errorBanner) {
        errorBanner.style.display = 'none';
      }
    }, 8000);
  }
  try {
    toast.warning(msg);
  } catch (e) {}
}

export function handleChalanPrint(e?: Event): void {
  if (pendingChalanPrintSync?.timer) {
    clearTimeout(pendingChalanPrintSync.timer);
    pendingChalanPrintSync = null;
  }
  if (e) {
    if (typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
    if (typeof e.stopPropagation === 'function') {
      e.stopPropagation();
    }
  }

  if (!storageService.canPerformAction('chalan', 'print')) {
    toast.warning('আপনার অ্যাকাউন্টে চালান প্রিন্ট করার অনুমতি নেই।');
    return;
  }

  // Attempt synchronous window.open immediately on user click gesture
  let printWin: Window | null = null;
  try {
    printWin = window.open('', '_blank');
  } catch (wErr) {
    console.warn('[CHALAN PRINT] window.open blocked or not supported:', wErr);
    printWin = null;
  }

  if (isInitializingPrint) {
    if (printWin && !printWin.closed) {
      try { printWin.close(); } catch (cErr) {}
    }
    return;
  }
  isInitializingPrint = true;

  const btnCta = document.getElementById('btn-print-chalan-cta') as HTMLButtonElement | null;
  const btnSheet = document.getElementById('btn-print-chalan') as HTMLButtonElement | null;
  const origBtnCtaText = btnCta ? btnCta.textContent : '';
  const origBtnSheetText = btnSheet ? btnSheet.textContent : '';

  if (btnCta) {
    btnCta.disabled = true;
    btnCta.textContent = 'প্রস্তুত হচ্ছে...';
  }
  if (btnSheet) {
    btnSheet.disabled = true;
    btnSheet.textContent = 'প্রস্তুত হচ্ছে...';
  }

  try {
    const kachis = storageService
      .getKachis()
      .filter((k) => !k.isVoided && storageService.canAccessKachiForCurrentUser(k));
    const selectedKachiId =
      storageService.getSelectedChalanKachiId() || (kachis.length > 0 ? kachis[0].id : undefined);
    if (!selectedKachiId) {
      showChalanPrintErrorMessage('কোনো অনুমোদিত কাঁচি পাওয়া যায়নি');
      if (printWin && !printWin.closed) try { printWin.close(); } catch (cErr) {}
      if (btnCta) {
        btnCta.disabled = false;
        if (origBtnCtaText) btnCta.textContent = origBtnCtaText;
      }
      if (btnSheet) {
        btnSheet.disabled = false;
        if (origBtnSheetText) btnSheet.textContent = origBtnSheetText;
      }
      isInitializingPrint = false;
      return;
    }
    const kachi = storageService.findKachiById(selectedKachiId);
    if (!kachi || !storageService.canAccessKachiForCurrentUser(kachi)) {
      showChalanPrintErrorMessage('অননুমোদিত: অন্য স্টাফের চালান প্রিন্ট করা যাবে না');
      if (printWin && !printWin.closed) try { printWin.close(); } catch (cErr) {}
      if (btnCta) {
        btnCta.disabled = false;
        if (origBtnCtaText) btnCta.textContent = origBtnCtaText;
      }
      if (btnSheet) {
        btnSheet.disabled = false;
        if (origBtnSheetText) btnSheet.textContent = origBtnSheetText;
      }
      isInitializingPrint = false;
      return;
    }

    const liveDeductions: ChalanDeductions = storageService.getChalanDeductions(kachi.id);
    const pctInput = document.getElementById('deduct-commission-percent-input') as HTMLInputElement | null;
    if (pctInput && pctInput.value !== undefined && pctInput.value !== '') {
      liveDeductions.commissionPercent = pctInput.value;
    }
    CHALAN_EXPENSE_FIELDS.forEach(({ key }) => {
      const input = document.getElementById(`deduct-${key}-input`) as HTMLInputElement | null;
      if (input && input.value !== undefined && input.value !== '') {
        const parsed = Number(parseBengaliOrEnglishNumber(input.value)) || 0;
        liveDeductions[key] = parsed > 0 ? parsed : '';
      }
    });
    const briddhiInput = document.getElementById('deduct-briddhi-input') as HTMLInputElement | null;
    if (briddhiInput && briddhiInput.value !== undefined) {
      const parsed = Number(parseBengaliOrEnglishNumber(briddhiInput.value)) || 0;
      liveDeductions.briddhi = parsed > 0 ? parsed : '';
    }
    const howladInput = document.getElementById('deduct-howlad-input') as HTMLInputElement | null;
    if (howladInput && howladInput.value !== undefined) {
      const parsed = Number(parseBengaliOrEnglishNumber(howladInput.value)) || 0;
      liveDeductions.howlad = parsed > 0 ? parsed : '';
    }
    storageService.saveChalanDeductions(kachi.id, liveDeductions);

    const workingRows = storageService.getChalanWorkingRows(kachi.id);
    const activeRows = workingRows;
    let totalBira = 0;
    let ponnoMulya = 0;

    activeRows.forEach((r) => {
      const q = Number(parseBengaliOrEnglishNumber(r.quantity)) || 0;
      const rate = Number(parseBengaliOrEnglishNumber(r.rate)) || 0;
      totalBira += q;
      ponnoMulya += q * rate;
    });

    const rawPct = liveDeductions.commissionPercent !== undefined && liveDeductions.commissionPercent !== ''
      ? Number(parseBengaliOrEnglishNumber(liveDeductions.commissionPercent))
      : 12;
    const pct = !isNaN(rawPct) && rawPct >= 0 ? rawPct : 12;
    const commission = calculateChalanCommission(ponnoMulya, pct);
    const totalDeductions = calculateTotalChalanDeductions(commission, liveDeductions);
    const afterKorton = calculateChalanAfterKorton(ponnoMulya, totalDeductions);
    const numBriddhi = Number(parseBengaliOrEnglishNumber(liveDeductions.briddhi)) || 0;
    const withBriddhi = calculateChalanWithBriddhi(afterKorton, numBriddhi);
    const numHowlad = Number(parseBengaliOrEnglishNumber(liveDeductions.howlad)) || 0;
    const sorbomot = calculateChalanGrandTotal(ponnoMulya, totalDeductions, numBriddhi, numHowlad);

    // 1. Render dual copies into in-page DOM for guaranteed fallback
    renderChalanPrintCopies(
      kachi,
      ponnoMulya,
      commission,
      liveDeductions,
      totalDeductions,
      sorbomot,
      totalBira,
      afterKorton,
      withBriddhi
    );

    // 2. Build complete standalone HTML
    const formattedDate = getFormattedBengaliDate();
    const formattedTime = getFormattedBengaliTime();
    const chalanNo = storageService.getOrCreateChalanNumber(kachi.id);

    const standaloneData: StandaloneChalanData = {
      kachi,
      activeRows,
      deductions: liveDeductions,
      ponnoMulya,
      commission,
      totalDeductions,
      afterKorton,
      withBriddhi,
      sorbomot,
      totalBira,
      chalanNo,
      formattedDate,
      formattedTime,
    };

    const standaloneHtml = buildStandaloneChalanHtml(standaloneData);

    // 3. If popup window opened, write standalone HTML
    let printedInPopup = false;
    if (printWin && !printWin.closed) {
      try {
        printWin.document.open();
        printWin.document.write(standaloneHtml);
        printWin.document.close();
        printWin.focus();
        printedInPopup = true;
      } catch (winWriteErr) {
        console.warn('[CHALAN PRINT] Popup write failed, falling back to in-page:', winWriteErr);
        printedInPopup = false;
      }
    }

    // 4. Fallback: If popup was blocked or write failed, print in-page
    if (!printedInPopup) {
      document.body.classList.remove('is-printing-kotiyan', 'is-printing-pos-memo');
      document.body.classList.add('is-printing-chalan');

      setTimeout(() => {
        const cleanup = () => {
          document.body.classList.remove('is-printing-chalan');
          window.removeEventListener('afterprint', cleanup);
        };
        window.addEventListener('afterprint', cleanup);

        try {
          window.focus();
          window.print();
        } catch (printErr) {
          console.error('[CHALAN PRINT] in-page print error:', printErr);
        } finally {
          setTimeout(cleanup, 2500);
        }
      }, 120);
    }

    // 5. Instantly restore buttons
    setTimeout(() => {
      if (btnCta) {
        btnCta.disabled = false;
        if (origBtnCtaText) btnCta.textContent = origBtnCtaText;
      }
      if (btnSheet) {
        btnSheet.disabled = false;
        if (origBtnSheetText) btnSheet.textContent = origBtnSheetText;
      }
      isInitializingPrint = false;
    }, 600);

  } catch (err) {
    console.error('[CHALAN PRINT] FAILED', err);
    if (printWin && !printWin.closed) try { printWin.close(); } catch (cErr) {}
    showChalanPrintErrorMessage('চালান প্রিন্টে সমস্যা হয়েছে: ' + (err instanceof Error ? err.message : String(err)));
    if (btnCta) {
      btnCta.disabled = false;
      if (origBtnCtaText) btnCta.textContent = origBtnCtaText;
    }
    if (btnSheet) {
      btnSheet.disabled = false;
      if (origBtnSheetText) btnSheet.textContent = origBtnSheetText;
    }
    isInitializingPrint = false;
  }
}

export { handleChalanPrint as printChalan };

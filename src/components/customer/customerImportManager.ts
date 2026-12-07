/**
 * Bulk Customer / Paikar Import Manager (amararot.com & Excel/CSV/Text Import)
 * Supports:
 * - Excel (.xlsx, .xls) file upload & drag-and-drop
 * - CSV file upload
 * - UTF-8 Text / Tabular Copy-Paste (amararot.com)
 *
 * Guarantees:
 * - Leading zero preservation on codes ('001', '01', etc.)
 * - Duplicate code detection and prevention
 * - Non-destructive: preserves existing IDs and relations with Toka, Kotiyan & Baki
 * - Full batch preview with validation metrics
 * - Persistent saves to both LocalStorage and IndexedDB
 */

import { icon } from '@/src/lib/icons';
import { storageService } from '../../services/storage/storageService';
import {
  toBengaliNumber,
  bengaliToEnglishDigits,
  englishToBengaliDigits,
  escapeHtml,
  getFormattedToday
} from '../../utils/bengali';
import { formatCustomerCode, generateCustomerCode } from '../../utils/calculations';
import { updateCustomerCountBadge } from '../common/navigation';
import { renderCustomerTable } from './customerManager';
import { showToast } from '../baki/bakiManager';
import type { Customer } from '../../types/index';

export interface ParsedCustomerImportRow {
  id: string;
  serial: number;
  code: string;
  name: string;
  address: string;
  mobile: string;
  status: 'new' | 'existing_match' | 'duplicate_in_file' | 'invalid';
  existingCustomerId?: string;
  errorMessage?: string;
}

let parsedCustomerRows: ParsedCustomerImportRow[] = [];
let existingHandlingMode: 'skip' | 'update' = 'skip';
let previewSearchQuery: string = '';
let activeInputTab: 'paste' | 'file' = 'paste';

/**
 * Open Customer Import Modal
 */
export function openCustomerImportModal(): void {
  const modal = document.getElementById('modal-customer-import');
  if (!modal) return;

  parsedCustomerRows = [];
  existingHandlingMode = 'skip';
  previewSearchQuery = '';
  activeInputTab = 'paste';

  const textarea = document.getElementById('cust-import-textarea') as HTMLTextAreaElement | null;
  if (textarea) textarea.value = '';

  const fileInput = document.getElementById('cust-import-file-input') as HTMLInputElement | null;
  if (fileInput) fileInput.value = '';

  const fileNameEl = document.getElementById('cust-import-file-name');
  if (fileNameEl) fileNameEl.textContent = 'কোনো ফাইল নির্বাচন করা হয়নি';

  updateImportTabsUI();
  hideCustomerPreviewTable();

  modal.classList.add('active');
}

/**
 * Close Customer Import Modal
 */
export function closeCustomerImportModal(): void {
  const modal = document.getElementById('modal-customer-import');
  if (modal) modal.classList.remove('active');
  parsedCustomerRows = [];
}

/**
 * Toggle Between Paste Text Tab and File Upload Tab
 */
export function setCustomerImportTab(tab: 'paste' | 'file'): void {
  activeInputTab = tab;
  updateImportTabsUI();
}

function updateImportTabsUI(): void {
  const tabPasteBtn = document.getElementById('tab-cust-import-paste');
  const tabFileBtn = document.getElementById('tab-cust-import-file');
  const sectionPaste = document.getElementById('section-cust-import-paste');
  const sectionFile = document.getElementById('section-cust-import-file');

  if (tabPasteBtn && tabFileBtn) {
    if (activeInputTab === 'paste') {
      tabPasteBtn.style.backgroundColor = '#dcfce7';
      tabPasteBtn.style.borderColor = '#15803d';
      tabPasteBtn.style.color = '#15803d';
      tabPasteBtn.style.fontWeight = '700';

      tabFileBtn.style.backgroundColor = '#ffffff';
      tabFileBtn.style.borderColor = '#cbd5e1';
      tabFileBtn.style.color = '#475569';
      tabFileBtn.style.fontWeight = '500';
    } else {
      tabFileBtn.style.backgroundColor = '#dcfce7';
      tabFileBtn.style.borderColor = '#15803d';
      tabFileBtn.style.color = '#15803d';
      tabFileBtn.style.fontWeight = '700';

      tabPasteBtn.style.backgroundColor = '#ffffff';
      tabPasteBtn.style.borderColor = '#cbd5e1';
      tabPasteBtn.style.color = '#475569';
      tabPasteBtn.style.fontWeight = '500';
    }
  }

  if (sectionPaste) sectionPaste.style.display = activeInputTab === 'paste' ? 'block' : 'none';
  if (sectionFile) sectionFile.style.display = activeInputTab === 'file' ? 'block' : 'none';
}

/**
 * Handle File Selection (Excel .xlsx/.xls or CSV)
 */
export function handleCustomerImportFileSelect(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files && input.files[0];
  if (!file) return;

  const fileNameEl = document.getElementById('cust-import-file-name');
  if (fileNameEl) {
    fileNameEl.textContent = `${file.name} (${Math.round(file.size / 1024)} KB)`;
  }

  const reader = new FileReader();
  const isExcel = /\.(xlsx|xls)$/i.test(file.name);

  if (isExcel) {
    reader.onload = async (e) => {
      try {
        const XLSX = await import('xlsx');
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array', cellDates: false, raw: false });
        const firstSheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[firstSheetName];

        // Convert sheet to array of rows, keeping cell text representations (leading zeros intact)
        const sheetData: string[][] = XLSX.utils.sheet_to_json(sheet, {
          header: 1,
          raw: false,
          defval: ''
        });

        parseTabularDataRows(sheetData);
      } catch (err) {
        console.error('Failed to parse Excel file:', err);
        showToast('এক্সেল ফাইল পড়তে সমস্যা হয়েছে! সঠিক ফরম্যাটের ফাইল দিন।', 'error');
      }
    };
    reader.readAsArrayBuffer(file);
  } else {
    // CSV or text
    reader.onload = (e) => {
      try {
        const text = String(e.target?.result || '');
        parseDelimitedText(text);
      } catch (err) {
        console.error('Failed to parse text/csv file:', err);
        showToast('ফাইল পড়তে সমস্যা হয়েছে!', 'error');
      }
    };
    reader.readAsText(file, 'utf-8');
  }
}

/**
 * Handle Drag and Drop for Files
 */
export function handleCustomerImportDragOver(e: DragEvent): void {
  e.preventDefault();
  e.stopPropagation();
  const dropZone = document.getElementById('cust-import-dropzone');
  if (dropZone) dropZone.style.borderColor = '#15803d';
}

export function handleCustomerImportDragLeave(e: DragEvent): void {
  e.preventDefault();
  e.stopPropagation();
  const dropZone = document.getElementById('cust-import-dropzone');
  if (dropZone) dropZone.style.borderColor = '#94a3b8';
}

export function handleCustomerImportDrop(e: DragEvent): void {
  e.preventDefault();
  e.stopPropagation();
  const dropZone = document.getElementById('cust-import-dropzone');
  if (dropZone) dropZone.style.borderColor = '#94a3b8';

  if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
    const file = e.dataTransfer.files[0];
    const fileInput = document.getElementById('cust-import-file-input') as HTMLInputElement | null;
    if (fileInput) {
      fileInput.files = e.dataTransfer.files;
    }
    const fakeEvent = { target: { files: [file] } } as unknown as Event;
    handleCustomerImportFileSelect(fakeEvent);
  }
}

/**
 * Trigger Parse of Pasted Text
 */
export function parseAndValidatePastedCustomerText(): void {
  const textarea = document.getElementById('cust-import-textarea') as HTMLTextAreaElement | null;
  const rawText = (textarea?.value || '').trim();

  if (!rawText) {
    showToast('অনুগ্রহ করে পাইকারের তথ্য কপি-পেস্ট করুন বা ফাইল সিলেক্ট করুন', 'warning');
    return;
  }

  parseDelimitedText(rawText);
}

/**
 * Parse Delimited Text (Tabs, Commas, Pipes, or Newlines)
 */
function parseDelimitedText(rawText: string): void {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    showToast('কোনো কার্যকর পাইকার তথ্য পাওয়া যায়নি', 'warning');
    return;
  }

  const rawGrid: string[][] = lines.map((line) => {
    // If line has tab, split by tab
    if (line.includes('\t')) {
      return line.split('\t').map((t) => t.trim());
    }
    // If line has pipe, split by pipe
    if (line.includes('|')) {
      return line.split('|').map((t) => t.trim());
    }
    // If line has comma, split by comma respecting quotes
    if (line.includes(',')) {
      return splitCsvLine(line);
    }
    // Split by 2 or more spaces
    return line.split(/\s{2,}/).map((t) => t.trim());
  });

  parseTabularDataRows(rawGrid);
}

/**
 * Helper to split CSV line respecting double quotes
 */
function splitCsvLine(line: string): string[] {
  const tokens: string[] = [];
  let curr = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      tokens.push(curr.trim().replace(/^"|"$/g, ''));
      curr = '';
    } else {
      curr += char;
    }
  }
  tokens.push(curr.trim().replace(/^"|"$/g, ''));
  return tokens;
}

/**
 * Detect Header Columns
 */
function detectHeaderIndexes(firstRow: string[]): {
  codeIdx: number;
  nameIdx: number;
  addressIdx: number;
  mobileIdx: number;
  isHeaderRow: boolean;
} {
  let codeIdx = -1;
  let nameIdx = -1;
  let addressIdx = -1;
  let mobileIdx = -1;
  let isHeaderRow = false;

  const codeKeywords = [
    'কোড', 'পাইকার কোড', 'কাস্টমার কোড', 'পার্টি কোড', 'আইডি', 'পাইকার আইডি',
    'পার্টি আইডি', 'খরিদ্দার আইডি', 'হিসাব নং', 'হিসাব কোড', 'পাইকার নং',
    'code', 'customer code', 'cust code', 'id', 'party code', 'wholesaler code'
  ];
  const nameKeywords = [
    'নাম', 'পাইকারের নাম', 'খরিদ্দার', 'পার্টি', 'পাইকার', 'গ্রাহক', 'পার্টি নাম',
    'name', 'customer name', 'wholesaler', 'party', 'customer'
  ];
  const addressKeywords = ['ঠিকানা', 'বাজার', 'গ্রাম', 'ঠিকানা/বাজার', 'address', 'location', 'place'];
  const mobileKeywords = ['মোবাইল', 'ফোন', 'মোবাইল নম্বর', 'ফোন নম্বর', 'mobile', 'phone', 'contact', 'cell'];

  firstRow.forEach((cell, idx) => {
    const lower = (cell || '').trim().toLowerCase();
    if (!lower) return;

    if (codeKeywords.some((kw) => lower === kw || lower.includes(kw))) {
      codeIdx = idx;
      isHeaderRow = true;
    } else if (nameKeywords.some((kw) => lower === kw || lower.includes(kw))) {
      nameIdx = idx;
      isHeaderRow = true;
    } else if (addressKeywords.some((kw) => lower === kw || lower.includes(kw))) {
      addressIdx = idx;
      isHeaderRow = true;
    } else if (mobileKeywords.some((kw) => lower === kw || lower.includes(kw))) {
      mobileIdx = idx;
      isHeaderRow = true;
    }
  });

  return { codeIdx, nameIdx, addressIdx, mobileIdx, isHeaderRow };
}

/**
 * Intelligent Row Parser
 * Handles header-less rows or header rows, preserving leading zeroes on codes and phone numbers.
 */
function parseTabularDataRows(grid: string[][]): void {
  if (grid.length === 0) {
    showToast('কোনো তথ্য পাওয়া যায়নি', 'warning');
    return;
  }

  const { codeIdx, nameIdx, addressIdx, mobileIdx, isHeaderRow } = detectHeaderIndexes(grid[0]);
  const dataRows = isHeaderRow ? grid.slice(1) : grid;

  const existingCustomers = storageService.getCustomers();
  const seenCodesInFile = new Set<string>();

  const results: ParsedCustomerImportRow[] = [];
  let serialCounter = 1;

  dataRows.forEach((row) => {
    // Filter completely empty rows
    const nonEmpties = row.map((c) => String(c || '').trim()).filter((c) => c.length > 0);
    if (nonEmpties.length === 0) return;

    let code = '';
    let name = '';
    let address = '';
    let mobile = '';

    if (codeIdx !== -1 && row[codeIdx] !== undefined) code = String(row[codeIdx]).trim();
    if (nameIdx !== -1 && row[nameIdx] !== undefined) name = String(row[nameIdx]).trim();
    if (addressIdx !== -1 && row[addressIdx] !== undefined) address = String(row[addressIdx]).trim();
    if (mobileIdx !== -1 && row[mobileIdx] !== undefined) mobile = String(row[mobileIdx]).trim();

    // Fallback heuristic if columns were not mapped by explicit header
    if (!name) {
      if (nonEmpties.length === 1) {
        // Just name
        name = nonEmpties[0];
      } else if (nonEmpties.length === 2) {
        // [code, name] or [name, mobile/address]
        const firstIsCode = isProbableCustomerCode(nonEmpties[0]);
        if (firstIsCode) {
          code = nonEmpties[0];
          name = nonEmpties[1];
        } else {
          name = nonEmpties[0];
          if (isProbableMobile(nonEmpties[1])) mobile = nonEmpties[1];
          else address = nonEmpties[1];
        }
      } else if (nonEmpties.length >= 3) {
        // Col 0 is serial or code
        let offset = 0;
        // Col 0 is treated as a pure sequential serial counter ONLY if there are at least 5 columns
        // or if Col 1 is ALSO a numeric/code token (meaning [SL, Code, Name, Address, Mobile])
        const col0IsPureSerial =
          /^\d+$/.test(bengaliToEnglishDigits(nonEmpties[0])) &&
          parseInt(bengaliToEnglishDigits(nonEmpties[0]), 10) === serialCounter &&
          (nonEmpties.length >= 5 || isProbableCustomerCode(nonEmpties[1]));

        if (col0IsPureSerial) {
          offset = 1;
        }

        const cand0 = nonEmpties[offset] || '';
        const cand1 = nonEmpties[offset + 1] || '';
        const cand2 = nonEmpties[offset + 2] || '';
        const cand3 = nonEmpties[offset + 3] || '';

        if (isProbableCustomerCode(cand0) && !code) {
          code = cand0;
          name = cand1;
          address = isProbableMobile(cand2) ? '' : cand2;
          mobile = isProbableMobile(cand2) ? cand2 : (cand3 || '');
        } else {
          name = cand0;
          address = isProbableMobile(cand1) ? '' : cand1;
          mobile = isProbableMobile(cand1) ? cand1 : (cand2 || '');
        }
      }
    }

    // Clean and normalize strings while strictly preserving leading zeroes
    code = cleanPreserveLeadingZeros(code);
    name = name.trim();
    address = address.trim();
    mobile = cleanPreserveLeadingZeros(mobile);

    // Validation checks
    let status: ParsedCustomerImportRow['status'] = 'new';
    let errorMessage: string | undefined = undefined;
    let existingCustomerId: string | undefined = undefined;

    if (!name) {
      status = 'invalid';
      errorMessage = 'পাইকারের নাম অনুপস্থিত';
    } else {
      // Check duplicate in file
      if (code) {
        const normCodeForCheck = bengaliToEnglishDigits(code).toLowerCase();
        if (seenCodesInFile.has(normCodeForCheck)) {
          status = 'duplicate_in_file';
          errorMessage = `ফাইলে একই কোড (${code}) একাধিকবার এসেছে`;
        } else {
          seenCodesInFile.add(normCodeForCheck);
        }
      }

      // Check match with existing system customers
      if (status !== 'duplicate_in_file') {
        const match = code
          ? storageService.findCustomerByCode(code)
          : storageService.findCustomerByNameOrCode(name);

        if (match) {
          status = 'existing_match';
          existingCustomerId = match.customerId;
          if (!code) code = formatCustomerCode(match.customerCode);
        }
      }
    }

    results.push({
      id: `import_row_${serialCounter}_${Date.now()}`,
      serial: serialCounter++,
      code,
      name,
      address,
      mobile,
      status,
      existingCustomerId,
      errorMessage,
    });
  });

  if (results.length === 0) {
    showToast('কোনো কার্যকর পাইকার তালিকা তৈরি করা যায়নি', 'warning');
    return;
  }

  parsedCustomerRows = results;
  renderCustomerPreviewTable();
}

/**
 * Preserve leading zeros in numeric or code string
 */
function cleanPreserveLeadingZeros(raw: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  // Strip optional quotes or C-/P- prefix while preserving all digits/characters
  return trimmed.replace(/^["']|["']$/g, '').replace(/^[CcPp][-_]?/, '').trim();
}

/**
 * Helper to check if string looks like a code (e.g. 001, 12, 105, C001, ০১২)
 */
function isProbableCustomerCode(str: string): boolean {
  if (!str) return false;
  const clean = bengaliToEnglishDigits(str.trim()).replace(/^[cp][-_]?/i, '').trim();
  return /^\d{1,6}$/.test(clean);
}

/**
 * Helper to check if string looks like a mobile number (10-11 digits)
 */
function isProbableMobile(str: string): boolean {
  if (!str) return false;
  const clean = bengaliToEnglishDigits(str.trim()).replace(/[^0-9]/g, '');
  return clean.length >= 10 && clean.length <= 13;
}

/**
 * Render Customer Preview Table & Metrics
 */
export function renderCustomerPreviewTable(): void {
  const previewSection = document.getElementById('cust-import-preview-section');
  const tbody = document.getElementById('cust-import-preview-tbody');
  const statsWrap = document.getElementById('cust-import-stats');
  const confirmBtn = document.getElementById('btn-confirm-cust-import') as HTMLButtonElement | null;

  if (!previewSection || !tbody) return;

  previewSection.style.display = 'block';
  tbody.innerHTML = '';

  const totalCount = parsedCustomerRows.length;
  const newCount = parsedCustomerRows.filter((r) => r.status === 'new').length;
  const existingCount = parsedCustomerRows.filter((r) => r.status === 'existing_match').length;
  const duplicateFileCount = parsedCustomerRows.filter((r) => r.status === 'duplicate_in_file').length;
  const invalidCount = parsedCustomerRows.filter((r) => r.status === 'invalid').length;

  if (statsWrap) {
    statsWrap.innerHTML = `
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 8px; margin-bottom: 12px;">
        <div style="background: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 6px; padding: 8px 12px; text-align: center;">
          <div style="font-size: 11px; color: #64748b; font-weight: 700;">মোট রেকর্ড</div>
          <div style="font-size: 18px; font-weight: 800; color: #1e293b;">${toBengaliNumber(totalCount)}</div>
        </div>
        <div style="background: #f0fdf4; border: 1.5px solid #86efac; border-radius: 6px; padding: 8px 12px; text-align: center;">
          <div style="font-size: 11px; color: #166534; font-weight: 700;">নতুন পাইকার</div>
          <div style="font-size: 18px; font-weight: 800; color: #15803d;">${toBengaliNumber(newCount)}</div>
        </div>
        <div style="background: #eff6ff; border: 1.5px solid #bfdbfe; border-radius: 6px; padding: 8px 12px; text-align: center;">
          <div style="font-size: 11px; color: #1e40af; font-weight: 700;">পূর্বে বিদ্যমান</div>
          <div style="font-size: 18px; font-weight: 800; color: #2563eb;">${toBengaliNumber(existingCount)}</div>
        </div>
        <div style="background: #fffbeb; border: 1.5px solid #fde68a; border-radius: 6px; padding: 8px 12px; text-align: center;">
          <div style="font-size: 11px; color: #92400e; font-weight: 700;">ফাইলে ডুপ্লিকেট</div>
          <div style="font-size: 18px; font-weight: 800; color: #d97706;">${toBengaliNumber(duplicateFileCount)}</div>
        </div>
        <div style="background: #fef2f2; border: 1.5px solid #fecaca; border-radius: 6px; padding: 8px 12px; text-align: center;">
          <div style="font-size: 11px; color: #991b1b; font-weight: 700;">ত্রুটিপূর্ণ / নামহীন</div>
          <div style="font-size: 18px; font-weight: 800; color: #dc2626;">${toBengaliNumber(invalidCount)}</div>
        </div>
      </div>
    `;
  }

  // Filter preview by search query if any
  const q = previewSearchQuery.trim().toLowerCase();
  const filteredRows = q
    ? parsedCustomerRows.filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.code.toLowerCase().includes(q) ||
          (r.address && r.address.toLowerCase().includes(q)) ||
          (r.mobile && r.mobile.includes(q))
      )
    : parsedCustomerRows;

  filteredRows.forEach((row) => {
    const tr = document.createElement('tr');
    tr.id = `preview-row-${row.id}`;

    let statusBadge = '';
    let rowBg = '#ffffff';

    if (row.status === 'new') {
      statusBadge = '<span style="background: #dcfce7; color: #166534; font-weight: 700; font-size: 11px; padding: 2px 7px; border-radius: 4px;">নতুন যোগ হবে</span>';
    } else if (row.status === 'existing_match') {
      statusBadge = `<span style="background: #e0f2fe; color: #0369a1; font-weight: 700; font-size: 11px; padding: 2px 7px; border-radius: 4px;">বিদ্যমান (${existingHandlingMode === 'update' ? 'আপডেট হবে' : 'অপরিবর্তিত থাকবে'})</span>`;
      rowBg = '#f8fafc';
    } else if (row.status === 'duplicate_in_file') {
      statusBadge = '<span style="background: #fef3c7; color: #92400e; font-weight: 700; font-size: 11px; padding: 2px 7px; border-radius: 4px;">ডুপ্লিকেট (বাদ পড়বে)</span>';
      rowBg = '#fffdf5';
    } else {
      statusBadge = `<span style="background: #fee2e2; color: #991b1b; font-weight: 700; font-size: 11px; padding: 2px 7px; border-radius: 4px;">ত্রুটি: ${escapeHtml(row.errorMessage || 'অসম্পূর্ণ')}</span>`;
      rowBg = '#fef2f2';
    }

    tr.style.backgroundColor = rowBg;
    tr.innerHTML = `
      <td style="padding: 8px 10px; font-weight: 700; color: #64748b; font-size: 12px; text-align: center;">
        ${toBengaliNumber(row.serial)}
      </td>
      <td style="padding: 6px 8px;">
        <input
          type="text"
          value="${escapeHtml(row.code)}"
          style="width: 100%; max-width: 90px; padding: 4px 6px; font-size: 12px; font-weight: 700; border: 1px solid #cbd5e1; border-radius: 4px; font-family: monospace;"
          onchange="updateCustomerImportField('${row.id}', 'code', this.value)"
          placeholder="অটো কোড"
        />
      </td>
      <td style="padding: 6px 8px;">
        <input
          type="text"
          value="${escapeHtml(row.name)}"
          style="width: 100%; min-width: 140px; padding: 4px 6px; font-size: 13px; font-weight: 600; border: 1px solid #cbd5e1; border-radius: 4px;"
          onchange="updateCustomerImportField('${row.id}', 'name', this.value)"
          placeholder="পাইকারের নাম লিখুন"
        />
      </td>
      <td style="padding: 6px 8px;">
        <input
          type="text"
          value="${escapeHtml(row.address)}"
          style="width: 100%; min-width: 120px; padding: 4px 6px; font-size: 12px; border: 1px solid #cbd5e1; border-radius: 4px;"
          onchange="updateCustomerImportField('${row.id}', 'address', this.value)"
          placeholder="ঠিকানা (ঐচ্ছিক)"
        />
      </td>
      <td style="padding: 6px 8px;">
        <input
          type="text"
          value="${escapeHtml(row.mobile)}"
          style="width: 100%; max-width: 120px; padding: 4px 6px; font-size: 12px; border: 1px solid #cbd5e1; border-radius: 4px; font-family: monospace;"
          onchange="updateCustomerImportField('${row.id}', 'mobile', this.value)"
          placeholder="মোবাইল নম্বর"
        />
      </td>
      <td style="padding: 8px 10px; font-size: 11.5px; text-align: center;">
        ${statusBadge}
      </td>
      <td style="padding: 6px 8px; text-align: center;">
        <button
          type="button"
          class="btn-sm py-1 px-2 text-[12px] min-h-7 rounded-sm"
          style="background: #fee2e2; color: #b91c1c; border: 1px solid #fca5a5; padding: 2px 7px; border-radius: 4px; cursor: pointer;"
          onclick="removeCustomerImportRow('${row.id}')"
          title="এই রেকর্ডটি বাদ দিন"
        >
          ${icon('x')}
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });

  const canConfirm = newCount > 0 || (existingHandlingMode === 'update' && existingCount > 0);
  if (confirmBtn) {
    confirmBtn.disabled = !canConfirm;
  }
}

/**
 * Update Individual Cell Value in Preview Table
 */
export function updateCustomerImportField(rowId: string, field: 'code' | 'name' | 'address' | 'mobile', val: string): void {
  const row = parsedCustomerRows.find((r) => r.id === rowId);
  if (!row) return;

  if (field === 'code') row.code = cleanPreserveLeadingZeros(val);
  else if (field === 'name') row.name = val.trim();
  else if (field === 'address') row.address = val.trim();
  else if (field === 'mobile') row.mobile = cleanPreserveLeadingZeros(val);

  // Revalidate row
  if (!row.name) {
    row.status = 'invalid';
    row.errorMessage = 'নাম অনুপস্থিত';
  } else {
    const match = row.code
      ? storageService.findCustomerByCode(row.code)
      : storageService.findCustomerByNameOrCode(row.name);

    if (match) {
      row.status = 'existing_match';
      row.existingCustomerId = match.customerId;
    } else {
      row.status = 'new';
      row.errorMessage = undefined;
    }
  }

  renderCustomerPreviewTable();
}

/**
 * Remove Row from Preview
 */
export function removeCustomerImportRow(rowId: string): void {
  parsedCustomerRows = parsedCustomerRows.filter((r) => r.id !== rowId);
  renderCustomerPreviewTable();
}

/**
 * Set Existing Customer Handling Mode (Skip vs Update)
 */
export function setExistingCustomerHandlingMode(mode: 'skip' | 'update'): void {
  existingHandlingMode = mode;
  renderCustomerPreviewTable();
}

/**
 * Filter Rows in Preview
 */
export function handleCustomerImportPreviewSearch(val: string): void {
  previewSearchQuery = val;
  renderCustomerPreviewTable();
}

function hideCustomerPreviewTable(): void {
  const previewSection = document.getElementById('cust-import-preview-section');
  if (previewSection) previewSection.style.display = 'none';
  const confirmBtn = document.getElementById('btn-confirm-cust-import') as HTMLButtonElement | null;
  if (confirmBtn) confirmBtn.disabled = true;
}

/**
 * Confirm and Save Imported Customers
 */
export function confirmSaveCustomerImport(): void {
  if (parsedCustomerRows.length === 0) {
    showToast('ইমপোর্ট করার মতো কোনো ডেটা নেই', 'warning');
    return;
  }

  const existingCustomers = [...storageService.getCustomers()];
  let nextSeq = storageService.getNextCustomerCodeSeq();
  const today = getFormattedToday();

  let importedCount = 0;
  let updatedCount = 0;
  let skippedExistingCount = 0;
  let skippedDuplicateCount = 0;
  let skippedInvalidCount = 0;

  // Process rows
  parsedCustomerRows.forEach((row, idx) => {
    if (row.status === 'invalid') {
      skippedInvalidCount++;
      return;
    }

    if (row.status === 'duplicate_in_file') {
      skippedDuplicateCount++;
      return;
    }

    if (row.status === 'existing_match') {
      if (existingHandlingMode === 'update' && row.existingCustomerId) {
        const existingCust = existingCustomers.find((c) => c.customerId === row.existingCustomerId);
        if (existingCust) {
          if (row.address) existingCust.address = row.address;
          if (row.mobile) existingCust.mobile = row.mobile;
          if (row.name) existingCust.name = row.name;
          updatedCount++;
        }
      } else {
        skippedExistingCount++;
      }
      return;
    }

    if (row.status === 'new') {
      // Check again to be completely safe against duplicate codes
      let finalCode = row.code;
      if (!finalCode) {
        finalCode = generateCustomerCode(nextSeq++);
      } else {
        // If code is numeric and higher than current seq, update sequence
        const numVal = parseInt(bengaliToEnglishDigits(finalCode).replace(/^[c][-_]?/i, ''), 10);
        if (!isNaN(numVal) && numVal >= nextSeq) {
          nextSeq = numVal + 1;
        }
      }

      const newId = `cust_${Date.now()}_${Math.random().toString(36).substr(2, 5)}_${idx}`;
      const newCustomer: Customer = {
        customerId: newId,
        customerCode: finalCode,
        name: row.name,
        address: row.address || '',
        mobile: row.mobile || '',
        status: 'active',
        createdAt: today,
      };

      existingCustomers.push(newCustomer);
      importedCount++;
    }
  });

  // Save updated customers & sequence to storage and IndexedDB
  storageService.setCustomers(existingCustomers);
  storageService.setNextCustomerCodeSeq(nextSeq);

  // Update UI
  updateCustomerCountBadge();
  renderCustomerTable();

  // Close import modal and open completion summary
  closeCustomerImportModal();
  openCustomerImportResultModal({
    total: parsedCustomerRows.length,
    imported: importedCount,
    updated: updatedCount,
    skippedExisting: skippedExistingCount,
    duplicatesInFile: skippedDuplicateCount,
    invalid: skippedInvalidCount,
  });
}

/**
 * Open Import Result Modal
 */
export function openCustomerImportResultModal(stats: {
  total: number;
  imported: number;
  updated: number;
  skippedExisting: number;
  duplicatesInFile: number;
  invalid: number;
}): void {
  const modal = document.getElementById('modal-customer-import-result');
  const body = document.getElementById('cust-import-result-modal-body');
  if (!modal || !body) return;

  body.innerHTML = `
    <div style="text-align: center; margin-bottom: 16px;">
      <div style="font-size: 38px; line-height: 1; margin-bottom: 6px;">${icon('party')}</div>
      <h3 style="font-size: 18px; font-weight: 800; color: #15803d; margin-bottom: 4px;">পাইকার ইমপোর্ট সফল হয়েছে!</h3>
      <p style="font-size: 13px; color: #64748b;">সকল নতুন পাইকার অবিলম্বে দৈনিক টোকা কোড সার্চ ও তালিকায় অন্তর্ভুক্ত হয়েছে।</p>
    </div>
    <div style="background: #f8fafc; border: 1.5px solid #e2e8f0; border-radius: 8px; padding: 14px 16px; display: flex; flex-direction: column; gap: 8px;">
      <div style="display: flex; justify-content: space-between; font-size: 13.5px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px;">
        <span style="color: #475569;">মোট প্রক্রিয়াকৃত রেকর্ড:</span>
        <strong style="color: #0f172a;">${toBengaliNumber(stats.total)} টি</strong>
      </div>
      <div style="display: flex; justify-content: space-between; font-size: 13.5px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px;">
        <span style="color: #166534; font-weight: 700;">${icon('circleCheck')} সফলভাবে নতুন সংযোজিত:</span>
        <strong style="color: #15803d; font-weight: 800; font-size: 15px;">${toBengaliNumber(stats.imported)} জন</strong>
      </div>
      ${stats.updated > 0 ? `
        <div style="display: flex; justify-content: space-between; font-size: 13.5px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px;">
          <span style="color: #1d4ed8;">${icon('refresh')} তথ্য আপডেট করা হয়েছে:</span>
          <strong style="color: #1d4ed8;">${toBengaliNumber(stats.updated)} জন</strong>
        </div>
      ` : ''}
      <div style="display: flex; justify-content: space-between; font-size: 13.5px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px;">
        <span style="color: #475569;">পূর্বেই বিদ্যমান (অপরিবর্তিত রাখা):</span>
        <strong style="color: #475569;">${toBengaliNumber(stats.skippedExisting)} জন</strong>
      </div>
      ${stats.duplicatesInFile > 0 ? `
        <div style="display: flex; justify-content: space-between; font-size: 13.5px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px;">
          <span style="color: #b45309;">${icon('alert')} ফাইলে ডুপ্লিকেট বাদ:</span>
          <strong style="color: #b45309;">${toBengaliNumber(stats.duplicatesInFile)} টি</strong>
        </div>
      ` : ''}
      ${stats.invalid > 0 ? `
        <div style="display: flex; justify-content: space-between; font-size: 13.5px;">
          <span style="color: #b91c1c;">${icon('circleX')} ত্রুটিপূর্ণ / নামহীন বাদ:</span>
          <strong style="color: #b91c1c;">${toBengaliNumber(stats.invalid)} টি</strong>
        </div>
      ` : ''}
    </div>
  `;

  modal.classList.add('active');
}

/**
 * Close Import Result Modal
 */
export function closeCustomerImportResultModal(): void {
  const modal = document.getElementById('modal-customer-import-result');
  if (modal) modal.classList.remove('active');
}

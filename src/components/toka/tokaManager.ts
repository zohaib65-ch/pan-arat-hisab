/**
 * Toka Hisab & Kachi Component Manager
 * Handles Kachi cards, rows, dynamic additions, deletions,
 * customer autocomplete, and real-time numeric calculations.
 */

import { toast } from 'sonner';
import { icon, icon as icon_ } from '@/src/lib/icons';
import { storageService, generateUniqueId } from '../../services/storage/storageService';
import { authService } from '../../services/auth/authService';
import {
  toBengaliNumber,
  englishToBengaliDigits,
  bengaliToEnglishDigits,
  parseBengaliOrEnglishNumber,
  escapeHtml,
  toDisplayDate,
  getFormattedToday
} from '../../utils/bengali';
import {
  calculateRowTotal,
  calculateKachiTotal,
  calculateKachiQuantity,
  formatCurrency,
  formatCustomerCode
} from '../../utils/calculations';
import { updateTotals, updateCustomerCountBadge } from '../common/navigation';
import { showToast } from '../baki/bakiManager';
import type { Customer, Kachi, KachiRow } from '../../types/index';

export const expandedKachiRows: Set<string> = new Set();
export const horizontallyFullKachis: Set<string> = new Set();

const TOKA_KACHI_PAGE_SIZE = 15;
let tokaRenderLimit = TOKA_KACHI_PAGE_SIZE;
const lastResolvedDropdownCustMap = new Map<string, Customer>();

let currentTokaFilterMode: 'today' | 'all' | 'custom' = 'all';
let currentTokaCustomDate: string = '';
let currentTokaStaffFilterMode: 'all' | 'mystaff' = 'all';
let globalTokaLayoutMode: 'default' | 'vertical' | 'horizontal' | 'custom' = 'default';

export function loadMoreTokaKachis(): void {
  tokaRenderLimit += TOKA_KACHI_PAGE_SIZE;
  renderToka();
}

export function handleKachiHeaderClick(event: Event, kachiId: string): void {
  const target = event.target as HTMLElement | null;
  if (
    target &&
    !target.closest('.kachi-menu-wrap') &&
    !target.closest('.btn-kachi-chalan') &&
    !target.closest('.kachi-bechal-wrap')
  ) {
    toggleCollapseKachi(kachiId);
  }
}

export function flashAutoSaveIndicator(status: 'saved' | 'saving' | 'error' = 'saved'): void {
  const ind = document.getElementById('toka-autosave-indicator');
  const text = document.getElementById('toka-autosave-text');
  const icon = document.getElementById('toka-autosave-icon');
  if (!ind) return;

  if (status === 'saving') {
    ind.style.backgroundColor = '#fffbeb';
    ind.style.borderColor = '#fde68a';
    ind.style.color = '#b45309';
    if (icon) icon.innerHTML = icon_('hourglass');
    if (text) text.textContent = 'সংরক্ষণ হচ্ছে...';
  } else if (status === 'error') {
    ind.style.backgroundColor = '#fef2f2';
    ind.style.borderColor = '#fca5a5';
    ind.style.color = '#b91c1c';
    if (icon) icon.innerHTML = icon_('alert');
    if (text) text.textContent = 'সংরক্ষণ ব্যর্থ! পুনরায় চেষ্টা করুন';
  } else {
    ind.style.backgroundColor = '#f0fdf4';
    ind.style.borderColor = '#86efac';
    ind.style.color = '#166534';
    if (icon) icon.innerHTML = icon_('save');
    if (text) text.textContent = 'অটো-সেভ সক্রিয় (IndexedDB)';
  }
}

export function toggleTokaMyStaffFilter(): void {
  currentTokaStaffFilterMode = currentTokaStaffFilterMode === 'all' ? 'mystaff' : 'all';
  tokaRenderLimit = TOKA_KACHI_PAGE_SIZE;
  const btn = document.getElementById('toka-filter-btn-mystaff');
  if (btn) {
    if (currentTokaStaffFilterMode === 'mystaff') {
      btn.style.background = '#15803d';
      btn.style.color = '#ffffff';
    } else {
      btn.style.background = 'transparent';
      btn.style.color = '#166534';
    }
  }
  const indicator = document.getElementById('toka-filter-indicator');
  if (indicator) {
    const staffName = storageService.getActiveAuthorName();
    indicator.textContent = currentTokaStaffFilterMode === 'mystaff'
      ? `ফিল্টার: শুধু আমার কাঁচি (${staffName})`
      : 'ফিল্টার: সব কাঁচি';
  }
  renderToka();
}

export function setTokaDateFilterMode(mode: 'today' | 'all' | 'custom'): void {
  currentTokaFilterMode = mode;
  tokaRenderLimit = TOKA_KACHI_PAGE_SIZE;
  const btnToday = document.getElementById('toka-filter-btn-today');
  const btnAll = document.getElementById('toka-filter-btn-all');
  const btnCustom = document.getElementById('toka-filter-btn-custom');
  const customWrap = document.getElementById('toka-custom-date-wrap');
  const indicator = document.getElementById('toka-filter-indicator');

  [btnToday, btnAll, btnCustom].forEach((btn) => {
    if (btn) {
      btn.style.background = 'transparent';
      btn.style.color = '#166534';
    }
  });

  if (mode === 'today') {
    if (btnToday) {
      btnToday.style.background = '#15803d';
      btnToday.style.color = '#ffffff';
    }
    if (customWrap) customWrap.style.display = 'none';
    if (indicator) indicator.textContent = 'প্রদর্শন: আজকের কাঁচি';
  } else if (mode === 'all') {
    if (btnAll) {
      btnAll.style.background = '#15803d';
      btnAll.style.color = '#ffffff';
    }
    if (customWrap) customWrap.style.display = 'none';
    if (indicator) indicator.textContent = 'প্রদর্শন: সব কাঁচি';
  } else if (mode === 'custom') {
    if (btnCustom) {
      btnCustom.style.background = '#15803d';
      btnCustom.style.color = '#ffffff';
    }
    if (customWrap) {
      customWrap.style.display = 'inline-flex';
      const input = document.getElementById('toka-custom-date-input') as HTMLInputElement | null;
      if (input && !input.value) input.value = getFormattedToday();
    }
    if (indicator) indicator.textContent = `প্রদর্শন: ${currentTokaCustomDate || 'নির্দিষ্ট তারিখ'}`;
  }

  renderToka();
}

export function applyTokaCustomDateFilter(customDate?: string): void {
  const input = document.getElementById('toka-custom-date-input') as HTMLInputElement | null;
  const dateVal = customDate || input?.value || '';
  currentTokaCustomDate = dateVal.trim();
  tokaRenderLimit = TOKA_KACHI_PAGE_SIZE;
  const indicator = document.getElementById('toka-filter-indicator');
  if (indicator) {
    indicator.textContent = `প্রদর্শন: ${toDisplayDate(currentTokaCustomDate) || 'নির্দিষ্ট তারিখ'}`;
  }
  renderToka();
}

export function getTokaDateFilterState(): { mode: 'today' | 'all' | 'custom'; customDate: string } {
  return {
    mode: currentTokaFilterMode,
    customDate: currentTokaCustomDate,
  };
}

function syncGlobalLayoutButtonsUI(): void {
  const modes: Array<'default' | 'vertical' | 'horizontal'> = ['default', 'vertical', 'horizontal'];
  for (const m of modes) {
    const btn = document.getElementById(`toka-layout-btn-${m}`);
    if (btn) {
      btn.classList.toggle('active', globalTokaLayoutMode === m);
    }
  }
}

function syncGlobalLayoutModeFromCards(): void {
  const visible = getFilteredVisibleKachisForToka();
  if (visible.length === 0) {
    syncGlobalLayoutButtonsUI();
    return;
  }
  const allDefault = visible.every((k) => !expandedKachiRows.has(k.id) && !horizontallyFullKachis.has(k.id));
  const allVertOnly = visible.every((k) => expandedKachiRows.has(k.id) && !horizontallyFullKachis.has(k.id));
  const allHorizOnly = visible.every((k) => horizontallyFullKachis.has(k.id) && !expandedKachiRows.has(k.id));

  if (allDefault) {
    globalTokaLayoutMode = 'default';
  } else if (allVertOnly) {
    globalTokaLayoutMode = 'vertical';
  } else if (allHorizOnly) {
    globalTokaLayoutMode = 'horizontal';
  } else {
    globalTokaLayoutMode = 'custom';
  }
  syncGlobalLayoutButtonsUI();
}

export function setGlobalTokaLayoutMode(mode: 'default' | 'vertical' | 'horizontal'): void {
  globalTokaLayoutMode = mode;
  // Apply across all Kachis (including those currently hidden by date/staff filters)
  const allKachis = storageService.getKachis();
  if (mode === 'default') {
    expandedKachiRows.clear();
    horizontallyFullKachis.clear();
  } else if (mode === 'vertical') {
    horizontallyFullKachis.clear();
    expandedKachiRows.clear();
    for (let i = 0; i < allKachis.length; i++) {
      expandedKachiRows.add(allKachis[i].id);
    }
  } else if (mode === 'horizontal') {
    expandedKachiRows.clear();
    horizontallyFullKachis.clear();
    for (let i = 0; i < allKachis.length; i++) {
      horizontallyFullKachis.add(allKachis[i].id);
    }
  }
  syncGlobalLayoutButtonsUI();
  renderToka();
}

export function toggleKachiRowsExpand(kachiId: string): void {
  if (expandedKachiRows.has(kachiId)) {
    expandedKachiRows.delete(kachiId);
  } else {
    expandedKachiRows.add(kachiId);
  }
  const isExpanded = expandedKachiRows.has(kachiId);
  const wrap = document.getElementById(`toka-table-wrap-${kachiId}`);
  if (wrap) {
    wrap.classList.toggle('expanded-all-rows', isExpanded);
  }
  const card = document.getElementById(`kachi-card-${kachiId}`);
  if (card) {
    card.classList.toggle('is-vertically-full', isExpanded);
  }
  const btn = document.getElementById(`btn-toggle-rows-${kachiId}`);
  if (btn) {
    btn.classList.toggle('is-active', isExpanded);
    btn.innerHTML = `${icon(isExpanded ? 'check' : 'moveV')} Vertically Full`;
    btn.title = isExpanded
      ? 'স্বাভাবিক উচ্চতায় ফিরিয়ে আনুন'
      : 'সব এন্ট্রি লম্বালম্বিভাবে (Vertically Full) দেখুন';
  }
  syncGlobalLayoutModeFromCards();
}

export function toggleKachiHorizontalExpand(kachiId: string): void {
  if (horizontallyFullKachis.has(kachiId)) {
    horizontallyFullKachis.delete(kachiId);
  } else {
    horizontallyFullKachis.add(kachiId);
  }
  const isHorizFull = horizontallyFullKachis.has(kachiId);
  const card = document.getElementById(`kachi-card-${kachiId}`);
  if (card) {
    card.classList.toggle('is-horizontally-full', isHorizFull);
  }
  const btn = document.getElementById(`btn-toggle-horiz-${kachiId}`);
  if (btn) {
    btn.classList.toggle('is-active', isHorizFull);
    btn.innerHTML = `${icon(isHorizFull ? 'check' : 'moveH')} Horizontally Full`;
    btn.title = isHorizFull
      ? 'সাধারণ প্রস্থে ফিরিয়ে আনুন'
      : 'আড়াআড়িভাবে সম্পূর্ণ স্ক্রিনে (Horizontally Full) দেখুন';
  }
  syncGlobalLayoutModeFromCards();
}

interface TokaCustomerLookup {
  byId: Map<string, Customer>;
  byNameLower: Map<string, Customer>;
  byCodeEng: Map<string, Customer>;
}

function formatPaikarCodeBengali(code?: string): string {
  const clean = formatCustomerCode(code);
  return clean ? toBengaliNumber(clean) : '';
}

export function formatPaikarDisplayValue(name?: string, code?: string): string {
  const cleanName = (name || '').trim();
  if (!cleanName) return '';
  const codeBn = formatPaikarCodeBengali(code);
  return codeBn ? `${cleanName}, ${codeBn}` : cleanName;
}

function parsePaikarInputText(rawVal?: string): {
  rawTrimmed: string;
  namePart: string;
  codePart: string;
  hasCodeSuffix: boolean;
} {
  const rawTrimmed = (rawVal || '').trim();
  if (!rawTrimmed) {
    return { rawTrimmed: '', namePart: '', codePart: '', hasCodeSuffix: false };
  }
  const pairMatch = rawTrimmed.match(/^(.+?),\s*([a-zA-Z]{0,3}[-_]?[\d০-৯]+)$/);
  if (pairMatch) {
    return {
      rawTrimmed,
      namePart: pairMatch[1].trim(),
      codePart: pairMatch[2].trim(),
      hasCodeSuffix: true,
    };
  }
  return { rawTrimmed, namePart: rawTrimmed, codePart: '', hasCodeSuffix: false };
}

function buildTokaCustomerLookup(): TokaCustomerLookup {
  const byId = new Map<string, Customer>();
  const byNameLower = new Map<string, Customer>();
  const byCodeEng = new Map<string, Customer>();
  const all = storageService.getAllCustomers();
  for (let i = 0; i < all.length; i++) {
    const c = all[i];
    if (c.isDeleted) continue;
    byId.set(c.customerId, c);
    const statusLower = (c.status || '').toLowerCase();
    const isActive = statusLower !== 'inactive' && statusLower !== 'নিষ্ক্রিয়';
    const normName = (c.name || '').trim().replace(/\s+/g, ' ').toLowerCase();
    if (normName && (isActive || !byNameLower.has(normName))) {
      byNameLower.set(normName, c);
    }
    const strippedCode = bengaliToEnglishDigits((c.customerCode || '').trim())
      .toLowerCase()
      .replace(/^[cp][-_]?/, '')
      .trim();
    if (strippedCode && (isActive || !byCodeEng.has(strippedCode))) {
      byCodeEng.set(strippedCode, c);
      if (/^\d+$/.test(strippedCode)) {
        const numKey = String(parseInt(strippedCode, 10));
        if (!byCodeEng.has(numKey)) {
          byCodeEng.set(numKey, c);
        }
      }
    }
  }
  return { byId, byNameLower, byCodeEng };
}

function resolveRowCustomerFast(row: KachiRow, lookup?: TokaCustomerLookup): Customer | undefined {
  if (lookup) {
    if (row.customerId) {
      const byId = lookup.byId.get(row.customerId);
      if (byId && !byId.isDeleted) return byId;
    }
    const trimmed = (row.customer || '').trim();
    if (!trimmed) return undefined;
    const normName = trimmed.replace(/\s+/g, ' ').toLowerCase();
    const byName = lookup.byNameLower.get(normName);
    if (byName) return byName;
    const strippedCode = bengaliToEnglishDigits(trimmed).toLowerCase().replace(/^[cp][-_]?/, '').trim();
    if (strippedCode) {
      const byCode = lookup.byCodeEng.get(strippedCode);
      if (byCode) return byCode;
      if (/^\d+$/.test(strippedCode)) {
        return lookup.byCodeEng.get(String(parseInt(strippedCode, 10)));
      }
    }
    return undefined;
  }

  if (row.customerId) {
    const byId = storageService.findCustomerById(row.customerId);
    if (byId && !byId.isDeleted) return byId;
  }
  const trimmed = (row.customer || '').trim();
  return trimmed ? storageService.findCustomerByNameOrCode(trimmed) : undefined;
}

function getTokaRowDataAndCellsHtml(
  kachi: Kachi,
  row: KachiRow,
  rIndex: number,
  activeRows: KachiRow[],
  isEmployee: boolean,
  lookup?: TokaCustomerLookup,
  readOnlyAttr: string = ''
): { rowClass: string; cellsHtml: string } {
  const rowTotal = calculateRowTotal(row.quantity, row.rate);
  const qtyVal = row.quantity !== '' && row.quantity !== undefined && row.quantity !== null && row.quantity !== 0
    ? toBengaliNumber(row.quantity)
    : (row.quantity === 0 ? '০' : '');
  const rateVal = row.rate !== '' && row.rate !== undefined && row.rate !== null && row.rate !== 0
    ? toBengaliNumber(row.rate)
    : (row.rate === 0 ? '০' : '');
  const biraTokaVal = row.biraToka !== undefined && row.biraToka !== null ? toBengaliNumber(row.biraToka) : '';
  const isBiraFound = Boolean(row.isBiraTokaFound);

  const parsedRowCust = parsePaikarInputText(row.customer || '');
  const trimmedCustomer = parsedRowCust.namePart;
  const existingCustomer = resolveRowCustomerFast(row, lookup);
  const displayCustomerVal = existingCustomer
    ? formatPaikarDisplayValue(row.customer || existingCustomer.name, existingCustomer.customerCode)
    : (parsedRowCust.hasCodeSuffix ? parsedRowCust.namePart : (row.customer || ''));
  const isCodeLike = /^\d+$/.test(bengaliToEnglishDigits(trimmedCustomer).toLowerCase().replace(/^[cp][-_]?/, ''));
  const showSaveBtn = Boolean(trimmedCustomer && !existingCustomer && !isCodeLike && !row.isVoided);

  let rowClass = '';
  if (row.dagGroupId) {
    rowClass = 'dag-group-item [&:is(tr)]:bg-[rgba(240,253,244,0.45)]! [&:is(tr)]:[border-left:3.5px_solid_#16a34a]! [&:is(tr):hover]:bg-[rgba(220,252,231,0.65)]!';
    const prevRow = rIndex > 0 ? activeRows[rIndex - 1] : null;
    const nextRow = rIndex < activeRows.length - 1 ? activeRows[rIndex + 1] : null;
    if (!prevRow || prevRow.dagGroupId !== row.dagGroupId) {
      rowClass += ' dag-group-first [&:is(tr)]:[border-top:1.5px_solid_#86efac]!';
    }
    if (!nextRow || nextRow.dagGroupId !== row.dagGroupId) {
      rowClass += ' dag-group-last [&:is(tr)]:[border-bottom:2px_solid_#16a34a]!';
    }
  }

  const cellsHtml = `
    <td class="col-sn [table.kachi-table_&]:w-15.5 [table.kachi-table_&]:min-w-15.5 [table.kachi-table_&]:max-w-15.5 [table.kachi-table_&]:text-center [table.kachi-table_&]:box-border [table.kachi-table_&]:py-1! [table.kachi-table_&]:px-0.5! [table.kachi-table_&]:align-top! not-print:[#view-toka_table.kachi-table_&]:w-17 not-print:[#view-toka_table.kachi-table_&]:min-w-17 not-print:[#view-toka_table.kachi-table_&]:max-w-17 not-print:[#view-toka_table.kachi-table_&]:py-1.25! not-print:[#view-toka_table.kachi-table_&]:px-0.5!">
      <input
        type="text"
        class="input-bira-toka ${isBiraFound ? 'is-found' : ''} p-0.5 w-10 min-w-9.5 max-w-11 text-[13.5px] font-extrabold text-[#14532d] bg-[#f0fdf4] [border:1.5px_solid_#86efac] [&&]:rounded-sm text-center [outline:none] block cursor-pointer [transition:border-color_0.15s_ease,box-shadow_0.15s_ease,background-color_0.15s_ease,color_0.15s_ease] my-0! mx-auto! h-8.5! min-h-8.5! max-h-8.5! box-border! focus:border-[#16a34a] focus:bg-[#ffffff] focus:[box-shadow:0_0_0_2px_rgba(22,163,74,0.2)] focus:cursor-text [&.is-found]:bg-[#15803d]! [&.is-found]:text-[#ffffff]! [&.is-found]:border-[#14532d]! [&.is-found]:[box-shadow:0_0_0_1.5px_#15803d]! [&.is-found]:font-black! not-print:[#view-toka_&]:p-0.75 not-print:[#view-toka_&]:w-12 not-print:[#view-toka_&]:min-w-11.5 not-print:[#view-toka_&]:max-w-13.5 not-print:[#view-toka_&]:text-[16px] not-print:[#view-toka_&]:font-extrabold not-print:[#view-toka_&]:h-10.5! not-print:[#view-toka_&]:min-h-10.5! not-print:[#view-toka_&]:max-h-10.5!"
        id="bira-toka-${row.id}"
        placeholder=""
        value="${escapeHtml(biraTokaVal)}"${readOnlyAttr}
        oninput="handleBiraTokaInput(this, '${kachi.id}', '${row.id}')"
        onblur="handleBiraTokaBlur(this, '${kachi.id}', '${row.id}')"
        ondblclick="handleBiraTokaDblClick(this, '${kachi.id}', '${row.id}')"
        ontouchend="handleBiraTokaTouchEnd(this, '${kachi.id}', '${row.id}')"
        onkeydown="handleTokaCellKeyDown(event, '${kachi.id}', '${row.id}', 0)"
        title="${isBiraFound ? 'চিহ্নিত বিরা (Found)' : 'বিরা নম্বর লিখুন (ডাবল ক্লিকে সবুজ হবে)'}"
      />
    </td>
    <td class="col-name min-w-53.75! align-top! w-56.25 relative box-border [table.kachi-table_&]:p-1! [table.kachi-table_&]:min-w-53.75! [table.kachi-table_&]:w-56.25 [table.kachi-table_&]:box-border not-print:[#view-toka_&]:[min-width:256px]! not-print:[#view-toka_&]:w-66.5 not-print:[#view-toka_table.kachi-table_&]:py-1.25! not-print:[#view-toka_table.kachi-table_&]:px-1! not-print:[#view-toka_table.kachi-table_&]:[min-width:256px]! not-print:[#view-toka_table.kachi-table_&]:w-66.5 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_table.kachi-table_&]:w-auto! not-print:md:[#view-toka_.kachi-card.is-horizontally-full_table.kachi-table_&]:min-w-60!">
      <div style="display: flex; flex-direction: column; width: 100%; min-width: 240px;">
        <div style="display: flex; align-items: center; gap: 5px; width: 100%; flex-wrap: nowrap;">
          <div class="autocomplete-container relative w-full" id="ac-wrap-${row.id}" style="flex: 1 1 auto; min-width: 145px;">
            <input
              type="text"
              id="cust-input-${row.id}"
              class="input-text input-customer-name py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! text-[#0f172a]! box-border! min-w-30! font-bold! not-print:[#add-kachi-modal_&&]:py-1.5! not-print:[#add-kachi-modal_&&]:px-3! not-print:[#add-kachi-modal_&&]:text-[16px]! not-print:[#add-kachi-modal_&&]:h-10! not-print:[#add-kachi-modal_&&]:min-h-10! not-print:[#add-kachi-modal_&&]:max-h-10! not-print:[#edit-kachi-modal_&&]:py-1.5! not-print:[#edit-kachi-modal_&&]:px-3! not-print:[#edit-kachi-modal_&&]:text-[16px]! not-print:[#edit-kachi-modal_&&]:h-10! not-print:[#edit-kachi-modal_&&]:min-h-10! not-print:[#edit-kachi-modal_&&]:max-h-10! not-print:[#customer-cash-memo-modal_&&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&&]:px-3! not-print:[#customer-cash-memo-modal_&&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&&]:h-10! not-print:[#customer-cash-memo-modal_&&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&&]:max-h-10! not-print:[#view-toka_&]:py-1.5! not-print:[#view-toka_&]:px-2.5! not-print:[#view-toka_&]:min-w-38.75! not-print:[#view-toka_&]:h-12! not-print:[#view-toka_&]:min-h-12! not-print:[#view-toka_&]:max-h-12! not-print:[#view-toka_&]:text-[18.5px]! not-print:[#view-toka_&]:leading-[1.35]! not-print:[#view-toka_&]:font-extrabold! not-print:[#view-toka_&]:text-[#0f172a]! not-print:max-md:[#view-toka_&&&]:h-11.5! not-print:max-md:[#view-toka_&&&]:min-h-11.5! not-print:max-md:[#view-toka_&&&]:max-h-11.5! not-print:max-md:[#view-toka_&&&]:text-[17.5px]!"
              placeholder="পাইকারের নাম বা কোড..."
              value="${escapeHtml(displayCustomerVal)}"${readOnlyAttr}
              autocomplete="off"
              onfocus="handleCustomerInputFocus('${kachi.id}', '${row.id}')"
              onclick="handleCustomerInputClick('${kachi.id}', '${row.id}')"
              oninput="handleCustomerInput('${kachi.id}', '${row.id}', this.value)"
              onblur="handleCustomerInputBlur('${kachi.id}', '${row.id}', this.value)"
              onkeydown="handleCustomerInputKeyDown(event, '${kachi.id}', '${row.id}', this.value)"
            />
            <div class="autocomplete-dropdown absolute top-[calc(100%+4px)] left-0 right-0 min-w-65 max-h-60 overflow-y-auto bg-[#ffffff] [border:1px_solid_#cbd5e1] [&&]:rounded-md [box-shadow:0_10px_25px_-5px_rgba(0,0,0,0.12),0_4px_6px_-2px_rgba(0,0,0,0.05)] z-100 hidden [&.active]:block not-print:[#view-toka_&]:min-w-85 not-print:[#view-toka_&]:w-max not-print:[#view-toka_&]:max-w-[min(440px,calc(100vw-24px))] not-print:[#view-toka_&]:max-h-85 not-print:[#view-toka_&]:z-1500 not-print:max-md:[#view-toka_&]:min-w-[min(310px,calc(100vw-24px))] not-print:max-md:[#view-toka_&]:max-w-[calc(100vw-24px)] not-print:max-md:[#view-toka_&]:max-h-75" id="ac-drop-${row.id}"></div>
          </div>
          <button
            type="button"
            class="btn-save-wholesaler py-0.5 px-1.75 gap-0.75 inline-flex items-center text-[11px] font-bold text-[#ffffff] bg-[#16a34a] [border:1px_solid_#15803d] [&&]:rounded-sm cursor-pointer whitespace-nowrap [transition:background-color_0.15s_ease,border-color_0.15s_ease] [box-shadow:0_1px_2px_rgba(0,0,0,0.08)] not-print:[#view-toka_&]:py-1 not-print:[#view-toka_&]:px-2 not-print:[#view-toka_&]:text-[13px] not-print:[#view-toka_&]:min-h-7.5"
            id="btn-save-cust-${row.id}"
            style="display: ${showSaveBtn ? 'inline-flex' : 'none'}; flex-shrink: 0;"
            title="নতুন পাইকার হিসেবে সংরক্ষণ করুন"
            onmousedown="event.preventDefault();"
            onclick="handleSaveNewWholesaler('${kachi.id}', '${row.id}', event)"
          >
            সংরক্ষণ
          </button>
        </div>
        <div class="cust-info-badge" id="cust-info-badge-${row.id}" style="display: none;"></div>
      </div>
    </td>
    <td class="col-qty w-19.5 min-w-19.5 max-w-19.5 box-border align-top! not-print:[#view-toka_&]:w-22.5 not-print:[#view-toka_&]:min-w-22.5 not-print:[#view-toka_&]:max-w-22.5 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:w-26 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:min-w-24 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:max-w-30 not-print:lg:[#view-toka_.kachi-card.is-horizontally-full_&]:w-30">
      <input
        type="text"
        inputmode="decimal"
        id="qty-input-${row.id}"
        class="input-num input-qty-rate w-full [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] text-right tracking-[0.02em] [font-variant-numeric:tabular-nums] py-0.75! px-1.5! m-0! h-8.5! min-h-8.5! max-h-8.5! text-[16.5px]! text-[#0f172a]! box-border! font-extrabold! [#chalan-items-table_&]:py-1.25! [#chalan-items-table_&]:px-2.5! [#chalan-items-table_&]:h-10.5! [#chalan-items-table_&]:min-h-10.5! [#chalan-items-table_&]:max-h-10.5! [#chalan-items-table_&]:text-[17.5px]! [#chalan-items-table_&]:font-extrabold! [#chalan-items-table_&]:[border-width:1.5px]! [#chalan-items-table_&]:rounded-md! max-lg:[#chalan-items-table_&]:py-1.5! max-lg:[#chalan-items-table_&]:px-3! max-lg:[#chalan-items-table_&]:h-11.5! max-lg:[#chalan-items-table_&]:min-h-11.5! max-lg:[#chalan-items-table_&]:max-h-11.5! max-lg:[#chalan-items-table_&]:text-[18.5px]! [.bira-input-with-dag-wrap_&]:flex-[1_1_auto] [.bira-input-with-dag-wrap_&]:min-w-0 not-print:[#view-toka_&]:py-1! not-print:[#view-toka_&]:px-1.75! not-print:[#view-toka_&]:h-10.5! not-print:[#view-toka_&]:min-h-10.5! not-print:[#view-toka_&]:max-h-10.5! not-print:[#view-toka_&]:text-[19px]! not-print:[#view-toka_&]:font-extrabold!"
        placeholder="০০"
        value="${qtyVal}"${readOnlyAttr}
        oninput="handleNumericInput(this, '${kachi.id}', '${row.id}', 'quantity')"
        onblur="handleQtyBlur(this, '${kachi.id}', '${row.id}')"
        onkeydown="handleQtyKeyDown(event, '${kachi.id}', '${row.id}')"
      />
    </td>
    <td class="col-rate w-20.5 min-w-20.5 max-w-20.5 box-border align-top! not-print:[#view-toka_&]:w-23.5 not-print:[#view-toka_&]:min-w-23.5 not-print:[#view-toka_&]:max-w-23.5 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:w-27 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:min-w-24.5 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:max-w-31 not-print:lg:[#view-toka_.kachi-card.is-horizontally-full_&]:w-31">
      <input
        type="text"
        inputmode="decimal"
        id="rate-input-${row.id}"
        class="input-num input-qty-rate w-full [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] text-right tracking-[0.02em] [font-variant-numeric:tabular-nums] py-0.75! px-1.5! m-0! h-8.5! min-h-8.5! max-h-8.5! text-[16.5px]! text-[#0f172a]! box-border! font-extrabold! [#chalan-items-table_&]:py-1.25! [#chalan-items-table_&]:px-2.5! [#chalan-items-table_&]:h-10.5! [#chalan-items-table_&]:min-h-10.5! [#chalan-items-table_&]:max-h-10.5! [#chalan-items-table_&]:text-[17.5px]! [#chalan-items-table_&]:font-extrabold! [#chalan-items-table_&]:[border-width:1.5px]! [#chalan-items-table_&]:rounded-md! max-lg:[#chalan-items-table_&]:py-1.5! max-lg:[#chalan-items-table_&]:px-3! max-lg:[#chalan-items-table_&]:h-11.5! max-lg:[#chalan-items-table_&]:min-h-11.5! max-lg:[#chalan-items-table_&]:max-h-11.5! max-lg:[#chalan-items-table_&]:text-[18.5px]! [.bira-input-with-dag-wrap_&]:flex-[1_1_auto] [.bira-input-with-dag-wrap_&]:min-w-0 not-print:[#view-toka_&]:py-1! not-print:[#view-toka_&]:px-1.75! not-print:[#view-toka_&]:h-10.5! not-print:[#view-toka_&]:min-h-10.5! not-print:[#view-toka_&]:max-h-10.5! not-print:[#view-toka_&]:text-[19px]! not-print:[#view-toka_&]:font-extrabold!"
        placeholder="দর"
        value="${rateVal}"${readOnlyAttr}
        oninput="handleNumericInput(this, '${kachi.id}', '${row.id}', 'rate')"
        onblur="handleRateBlur(this, '${kachi.id}', '${row.id}')"
        onkeydown="handleRateKeyDown(event, '${kachi.id}', '${row.id}')"
      />
    </td>
    <td class="col-total [table.kachi-table_&]:w-24 [table.kachi-table_&]:min-w-24 [table.kachi-table_&]:max-w-24 [table.kachi-table_&]:text-right [table.kachi-table_&]:font-extrabold [table.kachi-table_&]:text-[#14532d] [table.kachi-table_&]:text-[13.5px] [table.kachi-table_&]:whitespace-nowrap [table.kachi-table_&]:h-8.5 [table.kachi-table_&]:leading-8.5 [table.kachi-table_&]:box-border [table.kachi-table_&]:pr-1.5! [table.kachi-table_&]:align-top! w-24 min-w-24 max-w-24 text-right font-extrabold text-[#14532d] text-[13.5px] whitespace-nowrap h-8.5 leading-8.5 box-border pr-1.5! align-top! not-print:[#view-toka_table.kachi-table_&]:w-29 not-print:[#view-toka_table.kachi-table_&]:min-w-29 not-print:[#view-toka_table.kachi-table_&]:max-w-29 not-print:[#view-toka_table.kachi-table_&]:h-10.5 not-print:[#view-toka_table.kachi-table_&]:leading-10.5 not-print:[#view-toka_table.kachi-table_&]:text-[17px]! not-print:[#view-toka_table.kachi-table_&]:font-black! not-print:[#view-toka_table.kachi-table_&]:pr-1.75! not-print:[#view-toka_&]:w-29 not-print:[#view-toka_&]:min-w-29 not-print:[#view-toka_&]:max-w-29 not-print:[#view-toka_&]:h-10.5 not-print:[#view-toka_&]:leading-10.5 not-print:[#view-toka_&]:text-[17px]! not-print:[#view-toka_&]:font-black! not-print:[#view-toka_&]:pr-1.75! not-print:md:[#view-toka_.kachi-card.is-horizontally-full_table.kachi-table_&]:w-34.5 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_table.kachi-table_&]:min-w-32 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_table.kachi-table_&]:max-w-38.75 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:w-34.5 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:min-w-32 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:max-w-38.75 not-print:lg:[#view-toka_.kachi-card.is-horizontally-full_table.kachi-table_&]:w-38.75 not-print:lg:[#view-toka_.kachi-card.is-horizontally-full_&]:w-38.75" id="row-total-${row.id}">${formatCurrency(rowTotal)}</td>
    <td class="col-note w-20 min-w-20 max-w-20 box-border px-0.5! text-center! [table.kachi-table_&]:py-1! [table.kachi-table_&]:px-0.5! [table.kachi-table_&]:text-center! [table.kachi-table_&]:align-top! not-print:[#view-toka_&]:w-22.5 not-print:[#view-toka_&]:min-w-22.5 not-print:[#view-toka_&]:max-w-22.5 not-print:[#view-toka_table.kachi-table_&]:py-1.25! not-print:[#view-toka_table.kachi-table_&]:px-0.5! not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:w-41.25 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:min-w-33.75 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:max-w-52.5 not-print:lg:[#view-toka_.kachi-card.is-horizontally-full_&]:w-48.75">
      <input
        type="text"
        id="note-input-${row.id}"
        class="input-text input-row-note py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] font-semibold text-center block m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&&]:py-1.5! not-print:[#add-kachi-modal_&&]:px-3! not-print:[#add-kachi-modal_&&]:text-[16px]! not-print:[#add-kachi-modal_&&]:h-10! not-print:[#add-kachi-modal_&&]:min-h-10! not-print:[#add-kachi-modal_&&]:max-h-10! not-print:[#edit-kachi-modal_&&]:py-1.5! not-print:[#edit-kachi-modal_&&]:px-3! not-print:[#edit-kachi-modal_&&]:text-[16px]! not-print:[#edit-kachi-modal_&&]:h-10! not-print:[#edit-kachi-modal_&&]:min-h-10! not-print:[#edit-kachi-modal_&&]:max-h-10! not-print:[#customer-cash-memo-modal_&&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&&]:px-3! not-print:[#customer-cash-memo-modal_&&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&&]:h-10! not-print:[#customer-cash-memo-modal_&&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&&]:max-h-10! not-print:[#view-toka_&]:py-1! not-print:[#view-toka_&]:px-1.25! not-print:[#view-toka_&]:h-10.5! not-print:[#view-toka_&]:min-h-10.5! not-print:[#view-toka_&]:max-h-10.5! not-print:[#view-toka_&]:text-[14.5px]! not-print:[#view-toka_&]:font-semibold!"
        placeholder=""
        value="${escapeHtml(row.note || '')}"${readOnlyAttr}
        oninput="handleRowNoteInput(this, '${kachi.id}', '${row.id}')"
        onblur="handleRowNoteBlur(this, '${kachi.id}', '${row.id}')"
        onkeydown="handleTokaCellKeyDown(event, '${kachi.id}', '${row.id}', 4)"
        title="মন্তব্য"
      />
    </td>
    <td class="col-add-row w-8 min-w-8 max-w-8 text-center box-border py-1! px-px! align-top! not-print:[#view-toka_&]:w-8.5 not-print:[#view-toka_&]:min-w-8.5 not-print:[#view-toka_&]:max-w-8.5 not-print:[#view-toka_&]:py-1.25! not-print:[#view-toka_&]:px-px! not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:w-10.5 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:min-w-10.5 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:max-w-10.5">
      <button
        type="button"
        tabindex="-1"
        class="btn-row-add-below p-0 bg-[#f0fdf4] [border:1px_solid_#86efac] text-[#15803d] cursor-pointer [&&]:rounded-sm inline-flex items-center justify-center [transition:color_0.15s_ease,background-color_0.15s_ease,border-color_0.15s_ease] text-[16px] font-extrabold leading-none w-6 h-6 hover:bg-[#15803d] hover:text-[#ffffff] hover:border-[#14532d] not-print:[#view-toka_&]:w-7 not-print:[#view-toka_&]:h-7 not-print:[#view-toka_&]:text-[18px] not-print:[#view-toka_&]:mt-1.5"
        title="ঠিক এই সারির নিচে নতুন খালি সারি তৈরি করুন"
        onclick="addRowAfter('${kachi.id}', '${row.id}', event)"
      >
        +
      </button>
    </td>
    <td class="col-action w-8.5 min-w-8.5 max-w-8.5 text-center box-border py-1! px-px! align-top! not-print:[#view-toka_&]:w-9.5 not-print:[#view-toka_&]:min-w-9.5 not-print:[#view-toka_&]:max-w-9.5 not-print:[#view-toka_&]:py-1.25! not-print:[#view-toka_&]:px-px! not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:w-15 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:min-w-15 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:max-w-15">
      ${
        isEmployee
          ? `<button
              type="button"
              tabindex="-1"
              class="btn-row-delete [#chalan-items-table_&]:w-8.5! [#chalan-items-table_&]:h-8.5! [#chalan-items-table_&]:text-[16px]! max-lg:[#chalan-items-table_&]:w-9.5! max-lg:[#chalan-items-table_&]:h-9.5! max-lg:[#chalan-items-table_&]:text-[17px]! p-1 bg-transparent [border:none] text-[#94a3b8] cursor-pointer [&&]:rounded-sm inline-flex items-center justify-center [transition:color_0.15s_ease,background-color_0.15s_ease] text-[14px] w-6.5 h-6.5 hover:text-[#ef4444] hover:bg-[#fee2e2] print:hidden! not-print:[#view-toka_&]:w-7 not-print:[#view-toka_&]:h-7 not-print:[#view-toka_&]:text-[16px] not-print:[#view-toka_&]:mt-1.5"
              title="মুছে ফেলার অনুমতি নেই"
              disabled
              style="opacity: 0.35; cursor: not-allowed;"
              onclick="handleUnauthorizedVoidAttempt()"
            >
              ${icon('x')}
            </button>`
          : `<button
              type="button"
              tabindex="-1"
              class="btn-row-delete [#chalan-items-table_&]:w-8.5! [#chalan-items-table_&]:h-8.5! [#chalan-items-table_&]:text-[16px]! max-lg:[#chalan-items-table_&]:w-9.5! max-lg:[#chalan-items-table_&]:h-9.5! max-lg:[#chalan-items-table_&]:text-[17px]! p-1 bg-transparent [border:none] text-[#94a3b8] cursor-pointer [&&]:rounded-sm inline-flex items-center justify-center [transition:color_0.15s_ease,background-color_0.15s_ease] text-[14px] w-6.5 h-6.5 hover:text-[#ef4444] hover:bg-[#fee2e2] print:hidden! not-print:[#view-toka_&]:w-7 not-print:[#view-toka_&]:h-7 not-print:[#view-toka_&]:text-[16px] not-print:[#view-toka_&]:mt-1.5"
              title="বাতিল করুন"
              onclick="requestDeleteRow('${kachi.id}', '${row.id}')"
            >
              ${icon('x')}
            </button>`
      }
    </td>
  `;
  return { rowClass, cellsHtml };
}

function createTokaRowElement(
  kachi: Kachi,
  row: KachiRow,
  rIndex: number,
  activeRows: KachiRow[],
  isEmployee: boolean,
  lookup?: TokaCustomerLookup
): HTMLTableRowElement {
  const tr = document.createElement('tr');
  tr.id = `row-${row.id}`;
  const { rowClass, cellsHtml } = getTokaRowDataAndCellsHtml(kachi, row, rIndex, activeRows, isEmployee, lookup);
  if (rowClass) tr.className = rowClass;
  tr.innerHTML = cellsHtml;
  return tr;
}

function getFilteredVisibleKachisForToka(): Kachi[] {
  let filterParam: string | undefined = undefined;
  if (currentTokaFilterMode === 'today') {
    filterParam = getFormattedToday();
  } else if (currentTokaFilterMode === 'custom' && currentTokaCustomDate) {
    filterParam = currentTokaCustomDate;
  }
  const rawKachis = storageService.getKachis(filterParam);
  return authService.isAuthenticated()
    ? rawKachis.filter((k) => storageService.canAccessKachiForCurrentUser(k))
    : rawKachis;
}

export function renderToka(): void {
  const listContainer = document.getElementById('kachi-list');
  if (!listContainer) return;

  const scrollY = window.scrollY;
  const scrollX = window.scrollX;
  const tableScrolls: Record<string, number> = {};
  const existingScrollWraps = document.getElementsByClassName('toka-table-scroll-wrapper');
  for (let i = 0; i < existingScrollWraps.length; i++) {
    const el = existingScrollWraps[i] as HTMLElement;
    if (el.id && el.scrollTop > 0) tableScrolls[el.id] = el.scrollTop;
  }

  const kachis = getFilteredVisibleKachisForToka();

  const canCreateKachi = storageService.canPerformAction('kachi', 'create');
  const canEditKachi = storageService.canPerformAction('kachi', 'edit');
  const canDeleteKachi = storageService.canPerformAction('kachi', 'delete');
  const canCreateToka = storageService.canPerformAction('toka', 'create');
  const canEditToka = storageService.canPerformAction('toka', 'edit');
  const canDeleteToka = storageService.canPerformAction('toka', 'delete');
  const canViewChalan = storageService.canPerformAction('chalan', 'view');
  const canPrintDag = storageService.canPerformAction('dag_somosti', 'print');

  const addKachiBtn = document.getElementById('btn-add-kachi') as HTMLButtonElement | null;
  if (addKachiBtn) {
    const desired = canCreateKachi ? 'inline-flex' : 'none';
    if (addKachiBtn.style.display !== desired) addKachiBtn.style.display = desired;
  }
  const memoBtn = document.getElementById('btn-customer-cash-memo') as HTMLButtonElement | null;
  if (memoBtn) {
    const desired = canPrintDag ? 'inline-flex' : 'none';
    if (memoBtn.style.display !== desired) memoBtn.style.display = desired;
  }

  if (kachis.length === 0) {
    listContainer.innerHTML = `
      <div class="empty-state py-9 px-5 text-center bg-[#f8fafc] [border:1px_dashed_#cbd5e1] [&&]:rounded-lg text-[#64748b] [&_p]:mb-3 [&_p]:text-[15px] not-print:[#view-toka_&_p]:text-[17px]" id="empty-state-notice" style="grid-column: 1 / -1;">
        <p>এখনও কোনো কাঁচি যোগ করা হয়নি</p>
        ${
          canCreateKachi
            ? `<button type="button" class="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]" onclick="openAddKachiModal()">+ নতুন কাঁচি তৈরি করুন</button>`
            : ''
        }
      </div>
    `;
    updateTotals();
    return;
  }

  const isEmployee = !canDeleteToka;
  const readOnlyAttr = !canEditToka ? ' readonly' : '';
  const customerLookup = buildTokaCustomerLookup();
  const isAuth = authService.isAuthenticated();
  const visibleKachiCount = Math.min(kachis.length, tokaRenderLimit);
  const cardsHtmlParts: string[] = new Array(visibleKachiCount);

  for (let kIdx = 0; kIdx < visibleKachiCount; kIdx++) {
    const kachi = kachis[kIdx];
    const isCollapsed = Boolean(kachi.isCollapsed);
    const activeRows: KachiRow[] = [];
    let kachiTotal = 0;
    let kachiQty = 0;

    for (let r = 0; r < kachi.rows.length; r++) {
      const row = kachi.rows[r];
      if (!row.isVoided && (!isAuth || storageService.canAccessRowForCurrentUser(row, kachi))) {
        activeRows.push(row);
        const q = Number(row.quantity) || 0;
        kachiQty += q;
        kachiTotal += calculateRowTotal(row.quantity, row.rate);
      }
    }
    kachiTotal = Math.round(kachiTotal * 100) / 100;
    const rowCount = activeRows.length;
    const bechalNameStr = kachi.bechalName || '';
    const isExpanded = expandedKachiRows.has(kachi.id);
    const isHorizFull = horizontallyFullKachis.has(kachi.id);

    let tbodyInnerHtml = '';
    if (rowCount === 0) {
      tbodyInnerHtml = `
        <tr data-empty-row="true">
          <td colspan="8" style="text-align: center; color: #64748b; padding: 16px 12px; font-size: 15px; font-weight: 600;">
            কোনো এন্ট্রি নেই। নিচে "+ রো যোগ করুন" বাটনে ক্লিক করুন।
          </td>
        </tr>
      `;
    } else {
      const rowHtmlParts: string[] = new Array(rowCount);
      for (let rIndex = 0; rIndex < rowCount; rIndex++) {
        const row = activeRows[rIndex];
        const { rowClass, cellsHtml } = getTokaRowDataAndCellsHtml(
          kachi,
          row,
          rIndex,
          activeRows,
          isEmployee,
          customerLookup,
          readOnlyAttr
        );
        rowHtmlParts[rIndex] = `<tr id="row-${row.id}"${rowClass ? ` class="${rowClass}"` : ''}>${cellsHtml}</tr>`;
      }
      tbodyInnerHtml = rowHtmlParts.join('');
    }

    cardsHtmlParts[kIdx] = `
      <div class="kachi-card${isCollapsed ? ' is-collapsed' : ''}${isExpanded ? ' is-vertically-full' : ''}${isHorizFull ? ' is-horizontally-full' : ''} bg-[#ffffff] [border:1.5px_solid_#cbd5e1] [&&]:rounded-lg [box-shadow:0_1px_3px_rgba(0,0,0,0.04)] flex flex-col [transition:box-shadow_0.15s_ease,border-color_0.15s_ease] overflow-visible relative min-w-0 max-w-full w-full box-border hover:border-[#166534] hover:[box-shadow:0_4px_12px_-2px_rgba(20,83,45,0.08)] [&.is-horizontally-full]:col-span-full! [&.is-horizontally-full]:w-full [&.is-horizontally-full]:border-[#86efac] [&.is-horizontally-full]:[box-shadow:0_3px_12px_-2px_rgba(20,83,45,0.1)] not-print:max-md:[#view-toka_&.is-horizontally-full]:-mx-1.5 not-print:max-md:[#view-toka_&.is-horizontally-full]:w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:max-w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:rounded-md" id="kachi-card-${kachi.id}">
        <div class="kachi-header py-2.25 px-3 bg-[#f0fdf4] [border-bottom:1.5px_solid_#bbf7d0] rounded-tl-[7px] rounded-tr-[7px] cursor-pointer [user-select:none] [transition:background-color_0.12s_ease] hover:bg-[#eafaf1] not-print:[#view-toka_&]:py-2.75 not-print:[#view-toka_&]:px-3.5" title="ক্লিক করে কাঁচি ভাঁজ বা প্রসারিত করুন" onclick="handleKachiHeaderClick(event, '${kachi.id}')">
          <div class="kachi-header-main gap-2 flex justify-between items-start not-print:[#view-toka_&]:gap-2.5 not-print:[#view-toka_&]:items-center not-print:max-lg:[#view-toka_&]:flex-wrap not-print:max-md:[#view-toka_&]:gap-2 not-print:max-md:[#view-toka_&]:flex-wrap">
            <div class="kachi-title-wrap flex items-center min-w-0 not-print:[#view-toka_&]:flex-[1_1_auto] not-print:[#view-toka_&]:min-w-0">
              <div class="kachi-title gap-1.25 text-[19px] font-extrabold text-[#14532d] leading-tight tracking-[-0.01em] inline-flex items-center whitespace-nowrap overflow-hidden text-ellipsis not-print:[#view-toka_&]:text-[21px] not-print:[#view-toka_&]:font-extrabold not-print:[#view-toka_&]:leading-[1.3] not-print:[#view-toka_&]:flex-wrap not-print:[#view-toka_&]:gap-y-1.25 not-print:[#view-toka_&]:gap-x-1.5 not-print:[#view-toka_&]:whitespace-normal not-print:[#view-toka_&]:overflow-visible not-print:[#view-toka_&]:text-clip">
                <span class="kachi-prefix [.kachi-title_&]:text-[14.5px] [.kachi-title_&]:font-bold [.kachi-title_&]:text-[#166534] not-print:[#view-toka_.kachi-title_&]:text-[16.5px] not-print:[#view-toka_.kachi-title_&]:font-extrabold not-print:[#view-toka_.kachi-title_&]:text-[#166534]">কাঁচি -</span>
                <span class="kachi-name-val [.kachi-title_&]:text-[19px] [.kachi-title_&]:font-extrabold [.kachi-title_&]:text-[#14532d] not-print:[#view-toka_.kachi-title_&]:py-0.5 not-print:[#view-toka_.kachi-title_&]:px-2.5 not-print:[#view-toka_.kachi-title_&]:text-[22px] not-print:[#view-toka_.kachi-title_&]:font-black not-print:[#view-toka_.kachi-title_&]:text-[#052e16] not-print:[#view-toka_.kachi-title_&]:bg-[#dcfce7] not-print:[#view-toka_.kachi-title_&]:[border:1.5px_solid_#86efac] not-print:[#view-toka_.kachi-title_&&]:rounded-md not-print:[#view-toka_.kachi-title_&]:leading-[1.3] not-print:[#view-toka_.kachi-title_&]:inline-block not-print:[#view-toka_.kachi-title_&]:[word-break:break-word] not-print:[#view-toka_.kachi-title_&]:[box-shadow:0_1px_2px_rgba(20,83,45,0.08)] not-print:max-lg:[#view-toka_.kachi-title_&]:py-0.5 not-print:max-lg:[#view-toka_.kachi-title_&]:px-2.25 not-print:max-lg:[#view-toka_.kachi-title_&]:text-[20px] not-print:max-md:[#view-toka_.kachi-title_&]:py-0.5 not-print:max-md:[#view-toka_.kachi-title_&]:px-2 not-print:max-md:[#view-toka_.kachi-title_&]:text-[19.5px]">${escapeHtml(kachi.name)}</span>
                <span class="kachi-title-sep my-0 mx-1 text-[#86efac] font-semibold text-[14px] [user-select:none] not-print:[#view-toka_&]:my-0 not-print:[#view-toka_&]:mx-0.5 not-print:[#view-toka_&]:text-[15px]">|</span>
                <span class="kachi-customer-count-inline py-px px-1.75 text-[12px] font-bold text-[#166534] bg-[#dcfce7] [border:1px_solid_#bbf7d0] [&&]:rounded-[10px] inline-flex items-center whitespace-nowrap not-print:[#view-toka_&]:py-0.5 not-print:[#view-toka_&]:px-2.25 not-print:[#view-toka_&]:text-[13.5px] not-print:[#view-toka_&]:font-extrabold" id="kachi-inline-count-${kachi.id}">${toBengaliNumber(rowCount)} জন</span>
                <span class="kachi-title-sep my-0 mx-1 text-[#86efac] font-semibold text-[14px] [user-select:none] not-print:[#view-toka_&]:my-0 not-print:[#view-toka_&]:mx-0.5 not-print:[#view-toka_&]:text-[15px]">|</span>
                <span class="kachi-bechal-wrap py-px px-1.5 gap-1 inline-flex items-center whitespace-nowrap bg-[#f0fdf4] [border:1px_solid_#bbf7d0] [&&]:rounded-md not-print:[#view-toka_&]:py-0.5 not-print:[#view-toka_&]:px-2 not-print:[#view-toka_&]:gap-1.25" onclick="event.stopPropagation()">
                  <span class="kachi-bechal-lbl text-[12px] font-bold text-[#166534] not-print:[#view-toka_&]:text-[14px] not-print:[#view-toka_&]:font-bold">বেচাল:</span>
                  <input
                    type="text"
                    class="kachi-bechal-name-input py-0 px-1 w-20 h-5.5 leading-5.5 text-[12px] font-semibold text-[#14532d] bg-[#ffffff] [border:1px_solid_#86efac] [&&]:rounded-sm [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] not-print:[#view-toka_&]:py-0 not-print:[#view-toka_&]:px-1.5 not-print:[#view-toka_&]:w-24 not-print:[#view-toka_&]:h-7 not-print:[#view-toka_&]:leading-7 not-print:[#view-toka_&]:text-[14px] not-print:[#view-toka_&]:font-bold not-print:[#view-toka_.kachi-card.is-horizontally-full_&]:w-37"
                    id="kachi-bechal-name-${kachi.id}"
                    value="${escapeHtml(bechalNameStr)}"
                    placeholder=""${readOnlyAttr}
                    onclick="event.stopPropagation()"
                    oninput="handleKachiBechalNameInput(this, '${kachi.id}')"
                  />
                </span>
              </div>
            </div>
            <div class="kachi-header-right gap-1.5 flex items-center shrink-0" onclick="event.stopPropagation()">
              <div class="kachi-header-subtotal-pill py-0.75 px-2.25 hidden bg-[#dcfce7] text-[#14532d] text-[13px] font-extrabold rounded-[5px] [border:1px_solid_#86efac] whitespace-nowrap [.kachi-card.is-collapsed_&]:gap-1 [.kachi-card.is-collapsed_&]:inline-flex [.kachi-card.is-collapsed_&]:items-center not-print:[#view-toka_&]:py-1 not-print:[#view-toka_&]:px-2.5 not-print:[#view-toka_&]:text-[15px] not-print:[#view-toka_&]:font-extrabold" id="kachi-header-pill-${kachi.id}">
                মোট: <span id="kachi-header-subtotal-${kachi.id}">${formatCurrency(kachiTotal)}</span>
              </div>
              ${
                canViewChalan
                  ? `<button
                      type="button"
                      class="btn-kachi-chalan py-1 px-2.25 gap-1 bg-[#ffffff] [border:1.2px_solid_#86efac] text-[#14532d] cursor-pointer [&&]:rounded-[5px] inline-flex items-center justify-center text-[12.5px] [font-family:inherit] font-bold [transition:background-color_0.12s_ease,border-color_0.12s_ease,color_0.12s_ease] h-7 whitespace-nowrap hover:bg-[#dcfce7] hover:border-[#166534] hover:text-[#14532d] not-print:[#view-toka_&]:py-1 not-print:[#view-toka_&]:px-2.75 not-print:[#view-toka_&]:text-[14px] not-print:[#view-toka_&]:h-8"
                      id="kachi-chalan-btn-${kachi.id}"
                      title="এই কাঁচির বিক্রয় চালান দেখুন"
                      onclick="openChalanView('${kachi.id}')"
                    >
                      চালান
                    </button>`
                  : ''
              }
              <div class="kachi-menu-wrap relative inline-block print:hidden!">
                <button
                  type="button"
                  class="kachi-menu-btn bg-transparent [border:1px_solid_transparent] text-[#64748b] cursor-pointer w-7 h-7 [&&]:rounded-[5px] inline-flex items-center justify-center text-[18px] leading-none [transition:background-color_0.12s_ease,color_0.12s_ease] hover:bg-[#e2e8f0] hover:text-[#0f172a] [&.active]:bg-[#e2e8f0] [&.active]:text-[#0f172a] not-print:[#view-toka_&]:w-7.5 not-print:[#view-toka_&]:h-7.5 not-print:[#view-toka_&]:text-[20px]"
                  id="kachi-menu-btn-${kachi.id}"
                  title="মেনু"
                  onclick="toggleKachiMenu('${kachi.id}', event)"
                >
                  ⋮
                </button>
                <div class="kachi-menu-dropdown py-1 px-0 hidden absolute right-0 top-[calc(100%+4px)] bg-[#ffffff] [border:1px_solid_#cbd5e1] [&&]:rounded-md [box-shadow:0_4px_12px_rgba(0,0,0,0.1)] min-w-40 z-100 [&.active]:block" id="kachi-menu-${kachi.id}">
                  ${
                    canViewChalan
                      ? `<button
                          type="button"
                          class="kachi-menu-item py-2 px-3 gap-2 w-full text-left [background:none] [border:none] text-[13px] font-medium text-[#1e293b] cursor-pointer flex items-center [font-family:inherit] [transition:background-color_0.1s_ease] hover:bg-[#f1f5f9] [&.item-danger]:text-[#ef4444] [&.item-danger:hover]:bg-[#fee2e2] not-print:[#view-toka_&]:py-2.25 not-print:[#view-toka_&]:px-3.5 not-print:[#view-toka_&]:text-[14.5px]"
                          onclick="closeAllKachiMenus(); openChalanView('${kachi.id}')"
                        >
                          <span>চালান প্রস্তুত করুন</span>
                        </button>`
                      : ''
                  }
                  ${
                    canEditKachi
                      ? `<button
                          type="button"
                          class="kachi-menu-item py-2 px-3 gap-2 w-full text-left [background:none] [border:none] text-[13px] font-medium text-[#1e293b] cursor-pointer flex items-center [font-family:inherit] [transition:background-color_0.1s_ease] hover:bg-[#f1f5f9] [&.item-danger]:text-[#ef4444] [&.item-danger:hover]:bg-[#fee2e2] not-print:[#view-toka_&]:py-2.25 not-print:[#view-toka_&]:px-3.5 not-print:[#view-toka_&]:text-[14.5px]"
                          onclick="closeAllKachiMenus(); openEditKachiModal('${kachi.id}')"
                        >
                          <span>কাঁচির নাম পরিবর্তন</span>
                        </button>`
                      : ''
                  }
                  ${
                    !canDeleteKachi
                      ? `<button
                          type="button"
                          class="kachi-menu-item item-danger py-2 px-3 gap-2 w-full text-left [background:none] [border:none] text-[13px] font-medium text-[#1e293b] cursor-pointer flex items-center [font-family:inherit] [transition:background-color_0.1s_ease] hover:bg-[#f1f5f9] [&.item-danger]:text-[#ef4444] [&.item-danger:hover]:bg-[#fee2e2] not-print:[#view-toka_&]:py-2.25 not-print:[#view-toka_&]:px-3.5 not-print:[#view-toka_&]:text-[14.5px]"
                          style="opacity: 0.4; cursor: not-allowed;"
                          onclick="closeAllKachiMenus(); window.showToast('আপনার অ্যাকাউন্টে কাঁচি মোছার অনুমতি নেই', 'warning');"
                        >
                          <span>কাঁচি বাতিল (অনুমতি নেই)</span>
                        </button>`
                      : `<button
                          type="button"
                          class="kachi-menu-item item-danger py-2 px-3 gap-2 w-full text-left [background:none] [border:none] text-[13px] font-medium text-[#1e293b] cursor-pointer flex items-center [font-family:inherit] [transition:background-color_0.1s_ease] hover:bg-[#f1f5f9] [&.item-danger]:text-[#ef4444] [&.item-danger:hover]:bg-[#fee2e2] not-print:[#view-toka_&]:py-2.25 not-print:[#view-toka_&]:px-3.5 not-print:[#view-toka_&]:text-[14.5px]"
                          onclick="closeAllKachiMenus(); requestDeleteKachi('${kachi.id}')"
                        >
                          <span>কাঁচি বাতিল (Void)</span>
                        </button>`
                  }
                </div>
              </div>
              <button
                type="button"
                class="kachi-collapse-btn bg-transparent [border:1px_solid_transparent] text-[#64748b] cursor-pointer w-7 h-7 [&&]:rounded-[5px] inline-flex items-center justify-center text-[11px] [transition:background-color_0.12s_ease,color_0.12s_ease] hover:bg-[#e2e8f0] hover:text-[#0f172a] print:hidden! not-print:[#view-toka_&]:w-7.5 not-print:[#view-toka_&]:h-7.5 not-print:[#view-toka_&]:text-[13px]"
                title="${isCollapsed ? 'প্রসারিত করুন' : 'সংকুচিত করুন'}"
                onclick="toggleCollapseKachi('${kachi.id}')"
              >
                <span class="kachi-collapse-arrow inline-block [transition:transform_0.2s_ease] [.kachi-card.is-collapsed_&]:transform-[rotate(-90deg)]">▼</span>
              </button>
            </div>
          </div>
        </div>
        <div class="kachi-body [.kachi-card.is-collapsed_&]:hidden flex flex-col min-w-0 w-full max-w-full overflow-visible">
          <div class="table-wrapper toka-table-scroll-wrapper${isExpanded ? ' expanded-all-rows' : ''} w-full max-w-full overflow-y-auto [-webkit-overflow-scrolling:touch] block max-h-95 relative [border-bottom:1px_solid_#cbd5e1] overflow-x-auto! [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar-track]:bg-[#f1f5f9] [&::-webkit-scrollbar-track]:rounded-sm [&&::-webkit-scrollbar-thumb]:bg-[#cbd5e1] [&&::-webkit-scrollbar-thumb]:rounded-sm [&::-webkit-scrollbar-thumb:hover]:bg-[#94a3b8] [&.expanded-all-rows]:max-h-none! [&.expanded-all-rows]:overflow-y-visible! not-print:[#view-toka_&]:max-h-110 not-print:[#view-toka_&]:min-h-37.5" id="toka-table-wrap-${kachi.id}">
            <table class="kachi-table table-fixed w-full min-w-170 border-collapse text-left text-[13px] [&_th]:py-1.75 [&_th]:px-1.25 [&_th]:bg-[#f8fafc] [&_th]:text-[#14532d] [&_th]:font-extrabold [&_th]:text-[13.5px] [&_th]:[border-bottom:1.5px_solid_#cbd5e1] [&_th]:whitespace-nowrap [&_th]:leading-[1.35] [&_th]:align-middle! [&&_td]:py-1 [&&_td]:px-0.75 [&&_td]:[border-bottom:1px_solid_#f1f5f9] [&&_td]:align-top! [&_tr:hover_td]:bg-[#fafbfc] [&_tr]:whitespace-nowrap not-print:[#view-toka_&]:min-w-197.5 not-print:[#view-toka_&]:text-[15px] not-print:[#view-toka_&_th]:py-2.25! not-print:[#view-toka_&_th]:px-1.25! not-print:[#view-toka_&_th]:text-[15.5px]! not-print:[#view-toka_&_th]:font-extrabold! not-print:[#view-toka_&_th]:leading-[1.35]! not-print:[#view-toka_&_td]:py-1.25 not-print:[#view-toka_&_td]:px-0.75 not-print:[#view-toka_&_td]:align-middle! not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:w-full! not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:min-w-full!">
              <thead>
                <tr>
                  <th class="col-sn [table.kachi-table_&]:w-15.5 [table.kachi-table_&]:min-w-15.5 [table.kachi-table_&]:max-w-15.5 [table.kachi-table_&]:box-border [table.kachi-table_&]:leading-[1.35] [table.kachi-table_&]:py-1.75! [table.kachi-table_&]:px-0.5! [table.kachi-table_&]:text-center! [table.kachi-table_&]:align-middle! [table.kachi-table_&]:text-[13px]! [table.kachi-table_&]:font-extrabold! [table.kachi-table_&]:text-[#14532d]! not-print:[#view-toka_table.kachi-table_&]:w-17 not-print:[#view-toka_table.kachi-table_&]:min-w-17 not-print:[#view-toka_table.kachi-table_&]:max-w-17 not-print:[#view-toka_table.kachi-table_&]:py-2.25! not-print:[#view-toka_table.kachi-table_&]:px-0.5! not-print:[#view-toka_table.kachi-table_&]:text-[15px]!" title="বিরা টোকা দাগ">নং</th>
                  <th class="col-name min-w-53.75! align-top! w-56.25 relative box-border [table.kachi-table_&]:min-w-53.75! [table.kachi-table_&]:text-[13.5px]! [table.kachi-table_&]:font-extrabold! [table.kachi-table_&]:text-[#14532d]! [table.kachi-table_&]:pl-1.5! [table.kachi-table_&]:w-56.25 [table.kachi-table_&]:text-left [table.kachi-table_&]:box-border not-print:[#view-toka_&]:[min-width:256px]! not-print:[#view-toka_&]:w-66.5 not-print:[#view-toka_table.kachi-table_&]:[min-width:256px]! not-print:[#view-toka_table.kachi-table_&]:text-[15.5px]! not-print:[#view-toka_table.kachi-table_&]:pl-2! not-print:[#view-toka_table.kachi-table_&]:w-66.5 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_table.kachi-table_&]:w-auto! not-print:md:[#view-toka_.kachi-card.is-horizontally-full_table.kachi-table_&]:min-w-60!">পাইকারের নাম</th>
                  <th class="col-qty w-19.5 min-w-19.5 max-w-19.5 box-border align-top! [table.kachi-table_&]:text-[14.5px]! [table.kachi-table_&]:font-extrabold! [table.kachi-table_&]:text-[#14532d]! [table.kachi-table_&]:pr-1.5! [table.kachi-table_&]:text-right [table.cust-table_&&]:text-[14.5px]! [table.cust-table_&&]:font-extrabold! [table.cust-table_&&]:text-[#14532d]! [table.cust-table_&&]:pr-1.5! [table.cust-table_&&]:text-right not-print:[#view-toka_&]:w-22.5 not-print:[#view-toka_&]:min-w-22.5 not-print:[#view-toka_&]:max-w-22.5 not-print:[#view-toka_table.kachi-table_&]:text-[16px]! not-print:[#view-toka_table.kachi-table_&]:pr-1.75! not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:w-26 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:min-w-24 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:max-w-30 not-print:lg:[#view-toka_.kachi-card.is-horizontally-full_&]:w-30">বিরা</th>
                  <th class="col-rate w-20.5 min-w-20.5 max-w-20.5 box-border align-top! [table.kachi-table_&]:text-[14.5px]! [table.kachi-table_&]:font-extrabold! [table.kachi-table_&]:text-[#14532d]! [table.kachi-table_&]:pr-1.5! [table.kachi-table_&]:text-right [table.cust-table_&&]:text-[14.5px]! [table.cust-table_&&]:font-extrabold! [table.cust-table_&&]:text-[#14532d]! [table.cust-table_&&]:pr-1.5! [table.cust-table_&&]:text-right not-print:[#view-toka_&]:w-23.5 not-print:[#view-toka_&]:min-w-23.5 not-print:[#view-toka_&]:max-w-23.5 not-print:[#view-toka_table.kachi-table_&]:text-[16px]! not-print:[#view-toka_table.kachi-table_&]:pr-1.75! not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:w-27 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:min-w-24.5 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:max-w-31 not-print:lg:[#view-toka_.kachi-card.is-horizontally-full_&]:w-31">দর</th>
                  <th class="col-total [table.kachi-table_&]:w-24 [table.kachi-table_&]:min-w-24 [table.kachi-table_&]:max-w-24 [table.kachi-table_&]:whitespace-nowrap [table.kachi-table_&]:box-border [table.kachi-table_&]:py-1.75! [table.kachi-table_&]:px-1.5! [table.kachi-table_&]:text-[14.5px]! [table.kachi-table_&]:font-extrabold! [table.kachi-table_&]:text-[#14532d]! [table.kachi-table_&]:text-right! [table.kachi-table_&]:align-middle! [table.kachi-table_&]:leading-[1.35]! w-24 min-w-24 max-w-24 text-right font-extrabold text-[#14532d] text-[13.5px] whitespace-nowrap h-8.5 leading-8.5 box-border pr-1.5! align-top! not-print:[#view-toka_table.kachi-table_&]:w-29 not-print:[#view-toka_table.kachi-table_&]:min-w-29 not-print:[#view-toka_table.kachi-table_&]:max-w-29 not-print:[#view-toka_table.kachi-table_&]:py-2.25! not-print:[#view-toka_table.kachi-table_&]:px-1.75! not-print:[#view-toka_table.kachi-table_&]:text-[16px]! not-print:[#view-toka_&]:w-29 not-print:[#view-toka_&]:min-w-29 not-print:[#view-toka_&]:max-w-29 not-print:[#view-toka_&]:h-10.5 not-print:[#view-toka_&]:leading-10.5 not-print:[#view-toka_&]:text-[17px]! not-print:[#view-toka_&]:font-black! not-print:[#view-toka_&]:pr-1.75! not-print:md:[#view-toka_.kachi-card.is-horizontally-full_table.kachi-table_&]:w-34.5 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_table.kachi-table_&]:min-w-32 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_table.kachi-table_&]:max-w-38.75 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:w-34.5 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:min-w-32 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:max-w-38.75 not-print:lg:[#view-toka_.kachi-card.is-horizontally-full_table.kachi-table_&]:w-38.75 not-print:lg:[#view-toka_.kachi-card.is-horizontally-full_&]:w-38.75">মোট টাকা</th>
                  <th class="col-note w-20 min-w-20 max-w-20 box-border px-0.5! text-center! [table.kachi-table_&]:py-1.75! [table.kachi-table_&]:px-1! [table.kachi-table_&]:text-[13.5px]! [table.kachi-table_&]:font-extrabold! [table.kachi-table_&]:text-[#14532d]! [table.kachi-table_&]:text-center! [table.kachi-table_&]:align-middle! [table.kachi-table_&]:leading-[1.35]! [table.kachi-table_&]:whitespace-nowrap not-print:[#view-toka_&]:w-22.5 not-print:[#view-toka_&]:min-w-22.5 not-print:[#view-toka_&]:max-w-22.5 not-print:[#view-toka_table.kachi-table_&]:py-2.25! not-print:[#view-toka_table.kachi-table_&]:px-1! not-print:[#view-toka_table.kachi-table_&]:text-[15.5px]! not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:w-41.25 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:min-w-33.75 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:max-w-52.5 not-print:lg:[#view-toka_.kachi-card.is-horizontally-full_&]:w-48.75">মন্তব্য</th>
                  <th class="col-add-row w-8 min-w-8 max-w-8 text-center box-border py-1! px-px! align-top! [table.kachi-table_&]:py-1.75! [table.kachi-table_&]:px-0.5! [table.kachi-table_&]:text-center! [table.kachi-table_&]:align-middle! [table.kachi-table_&]:leading-[1.35]! [table.kachi-table_&]:text-[15px]! [table.kachi-table_&]:font-extrabold! [table.kachi-table_&]:text-[#166534] not-print:[#view-toka_&]:w-8.5 not-print:[#view-toka_&]:min-w-8.5 not-print:[#view-toka_&]:max-w-8.5 not-print:[#view-toka_&]:py-1.25! not-print:[#view-toka_&]:px-px! not-print:[#view-toka_table.kachi-table_&]:py-2.25! not-print:[#view-toka_table.kachi-table_&]:px-0.5! not-print:[#view-toka_table.kachi-table_&]:text-[17px]! not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:w-10.5 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:min-w-10.5 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:max-w-10.5 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_table.kachi-table_&]:w-10.5 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_table.kachi-table_&]:min-w-10.5 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_table.kachi-table_&]:max-w-10.5" title="নতুন খালি সারি যোগ করুন">+</th>
                  <th class="col-action w-8.5 min-w-8.5 max-w-8.5 text-center box-border py-1! px-px! align-top! [table.kachi-table_&]:py-1.75! [table.kachi-table_&]:px-0.5! [table.kachi-table_&]:text-center! [table.kachi-table_&]:align-middle! [table.kachi-table_&]:leading-[1.35]! [table.kachi-table_&]:text-[12.5px]! [table.kachi-table_&]:font-extrabold! not-print:[#view-toka_&]:w-9.5 not-print:[#view-toka_&]:min-w-9.5 not-print:[#view-toka_&]:max-w-9.5 not-print:[#view-toka_&]:py-1.25! not-print:[#view-toka_&]:px-px! not-print:[#view-toka_table.kachi-table_&]:py-2.25! not-print:[#view-toka_table.kachi-table_&]:px-0.5! not-print:[#view-toka_table.kachi-table_&]:text-[14px]! not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:w-15 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:min-w-15 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:max-w-15 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_table.kachi-table_&]:w-15 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_table.kachi-table_&]:min-w-15 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_table.kachi-table_&]:max-w-15">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody id="tbody-${kachi.id}">${tbodyInnerHtml}</tbody>
            </table>
          </div>
          <div class="kachi-add-row-area py-1.5 px-2 bg-[#ffffff] [border-top:1px_solid_#f1f5f9] not-print:[#view-toka_&]:py-2 not-print:[#view-toka_&]:px-2.5">
            <div class="kachi-table-footer-controls gap-2 flex items-center justify-between flex-wrap w-full" id="kachi-footer-controls-${kachi.id}">
              <div class="kachi-layout-toggle-group gap-1.5 inline-flex items-center flex-wrap print:hidden! not-print:max-md:[#view-toka_&]:w-full">
                <button
                  type="button"
                  class="btn-toggle-kachi-rows${isExpanded ? ' is-active' : ''} py-1.75 px-3 gap-1.25 inline-flex items-center justify-center bg-[#f8fafc] [border:1px_solid_#cbd5e1] [&&]:rounded-md text-[13px] font-bold [font-family:inherit] text-[#334155] cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease] whitespace-nowrap shrink-0 hover:bg-[#f0fdf4] hover:border-[#86efac] hover:text-[#14532d] [&.is-active]:bg-[#15803d] [&.is-active]:border-[#14532d] [&.is-active]:text-[#ffffff] [&.is-active]:font-extrabold print:hidden! not-print:[#view-toka_&]:py-2 not-print:[#view-toka_&]:px-3.25 not-print:[#view-toka_&]:text-[13.5px] not-print:[#view-toka_&]:min-h-9.5 not-print:max-md:[#view-toka_&]:p-2 not-print:max-md:[#view-toka_&]:flex-[1_1_0] not-print:max-md:[#view-toka_&]:min-h-10.5 not-print:max-md:[#view-toka_&]:text-[13px]"
                  id="btn-toggle-rows-${kachi.id}"
                  onclick="toggleKachiRowsExpand('${kachi.id}')"
                  title="${isExpanded ? 'স্বাভাবিক উচ্চতায় ফিরিয়ে আনুন' : 'সব এন্ট্রি লম্বালম্বিভাবে (Vertically Full) দেখুন'}"
                >
                  ${isExpanded ? '' + icon('check') + ' Vertically Full' : '' + icon('moveV') + ' Vertically Full'}
                </button>
                <button
                  type="button"
                  class="btn-toggle-kachi-horiz${isHorizFull ? ' is-active' : ''} py-1.75 px-3 gap-1.25 inline-flex items-center justify-center bg-[#f8fafc] [border:1px_solid_#cbd5e1] [&&]:rounded-md text-[13px] font-bold [font-family:inherit] text-[#334155] cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease] whitespace-nowrap shrink-0 hover:bg-[#f0fdf4] hover:border-[#86efac] hover:text-[#14532d] [&.is-active]:bg-[#15803d] [&.is-active]:border-[#14532d] [&.is-active]:text-[#ffffff] [&.is-active]:font-extrabold print:hidden! not-print:[#view-toka_&]:py-2 not-print:[#view-toka_&]:px-3.25 not-print:[#view-toka_&]:text-[13.5px] not-print:[#view-toka_&]:min-h-9.5 not-print:max-md:[#view-toka_&]:p-2 not-print:max-md:[#view-toka_&]:flex-[1_1_0] not-print:max-md:[#view-toka_&]:min-h-10.5 not-print:max-md:[#view-toka_&]:text-[13px]"
                  id="btn-toggle-horiz-${kachi.id}"
                  onclick="toggleKachiHorizontalExpand('${kachi.id}')"
                  title="${isHorizFull ? 'সাধারণ প্রস্থে ফিরিয়ে আনুন' : 'আড়াআড়িভাবে সম্পূর্ণ স্ক্রিনে (Horizontally Full) দেখুন'}"
                >
                  ${isHorizFull ? '' + icon('check') + ' Horizontally Full' : '' + icon('moveH') + ' Horizontally Full'}
                </button>
              </div>
              ${
                canCreateToka
                  ? `<button type="button" class="btn-add-row-full py-1.5 px-3 gap-1.5 w-full text-[13px] font-bold [font-family:inherit] text-[#166534] bg-[#f0fdf4] [border:1px_dashed_#86efac] [&&]:rounded-[5px] cursor-pointer flex items-center justify-center [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease] hover:bg-[#dcfce7] hover:border-[#166534] hover:text-[#14532d] print:hidden! not-print:[#view-toka_&]:py-2.25 not-print:[#view-toka_&]:px-3.5 not-print:[#view-toka_&]:text-[15.5px] not-print:[#view-toka_&]:font-bold not-print:[#view-toka_.kachi-table-footer-controls_&]:w-auto not-print:[#view-toka_.kachi-table-footer-controls_&]:flex-[1_1_170px] not-print:max-md:[#view-toka_&]:w-full not-print:max-md:[#view-toka_&]:min-h-11" onclick="addRow('${kachi.id}')">
                      + নতুন রো যোগ করুন
                    </button>`
                  : ''
              }
            </div>
          </div>
          <div class="kachi-total-summary py-2 px-3.5 flex justify-end items-center bg-[#f0fdf4] [border-top:1.5px_solid_#bbf7d0] rounded-bl-[7px] rounded-br-[7px] not-print:[#view-toka_&]:py-2.5 not-print:[#view-toka_&]:px-3.5">
            <div class="kachi-total-summary-line gap-2 inline-flex items-center justify-end text-[14px] text-[#1e293b] w-full flex-wrap not-print:[#view-toka_&]:gap-2.5 not-print:[#view-toka_&]:text-[16px] not-print:max-md:[#view-toka_&]:gap-1.75 not-print:max-md:[#view-toka_&]:justify-start">
              <span class="summary-item [.kachi-total-summary-line_&]:gap-1.25 [.kachi-total-summary-line_&]:inline-flex [.kachi-total-summary-line_&]:items-center gap-1 flex flex-col"><span class="kachi-total-label [.kachi-total-summary-line_&]:text-[13px] [.kachi-total-summary-line_&]:font-bold [.kachi-total-summary-line_&]:text-[#166534] not-print:[#view-toka_.kachi-total-summary-line_&]:text-[15.5px] not-print:[#view-toka_.kachi-total-summary-line_&]:font-extrabold">মোট বিরা:</span> <strong class="kachi-total-val [.kachi-total-summary-line_&]:text-[14.5px] [.kachi-total-summary-line_&]:font-extrabold [.kachi-total-summary-line_&]:text-[#0f172a] [.kachi-total-summary-line_&.highlight]:text-[#14532d] [.kachi-total-summary-line_&.highlight]:text-[15.5px] not-print:[#view-toka_.kachi-total-summary-line_&]:text-[17.5px] not-print:[#view-toka_.kachi-total-summary-line_&]:font-extrabold not-print:[#view-toka_.kachi-total-summary-line_&.highlight]:text-[19.5px] not-print:[#view-toka_.kachi-total-summary-line_&.highlight]:font-black" id="kachi-qty-${kachi.id}">${toBengaliNumber(kachiQty)}</strong></span>
              <span class="summary-sep [.kachi-total-summary-line_&]:my-0 [.kachi-total-summary-line_&]:mx-1 [.kachi-total-summary-line_&]:text-[#94a3b8] [.kachi-total-summary-line_&]:font-semibold [.kachi-total-summary-line_&]:[user-select:none]">|</span>
              <span class="summary-item [.kachi-total-summary-line_&]:gap-1.25 [.kachi-total-summary-line_&]:inline-flex [.kachi-total-summary-line_&]:items-center gap-1 flex flex-col"><span class="kachi-total-label [.kachi-total-summary-line_&]:text-[13px] [.kachi-total-summary-line_&]:font-bold [.kachi-total-summary-line_&]:text-[#166534] not-print:[#view-toka_.kachi-total-summary-line_&]:text-[15.5px] not-print:[#view-toka_.kachi-total-summary-line_&]:font-extrabold">মোট এন্ট্রি:</span> <strong class="kachi-total-val [.kachi-total-summary-line_&]:text-[14.5px] [.kachi-total-summary-line_&]:font-extrabold [.kachi-total-summary-line_&]:text-[#0f172a] [.kachi-total-summary-line_&.highlight]:text-[#14532d] [.kachi-total-summary-line_&.highlight]:text-[15.5px] not-print:[#view-toka_.kachi-total-summary-line_&]:text-[17.5px] not-print:[#view-toka_.kachi-total-summary-line_&]:font-extrabold not-print:[#view-toka_.kachi-total-summary-line_&.highlight]:text-[19.5px] not-print:[#view-toka_.kachi-total-summary-line_&.highlight]:font-black" id="kachi-rows-count-${kachi.id}">${toBengaliNumber(rowCount)}</strong></span>
              <span class="summary-sep [.kachi-total-summary-line_&]:my-0 [.kachi-total-summary-line_&]:mx-1 [.kachi-total-summary-line_&]:text-[#94a3b8] [.kachi-total-summary-line_&]:font-semibold [.kachi-total-summary-line_&]:[user-select:none]">|</span>
              <span class="summary-item [.kachi-total-summary-line_&]:gap-1.25 [.kachi-total-summary-line_&]:inline-flex [.kachi-total-summary-line_&]:items-center gap-1 flex flex-col"><span class="kachi-total-label [.kachi-total-summary-line_&]:text-[13px] [.kachi-total-summary-line_&]:font-bold [.kachi-total-summary-line_&]:text-[#166534] not-print:[#view-toka_.kachi-total-summary-line_&]:text-[15.5px] not-print:[#view-toka_.kachi-total-summary-line_&]:font-extrabold">মোট টাকা:</span> <strong class="kachi-total-val highlight [.kachi-total-summary-line_&]:text-[14.5px] [.kachi-total-summary-line_&]:font-extrabold [.kachi-total-summary-line_&]:text-[#0f172a] [.kachi-total-summary-line_&.highlight]:text-[#14532d] [.kachi-total-summary-line_&.highlight]:text-[15.5px] not-print:[#view-toka_.kachi-total-summary-line_&]:text-[17.5px] not-print:[#view-toka_.kachi-total-summary-line_&]:font-extrabold not-print:[#view-toka_.kachi-total-summary-line_&.highlight]:text-[19.5px] not-print:[#view-toka_.kachi-total-summary-line_&.highlight]:font-black" id="kachi-total-${kachi.id}">${formatCurrency(kachiTotal)}</strong></span>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  const remainingKachis = kachis.length - visibleKachiCount;
  const loadMoreKachisHtml =
    remainingKachis > 0
      ? `
      <div style="grid-column: 1 / -1; text-align: center; padding: 14px; background: #f8fafc; border: 1.5px dashed #86efac; border-radius: 8px;">
        <button
          type="button"
          class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
          onclick="window.loadMoreTokaKachis()"
          style="font-weight: 800; color: #166534; background: #f0fdf4; border: 1.5px solid #16a34a; padding: 8px 22px; font-size: 14px;"
        >
          ${icon('arrowDown')} আরও ${toBengaliNumber(remainingKachis)} টি কাঁচি দেখুন (মোট ${toBengaliNumber(kachis.length)} টি)
        </button>
      </div>
    `
      : '';

  listContainer.innerHTML = cardsHtmlParts.join('') + loadMoreKachisHtml;
  updateTotals();

  Object.keys(tableScrolls).forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.scrollTop = tableScrolls[id];
  });
  if (window.scrollY !== scrollY || window.scrollX !== scrollX) {
    window.scrollTo(scrollX, scrollY);
  }
}

/**
 * Real-time bidirectional numeric handler for quantity and rate
 */
export function handleNumericInput(
  inputElem: HTMLInputElement,
  kachiId: string,
  rowId: string,
  field: 'quantity' | 'rate'
): void {
  const rawVal = inputElem.value;
  let bengaliVal = englishToBengaliDigits(rawVal);
  bengaliVal = bengaliVal.replace(/[^০-৯0-9.,]/g, '');

  if (inputElem.value !== bengaliVal) {
    const selStart = inputElem.selectionStart;
    inputElem.value = bengaliVal;
    if (selStart !== null) {
      try {
        inputElem.setSelectionRange(selStart, selStart);
      } catch {
        // Ignore for unsupported elements
      }
    }
  }

  const numericVal = parseBengaliOrEnglishNumber(bengaliVal);
  const kachi = storageService.findKachiById(kachiId);
  if (!kachi) return;

  const row = kachi.rows.find((r) => r.id === rowId);
  if (!row || row.isVoided) return;

  const tempRow = { ...row, [field]: numericVal };
  const rowTotal = calculateRowTotal(tempRow.quantity, tempRow.rate);
  storageService.updateRowLiveField(kachiId, rowId, field, numericVal, rowTotal);

  const rowTotalElem = document.getElementById(`row-total-${rowId}`);
  if (rowTotalElem) {
    const formatted = formatCurrency(rowTotal);
    if (rowTotalElem.textContent !== formatted) {
      rowTotalElem.textContent = formatted;
    }
  }

  const visibleRows = authService.isAuthenticated()
    ? kachi.rows.filter((r) => !r.isVoided && storageService.canAccessRowForCurrentUser(r, kachi))
    : kachi.rows;
  const kachiTotal = calculateKachiTotal({ rows: visibleRows });
  const formattedKachiTotal = formatCurrency(kachiTotal);
  const kachiTotalElem = document.getElementById(`kachi-total-${kachiId}`);
  if (kachiTotalElem && kachiTotalElem.textContent !== formattedKachiTotal) {
    kachiTotalElem.textContent = formattedKachiTotal;
  }

  const headerSubtotalElem = document.getElementById(`kachi-header-subtotal-${kachiId}`);
  if (headerSubtotalElem && headerSubtotalElem.textContent !== formattedKachiTotal) {
    headerSubtotalElem.textContent = formattedKachiTotal;
  }

  const kachiQty = calculateKachiQuantity({ rows: visibleRows });
  const formattedQty = toBengaliNumber(kachiQty);
  const kachiQtyElem = document.getElementById(`kachi-qty-${kachiId}`);
  if (kachiQtyElem && kachiQtyElem.textContent !== formattedQty) {
    kachiQtyElem.textContent = formattedQty;
  }

  updateTotals();
  storageService.scheduleDebouncedSaveKachis(150);
}

export function updateRowField(kachiId: string, rowId: string, field: 'quantity' | 'rate', val: string): void {
  const parsed = parseBengaliOrEnglishNumber(val);
  const updatedRow = storageService.updateRow(kachiId, rowId, {
    [field]: parsed
  });
  if (!updatedRow) return;

  const rowTotal = updatedRow.total || 0;
  const rowTotalElem = document.getElementById(`row-total-${rowId}`);
  if (rowTotalElem) {
    rowTotalElem.textContent = formatCurrency(rowTotal);
  }

  const kachi = storageService.findKachiById(kachiId);
  if (kachi) {
    const visibleRows = authService.isAuthenticated()
      ? kachi.rows.filter((r) => !r.isVoided && storageService.canAccessRowForCurrentUser(r, kachi))
      : kachi.rows;
    const kachiTotal = calculateKachiTotal({ rows: visibleRows });
    const kachiTotalElem = document.getElementById(`kachi-total-${kachiId}`);
    if (kachiTotalElem) {
      kachiTotalElem.textContent = formatCurrency(kachiTotal);
    }
    const headerSubtotalElem = document.getElementById(`kachi-header-subtotal-${kachiId}`);
    if (headerSubtotalElem) {
      headerSubtotalElem.textContent = formatCurrency(kachiTotal);
    }
    const kachiQty = calculateKachiQuantity({ rows: visibleRows });
    const kachiQtyElem = document.getElementById(`kachi-qty-${kachiId}`);
    if (kachiQtyElem) {
      kachiQtyElem.textContent = toBengaliNumber(kachiQty);
    }
  }

  if (field === 'quantity' && updatedRow.dagGroupId) {
    const changed = recalculateDagGroup(kachiId, updatedRow.dagGroupId, false);
    if (changed) {
      storageService.saveKachis();
      const currentKachi = storageService.findKachiById(kachiId);
      if (currentKachi) {
        currentKachi.rows.forEach((r) => {
          if (r.dagGroupId === updatedRow.dagGroupId) {
            const bt = document.getElementById(`bira-toka-${r.id}`) as HTMLInputElement | null;
            if (bt) {
              if (r.isBiraTokaFound) {
                bt.classList.add('is-found');
              } else {
                bt.classList.remove('is-found');
              }
            }
          }
        });
      }
    }
  }

  updateTotals();
  storageService.saveKachis();
}

/**
 * Auto-Save debounce management for customer typing
 */
const customerAutoSaveTimers = new Map<string, ReturnType<typeof setTimeout>>();

function clearCustomerAutoSaveTimer(rowId: string): void {
  const t = customerAutoSaveTimers.get(rowId);
  if (t !== undefined) {
    clearTimeout(t);
    customerAutoSaveTimers.delete(rowId);
  }
}

export function flushPendingCustomerCommits(): void {
  for (const [rowId, timer] of customerAutoSaveTimers.entries()) {
    clearTimeout(timer);
    const kachis = storageService.getKachis();
    for (const kachi of kachis) {
      const row = kachi.rows.find((r) => r.id === rowId);
      if (row) {
        commitCustomerForRow(kachi.id, row.id, row.customer);
        break;
      }
    }
  }
  customerAutoSaveTimers.clear();

  if (document.activeElement && document.activeElement.id && document.activeElement.id.startsWith('cust-input-')) {
    const rowId = document.activeElement.id.replace('cust-input-', '');
    const val = (document.activeElement as HTMLInputElement).value;
    const kachis = storageService.getKachis();
    for (const kachi of kachis) {
      const row = kachi.rows.find((r) => r.id === rowId);
      if (row) {
        commitCustomerForRow(kachi.id, row.id, val);
        break;
      }
    }
  }
  storageService.flushPendingSaves();
}

/**
 * Universal safe flush function to guarantee zero data loss
 * Flushes active customer edits, blurs active inputs, and commits memory state synchronously to LocalStorage.
 */
export function flushAllPendingDataSaves(): void {
  flushPendingCustomerCommits();
  if (typeof document !== 'undefined' && document.activeElement && (document.activeElement as HTMLElement).id) {
    const el = document.activeElement as HTMLInputElement;
    const id = el.id || '';
    if (
      id.startsWith('qty-input-') ||
      id.startsWith('rate-input-') ||
      id.startsWith('bira-toka-') ||
      id.startsWith('note-input-') ||
      id.startsWith('cust-input-')
    ) {
      try {
        el.blur();
      } catch {
        // ignore in non-browser context
      }
    }
  }
  storageService.flushPendingSaves();
}

export function updateCustomerRowInfoBadge(rowId: string, _cust?: Customer): void {
  const inlineCode = document.getElementById(`cust-code-inline-${rowId}`);
  if (inlineCode) {
    inlineCode.remove();
  }
  const badge = document.getElementById(`cust-info-badge-${rowId}`);
  if (!badge) return;
  badge.innerHTML = '';
  badge.style.display = 'none';
}

export function commitCustomerForRow(kachiId: string, rowId: string, rawVal?: string): void {
  clearCustomerAutoSaveTimer(rowId);
  const kachi = storageService.findKachiById(kachiId);
  if (!kachi) return;

  const row = kachi.rows.find((r) => r.id === rowId);
  if (!row || row.isVoided) return;

  if (!row.recordedBy || !row.recordedBy.trim()) {
    row.recordedBy = storageService.getActiveAuthorName();
  }

  const inputEl = document.getElementById(`cust-input-${rowId}`) as HTMLInputElement | null;
  const textVal = rawVal !== undefined ? rawVal : (inputEl ? inputEl.value : row.customer);
  const parsed = parsePaikarInputText(textVal);
  const trimmed = parsed.rawTrimmed;
  const cleanInputName = parsed.hasCodeSuffix ? parsed.namePart : trimmed;

  let customerId = '';
  let customerName = '';

  if (trimmed) {
    // 1. Try finding by exact code, name, or "Name, Code" display format
    let found = storageService.findCustomerByNameOrCode(trimmed);
    if (!found) {
      const searchQ = cleanInputName || trimmed;
      const matches = storageService.searchCustomersForToka(searchQ);
      if (matches.length > 0) {
        found = matches[0];
      }
    }

    if (found) {
      customerId = found.customerId;
      customerName = found.name;
      if (inputEl) {
        inputEl.value = formatPaikarDisplayValue(found.name, found.customerCode);
      }
      updateCustomerRowInfoBadge(rowId, found);
    } else {
      // 2. Check if user entered digits / code
      const strippedDigits = bengaliToEnglishDigits(cleanInputName).toLowerCase().replace(/^[cp][-_]?/, '');
      const isCodeLike = /^\d+$/.test(strippedDigits);
      if (isCodeLike) {
        // Unknown or invalid code!
        customerId = '';
        customerName = cleanInputName;
        updateCustomerRowInfoBadge(rowId, undefined);
        showToast(`পাইকার পাওয়া যায়নি (কোড: "${cleanInputName}")`, 'warning');
      } else {
        // Name not in customer database: DO NOT auto-create customer!
        // New customer can ONLY be created by clicking the 'সংরক্ষণ' button.
        customerId = '';
        customerName = cleanInputName;
        if (parsed.hasCodeSuffix && inputEl) {
          inputEl.value = cleanInputName;
        }
        updateCustomerRowInfoBadge(rowId, undefined);
      }
    }
  } else {
    customerId = '';
    customerName = '';
    if (inputEl && inputEl.value !== '') {
      inputEl.value = '';
    }
    updateCustomerRowInfoBadge(rowId, undefined);
  }

  const saveBtn = document.getElementById(`btn-save-cust-${rowId}`);
  if (saveBtn) {
    const strippedDigits = bengaliToEnglishDigits(customerName).toLowerCase().replace(/^[cp][-_]?/, '');
    const isCodeLike = /^\d+$/.test(strippedDigits);
    saveBtn.style.display = customerName && !customerId && !isCodeLike ? 'inline-flex' : 'none';
  }

  storageService.updateRow(kachiId, rowId, {
    customer: customerName,
    customerId: customerId
  });
  updateCustomerCountBadge();
}

export function handleCustomerInputFocus(kachiId: string, rowId: string): void {
  closeAllAutocompleteDropdowns(rowId);
  clearDropdownCloseTimer(rowId);
  const input = document.getElementById(`cust-input-${rowId}`) as HTMLInputElement | null;
  const val = input ? input.value : '';
  const parsed = parsePaikarInputText(val);
  const existing = parsed.rawTrimmed ? storageService.findCustomerByNameOrCode(parsed.rawTrimmed) : undefined;
  const searchQuery = parsed.hasCodeSuffix || existing ? parsed.namePart : val;
  renderAutocompleteDropdown(kachiId, rowId, searchQuery, undefined, existing);
}

export function handleCustomerInputClick(kachiId: string, rowId: string): void {
  const drop = document.getElementById(`ac-drop-${rowId}`);
  if (!drop || !drop.classList.contains('active')) {
    handleCustomerInputFocus(kachiId, rowId);
  }
}

export function handleCustomerInput(kachiId: string, rowId: string, val: string): void {
  const kachi = storageService.findKachiById(kachiId);
  if (!kachi) return;

  const row = kachi.rows.find((r) => r.id === rowId);
  if (!row || row.isVoided) return;

  if (!row.recordedBy || !row.recordedBy.trim()) {
    row.recordedBy = storageService.getActiveAuthorName();
  }

  const parsed = parsePaikarInputText(val);
  const trimmed = parsed.rawTrimmed;
  const searchQuery = parsed.hasCodeSuffix ? parsed.namePart : trimmed;
  const saveBtn = document.getElementById(`btn-save-cust-${rowId}`);
  let resolvedCustomerId = '';
  let existing: Customer | undefined = undefined;
  let matches: Customer[] | undefined = undefined;

  if (trimmed) {
    existing = storageService.findCustomerByNameOrCode(trimmed);
    matches = storageService.searchCustomersForToka(searchQuery);
    if (!existing && matches.length === 1) {
      existing = matches[0];
    }

    if (existing) {
      resolvedCustomerId = existing.customerId;
      if (saveBtn && saveBtn.style.display !== 'none') saveBtn.style.display = 'none';
      updateCustomerRowInfoBadge(rowId, existing);
    } else {
      resolvedCustomerId = '';
      const isCodeLike = /^\d+$/.test(bengaliToEnglishDigits(searchQuery).toLowerCase().replace(/^[cp][-_]?/, ''));
      const desiredBtnDisplay = isCodeLike || !searchQuery ? 'none' : 'inline-flex';
      if (saveBtn && saveBtn.style.display !== desiredBtnDisplay) saveBtn.style.display = desiredBtnDisplay;
      updateCustomerRowInfoBadge(rowId, undefined);
    }
  } else {
    resolvedCustomerId = '';
    if (saveBtn && saveBtn.style.display !== 'none') saveBtn.style.display = 'none';
    updateCustomerRowInfoBadge(rowId, undefined);
  }

  const cleanLiveCustomer = existing ? existing.name : (parsed.hasCodeSuffix ? parsed.namePart : val);
  storageService.updateRowLiveCustomer(kachiId, rowId, cleanLiveCustomer, resolvedCustomerId);
  storageService.scheduleDebouncedSaveKachis(150);
  clearCustomerAutoSaveTimer(rowId);

  renderAutocompleteDropdown(kachiId, rowId, searchQuery, matches, existing);
}

let focusedDropdownIndex = -1;
let currentDropdownRowId: string | null = null;

export function handleCustomerInputKeyDown(
  event: KeyboardEvent,
  kachiId: string,
  rowId: string,
  val: string
): void {
  const drop = document.getElementById(`ac-drop-${rowId}`);
  const isDropActive = drop && drop.classList.contains('active');
  const items = drop ? Array.from(drop.querySelectorAll<HTMLElement>('.autocomplete-item')) : [];

  if (event.key === 'ArrowDown' && isDropActive && items.length > 0) {
    event.preventDefault();
    focusedDropdownIndex = (focusedDropdownIndex + 1) % items.length;
    items.forEach((it, idx) => {
      it.classList.toggle('is-focused', idx === focusedDropdownIndex);
      if (idx === focusedDropdownIndex) it.scrollIntoView({ block: 'nearest' });
    });
    return;
  }

  if (event.key === 'ArrowUp' && isDropActive && items.length > 0) {
    event.preventDefault();
    focusedDropdownIndex = (focusedDropdownIndex - 1 + items.length) % items.length;
    items.forEach((it, idx) => {
      it.classList.toggle('is-focused', idx === focusedDropdownIndex);
      if (idx === focusedDropdownIndex) it.scrollIntoView({ block: 'nearest' });
    });
    return;
  }

  if (event.key === 'Enter') {
    event.preventDefault();
    if (isDropActive && focusedDropdownIndex >= 0 && focusedDropdownIndex < items.length) {
      items[focusedDropdownIndex].dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      return;
    }
    if (drop) drop.classList.remove('active');
    commitCustomerForRow(kachiId, rowId, val);

    const nextInput = document.getElementById(`qty-input-${rowId}`) as HTMLInputElement | null;
    if (nextInput) {
      nextInput.focus();
      nextInput.select();
    }
    return;
  }

  if (event.key === 'Tab') {
    if (isDropActive && focusedDropdownIndex >= 0 && focusedDropdownIndex < items.length) {
      items[focusedDropdownIndex].dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      return;
    }
    if (drop) drop.classList.remove('active');
    commitCustomerForRow(kachiId, rowId, val);
    return;
  }

  if (event.key === 'Escape') {
    if (drop) drop.classList.remove('active');
    focusedDropdownIndex = -1;
    return;
  }

  if (
    event.key === 'ArrowUp' ||
    event.key === 'ArrowDown' ||
    event.key === 'ArrowLeft' ||
    event.key === 'ArrowRight'
  ) {
    if (drop && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      drop.classList.remove('active');
    }
    handleTokaCellKeyDown(event, kachiId, rowId, 1);
  }
}

const dropdownCloseTimers = new Map<string, ReturnType<typeof setTimeout>>();

function clearDropdownCloseTimer(rowId: string): void {
  const t = dropdownCloseTimers.get(rowId);
  if (t !== undefined) {
    clearTimeout(t);
    dropdownCloseTimers.delete(rowId);
  }
}

export function closeAllAutocompleteDropdowns(exceptRowId?: string): void {
  if (typeof document === 'undefined') return;
  const activeDrops = document.querySelectorAll<HTMLElement>('.autocomplete-dropdown.active');
  activeDrops.forEach((drop) => {
    const dropRowId = drop.id.startsWith('ac-drop-') ? drop.id.slice('ac-drop-'.length) : '';
    if (exceptRowId && dropRowId === exceptRowId) return;
    if (dropRowId) clearDropdownCloseTimer(dropRowId);
    drop.classList.remove('active');
  });
}

function positionAutocompleteDropdown(rowId: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const input = document.getElementById(`cust-input-${rowId}`) as HTMLInputElement | null;
  const drop = document.getElementById(`ac-drop-${rowId}`) as HTMLElement | null;
  if (!input || !drop) return;

  const rect = input.getBoundingClientRect();
  if (!rect || (rect.width === 0 && rect.height === 0)) {
    return; // headless JSDOM fallback keeps default CSS positioning
  }

  const vv = window.visualViewport;
  const vw = vv ? vv.width : (window.innerWidth || document.documentElement.clientWidth || 1024);
  const vh = vv ? vv.height : (window.innerHeight || document.documentElement.clientHeight || 768);
  const vpLeft = vv ? vv.offsetLeft : 0;
  const vpTop = vv ? vv.offsetTop : 0;
  const layoutVh = window.innerHeight || document.documentElement.clientHeight || vh;

  const targetWidth = Math.min(Math.max(rect.width + 60, 300), Math.min(440, vw - 24));
  const left = Math.max(vpLeft + 12, Math.min(rect.left, vpLeft + vw - targetWidth - 12));

  drop.style.position = 'fixed';
  drop.style.left = `${Math.round(left)}px`;
  drop.style.right = 'auto';
  drop.style.width = `${Math.round(targetWidth)}px`;
  drop.style.minWidth = `${Math.round(targetWidth)}px`;
  drop.style.maxWidth = `${Math.max(240, vw - 24)}px`;
  drop.style.zIndex = '1500';

  const spaceBelow = vpTop + vh - rect.bottom - 10;
  const spaceAbove = rect.top - vpTop - 10;
  const desiredMaxH = 340;
  const measuredH = drop.scrollHeight > 0 ? Math.min(desiredMaxH, drop.scrollHeight + 8) : 220;
  const minRequiredBelow = Math.min(180, measuredH);

  if (spaceBelow >= minRequiredBelow || spaceBelow >= spaceAbove) {
    drop.style.top = `${Math.round(rect.bottom + 4)}px`;
    drop.style.bottom = 'auto';
    drop.style.maxHeight = `${Math.max(120, Math.min(desiredMaxH, spaceBelow))}px`;
  } else {
    drop.style.top = 'auto';
    drop.style.bottom = `${Math.round(layoutVh - rect.top + 4)}px`;
    drop.style.maxHeight = `${Math.max(120, Math.min(desiredMaxH, spaceAbove))}px`;
  }
}

let autocompleteViewportListenersBound = false;
function ensureAutocompleteViewportListeners(): void {
  if (autocompleteViewportListenersBound || typeof window === 'undefined') return;
  autocompleteViewportListenersBound = true;
  const syncActiveDrop = (e?: Event) => {
    const activeDrops = document.querySelectorAll<HTMLElement>('.autocomplete-dropdown.active');
    if (activeDrops.length === 0) return;
    for (let i = 0; i < activeDrops.length; i++) {
      const activeDrop = activeDrops[i];
      if (e && e.target instanceof Node && activeDrop.contains(e.target)) {
        continue;
      }
      const id = activeDrop.id || '';
      if (id.startsWith('ac-drop-')) {
        positionAutocompleteDropdown(id.slice('ac-drop-'.length));
      }
    }
  };
  window.addEventListener('scroll', syncActiveDrop, { passive: true, capture: true });
  window.addEventListener('resize', syncActiveDrop, { passive: true });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncActiveDrop, { passive: true });
    window.visualViewport.addEventListener('scroll', syncActiveDrop, { passive: true });
  }
}

export function handleCustomerInputBlur(kachiId: string, rowId: string, val: string): void {
  clearDropdownCloseTimer(rowId);
  const timer = setTimeout(() => {
    dropdownCloseTimers.delete(rowId);
    const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
    if (activeEl && activeEl.id === `cust-input-${rowId}`) {
      return;
    }
    const drop = document.getElementById(`ac-drop-${rowId}`);
    if (drop) drop.classList.remove('active');
  }, 160);
  dropdownCloseTimers.set(rowId, timer);

  commitCustomerForRow(kachiId, rowId, val);
  storageService.flushPendingSaves();
}

export function renderAutocompleteDropdown(
  kachiId: string,
  rowId: string,
  query: string,
  precomputedMatches?: Customer[],
  precomputedExisting?: Customer
): void {
  const drop = document.getElementById(`ac-drop-${rowId}`);
  if (!drop) return;

  closeAllAutocompleteDropdowns(rowId);
  clearDropdownCloseTimer(rowId);
  ensureAutocompleteViewportListeners();
  currentDropdownRowId = rowId;
  focusedDropdownIndex = -1;

  const parsedQuery = parsePaikarInputText(query);
  const effectiveQuery = parsedQuery.hasCodeSuffix ? parsedQuery.namePart : query;
  const matches = precomputedMatches ?? storageService.searchCustomersForToka(effectiveQuery);
  lastResolvedDropdownCustMap.clear();
  const htmlParts: string[] = [];

  if (matches.length > 0) {
    for (let idx = 0; idx < matches.length; idx++) {
      const cust = matches[idx];
      lastResolvedDropdownCustMap.set(cust.customerId, cust);
      const codeBn = formatPaikarCodeBengali(cust.customerCode);
      htmlParts.push(`
        <div class="autocomplete-item [&.is-focused]:bg-[#dcfce7]! [&.is-focused]:text-[#15803d]! [&.is-focused]:font-bold! py-2.5 px-3 gap-2 cursor-pointer flex justify-between items-center [border-bottom:1px_solid_#f1f5f9] [transition:background-color_0.1s_ease] hover:bg-[#f0f9ff] not-print:[#view-toka_&]:py-3 not-print:[#view-toka_&]:px-3.75" data-index="${idx}" data-cust-id="${escapeHtml(cust.customerId)}">
          <div class="autocomplete-item-name font-semibold text-[#0f172a] text-[14px] not-print:[#view-toka_&]:text-[18px]! not-print:[#view-toka_&]:font-bold! not-print:[#view-toka_&]:leading-[1.4]! not-print:[#view-toka_&]:whitespace-normal! not-print:[#view-toka_&]:[word-break:break-word]!" style="padding: 2px 0; font-size: 18px; line-height: 1.4; font-weight: 700; color: #0f172a; white-space: normal; word-break: break-word;">
            ${escapeHtml(cust.name)}${codeBn ? `<span style="color: #15803d; font-size: 16px; font-weight: 800;">, ${codeBn}</span>` : ''}
          </div>
        </div>
      `);
    }
  }

  const trimmed = (effectiveQuery || '').trim();
  if (trimmed) {
    const strippedDigits = bengaliToEnglishDigits(trimmed).toLowerCase().replace(/^[cp][-_]?/, '');
    const isCodeLike = /^\d+$/.test(strippedDigits);
    let existing = precomputedExisting !== undefined
      ? precomputedExisting
      : storageService.findCustomerByNameOrCode(query) || storageService.findCustomerByNameOrCode(trimmed);
    if (!existing && matches.length === 1) {
      existing = matches[0];
    }

    if (!existing) {
      if (isCodeLike && matches.length === 0) {
        htmlParts.push(`
          <div class="autocomplete-not-found not-print:[#view-toka_&]:py-2.5! not-print:[#view-toka_&]:px-3! not-print:[#view-toka_&]:text-[14.5px]!" style="padding: 10px 12px; color: #b91c1c; font-size: 14.5px; font-weight: 700; background: #fef2f2; border: 1px solid #fecaca; border-radius: 4px; margin: 4px; display: flex; align-items: center; gap: 6px;">
            ${icon('alert')} পাইকার পাওয়া যায়নি (কোড: <strong>${escapeHtml(trimmed)}</strong>)
          </div>
        `);
      } else if (!isCodeLike && matches.length === 0) {
        htmlParts.push(`
          <div class="autocomplete-new-notice py-2 px-3 bg-[#f8fafc] [border-top:1px_solid_#e2e8f0] text-[12px] text-[#0284c7] font-medium not-print:[#view-toka_&]:py-2.5! not-print:[#view-toka_&]:px-3! not-print:[#view-toka_&]:text-[14.5px]!" style="padding: 10px 12px; color: #1e40af; font-size: 14.5px; font-weight: 600; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 4px; margin: 4px; display: flex; align-items: center; justify-content: space-between; gap: 6px;">
            <span>নতুন নাম: "<strong>${escapeHtml(trimmed)}</strong>" (তালিকায় যোগ করতে পাশে <strong>'সংরক্ষণ'</strong> চাপুন)</span>
          </div>
        `);
      }
    }
  }

  drop.innerHTML = htmlParts.join('');
  drop.onmousedown = function (e) {
    const target = (e.target as HTMLElement | null)?.closest('.autocomplete-item') as HTMLElement | null;
    if (!target) return;
    e.preventDefault();
    const custId = target.dataset.custId || '';
    const cust = lastResolvedDropdownCustMap.get(custId) || storageService.findCustomerById(custId);
    if (cust) {
      selectCustomerForTokaRow(kachiId, rowId, cust);
    }
  };

  drop.classList.add('active');
  positionAutocompleteDropdown(rowId);
}

export function selectCustomerForTokaRow(kachiId: string, rowId: string, cust: Customer): void {
  clearCustomerAutoSaveTimer(rowId);
  clearDropdownCloseTimer(rowId);
  const kachi = storageService.findKachiById(kachiId);
  if (!kachi) return;

  const row = kachi.rows.find((r) => r.id === rowId);
  if (!row || row.isVoided) return;

  const nowIso = new Date().toISOString();
  row.customerId = cust.customerId;
  row.customer = cust.name;
  row.updatedAt = nowIso;
  row.version = (row.version || 1) + 1;
  kachi.updatedAt = nowIso;
  kachi.version = (kachi.version || 1) + 1;
  if (!row.recordedBy || !row.recordedBy.trim()) {
    row.recordedBy = storageService.getActiveAuthorName();
  }

  const input = document.getElementById(`cust-input-${rowId}`) as HTMLInputElement | null;
  if (input) {
    input.value = formatPaikarDisplayValue(cust.name, cust.customerCode);
  }
  updateCustomerRowInfoBadge(rowId, cust);

  const saveBtn = document.getElementById(`btn-save-cust-${rowId}`);
  if (saveBtn) {
    saveBtn.style.display = 'none';
  }
  closeAllAutocompleteDropdowns();

  storageService.markKachiDirty(kachiId, rowId);
  storageService.saveKachis();
  updateCustomerCountBadge();
}

function syncKachiRowCountsAfterIncrementalAdd(kachi: Kachi): void {
  const activeRows = kachi.rows.filter(
    (r) => !r.isVoided && (!authService.isAuthenticated() || storageService.canAccessRowForCurrentUser(r, kachi))
  );
  const rowCount = activeRows.length;
  const bnCount = toBengaliNumber(rowCount);

  const inlineCount = document.getElementById(`kachi-inline-count-${kachi.id}`);
  if (inlineCount) {
    inlineCount.textContent = `${bnCount} জন`;
  }
  const footerCount = document.getElementById(`kachi-rows-count-${kachi.id}`);
  if (footerCount) {
    footerCount.textContent = bnCount;
  }

  const card = document.getElementById(`kachi-card-${kachi.id}`);
  if (card && card.classList.contains('is-collapsed')) {
    card.classList.remove('is-collapsed');
  }

  const controls = document.getElementById(`kachi-footer-controls-${kachi.id}`);
  if (controls) {
    const isExpanded = expandedKachiRows.has(kachi.id);
    const isHorizFull = horizontallyFullKachis.has(kachi.id);
    let toggleGroup = controls.querySelector('.kachi-layout-toggle-group') as HTMLElement | null;
    if (!toggleGroup) {
      toggleGroup = document.createElement('div');
      toggleGroup.className = 'kachi-layout-toggle-group gap-1.5 inline-flex items-center flex-wrap print:hidden! not-print:max-md:[#view-toka_&]:w-full';
      controls.insertBefore(toggleGroup, controls.firstChild);
    }

    let rowsBtn = document.getElementById(`btn-toggle-rows-${kachi.id}`) as HTMLButtonElement | null;
    if (!rowsBtn) {
      rowsBtn = document.createElement('button');
      rowsBtn.type = 'button';
      rowsBtn.id = `btn-toggle-rows-${kachi.id}`;
      rowsBtn.setAttribute('onclick', `toggleKachiRowsExpand('${kachi.id}')`);
      toggleGroup.appendChild(rowsBtn);
    }
    rowsBtn.className = `btn-toggle-kachi-rows${isExpanded ? ' is-active' : ''} py-1.75 px-3 gap-1.25 inline-flex items-center justify-center bg-[#f8fafc] [border:1px_solid_#cbd5e1] [&&]:rounded-md text-[13px] font-bold [font-family:inherit] text-[#334155] cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease] whitespace-nowrap shrink-0 hover:bg-[#f0fdf4] hover:border-[#86efac] hover:text-[#14532d] [&.is-active]:bg-[#15803d] [&.is-active]:border-[#14532d] [&.is-active]:text-[#ffffff] [&.is-active]:font-extrabold print:hidden! not-print:[#view-toka_&]:py-2 not-print:[#view-toka_&]:px-3.25 not-print:[#view-toka_&]:text-[13.5px] not-print:[#view-toka_&]:min-h-9.5 not-print:max-md:[#view-toka_&]:p-2 not-print:max-md:[#view-toka_&]:flex-[1_1_0] not-print:max-md:[#view-toka_&]:min-h-10.5 not-print:max-md:[#view-toka_&]:text-[13px]`;
    rowsBtn.title = isExpanded
      ? 'স্বাভাবিক উচ্চতায় ফিরিয়ে আনুন'
      : 'সব এন্ট্রি লম্বালম্বিভাবে (Vertically Full) দেখুন';
    rowsBtn.innerHTML = `${icon(isExpanded ? 'check' : 'moveV')} Vertically Full`;

    let horizBtn = document.getElementById(`btn-toggle-horiz-${kachi.id}`) as HTMLButtonElement | null;
    if (!horizBtn) {
      horizBtn = document.createElement('button');
      horizBtn.type = 'button';
      horizBtn.id = `btn-toggle-horiz-${kachi.id}`;
      horizBtn.setAttribute('onclick', `toggleKachiHorizontalExpand('${kachi.id}')`);
      toggleGroup.appendChild(horizBtn);
    }
    horizBtn.className = `btn-toggle-kachi-horiz${isHorizFull ? ' is-active' : ''} py-1.75 px-3 gap-1.25 inline-flex items-center justify-center bg-[#f8fafc] [border:1px_solid_#cbd5e1] [&&]:rounded-md text-[13px] font-bold [font-family:inherit] text-[#334155] cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease] whitespace-nowrap shrink-0 hover:bg-[#f0fdf4] hover:border-[#86efac] hover:text-[#14532d] [&.is-active]:bg-[#15803d] [&.is-active]:border-[#14532d] [&.is-active]:text-[#ffffff] [&.is-active]:font-extrabold print:hidden! not-print:[#view-toka_&]:py-2 not-print:[#view-toka_&]:px-3.25 not-print:[#view-toka_&]:text-[13.5px] not-print:[#view-toka_&]:min-h-9.5 not-print:max-md:[#view-toka_&]:p-2 not-print:max-md:[#view-toka_&]:flex-[1_1_0] not-print:max-md:[#view-toka_&]:min-h-10.5 not-print:max-md:[#view-toka_&]:text-[13px]`;
    horizBtn.title = isHorizFull
      ? 'সাধারণ প্রস্থে ফিরিয়ে আনুন'
      : 'আড়াআড়িভাবে সম্পূর্ণ স্ক্রিনে (Horizontally Full) দেখুন';
    horizBtn.innerHTML = `${icon(isHorizFull ? 'check' : 'moveH')} Horizontally Full`;
  }

  const totalRowElem = document.getElementById('total-row-count');
  if (totalRowElem) {
    const summary = storageService.getTokaSummaryForCurrentUser();
    totalRowElem.textContent = toBengaliNumber(summary.entryCount);
  }
}

function blurActiveInputWithoutKeyboard(): void {
  if (typeof document === 'undefined') return;
  const active = document.activeElement as HTMLElement | null;
  if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
    try {
      active.blur();
    } catch {
      // ignore
    }
  }
}

export function addRow(kachiId: string): void {
  blurActiveInputWithoutKeyboard();
  const newRow = storageService.addRowToKachi(kachiId);
  if (!newRow) return;

  const kachi = storageService.findKachiById(kachiId);
  const tbody = document.getElementById(`tbody-${kachiId}`);
  if (!kachi || !tbody) {
    renderToka();
    return;
  }

  const firstTr = tbody.firstElementChild as HTMLElement | null;
  if (firstTr && firstTr.dataset.emptyRow === 'true') {
    firstTr.remove();
  }

  const isEmployee = !storageService.canPerformAction('toka', 'delete');
  const newTr = createTokaRowElement(kachi, newRow, kachi.rows.length - 1, kachi.rows, isEmployee);
  tbody.appendChild(newTr);
  syncKachiRowCountsAfterIncrementalAdd(kachi);

  // Scroll the newly created row into view WITHOUT calling .focus() so Android keyboard remains closed
  const scrollWrap = document.getElementById(`toka-table-wrap-${kachiId}`);
  if (scrollWrap) {
    scrollWrap.scrollTop = scrollWrap.scrollHeight;
  }
  try {
    newTr.scrollIntoView({ block: 'nearest', behavior: 'auto' });
  } catch {
    // ignore in non-browser environments
  }
}

export function addRowAfter(kachiId: string, afterRowId: string, event?: Event): void {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  if (!storageService.canPerformAction('toka', 'create')) {
    showToast('নতুন সারি যোগ করার অনুমতি নেই।', 'warning');
    return;
  }
  blurActiveInputWithoutKeyboard();
  const newRow = storageService.addRowAfterInKachi(kachiId, afterRowId);
  if (!newRow) return;

  const kachi = storageService.findKachiById(kachiId);
  const tbody = document.getElementById(`tbody-${kachiId}`);
  const afterTr = document.getElementById(`row-${afterRowId}`);
  if (!kachi || !tbody || !afterTr) {
    renderToka();
    return;
  }

  const isEmployee = !storageService.canPerformAction('toka', 'delete');
  const newTr = createTokaRowElement(kachi, newRow, kachi.rows.length - 1, kachi.rows, isEmployee);
  afterTr.insertAdjacentElement('afterend', newTr);
  syncKachiRowCountsAfterIncrementalAdd(kachi);

  // Scroll gently into view WITHOUT calling .focus() so Android keyboard remains closed
  try {
    newTr.scrollIntoView({ block: 'nearest', behavior: 'auto' });
  } catch {
    // ignore in non-browser environments
  }
}

export function handleUnauthorizedVoidAttempt(): void {
  toast.warning('আপনার অ্যাকাউন্টে এন্ট্রি মোছার অনুমতি নেই। অনুমোদিত অ্যাডমিন বা অনুমতিপ্রাপ্ত ব্যবহারকারী এটি বাতিল করতে পারেন।');
}

export function requestDeleteRow(kachiId: string, rowId: string): void {
  if (!storageService.canPerformAction('toka', 'delete')) {
    handleUnauthorizedVoidAttempt();
    return;
  }
  const kachi = storageService.findKachiById(kachiId);
  if (!kachi) return;
  const row = kachi.rows.find((r) => r.id === rowId);
  if (!row || row.isVoided) return;

  storageService.setPendingDeleteRowInfo({ kachiId, rowId });

  const deleteRowModalMsg = document.getElementById('delete-row-modal-msg');
  if (deleteRowModalMsg) {
    const custName = (row.customer || '').trim();
    if (custName) {
      deleteRowModalMsg.textContent = `আপনি কি "${custName}"-এর এন্ট্রিটি বাতিল (Void) করতে চান?`;
    } else {
      deleteRowModalMsg.textContent = 'আপনি কি এই খালি এন্ট্রিটি বাতিল (Void) করতে চান?';
    }
  }

  const deleteRowModal = document.getElementById('delete-row-modal');
  if (deleteRowModal) {
    deleteRowModal.classList.add('active');
  }
}

export function closeDeleteRowModal(): void {
  storageService.setPendingDeleteRowInfo(null);
  const deleteRowModal = document.getElementById('delete-row-modal');
  if (deleteRowModal) {
    deleteRowModal.classList.remove('active');
  }
}

export function confirmDeleteRow(): void {
  if (!storageService.canPerformAction('toka', 'delete')) {
    handleUnauthorizedVoidAttempt();
    closeDeleteRowModal();
    return;
  }
  const pending = storageService.getPendingDeleteRowInfo();
  if (!pending) return;

  const { kachiId, rowId } = pending;
  const kachi = storageService.findKachiById(kachiId);
  const targetRow = kachi ? kachi.rows.find((r) => r.id === rowId) : null;
  const dagGroupId = targetRow?.dagGroupId;

  storageService.deleteRowFromKachi(kachiId, rowId);

  if (kachi && dagGroupId) {
    recalculateDagGroup(kachiId, dagGroupId, false);
    storageService.saveKachis();
  }

  closeDeleteRowModal();
  renderToka();
}

export function openAddKachiModal(): void {
  if (!storageService.canPerformAction('kachi', 'create')) {
    showToast('নতুন কাঁচি তৈরি করার অনুমতি নেই।', 'warning');
    return;
  }
  const addKachiModal = document.getElementById('add-kachi-modal');
  const kachiNameInput = document.getElementById('kachi-name-input') as HTMLInputElement | null;
  const kachiDateInput = document.getElementById('kachi-date-input') as HTMLInputElement | null;
  if (addKachiModal) {
    addKachiModal.classList.add('active');
    if (kachiNameInput) {
      kachiNameInput.value = '';
      setTimeout(() => kachiNameInput.focus(), 60);
    }
    if (kachiDateInput) {
      kachiDateInput.value = (currentTokaCustomDate.trim()) || getFormattedToday();
    }
  }
}

export function closeAddKachiModal(): void {
  const addKachiModal = document.getElementById('add-kachi-modal');
  if (addKachiModal) {
    addKachiModal.classList.remove('active');
  }
}

export function selectSampleName(name: string): void {
  const kachiNameInput = document.getElementById('kachi-name-input') as HTMLInputElement | null;
  if (kachiNameInput) {
    kachiNameInput.value = name;
    kachiNameInput.focus();
  }
}

export function confirmAddKachi(): void {
  if (!storageService.canPerformAction('kachi', 'create')) {
    closeAddKachiModal();
    return;
  }
  const kachiNameInput = document.getElementById('kachi-name-input') as HTMLInputElement | null;
  const kachiDateInput = document.getElementById('kachi-date-input') as HTMLInputElement | null;
  const name = kachiNameInput ? kachiNameInput.value.trim() : '';
  const date = kachiDateInput ? kachiDateInput.value.trim() : undefined;
  const created = storageService.addKachi(name, date);
  if (created && created.id) {
    if (globalTokaLayoutMode === 'vertical') expandedKachiRows.add(created.id);
    if (globalTokaLayoutMode === 'horizontal') horizontallyFullKachis.add(created.id);
  }
  closeAddKachiModal();
  renderToka();
}

export function requestDeleteKachi(kachiId: string): void {
  if (!storageService.canPerformAction('kachi', 'delete')) {
    toast.warning('আপনার অ্যাকাউন্টে কাঁচি মোছার অনুমতি নেই');
    return;
  }
  const kachi = storageService.findKachiById(kachiId);
  if (!kachi || !storageService.canAccessKachiForCurrentUser(kachi)) return;

  storageService.setPendingDeleteKachiId(kachiId);
  const deleteModalMsg = document.getElementById('delete-modal-msg');
  if (deleteModalMsg) {
    deleteModalMsg.textContent = `আপনি কি "${kachi.name}" কাঁচিটি বাতিল (Void) করতে চান?`;
  }
  const deleteModal = document.getElementById('delete-confirm-modal');
  if (deleteModal) {
    deleteModal.classList.add('active');
  }
}

export function closeDeleteModal(): void {
  storageService.setPendingDeleteKachiId(null);
  const deleteModal = document.getElementById('delete-confirm-modal');
  if (deleteModal) {
    deleteModal.classList.remove('active');
  }
}

export function confirmDeleteKachi(): void {
  if (!storageService.canPerformAction('kachi', 'delete')) {
    toast.warning('অনুমতি নেই');
    closeDeleteModal();
    return;
  }
  const pendingId = storageService.getPendingDeleteKachiId();
  if (pendingId) {
    storageService.deleteKachi(pendingId);
    closeDeleteModal();
    renderToka();
  }
}

export function openEditKachiModal(kachiId: string): void {
  if (!storageService.canPerformAction('kachi', 'edit')) {
    showToast('কাঁচি সম্পাদনার অনুমতি নেই।', 'warning');
    return;
  }
  const kachi = storageService.findKachiById(kachiId);
  if (!kachi || !storageService.canAccessKachiForCurrentUser(kachi)) return;

  const editKachiIdInput = document.getElementById('edit-kachi-id') as HTMLInputElement | null;
  const editKachiNameInput = document.getElementById('edit-kachi-name-input') as HTMLInputElement | null;
  const editKachiModal = document.getElementById('edit-kachi-modal');

  if (editKachiIdInput) editKachiIdInput.value = kachi.id;
  if (editKachiNameInput) {
    editKachiNameInput.value = kachi.name;
    if (editKachiModal) editKachiModal.classList.add('active');
    setTimeout(() => editKachiNameInput.focus(), 60);
  }
}

export function closeEditKachiModal(): void {
  const editKachiModal = document.getElementById('edit-kachi-modal');
  if (editKachiModal) {
    editKachiModal.classList.remove('active');
  }
}

export function confirmEditKachiName(): void {
  if (!storageService.canPerformAction('kachi', 'edit')) {
    closeEditKachiModal();
    return;
  }
  const editKachiIdInput = document.getElementById('edit-kachi-id') as HTMLInputElement | null;
  const editKachiNameInput = document.getElementById('edit-kachi-name-input') as HTMLInputElement | null;
  const id = editKachiIdInput ? editKachiIdInput.value : '';
  const kachi = storageService.findKachiById(id);
  if (!kachi || !storageService.canAccessKachiForCurrentUser(kachi)) return;

  const name = editKachiNameInput ? editKachiNameInput.value.trim() : '';
  if (!name) {
    toast.warning('কাঁচির নাম অবশ্যই দিতে হবে');
    return;
  }

  kachi.name = name;
  kachi.updatedAt = new Date().toISOString();
  kachi.version = (kachi.version || 1) + 1;
  storageService.markKachiDirty(id);
  storageService.saveKachis();
  closeEditKachiModal();
  renderToka();
}

export function toggleKachiMenu(kachiId: string, event?: Event): void {
  if (event) event.stopPropagation();
  const dropdown = document.getElementById(`kachi-menu-${kachiId}`);
  const btn = document.getElementById(`kachi-menu-btn-${kachiId}`);
  const wasActive = dropdown && dropdown.classList.contains('active');

  closeAllKachiMenus();

  if (!wasActive && dropdown) {
    dropdown.classList.add('active');
    if (btn) btn.classList.add('active');
  }
}

export function closeAllKachiMenus(): void {
  document.querySelectorAll('.kachi-menu-dropdown.active').forEach((el) => el.classList.remove('active'));
  document.querySelectorAll('.kachi-menu-btn.active').forEach((el) => el.classList.remove('active'));
}

export function toggleCollapseKachi(kachiId: string): void {
  const kachi = storageService.findKachiById(kachiId);
  if (!kachi) return;
  kachi.isCollapsed = !kachi.isCollapsed;
  kachi.updatedAt = new Date().toISOString();
  kachi.version = (kachi.version || 1) + 1;
  storageService.markKachiDirty(kachiId);
  storageService.saveKachis();

  const card = document.getElementById(`kachi-card-${kachiId}`);
  if (card) {
    if (kachi.isCollapsed) {
      card.classList.add('is-collapsed');
    } else {
      card.classList.remove('is-collapsed');
    }
  }
}

export function scrollToKachiCard(kachiId: string): void {
  if (!kachiId) return;
  let card = document.getElementById(`kachi-card-${kachiId}`);

  if (!card) {
    const visibleKachis = getFilteredVisibleKachisForToka();
    const idx = visibleKachis.findIndex((k) => k.id === kachiId);
    if (idx !== -1 && idx >= tokaRenderLimit) {
      tokaRenderLimit = idx + TOKA_KACHI_PAGE_SIZE;
      renderToka();
      card = document.getElementById(`kachi-card-${kachiId}`);
    }
  }

  if (!card && currentTokaFilterMode !== 'all') {
    setTokaDateFilterMode('all');
    const allVisible = getFilteredVisibleKachisForToka();
    const allIdx = allVisible.findIndex((k) => k.id === kachiId);
    if (allIdx !== -1 && allIdx >= tokaRenderLimit) {
      tokaRenderLimit = allIdx + TOKA_KACHI_PAGE_SIZE;
      renderToka();
    }
    card = document.getElementById(`kachi-card-${kachiId}`);
  }
  if (!card) return;

  if (card.classList.contains('is-collapsed')) {
    toggleCollapseKachi(kachiId);
  }

  const focusCard = () => {
    const targetCard = document.getElementById(`kachi-card-${kachiId}`);
    if (!targetCard) return;
    try {
      if (typeof targetCard.scrollIntoView === 'function') {
        targetCard.scrollIntoView({ behavior: 'auto', block: 'center' });
      }
    } catch {
      // ignore in non-browser DOM environments
    }
    const prevBoxShadow = targetCard.style.boxShadow;
    const prevOutline = targetCard.style.outline;
    targetCard.style.outline = '2.5px solid #16a34a';
    targetCard.style.boxShadow = '0 0 0 6px rgba(22, 163, 74, 0.2)';
    setTimeout(() => {
      targetCard.style.outline = prevOutline;
      targetCard.style.boxShadow = prevBoxShadow;
    }, 1800);
  };

  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => focusCard());
  } else {
    focusCard();
  }
}

export function initTokaModalKeyListeners(): void {
  const kachiNameInput = document.getElementById('kachi-name-input');
  if (kachiNameInput) {
    kachiNameInput.addEventListener('keydown', function (e: KeyboardEvent) {
      if (e.key === 'Enter') {
        confirmAddKachi();
      } else if (e.key === 'Escape') {
        closeAddKachiModal();
      }
    });
  }

  const editKachiNameInput = document.getElementById('edit-kachi-name-input');
  if (editKachiNameInput) {
    editKachiNameInput.addEventListener('keydown', function (e: KeyboardEvent) {
      if (e.key === 'Enter') {
        confirmEditKachiName();
      } else if (e.key === 'Escape') {
        closeEditKachiModal();
      }
    });
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', flushAllPendingDataSaves);
    window.addEventListener('pagehide', flushAllPendingDataSaves);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          flushAllPendingDataSaves();
        }
      });
    }
  }
}

export function handleBiraTokaInput(inputElem: HTMLInputElement, kachiId: string, rowId: string): void {
  const raw = inputElem.value;
  let bengaliVal = englishToBengaliDigits(raw);
  bengaliVal = bengaliVal.replace(/[^০-৯0-9.,\- ]/g, '');

  if (inputElem.value !== bengaliVal) {
    const selStart = inputElem.selectionStart;
    inputElem.value = bengaliVal;
    if (selStart !== null) {
      inputElem.setSelectionRange(selStart, selStart);
    }
  }

  storageService.setRowBiraToka(kachiId, rowId, bengaliVal);
}

export function handleBiraTokaBlur(inputElem: HTMLInputElement, kachiId: string, rowId: string): void {
  const kachi = storageService.findKachiById(kachiId);
  const row = kachi ? kachi.rows.find((r) => r.id === rowId) : null;
  if (!kachi || !row || row.isVoided) {
    storageService.flushPendingSaves();
    return;
  }

  const raw = inputElem.value;
  const num = Number(parseBengaliOrEnglishNumber(raw)) || 0;

  if (row.dagGroupId) {
    if (row.isDagOriginal && num > 0 && num !== row.originalBira) {
      row.originalBira = num;
      const changed = recalculateDagGroup(kachiId, row.dagGroupId, true);
      if (changed) {
        storageService.saveKachis();
        renderToka();
        return;
      }
    }
  } else if (num > 0) {
    const qty = Number(row.quantity) || 0;
    if (qty > 0) {
      row.dagGroupId = 'dag_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
      row.isDagOriginal = true;
      row.originalBira = num;
      row.isSameDag = true;
      row.isDagGroupStart = true;
      const changed = recalculateDagGroup(kachiId, row.dagGroupId, true);
      if (changed) {
        storageService.saveKachis();
        renderToka();
        return;
      }
    }
  }
  storageService.flushPendingSaves();
}

export function recalculateDagGroup(
  kachiId: string,
  dagGroupId: string,
  shouldCreateRemainingRow: boolean = false
): boolean {
  const kachi = storageService.findKachiById(kachiId);
  if (!kachi || !dagGroupId) return false;

  const groupRows = kachi.rows.filter((r) => !r.isVoided && r.dagGroupId === dagGroupId);
  if (groupRows.length === 0) return false;

  let origRow = groupRows.find((r) => r.isDagOriginal);
  if (!origRow) {
    origRow = groupRows[0];
    origRow.isDagOriginal = true;
  }

  let origBira = origRow.originalBira;
  if (!origBira || origBira <= 0) {
    const parsed = Number(parseBengaliOrEnglishNumber(origRow.biraToka)) || 0;
    if (parsed > 0) {
      origBira = parsed;
      origRow.originalBira = origBira;
    }
  }

  if (!origBira || origBira <= 0) return false;

  // Total sold across all rows in this group with quantity > 0
  const activeSoldRows = groupRows.filter((r) => (Number(r.quantity) || 0) > 0);
  const totalSold = activeSoldRows.reduce((sum, r) => sum + (Number(r.quantity) || 0), 0);
  const remaining = origBira - totalSold;

  let modified = false;

  if (remaining === 0 && totalSold > 0) {
    // Exact match: All sold rows in the group turn green (#15803d)!
    groupRows.forEach((r) => {
      const q = Number(r.quantity) || 0;
      if (q > 0 || r.isDagOriginal) {
        if (!r.isBiraTokaFound) {
          r.isBiraTokaFound = true;
          modified = true;
        }
      }
    });

    // Clean up any empty child rows (e.g. remaining rows with 0 qty and no customer)
    const emptyChildRows = groupRows.filter(
      (r) => !r.isDagOriginal && (!r.quantity || Number(r.quantity) === 0) && (!r.customer || !r.customer.trim())
    );
    emptyChildRows.forEach((er) => {
      const idx = kachi.rows.findIndex((r) => r.id === er.id);
      if (idx !== -1) {
        kachi.rows.splice(idx, 1);
        modified = true;
      }
    });
  } else if (remaining > 0) {
    // Uncompleted: remove green status
    groupRows.forEach((r) => {
      if (r.isBiraTokaFound) {
        r.isBiraTokaFound = false;
        modified = true;
      }
    });

    // Check if an empty child row already exists in this group
    const emptyChildRow = groupRows.find(
      (r) => !r.isDagOriginal && (!r.quantity || Number(r.quantity) === 0) && (!r.customer || !r.customer.trim())
    );

    if (emptyChildRow) {
      const remBengali = toBengaliNumber(remaining);
      if (emptyChildRow.biraToka !== remBengali) {
        emptyChildRow.biraToka = remBengali;
        modified = true;
      }
    } else if (shouldCreateRemainingRow && totalSold > 0) {
      // Create next remaining row in this dag group right after the last member
      const lastRowInGroup = groupRows[groupRows.length - 1];
      const targetIdx = kachi.rows.findIndex((r) => r.id === lastRowInGroup.id);
      const rowId = generateUniqueId('r');
      const staff = storageService.getActiveAuthorName();
      const nowIso = new Date().toISOString();

      const newRow: KachiRow = {
        id: rowId,
        entryId: rowId,
        kachiId: kachi.id,
        arotId: kachi.arotId || 'arot_1',
        customerId: '',
        customer: '',
        quantity: '',
        rate: '',
        total: 0,
        isVoided: false,
        status: 'active',
        biraToka: toBengaliNumber(remaining),
        isBiraTokaFound: false,
        isSameDag: true,
        dagGroupId: dagGroupId,
        isDagOriginal: false,
        staffId: staff,
        recordedBy: staff,
        version: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
        syncedToCloud: false,
        syncPending: true,
        idempotencyKey: `row_${rowId}_v1_DAG_REMAINING`,
      };

      if (targetIdx !== -1) {
        kachi.rows.splice(targetIdx + 1, 0, newRow);
      } else {
        kachi.rows.push(newRow);
      }
      modified = true;
    }
  } else if (remaining < 0) {
    // Over-selling
    groupRows.forEach((r) => {
      if (r.isBiraTokaFound) {
        r.isBiraTokaFound = false;
        modified = true;
      }
    });
    showToast(
      `সতর্কতা: বিক্রিত বিরা (${toBengaliNumber(totalSold)}) মূল দাগের বিরার (${toBengaliNumber(origBira)}) চেয়ে বেশি হয়েছে!`,
      'warning'
    );
  }

  if (modified) {
    kachi.updatedAt = new Date().toISOString();
    kachi.version = (kachi.version || 1) + 1;
    storageService.markKachiDirty(kachiId);
  }
  return modified;
}

export function handleQtyBlur(inputElem: HTMLInputElement, kachiId: string, rowId: string): void {
  const kachi = storageService.findKachiById(kachiId);
  const row = kachi ? kachi.rows.find((r) => r.id === rowId) : null;
  if (!kachi || !row || row.isVoided) {
    storageService.flushPendingSaves();
    return;
  }

  if (!row.dagGroupId) {
    const origBira = Number(parseBengaliOrEnglishNumber(row.biraToka)) || 0;
    if (origBira > 0) {
      row.dagGroupId = 'dag_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
      row.isDagOriginal = true;
      row.originalBira = origBira;
      row.isSameDag = true;
      row.isDagGroupStart = true;
    }
  }

  if (row.dagGroupId) {
    const changed = recalculateDagGroup(kachiId, row.dagGroupId, true);
    if (changed) {
      storageService.saveKachis();
      renderToka();
      return;
    }
  }
  storageService.flushPendingSaves();
}

export function handleRateBlur(_inputElem: HTMLInputElement, _kachiId: string, _rowId: string): void {
  storageService.flushPendingSaves();
}

export function handleBiraTokaDblClick(inputElem: HTMLInputElement, kachiId: string, rowId: string): void {
  const isFound = storageService.toggleRowBiraTokaFound(kachiId, rowId);
  if (isFound) {
    inputElem.classList.add('is-found');
    inputElem.title = 'চিহ্নিত বিরা (Found)';
  } else {
    inputElem.classList.remove('is-found');
    inputElem.title = 'বিরা নম্বর লিখুন';
  }
}

let lastBiraTokaTapTime = 0;
let lastBiraTokaTapRowId = '';

export function handleBiraTokaTouchEnd(inputElem: HTMLInputElement, kachiId: string, rowId: string): void {
  const now = Date.now();
  if (lastBiraTokaTapRowId === rowId && now - lastBiraTokaTapTime < 350) {
    lastBiraTokaTapTime = 0;
    lastBiraTokaTapRowId = '';
    handleBiraTokaDblClick(inputElem, kachiId, rowId);
  } else {
    lastBiraTokaTapTime = now;
    lastBiraTokaTapRowId = rowId;
  }
}

export function handleQtyKeyDown(e: KeyboardEvent, kachiId: string, rowId: string): void {
  if (e.key === 'Enter') {
    e.preventDefault();
    const kachi = storageService.findKachiById(kachiId);
    const row = kachi ? kachi.rows.find((r) => r.id === rowId) : null;
    if (kachi && row && !row.isVoided) {
      if (!row.dagGroupId) {
        const origBira = Number(parseBengaliOrEnglishNumber(row.biraToka)) || 0;
        if (origBira > 0) {
          row.dagGroupId = 'dag_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
          row.isDagOriginal = true;
          row.originalBira = origBira;
          row.isSameDag = true;
          row.isDagGroupStart = true;
        }
      }
      if (row.dagGroupId) {
        const changed = recalculateDagGroup(kachiId, row.dagGroupId, true);
        if (changed) {
          storageService.saveKachis();
          renderToka();
        }
      }
    }
    const rateInput = document.getElementById(`rate-input-${rowId}`) as HTMLInputElement | null;
    if (rateInput) {
      rateInput.focus();
      rateInput.select();
    }
    return;
  }
  if (e.key === 'Tab' && !e.shiftKey) {
    const kachi = storageService.findKachiById(kachiId);
    const row = kachi ? kachi.rows.find((r) => r.id === rowId) : null;
    if (kachi && row && !row.isVoided) {
      if (!row.dagGroupId) {
        const origBira = Number(parseBengaliOrEnglishNumber(row.biraToka)) || 0;
        if (origBira > 0) {
          row.dagGroupId = 'dag_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
          row.isDagOriginal = true;
          row.originalBira = origBira;
          row.isSameDag = true;
          row.isDagGroupStart = true;
        }
      }
      if (row.dagGroupId) {
        const changed = recalculateDagGroup(kachiId, row.dagGroupId, true);
        if (changed) {
          storageService.saveKachis();
          renderToka();
        }
      }
    }
    const rateInput = document.getElementById(`rate-input-${rowId}`) as HTMLInputElement | null;
    if (rateInput) {
      e.preventDefault();
      rateInput.focus();
      rateInput.select();
    }
    return;
  }
  handleTokaCellKeyDown(e, kachiId, rowId, 2);
}

export function handleRateKeyDown(e: KeyboardEvent, kachiId: string, rowId: string): void {
  if (e.key === 'Enter') {
    e.preventDefault();
    const tbody = document.getElementById(`tbody-${kachiId}`);
    if (tbody) {
      const rows = Array.from(tbody.querySelectorAll<HTMLTableRowElement>('tr[id^="row-"]'));
      const currIdx = rows.findIndex((tr) => tr.id === `row-${rowId}`);
      if (currIdx !== -1 && currIdx < rows.length - 1) {
        const nextTr = rows[currIdx + 1];
        const nextCustInput = nextTr.querySelector<HTMLInputElement>('input.input-customer-name');
        if (nextCustInput) {
          nextCustInput.focus();
          nextCustInput.select();
          return;
        }
      }
    }
    return;
  }
  if (e.key === 'Tab' && e.shiftKey) {
    const qtyInput = document.getElementById(`qty-input-${rowId}`) as HTMLInputElement | null;
    if (qtyInput) {
      e.preventDefault();
      qtyInput.focus();
      qtyInput.select();
    }
    return;
  }
  handleTokaCellKeyDown(e, kachiId, rowId, 3);
}

export function handleTokaCellKeyDown(
  e: KeyboardEvent,
  kachiId: string,
  rowId: string,
  colIndex: number
): void {
  if (
    e.key !== 'ArrowUp' &&
    e.key !== 'ArrowDown' &&
    e.key !== 'ArrowLeft' &&
    e.key !== 'ArrowRight'
  ) {
    return;
  }
  if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) {
    return;
  }

  const input = (e.currentTarget || e.target) as HTMLInputElement | null;
  if (!input) return;

  const valLen = input.value.length;
  const isAllSelected = valLen > 0 && input.selectionStart === 0 && input.selectionEnd === valLen;
  const isAtStart = input.selectionStart === 0 && input.selectionEnd === 0;
  const isAtEnd = input.selectionStart === valLen && input.selectionEnd === valLen;

  if (e.key === 'ArrowLeft') {
    if (!isAtStart && !isAllSelected && valLen > 0) {
      return;
    }
  } else if (e.key === 'ArrowRight') {
    if (!isAtEnd && !isAllSelected && valLen > 0) {
      return;
    }
  }

  const tbody = document.getElementById(`tbody-${kachiId}`);
  if (!tbody) return;

  const rowElements = Array.from(tbody.querySelectorAll<HTMLTableRowElement>('tr[id^="row-"]'));
  const currentRowIndex = rowElements.findIndex((tr) => tr.id === `row-${rowId}`);
  if (currentRowIndex === -1) return;

  const colSelectors = [
    'input.input-bira-toka',
    'input.input-customer-name',
    'input.input-qty-rate[id^="qty-input-"]',
    'input.input-qty-rate[id^="rate-input-"]',
    'input.input-row-note',
  ];

  let targetRowIndex = currentRowIndex;
  let targetColIndex = colIndex;

  if (e.key === 'ArrowUp') {
    if (currentRowIndex > 0) {
      targetRowIndex = currentRowIndex - 1;
    } else {
      return;
    }
  } else if (e.key === 'ArrowDown') {
    if (currentRowIndex < rowElements.length - 1) {
      targetRowIndex = currentRowIndex + 1;
    } else {
      return;
    }
  } else if (e.key === 'ArrowLeft') {
    if (colIndex > 0) {
      targetColIndex = colIndex - 1;
    } else if (currentRowIndex > 0) {
      targetRowIndex = currentRowIndex - 1;
      targetColIndex = 4;
    } else {
      return;
    }
  } else if (e.key === 'ArrowRight') {
    if (colIndex < 4) {
      targetColIndex = colIndex + 1;
    } else if (currentRowIndex < rowElements.length - 1) {
      targetRowIndex = currentRowIndex + 1;
      targetColIndex = 0;
    } else {
      return;
    }
  }

  const targetRow = rowElements[targetRowIndex];
  if (!targetRow) return;

  const targetInput = targetRow.querySelector<HTMLInputElement>(colSelectors[targetColIndex]);
  if (targetInput) {
    e.preventDefault();
    targetInput.focus();
    targetInput.select();
    targetInput.scrollIntoView({ block: 'nearest', behavior: 'auto' });
  }
}

interface TokaDagClickTrack {
  kachiId: string;
  rowId: string;
  time: number;
  timer: any;
}

let tokaClickTracker: TokaDagClickTrack | null = null;
let lastTokaDblClickTime = 0;
let lastTokaDblClickRowId = '';

export function updateKachiDagLines(kachiId: string): void {
  const kachi = storageService.findKachiById(kachiId);
  if (!kachi) return;

  const activeRows = kachi.rows.filter((r) => !r.isVoided);
  activeRows.forEach((row, _rIndex) => {
    const isMarked = Boolean(row.isSameDag);
    const isGroupStart = Boolean(row.isDagGroupStart);

    let connectUp = false;
    if (isMarked && !isGroupStart && _rIndex > 0) {
      const prevRow = activeRows[_rIndex - 1];
      if (prevRow && prevRow.isSameDag) {
        connectUp = true;
      }
    }
    let connectDown = false;
    if (isMarked && _rIndex < activeRows.length - 1) {
      const nextRow = activeRows[_rIndex + 1];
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

    const btn = document.getElementById(`same-dag-btn-${row.id}`);
    if (btn) {
      btn.className = dagClasses;
      btn.title = isMarked
        ? (isGroupStart ? 'গ্রুপ শুরু (একই দাগ)' : 'একই দাগে যুক্ত')
        : 'একই দাগ চিহ্নিত করতে ক্লিক করুন';
    }
  });
}

export function handleToggleSameDagMark(kachiId: string, rowId: string, event?: Event): void {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  const now = Date.now();
  if (
    tokaClickTracker &&
    tokaClickTracker.kachiId === kachiId &&
    tokaClickTracker.rowId === rowId &&
    now - tokaClickTracker.time < 350
  ) {
    clearTimeout(tokaClickTracker.timer);
    tokaClickTracker = null;
    executeTokaSameDagDblClick(kachiId, rowId);
    return;
  }

  if (tokaClickTracker) {
    clearTimeout(tokaClickTracker.timer);
    const prev = tokaClickTracker;
    tokaClickTracker = null;
    storageService.toggleRowSameDag(prev.kachiId, prev.rowId);
    updateKachiDagLines(prev.kachiId);
  }

  const timer = setTimeout(() => {
    if (tokaClickTracker && tokaClickTracker.rowId === rowId) {
      tokaClickTracker = null;
      storageService.toggleRowSameDag(kachiId, rowId);
      updateKachiDagLines(kachiId);
    }
  }, 280);

  tokaClickTracker = { kachiId, rowId, time: now, timer };
}

export function handleSameDagDblClick(kachiId: string, rowId: string, event?: Event): void {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  const now = Date.now();
  if (lastTokaDblClickRowId === rowId && now - lastTokaDblClickTime < 400) {
    return;
  }
  if (tokaClickTracker) {
    clearTimeout(tokaClickTracker.timer);
    tokaClickTracker = null;
  }
  executeTokaSameDagDblClick(kachiId, rowId);
}

function executeTokaSameDagDblClick(kachiId: string, rowId: string): void {
  lastTokaDblClickTime = Date.now();
  lastTokaDblClickRowId = rowId;
  storageService.toggleRowDagGroupStart(kachiId, rowId);
  updateKachiDagLines(kachiId);
}

if (typeof window !== 'undefined') {
  (window as any).handleToggleSameDagMark = handleToggleSameDagMark;
  (window as any).handleSameDagDblClick = handleSameDagDblClick;
  (window as any).updateKachiDagLines = updateKachiDagLines;
}

export function handleCustomerNoteChange(kachiId: string, customerName: string, noteVal: string): void {
  storageService.setKachiCustomerNote(kachiId, customerName, noteVal);
}

export function handleRowNoteInput(inputElem: HTMLInputElement, kachiId: string, rowId: string): void {
  storageService.setRowNote(kachiId, rowId, inputElem.value);
}

export function handleRowNoteBlur(_inputElem: HTMLInputElement, _kachiId: string, _rowId: string): void {
  storageService.flushPendingSaves();
}

export function handleKachiBechalNameInput(inputElem: HTMLInputElement, kachiId: string): void {
  const kachi = storageService.findKachiById(kachiId);
  if (!kachi) return;
  kachi.bechalName = inputElem.value;
  kachi.updatedAt = new Date().toISOString();
  kachi.version = (kachi.version || 1) + 1;
  storageService.markKachiDirty(kachiId);
  storageService.scheduleDebouncedSaveKachis(150);
}

export function handleKachiBechalInput(inputElem: HTMLInputElement, kachiId: string): void {
  const rawVal = inputElem.value;
  let bengaliVal = englishToBengaliDigits(rawVal);
  bengaliVal = bengaliVal.replace(/[^০-৯0-9.,]/g, '');

  if (inputElem.value !== bengaliVal) {
    const selStart = inputElem.selectionStart;
    inputElem.value = bengaliVal;
    if (selStart !== null) {
      inputElem.setSelectionRange(selStart, selStart);
    }
  }

  const kachi = storageService.findKachiById(kachiId);
  if (!kachi) return;

  const numericVal = parseBengaliOrEnglishNumber(bengaliVal);
  kachi.bechal = bengaliVal.trim() === '' ? '' : numericVal;
  kachi.updatedAt = new Date().toISOString();
  kachi.version = (kachi.version || 1) + 1;
  storageService.markKachiDirty(kachiId);
  storageService.scheduleDebouncedSaveKachis(150);
}

export function handleSaveNewWholesaler(kachiId: string, rowId: string, event?: Event): void {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  clearCustomerAutoSaveTimer(rowId);
  clearDropdownCloseTimer(rowId);
  const input = document.getElementById(`cust-input-${rowId}`) as HTMLInputElement | null;
  const parsed = parsePaikarInputText(input ? input.value : '');
  const rawOrPair = parsed.rawTrimmed;
  const nameToSave = parsed.hasCodeSuffix ? parsed.namePart : rawOrPair;

  // 1. Validation: Cannot be empty
  if (!nameToSave) {
    showToast('অনুগ্রহ করে পাইকারের নাম লিখুন', 'warning');
    return;
  }

  // 2. Validation: Cannot be purely numbers or code
  const strippedDigits = bengaliToEnglishDigits(nameToSave).toLowerCase().replace(/^[cp][-_]?/, '');
  if (/^\d+$/.test(strippedDigits)) {
    showToast('কোড বা শুধু সংখ্যা পাইকারের নাম হতে পারে না', 'warning');
    return;
  }

  // 3. Validation: Minimum length 2 characters
  if (nameToSave.length < 2) {
    showToast('পাইকারের নাম কমপক্ষে ২ অক্ষরের হতে হবে', 'warning');
    return;
  }

  // 4. Duplicate Check: If already in database, do not create duplicate
  const existing = storageService.findCustomerByNameOrCode(rawOrPair) || storageService.findCustomerByNameOrCode(nameToSave);
  let savedCustomerId = '';
  let savedCustomerName = '';

  if (existing) {
    savedCustomerId = existing.customerId;
    savedCustomerName = existing.name;
    showToast(`"${existing.name}" পূর্বেই তালিকায় রয়েছে`, 'info');
  } else {
    const saved = storageService.getOrCreateCustomer(nameToSave);
    if (!saved.customerId) {
      showToast('পাইকার সংরক্ষণ ব্যর্থ হয়েছে', 'error');
      return;
    }
    savedCustomerId = saved.customerId;
    savedCustomerName = saved.name;
    showToast(`নতুন পাইকার "${savedCustomerName}" সফলভাবে সংরক্ষিত হয়েছে`, 'success');
  }

  const kachi = storageService.findKachiById(kachiId);
  if (kachi) {
    const row = kachi.rows.find((r) => r.id === rowId);
    if (row && !row.isVoided) {
      const nowIso = new Date().toISOString();
      row.customerId = savedCustomerId;
      row.customer = savedCustomerName;
      row.updatedAt = nowIso;
      row.version = (row.version || 1) + 1;
      kachi.updatedAt = nowIso;
      kachi.version = (kachi.version || 1) + 1;
      if (!row.recordedBy || !row.recordedBy.trim()) {
        row.recordedBy = storageService.getActiveAuthorName();
      }
      storageService.markKachiDirty(kachiId, rowId);
    }
  }
  const savedCustObj = storageService.findCustomerById(savedCustomerId);
  if (input) {
    input.value = formatPaikarDisplayValue(savedCustomerName, savedCustObj?.customerCode);
  }
  const saveBtn = document.getElementById(`btn-save-cust-${rowId}`);
  if (saveBtn) {
    saveBtn.style.display = 'none';
  }
  closeAllAutocompleteDropdowns();
  updateCustomerRowInfoBadge(rowId, savedCustObj);
  storageService.saveKachis();
  updateCustomerCountBadge();
}

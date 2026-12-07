/**
 * Toka Hisab & Kachi Component Manager
 * Handles Kachi cards, rows, dynamic additions, deletions,
 * customer autocomplete, and real-time numeric calculations.
 *
 * Rendering is done by React (see TokaView.tsx + components/). This module keeps the business logic,
 * exposes view models (getTokaViewModel, getTokaFilterUiState, getTokaAutocompleteState) and
 * invalidates the React views. Cell-level live edits still update inputs/totals by element id.
 */

import { flushSync } from 'react-dom';
import { toast } from 'sonner';
import { invalidateView } from '@/src/lib/viewStore';
import { storageService, generateUniqueId } from '../../services/storage/storageService';
import { authService } from '../../services/auth/authService';
import {
  toBengaliNumber,
  englishToBengaliDigits,
  bengaliToEnglishDigits,
  parseBengaliOrEnglishNumber,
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

let currentTokaFilterMode: 'today' | 'all' | 'custom' = 'all';
let currentTokaCustomDate: string = '';
let currentTokaStaffFilterMode: 'all' | 'mystaff' = 'all';
let globalTokaLayoutMode: 'default' | 'vertical' | 'horizontal' | 'custom' = 'default';
let tokaFilterIndicatorText = 'প্রদর্শন: সব কাঁচি';

/** Bumped by every full renderToka(): rows are keyed with it so their uncontrolled inputs are rebuilt from data. */
let tokaRenderEpoch = 0;

/** Re-render React views synchronously when possible (callers read the DOM right after). */
function flushView(view: string): void {
  try {
    flushSync(() => invalidateView(view));
  } catch {
    invalidateView(view);
  }
}

function refreshTokaList(): void {
  flushView('toka');
}

function refreshTokaFilters(): void {
  invalidateView('toka-filters');
}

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

export interface TokaFilterUiState {
  mode: 'today' | 'all' | 'custom';
  customDate: string;
  staffMode: 'all' | 'mystaff';
  layoutMode: 'default' | 'vertical' | 'horizontal' | 'custom';
  indicatorText: string;
}

export function getTokaFilterUiState(): TokaFilterUiState {
  return {
    mode: currentTokaFilterMode,
    customDate: currentTokaCustomDate,
    staffMode: currentTokaStaffFilterMode,
    layoutMode: globalTokaLayoutMode,
    indicatorText: tokaFilterIndicatorText,
  };
}

export function toggleTokaMyStaffFilter(): void {
  currentTokaStaffFilterMode = currentTokaStaffFilterMode === 'all' ? 'mystaff' : 'all';
  tokaRenderLimit = TOKA_KACHI_PAGE_SIZE;
  const staffName = storageService.getActiveAuthorName();
  tokaFilterIndicatorText = currentTokaStaffFilterMode === 'mystaff'
    ? `ফিল্টার: শুধু আমার কাঁচি (${staffName})`
    : 'ফিল্টার: সব কাঁচি';
  refreshTokaFilters();
  renderToka();
}

export function setTokaDateFilterMode(mode: 'today' | 'all' | 'custom'): void {
  currentTokaFilterMode = mode;
  tokaRenderLimit = TOKA_KACHI_PAGE_SIZE;

  if (mode === 'today') {
    tokaFilterIndicatorText = 'প্রদর্শন: আজকের কাঁচি';
  } else if (mode === 'all') {
    tokaFilterIndicatorText = 'প্রদর্শন: সব কাঁচি';
  } else if (mode === 'custom') {
    tokaFilterIndicatorText = `প্রদর্শন: ${currentTokaCustomDate || 'নির্দিষ্ট তারিখ'}`;
  }

  refreshTokaFilters();
  renderToka();
}

export function applyTokaCustomDateFilter(customDate?: string): void {
  const input = document.getElementById('toka-custom-date-input') as HTMLInputElement | null;
  const dateVal = customDate || input?.value || '';
  currentTokaCustomDate = dateVal.trim();
  tokaRenderLimit = TOKA_KACHI_PAGE_SIZE;
  tokaFilterIndicatorText = `প্রদর্শন: ${toDisplayDate(currentTokaCustomDate) || 'নির্দিষ্ট তারিখ'}`;
  refreshTokaFilters();
  renderToka();
}

export function getTokaDateFilterState(): { mode: 'today' | 'all' | 'custom'; customDate: string } {
  return {
    mode: currentTokaFilterMode,
    customDate: currentTokaCustomDate,
  };
}

function syncGlobalLayoutModeFromCards(): void {
  const visible = getFilteredVisibleKachisForToka();
  if (visible.length === 0) {
    refreshTokaFilters();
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
  refreshTokaFilters();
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
  refreshTokaFilters();
  renderToka();
}

export function toggleKachiRowsExpand(kachiId: string): void {
  if (expandedKachiRows.has(kachiId)) {
    expandedKachiRows.delete(kachiId);
  } else {
    expandedKachiRows.add(kachiId);
  }
  refreshTokaList();
  syncGlobalLayoutModeFromCards();
}

export function toggleKachiHorizontalExpand(kachiId: string): void {
  if (horizontallyFullKachis.has(kachiId)) {
    horizontallyFullKachis.delete(kachiId);
  } else {
    horizontallyFullKachis.add(kachiId);
  }
  refreshTokaList();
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

export interface TokaRowViewModel {
  row: KachiRow;
  rowClass: string;
  biraTokaVal: string;
  isBiraFound: boolean;
  displayCustomerVal: string;
  showSaveBtn: boolean;
  qtyVal: string;
  rateVal: string;
  totalText: string;
}

function getTokaRowViewModel(
  row: KachiRow,
  rIndex: number,
  activeRows: KachiRow[],
  lookup?: TokaCustomerLookup
): TokaRowViewModel {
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

  return {
    row,
    rowClass,
    biraTokaVal,
    isBiraFound,
    displayCustomerVal,
    showSaveBtn,
    qtyVal,
    rateVal,
    totalText: formatCurrency(rowTotal),
  };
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

export interface TokaKachiViewModel {
  kachi: Kachi;
  isCollapsed: boolean;
  isExpanded: boolean;
  isHorizFull: boolean;
  rowCount: number;
  kachiQty: number;
  kachiTotal: number;
  rows: TokaRowViewModel[];
}

export interface TokaPermissions {
  canCreateKachi: boolean;
  canEditKachi: boolean;
  canDeleteKachi: boolean;
  canCreateToka: boolean;
  canEditToka: boolean;
  canDeleteToka: boolean;
  canViewChalan: boolean;
  canPrintDag: boolean;
}

export interface TokaViewModel {
  epoch: number;
  perms: TokaPermissions;
  kachis: TokaKachiViewModel[];
  totalKachiCount: number;
  remainingKachis: number;
}

export function getTokaPermissions(): TokaPermissions {
  return {
    canCreateKachi: storageService.canPerformAction('kachi', 'create'),
    canEditKachi: storageService.canPerformAction('kachi', 'edit'),
    canDeleteKachi: storageService.canPerformAction('kachi', 'delete'),
    canCreateToka: storageService.canPerformAction('toka', 'create'),
    canEditToka: storageService.canPerformAction('toka', 'edit'),
    canDeleteToka: storageService.canPerformAction('toka', 'delete'),
    canViewChalan: storageService.canPerformAction('chalan', 'view'),
    canPrintDag: storageService.canPerformAction('dag_somosti', 'print'),
  };
}

/** Everything the kachi list needs to render (pure: no DOM access). */
export function getTokaViewModel(): TokaViewModel {
  const kachis = getFilteredVisibleKachisForToka();
  const perms = getTokaPermissions();
  const customerLookup = kachis.length > 0 ? buildTokaCustomerLookup() : undefined;
  const isAuth = authService.isAuthenticated();
  const visibleKachiCount = Math.min(kachis.length, tokaRenderLimit);
  const cards: TokaKachiViewModel[] = new Array(visibleKachiCount);

  for (let kIdx = 0; kIdx < visibleKachiCount; kIdx++) {
    const kachi = kachis[kIdx];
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

    cards[kIdx] = {
      kachi,
      isCollapsed: Boolean(kachi.isCollapsed),
      isExpanded: expandedKachiRows.has(kachi.id),
      isHorizFull: horizontallyFullKachis.has(kachi.id),
      rowCount: activeRows.length,
      kachiQty,
      kachiTotal,
      rows: activeRows.map((row, rIndex) => getTokaRowViewModel(row, rIndex, activeRows, customerLookup)),
    };
  }

  return {
    epoch: tokaRenderEpoch,
    perms,
    kachis: cards,
    totalKachiCount: kachis.length,
    remainingKachis: kachis.length - visibleKachiCount,
  };
}

/** Full re-render of the kachi list (rows are rebuilt from storage, same as the old full re-render). */
export function renderToka(): void {
  tokaRenderEpoch++;
  refreshTokaList();
  updateTotals();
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
  badge.textContent = '';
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

export interface TokaAutocompleteMatch {
  customer: Customer;
  codeBn: string;
}

export interface TokaAutocompleteState {
  kachiId: string;
  rowId: string;
  matches: TokaAutocompleteMatch[];
  notice: { kind: 'not-found' | 'new-name'; text: string } | null;
}

let tokaAutocompleteState: TokaAutocompleteState | null = null;

export function getTokaAutocompleteState(): TokaAutocompleteState | null {
  return tokaAutocompleteState;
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
  focusedDropdownIndex = -1;

  const parsedQuery = parsePaikarInputText(query);
  const effectiveQuery = parsedQuery.hasCodeSuffix ? parsedQuery.namePart : query;
  const matches = precomputedMatches ?? storageService.searchCustomersForToka(effectiveQuery);
  let notice: TokaAutocompleteState['notice'] = null;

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

    if (!existing && matches.length === 0) {
      notice = { kind: isCodeLike ? 'not-found' : 'new-name', text: trimmed };
    }
  }

  tokaAutocompleteState = {
    kachiId,
    rowId,
    matches: matches.map((customer) => ({ customer, codeBn: formatPaikarCodeBengali(customer.customerCode) })),
    notice,
  };
  flushView('toka-ac');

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

/** Re-render after a row was inserted (existing rows keep their DOM), expand the card and update the entry counter. */
function syncAfterIncrementalAdd(kachiId: string): void {
  refreshTokaList();
  const card = document.getElementById(`kachi-card-${kachiId}`);
  if (card && card.classList.contains('is-collapsed')) {
    card.classList.remove('is-collapsed');
  }
  const totalRowElem = document.getElementById('total-row-count');
  if (totalRowElem) {
    const summary = storageService.getTokaSummaryForCurrentUser();
    totalRowElem.textContent = toBengaliNumber(summary.entryCount);
  }
}

export function addRow(kachiId: string): void {
  blurActiveInputWithoutKeyboard();
  const newRow = storageService.addRowToKachi(kachiId);
  if (!newRow) return;

  syncAfterIncrementalAdd(kachiId);

  // Scroll the newly created row into view WITHOUT calling .focus() so Android keyboard remains closed
  const scrollWrap = document.getElementById(`toka-table-wrap-${kachiId}`);
  if (scrollWrap) {
    scrollWrap.scrollTop = scrollWrap.scrollHeight;
  }
  try {
    document.getElementById(`row-${newRow.id}`)?.scrollIntoView({ block: 'nearest', behavior: 'auto' });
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

  syncAfterIncrementalAdd(kachiId);

  // Scroll gently into view WITHOUT calling .focus() so Android keyboard remains closed
  try {
    document.getElementById(`row-${newRow.id}`)?.scrollIntoView({ block: 'nearest', behavior: 'auto' });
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

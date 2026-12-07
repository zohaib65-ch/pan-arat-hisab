/**
 * Kotiyan (দৈনিক খতিয়ান) Manager
 * Compiles all transactions across all Kachis into a single consolidated ledger
 * grouped by customer, rendering 3-column customer cards and print layout.
 * Supports both A4 and A3 paper size selection.
 */

import { toast } from 'sonner';
import { icon } from '@/src/lib/icons';
import { storageService } from '../../services/storage/storageService';
import { authService } from '../../services/auth/authService';
import { indexedDbService } from '../../services/storage/indexedDbService';
import {
  toBengaliNumber,
  getFormattedBengaliDate,
  getFormattedBengaliTime,
  formatPrintNumberBengali,
  escapeHtml,
  parseBengaliOrEnglishNumber,
  parseDateStringToDate,
  toDisplayDate,
  toCanonicalDateKey,
  getFormattedToday,
  getBengaliWeekdayName
} from '../../utils/bengali';
import { calculateRowTotal, formatCustomerCode } from '../../utils/calculations';
import { switchView, invalidateViewRenderCache, registerKotiyanStateSignatureProvider } from '../common/navigation';
import { getTokaDateFilterState } from '../toka/tokaManager';
import { PAN_LEAF_HEADER_LOGO_SVG } from '../chalan/chalanManager';
import { showToast } from '../baki/bakiManager';
import type { KotiyanCustomerGroup, KotiyanPaperSize, KotiyanTransaction, Kachi } from '../../types/index';

export type { KotiyanPaperSize };

export type KotiyanDateFilterMode = 'today' | 'range';

export interface OfficialKotiyanBatch {
  batchId: string;
  kachiIds: string[];
  kachiNames: string[];
  grandTotal: number;
  finalizedAt: string;
  finalizedBy: string;
}

export interface OfficialKotiyanRecord {
  scopeKey: string;
  displayDate: string;
  kachiIds: string[];
  kachiNames: string[];
  grandTotal: number;
  finalizedAt: string;
  finalizedBy: string;
  batches?: OfficialKotiyanBatch[];
}

const OFFICIAL_KOTIYANS_STORAGE_KEY = 'dainik_toka_official_kotiyans_v1';
const OFFICIAL_KOTIYANS_IDB_META_KEY = 'official_kotiyans_by_date';

let currentKotiyanPaperSize: KotiyanPaperSize = 'A3';
let currentKotiyanDateFilterMode: KotiyanDateFilterMode = 'today';
let currentKotiyanFromDate: string = toCanonicalDateKey(new Date());
let currentKotiyanToDate: string = toCanonicalDateKey(new Date());
let dateWiseExcludedKachiIdsByScope: Record<string, Set<string>> = {};
let officialKotiyansHydratedFromIdb = false;
const KOTIYAN_FILTER_SESSION_KEY = 'amararot_kotiyan_filter_v1';

let kotiyanLastRenderedScopeKey: string | null = null;
let kotiyanFilterScopeKey: string | null = null;

const KOTIYAN_GRID_PAGE_SIZE = 40;
let kotiyanGridLimit = KOTIYAN_GRID_PAGE_SIZE;
let kotiyanGridLastScopeKey = '';
let kotiyanPrintContainerFitted = false;

let cachedOfficialRegistryRaw: string | null = null;
let cachedOfficialRegistryObj: Record<string, OfficialKotiyanRecord> | null = null;

export function loadMoreKotiyanCards(): void {
  kotiyanGridLimit += KOTIYAN_GRID_PAGE_SIZE;
  renderKotiyanView();
}

export function ensureKotiyanPrintContainerFitted(): void {
  if (kotiyanPrintContainerFitted || typeof document === 'undefined') return;
  const container = document.getElementById('kotiyan-print-container');
  if (container) {
    fitKotiyanInPageSheets(container, currentKotiyanPaperSize);
    kotiyanPrintContainerFitted = true;
  }
}

export function enumerateDateKeysInRange(fromInput: string, toInput: string): string[] {
  const fromKey = toCanonicalDateKey(fromInput);
  const toKey = toCanonicalDateKey(toInput);
  if (!fromKey && !toKey) return [];
  const startKey = fromKey || toKey;
  const endKey = toKey || fromKey;
  const [minKey, maxKey] = startKey <= endKey ? [startKey, endKey] : [endKey, startKey];

  const startDate = parseDateStringToDate(minKey);
  const endDate = parseDateStringToDate(maxKey);
  if (!startDate || !endDate) return minKey ? [minKey] : [];

  const result: string[] = [];
  const cursor = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate(), 12, 0, 0, 0);
  const limitTime = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate(), 12, 0, 0, 0).getTime();
  const MAX_DAYS = 366;

  while (cursor.getTime() <= limitTime && result.length < MAX_DAYS) {
    const key = toCanonicalDateKey(cursor);
    if (key) result.push(key);
    cursor.setDate(cursor.getDate() + 1);
  }
  return result;
}

export function formatKotiyanDateWithDash(dateInput: string): string {
  const canonical = toCanonicalDateKey(dateInput);
  if (!canonical) return toDisplayDate(dateInput, true);
  return toDisplayDate(canonical, true).replace(/\//g, '-');
}

export function getKotiyanDateFilterState(): {
  mode: KotiyanDateFilterMode;
  fromDate: string;
  toDate: string;
  customDate: string;
  activeDateKey: string;
  scopeKey: string;
  isMultiDay: boolean;
  displayDate: string;
  selectedDates: string[];
} {
  const todayKey = toCanonicalDateKey(new Date());
  if (currentKotiyanDateFilterMode === 'today') {
    return {
      mode: 'today',
      fromDate: todayKey,
      toDate: todayKey,
      customDate: todayKey,
      activeDateKey: todayKey,
      scopeKey: todayKey,
      isMultiDay: false,
      displayDate: toDisplayDate(todayKey, true),
      selectedDates: todayKey ? [todayKey] : [],
    };
  }

  const rawFrom = (currentKotiyanFromDate || '').trim();
  const rawTo = (currentKotiyanToDate || '').trim();
  const canonFrom = toCanonicalDateKey(rawFrom) || toCanonicalDateKey(rawTo) || todayKey;
  const canonTo = toCanonicalDateKey(rawTo) || canonFrom;
  const [fromKey, toKey] = canonFrom <= canonTo ? [canonFrom, canonTo] : [canonTo, canonFrom];
  const isMultiDay = Boolean(fromKey && toKey && fromKey !== toKey);
  const selectedDates = enumerateDateKeysInRange(fromKey, toKey);

  return {
    mode: 'range',
    fromDate: fromKey,
    toDate: toKey,
    customDate: fromKey,
    activeDateKey: isMultiDay ? `${fromKey}..${toKey}` : fromKey,
    scopeKey: isMultiDay ? `range_${fromKey}_${toKey}` : fromKey,
    isMultiDay,
    displayDate: isMultiDay
      ? `${formatKotiyanDateWithDash(fromKey)} থেকে ${formatKotiyanDateWithDash(toKey)}`
      : toDisplayDate(fromKey, true),
    selectedDates,
  };
}

export function loadOfficialKotiyanRegistry(): Record<string, OfficialKotiyanRecord> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(OFFICIAL_KOTIYANS_STORAGE_KEY);
    if (!raw) {
      cachedOfficialRegistryRaw = null;
      cachedOfficialRegistryObj = null;
      return {};
    }
    if (raw === cachedOfficialRegistryRaw && cachedOfficialRegistryObj) {
      return { ...cachedOfficialRegistryObj };
    }
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      cachedOfficialRegistryRaw = raw;
      cachedOfficialRegistryObj = parsed as Record<string, OfficialKotiyanRecord>;
      return { ...cachedOfficialRegistryObj };
    }
  } catch (e) {
    console.warn('[Kotiyan] Failed to parse official kotiyan registry:', e);
  }
  return {};
}

function saveOfficialKotiyanRegistry(registry: Record<string, OfficialKotiyanRecord>): void {
  cachedOfficialRegistryRaw = null;
  cachedOfficialRegistryObj = null;
  if (typeof localStorage !== 'undefined') {
    try {
      const json = JSON.stringify(registry);
      localStorage.setItem(OFFICIAL_KOTIYANS_STORAGE_KEY, json);
      cachedOfficialRegistryRaw = json;
      cachedOfficialRegistryObj = { ...registry };
    } catch (e) {
      console.warn('[Kotiyan] Failed to save official kotiyan registry to localStorage:', e);
    }
  }
  indexedDbService.saveMetaValue(OFFICIAL_KOTIYANS_IDB_META_KEY, registry).catch((e) => {
    console.warn('[Kotiyan] Failed to mirror official kotiyan registry to IndexedDB:', e);
  });
}

export async function hydrateOfficialKotiyansFromIndexedDb(): Promise<Record<string, OfficialKotiyanRecord>> {
  const localReg = loadOfficialKotiyanRegistry();
  try {
    const idbReg = await indexedDbService.getMetaValue<Record<string, OfficialKotiyanRecord>>(OFFICIAL_KOTIYANS_IDB_META_KEY);
    if (idbReg && typeof idbReg === 'object' && !Array.isArray(idbReg)) {
      let changed = false;
      const merged: Record<string, OfficialKotiyanRecord> = { ...localReg };
      for (const [k, rec] of Object.entries(idbReg)) {
        if (!rec || !rec.scopeKey) continue;
        if (!merged[k]) {
          merged[k] = rec;
          changed = true;
        }
      }
      if (changed && typeof localStorage !== 'undefined') {
        try {
          const json = JSON.stringify(merged);
          localStorage.setItem(OFFICIAL_KOTIYANS_STORAGE_KEY, json);
          cachedOfficialRegistryRaw = json;
          cachedOfficialRegistryObj = { ...merged };
        } catch {
          cachedOfficialRegistryRaw = null;
          cachedOfficialRegistryObj = null;
        }
      }
      officialKotiyansHydratedFromIdb = true;
      return merged;
    }
  } catch (e) {
    console.warn('[Kotiyan] hydrateOfficialKotiyansFromIndexedDb error:', e);
  }
  officialKotiyansHydratedFromIdb = true;
  return localReg;
}

function buildFinalizedKachiIndex(
  registry: Record<string, OfficialKotiyanRecord>
): Map<string, { scopeKey: string; displayDate: string; finalizedAt: string }> {
  const index = new Map<string, { scopeKey: string; displayDate: string; finalizedAt: string }>();
  Object.values(registry).forEach((rec) => {
    if (!rec || !Array.isArray(rec.kachiIds)) return;
    rec.kachiIds.forEach((kId) => {
      if (kId && !index.has(kId)) {
        index.set(kId, {
          scopeKey: rec.scopeKey,
          displayDate: rec.displayDate,
          finalizedAt: rec.finalizedAt,
        });
      }
    });
  });
  return index;
}

export function isKachiInOfficialKotiyan(kachiId: string): boolean {
  if (!kachiId) return false;
  const registry = loadOfficialKotiyanRegistry();
  return buildFinalizedKachiIndex(registry).has(kachiId);
}

export function getOfficialKotiyanRecord(scopeKey?: string): OfficialKotiyanRecord | null {
  const registry = loadOfficialKotiyanRegistry();
  const key = scopeKey || getKotiyanDateFilterState().scopeKey;
  return registry[key] || null;
}

export function getAllOfficialKotiyanRecords(): Record<string, OfficialKotiyanRecord> {
  return loadOfficialKotiyanRegistry();
}

export function syncKotiyanDateFilterUI(): void {
  if (typeof document === 'undefined') return;
  const btnToday = document.getElementById('kotiyan-filter-btn-today');
  const rangeWrap = document.getElementById('kotiyan-date-range-wrap');
  const fromInput = document.getElementById('kotiyan-from-date-input') as HTMLInputElement | null;
  const toInput = document.getElementById('kotiyan-to-date-input') as HTMLInputElement | null;

  const isToday = currentKotiyanDateFilterMode === 'today';
  if (btnToday) {
    if (isToday) {
      btnToday.classList.add('active');
      btnToday.style.background = '#15803d';
      btnToday.style.color = '#ffffff';
    } else {
      btnToday.classList.remove('active');
      btnToday.style.background = '#ffffff';
      btnToday.style.color = '#166534';
    }
  }

  if (rangeWrap) {
    rangeWrap.style.display = 'inline-flex';
    rangeWrap.style.borderColor = isToday ? '#86efac' : '#15803d';
    rangeWrap.style.background = isToday ? '#ffffff' : '#f0fdf4';
  }

  const todayCanonical = toCanonicalDateKey(new Date());
  const activeFrom = isToday ? todayCanonical : (toCanonicalDateKey(currentKotiyanFromDate) || todayCanonical);
  const activeTo = isToday ? todayCanonical : (toCanonicalDateKey(currentKotiyanToDate) || activeFrom);

  if (fromInput && fromInput.value !== activeFrom) {
    fromInput.value = activeFrom;
  }
  if (toInput && toInput.value !== activeTo) {
    toInput.value = activeTo;
  }
}

export function setKotiyanDateFilter(mode: KotiyanDateFilterMode | 'custom', shouldRender: boolean = true): void {
  const todayKey = toCanonicalDateKey(new Date());
  if (mode === 'today') {
    currentKotiyanDateFilterMode = 'today';
    currentKotiyanFromDate = todayKey;
    currentKotiyanToDate = todayKey;
  } else {
    currentKotiyanDateFilterMode = 'range';
    if (!currentKotiyanFromDate) currentKotiyanFromDate = todayKey;
    if (!currentKotiyanToDate) currentKotiyanToDate = currentKotiyanFromDate;
  }
  persistKotiyanFilterStateToSession();
  invalidateViewRenderCache('kotiyan');
  syncKotiyanDateFilterUI();
  if (shouldRender) {
    renderKotiyanView();
  }
}

export function setKotiyanDateRange(fromDate: string, toDate: string, shouldRender: boolean = true): void {
  const todayKey = toCanonicalDateKey(new Date());
  const rawFrom = (fromDate || '').trim();
  const rawTo = (toDate || '').trim();
  const canonFrom = toCanonicalDateKey(rawFrom) || toCanonicalDateKey(rawTo) || todayKey;
  const canonTo = toCanonicalDateKey(rawTo) || canonFrom;

  const [normalizedFrom, normalizedTo] = canonFrom <= canonTo ? [canonFrom, canonTo] : [canonTo, canonFrom];
  currentKotiyanFromDate = normalizedFrom;
  currentKotiyanToDate = normalizedTo;
  currentKotiyanDateFilterMode =
    normalizedFrom === todayKey && normalizedTo === todayKey ? 'today' : 'range';

  persistKotiyanFilterStateToSession();
  invalidateViewRenderCache('kotiyan');
  syncKotiyanDateFilterUI();
  if (shouldRender) {
    renderKotiyanView();
  }
}

export function applyKotiyanDateRange(fromDate?: string, toDate?: string): void {
  const fromInput = typeof document !== 'undefined'
    ? (document.getElementById('kotiyan-from-date-input') as HTMLInputElement | null)
    : null;
  const toInput = typeof document !== 'undefined'
    ? (document.getElementById('kotiyan-to-date-input') as HTMLInputElement | null)
    : null;

  const rawFrom = (fromDate !== undefined ? fromDate : (fromInput?.value || '')).trim();
  const rawTo = (toDate !== undefined ? toDate : (toInput?.value || '')).trim();

  if (!rawFrom && !rawTo) {
    setKotiyanDateFilter('today', true);
    return;
  }

  const canonFrom = toCanonicalDateKey(rawFrom) || toCanonicalDateKey(rawTo);
  const canonTo = toCanonicalDateKey(rawTo) || canonFrom;
  if (!canonFrom || !canonTo) {
    showToast('অনুগ্রহ করে সঠিক তারিখ নির্বাচন করুন।', 'warning');
    return;
  }

  if (canonFrom > canonTo) {
    showToast('শুরু তারিখ শেষ তারিখের পরের হওয়ায় তারিখ দুটি স্বয়ংক্রিয়ভাবে সমন্বয় করা হয়েছে।', 'info');
  }

  setKotiyanDateRange(canonFrom, canonTo, true);
}

export function applyKotiyanCustomDate(customDate?: string): void {
  const val = (customDate || '').trim();
  if (!val) {
    setKotiyanDateFilter('today', true);
    return;
  }
  const canonical = toCanonicalDateKey(val);
  if (!canonical) {
    showToast('অনুগ্রহ করে সঠিক তারিখ নির্বাচন করুন।', 'warning');
    return;
  }
  setKotiyanDateRange(canonical, canonical, true);
}

export function toggleDateWiseKachiSelection(kachiId: string, isChecked?: boolean): void {
  if (!kachiId) return;
  const scope = getKotiyanDateFilterState();
  const scopeKey = scope.scopeKey || 'today';
  if (!dateWiseExcludedKachiIdsByScope[scopeKey]) {
    dateWiseExcludedKachiIdsByScope[scopeKey] = new Set<string>();
  }
  const excludedSet = dateWiseExcludedKachiIdsByScope[scopeKey];
  const shouldInclude = isChecked !== undefined ? isChecked : excludedSet.has(kachiId);
  if (shouldInclude) {
    excludedSet.delete(kachiId);
  } else {
    excludedSet.add(kachiId);
  }
  invalidateViewRenderCache('kotiyan');
  renderKotiyanView();
}

export function selectAllDateWiseKachis(): void {
  const scope = getKotiyanDateFilterState();
  const scopeKey = scope.scopeKey || 'today';
  delete dateWiseExcludedKachiIdsByScope[scopeKey];
  invalidateViewRenderCache('kotiyan');
  renderKotiyanView();
}

export const KOTIYAN_PAN_LEAF_WATERMARK_SVG = `
  <div class="kotiyan-watermark print:fixed! print:top-[50%]! print:left-[50%]! print:transform-[translate(-50%,-50%)]! print:w-110! print:max-w-[65%]! print:pointer-events-none! print:z-0! print:opacity-[0.045]! print:flex! print:items-center! print:justify-center! print:[-webkit-print-color-adjust:exact]! print:[print-color-adjust:exact]!" aria-hidden="true">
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

export interface StandaloneKotiyanData {
  customerMap: Map<string, KotiyanCustomerGroup>;
  grandTotal: number;
  formattedDate: string;
  paperSize?: KotiyanPaperSize;
  selectedDates?: string[];
}

export function getKotiyanPaperSize(): KotiyanPaperSize {
  return currentKotiyanPaperSize;
}

let currentKotiyanKachiFilter: string[] | null = null;

function getCurrentAuthScopeKey(): string {
  return `${authService.getActiveArotId() || 'default'}|${authService.getCurrentUser()?.userId || 'anon'}`;
}

function persistKotiyanFilterStateToSession(): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    const scopeKey = getCurrentAuthScopeKey();
    if (!currentKotiyanKachiFilter || currentKotiyanKachiFilter.length === 0) {
      sessionStorage.removeItem(KOTIYAN_FILTER_SESSION_KEY);
      return;
    }
    sessionStorage.setItem(
      KOTIYAN_FILTER_SESSION_KEY,
      JSON.stringify({
        scopeKey,
        kachiIds: [...currentKotiyanKachiFilter],
        dateMode: currentKotiyanDateFilterMode,
        fromDate: currentKotiyanFromDate,
        toDate: currentKotiyanToDate,
        paperSize: currentKotiyanPaperSize,
      })
    );
  } catch {
    // ignore storage errors
  }
}

function hydrateKotiyanFilterStateFromSession(currentScopeKey: string): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    const raw = sessionStorage.getItem(KOTIYAN_FILTER_SESSION_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as {
      scopeKey?: string;
      kachiIds?: string[];
      dateMode?: KotiyanDateFilterMode;
      fromDate?: string;
      toDate?: string;
      paperSize?: KotiyanPaperSize;
    };
    if (!parsed || parsed.scopeKey !== currentScopeKey) return;
    if (Array.isArray(parsed.kachiIds) && parsed.kachiIds.length > 0) {
      const validIds = parsed.kachiIds.filter((id) => {
        const k = storageService.findKachiById(id);
        return Boolean(k && !k.isVoided && storageService.canAccessKachiForCurrentUser(k));
      });
      if (validIds.length > 0) {
        currentKotiyanKachiFilter = Array.from(new Set(validIds));
        kotiyanFilterScopeKey = currentScopeKey;
        if (parsed.dateMode === 'range' || parsed.dateMode === 'today') {
          currentKotiyanDateFilterMode = parsed.dateMode;
        }
        if (parsed.fromDate) currentKotiyanFromDate = parsed.fromDate;
        if (parsed.toDate) currentKotiyanToDate = parsed.toDate;
        if (parsed.paperSize === 'A4' || parsed.paperSize === 'A3') {
          currentKotiyanPaperSize = parsed.paperSize;
        }
      } else {
        sessionStorage.removeItem(KOTIYAN_FILTER_SESSION_KEY);
      }
    }
  } catch {
    // ignore parse errors
  }
}

export function getKotiyanViewStateSignature(): string {
  const scope = getKotiyanDateFilterState();
  const excludedSet = dateWiseExcludedKachiIdsByScope[scope.scopeKey];
  const excludedSig = excludedSet && excludedSet.size > 0 ? Array.from(excludedSet).sort().join(',') : '';
  const filterSig = currentKotiyanKachiFilter && currentKotiyanKachiFilter.length > 0
    ? [...currentKotiyanKachiFilter].sort().join(',')
    : '';
  return `${getCurrentAuthScopeKey()}|f:${filterSig}|dm:${scope.mode}|fd:${scope.fromDate}|td:${scope.toDate}|ps:${currentKotiyanPaperSize}|x:${excludedSig}`;
}

registerKotiyanStateSignatureProvider(getKotiyanViewStateSignature);

export function setKotiyanKachiFilter(kachiIds: string[] | null): void {
  const nextIds = kachiIds && kachiIds.length > 0 ? Array.from(new Set(kachiIds)) : null;
  currentKotiyanKachiFilter = nextIds;
  kotiyanFilterScopeKey = nextIds ? getCurrentAuthScopeKey() : null;
  persistKotiyanFilterStateToSession();
  invalidateViewRenderCache('kotiyan');
}

export function getKotiyanKachiFilter(): string[] | null {
  return currentKotiyanKachiFilter ? [...currentKotiyanKachiFilter] : null;
}

export function clearKotiyanKachiFilter(): void {
  currentKotiyanKachiFilter = null;
  kotiyanFilterScopeKey = null;
  persistKotiyanFilterStateToSession();
  invalidateViewRenderCache('kotiyan');
}

export function clearKotiyanKachiFilterAndRender(): void {
  clearKotiyanKachiFilter();
  renderKotiyanView();
  const globalWin = window as any;
  if (typeof globalWin?.showToast === 'function') {
    globalWin.showToast('নির্বাচিত তারিখের সকল কাঁচি সমন্বিত খতিয়ান প্রদর্শিত হচ্ছে', 'info');
  }
}

type CompiledKotiyanResult = {
  customerMap: Map<string, KotiyanCustomerGroup>;
  grandTotal: number;
  formattedDate: string;
  filteredKachis: Kachi[];
  dateMatchedKachis: Kachi[];
  activeDateKey: string;
  fromDate: string;
  toDate: string;
  selectedDates: string[];
  isFiltered: boolean;
  filterKachiNames: string[];
};

let compiledKotiyanMemo: { key: string; result: CompiledKotiyanResult } | null = null;

export function compileKotiyanCustomerData(
  targetDate?: string | { fromDate: string; toDate: string },
  filterKachiIds?: string[] | null
): CompiledKotiyanResult {
  let rangeFromKey = '';
  let rangeToKey = '';
  let isAllInternalMode = false;
  let invalidDateRequested = false;
  let displayDateText = '';
  let scopeKey = 'today';
  let selectedDates: string[] = [];

  if (targetDate !== undefined) {
    if (typeof targetDate === 'object' && targetDate !== null) {
      const f = toCanonicalDateKey(targetDate.fromDate);
      const t = toCanonicalDateKey(targetDate.toDate);
      if (!f || !t) {
        invalidDateRequested = true;
        displayDateText = `${toDisplayDate(targetDate.fromDate, true)} – ${toDisplayDate(targetDate.toDate, true)}`;
      } else {
        [rangeFromKey, rangeToKey] = f <= t ? [f, t] : [t, f];
        selectedDates = enumerateDateKeysInRange(rangeFromKey, rangeToKey);
        const isMulti = rangeFromKey !== rangeToKey;
        scopeKey = isMulti ? `range_${rangeFromKey}_${rangeToKey}` : rangeFromKey;
        displayDateText = isMulti
          ? `${formatKotiyanDateWithDash(rangeFromKey)} থেকে ${formatKotiyanDateWithDash(rangeToKey)}`
          : toDisplayDate(rangeFromKey, true);
      }
    } else if (targetDate === 'all' || targetDate.trim() === '') {
      isAllInternalMode = true;
      displayDateText = getFormattedToday();
      scopeKey = 'all';
    } else {
      const canonical = toCanonicalDateKey(targetDate);
      if (!canonical) {
        invalidDateRequested = true;
        displayDateText = toDisplayDate(targetDate, true);
      } else {
        rangeFromKey = canonical;
        rangeToKey = canonical;
        selectedDates = [canonical];
        scopeKey = canonical;
        displayDateText = toDisplayDate(canonical, true);
      }
    }
  } else {
    const scope = getKotiyanDateFilterState();
    rangeFromKey = scope.fromDate;
    rangeToKey = scope.toDate;
    selectedDates = scope.selectedDates;
    scopeKey = scope.scopeKey;
    displayDateText = scope.displayDate;
    if (!rangeFromKey || !rangeToKey) {
      invalidDateRequested = true;
    }
  }

  const activeDateKey = isAllInternalMode
    ? ''
    : rangeFromKey === rangeToKey
    ? rangeFromKey
    : `${rangeFromKey}..${rangeToKey}`;

  // Determine ownership scoping: Staff and non-AllStaff Moderators see ONLY their own Kachis/rows
  const authIsReady = authService.isAuthenticated();
  const authUser = authService.getCurrentUser();
  const restrictToOwnEntries = Boolean(
    authIsReady &&
      authUser &&
      (authUser.role === 'staff' || (authUser.role === 'moderator' && !authUser.staffScope?.canViewAllStaff))
  );

  const effectiveFilter =
    filterKachiIds !== undefined ? filterKachiIds : currentKotiyanKachiFilter;
  const isFiltered = Boolean(effectiveFilter && effectiveFilter.length > 0);
  const excludedSet = !isFiltered && targetDate === undefined ? dateWiseExcludedKachiIdsByScope[scopeKey] : undefined;

  const allKachisRaw = storageService.getKachis();
  const arotId = authService.getActiveArotId() || 'default';
  const authSig = authIsReady && authUser
    ? `${authUser.userId}:${authUser.role}:${authUser.staffScope?.canViewAllStaff ? '1' : '0'}:${(authUser.staffScope?.allowedStaffNames || []).join(',')}`
    : 'anon';
  const filterSig = isFiltered && effectiveFilter ? effectiveFilter.join(',') : '';
  const excludedSig = excludedSet && excludedSet.size > 0 ? Array.from(excludedSet).sort().join(',') : '';
  const memoKey = `${arotId}|${authSig}|kv${storageService.getKachiDataVersion()}|cv${storageService.getCustomerDataVersion()}|kc${allKachisRaw.length}|${isAllInternalMode ? 'all' : invalidDateRequested ? `inv:${displayDateText}` : activeDateKey}|${scopeKey}|f:${filterSig}|x:${excludedSig}`;

  if (compiledKotiyanMemo && compiledKotiyanMemo.key === memoKey) {
    return compiledKotiyanMemo.result;
  }

  // Gather all non-voided Kachis, enforce ownership filter, and strictly deduplicate by kachi.id
  const seenKachiIds = new Set<string>();
  const uniqueActiveKachis: Kachi[] = [];
  for (let i = 0; i < allKachisRaw.length; i++) {
    const k = allKachisRaw[i];
    if (k.isVoided || !k.id || seenKachiIds.has(k.id)) continue;
    seenKachiIds.add(k.id);
    if (authIsReady && !storageService.canAccessKachiForCurrentUser(k)) continue;
    uniqueActiveKachis.push(k);
  }

  // Strictly match inclusive date range [rangeFromKey..rangeToKey] (never leak Kachis outside range)
  let dateMatchedKachis: Kachi[];
  if (invalidDateRequested) {
    dateMatchedKachis = [];
  } else if (!isAllInternalMode && rangeFromKey && rangeToKey) {
    dateMatchedKachis = uniqueActiveKachis.filter((k) => {
      const kachiKey = toCanonicalDateKey(k.date || k.createdAt);
      return Boolean(kachiKey && kachiKey >= rangeFromKey && kachiKey <= rangeToKey);
    });
  } else {
    dateMatchedKachis = uniqueActiveKachis;
  }

  let kachis: Kachi[] = dateMatchedKachis;

  if (isFiltered && effectiveFilter) {
    const filterSet = new Set(effectiveFilter);
    kachis = dateMatchedKachis.filter((k) => filterSet.has(k.id));
  } else if (excludedSet && excludedSet.size > 0) {
    kachis = dateMatchedKachis.filter((k) => !excludedSet.has(k.id));
  }

  const filterKachiNames = isFiltered ? kachis.filter((k) => !k.isVoided).map((k) => k.name) : [];
  const customerMap = new Map<string, KotiyanCustomerGroup>();
  const processedKachiIds = new Set<string>();
  const seenRowKeys = new Set<string>();

  for (let ki = 0; ki < kachis.length; ki++) {
    const kachi = kachis[ki];
    if (kachi.isVoided || !kachi.id || processedKachiIds.has(kachi.id)) continue;
    processedKachiIds.add(kachi.id);

    const rows = kachi.rows;
    for (let rIdx = 0; rIdx < rows.length; rIdx++) {
      const row = rows[rIdx];
      if (row.isVoided) continue;
      if (restrictToOwnEntries && !storageService.canAccessRowForCurrentUser(row, kachi)) continue;
      const rawName = (row.customer || '').trim();
      if (!rawName) continue;

      const rowDedupKey = row.id ? `id:${row.id}` : `idx:${kachi.id}:${rIdx}`;
      if (seenRowKeys.has(rowDedupKey)) {
        continue;
      }
      seenRowKeys.add(rowDedupKey);

      const qty = Number(parseBengaliOrEnglishNumber(row.quantity)) || 0;
      const rate = Number(parseBengaliOrEnglishNumber(row.rate)) || 0;
      const lineTotal = calculateRowTotal(qty, rate);

      // Resolve customer uniquely by customerId or code so separate wholesalers with same name never merge
      let customerId = (row.customerId || '').trim();
      let customer = customerId ? storageService.findCustomerById(customerId) : undefined;
      if (!customer) {
        customer = storageService.findCustomerByNameOrCode(rawName);
        if (customer) {
          customerId = customer.customerId;
        }
      }

      // Group key: if customer identified in registry, key is `cust_${customer.customerId}`
      // If adhoc / unregistered, key is `adhoc_${rawName.toLowerCase()}`
      const custKey = customer ? `cust_${customer.customerId}` : `adhoc_${rawName.toLowerCase()}`;
      const finalCustId = customer ? customer.customerId : customerId;
      const finalCustCode = customer ? customer.customerCode : '';
      const finalCustName = customer ? customer.name : rawName;

      let group = customerMap.get(custKey);
      if (!group) {
        group = {
          customerId: finalCustId,
          customerCode: finalCustCode,
          customerName: finalCustName,
          transactions: [],
          totalQuantity: 0,
          totalAmount: 0,
        };
        customerMap.set(custKey, group);
      }

      // Preserve writer/staff source
      const author = (row.recordedBy && row.recordedBy.trim()) || (kachi.assignedStaffName || '').trim() || 'স্টাফ';

      group.transactions.push({
        rowId: row.id,
        kachiId: kachi.id,
        kachiName: kachi.name,
        biraToka: row.biraToka || '',
        quantity: qty,
        rate: rate,
        total: lineTotal,
        recordedBy: author,
      });
      group.totalQuantity += qty;
      group.totalAmount = Math.round((group.totalAmount + lineTotal) * 100) / 100;
    }
  }

  let grandTotal = 0;
  customerMap.forEach((group) => {
    grandTotal += group.totalAmount;
  });
  grandTotal = Math.round(grandTotal * 100) / 100;

  const formattedDate = displayDateText || getFormattedToday();
  const result: CompiledKotiyanResult = {
    customerMap,
    grandTotal,
    formattedDate,
    filteredKachis: kachis,
    dateMatchedKachis,
    activeDateKey,
    fromDate: rangeFromKey,
    toDate: rangeToKey,
    selectedDates,
    isFiltered,
    filterKachiNames,
  };
  compiledKotiyanMemo = { key: memoKey, result };
  return result;
}

export function selectKotiyanPaperSize(size: KotiyanPaperSize): void {
  currentKotiyanPaperSize = size === 'A4' ? 'A4' : 'A3';
  persistKotiyanFilterStateToSession();
  invalidateViewRenderCache('kotiyan');
  updateKotiyanPaperSizeUI();
  const { customerMap, grandTotal, formattedDate, selectedDates } = compileKotiyanCustomerData();
  renderKotiyanPrintContainer(customerMap, grandTotal, formattedDate, currentKotiyanPaperSize, selectedDates);
}

export function updateKotiyanPaperSizeUI(): void {
  if (typeof document === 'undefined') return;
  const btnA4 = document.getElementById('kotiyan-paper-btn-a4');
  const btnA3 = document.getElementById('kotiyan-paper-btn-a3');
  const badge = document.getElementById('kotiyan-print-btn-badge');

  const buttons = [
    { btn: btnA4, size: 'A4' },
    { btn: btnA3, size: 'A3' },
  ];

  buttons.forEach(({ btn, size }) => {
    if (btn) {
      if (currentKotiyanPaperSize === size) {
        btn.classList.add('active');
        btn.style.background = '#15803d';
        btn.style.color = '#ffffff';
      } else {
        btn.classList.remove('active');
        btn.style.background = 'transparent';
        btn.style.color = '#166534';
      }
    }
  });

  if (badge) {
    badge.textContent = currentKotiyanPaperSize;
  }
  applyKotiyanDynamicPageStyle(currentKotiyanPaperSize);
}

export function triggerKotiyanPrintWithSize(size: KotiyanPaperSize): void {
  selectKotiyanPaperSize(size);
  handleKotiyanPrint(undefined, size);
}

const KOTIYAN_FOOTER_PRINT_CSS = `
        .kotiyan-table {
          width: 100% !important;
          border-collapse: collapse !important;
          table-layout: fixed !important;
          margin: 0 !important;
          padding: 0 !important;
        }
        .kotiyan-table thead {
          display: table-header-group !important;
        }
        .kotiyan-table th {
          font-size: 13px !important;
          font-weight: 700 !important;
          color: #14532d !important;
          background: #f0fdf4 !important;
          border-bottom: 1.2px solid #86efac !important;
          border-right: 1px solid #cbd5e1 !important;
          padding: 3.5px 3px !important;
          line-height: 1.2 !important;
          white-space: nowrap !important;
        }
        .kotiyan-table th:last-child {
          border-right: none !important;
        }
        .kotiyan-table td {
          font-size: 13.5px !important;
          padding: 3px 3px !important;
          line-height: 1.22 !important;
          color: #0f172a !important;
          border-bottom: 1px solid #e2e8f0 !important;
          border-right: 1px solid #e2e8f0 !important;
          vertical-align: middle !important;
          white-space: nowrap !important;
        }
        .kotiyan-table td:last-child {
          border-right: none !important;
        }
        .kotiyan-table tbody tr:nth-child(even) {
          background-color: #f7fee7 !important;
        }
        .kotiyan-table tbody tr:nth-child(odd) {
          background-color: #ffffff !important;
        }
        .col-k-sn {
          width: 8.5% !important;
          font-size: 12.5px !important;
          font-weight: 700 !important;
          text-align: center !important;
          padding: 0 1px !important;
        }
        .col-k-writer {
          width: 17.5% !important;
          font-size: 12.5px !important;
          font-weight: 600 !important;
          text-align: left !important;
          padding-left: 2px !important;
          overflow: hidden !important;
          text-overflow: ellipsis !important;
          white-space: nowrap !important;
        }
        .col-k-kachi {
          width: 22% !important;
          font-size: 12.5px !important;
          font-weight: 600 !important;
          color: #166534 !important;
          text-align: left !important;
          padding-left: 2px !important;
          overflow: hidden !important;
          text-overflow: ellipsis !important;
          white-space: nowrap !important;
        }
        .col-k-qty {
          width: 16% !important;
          font-size: 14.5px !important;
          font-weight: 800 !important;
          color: #0f172a !important;
          text-align: right !important;
          padding-right: 2px !important;
          white-space: nowrap !important;
        }
        .col-k-rate {
          width: 16% !important;
          font-size: 14.5px !important;
          font-weight: 800 !important;
          color: #0f172a !important;
          text-align: right !important;
          padding-right: 2px !important;
          white-space: nowrap !important;
        }
        .col-k-total {
          width: 20% !important;
          font-size: 15.5px !important;
          font-weight: 800 !important;
          color: #14532d !important;
          text-align: right !important;
          padding-right: 3px !important;
          white-space: nowrap !important;
        }
        .kotiyan-card-header {
          background: #eefbf2 !important;
          border-bottom: 1.2px solid #166534 !important;
          padding: 4.5px 6px !important;
          text-align: center !important;
          margin: 0 !important;
          overflow: visible !important;
        }
        .kotiyan-wholesaler-title {
          font-size: 17.5px !important;
          font-weight: 800 !important;
          color: #14532d !important;
          text-align: center !important;
          letter-spacing: 0.2px !important;
          line-height: 1.45 !important;
          padding: 1px 2px !important;
          white-space: normal !important;
          overflow: visible !important;
          overflow-wrap: break-word !important;
          margin: 0 !important;
        }
        .kotiyan-card-footer {
          border-top: 1.2px solid #166534 !important;
          background: #f0fdf4 !important;
          padding: 3px 6px !important;
          display: flex !important;
          justify-content: space-between !important;
          align-items: center !important;
          line-height: 1.2 !important;
          margin: 0 !important;
        }
        .kotiyan-card-total-lbl {
          font-size: 13.5px !important;
          font-weight: 700 !important;
          color: #166534 !important;
        }
        .kotiyan-card-total-val {
          font-size: 17px !important;
          font-weight: 800 !important;
          color: #14532d !important;
        }
        .kotiyan-card-continue-footer {
          background: #f8fafc !important;
          border-top: 1px dashed #86efac !important;
          padding: 2px 6px !important;
          display: flex !important;
          justify-content: center !important;
          align-items: center !important;
          margin: 0 !important;
        }
        .kotiyan-continue-text {
          font-size: 11.5px !important;
          font-weight: 700 !important;
          color: #15803d !important;
        }
        .kotiyan-final-summary-wrap {
          margin-top: 2mm !important;
          width: 100% !important;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
          box-sizing: border-box !important;
          padding-top: 1.5mm !important;
          display: block !important;
        }
        .kotiyan-grand-total-card {
          border: 1.5px solid #14532d !important;
          border-radius: 4px !important;
          background-color: #14532d !important;
          background: #14532d !important;
          color: #ffffff !important;
          padding: 6px 14px !important;
          margin-top: 2mm !important;
          margin-bottom: 2mm !important;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          box-sizing: border-box !important;
        }
        .grand-total-row {
          display: flex !important;
          justify-content: space-between !important;
          align-items: center !important;
          width: 100% !important;
        }
        .grand-total-label {
          font-size: 18px !important;
          font-weight: 800 !important;
          color: #ffffff !important;
        }
        .grand-total-val {
          font-size: 26px !important;
          font-weight: 800 !important;
          color: #ffffff !important;
        }
        .kotiyan-signatures {
          display: flex !important;
          justify-content: space-between !important;
          align-items: flex-end !important;
          margin-top: 3mm !important;
          padding-top: 2px !important;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
        }
        .kotiyan-sig-box {
          text-align: center !important;
          width: 36% !important;
        }
        .kotiyan-sig-line {
          border-top: 1.2px dashed #166534 !important;
          margin-bottom: 3px !important;
          width: 160px !important;
          margin-left: auto !important;
          margin-right: auto !important;
        }
        .kotiyan-sig-label {
          font-size: 13.5px !important;
          font-weight: 700 !important;
          color: #166534 !important;
        }
        .kotiyan-footer-info {
          margin-top: 2mm !important;
          padding-top: 3px !important;
          border-top: 1px dotted #86efac !important;
          display: flex !important;
          justify-content: space-between !important;
          align-items: center !important;
          gap: 6px !important;
          font-size: 12.5px !important;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
        }
        .footer-info-line {
          display: flex !important;
          align-items: baseline !important;
          gap: 4px !important;
        }
        .footer-lbl {
          color: #166534 !important;
          font-weight: 600 !important;
        }
        .footer-val {
          color: #14532d !important;
          font-weight: 700 !important;
        }
`;

const KOTIYAN_HEADER_PRINT_CSS = `
        .kotiyan-print-header {
          width: 100% !important;
          max-width: 100% !important;
          box-sizing: border-box !important;
          text-align: center !important;
          border-bottom: 1.5px solid #166534 !important;
          padding-bottom: 3px !important;
          margin-bottom: 1.5mm !important;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
          page-break-after: avoid !important;
          break-after: avoid !important;
          position: relative !important;
          z-index: 1 !important;
          display: block !important;
          clear: both !important;
        }
        .kotiyan-print-bismillah {
          font-size: 12px !important;
          font-weight: 700 !important;
          color: #166534 !important;
          margin-bottom: 1px !important;
          letter-spacing: 0.3px !important;
          text-align: center !important;
          width: 100% !important;
          white-space: nowrap !important;
          display: block !important;
          line-height: 1.1 !important;
        }
        .kotiyan-print-brand-title {
          display: flex !important;
          align-items: center !important;
          justify-content: center !important;
          gap: 8px !important;
          margin: 1px 0 !important;
          width: 100% !important;
          text-align: center !important;
        }
        .kotiyan-print-title-text {
          font-size: 24px !important;
          font-weight: 800 !important;
          color: #14532d !important;
          line-height: 1.15 !important;
          white-space: nowrap !important;
          display: inline-block !important;
        }
        .pan-header-logo {
          width: 20px !important;
          height: 24px !important;
          flex-shrink: 0 !important;
          display: inline-block !important;
        }
        .kotiyan-print-owner-title {
          text-align: center !important;
          font-size: 13px !important;
          font-weight: 700 !important;
          color: #15803d !important;
          margin: 1px 0 !important;
          width: 100% !important;
          white-space: nowrap !important;
          display: block !important;
        }
        .kotiyan-print-subtitle {
          font-size: 12.5px !important;
          color: #166534 !important;
          font-weight: 600 !important;
          margin-bottom: 2px !important;
          text-align: center !important;
          width: 100% !important;
          white-space: nowrap !important;
          display: block !important;
        }
        .kotiyan-print-badge-wrap {
          display: flex !important;
          align-items: center !important;
          justify-content: center !important;
          margin: 1px 0 2px 0 !important;
          width: 100% !important;
        }
        .kotiyan-print-badge {
          display: inline-block !important;
          padding: 1.5px 14px !important;
          border-radius: 4px !important;
          font-size: 13px !important;
          font-weight: 800 !important;
          background: #14532d !important;
          color: #ffffff !important;
          letter-spacing: 0.3px !important;
          white-space: nowrap !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        .kotiyan-print-info-box {
          display: block !important;
          width: 100% !important;
          box-sizing: border-box !important;
          background: #f0fdf4 !important;
          border: 1px solid #86efac !important;
          border-radius: 4px !important;
          padding: 2.5px 8px !important;
          font-size: 12px !important;
          margin-top: 2px !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        .kotiyan-print-info-row {
          display: flex !important;
          justify-content: space-between !important;
          align-items: center !important;
          width: 100% !important;
          box-sizing: border-box !important;
        }
        .kotiyan-print-info-cell {
          white-space: nowrap !important;
          font-size: 12px !important;
          display: inline-flex !important;
          align-items: baseline !important;
          gap: 4px !important;
        }
        .kotiyan-print-info-cell-date {
          align-items: center !important;
          gap: 5px !important;
        }
        .kotiyan-print-info-cell-date .info-lbl {
          font-size: 14.5px !important;
          font-weight: 700 !important;
          color: #166534 !important;
        }
        .kotiyan-print-info-cell-date .info-date-val {
          font-size: 17.5px !important;
          font-weight: 800 !important;
          color: #0f172a !important;
          letter-spacing: 0.25px !important;
        }
        .kotiyan-print-info-cell-date .info-weekday-val {
          font-size: 15.5px !important;
          font-weight: 800 !important;
          color: #14532d !important;
          background: #dcfce7 !important;
          border: 1px solid #86efac !important;
          border-radius: 3px !important;
          padding: 0 7px !important;
          line-height: 1.25 !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        .kotiyan-date-list-box {
          margin-top: 3px !important;
          padding-top: 3px !important;
          border-top: 1px dashed #86efac !important;
          display: flex !important;
          flex-wrap: wrap !important;
          justify-content: center !important;
          align-items: center !important;
          gap: 3px 8px !important;
          font-size: 11.5px !important;
          line-height: 1.3 !important;
        }
        .kotiyan-date-list-title {
          font-weight: 800 !important;
          color: #14532d !important;
        }
        .kotiyan-date-list-items {
          display: inline-flex !important;
          flex-wrap: wrap !important;
          justify-content: center !important;
          align-items: center !important;
          gap: 3px 6px !important;
        }
        .kotiyan-date-list-item {
          font-weight: 700 !important;
          color: #0f172a !important;
          background: #dcfce7 !important;
          border: 1px solid #86efac !important;
          border-radius: 3px !important;
          padding: 0 5px !important;
          white-space: nowrap !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        .compact-date-wrap {
          display: inline-flex !important;
          align-items: center !important;
          gap: 5px !important;
        }
        .compact-date-val {
          font-size: 14px !important;
          font-weight: 800 !important;
          color: #0f172a !important;
        }
        .compact-weekday-val {
          font-size: 13px !important;
          font-weight: 800 !important;
          color: #14532d !important;
          background: #dcfce7 !important;
          border: 1px solid #86efac !important;
          border-radius: 3px !important;
          padding: 0 5px !important;
          line-height: 1.2 !important;
        }
`;

function applyKotiyanDynamicPageStyle(size: KotiyanPaperSize): void {
  if (typeof document === 'undefined') return;
  let styleEl = document.getElementById('kotiyan-dynamic-page-style') as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'kotiyan-dynamic-page-style';
    document.head.appendChild(styleEl);
  }

  const normalizedSize: KotiyanPaperSize = size === 'A4' ? 'A4' : 'A3';

  if (normalizedSize === 'A3') {
    styleEl.textContent = `
      @media print {
        @page {
          size: A3 portrait;
          margin: 5mm 5mm;
        }
        html, body {
          min-height: 0 !important;
          height: auto !important;
        }
        .kotiyan-print-container {
          max-width: 287mm !important;
          width: 100% !important;
          margin: 0 auto !important;
        }
        .kotiyan-print-sheet {
          box-sizing: border-box !important;
          width: 100% !important;
          max-width: 287mm !important;
          min-height: 0 !important;
          height: auto !important;
          max-height: none !important;
          display: block !important;
          line-height: 1.25 !important;
          zoom: var(--kotiyan-sheet-zoom, 1) !important;
          page-break-before: auto !important;
          break-before: auto !important;
          page-break-inside: auto !important;
          break-inside: auto !important;
          position: relative !important;
          margin: 0 auto !important;
          padding: 0 !important;
        }
        .kotiyan-print-sheet:not(.is-last-sheet):not(:last-child) {
          page-break-after: always !important;
          break-after: page !important;
        }
        .kotiyan-print-sheet:first-child,
        .kotiyan-print-sheet.page-0 {
          page-break-before: avoid !important;
          break-before: avoid !important;
        }
        .kotiyan-print-sheet.is-last-sheet {
          page-break-after: avoid !important;
          break-after: avoid !important;
          min-height: 0 !important;
          height: auto !important;
          margin-bottom: 0 !important;
          padding-bottom: 0 !important;
          display: block !important;
        }
        .kotiyan-print-sheet:last-child {
          page-break-after: avoid !important;
          break-after: avoid !important;
          margin-bottom: 0 !important;
          padding-bottom: 0 !important;
        }
        .kotiyan-sheet-body {
          width: 100% !important;
          box-sizing: border-box !important;
          display: block !important;
          margin: 0 !important;
          padding: 0 !important;
          page-break-before: avoid !important;
          break-before: avoid !important;
        }
        .kotiyan-intermediate-footer {
          page-break-before: avoid !important;
          break-before: avoid !important;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
          line-height: 1.2 !important;
        }
        ${KOTIYAN_HEADER_PRINT_CSS}
        .kotiyan-print-header-compact {
          display: flex !important;
          justify-content: space-between !important;
          align-items: center !important;
          padding: 2.5px 8px !important;
          background: #f0fdf4 !important;
          border: 1px solid #86efac !important;
          border-radius: 4px !important;
          margin-bottom: 1.5mm !important;
          box-sizing: border-box !important;
          line-height: 1.2 !important;
          page-break-after: avoid !important;
          break-after: avoid !important;
        }
        .kotiyan-print-grid {
          display: flex !important;
          flex-direction: column !important;
          gap: 0 !important;
          width: 100% !important;
        }
        .kotiyan-page-columns {
          display: grid !important;
          grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
          gap: 3mm !important;
          width: 100% !important;
          align-items: start !important;
          page-break-inside: auto !important;
          break-inside: auto !important;
          page-break-before: avoid !important;
          break-before: avoid !important;
          box-sizing: border-box !important;
          margin-top: 1mm !important;
          margin-bottom: 1mm !important;
        }
        .kotiyan-section-track {
          display: flex !important;
          flex-direction: column !important;
          justify-content: flex-start !important;
          align-items: stretch !important;
          gap: 2mm !important;
          width: 100% !important;
          min-width: 0 !important;
          box-sizing: border-box !important;
        }
        .kotiyan-print-card {
          width: 100% !important;
          margin: 0 !important;
          border: 1.2px solid #166534 !important;
          border-radius: 4px !important;
          background: #ffffff !important;
          overflow: hidden !important;
          display: block !important;
          break-inside: avoid !important;
          page-break-inside: avoid !important;
        }
        ${KOTIYAN_FOOTER_PRINT_CSS}
        /* A3-Only Enlarged Main Kotiyan Typography (A4 untouched) */
        .kotiyan-print-container.paper-a3 .kotiyan-print-bismillah,
        #view-kotiyan.active .kotiyan-print-container.paper-a3 .kotiyan-print-bismillah,
        body.is-printing-kotiyan .kotiyan-print-container.paper-a3 .kotiyan-print-bismillah { font-size: 13px !important; }
        .kotiyan-print-container.paper-a3 .kotiyan-print-title-text,
        #view-kotiyan.active .kotiyan-print-container.paper-a3 .kotiyan-print-title-text,
        body.is-printing-kotiyan .kotiyan-print-container.paper-a3 .kotiyan-print-title-text { font-size: 25.5px !important; }
        .kotiyan-print-container.paper-a3 .kotiyan-print-owner-title,
        #view-kotiyan.active .kotiyan-print-container.paper-a3 .kotiyan-print-owner-title,
        body.is-printing-kotiyan .kotiyan-print-container.paper-a3 .kotiyan-print-owner-title { font-size: 14px !important; }
        .kotiyan-print-container.paper-a3 .kotiyan-print-subtitle,
        #view-kotiyan.active .kotiyan-print-container.paper-a3 .kotiyan-print-subtitle,
        body.is-printing-kotiyan .kotiyan-print-container.paper-a3 .kotiyan-print-subtitle { font-size: 13.5px !important; }
        .kotiyan-print-container.paper-a3 .kotiyan-print-badge,
        #view-kotiyan.active .kotiyan-print-container.paper-a3 .kotiyan-print-badge,
        body.is-printing-kotiyan .kotiyan-print-container.paper-a3 .kotiyan-print-badge { font-size: 14px !important; }
        .kotiyan-print-container.paper-a3 .kotiyan-print-info-box,
        #view-kotiyan.active .kotiyan-print-container.paper-a3 .kotiyan-print-info-box,
        body.is-printing-kotiyan .kotiyan-print-container.paper-a3 .kotiyan-print-info-box,
        .kotiyan-print-container.paper-a3 .kotiyan-print-info-cell,
        #view-kotiyan.active .kotiyan-print-container.paper-a3 .kotiyan-print-info-cell,
        body.is-printing-kotiyan .kotiyan-print-container.paper-a3 .kotiyan-print-info-cell { font-size: 13px !important; }
        .kotiyan-print-container.paper-a3 .kotiyan-print-info-cell-date .info-lbl,
        #view-kotiyan.active .kotiyan-print-container.paper-a3 .kotiyan-print-info-cell-date .info-lbl,
        body.is-printing-kotiyan .kotiyan-print-container.paper-a3 .kotiyan-print-info-cell-date .info-lbl { font-size: 15.5px !important; }
        .kotiyan-print-container.paper-a3 .kotiyan-print-info-cell-date .info-date-val,
        #view-kotiyan.active .kotiyan-print-container.paper-a3 .kotiyan-print-info-cell-date .info-date-val,
        body.is-printing-kotiyan .kotiyan-print-container.paper-a3 .kotiyan-print-info-cell-date .info-date-val { font-size: 18.5px !important; }
        .kotiyan-print-container.paper-a3 .kotiyan-print-info-cell-date .info-weekday-val,
        #view-kotiyan.active .kotiyan-print-container.paper-a3 .kotiyan-print-info-cell-date .info-weekday-val,
        body.is-printing-kotiyan .kotiyan-print-container.paper-a3 .kotiyan-print-info-cell-date .info-weekday-val { font-size: 16.5px !important; }
        .kotiyan-print-container.paper-a3 .compact-arat-title { font-size: 14.5px !important; }
        .kotiyan-print-container.paper-a3 .compact-badge { font-size: 12px !important; }
        .kotiyan-print-container.paper-a3 .compact-info { font-size: 13px !important; }
        .kotiyan-print-container.paper-a3 .compact-date-val { font-size: 15px !important; }
        .kotiyan-print-container.paper-a3 .compact-weekday-val { font-size: 14px !important; }
        .kotiyan-print-container.paper-a3 .kotiyan-card-header,
        #view-kotiyan.active .kotiyan-print-container.paper-a3 .kotiyan-card-header,
        body.is-printing-kotiyan .kotiyan-print-container.paper-a3 .kotiyan-card-header { padding: 3.5px 5px !important; overflow: visible !important; }
        .kotiyan-print-container.paper-a3 .kotiyan-wholesaler-title,
        #view-kotiyan.active .kotiyan-print-container.paper-a3 .kotiyan-wholesaler-title,
        body.is-printing-kotiyan .kotiyan-print-container.paper-a3 .kotiyan-wholesaler-title { font-size: 19px !important; line-height: 1.38 !important; padding: 1px 2px !important; white-space: normal !important; overflow: visible !important; overflow-wrap: break-word !important; }
        .kotiyan-print-container.paper-a3 .kotiyan-table th,
        #view-kotiyan.active .kotiyan-print-container.paper-a3 .kotiyan-table th,
        body.is-printing-kotiyan .kotiyan-print-container.paper-a3 .kotiyan-table th { font-size: 14px !important; padding: 3px 2.5px !important; line-height: 1.18 !important; }
        .kotiyan-print-container.paper-a3 .kotiyan-table td,
        #view-kotiyan.active .kotiyan-print-container.paper-a3 .kotiyan-table td,
        body.is-printing-kotiyan .kotiyan-print-container.paper-a3 .kotiyan-table td { font-size: 14.5px !important; padding: 2.2px 2.5px !important; line-height: 1.16 !important; }
        .kotiyan-print-container.paper-a3 .col-k-sn,
        #view-kotiyan.active .kotiyan-print-container.paper-a3 .col-k-sn,
        body.is-printing-kotiyan .kotiyan-print-container.paper-a3 .col-k-sn,
        .kotiyan-print-container.paper-a3 .col-k-writer,
        #view-kotiyan.active .kotiyan-print-container.paper-a3 .col-k-writer,
        body.is-printing-kotiyan .kotiyan-print-container.paper-a3 .col-k-writer,
        .kotiyan-print-container.paper-a3 .col-k-kachi,
        #view-kotiyan.active .kotiyan-print-container.paper-a3 .col-k-kachi,
        body.is-printing-kotiyan .kotiyan-print-container.paper-a3 .col-k-kachi { font-size: 13.5px !important; }
        .kotiyan-print-container.paper-a3 th.col-k-sn,
        .kotiyan-print-container.paper-a3 th.col-k-writer,
        .kotiyan-print-container.paper-a3 th.col-k-kachi,
        .kotiyan-print-container.paper-a3 th.col-k-qty,
        .kotiyan-print-container.paper-a3 th.col-k-rate,
        .kotiyan-print-container.paper-a3 th.col-k-total { font-size: 14px !important; }
        .kotiyan-print-container.paper-a3 .col-k-qty,
        #view-kotiyan.active .kotiyan-print-container.paper-a3 .col-k-qty,
        body.is-printing-kotiyan .kotiyan-print-container.paper-a3 .col-k-qty,
        .kotiyan-print-container.paper-a3 .col-k-rate,
        #view-kotiyan.active .kotiyan-print-container.paper-a3 .col-k-rate,
        body.is-printing-kotiyan .kotiyan-print-container.paper-a3 .col-k-rate { font-size: 15.5px !important; }
        .kotiyan-print-container.paper-a3 .col-k-total,
        #view-kotiyan.active .kotiyan-print-container.paper-a3 .col-k-total,
        body.is-printing-kotiyan .kotiyan-print-container.paper-a3 .col-k-total { font-size: 16.5px !important; }
        .kotiyan-print-container.paper-a3 .kotiyan-card-footer,
        #view-kotiyan.active .kotiyan-print-container.paper-a3 .kotiyan-card-footer,
        body.is-printing-kotiyan .kotiyan-print-container.paper-a3 .kotiyan-card-footer { padding: 2.5px 6px !important; }
        .kotiyan-print-container.paper-a3 .kotiyan-card-total-lbl,
        #view-kotiyan.active .kotiyan-print-container.paper-a3 .kotiyan-card-total-lbl,
        body.is-printing-kotiyan .kotiyan-print-container.paper-a3 .kotiyan-card-total-lbl { font-size: 14.5px !important; }
        .kotiyan-print-container.paper-a3 .kotiyan-card-total-val,
        #view-kotiyan.active .kotiyan-print-container.paper-a3 .kotiyan-card-total-val,
        body.is-printing-kotiyan .kotiyan-print-container.paper-a3 .kotiyan-card-total-val { font-size: 18px !important; }
        .kotiyan-print-container.paper-a3 .kotiyan-continue-text { font-size: 12.5px !important; }
        .kotiyan-print-container.paper-a3 .grand-total-label { font-size: 19.5px !important; }
        .kotiyan-print-container.paper-a3 .grand-total-val { font-size: 27.5px !important; }
        .kotiyan-print-container.paper-a3 .kotiyan-sig-label { font-size: 14.5px !important; }
        .kotiyan-print-container.paper-a3 .kotiyan-footer-info { font-size: 13.5px !important; }
      }
      @media screen {
        body.is-measuring-kotiyan-sheets #view-kotiyan {
          display: block !important;
          visibility: hidden !important;
          position: fixed !important;
          left: -99999px !important;
          top: 0 !important;
        }
        #kotiyan-print-container.is-measuring-print-sheets,
        #kotiyan-print-container.is-measuring-print-sheets * {
          box-sizing: border-box !important;
        }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-sheet {
          width: 100% !important;
          max-width: 287mm !important;
          line-height: 1.25 !important;
          margin: 0 auto !important;
          padding: 0 !important;
        }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-sheet-body {
          width: 100% !important;
          display: block !important;
          margin: 0 !important;
          padding: 0 !important;
        }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-header-compact {
          display: flex !important;
          justify-content: space-between !important;
          align-items: center !important;
          padding: 2.5px 8px !important;
          border: 1px solid #86efac !important;
          border-radius: 4px !important;
          margin-bottom: 1.5mm !important;
          line-height: 1.2 !important;
        }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-page-columns {
          display: grid !important;
          grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
          gap: 3mm !important;
          width: 100% !important;
          align-items: start !important;
          margin-top: 1mm !important;
          margin-bottom: 1mm !important;
        }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-section-track {
          display: flex !important;
          flex-direction: column !important;
          align-items: stretch !important;
          gap: 2mm !important;
          width: 100% !important;
          min-width: 0 !important;
        }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-card {
          width: 100% !important;
          margin: 0 !important;
          border: 1.2px solid #166534 !important;
          border-radius: 4px !important;
          display: block !important;
        }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-intermediate-footer {
          line-height: 1.2 !important;
        }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-card-header { border-bottom: 1.2px solid #166534 !important; padding: 3.5px 5px !important; margin: 0 !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-wholesaler-title { font-size: 19px !important; line-height: 1.38 !important; padding: 1px 2px !important; white-space: normal !important; overflow-wrap: break-word !important; margin: 0 !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-table { width: 100% !important; border-collapse: collapse !important; table-layout: fixed !important; margin: 0 !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-table th { font-size: 14px !important; padding: 3px 2.5px !important; border-bottom: 1.2px solid #86efac !important; line-height: 1.18 !important; white-space: nowrap !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-table td { font-size: 14.5px !important; padding: 2.2px 2.5px !important; border-bottom: 1px solid #e2e8f0 !important; line-height: 1.16 !important; white-space: nowrap !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-card-footer { border-top: 1.2px solid #166534 !important; padding: 2.5px 6px !important; line-height: 1.2 !important; display: flex !important; justify-content: space-between !important; align-items: center !important; margin: 0 !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-card-total-lbl { font-size: 14.5px !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-card-total-val { font-size: 18px !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-card-continue-footer { border-top: 1px dashed #86efac !important; padding: 2px 6px !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-continue-text { font-size: 12.5px !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-header { border-bottom: 1.5px solid #166534 !important; padding-bottom: 3px !important; margin-bottom: 1.5mm !important; text-align: center !important; display: block !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-bismillah { font-size: 13px !important; font-weight: 700 !important; line-height: 1.1 !important; margin-bottom: 1px !important; display: block !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-brand-title { display: flex !important; justify-content: center !important; align-items: center !important; gap: 8px !important; margin: 1px 0 !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-title-text { font-size: 25.5px !important; font-weight: 800 !important; line-height: 1.15 !important; display: inline-block !important; }
        #kotiyan-print-container.is-measuring-print-sheets .pan-header-logo { width: 20px !important; height: 24px !important; display: inline-block !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-owner-title { font-size: 14px !important; font-weight: 700 !important; margin: 1px 0 !important; display: block !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-meta-line { font-size: 12px !important; line-height: 1.25 !important; margin: 1px 0 !important; display: block !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-badge-wrap { display: flex !important; justify-content: center !important; align-items: center !important; margin: 1px 0 2px 0 !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-badge { display: inline-block !important; padding: 1.5px 14px !important; font-size: 14px !important; font-weight: 800 !important; border-radius: 4px !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-info-box { border: 1px solid #86efac !important; border-radius: 4px !important; padding: 2.5px 8px !important; font-size: 13px !important; margin-top: 2px !important; display: block !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-info-row { display: flex !important; justify-content: space-between !important; align-items: center !important; width: 100% !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-info-cell { font-size: 13px !important; display: inline-flex !important; align-items: baseline !important; gap: 4px !important; white-space: nowrap !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-info-cell-date { align-items: center !important; gap: 5px !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-info-cell-date .info-lbl { font-size: 15.5px !important; font-weight: 700 !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-info-cell-date .info-date-val { font-size: 18.5px !important; font-weight: 800 !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-info-cell-date .info-weekday-val { font-size: 16.5px !important; font-weight: 800 !important; border: 1px solid #86efac !important; border-radius: 3px !important; padding: 0 7px !important; line-height: 1.25 !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-date-list-box { margin-top: 3px !important; padding-top: 3px !important; border-top: 1px dashed #86efac !important; display: flex !important; flex-wrap: wrap !important; justify-content: center !important; align-items: center !important; gap: 3px 8px !important; font-size: 12px !important; line-height: 1.3 !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-date-list-items { display: inline-flex !important; flex-wrap: wrap !important; justify-content: center !important; align-items: center !important; gap: 3px 6px !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-date-list-item { border: 1px solid #86efac !important; border-radius: 3px !important; padding: 0 5px !important; white-space: nowrap !important; font-weight: 700 !important; }
        #kotiyan-print-container.is-measuring-print-sheets .compact-date-wrap { display: inline-flex !important; align-items: center !important; gap: 5px !important; }
        #kotiyan-print-container.is-measuring-print-sheets .compact-date-val { font-size: 15px !important; font-weight: 800 !important; }
        #kotiyan-print-container.is-measuring-print-sheets .compact-weekday-val { font-size: 14px !important; font-weight: 800 !important; border: 1px solid #86efac !important; border-radius: 3px !important; padding: 0 5px !important; line-height: 1.2 !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-final-summary-wrap { margin-top: 2mm !important; padding-top: 1.5mm !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-grand-total-card { padding: 6px 14px !important; margin-top: 2mm !important; margin-bottom: 2mm !important; }
        #kotiyan-print-container.is-measuring-print-sheets .grand-total-label { font-size: 19.5px !important; }
        #kotiyan-print-container.is-measuring-print-sheets .grand-total-val { font-size: 27.5px !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-signatures { margin-top: 3mm !important; padding-top: 2px !important; display: flex !important; justify-content: space-between !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-footer-info { margin-top: 2mm !important; padding-top: 3px !important; font-size: 13.5px !important; display: flex !important; justify-content: space-between !important; }
      }
    `;
  } else {
    styleEl.textContent = `
      @media print {
        @page {
          size: A4 portrait;
          margin: 5mm 5mm;
        }
        html, body {
          min-height: 0 !important;
          height: auto !important;
        }
        .kotiyan-print-container {
          max-width: 200mm !important;
          width: 100% !important;
          margin: 0 auto !important;
        }
        .kotiyan-print-sheet {
          box-sizing: border-box !important;
          width: 100% !important;
          max-width: 200mm !important;
          min-height: 0 !important;
          height: auto !important;
          max-height: none !important;
          display: block !important;
          line-height: 1.25 !important;
          zoom: var(--kotiyan-sheet-zoom, 1) !important;
          page-break-before: auto !important;
          break-before: auto !important;
          page-break-inside: auto !important;
          break-inside: auto !important;
          position: relative !important;
          margin: 0 auto !important;
          padding: 0 !important;
        }
        .kotiyan-print-sheet:not(.is-last-sheet):not(:last-child) {
          page-break-after: always !important;
          break-after: page !important;
        }
        .kotiyan-print-sheet:first-child,
        .kotiyan-print-sheet.page-0 {
          page-break-before: avoid !important;
          break-before: avoid !important;
        }
        .kotiyan-print-sheet.is-last-sheet {
          page-break-after: avoid !important;
          break-after: avoid !important;
          min-height: 0 !important;
          height: auto !important;
          margin-bottom: 0 !important;
          padding-bottom: 0 !important;
          display: block !important;
        }
        .kotiyan-print-sheet:last-child {
          page-break-after: avoid !important;
          break-after: avoid !important;
          margin-bottom: 0 !important;
          padding-bottom: 0 !important;
        }
        .kotiyan-sheet-body {
          width: 100% !important;
          box-sizing: border-box !important;
          display: block !important;
          margin: 0 !important;
          padding: 0 !important;
          page-break-before: avoid !important;
          break-before: avoid !important;
        }
        .kotiyan-intermediate-footer {
          page-break-before: avoid !important;
          break-before: avoid !important;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
          line-height: 1.2 !important;
        }
        ${KOTIYAN_HEADER_PRINT_CSS}
        #view-kotiyan.active .kotiyan-print-title-text,
        body.is-printing-kotiyan .kotiyan-print-title-text,
        .kotiyan-print-title-text { font-size: 19px !important; }
        #view-kotiyan.active .pan-header-logo,
        body.is-printing-kotiyan .pan-header-logo,
        .pan-header-logo { width: 16px !important; height: 20px !important; }
        #view-kotiyan.active .kotiyan-print-bismillah,
        body.is-printing-kotiyan .kotiyan-print-bismillah,
        .kotiyan-print-bismillah { font-size: 11px !important; margin-bottom: 1px !important; }
        #view-kotiyan.active .kotiyan-print-badge-wrap,
        body.is-printing-kotiyan .kotiyan-print-badge-wrap,
        .kotiyan-print-badge-wrap { margin: 1px 0 2px 0 !important; }
        #view-kotiyan.active .kotiyan-print-badge,
        body.is-printing-kotiyan .kotiyan-print-badge,
        .kotiyan-print-badge { font-size: 11px !important; padding: 1px 10px !important; }
        #view-kotiyan.active .kotiyan-print-info-box,
        body.is-printing-kotiyan .kotiyan-print-info-box,
        .kotiyan-print-info-box { font-size: 10.5px !important; padding: 2px 6px !important; margin-top: 2px !important; }
        #view-kotiyan.active .kotiyan-print-info-cell,
        body.is-printing-kotiyan .kotiyan-print-info-cell,
        .kotiyan-print-info-cell { font-size: 10.5px !important; }
        #view-kotiyan.active .kotiyan-print-info-cell-date,
        body.is-printing-kotiyan .kotiyan-print-info-cell-date,
        .kotiyan-print-info-cell-date { gap: 4px !important; align-items: center !important; }
        #view-kotiyan.active .kotiyan-print-info-cell-date .info-lbl,
        body.is-printing-kotiyan .kotiyan-print-info-cell-date .info-lbl,
        .kotiyan-print-info-cell-date .info-lbl { font-size: 13px !important; font-weight: 700 !important; }
        #view-kotiyan.active .kotiyan-print-info-cell-date .info-date-val,
        body.is-printing-kotiyan .kotiyan-print-info-cell-date .info-date-val,
        .kotiyan-print-info-cell-date .info-date-val { font-size: 15px !important; font-weight: 800 !important; color: #0f172a !important; }
        #view-kotiyan.active .kotiyan-print-info-cell-date .info-weekday-val,
        body.is-printing-kotiyan .kotiyan-print-info-cell-date .info-weekday-val,
        .kotiyan-print-info-cell-date .info-weekday-val { font-size: 13.5px !important; font-weight: 800 !important; padding: 0 5px !important; line-height: 1.2 !important; }
        #view-kotiyan.active .kotiyan-date-list-box,
        body.is-printing-kotiyan .kotiyan-date-list-box,
        .kotiyan-date-list-box { font-size: 10.5px !important; gap: 2px 6px !important; margin-top: 2px !important; padding-top: 2px !important; }
        #view-kotiyan.active .compact-date-val,
        body.is-printing-kotiyan .compact-date-val,
        .compact-date-val { font-size: 12.5px !important; }
        #view-kotiyan.active .compact-weekday-val,
        body.is-printing-kotiyan .compact-weekday-val,
        .compact-weekday-val { font-size: 11.5px !important; padding: 0 4px !important; }
        .kotiyan-print-header-compact {
          display: flex !important;
          justify-content: space-between !important;
          align-items: center !important;
          padding: 2px 6px !important;
          background: #f0fdf4 !important;
          border: 1px solid #86efac !important;
          border-radius: 4px !important;
          margin-bottom: 1.5mm !important;
          box-sizing: border-box !important;
          line-height: 1.2 !important;
          page-break-after: avoid !important;
          break-after: avoid !important;
        }
        .kotiyan-print-grid {
          display: flex !important;
          flex-direction: column !important;
          gap: 0 !important;
          width: 100% !important;
        }
        .kotiyan-page-columns {
          display: grid !important;
          grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
          gap: 6px !important;
          width: 100% !important;
          align-items: start !important;
          page-break-inside: auto !important;
          break-inside: auto !important;
          page-break-before: avoid !important;
          break-before: avoid !important;
          box-sizing: border-box !important;
          margin-top: 1mm !important;
          margin-bottom: 1mm !important;
        }
        .kotiyan-section-track {
          display: flex !important;
          flex-direction: column !important;
          justify-content: flex-start !important;
          align-items: stretch !important;
          gap: 1.8mm !important;
          width: 100% !important;
          min-width: 0 !important;
          box-sizing: border-box !important;
        }
        .kotiyan-print-card {
          width: 100% !important;
          margin: 0 !important;
          border: 1.2px solid #166534 !important;
          border-radius: 4px !important;
          background: #ffffff !important;
          overflow: hidden !important;
          display: block !important;
          break-inside: avoid !important;
          page-break-inside: avoid !important;
        }
        ${KOTIYAN_FOOTER_PRINT_CSS}
        #view-kotiyan.active .kotiyan-wholesaler-title,
        body.is-printing-kotiyan .kotiyan-wholesaler-title { font-size: 15px !important; line-height: 1.45 !important; padding: 1px 2px !important; white-space: normal !important; overflow: visible !important; overflow-wrap: break-word !important; }
        #view-kotiyan.active .kotiyan-card-header,
        body.is-printing-kotiyan .kotiyan-card-header { padding: 4px 5px !important; overflow: visible !important; }
        #view-kotiyan.active .kotiyan-table th,
        body.is-printing-kotiyan .kotiyan-table th { font-size: 10.5px !important; padding: 2.5px 2px !important; }
        #view-kotiyan.active .kotiyan-table td,
        body.is-printing-kotiyan .kotiyan-table td { font-size: 11px !important; padding: 2px 2px !important; }
        #view-kotiyan.active .col-k-sn,
        body.is-printing-kotiyan .col-k-sn { font-size: 10.5px !important; }
        #view-kotiyan.active .col-k-writer,
        body.is-printing-kotiyan .col-k-writer,
        #view-kotiyan.active .col-k-kachi,
        body.is-printing-kotiyan .col-k-kachi { font-size: 10.5px !important; }
        #view-kotiyan.active .col-k-qty,
        body.is-printing-kotiyan .col-k-qty,
        #view-kotiyan.active .col-k-rate,
        body.is-printing-kotiyan .col-k-rate { font-size: 12px !important; }
        #view-kotiyan.active .col-k-total,
        body.is-printing-kotiyan .col-k-total { font-size: 12.5px !important; }
        #view-kotiyan.active .kotiyan-card-total-lbl,
        body.is-printing-kotiyan .kotiyan-card-total-lbl { font-size: 11.5px !important; }
        #view-kotiyan.active .kotiyan-card-total-val,
        body.is-printing-kotiyan .kotiyan-card-total-val { font-size: 14px !important; }
        #view-kotiyan.active .grand-total-label,
        body.is-printing-kotiyan .grand-total-label { font-size: 15px !important; }
        #view-kotiyan.active .grand-total-val,
        body.is-printing-kotiyan .grand-total-val { font-size: 20px !important; }
      }
      @media screen {
        body.is-measuring-kotiyan-sheets #view-kotiyan {
          display: block !important;
          visibility: hidden !important;
          position: fixed !important;
          left: -99999px !important;
          top: 0 !important;
        }
        #kotiyan-print-container.is-measuring-print-sheets,
        #kotiyan-print-container.is-measuring-print-sheets * {
          box-sizing: border-box !important;
        }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-sheet {
          width: 100% !important;
          max-width: 200mm !important;
          line-height: 1.25 !important;
          margin: 0 auto !important;
          padding: 0 !important;
        }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-sheet-body {
          width: 100% !important;
          display: block !important;
          margin: 0 !important;
          padding: 0 !important;
        }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-header-compact {
          display: flex !important;
          justify-content: space-between !important;
          align-items: center !important;
          padding: 2px 6px !important;
          border: 1px solid #86efac !important;
          border-radius: 4px !important;
          margin-bottom: 1.5mm !important;
          line-height: 1.2 !important;
        }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-page-columns {
          display: grid !important;
          grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
          gap: 6px !important;
          width: 100% !important;
          align-items: start !important;
          margin-top: 1mm !important;
          margin-bottom: 1mm !important;
        }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-section-track {
          display: flex !important;
          flex-direction: column !important;
          align-items: stretch !important;
          gap: 1.8mm !important;
          width: 100% !important;
          min-width: 0 !important;
        }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-card {
          width: 100% !important;
          margin: 0 !important;
          border: 1.2px solid #166534 !important;
          border-radius: 4px !important;
          display: block !important;
        }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-intermediate-footer {
          line-height: 1.2 !important;
        }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-card-header { border-bottom: 1.2px solid #166534 !important; padding: 4px 5px !important; margin: 0 !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-wholesaler-title { font-size: 15px !important; line-height: 1.45 !important; padding: 1px 2px !important; white-space: normal !important; overflow-wrap: break-word !important; margin: 0 !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-table { width: 100% !important; border-collapse: collapse !important; table-layout: fixed !important; margin: 0 !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-table th { font-size: 10.5px !important; padding: 2.5px 2px !important; border-bottom: 1.2px solid #86efac !important; line-height: 1.2 !important; white-space: nowrap !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-table td { font-size: 11px !important; padding: 2px 2px !important; border-bottom: 1px solid #e2e8f0 !important; line-height: 1.22 !important; white-space: nowrap !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-card-footer { border-top: 1.2px solid #166534 !important; padding: 3px 6px !important; line-height: 1.2 !important; display: flex !important; justify-content: space-between !important; align-items: center !important; margin: 0 !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-card-total-lbl { font-size: 11.5px !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-card-total-val { font-size: 14px !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-header { border-bottom: 1.5px solid #166534 !important; padding-bottom: 3px !important; margin-bottom: 1.5mm !important; text-align: center !important; display: block !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-bismillah { font-size: 11px !important; font-weight: 700 !important; line-height: 1.1 !important; margin-bottom: 1px !important; display: block !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-brand-title { display: flex !important; justify-content: center !important; align-items: center !important; gap: 8px !important; margin: 1px 0 !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-title-text { font-size: 19px !important; font-weight: 800 !important; line-height: 1.15 !important; display: inline-block !important; }
        #kotiyan-print-container.is-measuring-print-sheets .pan-header-logo { width: 16px !important; height: 20px !important; display: inline-block !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-owner-title { font-size: 13px !important; font-weight: 700 !important; margin: 1px 0 !important; display: block !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-meta-line { font-size: 11px !important; line-height: 1.25 !important; margin: 1px 0 !important; display: block !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-badge-wrap { display: flex !important; justify-content: center !important; align-items: center !important; margin: 1px 0 2px 0 !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-badge { display: inline-block !important; font-size: 11px !important; font-weight: 800 !important; padding: 1px 10px !important; border-radius: 4px !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-info-box { border: 1px solid #86efac !important; border-radius: 4px !important; padding: 2px 6px !important; font-size: 10.5px !important; margin-top: 2px !important; display: block !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-info-row { display: flex !important; justify-content: space-between !important; align-items: center !important; width: 100% !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-info-cell { font-size: 10.5px !important; display: inline-flex !important; align-items: baseline !important; gap: 4px !important; white-space: nowrap !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-info-cell-date { gap: 4px !important; align-items: center !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-info-cell-date .info-lbl { font-size: 13px !important; font-weight: 700 !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-info-cell-date .info-date-val { font-size: 15px !important; font-weight: 800 !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-print-info-cell-date .info-weekday-val { font-size: 13.5px !important; font-weight: 800 !important; border: 1px solid #86efac !important; border-radius: 3px !important; padding: 0 5px !important; line-height: 1.2 !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-date-list-box { margin-top: 2px !important; padding-top: 2px !important; border-top: 1px dashed #86efac !important; display: flex !important; flex-wrap: wrap !important; justify-content: center !important; align-items: center !important; gap: 2px 6px !important; font-size: 10.5px !important; line-height: 1.3 !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-date-list-items { display: inline-flex !important; flex-wrap: wrap !important; justify-content: center !important; align-items: center !important; gap: 3px 6px !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-date-list-item { border: 1px solid #86efac !important; border-radius: 3px !important; padding: 0 5px !important; white-space: nowrap !important; font-weight: 700 !important; }
        #kotiyan-print-container.is-measuring-print-sheets .compact-date-wrap { display: inline-flex !important; align-items: center !important; gap: 5px !important; }
        #kotiyan-print-container.is-measuring-print-sheets .compact-date-val { font-size: 12.5px !important; font-weight: 800 !important; }
        #kotiyan-print-container.is-measuring-print-sheets .compact-weekday-val { font-size: 11.5px !important; font-weight: 800 !important; border: 1px solid #86efac !important; border-radius: 3px !important; padding: 0 4px !important; line-height: 1.2 !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-final-summary-wrap { margin-top: 2mm !important; padding-top: 1.5mm !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-grand-total-card { padding: 6px 14px !important; margin-top: 2mm !important; margin-bottom: 2mm !important; }
        #kotiyan-print-container.is-measuring-print-sheets .grand-total-label { font-size: 15px !important; }
        #kotiyan-print-container.is-measuring-print-sheets .grand-total-val { font-size: 20px !important; }
        #kotiyan-print-container.is-measuring-print-sheets .kotiyan-signatures { margin-top: 3mm !important; padding-top: 2px !important; display: flex !important; justify-content: space-between !important; }
      }
    `;
  }
}

export function openKotiyanView(): void {
  if (!storageService.canPerformAction('kotiyan', 'view')) {
    toast.warning('আপনার অ্যাকাউন্টে খতিয়ান দেখার অনুমতি নেই');
    return;
  }
  switchView('kotiyan');
}

export function openConfirmKotiyanModal(): void {
  if (!storageService.canPerformAction('kotiyan', 'manage')) {
    toast.warning('খতিয়ান চূড়ান্ত (ফাইনাল) করার অনুমতি নেই');
    return;
  }

  const compiled = compileKotiyanCustomerData();
  const registry = loadOfficialKotiyanRegistry();
  const finalizedIndex = buildFinalizedKachiIndex(registry);
  const eligibleNewKachis = compiled.filteredKachis.filter((k) => !finalizedIndex.has(k.id));
  const alreadyOfficialCount = compiled.filteredKachis.length - eligibleNewKachis.length;

  const msgEl = document.getElementById('confirm-kotiyan-modal-msg');
  const subEl = document.getElementById('confirm-kotiyan-modal-sub');
  if (msgEl) {
    if (compiled.filteredKachis.length === 0) {
      msgEl.textContent = `${compiled.formattedDate} তারিখে চূড়ান্ত করার মতো কোনো কাঁচি পাওয়া যায়নি।`;
    } else if (eligibleNewKachis.length === 0) {
      msgEl.textContent = `${compiled.formattedDate} তারিখের নির্বাচিত ${toBengaliNumber(alreadyOfficialCount)}টি কাঁচি ইতিমধ্যেই Official খতিয়ানে চূড়ান্ত আছে!`;
    } else {
      msgEl.textContent = `আপনি কি ${compiled.formattedDate} তারিখের ${toBengaliNumber(eligibleNewKachis.length)}টি কাঁচির খতিয়ান (৳ ${toBengaliNumber(compiled.grandTotal.toLocaleString('en-US'))}) চূড়ান্ত করতে চান?`;
    }
  }
  if (subEl) {
    if (eligibleNewKachis.length === 0 && alreadyOfficialCount > 0) {
      subEl.textContent = 'একই কাঁচি দুবার Official খতিয়ানে যোগ করা যাবে না। পূর্বের Official খতিয়ান ও হিসাব অপরিবর্তিত রয়েছে।';
    } else if (alreadyOfficialCount > 0) {
      subEl.textContent = `ইতিমধ্যে চূড়ান্ত ${toBengaliNumber(alreadyOfficialCount)}টি কাঁচি বাদ দিয়ে শুধুমাত্র নতুন ${toBengaliNumber(eligibleNewKachis.length)}টি কাঁচি Official খতিয়ানে যোগ হবে। পুরোনো কোনো খতিয়ান পরিবর্তন হবে না।`;
    } else {
      subEl.textContent = `চূড়ান্ত করার পর ${compiled.formattedDate} তারিখের এই হিসাব Official খতিয়ান হিসেবে সংরক্ষিত হবে। পূর্বের কোনো তারিখের খতিয়ান পরিবর্তন বা ওভাররাইট হবে না।`;
    }
  }

  const modal = document.getElementById('confirm-kotiyan-modal');
  if (modal) modal.classList.add('active');
}

export function closeConfirmKotiyanModal(): void {
  const modal = document.getElementById('confirm-kotiyan-modal');
  if (modal) modal.classList.remove('active');
}

export function finalizeKotiyan(): {
  success: boolean;
  addedCount: number;
  skippedDuplicateCount: number;
  scopeKey: string;
  message: string;
} {
  if (!storageService.canPerformAction('kotiyan', 'manage')) {
    toast.warning('অনুমতি নেই');
    closeConfirmKotiyanModal();
    return { success: false, addedCount: 0, skippedDuplicateCount: 0, scopeKey: '', message: 'অনুমতি নেই' };
  }

  const scope = getKotiyanDateFilterState();
  const compiled = compileKotiyanCustomerData();
  const candidateKachis = compiled.filteredKachis.filter((k) => !k.isVoided);

  if (candidateKachis.length === 0) {
    const msg = `${compiled.formattedDate} তারিখে Official খতিয়ানে চূড়ান্ত করার মতো কোনো কাঁচি পাওয়া যায়নি।`;
    showToast(msg, 'warning');
    closeConfirmKotiyanModal();
    return { success: false, addedCount: 0, skippedDuplicateCount: 0, scopeKey: scope.scopeKey, message: msg };
  }

  const registry = loadOfficialKotiyanRegistry();
  const finalizedIndex = buildFinalizedKachiIndex(registry);

  // Guard: Same Kachi must NEVER be added twice to Official Kotiyan
  const newKachis: Kachi[] = [];
  const skippedIds: string[] = [];
  const seenCandidateIds = new Set<string>();

  for (const k of candidateKachis) {
    if (!k.id || seenCandidateIds.has(k.id)) continue;
    seenCandidateIds.add(k.id);
    if (finalizedIndex.has(k.id)) {
      skippedIds.push(k.id);
    } else {
      newKachis.push(k);
    }
  }

  if (newKachis.length === 0) {
    const msg = `এই ${toBengaliNumber(skippedIds.length)}টি কাঁচি ইতিমধ্যেই Official খতিয়ানে চূড়ান্ত করা আছে। একই কাঁচি দুবার Official খতিয়ানে যোগ করা যাবে না।`;
    showToast(msg, 'warning');
    closeConfirmKotiyanModal();
    renderKotiyanView();
    return {
      success: false,
      addedCount: 0,
      skippedDuplicateCount: skippedIds.length,
      scopeKey: scope.scopeKey,
      message: msg,
    };
  }

  // Compile exact total strictly for the new Kachis on this scope date range
  const newCompiled = compileKotiyanCustomerData(
    { fromDate: scope.fromDate, toDate: scope.toDate },
    newKachis.map((k) => k.id)
  );
  const nowIso = new Date().toISOString();
  const author = storageService.getActiveAuthorName() || 'সুপার অ্যাডমিন';
  const newBatch: OfficialKotiyanBatch = {
    batchId: `batch_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    kachiIds: newKachis.map((k) => k.id),
    kachiNames: newKachis.map((k) => k.name),
    grandTotal: newCompiled.grandTotal,
    finalizedAt: nowIso,
    finalizedBy: author,
  };

  const existingRecord = registry[scope.scopeKey];
  if (existingRecord) {
    // Append only non-duplicate new Kachis while keeping previous batches intact
    const mergedIds = Array.from(new Set([...(existingRecord.kachiIds || []), ...newBatch.kachiIds]));
    const mergedNames = Array.from(new Set([...(existingRecord.kachiNames || []), ...newBatch.kachiNames]));
    const prevBatches = Array.isArray(existingRecord.batches) && existingRecord.batches.length > 0
      ? existingRecord.batches
      : [{
          batchId: `legacy_${existingRecord.finalizedAt || 'init'}`,
          kachiIds: [...(existingRecord.kachiIds || [])],
          kachiNames: [...(existingRecord.kachiNames || [])],
          grandTotal: existingRecord.grandTotal || 0,
          finalizedAt: existingRecord.finalizedAt || nowIso,
          finalizedBy: existingRecord.finalizedBy || author,
        }];
    registry[scope.scopeKey] = {
      ...existingRecord,
      kachiIds: mergedIds,
      kachiNames: mergedNames,
      grandTotal: Math.round(((existingRecord.grandTotal || 0) + newBatch.grandTotal) * 100) / 100,
      finalizedAt: nowIso,
      finalizedBy: author,
      batches: [...prevBatches, newBatch],
    };
  } else {
    registry[scope.scopeKey] = {
      scopeKey: scope.scopeKey,
      displayDate: compiled.formattedDate,
      kachiIds: newBatch.kachiIds,
      kachiNames: newBatch.kachiNames,
      grandTotal: newBatch.grandTotal,
      finalizedAt: nowIso,
      finalizedBy: author,
      batches: [newBatch],
    };
  }

  saveOfficialKotiyanRegistry(registry);
  storageService.setIsKotiyanFinalized(true);

  const successMsg = skippedIds.length > 0
    ? `${icon('check')} ${compiled.formattedDate} তারিখের নতুন ${toBengaliNumber(newKachis.length)}টি কাঁচি Official খতিয়ানে সংরক্ষিত হয়েছে (ইতিমধ্যে চূড়ান্ত ${toBengaliNumber(skippedIds.length)}টি কাঁচি বাদ দেওয়া হয়েছে)`
    : `${icon('check')} ${compiled.formattedDate} তারিখের ${toBengaliNumber(newKachis.length)}টি কাঁচির Official খতিয়ান সফলভাবে সংরক্ষিত হয়েছে`;
  showToast(successMsg, 'success');

  closeConfirmKotiyanModal();
  renderKotiyanView();
  return {
    success: true,
    addedCount: newKachis.length,
    skippedDuplicateCount: skippedIds.length,
    scopeKey: scope.scopeKey,
    message: successMsg,
  };
}

function renderDateWiseKachisBar(
  dateMatchedKachis: Kachi[],
  includedKachis: Kachi[],
  formattedDate: string,
  isDashboardFiltered: boolean
): void {
  const bar = document.getElementById('kotiyan-date-kachis-bar');
  if (!bar) return;

  if (isDashboardFiltered) {
    bar.innerHTML = '';
    bar.style.display = 'none';
    return;
  }

  const scope = getKotiyanDateFilterState();
  const registry = loadOfficialKotiyanRegistry();
  const finalizedIndex = buildFinalizedKachiIndex(registry);
  const includedSet = new Set(includedKachis.map((k) => k.id));

  const titleText =
    scope.mode === 'today'
      ? `${icon('calendar')} আজকের তারিখের কাঁচি (${formattedDate})`
      : scope.isMultiDay
      ? `${icon('calendar')} নির্বাচিত তারিখের কাঁচি (${formattedDate} • ${toBengaliNumber(scope.selectedDates.length)} দিন)`
      : `${icon('calendar')} নির্বাচিত তারিখের কাঁচি (${formattedDate})`;

  if (dateMatchedKachis.length === 0) {
    bar.innerHTML = `
      <div style="background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 8px; padding: 10px 14px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
        <div style="font-size: 13px; font-weight: 700; color: #475569;">
          ${titleText}: <span style="color: #dc2626;">কোনো কাঁচি এন্ট্রি পাওয়া যায়নি</span>
        </div>
        <div style="font-size: 12px; color: #64748b;">
          উপরে শুরু তারিখ ও শেষ তারিখ পরিবর্তন করুন অথবা "আজকের তারিখ" বাটনে ক্লিক করুন
        </div>
      </div>
    `;
    bar.style.display = 'block';
    return;
  }

  const authUserBar = authService.getCurrentUser();
  const restrictBarRows = Boolean(
    authService.isAuthenticated() &&
      authUserBar &&
      (authUserBar.role === 'staff' || (authUserBar.role === 'moderator' && !authUserBar.staffScope?.canViewAllStaff))
  );

  const chipsHtml = dateMatchedKachis
    .map((k) => {
      const activeRows = k.rows.filter(
        (r) =>
          !r.isVoided &&
          (r.customer || '').trim() !== '' &&
          (!restrictBarRows || storageService.canAccessRowForCurrentUser(r, k))
      );
      let kachiTotal = 0;
      activeRows.forEach((r) => {
        const q = Number(parseBengaliOrEnglishNumber(r.quantity)) || 0;
        const rt = Number(parseBengaliOrEnglishNumber(r.rate)) || 0;
        kachiTotal += calculateRowTotal(q, rt);
      });
      kachiTotal = Math.round(kachiTotal * 100) / 100;
      const isChecked = includedSet.has(k.id);
      const isOfficial = finalizedIndex.has(k.id);
      const isIncomplete = activeRows.length === 0;
      const kachiDateBadge = scope.isMultiDay && k.date ? ` • ${escapeHtml(toDisplayDate(k.date, true))}` : '';

      return `
        <label style="display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 6px; border: 1.5px solid ${isChecked ? '#16a34a' : '#cbd5e1'}; background: ${isChecked ? '#f0fdf4' : '#ffffff'}; cursor: pointer; font-size: 12px; transition: all 0.12s ease;" title="কাঁচি: ${escapeHtml(k.name)} | স্টাফ: ${escapeHtml(k.assignedStaffName || 'স্টাফ')}">
          <input
            type="checkbox"
            ${isChecked ? 'checked' : ''}
            onchange="window.toggleDateWiseKachiSelection('${k.id}', this.checked)"
            style="width: 14px; height: 14px; accent-color: #15803d; cursor: pointer;"
          />
          <span style="font-weight: 800; color: #0f172a;">${escapeHtml(k.name)}</span>
          <span style="color: #475569; font-weight: 600;">(${toBengaliNumber(activeRows.length)} এন্ট্রি • ৳${formatPrintNumberBengali(kachiTotal)}${kachiDateBadge})</span>
          ${isIncomplete ? `<span style="background: #fef3c7; color: #92400e; border: 1px solid #fde68a; padding: 0 5px; border-radius: 4px; font-size: 10.5px; font-weight: 700;">চলমান/খালি</span>` : ''}
          ${isOfficial ? `<span style="background: #dcfce7; color: #166534; border: 1px solid #86efac; padding: 0 5px; border-radius: 4px; font-size: 10.5px; font-weight: 700;">${icon('check')} Official</span>` : ''}
        </label>
      `;
    })
    .join('');

  const hasExcluded = includedKachis.length < dateMatchedKachis.length;

  bar.innerHTML = `
    <div style="background: #f8fafc; border: 1.5px solid #bbf7d0; border-radius: 8px; padding: 10px 14px; margin-bottom: 16px;">
      <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 8px;">
        <div style="font-size: 13px; font-weight: 800; color: #14532d;">
          ${titleText} — মোট ${toBengaliNumber(dateMatchedKachis.length)}টি কাঁচি (খতিয়ানে অন্তর্ভুক্ত: ${toBengaliNumber(includedKachis.length)}টি)
        </div>
        ${
          hasExcluded
            ? `<button type="button" onclick="window.selectAllDateWiseKachis()" style="background: #ffffff; color: #15803d; border: 1px solid #86efac; border-radius: 5px; padding: 3px 9px; font-size: 11.5px; font-weight: 700; cursor: pointer;">সবগুলো নির্বাচন করুন</button>`
            : `<span style="font-size: 11.5px; color: #15803d; font-weight: 600;">${scope.isMultiDay ? 'শুধুমাত্র নির্বাচিত তারিখের সীমার কাঁচিগুলোই এখানে দেখানো হচ্ছে' : 'শুধুমাত্র এই তারিখের কাঁচিগুলোই এখানে দেখানো হচ্ছে'}</span>`
        }
      </div>
      <div style="display: flex; flex-wrap: wrap; gap: 7px;">
        ${chipsHtml}
      </div>
    </div>
  `;
  bar.style.display = 'block';
}

export function renderKotiyanView(): void {
  const currentScopeKey = getCurrentAuthScopeKey();
  if (kotiyanLastRenderedScopeKey !== null && kotiyanLastRenderedScopeKey !== currentScopeKey) {
    if (kotiyanFilterScopeKey !== currentScopeKey) {
      currentKotiyanKachiFilter = null;
      kotiyanFilterScopeKey = null;
    }
    dateWiseExcludedKachiIdsByScope = {};
  }
  kotiyanLastRenderedScopeKey = currentScopeKey;
  if (!currentKotiyanKachiFilter || currentKotiyanKachiFilter.length === 0) {
    hydrateKotiyanFilterStateFromSession(currentScopeKey);
  }
  if (!officialKotiyansHydratedFromIdb) {
    officialKotiyansHydratedFromIdb = true;
    hydrateOfficialKotiyansFromIndexedDb()
      .then(() => {
        if (storageService.getCurrentView() === 'kotiyan') {
          renderKotiyanView();
        }
      })
      .catch(() => {});
  }

  syncKotiyanDateFilterUI();

  const scope = getKotiyanDateFilterState();
  const {
    customerMap,
    grandTotal,
    formattedDate,
    filteredKachis,
    dateMatchedKachis,
    selectedDates,
    isFiltered,
    filterKachiNames,
  } = compileKotiyanCustomerData();

  const currentUserRole = storageService.getCurrentUserRole();
  const officialRegistry = loadOfficialKotiyanRegistry();
  const officialRecordForScope = officialRegistry[scope.scopeKey];
  const isKotiyanFinalized = Boolean(officialRecordForScope && officialRecordForScope.kachiIds.length > 0);

  const dateHeader = document.getElementById('kotiyan-date-header');
  const statusTag = document.getElementById('kotiyan-status-tag');
  const statusBadgeTop = document.getElementById('kotiyan-status-badge-top');
  const finalizedBanner = document.getElementById('kotiyan-finalized-banner');
  const headerActionWrap = document.getElementById('kotiyan-header-action-wrap');
  const roleIndicator = document.getElementById('kotiyan-role-indicator');
  const filterBanner = document.getElementById('kotiyan-filter-banner');

  renderDateWiseKachisBar(dateMatchedKachis, filteredKachis, formattedDate, isFiltered);

  if (filterBanner) {
    if (isFiltered && filterKachiNames.length > 0) {
      const kachiListText = filterKachiNames.join(', ');
      filterBanner.innerHTML = `
        <div style="background: linear-gradient(135deg, #ecfdf5 0%, #f0fdf4 100%); border: 2px solid #86efac; border-radius: 8px; padding: 12px 18px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; box-shadow: 0 2px 5px rgba(0,0,0,0.03);">
          <div style="display: flex; align-items: center; gap: 10px;">
            <span style="font-size: 24px;">${icon('fileText')}</span>
            <div>
              <div style="font-size: 15px; font-weight: 800; color: #14532d;">
                নির্বাচিত কাঁচি সমন্বিত খতিয়ান: <span style="color: #047857;">${escapeHtml(kachiListText)}</span>
              </div>
              <div style="font-size: 12.5px; color: #166534; margin-top: 2px;">
                শুধুমাত্র নির্বাচিত ${toBengaliNumber(filterKachiNames.length)}টি কাঁচির টোকা হিসাব একত্র করে দেখানো হচ্ছে। মূল ডেটাবেস অপরিবর্তিত রয়েছে।
              </div>
            </div>
          </div>
          <button
            type="button"
            class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
            onclick="window.clearKotiyanKachiFilterAndRender()"
            style="font-size: 12.5px; font-weight: 700; background: #ffffff; color: #14532d; border: 1.5px solid #86efac; padding: 6px 14px; border-radius: 6px; box-shadow: 0 1px 3px rgba(0,0,0,0.05); cursor: pointer;"
            title="ফিল্টার মুছে সকল কাঁচির মূল কেন্দ্রীয় খতিয়ান দেখুন"
          >
            ${icon('x')} সকল কাঁচির মূল খতিয়ান দেখুন
          </button>
        </div>
      `;
      filterBanner.style.display = 'block';
    } else {
      filterBanner.innerHTML = '';
      filterBanner.style.display = 'none';
    }
  }

  if (dateHeader) {
    const modeLabel =
      scope.mode === 'today'
        ? 'আজকের তারিখ'
        : scope.isMultiDay
        ? `তারিখ পরিসীমা (${toBengaliNumber(scope.selectedDates.length)} দিন)`
        : 'নির্বাচিত তারিখ';
    if (isFiltered && filterKachiNames.length > 0) {
      dateHeader.innerHTML = `তারিখ: ${formattedDate} • <span style="color: #15803d; font-weight: 700;">কাঁচি খতিয়ান (${toBengaliNumber(filterKachiNames.length)}টি কাঁচি)</span>`;
    } else {
      dateHeader.innerHTML = `তারিখ: ${formattedDate} • <span style="color: #15803d; font-weight: 700;">${modeLabel} (${toBengaliNumber(filteredKachis.length)}টি কাঁচি)</span>`;
    }
  }

  const authUserRole = authService.getCurrentUser()?.role;
  if (roleIndicator) {
    if (authUserRole === 'platform_super_admin' || (!authUserRole && currentUserRole === 'super_admin')) {
      roleIndicator.textContent = 'সুপার অ্যাডমিন';
      roleIndicator.className = 'role-badge badge-admin py-0.5 px-1.5 text-[11px] font-bold rounded-sm bg-[#f1f5f9] text-[#334155] [&.badge-admin]:bg-[#fef3c7] [&.badge-admin]:text-[#92400e] [&.badge-admin]:[border:1px_solid_#fde68a] [&.badge-employee]:bg-[#e0f2fe] [&.badge-employee]:text-[#0369a1] [&.badge-employee]:[border:1px_solid_#bae6fd] print:hidden!';
    } else if (authUserRole === 'arot_admin') {
      roleIndicator.textContent = 'আড়ত অ্যাডমিন';
      roleIndicator.className = 'role-badge badge-admin py-0.5 px-1.5 text-[11px] font-bold rounded-sm bg-[#f1f5f9] text-[#334155] [&.badge-admin]:bg-[#fef3c7] [&.badge-admin]:text-[#92400e] [&.badge-admin]:[border:1px_solid_#fde68a] [&.badge-employee]:bg-[#e0f2fe] [&.badge-employee]:text-[#0369a1] [&.badge-employee]:[border:1px_solid_#bae6fd] print:hidden!';
    } else if (authUserRole === 'moderator' || (!authUserRole && currentUserRole === 'moderator')) {
      roleIndicator.textContent = 'মডারেটর';
      roleIndicator.className = 'role-badge badge-employee py-0.5 px-1.5 text-[11px] font-bold rounded-sm bg-[#f1f5f9] text-[#334155] [&.badge-admin]:bg-[#fef3c7] [&.badge-admin]:text-[#92400e] [&.badge-admin]:[border:1px_solid_#fde68a] [&.badge-employee]:bg-[#e0f2fe] [&.badge-employee]:text-[#0369a1] [&.badge-employee]:[border:1px_solid_#bae6fd] print:hidden!';
    } else {
      roleIndicator.textContent = 'স্টাফ (নিজস্ব খতিয়ান)';
      roleIndicator.className = 'role-badge badge-employee py-0.5 px-1.5 text-[11px] font-bold rounded-sm bg-[#f1f5f9] text-[#334155] [&.badge-admin]:bg-[#fef3c7] [&.badge-admin]:text-[#92400e] [&.badge-admin]:[border:1px_solid_#fde68a] [&.badge-employee]:bg-[#e0f2fe] [&.badge-employee]:text-[#0369a1] [&.badge-employee]:[border:1px_solid_#bae6fd] print:hidden!';
    }
  }

  if (isFiltered && filterKachiNames.length > 0) {
    const filterTagText = filterKachiNames.length === 1 ? `কাঁচি: ${filterKachiNames[0]}` : `সম্মিলিত কাঁচি (${toBengaliNumber(filterKachiNames.length)}টি)`;
    if (statusTag) {
      statusTag.textContent = filterTagText;
      statusTag.style.backgroundColor = '#dcfce7';
      statusTag.style.color = '#15803d';
      statusTag.style.borderColor = '#86efac';
    }
    if (statusBadgeTop) {
      statusBadgeTop.textContent = filterTagText;
      statusBadgeTop.style.backgroundColor = '#dcfce7';
      statusBadgeTop.style.color = '#15803d';
      statusBadgeTop.style.borderColor = '#86efac';
    }
    if (finalizedBanner) finalizedBanner.style.display = 'none';
  } else if (isKotiyanFinalized) {
    if (statusTag) {
      statusTag.textContent = 'চূড়ান্ত খতিয়ান সম্পন্ন';
      statusTag.style.backgroundColor = '#f0fdf4';
      statusTag.style.color = '#166534';
      statusTag.style.borderColor = '#86efac';
    }
    if (statusBadgeTop) {
      statusBadgeTop.textContent = 'চূড়ান্ত খতিয়ান সম্পন্ন';
      statusBadgeTop.style.backgroundColor = '#f0fdf4';
      statusBadgeTop.style.color = '#166534';
      statusBadgeTop.style.borderColor = '#86efac';
    }
    if (finalizedBanner) {
      finalizedBanner.style.display = 'block';
      const subP = finalizedBanner.querySelector('p');
      if (subP) {
        const finalizedCount = officialRecordForScope?.kachiIds?.length || filteredKachis.length;
        subP.textContent = `${formattedDate} তারিখের ${toBengaliNumber(finalizedCount)}টি কাঁচির হিসাব Official খতিয়ানে চূড়ান্ত সংরক্ষিত হয়েছে।`;
      }
    }
  } else {
    if (statusTag) {
      statusTag.textContent = 'চলতি ড্রাফট খতিয়ান';
      statusTag.style.backgroundColor = '#fef3c7';
      statusTag.style.color = '#92400e';
      statusTag.style.borderColor = '#fde68a';
    }
    if (statusBadgeTop) {
      statusBadgeTop.textContent = 'চলতি খতিয়ান';
      statusBadgeTop.style.backgroundColor = '#fef3c7';
      statusBadgeTop.style.color = '#92400e';
      statusBadgeTop.style.borderColor = '#fde68a';
    }
    if (finalizedBanner) finalizedBanner.style.display = 'none';
  }

  const grandTotalDisplay = document.getElementById('kotiyan-grand-total-display');
  if (grandTotalDisplay) {
    grandTotalDisplay.textContent = '৳ ' + toBengaliNumber(grandTotal.toLocaleString('en-US'));
  }

  const wholesalerItems = Array.from(customerMap.values()).map((g) => ({
    customerId: g.customerId,
    customerName: g.customerName,
    totalAmount: g.totalAmount,
  }));
  const hasTransfers = wholesalerItems.some((w) => w.totalAmount > 0);
  const postingIdentityOptions = {
    scopeKey: isFiltered
      ? `${scope.scopeKey}::subset:${filteredKachis.map((k) => k.id).sort().join(',')}`
      : scope.scopeKey,
    canonicalDateKey: scope.fromDate === scope.toDate ? scope.fromDate : '',
    kachiIds: filteredKachis.map((k) => k.id),
  };
  const postingStatus = storageService.getKotiyanBakiPostingStatus(
    wholesalerItems,
    formattedDate,
    postingIdentityOptions
  );
  const isAllTransferred = postingStatus.isPosted;
  const isTransferBusy = isTransferringKotiyanToBaki || postingStatus.isInProgress;

  const canUseKotiyanToBaki = storageService.canUseKotiyanToBaki();
  const canManageKotiyan = storageService.canPerformAction('kotiyan', 'manage');
  const currentSessionRole = authService.getCurrentUser()?.role;
  const canAdminReopenKotiyan =
    canUseKotiyanToBaki &&
    canManageKotiyan &&
    (!currentSessionRole || currentSessionRole === 'platform_super_admin' || currentSessionRole === 'arot_admin');

  let transferBtnHtml = '';
  if (canUseKotiyanToBaki && hasTransfers) {
    if (isAllTransferred) {
      const postedMetaParts: string[] = [];
      if (postingStatus.postingRecord?.postedBy) {
        postedMetaParts.push(`প্রেরক: ${escapeHtml(postingStatus.postingRecord.postedBy)}`);
      }
      if (postingStatus.postingRecord?.postedAt) {
        try {
          const dt = new Date(postingStatus.postingRecord.postedAt);
          if (!isNaN(dt.getTime())) {
            postedMetaParts.push(
              dt.toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' })
            );
          }
        } catch {
          // ignore formatting issue
        }
      }
      const postedTitle = postedMetaParts.length > 0
        ? `এই খতিয়ানের হিসাব বাকি হিসাবে স্থায়ীভাবে এন্ট্রি সম্পন্ন (${postedMetaParts.join(' • ')})`
        : 'এই খতিয়ানের হিসাব ইতিমধ্যেই বাকি হিসাবে এন্ট্রি সম্পন্ন হয়েছে';

      transferBtnHtml = `
        <div style="display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap;">
          <button
            type="button"
            id="btn-transfer-kotiyan-all"
            class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
            disabled
            aria-disabled="true"
            data-posting-status="posted"
            style="font-size: 13px; font-weight: 800; color: #166534; background: #f0fdf4; border: 1.5px solid #86efac; padding: 7px 14px; border-radius: 6px; display: inline-flex; align-items: center; gap: 6px; opacity: 0.92; cursor: not-allowed;"
            title="${postedTitle}"
          >
            <span>${icon('check')}</span> বাকি এন্ট্রি সম্পন্ন (পুনরায় পাঠানো যাবে না)
          </button>
          <button
            type="button"
            class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
            onclick="openCorrectKotiyanDateModal()"
            style="font-size: 12px; font-weight: 700; padding: 6px 12px; border-color: #86efac; color: #166534;"
            title="খতিয়ান থেকে বাকি এন্ট্রির হিসাবের তারিখ পরিবর্তন করুন"
          >
            তারিখ সংশোধন
          </button>
          ${canAdminReopenKotiyan && postingStatus.postingRecord ? `
            <button
              type="button"
              id="btn-reopen-kotiyan-posting"
              class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
              onclick="window.handleReopenKotiyanPosting('${escapeHtml(postingStatus.postingRecord.postingId)}')"
              style="font-size: 12px; font-weight: 700; padding: 6px 12px; border-color: #fca5a5; color: #991b1b; background: #fef2f2;"
              title="ভুল হিসাব হলে অ্যাডমিন অনুমোদনে পূর্বের এন্ট্রি বাতিল করে পুনরায় সংশোধন করুন"
            >
              সংশোধন / পুনঃপাঠান
            </button>
          ` : ''}
        </div>
      `;
    } else {
      transferBtnHtml = `
        <div style="display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap;">
          <div style="display: inline-flex; align-items: center; gap: 6px; background: #ffffff; border: 1.5px solid #86efac; border-radius: 6px; padding: 3px 8px;">
            <label for="kotiyan-transfer-date-input" style="font-size: 12px; font-weight: 700; color: #166534;">হিসাবের তারিখ:</label>
            <input
              type="text"
              id="kotiyan-transfer-date-input"
              class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
              value="${formattedDate}"
              placeholder="তারিখ"
              style="width: 140px; height: 28px; font-size: 13px; font-weight: 700; padding: 2px 6px; border: 1px solid #cbd5e1; border-radius: 4px;"
              title="বাকি হিসাবে যে তারিখ সংরক্ষণ করা হবে"
            />
          </div>
          <button
            type="button"
            id="btn-transfer-kotiyan-all"
            class="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]"
            onclick="handleTransferAllKotiyanToDue()"
            ${isTransferBusy ? 'disabled aria-disabled="true"' : ''}
            style="background-color: #15803d; border-color: #14532d; font-weight: 800; font-size: 13.5px; padding: 7px 16px; display: inline-flex; align-items: center; gap: 6px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); ${isTransferBusy ? 'opacity: 0.7; cursor: wait;' : ''}"
            title="সকল পাইকারের খতিয়ান মোট টাকা এক ক্লিকে বাকি হিসাবে এন্ট্রি করুন"
          >
            <span>${isTransferBusy ? '' + icon('hourglass') + ' বাকি হিসাবে পাঠানো হচ্ছে...' : 'বাকি হিসাবে এন্ট্রি করুন'}</span>
          </button>
        </div>
      `;
    }
  }

  if (headerActionWrap) {
    const finalizedIndex = buildFinalizedKachiIndex(officialRegistry);
    const hasNewUnfinalizedKachis = filteredKachis.some((k) => !k.isVoided && !finalizedIndex.has(k.id));

    if (canManageKotiyan) {
      if (isKotiyanFinalized && !hasNewUnfinalizedKachis) {
        headerActionWrap.innerHTML = `
          <div style="display: flex; gap: 10px; justify-content: flex-end; align-items: center; flex-wrap: wrap;">
            ${transferBtnHtml}
            <span style="font-size: 13px; font-weight: 700; color: #166534; background: #f0fdf4; border: 1px solid #86efac; padding: 6px 12px; border-radius: 6px;">
              ${icon('check')} Official খতিয়ান চূড়ান্ত করা হয়েছে
            </span>
          </div>
        `;
      } else if (isKotiyanFinalized && hasNewUnfinalizedKachis) {
        headerActionWrap.innerHTML = `
          <div style="display: flex; gap: 10px; justify-content: flex-end; align-items: center; flex-wrap: wrap;">
            ${transferBtnHtml}
            <span style="font-size: 13px; font-weight: 700; color: #166534; background: #f0fdf4; border: 1px solid #86efac; padding: 6px 12px; border-radius: 6px;">
              ${icon('check')} আংশিক চূড়ান্ত
            </span>
            <button type="button" class="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]" onclick="openConfirmKotiyanModal()" style="padding: 8px 14px; font-size: 13.5px; font-weight: 700; background-color: #0f172a; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
              নতুন কাঁচি Official খতিয়ানে যোগ করুন
            </button>
          </div>
        `;
      } else {
        headerActionWrap.innerHTML = `
          <div style="display: flex; gap: 10px; justify-content: flex-end; align-items: center; flex-wrap: wrap;">
            ${transferBtnHtml}
            <button type="button" class="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]" onclick="openConfirmKotiyanModal()" style="padding: 9px 18px; font-size: 14.5px; font-weight: 700; background-color: #0f172a; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
              খতিয়ান ফাইনাল করুন
            </button>
          </div>
        `;
      }
    } else if (authService.isStaff()) {
      headerActionWrap.innerHTML = `
        <div style="display: flex; gap: 10px; justify-content: flex-end; align-items: center; flex-wrap: wrap;">
          <div class="eod-restricted-notice py-2 px-3 gap-1.5 text-[12.5px] text-[#94a3b8] bg-[#f1f5f9] [border:1px_dashed_#cbd5e1] [&&]:rounded-md text-center flex items-center justify-center min-h-10.5" style="margin: 0; font-size: 12.5px;">
            নিজস্ব টোকা খতিয়ান (শুধুমাত্র দেখুন ও প্রিন্ট)
          </div>
        </div>
      `;
    } else {
      headerActionWrap.innerHTML = `
        <div style="display: flex; gap: 10px; justify-content: flex-end; align-items: center; flex-wrap: wrap;">
          ${transferBtnHtml}
          <div class="eod-restricted-notice py-2 px-3 gap-1.5 text-[12.5px] text-[#94a3b8] bg-[#f1f5f9] [border:1px_dashed_#cbd5e1] [&&]:rounded-md text-center flex items-center justify-center min-h-10.5" style="margin: 0; font-size: 12.5px;">
            শুধুমাত্র অনুমোদিত অ্যাডমিন খতিয়ান ফাইনাল করতে পারবেন
          </div>
        </div>
      `;
    }
  }

  const grid = document.getElementById('kotiyan-customer-grid');
  if (!grid) return;

  const scopeRenderKey = `${scope.scopeKey}|${isFiltered ? filteredKachis.map((k) => k.id).join(',') : ''}`;
  if (kotiyanGridLastScopeKey !== scopeRenderKey) {
    kotiyanGridLastScopeKey = scopeRenderKey;
    kotiyanGridLimit = KOTIYAN_GRID_PAGE_SIZE;
  }

  if (customerMap.size === 0) {
    const emptyMsg =
      scope.mode === 'today'
        ? `আজকের তারিখে (${escapeHtml(formattedDate)}) কোনো পার্টির লেনদেন এন্ট্রি করা হয়নি`
        : `নির্বাচিত তারিখে (${escapeHtml(formattedDate)}) কোনো পার্টির লেনদেন এন্ট্রি করা হয়নি`;
    grid.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; color: #94a3b8; padding: 40px 16px; font-size: 15px; background: #f8fafc; border-radius: 8px; border: 1px dashed #cbd5e1;">
        ${emptyMsg}
      </div>
    `;
    renderKotiyanPrintContainer(customerMap, grandTotal, formattedDate, currentKotiyanPaperSize, selectedDates, true);
    updateKotiyanPaperSizeUI();
    return;
  }

  const allGroups = Array.from(customerMap.values());
  const visibleGroups = allGroups.slice(0, kotiyanGridLimit);
  const remainingGroups = allGroups.length - visibleGroups.length;
  const cardsHtmlParts: string[] = [];

  for (let gi = 0; gi < visibleGroups.length; gi++) {
    const group = visibleGroups[gi];
    const codeBadge = group.customerCode
      ? ` <span style="font-size: 11.5px; font-weight: 700; color: #0284c7; background: #e0f2fe; padding: 1.5px 6px; border-radius: 4px; margin-left: 5px;">(কোড: ${toBengaliNumber(formatCustomerCode(group.customerCode))})</span>`
      : '';
    const escapedCustName = escapeHtml(group.customerName);

    if (group.transactions.length > 50) {
      const col1Rows = group.transactions.slice(0, 50);
      const col2Rows = group.transactions.slice(50);

      cardsHtmlParts.push(`
        <div class="kotiyan-card px-4 bg-[#ffffff] [border:1px_solid_#cbd5e1] [&&]:rounded-lg pt-4 pb-3.5 flex flex-col justify-start [box-shadow:0_1px_3px_rgba(0,0,0,0.04)] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] hover:border-[#94a3b8] hover:[box-shadow:0_4px_10px_rgba(0,0,0,0.06)] [&.is-split-card]:col-[span_2] not-print:contain-[layout_style] not-print:[content-visibility:auto] not-print:[contain-intrinsic-size:260px]">
          <div class="kotiyan-card-header text-center pb-2 [border-bottom:1px_solid_#e2e8f0] mb-2.5 print:[#view-kotiyan.active_&]:py-[4.5px]! print:[#view-kotiyan.active_&]:px-1.5! print:[#view-kotiyan.active_&]:m-0! print:[#view-kotiyan.active_&]:bg-[#eefbf2]! print:[#view-kotiyan.active_&]:[border-bottom:1.2px_solid_#166534]! print:[#view-kotiyan.active_&]:text-center! print:[#view-kotiyan.active_&]:overflow-visible! print:[body.is-printing-kotiyan_&]:py-[4.5px]! print:[body.is-printing-kotiyan_&]:px-1.5! print:[body.is-printing-kotiyan_&]:m-0! print:[body.is-printing-kotiyan_&]:bg-[#eefbf2]! print:[body.is-printing-kotiyan_&]:[border-bottom:1.2px_solid_#166534]! print:[body.is-printing-kotiyan_&]:text-center! print:[body.is-printing-kotiyan_&]:overflow-visible! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:py-[3.5px]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:px-1.25! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:overflow-visible! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:py-[3.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:px-1.25! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:overflow-visible!">
            <div class="kotiyan-wholesaler-title print:[#view-kotiyan.active_&]:py-px! print:[#view-kotiyan.active_&]:px-0.5! print:[#view-kotiyan.active_&]:m-0! print:[#view-kotiyan.active_&]:text-[17.5px]! print:[#view-kotiyan.active_&]:font-extrabold! print:[#view-kotiyan.active_&]:text-[#14532d]! print:[#view-kotiyan.active_&]:text-center! print:[#view-kotiyan.active_&]:tracking-[0.2px]! print:[#view-kotiyan.active_&]:leading-[1.45]! print:[#view-kotiyan.active_&]:whitespace-normal! print:[#view-kotiyan.active_&]:overflow-visible! print:[#view-kotiyan.active_&]:wrap-break-word! print:[body.is-printing-kotiyan_&]:py-px! print:[body.is-printing-kotiyan_&]:px-0.5! print:[body.is-printing-kotiyan_&]:m-0! print:[body.is-printing-kotiyan_&]:text-[17.5px]! print:[body.is-printing-kotiyan_&]:font-extrabold! print:[body.is-printing-kotiyan_&]:text-[#14532d]! print:[body.is-printing-kotiyan_&]:text-center! print:[body.is-printing-kotiyan_&]:tracking-[0.2px]! print:[body.is-printing-kotiyan_&]:leading-[1.45]! print:[body.is-printing-kotiyan_&]:whitespace-normal! print:[body.is-printing-kotiyan_&]:overflow-visible! print:[body.is-printing-kotiyan_&]:wrap-break-word! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:py-px! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:px-0.5! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[19px]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:leading-[1.38]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:whitespace-normal! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:overflow-visible! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:wrap-break-word! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:py-px! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:px-0.5! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[19px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:leading-[1.38]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:whitespace-normal! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:overflow-visible! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:wrap-break-word!">${escapedCustName}${codeBadge}</div>
          </div>
          ${renderOnScreenTxList(col1Rows, 1)}
          <div class="kotiyan-card-divider h-px bg-[#cbd5e1] mb-2.5"></div>
          <div class="kotiyan-card-footer flex justify-between items-center pt-0.5 print:[#view-kotiyan.active_&]:py-0.75! print:[#view-kotiyan.active_&]:px-1.5! print:[#view-kotiyan.active_&]:m-0! print:[#view-kotiyan.active_&]:[border-top:1.2px_solid_#166534]! print:[#view-kotiyan.active_&]:bg-[#f0fdf4]! print:[#view-kotiyan.active_&]:flex! print:[#view-kotiyan.active_&]:justify-between! print:[#view-kotiyan.active_&]:items-center! print:[#view-kotiyan.active_&]:leading-[1.2]! print:[body.is-printing-kotiyan_&]:py-0.75! print:[body.is-printing-kotiyan_&]:px-1.5! print:[body.is-printing-kotiyan_&]:m-0! print:[body.is-printing-kotiyan_&]:[border-top:1.2px_solid_#166534]! print:[body.is-printing-kotiyan_&]:bg-[#f0fdf4]! print:[body.is-printing-kotiyan_&]:flex! print:[body.is-printing-kotiyan_&]:justify-between! print:[body.is-printing-kotiyan_&]:items-center! print:[body.is-printing-kotiyan_&]:leading-[1.2]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:py-[2.5px]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:px-1.5! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:py-[2.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:px-1.5!" style="background: #f8fafc; justify-content: center;">
            <span style="font-size: 11.5px; font-weight: 600; color: #166534;">(চলমান... পরবর্তী কলামে সমাপ্ত)</span>
          </div>
        </div>
        <div class="kotiyan-card px-4 bg-[#ffffff] [border:1px_solid_#cbd5e1] [&&]:rounded-lg pt-4 pb-3.5 flex flex-col justify-start [box-shadow:0_1px_3px_rgba(0,0,0,0.04)] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] hover:border-[#94a3b8] hover:[box-shadow:0_4px_10px_rgba(0,0,0,0.06)] [&.is-split-card]:col-[span_2] not-print:contain-[layout_style] not-print:[content-visibility:auto] not-print:[contain-intrinsic-size:260px]">
          <div class="kotiyan-card-header text-center pb-2 [border-bottom:1px_solid_#e2e8f0] mb-2.5 print:[#view-kotiyan.active_&]:py-[4.5px]! print:[#view-kotiyan.active_&]:px-1.5! print:[#view-kotiyan.active_&]:m-0! print:[#view-kotiyan.active_&]:bg-[#eefbf2]! print:[#view-kotiyan.active_&]:[border-bottom:1.2px_solid_#166534]! print:[#view-kotiyan.active_&]:text-center! print:[#view-kotiyan.active_&]:overflow-visible! print:[body.is-printing-kotiyan_&]:py-[4.5px]! print:[body.is-printing-kotiyan_&]:px-1.5! print:[body.is-printing-kotiyan_&]:m-0! print:[body.is-printing-kotiyan_&]:bg-[#eefbf2]! print:[body.is-printing-kotiyan_&]:[border-bottom:1.2px_solid_#166534]! print:[body.is-printing-kotiyan_&]:text-center! print:[body.is-printing-kotiyan_&]:overflow-visible! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:py-[3.5px]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:px-1.25! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:overflow-visible! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:py-[3.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:px-1.25! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:overflow-visible!">
            <div class="kotiyan-wholesaler-title print:[#view-kotiyan.active_&]:py-px! print:[#view-kotiyan.active_&]:px-0.5! print:[#view-kotiyan.active_&]:m-0! print:[#view-kotiyan.active_&]:text-[17.5px]! print:[#view-kotiyan.active_&]:font-extrabold! print:[#view-kotiyan.active_&]:text-[#14532d]! print:[#view-kotiyan.active_&]:text-center! print:[#view-kotiyan.active_&]:tracking-[0.2px]! print:[#view-kotiyan.active_&]:leading-[1.45]! print:[#view-kotiyan.active_&]:whitespace-normal! print:[#view-kotiyan.active_&]:overflow-visible! print:[#view-kotiyan.active_&]:wrap-break-word! print:[body.is-printing-kotiyan_&]:py-px! print:[body.is-printing-kotiyan_&]:px-0.5! print:[body.is-printing-kotiyan_&]:m-0! print:[body.is-printing-kotiyan_&]:text-[17.5px]! print:[body.is-printing-kotiyan_&]:font-extrabold! print:[body.is-printing-kotiyan_&]:text-[#14532d]! print:[body.is-printing-kotiyan_&]:text-center! print:[body.is-printing-kotiyan_&]:tracking-[0.2px]! print:[body.is-printing-kotiyan_&]:leading-[1.45]! print:[body.is-printing-kotiyan_&]:whitespace-normal! print:[body.is-printing-kotiyan_&]:overflow-visible! print:[body.is-printing-kotiyan_&]:wrap-break-word! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:py-px! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:px-0.5! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[19px]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:leading-[1.38]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:whitespace-normal! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:overflow-visible! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:wrap-break-word! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:py-px! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:px-0.5! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[19px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:leading-[1.38]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:whitespace-normal! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:overflow-visible! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:wrap-break-word!">${escapedCustName}${codeBadge} (চলমান)</div>
          </div>
          ${renderOnScreenTxList(col2Rows, 51)}
          <div class="kotiyan-card-divider h-px bg-[#cbd5e1] mb-2.5"></div>
          <div class="kotiyan-card-footer flex justify-between items-center pt-0.5 print:[#view-kotiyan.active_&]:py-0.75! print:[#view-kotiyan.active_&]:px-1.5! print:[#view-kotiyan.active_&]:m-0! print:[#view-kotiyan.active_&]:[border-top:1.2px_solid_#166534]! print:[#view-kotiyan.active_&]:bg-[#f0fdf4]! print:[#view-kotiyan.active_&]:flex! print:[#view-kotiyan.active_&]:justify-between! print:[#view-kotiyan.active_&]:items-center! print:[#view-kotiyan.active_&]:leading-[1.2]! print:[body.is-printing-kotiyan_&]:py-0.75! print:[body.is-printing-kotiyan_&]:px-1.5! print:[body.is-printing-kotiyan_&]:m-0! print:[body.is-printing-kotiyan_&]:[border-top:1.2px_solid_#166534]! print:[body.is-printing-kotiyan_&]:bg-[#f0fdf4]! print:[body.is-printing-kotiyan_&]:flex! print:[body.is-printing-kotiyan_&]:justify-between! print:[body.is-printing-kotiyan_&]:items-center! print:[body.is-printing-kotiyan_&]:leading-[1.2]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:py-[2.5px]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:px-1.5! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:py-[2.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:px-1.5!">
            <div style="display: flex; align-items: baseline; gap: 6px;">
              <span class="kotiyan-card-total-label text-[14.5px] font-bold text-[#475569]">মোট টাকা:</span>
              <span class="kotiyan-card-total-val text-[17.5px] font-extrabold text-[#0f172a] print:[#view-kotiyan.active_&]:text-[17px]! print:[#view-kotiyan.active_&]:font-extrabold! print:[#view-kotiyan.active_&]:text-[#14532d]! print:[body.is-printing-kotiyan_&]:text-[17px]! print:[body.is-printing-kotiyan_&]:font-extrabold! print:[body.is-printing-kotiyan_&]:text-[#14532d]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[18px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[18px]!">৳ ${toBengaliNumber(group.totalAmount.toLocaleString('en-US'))}</span>
            </div>
          </div>
        </div>
      `);
    } else {
      cardsHtmlParts.push(`
        <div class="kotiyan-card px-4 bg-[#ffffff] [border:1px_solid_#cbd5e1] [&&]:rounded-lg pt-4 pb-3.5 flex flex-col justify-start [box-shadow:0_1px_3px_rgba(0,0,0,0.04)] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] hover:border-[#94a3b8] hover:[box-shadow:0_4px_10px_rgba(0,0,0,0.06)] [&.is-split-card]:col-[span_2] not-print:contain-[layout_style] not-print:[content-visibility:auto] not-print:[contain-intrinsic-size:260px]">
          <div class="kotiyan-card-header text-center pb-2 [border-bottom:1px_solid_#e2e8f0] mb-2.5 print:[#view-kotiyan.active_&]:py-[4.5px]! print:[#view-kotiyan.active_&]:px-1.5! print:[#view-kotiyan.active_&]:m-0! print:[#view-kotiyan.active_&]:bg-[#eefbf2]! print:[#view-kotiyan.active_&]:[border-bottom:1.2px_solid_#166534]! print:[#view-kotiyan.active_&]:text-center! print:[#view-kotiyan.active_&]:overflow-visible! print:[body.is-printing-kotiyan_&]:py-[4.5px]! print:[body.is-printing-kotiyan_&]:px-1.5! print:[body.is-printing-kotiyan_&]:m-0! print:[body.is-printing-kotiyan_&]:bg-[#eefbf2]! print:[body.is-printing-kotiyan_&]:[border-bottom:1.2px_solid_#166534]! print:[body.is-printing-kotiyan_&]:text-center! print:[body.is-printing-kotiyan_&]:overflow-visible! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:py-[3.5px]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:px-1.25! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:overflow-visible! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:py-[3.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:px-1.25! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:overflow-visible!">
            <div class="kotiyan-wholesaler-title print:[#view-kotiyan.active_&]:py-px! print:[#view-kotiyan.active_&]:px-0.5! print:[#view-kotiyan.active_&]:m-0! print:[#view-kotiyan.active_&]:text-[17.5px]! print:[#view-kotiyan.active_&]:font-extrabold! print:[#view-kotiyan.active_&]:text-[#14532d]! print:[#view-kotiyan.active_&]:text-center! print:[#view-kotiyan.active_&]:tracking-[0.2px]! print:[#view-kotiyan.active_&]:leading-[1.45]! print:[#view-kotiyan.active_&]:whitespace-normal! print:[#view-kotiyan.active_&]:overflow-visible! print:[#view-kotiyan.active_&]:wrap-break-word! print:[body.is-printing-kotiyan_&]:py-px! print:[body.is-printing-kotiyan_&]:px-0.5! print:[body.is-printing-kotiyan_&]:m-0! print:[body.is-printing-kotiyan_&]:text-[17.5px]! print:[body.is-printing-kotiyan_&]:font-extrabold! print:[body.is-printing-kotiyan_&]:text-[#14532d]! print:[body.is-printing-kotiyan_&]:text-center! print:[body.is-printing-kotiyan_&]:tracking-[0.2px]! print:[body.is-printing-kotiyan_&]:leading-[1.45]! print:[body.is-printing-kotiyan_&]:whitespace-normal! print:[body.is-printing-kotiyan_&]:overflow-visible! print:[body.is-printing-kotiyan_&]:wrap-break-word! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:py-px! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:px-0.5! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[19px]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:leading-[1.38]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:whitespace-normal! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:overflow-visible! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:wrap-break-word! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:py-px! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:px-0.5! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[19px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:leading-[1.38]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:whitespace-normal! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:overflow-visible! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:wrap-break-word!">${escapedCustName}${codeBadge}</div>
          </div>
          ${renderOnScreenTxList(group.transactions, 1)}
          <div class="kotiyan-card-divider h-px bg-[#cbd5e1] mb-2.5"></div>
          <div class="kotiyan-card-footer flex justify-between items-center pt-0.5 print:[#view-kotiyan.active_&]:py-0.75! print:[#view-kotiyan.active_&]:px-1.5! print:[#view-kotiyan.active_&]:m-0! print:[#view-kotiyan.active_&]:[border-top:1.2px_solid_#166534]! print:[#view-kotiyan.active_&]:bg-[#f0fdf4]! print:[#view-kotiyan.active_&]:flex! print:[#view-kotiyan.active_&]:justify-between! print:[#view-kotiyan.active_&]:items-center! print:[#view-kotiyan.active_&]:leading-[1.2]! print:[body.is-printing-kotiyan_&]:py-0.75! print:[body.is-printing-kotiyan_&]:px-1.5! print:[body.is-printing-kotiyan_&]:m-0! print:[body.is-printing-kotiyan_&]:[border-top:1.2px_solid_#166534]! print:[body.is-printing-kotiyan_&]:bg-[#f0fdf4]! print:[body.is-printing-kotiyan_&]:flex! print:[body.is-printing-kotiyan_&]:justify-between! print:[body.is-printing-kotiyan_&]:items-center! print:[body.is-printing-kotiyan_&]:leading-[1.2]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:py-[2.5px]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:px-1.5! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:py-[2.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:px-1.5!">
            <div style="display: flex; align-items: baseline; gap: 6px;">
              <span class="kotiyan-card-total-label text-[14.5px] font-bold text-[#475569]">মোট টাকা:</span>
              <span class="kotiyan-card-total-val text-[17.5px] font-extrabold text-[#0f172a] print:[#view-kotiyan.active_&]:text-[17px]! print:[#view-kotiyan.active_&]:font-extrabold! print:[#view-kotiyan.active_&]:text-[#14532d]! print:[body.is-printing-kotiyan_&]:text-[17px]! print:[body.is-printing-kotiyan_&]:font-extrabold! print:[body.is-printing-kotiyan_&]:text-[#14532d]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[18px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[18px]!">৳ ${toBengaliNumber(group.totalAmount.toLocaleString('en-US'))}</span>
            </div>
          </div>
        </div>
      `);
    }
  }

  if (remainingGroups > 0) {
    cardsHtmlParts.push(`
      <div style="grid-column: 1 / -1; text-align: center; padding: 14px 0;">
        <button
          type="button"
          class="btn btn-secondary btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
          onclick="window.loadMoreKotiyanCards()"
          style="font-weight: 700; color: #166534; background: #f0fdf4; border: 1.5px solid #86efac; padding: 8px 22px;"
        >
          আরও ${toBengaliNumber(remainingGroups)} জন পাইকার দেখুন (${toBengaliNumber(visibleGroups.length)}/${toBengaliNumber(allGroups.length)})
        </button>
      </div>
    `);
  }

  grid.innerHTML = cardsHtmlParts.join('');

  renderKotiyanPrintContainer(customerMap, grandTotal, formattedDate, currentKotiyanPaperSize, selectedDates, true);
  updateKotiyanPaperSizeUI();
}

function renderOnScreenTxList(transactions: KotiyanTransaction[], startSerial: number = 1): string {
  const isAdmin = storageService.canPerformAction('kotiyan', 'edit');
  const rowsHtml = transactions
    .map((tx, idx) => {
      const serialNum = startSerial + idx;
      const kachiOnlyName = escapeHtml(tx.kachiName || '');
      const writerDisplay = tx.recordedBy && tx.recordedBy.trim() ? escapeHtml(tx.recordedBy.trim()) : 'স্টাফ';
      return `
        <div class="kotiyan-tx-row py-1.25 px-1.5 gap-1 flex items-center rounded-sm bg-[#f8fafc] [border:1px_solid_#f1f5f9] [font-variant-numeric:tabular-nums]" title="ক্রমিক: ${toBengaliNumber(serialNum)} | কাঁচি: ${kachiOnlyName} | লেখক: ${writerDisplay} | রেকর্ড ID: ${escapeHtml(tx.rowId || '')}">
          <div class="kotiyan-val-kachi py-0.5 px-1 flex-[0_0_68px] text-[12px] font-bold text-[#166534] bg-[#eefbf2] [border:1px_solid_#bbf7d0] [&&]:rounded-sm whitespace-nowrap overflow-hidden text-ellipsis text-center" style="min-width: 95px; text-align: left; padding: 2px 6px; line-height: 1.25;">
            <div style="font-size: 12px; font-weight: 700; color: #166534; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${kachiOnlyName}</div>
            <div style="font-size: 10.5px; font-weight: 600; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">লেখক: ${writerDisplay}</div>
          </div>
          <div class="kotiyan-val-qty flex-1 text-center text-[16.5px] font-extrabold text-[#0f172a]">${formatPrintNumberBengali(tx.quantity)}</div>
          <div class="kotiyan-val-rate flex-1 text-center text-[16.5px] font-extrabold text-[#0f172a]">${formatPrintNumberBengali(tx.rate)}</div>
          <div class="kotiyan-val-total flex-[1.2] text-right text-[16px] font-extrabold text-[#059669] pr-1" style="display: flex; align-items: center; justify-content: flex-end; gap: 4px;">
            <span>${formatPrintNumberBengali(tx.total)}</span>
            ${
              isAdmin && tx.rowId
                ? `<button type="button" class="btn-kotiyan-row-edit" title="খতিয়ান এন্ট্রি সম্পাদনা করুন" onclick="window.openEditKotiyanRowModal('${tx.kachiId}', '${tx.rowId}')" style="background: transparent; border: none; cursor: pointer; font-size: 11px; padding: 1px 3px; line-height: 1; border-radius: 3px; color: #15803d; opacity: 0.75; transition: opacity 0.15s ease;" onmouseover="this.style.opacity='1'" onmouseout="this.style.opacity='0.75'">${icon('pencil')}</button>`
                : ''
            }
          </div>
        </div>
      `;
    })
    .join('');

  return `
    <div class="kotiyan-tx-list gap-1.25 flex flex-col mb-3.5 [&&]:flex-[0_0_auto]">
      <div class="kotiyan-tx-header px-1.5 flex items-center pt-1 pb-1.5 [border-bottom:1.5px_solid_#cbd5e1] mb-0.5">
        <div class="kotiyan-col-kachi-label flex-[0_0_68px] text-left text-[13px] font-bold text-[#64748b] pl-0.5" style="min-width: 95px;">কাঁচি ও লেখক</div>
        <div class="kotiyan-col-qty-label flex-1 text-center text-[14.5px] font-extrabold text-[#0f172a] tracking-[0.01em]">বিরা</div>
        <div class="kotiyan-col-rate-label flex-1 text-center text-[14.5px] font-extrabold text-[#0f172a] tracking-[0.01em]">দর</div>
        <div class="kotiyan-col-total-label flex-[1.2] text-right text-[14.5px] font-extrabold text-[#0f172a] pr-1 tracking-[0.01em]">মোট</div>
      </div>
      ${rowsHtml}
    </div>
  `;
}

function renderKotiyanPrintRowsHtml(transactions: KotiyanTransaction[], startSerial: number = 1): string {
  return transactions
    .map((tx, idx) => {
      const serialNum = startSerial + idx;
      const writerDisplay = tx.recordedBy && tx.recordedBy.trim() ? escapeHtml(tx.recordedBy.trim()) : '';
      const kachiOnlyName = escapeHtml(tx.kachiName || '');
      return `
        <tr>
          <td class="col-k-sn print:[#view-kotiyan.active_&]:w-[8.5%]! print:[#view-kotiyan.active_&]:text-[12.5px]! print:[#view-kotiyan.active_&]:font-bold! print:[#view-kotiyan.active_&]:text-center! print:[body.is-printing-kotiyan_&]:w-[8.5%]! print:[body.is-printing-kotiyan_&]:text-[12.5px]! print:[body.is-printing-kotiyan_&]:font-bold! print:[body.is-printing-kotiyan_&]:text-center! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[13.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[13.5px]!">${toBengaliNumber(serialNum)}</td>
          <td class="col-k-writer print:[#view-kotiyan.active_&]:w-[17.5%]! print:[#view-kotiyan.active_&]:text-[12.5px]! print:[#view-kotiyan.active_&]:font-semibold! print:[body.is-printing-kotiyan_&]:w-[17.5%]! print:[body.is-printing-kotiyan_&]:text-[12.5px]! print:[body.is-printing-kotiyan_&]:font-semibold! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[13.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[13.5px]!" title="লেখক: ${writerDisplay}">${writerDisplay}</td>
          <td class="col-k-kachi print:[#view-kotiyan.active_&]:w-[22%]! print:[#view-kotiyan.active_&]:text-[12.5px]! print:[#view-kotiyan.active_&]:font-semibold! print:[body.is-printing-kotiyan_&]:w-[22%]! print:[body.is-printing-kotiyan_&]:text-[12.5px]! print:[body.is-printing-kotiyan_&]:font-semibold! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[13.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[13.5px]!" title="কাঁচি: ${kachiOnlyName}">${kachiOnlyName}</td>
          <td class="col-k-qty print:[#view-kotiyan.active_&]:w-[16%]! print:[#view-kotiyan.active_&]:text-[14.5px]! print:[#view-kotiyan.active_&]:font-extrabold! print:[#view-kotiyan.active_&]:text-[#0f172a]! print:[#view-kotiyan.active_&]:text-right! print:[body.is-printing-kotiyan_&]:w-[16%]! print:[body.is-printing-kotiyan_&]:text-[14.5px]! print:[body.is-printing-kotiyan_&]:font-extrabold! print:[body.is-printing-kotiyan_&]:text-[#0f172a]! print:[body.is-printing-kotiyan_&]:text-right! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[15.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[15.5px]!">${formatPrintNumberBengali(tx.quantity)}</td>
          <td class="col-k-rate print:[#view-kotiyan.active_&]:w-[16%]! print:[#view-kotiyan.active_&]:text-[14.5px]! print:[#view-kotiyan.active_&]:font-extrabold! print:[#view-kotiyan.active_&]:text-[#0f172a]! print:[#view-kotiyan.active_&]:text-right! print:[body.is-printing-kotiyan_&]:w-[16%]! print:[body.is-printing-kotiyan_&]:text-[14.5px]! print:[body.is-printing-kotiyan_&]:font-extrabold! print:[body.is-printing-kotiyan_&]:text-[#0f172a]! print:[body.is-printing-kotiyan_&]:text-right! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[15.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[15.5px]!">${formatPrintNumberBengali(tx.rate)}</td>
          <td class="col-k-total print:[#view-kotiyan.active_&]:w-[20%]! print:[#view-kotiyan.active_&]:text-[15.5px]! print:[#view-kotiyan.active_&]:font-extrabold! print:[#view-kotiyan.active_&]:text-[#14532d]! print:[#view-kotiyan.active_&]:text-right! print:[body.is-printing-kotiyan_&]:w-[20%]! print:[body.is-printing-kotiyan_&]:text-[15.5px]! print:[body.is-printing-kotiyan_&]:font-extrabold! print:[body.is-printing-kotiyan_&]:text-[#14532d]! print:[body.is-printing-kotiyan_&]:text-right! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[16.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[16.5px]!">${formatPrintNumberBengali(tx.total)}</td>
        </tr>
      `;
    })
    .join('');
}

function renderKotiyanPrintTable(transactions: KotiyanTransaction[], startSerial: number = 1): string {
  return `
    <table class="kotiyan-table print:[#view-kotiyan.active_&]:m-0! print:[#view-kotiyan.active_&]:w-full! print:[#view-kotiyan.active_&]:border-collapse! print:[#view-kotiyan.active_&]:[border-spacing:0]! print:[#view-kotiyan.active_&]:table-fixed! print:[body.is-printing-kotiyan_&]:m-0! print:[body.is-printing-kotiyan_&]:w-full! print:[body.is-printing-kotiyan_&]:border-collapse! print:[body.is-printing-kotiyan_&]:[border-spacing:0]! print:[body.is-printing-kotiyan_&]:table-fixed! print:[#view-kotiyan.active_&_th]:py-[3.5px]! print:[#view-kotiyan.active_&_th]:px-0.75! print:[#view-kotiyan.active_&_th]:text-[13px]! print:[#view-kotiyan.active_&_th]:font-bold! print:[#view-kotiyan.active_&_th]:text-[#14532d]! print:[#view-kotiyan.active_&_th]:leading-[1.2]! print:[#view-kotiyan.active_&_th]:whitespace-nowrap! print:[#view-kotiyan.active_&_th]:overflow-hidden! print:[body.is-printing-kotiyan_&_th]:py-[3.5px]! print:[body.is-printing-kotiyan_&_th]:px-0.75! print:[body.is-printing-kotiyan_&_th]:text-[13px]! print:[body.is-printing-kotiyan_&_th]:font-bold! print:[body.is-printing-kotiyan_&_th]:text-[#14532d]! print:[body.is-printing-kotiyan_&_th]:leading-[1.2]! print:[body.is-printing-kotiyan_&_th]:whitespace-nowrap! print:[body.is-printing-kotiyan_&_th]:overflow-hidden! print:[#view-kotiyan.active_&&_td]:p-0.75! print:[#view-kotiyan.active_&&_td]:text-[13.5px]! print:[#view-kotiyan.active_&&_td]:leading-[1.22]! print:[#view-kotiyan.active_&&_td]:whitespace-nowrap! print:[#view-kotiyan.active_&&_td]:overflow-hidden! print:[body.is-printing-kotiyan_&&_td]:p-0.75! print:[body.is-printing-kotiyan_&&_td]:text-[13.5px]! print:[body.is-printing-kotiyan_&&_td]:leading-[1.22]! print:[body.is-printing-kotiyan_&&_td]:whitespace-nowrap! print:[body.is-printing-kotiyan_&&_td]:overflow-hidden! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&_th]:py-0.75! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&_th]:px-[2.5px]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&_th]:text-[14px]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&_th]:leading-[1.18]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&_th]:py-0.75! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&_th]:px-[2.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&_th]:text-[14px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&_th]:leading-[1.18]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&&_td]:py-[2.2px]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&&_td]:px-[2.5px]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&&_td]:text-[14.5px]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&&_td]:leading-[1.16]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&&_td]:py-[2.2px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&&_td]:px-[2.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&&_td]:text-[14.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&&_td]:leading-[1.16]!">
      <thead>
        <tr>
          <th class="col-k-sn print:[#view-kotiyan.active_&]:w-[8.5%]! print:[#view-kotiyan.active_&]:text-[12.5px]! print:[#view-kotiyan.active_&]:font-bold! print:[#view-kotiyan.active_&]:text-center! print:[body.is-printing-kotiyan_&]:w-[8.5%]! print:[body.is-printing-kotiyan_&]:text-[12.5px]! print:[body.is-printing-kotiyan_&]:font-bold! print:[body.is-printing-kotiyan_&]:text-center! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[14px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[14px]!">ক্রমিক</th>
          <th class="col-k-writer print:[#view-kotiyan.active_&]:w-[17.5%]! print:[#view-kotiyan.active_&]:text-[12.5px]! print:[#view-kotiyan.active_&]:font-semibold! print:[body.is-printing-kotiyan_&]:w-[17.5%]! print:[body.is-printing-kotiyan_&]:text-[12.5px]! print:[body.is-printing-kotiyan_&]:font-semibold! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[14px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[14px]!">লেখক</th>
          <th class="col-k-kachi print:[#view-kotiyan.active_&]:w-[22%]! print:[#view-kotiyan.active_&]:text-[12.5px]! print:[#view-kotiyan.active_&]:font-semibold! print:[body.is-printing-kotiyan_&]:w-[22%]! print:[body.is-printing-kotiyan_&]:text-[12.5px]! print:[body.is-printing-kotiyan_&]:font-semibold! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[14px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[14px]!">কাঁচি</th>
          <th class="col-k-qty print:[#view-kotiyan.active_&]:w-[16%]! print:[#view-kotiyan.active_&]:text-[14.5px]! print:[#view-kotiyan.active_&]:font-extrabold! print:[#view-kotiyan.active_&]:text-[#0f172a]! print:[#view-kotiyan.active_&]:text-right! print:[body.is-printing-kotiyan_&]:w-[16%]! print:[body.is-printing-kotiyan_&]:text-[14.5px]! print:[body.is-printing-kotiyan_&]:font-extrabold! print:[body.is-printing-kotiyan_&]:text-[#0f172a]! print:[body.is-printing-kotiyan_&]:text-right! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[14px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[14px]!">বিরা</th>
          <th class="col-k-rate print:[#view-kotiyan.active_&]:w-[16%]! print:[#view-kotiyan.active_&]:text-[14.5px]! print:[#view-kotiyan.active_&]:font-extrabold! print:[#view-kotiyan.active_&]:text-[#0f172a]! print:[#view-kotiyan.active_&]:text-right! print:[body.is-printing-kotiyan_&]:w-[16%]! print:[body.is-printing-kotiyan_&]:text-[14.5px]! print:[body.is-printing-kotiyan_&]:font-extrabold! print:[body.is-printing-kotiyan_&]:text-[#0f172a]! print:[body.is-printing-kotiyan_&]:text-right! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[14px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[14px]!">দর</th>
          <th class="col-k-total print:[#view-kotiyan.active_&]:w-[20%]! print:[#view-kotiyan.active_&]:text-[15.5px]! print:[#view-kotiyan.active_&]:font-extrabold! print:[#view-kotiyan.active_&]:text-[#14532d]! print:[#view-kotiyan.active_&]:text-right! print:[body.is-printing-kotiyan_&]:w-[20%]! print:[body.is-printing-kotiyan_&]:text-[15.5px]! print:[body.is-printing-kotiyan_&]:font-extrabold! print:[body.is-printing-kotiyan_&]:text-[#14532d]! print:[body.is-printing-kotiyan_&]:text-right! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[14px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[14px]!">মোট</th>
        </tr>
      </thead>
      <tbody>
        ${renderKotiyanPrintRowsHtml(transactions, startSerial)}
      </tbody>
    </table>
  `;
}

export interface KotiyanPrintCardItem {
  title: string;
  transactions: KotiyanTransaction[];
  startSerial: number;
  hasSubtotal: boolean;
  totalAmount?: number;
  isContinuation?: boolean;
  cost: number;
}

export function renderKotiyanCardHtml(card: KotiyanPrintCardItem): string {
  const tableHtml = renderKotiyanPrintTable(card.transactions, card.startSerial);
  let footerHtml = '';
  if (card.hasSubtotal && card.totalAmount !== undefined) {
    footerHtml = `
      <div class="kotiyan-card-footer flex justify-between items-center pt-0.5 print:[#view-kotiyan.active_&]:py-0.75! print:[#view-kotiyan.active_&]:px-1.5! print:[#view-kotiyan.active_&]:m-0! print:[#view-kotiyan.active_&]:[border-top:1.2px_solid_#166534]! print:[#view-kotiyan.active_&]:bg-[#f0fdf4]! print:[#view-kotiyan.active_&]:flex! print:[#view-kotiyan.active_&]:justify-between! print:[#view-kotiyan.active_&]:items-center! print:[#view-kotiyan.active_&]:leading-[1.2]! print:[body.is-printing-kotiyan_&]:py-0.75! print:[body.is-printing-kotiyan_&]:px-1.5! print:[body.is-printing-kotiyan_&]:m-0! print:[body.is-printing-kotiyan_&]:[border-top:1.2px_solid_#166534]! print:[body.is-printing-kotiyan_&]:bg-[#f0fdf4]! print:[body.is-printing-kotiyan_&]:flex! print:[body.is-printing-kotiyan_&]:justify-between! print:[body.is-printing-kotiyan_&]:items-center! print:[body.is-printing-kotiyan_&]:leading-[1.2]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:py-[2.5px]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:px-1.5! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:py-[2.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:px-1.5!">
        <span class="kotiyan-card-total-lbl print:[#view-kotiyan.active_&]:text-[13.5px]! print:[#view-kotiyan.active_&]:font-bold! print:[#view-kotiyan.active_&]:text-[#166534]! print:[body.is-printing-kotiyan_&]:text-[13.5px]! print:[body.is-printing-kotiyan_&]:font-bold! print:[body.is-printing-kotiyan_&]:text-[#166534]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[14.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[14.5px]!">মোট টাকা:</span>
        <span class="kotiyan-card-total-val text-[17.5px] font-extrabold text-[#0f172a] print:[#view-kotiyan.active_&]:text-[17px]! print:[#view-kotiyan.active_&]:font-extrabold! print:[#view-kotiyan.active_&]:text-[#14532d]! print:[body.is-printing-kotiyan_&]:text-[17px]! print:[body.is-printing-kotiyan_&]:font-extrabold! print:[body.is-printing-kotiyan_&]:text-[#14532d]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[18px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[18px]!">${formatPrintNumberBengali(card.totalAmount)}</span>
      </div>
    `;
  } else if (card.isContinuation) {
    footerHtml = `
      <div class="kotiyan-card-footer kotiyan-card-continue-footer flex justify-between items-center pt-0.5 print:[#view-kotiyan.active_&]:py-0.5! print:[#view-kotiyan.active_&]:px-1.5! print:[#view-kotiyan.active_&]:m-0! print:[#view-kotiyan.active_&]:[border-top:1px_dashed_#86efac]! print:[#view-kotiyan.active_&]:bg-[#f8fafc]! print:[#view-kotiyan.active_&]:flex! print:[#view-kotiyan.active_&]:justify-center! print:[#view-kotiyan.active_&]:items-center! print:[#view-kotiyan.active_&]:leading-[1.2]! print:[body.is-printing-kotiyan_&]:py-0.5! print:[body.is-printing-kotiyan_&]:px-1.5! print:[body.is-printing-kotiyan_&]:m-0! print:[body.is-printing-kotiyan_&]:[border-top:1px_dashed_#86efac]! print:[body.is-printing-kotiyan_&]:bg-[#f8fafc]! print:[body.is-printing-kotiyan_&]:flex! print:[body.is-printing-kotiyan_&]:justify-center! print:[body.is-printing-kotiyan_&]:items-center! print:[body.is-printing-kotiyan_&]:leading-[1.2]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:py-[2.5px]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:px-1.5! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:py-[2.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:px-1.5!">
        <span class="kotiyan-continue-text print:[#view-kotiyan.active_&]:text-[11.5px]! print:[#view-kotiyan.active_&]:font-bold! print:[#view-kotiyan.active_&]:text-[#15803d]! print:[body.is-printing-kotiyan_&]:text-[11.5px]! print:[body.is-printing-kotiyan_&]:font-bold! print:[body.is-printing-kotiyan_&]:text-[#15803d]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[12.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[12.5px]!">(চলমান... পরবর্তী কলামে সমাপ্ত)</span>
      </div>
    `;
  }

  return `
    <div class="kotiyan-print-card print:[#view-kotiyan.active_&]:m-0! print:[#view-kotiyan.active_&]:w-full! print:[#view-kotiyan.active_&]:[border:1.2px_solid_#166534]! print:[#view-kotiyan.active_&&]:rounded-sm! print:[#view-kotiyan.active_&]:bg-[#ffffff]! print:[#view-kotiyan.active_&]:overflow-hidden! print:[#view-kotiyan.active_&]:block! print:[#view-kotiyan.active_&]:[page-break-inside:avoid]! print:[#view-kotiyan.active_&]:break-inside-avoid! print:[#view-kotiyan.active_&]:box-border! print:[body.is-printing-kotiyan_&]:m-0! print:[body.is-printing-kotiyan_&]:w-full! print:[body.is-printing-kotiyan_&]:[border:1.2px_solid_#166534]! print:[body.is-printing-kotiyan_&&]:rounded-sm! print:[body.is-printing-kotiyan_&]:bg-[#ffffff]! print:[body.is-printing-kotiyan_&]:overflow-hidden! print:[body.is-printing-kotiyan_&]:block! print:[body.is-printing-kotiyan_&]:[page-break-inside:avoid]! print:[body.is-printing-kotiyan_&]:break-inside-avoid! print:[body.is-printing-kotiyan_&]:box-border!">
      <div class="kotiyan-card-header text-center pb-2 [border-bottom:1px_solid_#e2e8f0] mb-2.5 print:[#view-kotiyan.active_&]:py-[4.5px]! print:[#view-kotiyan.active_&]:px-1.5! print:[#view-kotiyan.active_&]:m-0! print:[#view-kotiyan.active_&]:bg-[#eefbf2]! print:[#view-kotiyan.active_&]:[border-bottom:1.2px_solid_#166534]! print:[#view-kotiyan.active_&]:text-center! print:[#view-kotiyan.active_&]:overflow-visible! print:[body.is-printing-kotiyan_&]:py-[4.5px]! print:[body.is-printing-kotiyan_&]:px-1.5! print:[body.is-printing-kotiyan_&]:m-0! print:[body.is-printing-kotiyan_&]:bg-[#eefbf2]! print:[body.is-printing-kotiyan_&]:[border-bottom:1.2px_solid_#166534]! print:[body.is-printing-kotiyan_&]:text-center! print:[body.is-printing-kotiyan_&]:overflow-visible! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:py-[3.5px]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:px-1.25! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:overflow-visible! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:py-[3.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:px-1.25! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:overflow-visible!">
        <div class="kotiyan-wholesaler-title print:[#view-kotiyan.active_&]:py-px! print:[#view-kotiyan.active_&]:px-0.5! print:[#view-kotiyan.active_&]:m-0! print:[#view-kotiyan.active_&]:text-[17.5px]! print:[#view-kotiyan.active_&]:font-extrabold! print:[#view-kotiyan.active_&]:text-[#14532d]! print:[#view-kotiyan.active_&]:text-center! print:[#view-kotiyan.active_&]:tracking-[0.2px]! print:[#view-kotiyan.active_&]:leading-[1.45]! print:[#view-kotiyan.active_&]:whitespace-normal! print:[#view-kotiyan.active_&]:overflow-visible! print:[#view-kotiyan.active_&]:wrap-break-word! print:[body.is-printing-kotiyan_&]:py-px! print:[body.is-printing-kotiyan_&]:px-0.5! print:[body.is-printing-kotiyan_&]:m-0! print:[body.is-printing-kotiyan_&]:text-[17.5px]! print:[body.is-printing-kotiyan_&]:font-extrabold! print:[body.is-printing-kotiyan_&]:text-[#14532d]! print:[body.is-printing-kotiyan_&]:text-center! print:[body.is-printing-kotiyan_&]:tracking-[0.2px]! print:[body.is-printing-kotiyan_&]:leading-[1.45]! print:[body.is-printing-kotiyan_&]:whitespace-normal! print:[body.is-printing-kotiyan_&]:overflow-visible! print:[body.is-printing-kotiyan_&]:wrap-break-word! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:py-px! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:px-0.5! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[19px]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:leading-[1.38]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:whitespace-normal! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:overflow-visible! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:wrap-break-word! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:py-px! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:px-0.5! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[19px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:leading-[1.38]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:whitespace-normal! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:overflow-visible! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:wrap-break-word!">${escapeHtml(card.title)}</div>
      </div>
      ${tableHtml}
      ${footerHtml}
    </div>
  `;
}

export function buildSingleKotiyanCardHtml(group: KotiyanCustomerGroup): string {
  const singleMap = new Map<string, KotiyanCustomerGroup>();
  singleMap.set(group.customerId || 'single', group);
  return buildKotiyanCardsHtml(singleMap, 'A3');
}

export function renderKotiyanFinalSummaryHtml(grandTotal: number, isA3: boolean = true): string {
  return `
    <div class="kotiyan-final-summary-wrap print:[#view-kotiyan.active_&]:mt-[2mm]! print:[#view-kotiyan.active_&]:w-full! print:[#view-kotiyan.active_&]:[page-break-inside:avoid]! print:[#view-kotiyan.active_&]:break-inside-avoid! print:[#view-kotiyan.active_&]:box-border! print:[#view-kotiyan.active_&]:pt-[1.5mm]! print:[#view-kotiyan.active_&]:block! print:[body.is-printing-kotiyan_&]:mt-[2mm]! print:[body.is-printing-kotiyan_&]:w-full! print:[body.is-printing-kotiyan_&]:[page-break-inside:avoid]! print:[body.is-printing-kotiyan_&]:break-inside-avoid! print:[body.is-printing-kotiyan_&]:box-border! print:[body.is-printing-kotiyan_&]:pt-[1.5mm]! print:[body.is-printing-kotiyan_&]:block!">
      <div class="kotiyan-grand-total-card print:[#view-kotiyan.active_&]:py-2! print:[#view-kotiyan.active_&]:px-4.5! print:[#view-kotiyan.active_&]:[border:2px_solid_#14532d]! print:[#view-kotiyan.active_&&]:rounded-sm! print:[#view-kotiyan.active_&]:bg-[#14532d]! print:[#view-kotiyan.active_&]:text-[#ffffff]! print:[#view-kotiyan.active_&]:mt-1.5! print:[#view-kotiyan.active_&]:mb-1.25! print:[#view-kotiyan.active_&]:[page-break-inside:avoid]! print:[#view-kotiyan.active_&]:break-inside-avoid! print:[#view-kotiyan.active_&]:[-webkit-print-color-adjust:exact]! print:[#view-kotiyan.active_&]:[print-color-adjust:exact]! print:[#view-kotiyan.active_&]:box-border! print:[body.is-printing-kotiyan_&]:py-2! print:[body.is-printing-kotiyan_&]:px-4.5! print:[body.is-printing-kotiyan_&]:[border:2px_solid_#14532d]! print:[body.is-printing-kotiyan_&&]:rounded-sm! print:[body.is-printing-kotiyan_&]:bg-[#14532d]! print:[body.is-printing-kotiyan_&]:text-[#ffffff]! print:[body.is-printing-kotiyan_&]:mt-1.5! print:[body.is-printing-kotiyan_&]:mb-1.25! print:[body.is-printing-kotiyan_&]:[page-break-inside:avoid]! print:[body.is-printing-kotiyan_&]:break-inside-avoid! print:[body.is-printing-kotiyan_&]:[-webkit-print-color-adjust:exact]! print:[body.is-printing-kotiyan_&]:[print-color-adjust:exact]! print:[body.is-printing-kotiyan_&]:box-border!">
        <div class="grand-total-row print:[#view-kotiyan.active_&]:flex! print:[#view-kotiyan.active_&]:justify-between! print:[#view-kotiyan.active_&]:items-center! print:[#view-kotiyan.active_&]:w-full! print:[body.is-printing-kotiyan_&]:flex! print:[body.is-printing-kotiyan_&]:justify-between! print:[body.is-printing-kotiyan_&]:items-center! print:[body.is-printing-kotiyan_&]:w-full!">
          <span class="grand-total-label print:[#view-kotiyan.active_&]:text-[21px]! print:[#view-kotiyan.active_&]:font-extrabold! print:[#view-kotiyan.active_&]:text-[#ffffff]! print:[body.is-printing-kotiyan_&]:text-[21px]! print:[body.is-printing-kotiyan_&]:font-extrabold! print:[body.is-printing-kotiyan_&]:text-[#ffffff]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[19.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[19.5px]! print:text-[13.4px]! print:text-[#ffffff]! print:font-black! print:whitespace-nowrap!">সর্বমোট টাকা:</span>
          <span class="grand-total-val print:[#view-kotiyan.active_&]:text-[32px]! print:[#view-kotiyan.active_&]:font-extrabold! print:[#view-kotiyan.active_&]:text-[#ffffff]! print:[body.is-printing-kotiyan_&]:text-[32px]! print:[body.is-printing-kotiyan_&]:font-extrabold! print:[body.is-printing-kotiyan_&]:text-[#ffffff]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[27.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[27.5px]! print:text-[16.8px]! print:text-[#ffffff]! print:font-black! print:whitespace-nowrap!">${formatPrintNumberBengali(grandTotal)}</span>
        </div>
      </div>
      <div class="kotiyan-signatures print:[#view-kotiyan.active_&]:flex! print:[#view-kotiyan.active_&]:justify-between! print:[#view-kotiyan.active_&]:items-end! print:[#view-kotiyan.active_&]:mt-3! print:[#view-kotiyan.active_&]:pt-0.5! print:[#view-kotiyan.active_&]:[page-break-inside:avoid]! print:[#view-kotiyan.active_&]:break-inside-avoid! print:[body.is-printing-kotiyan_&]:flex! print:[body.is-printing-kotiyan_&]:justify-between! print:[body.is-printing-kotiyan_&]:items-end! print:[body.is-printing-kotiyan_&]:mt-3! print:[body.is-printing-kotiyan_&]:pt-0.5! print:[body.is-printing-kotiyan_&]:[page-break-inside:avoid]! print:[body.is-printing-kotiyan_&]:break-inside-avoid!">
        <div class="kotiyan-sig-box print:[#view-kotiyan.active_&]:text-center! print:[#view-kotiyan.active_&]:w-[36%]! print:[body.is-printing-kotiyan_&]:text-center! print:[body.is-printing-kotiyan_&]:w-[36%]!">
          <div class="kotiyan-sig-line print:[#view-kotiyan.active_&]:mx-auto! print:[#view-kotiyan.active_&]:[border-top:1.5px_dashed_#166534]! print:[#view-kotiyan.active_&]:mb-1! print:[#view-kotiyan.active_&]:w-47.5! print:[body.is-printing-kotiyan_&]:mx-auto! print:[body.is-printing-kotiyan_&]:[border-top:1.5px_dashed_#166534]! print:[body.is-printing-kotiyan_&]:mb-1! print:[body.is-printing-kotiyan_&]:w-47.5!"></div>
          <div class="kotiyan-sig-label print:[#view-kotiyan.active_&]:text-[15px]! print:[#view-kotiyan.active_&]:font-bold! print:[#view-kotiyan.active_&]:text-[#166534]! print:[body.is-printing-kotiyan_&]:text-[15px]! print:[body.is-printing-kotiyan_&]:font-bold! print:[body.is-printing-kotiyan_&]:text-[#166534]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[14.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[14.5px]!">যাচাইকারী স্বাক্ষর</div>
        </div>
        <div class="kotiyan-sig-box print:[#view-kotiyan.active_&]:text-center! print:[#view-kotiyan.active_&]:w-[36%]! print:[body.is-printing-kotiyan_&]:text-center! print:[body.is-printing-kotiyan_&]:w-[36%]!">
          <div class="kotiyan-sig-line print:[#view-kotiyan.active_&]:mx-auto! print:[#view-kotiyan.active_&]:[border-top:1.5px_dashed_#166534]! print:[#view-kotiyan.active_&]:mb-1! print:[#view-kotiyan.active_&]:w-47.5! print:[body.is-printing-kotiyan_&]:mx-auto! print:[body.is-printing-kotiyan_&]:[border-top:1.5px_dashed_#166534]! print:[body.is-printing-kotiyan_&]:mb-1! print:[body.is-printing-kotiyan_&]:w-47.5!"></div>
          <div class="kotiyan-sig-label print:[#view-kotiyan.active_&]:text-[15px]! print:[#view-kotiyan.active_&]:font-bold! print:[#view-kotiyan.active_&]:text-[#166534]! print:[body.is-printing-kotiyan_&]:text-[15px]! print:[body.is-printing-kotiyan_&]:font-bold! print:[body.is-printing-kotiyan_&]:text-[#166534]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[14.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[14.5px]!">আড়তদার স্বাক্ষর</div>
        </div>
      </div>
    </div>
  `;
}

export interface KotiyanHeaderProfileMeta {
  bismillahText?: string;
  marka?: string;
  address?: string;
  founder?: string;
}

export function renderKotiyanMainHeaderHtml(
  aratName: string,
  rawOwnerName: string,
  mobileText: string,
  formattedDate: string,
  formattedTime: string,
  paperSize: KotiyanPaperSize,
  pageLabel: string = '',
  selectedDates?: string[],
  profileMeta?: KotiyanHeaderProfileMeta
): string {
  const sortedDates =
    selectedDates && selectedDates.length > 0 ? Array.from(new Set(selectedDates)).sort() : [];
  const isMultiDay = sortedDates.length > 1;
  const displayDateText = isMultiDay
    ? `${formatKotiyanDateWithDash(sortedDates[0])} থেকে ${formatKotiyanDateWithDash(sortedDates[sortedDates.length - 1])}`
    : toDisplayDate(formattedDate, true) || formattedDate;
  const weekdayName = isMultiDay
    ? `${toBengaliNumber(sortedDates.length)} দিন`
    : getBengaliWeekdayName(formattedDate);

  const dateListBoxHtml = isMultiDay
    ? `
        <div class="kotiyan-date-list-box print:mt-0.75! print:pt-0.75! print:[border-top:1px_dashed_#86efac]! print:flex! print:flex-wrap! print:justify-center! print:items-center! print:gap-y-0.75! print:gap-x-2! print:text-[11.5px]! print:leading-[1.3]!">
          <span class="kotiyan-date-list-title print:font-extrabold! print:text-[#14532d]!">কোটিয়ানের তারিখসমূহ:</span>
          <span class="kotiyan-date-list-items print:inline-flex! print:flex-wrap! print:justify-center! print:items-center! print:gap-y-0.75! print:gap-x-1.5!">
            ${sortedDates
              .map((dk) => {
                const wd = getBengaliWeekdayName(dk);
                const dt = formatKotiyanDateWithDash(dk);
                return `<span class="kotiyan-date-list-item print:py-0! print:px-1.25! print:font-bold! print:text-[#0f172a]! print:bg-[#dcfce7]! print:[border:1px_solid_#86efac]! print:[&&]:rounded-[3px]! print:whitespace-nowrap! print:[-webkit-print-color-adjust:exact]! print:[print-color-adjust:exact]!">${escapeHtml(wd ? `${wd}, ${dt}` : dt)}</span>`;
              })
              .join('')}
          </span>
        </div>
      `
    : '';

  let badgeText = isMultiDay
    ? `তারিখ-ভিত্তিক খতিয়ান (${toBengaliNumber(sortedDates.length)} দিন)`
    : 'দৈনিক খতিয়ান';
  if (currentKotiyanKachiFilter && currentKotiyanKachiFilter.length > 0) {
    const selectedNames = currentKotiyanKachiFilter
      .map((id) => storageService.findKachiById(id))
      .filter((k): k is Kachi => Boolean(k && !k.isVoided && (!authService.isAuthenticated() || storageService.canAccessKachiForCurrentUser(k))))
      .map((k) => (k.name || '').trim())
      .filter((n) => Boolean(n));
    if (selectedNames.length === 1) {
      badgeText = `কাঁচি খতিয়ান: ${selectedNames[0]}`;
    } else if (selectedNames.length > 1) {
      const preview = selectedNames.slice(0, 3).join(', ') + (selectedNames.length > 3 ? ` +${toBengaliNumber(selectedNames.length - 3)}টি` : '');
      badgeText = `কাঁচি খতিয়ান (${toBengaliNumber(selectedNames.length)}টি): ${preview}`;
    } else {
      badgeText = `কাঁচি খতিয়ান (${toBengaliNumber(currentKotiyanKachiFilter.length)}টি কাঁচি)`;
    }
  }

  const fallbackProfile = storageService.getBusinessProfile();
  const bismillahText = (
    profileMeta?.bismillahText !== undefined ? profileMeta.bismillahText : (fallbackProfile.bismillahText || '')
  ).trim();
  const cleanOwner = (rawOwnerName || '').trim().replace(/^প্রোঃ\s*/, '');
  const cleanMarka = (
    profileMeta?.marka !== undefined ? profileMeta.marka : (fallbackProfile.marka || '')
  ).trim().replace(/^মার্কায়?\s*[- :]\s*/, '');
  const rawAddress = (
    profileMeta?.address !== undefined ? profileMeta.address : (fallbackProfile.address || '')
  ).trim();
  const cleanAddress = rawAddress
    ? rawAddress.replace(/^ঠিকানা\s*[- :]\s*/, '').replace(/এক\s*কিলমিটার/g, 'এক কিলোমিটার')
    : '';
  const cleanFounder = (
    profileMeta?.founder !== undefined ? profileMeta.founder : (fallbackProfile.founder || '')
  ).trim().replace(/^প্রতিষ্ঠাতা\s*[:ঃ]?\s*/, '');
  const cleanMobile = (mobileText || '').trim();
  const founderMobileParts: string[] = [];
  if (cleanFounder) founderMobileParts.push(`প্রতিষ্ঠাতা: ${escapeHtml(cleanFounder)}`);
  if (cleanMobile) founderMobileParts.push(`মোবাইল: ${escapeHtml(toBengaliNumber(cleanMobile))}`);

  return `
    <div class="kotiyan-print-header print:[#view-kotiyan.active_&]:w-full! print:[#view-kotiyan.active_&]:max-w-full! print:[#view-kotiyan.active_&]:box-border! print:[#view-kotiyan.active_&]:text-center! print:[#view-kotiyan.active_&]:[border-bottom:2px_solid_#166534]! print:[#view-kotiyan.active_&]:pb-0.75! print:[#view-kotiyan.active_&]:mb-[1.5mm]! print:[#view-kotiyan.active_&]:[page-break-inside:avoid]! print:[#view-kotiyan.active_&]:break-inside-avoid! print:[#view-kotiyan.active_&]:[page-break-after:avoid]! print:[#view-kotiyan.active_&]:break-after-avoid! print:[#view-kotiyan.active_&]:relative! print:[#view-kotiyan.active_&]:z-1! print:[#view-kotiyan.active_&]:block! print:[#view-kotiyan.active_&]:clear-both! print:[body.is-printing-kotiyan_&]:w-full! print:[body.is-printing-kotiyan_&]:max-w-full! print:[body.is-printing-kotiyan_&]:box-border! print:[body.is-printing-kotiyan_&]:text-center! print:[body.is-printing-kotiyan_&]:[border-bottom:2px_solid_#166534]! print:[body.is-printing-kotiyan_&]:pb-0.75! print:[body.is-printing-kotiyan_&]:mb-[1.5mm]! print:[body.is-printing-kotiyan_&]:[page-break-inside:avoid]! print:[body.is-printing-kotiyan_&]:break-inside-avoid! print:[body.is-printing-kotiyan_&]:[page-break-after:avoid]! print:[body.is-printing-kotiyan_&]:break-after-avoid! print:[body.is-printing-kotiyan_&]:relative! print:[body.is-printing-kotiyan_&]:z-1! print:[body.is-printing-kotiyan_&]:block! print:[body.is-printing-kotiyan_&]:clear-both! print:w-full! print:max-w-full! print:box-border! print:text-center! print:[border-bottom:2px_solid_#166534]! print:pb-0.75! print:mb-[1.5mm]! print:[page-break-inside:avoid]! print:break-inside-avoid! print:[page-break-after:avoid]! print:break-after-avoid! print:relative! print:z-1! print:block! print:clear-both!">
      ${bismillahText ? `<div class="kotiyan-print-bismillah print:text-[13px]! print:font-bold! print:text-[#166534]! print:mb-0.5! print:tracking-[0.3px]! print:text-center! print:w-full! print:whitespace-nowrap! print:block! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[13px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[13px]!">${escapeHtml(bismillahText)}</div>` : ''}
      <div class="kotiyan-print-brand-title print:my-0.5! print:mx-0! print:gap-2.5! print:flex! print:items-center! print:justify-center! print:w-full! print:text-center!">
        ${PAN_LEAF_HEADER_LOGO_SVG}
        <span class="kotiyan-print-title-text print:text-[24px]! print:font-extrabold! print:text-[#14532d]! print:leading-[1.15]! print:whitespace-nowrap! print:inline-block! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[25.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[25.5px]!">${escapeHtml(aratName)}</span>
        ${PAN_LEAF_HEADER_LOGO_SVG}
      </div>
      ${cleanOwner ? `<div class="kotiyan-print-owner-title print:my-0.5! print:text-center! print:text-[13.5px]! print:font-bold! print:text-[#15803d]! print:w-full! print:whitespace-nowrap! print:block! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[14px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[14px]!" style="text-align: center; font-size: 13.5px; font-weight: 700; color: #15803d; margin-top: 1px; margin-bottom: 1px;">প্রোঃ ${escapeHtml(cleanOwner)}</div>` : ''}
      ${cleanMarka ? `<div class="kotiyan-print-meta-line" style="text-align: center; font-size: 11.5px; color: #166534; font-weight: 600; margin: 1px 0;">মার্কা - ${escapeHtml(cleanMarka)}</div>` : ''}
      ${cleanAddress ? `<div class="kotiyan-print-meta-line" style="text-align: center; font-size: 11px; color: #334155; font-weight: 500; margin: 1px 0;">ঠিকানা - ${escapeHtml(cleanAddress)}</div>` : ''}
      ${founderMobileParts.length > 0 ? `<div class="kotiyan-print-meta-line" style="text-align: center; font-size: 11.5px; color: #15803d; font-weight: 600; margin: 1px 0;">${founderMobileParts.join(' • ')}</div>` : ''}
      <div class="kotiyan-print-badge-wrap print:mx-0! print:flex! print:items-center! print:justify-center! print:mt-0.75! print:mb-1.25! print:w-full!" style="margin-top: 2px;">
        <span class="kotiyan-print-badge print:py-0.75! print:px-4.5! print:inline-block! print:rounded-sm! print:text-[14px]! print:font-extrabold! print:bg-[#14532d]! print:text-[#ffffff]! print:tracking-[0.4px]! print:whitespace-nowrap! print:[-webkit-print-color-adjust:exact]! print:[print-color-adjust:exact]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[14px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[14px]!">${escapeHtml(badgeText)}</span>
      </div>
      <div class="kotiyan-print-info-box print:py-1.25! print:px-3! print:block! print:w-full! print:box-border! print:bg-[#f0fdf4]! print:[border:1px_solid_#86efac]! print:[&&]:rounded-sm! print:text-[13px]! print:mt-0.75! print:[-webkit-print-color-adjust:exact]! print:[print-color-adjust:exact]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[13px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[13px]!">
        <div class="kotiyan-print-info-row print:flex! print:justify-between! print:items-center! print:w-full! print:box-border!">
          <div class="kotiyan-print-info-cell print:gap-1! print:whitespace-nowrap! print:text-[13px]! print:inline-flex! print:items-baseline! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[13px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[13px]!"><span class="info-lbl print:[.kotiyan-print-info-cell-date_&]:text-[14.5px]! print:[.kotiyan-print-info-cell-date_&]:font-bold! print:[.kotiyan-print-info-cell-date_&]:text-[#166534]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_.kotiyan-print-info-cell-date_&]:text-[15.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_.kotiyan-print-info-cell-date_&]:text-[15.5px]! print:text-[#166534]! print:font-extrabold! print:whitespace-nowrap!">সাইজ:</span> <span class="info-val print:text-[#0f172a]! print:font-extrabold! print:whitespace-nowrap!">দৈনিক খতিয়ান (${paperSize === 'A3' ? 'A3 সাইজ' : 'A4 সাইজ'})${pageLabel}</span></div>
          <div class="kotiyan-print-info-cell kotiyan-print-info-cell-date print:gap-1.25! print:whitespace-nowrap! print:text-[13px]! print:inline-flex! print:items-center! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[13px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[13px]!"><span class="info-lbl print:[.kotiyan-print-info-cell-date_&]:text-[14.5px]! print:[.kotiyan-print-info-cell-date_&]:font-bold! print:[.kotiyan-print-info-cell-date_&]:text-[#166534]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_.kotiyan-print-info-cell-date_&]:text-[15.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_.kotiyan-print-info-cell-date_&]:text-[15.5px]! print:text-[#166534]! print:font-extrabold! print:whitespace-nowrap!">তারিখ:</span> <span class="info-val info-date-val print:text-[#0f172a]! print:font-extrabold! print:whitespace-nowrap! print:[.kotiyan-print-info-cell-date_&]:text-[17.5px]! print:[.kotiyan-print-info-cell-date_&]:font-extrabold! print:[.kotiyan-print-info-cell-date_&]:text-[#0f172a]! print:[.kotiyan-print-info-cell-date_&]:tracking-[0.25px]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_.kotiyan-print-info-cell-date_&]:text-[18.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_.kotiyan-print-info-cell-date_&]:text-[18.5px]!">${escapeHtml(displayDateText)}</span>${weekdayName ? ` <span class="info-weekday-val print:[.kotiyan-print-info-cell-date_&]:py-0! print:[.kotiyan-print-info-cell-date_&]:px-1.75! print:[.kotiyan-print-info-cell-date_&]:text-[15.5px]! print:[.kotiyan-print-info-cell-date_&]:font-extrabold! print:[.kotiyan-print-info-cell-date_&]:text-[#14532d]! print:[.kotiyan-print-info-cell-date_&]:bg-[#dcfce7]! print:[.kotiyan-print-info-cell-date_&]:[border:1px_solid_#86efac]! print:[.kotiyan-print-info-cell-date_&&]:rounded-[3px]! print:[.kotiyan-print-info-cell-date_&]:leading-tight! print:[.kotiyan-print-info-cell-date_&]:[-webkit-print-color-adjust:exact]! print:[.kotiyan-print-info-cell-date_&]:[print-color-adjust:exact]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_.kotiyan-print-info-cell-date_&]:text-[16.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_.kotiyan-print-info-cell-date_&]:text-[16.5px]!">${escapeHtml(weekdayName)}</span>` : ''}</div>
          <div class="kotiyan-print-info-cell print:gap-1! print:whitespace-nowrap! print:text-[13px]! print:inline-flex! print:items-baseline! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[13px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[13px]!"><span class="info-lbl print:[.kotiyan-print-info-cell-date_&]:text-[14.5px]! print:[.kotiyan-print-info-cell-date_&]:font-bold! print:[.kotiyan-print-info-cell-date_&]:text-[#166534]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_.kotiyan-print-info-cell-date_&]:text-[15.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_.kotiyan-print-info-cell-date_&]:text-[15.5px]! print:text-[#166534]! print:font-extrabold! print:whitespace-nowrap!">সময়:</span> <span class="info-val print:text-[#0f172a]! print:font-extrabold! print:whitespace-nowrap!">${formattedTime}</span></div>
        </div>
        ${dateListBoxHtml}
      </div>
    </div>
  `;
}

export function renderKotiyanCompactHeaderHtml(
  aratName: string,
  formattedDate: string,
  pageIdx: number,
  totalPages: number,
  selectedDates?: string[]
): string {
  const sortedDates =
    selectedDates && selectedDates.length > 0 ? Array.from(new Set(selectedDates)).sort() : [];
  const isMultiDay = sortedDates.length > 1;
  const displayDateText = isMultiDay
    ? `${formatKotiyanDateWithDash(sortedDates[0])} – ${formatKotiyanDateWithDash(sortedDates[sortedDates.length - 1])}`
    : toDisplayDate(formattedDate, true) || formattedDate;
  const weekdayName = isMultiDay
    ? `${toBengaliNumber(sortedDates.length)} দিন`
    : getBengaliWeekdayName(formattedDate);

  return `
    <div class="kotiyan-print-header-compact print:[#view-kotiyan.active_&]:py-[2.5px]! print:[#view-kotiyan.active_&]:px-2! print:[#view-kotiyan.active_&]:flex! print:[#view-kotiyan.active_&]:justify-between! print:[#view-kotiyan.active_&]:items-center! print:[#view-kotiyan.active_&]:bg-[#f0fdf4]! print:[#view-kotiyan.active_&]:[border:1px_solid_#86efac]! print:[#view-kotiyan.active_&&]:rounded-sm! print:[#view-kotiyan.active_&]:mb-[1.5mm]! print:[#view-kotiyan.active_&]:box-border! print:[#view-kotiyan.active_&]:leading-[1.2]! print:[body.is-printing-kotiyan_&]:py-[2.5px]! print:[body.is-printing-kotiyan_&]:px-2! print:[body.is-printing-kotiyan_&]:flex! print:[body.is-printing-kotiyan_&]:justify-between! print:[body.is-printing-kotiyan_&]:items-center! print:[body.is-printing-kotiyan_&]:bg-[#f0fdf4]! print:[body.is-printing-kotiyan_&]:[border:1px_solid_#86efac]! print:[body.is-printing-kotiyan_&&]:rounded-sm! print:[body.is-printing-kotiyan_&]:mb-[1.5mm]! print:[body.is-printing-kotiyan_&]:box-border! print:[body.is-printing-kotiyan_&]:leading-[1.2]!">
      <div class="compact-brand">
        ${PAN_LEAF_HEADER_LOGO_SVG}
        <span class="compact-arat-title print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[14.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[14.5px]!">${escapeHtml(aratName)}</span>
        <span class="compact-badge print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[12px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[12px]!">${isMultiDay ? 'তারিখ-ভিত্তিক খতিয়ান (চলমান)' : 'দৈনিক খতিয়ান (চলমান)'}</span>
      </div>
      <div class="compact-info print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[13px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[13px]!">
        <span class="compact-date-wrap print:gap-1.25! print:inline-flex! print:items-center!">তারিখ: <strong class="compact-date-val print:text-[14px]! print:font-extrabold! print:text-[#0f172a]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[15px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[15px]!">${escapeHtml(displayDateText)}</strong>${weekdayName ? ` <span class="compact-weekday-val print:py-0! print:px-1.25! print:text-[13px]! print:font-extrabold! print:text-[#14532d]! print:bg-[#dcfce7]! print:[border:1px_solid_#86efac]! print:[&&]:rounded-[3px]! print:leading-[1.2]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_&]:text-[14px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_&]:text-[14px]!">${escapeHtml(weekdayName)}</span>` : ''}</span>
        <span class="compact-page-no">পৃষ্ঠা: ${toBengaliNumber(pageIdx + 1)}/${toBengaliNumber(totalPages)}</span>
      </div>
    </div>
  `;
}

interface WholesalerPackState {
  customerId: string;
  customerCode?: string;
  customerName: string;
  transactions: KotiyanTransaction[];
  totalAmount: number;
  remainingStartIndex: number;
}

export interface KotiyanTrackData {
  cards: KotiyanPrintCardItem[];
  usedHeight: number;
}

export interface KotiyanPageData {
  pageIdx: number;
  tracks: KotiyanTrackData[];
  isLastPage: boolean;
}

const CARD_OVERHEAD_FINAL = 3.5;
const CARD_OVERHEAD_CONT = 3.0;

function getMaxChunkRows(paperSize: KotiyanPaperSize, trackCapacity: number): number {
  const maxByCap = Math.max(1, Math.floor(trackCapacity - CARD_OVERHEAD_FINAL));
  if (paperSize === 'A4') {
    return Math.min(39, maxByCap);
  }
  return Math.min(50, maxByCap);
}

function packOnePageTracks(
  wholesalers: WholesalerPackState[],
  numTracks: number,
  trackCapacity: number,
  paperSize: KotiyanPaperSize = 'A3'
): { tracks: KotiyanTrackData[]; allDone: boolean } {
  const tracks: KotiyanTrackData[] = Array.from({ length: numTracks }, () => ({
    cards: [],
    usedHeight: 0,
  }));

  const minTrackForWholesaler = new Map<string, number>();
  const maxCardRows = Math.max(
    1,
    Math.min(
      getMaxChunkRows(paperSize, trackCapacity),
      Math.floor(trackCapacity - CARD_OVERHEAD_FINAL)
    )
  );

  let firstBlockedIdx = wholesalers.length;
  let stopPagePacking = false;
  for (let wIdx = 0; wIdx < wholesalers.length; wIdx++) {
    const ws = wholesalers[wIdx];
    if (ws.remainingStartIndex >= ws.transactions.length) continue;

    while (ws.remainingStartIndex < ws.transactions.length) {
      const rowsRemaining = ws.transactions.length - ws.remainingStartIndex;
      const isFirstChunk = ws.remainingStartIndex === 0;

      const needsSplit = rowsRemaining > maxCardRows;
      const chunkRows = needsSplit ? maxCardRows : rowsRemaining;
      const hasSubtotal = !needsSplit;
      const overhead = hasSubtotal ? CARD_OVERHEAD_FINAL : CARD_OVERHEAD_CONT;
      const costNeeded = chunkRows + overhead;

      const codeTag = ws.customerCode ? ` (কোড: ${toBengaliNumber(formatCustomerCode(ws.customerCode))})` : '';
      const baseTitle = `${ws.customerName}${codeTag}`;
      const title = isFirstChunk ? baseTitle : `${baseTitle} (চলমান)`;
      const startSerial = ws.remainingStartIndex + 1;

      // Preserve left-to-right order for continuation chunks of the same wholesaler,
      // while allowing intact cards to utilize any remaining bottom space in earlier columns on the same page.
      const wsKey = `${wIdx}:${ws.customerId}`;
      const startTrackIdx = minTrackForWholesaler.get(wsKey) ?? 0;

      let placed = false;
      for (let tIdx = startTrackIdx; tIdx < numTracks; tIdx++) {
        const availableSpace = trackCapacity - tracks[tIdx].usedHeight;
        if (costNeeded <= availableSpace + 0.0001) {
          const chunk = ws.transactions.slice(ws.remainingStartIndex, ws.remainingStartIndex + chunkRows);
          tracks[tIdx].cards.push({
            title,
            transactions: chunk,
            startSerial,
            hasSubtotal,
            totalAmount: ws.totalAmount,
            isContinuation: !hasSubtotal,
            cost: costNeeded,
          });
          tracks[tIdx].usedHeight += costNeeded;
          ws.remainingStartIndex += chunkRows;
          minTrackForWholesaler.set(wsKey, tIdx);
          placed = true;
          break;
        }
      }

      if (!placed) {
        firstBlockedIdx = wIdx;
        stopPagePacking = true;
        break;
      }
    }

    if (stopPagePacking) {
      break;
    }
  }

  // Bottom-gap utilization pass for intact non-blocked wholesaler cards
  if (stopPagePacking && firstBlockedIdx + 1 < wholesalers.length) {
    const minCardCost = 1 + CARD_OVERHEAD_FINAL;
    const maxRemainingGap = Math.max(...tracks.map((t) => trackCapacity - t.usedHeight));
    if (maxRemainingGap >= minCardCost) {
      for (let bIdx = firstBlockedIdx + 1; bIdx < wholesalers.length; bIdx++) {
        const ws = wholesalers[bIdx];
        if (ws.remainingStartIndex !== 0) continue;
        const rowsCount = ws.transactions.length;
        if (rowsCount === 0 || rowsCount > maxCardRows) continue;

        const costNeeded = rowsCount + CARD_OVERHEAD_FINAL;
        let chosenTrack = -1;
        for (let tIdx = 0; tIdx < numTracks; tIdx++) {
          const availableSpace = trackCapacity - tracks[tIdx].usedHeight;
          if (costNeeded <= availableSpace + 0.0001) {
            chosenTrack = tIdx;
            break;
          }
        }
        if (chosenTrack !== -1) {
          const codeTag = ws.customerCode ? ` (কোড: ${toBengaliNumber(formatCustomerCode(ws.customerCode))})` : '';
          tracks[chosenTrack].cards.push({
            title: `${ws.customerName}${codeTag}`,
            transactions: ws.transactions.slice(0, rowsCount),
            startSerial: 1,
            hasSubtotal: true,
            totalAmount: ws.totalAmount,
            isContinuation: false,
            cost: costNeeded,
          });
          tracks[chosenTrack].usedHeight += costNeeded;
          ws.remainingStartIndex = rowsCount;

          if (Math.max(...tracks.map((t) => trackCapacity - t.usedHeight)) < minCardCost) {
            break;
          }
        }
      }
    }
  }

  const allDone = wholesalers.every((w) => w.remainingStartIndex >= w.transactions.length);
  return { tracks, allDone };
}

export function packKotiyanPages(
  customerMap: Map<string, KotiyanCustomerGroup>,
  paperSize: KotiyanPaperSize = 'A3'
): KotiyanPageData[] {
  const normalizedSize: KotiyanPaperSize = paperSize === 'A4' ? 'A4' : 'A3';
  const numTracks = normalizedSize === 'A3' ? 3 : 2;
  // Exact original calibrated capacities (A3: 410mm usable; A4: 287mm usable)
  // preserving identical items-per-page & page counts (e.g., 6-page A3 accounts stay 6 pages):
  // A3: Page 0 w/ footer: 49.0 | Page 0 multi: 53.5 | Middle: 60.0 | Last multi w/ footer: 54.5
  // A4: Page 0 w/ footer: 38.0 | Page 0 multi: 42.0 | Middle: 47.0 | Last multi w/ footer: 43.5
  const CAP_SINGLE_PAGE = normalizedSize === 'A3' ? 49.0 : 38.0;
  const CAP_PAGE_0_MULTI = normalizedSize === 'A3' ? 53.5 : 42.0;
  const CAP_MIDDLE_PAGE = normalizedSize === 'A3' ? 60.0 : 47.0;
  const CAP_LAST_PAGE_MULTI = normalizedSize === 'A3' ? 54.5 : 43.5;

  const initialWholesalers: WholesalerPackState[] = Array.from(customerMap.values()).map((g) => ({
    customerId: g.customerId || g.customerName,
    customerCode: g.customerCode || '',
    customerName: g.customerName,
    transactions: g.transactions,
    totalAmount: g.totalAmount,
    remainingStartIndex: 0,
  }));

  if (initialWholesalers.length === 0) {
    return [];
  }

  // First, check if all wholesalers fit into a SINGLE page (with footer)
  const trySingle = initialWholesalers.map((w) => ({ ...w }));
  const { tracks: singleTracks, allDone: singleAllDone } = packOnePageTracks(
    trySingle,
    numTracks,
    CAP_SINGLE_PAGE,
    normalizedSize
  );
  if (singleAllDone) {
    return [{ pageIdx: 0, tracks: singleTracks, isLastPage: true }];
  }

  // Multi-page document
  const pages: KotiyanPageData[] = [];
  const activeWholesalers = initialWholesalers.map((w) => ({ ...w }));
  let pageIdx = 0;
  const MAX_PAGES = 50;

  while (activeWholesalers.some((w) => w.remainingStartIndex < w.transactions.length) && pageIdx < MAX_PAGES) {
    const isFirstPage = pageIdx === 0;
    const lastPageCap = isFirstPage ? CAP_SINGLE_PAGE : CAP_LAST_PAGE_MULTI;

    // Check if remaining items fit on this page as the LAST page (with footer)
    const tryLastClone = activeWholesalers.map((w) => ({ ...w }));
    const { allDone: lastDone } = packOnePageTracks(
      tryLastClone,
      numTracks,
      lastPageCap,
      normalizedSize
    );
    if (lastDone) {
      const { tracks: packedLast } = packOnePageTracks(
        activeWholesalers,
        numTracks,
        lastPageCap,
        normalizedSize
      );
      pages.push({ pageIdx, tracks: packedLast, isLastPage: true });
      break;
    }

    // Otherwise, this page is an earlier/middle page (without main footer).
    const cap = isFirstPage ? CAP_PAGE_0_MULTI : CAP_MIDDLE_PAGE;
    const { tracks: packedMiddle, allDone: middleAllDone } = packOnePageTracks(
      activeWholesalers,
      numTracks,
      cap,
      normalizedSize
    );

    const totalCardsInMiddle = packedMiddle.reduce((acc, t) => acc + t.cards.length, 0);
    if (middleAllDone && totalCardsInMiddle >= 2) {
      // Reserve space for the final summary footer by moving only the trailing card
      // onto the final page instead of overflowing the current page.
      let poppedCard: KotiyanPrintCardItem | undefined;
      for (let tIdx = packedMiddle.length - 1; tIdx >= 0; tIdx--) {
        if (packedMiddle[tIdx].cards.length > 0) {
          poppedCard = packedMiddle[tIdx].cards.pop();
          if (poppedCard) {
            packedMiddle[tIdx].usedHeight = Math.max(0, packedMiddle[tIdx].usedHeight - poppedCard.cost);
          }
          break;
        }
      }
      pages.push({ pageIdx, tracks: packedMiddle, isLastPage: false });
      if (poppedCard) {
        const finalTracks: KotiyanTrackData[] = Array.from({ length: numTracks }, () => ({
          cards: [],
          usedHeight: 0,
        }));
        finalTracks[0].cards.push(poppedCard);
        finalTracks[0].usedHeight = poppedCard.cost;
        pages.push({ pageIdx: pageIdx + 1, tracks: finalTracks, isLastPage: true });
      }
      break;
    }

    if (totalCardsInMiddle === 0) {
      break;
    }
    pages.push({ pageIdx, tracks: packedMiddle, isLastPage: false });
    pageIdx++;
  }

  // Filter out any defensive empty pages and normalize sequential indices
  const nonEmptyPages = pages.filter((p) => p.tracks.some((t) => t.cards.length > 0));
  for (let i = 0; i < nonEmptyPages.length; i++) {
    nonEmptyPages[i].pageIdx = i;
    nonEmptyPages[i].isLastPage = i === nonEmptyPages.length - 1;
  }

  return nonEmptyPages;
}

export interface KotiyanPrintDocumentParams {
  customerMap: Map<string, KotiyanCustomerGroup>;
  grandTotal: number;
  formattedDate: string;
  formattedTime?: string;
  paperSize?: KotiyanPaperSize;
  bismillahText?: string;
  aratName?: string;
  rawOwnerName?: string;
  marka?: string;
  address?: string;
  founder?: string;
  mobileText?: string;
  selectedDates?: string[];
}

export function renderKotiyanPrintSheetsHtml(params: KotiyanPrintDocumentParams): string {
  const defaultProfile = storageService.getBusinessProfile();
  const {
    customerMap,
    grandTotal,
    formattedDate,
    formattedTime = getFormattedBengaliTime(),
    paperSize = 'A3',
    bismillahText = defaultProfile.bismillahText || '',
    aratName = defaultProfile.aratName || '',
    rawOwnerName = defaultProfile.ownerName || '',
    marka = defaultProfile.marka || '',
    address = defaultProfile.address || '',
    founder = defaultProfile.founder || '',
    mobileText = defaultProfile.phone || '',
    selectedDates,
  } = params;

  const profileMeta: KotiyanHeaderProfileMeta = {
    bismillahText,
    marka,
    address,
    founder,
  };

  const normalizedSize: KotiyanPaperSize = paperSize === 'A4' ? 'A4' : 'A3';

  if (customerMap.size === 0) {
    return `
      <div class="kotiyan-print-sheet is-last-sheet page-0 print:[#view-kotiyan.active_&]:p-0! print:[#view-kotiyan.active_&]:my-0! print:[#view-kotiyan.active_&]:mx-auto! print:[#view-kotiyan.active_&]:box-border! print:[#view-kotiyan.active_&]:w-full! print:[#view-kotiyan.active_&]:max-w-[287mm]! print:[#view-kotiyan.active_&]:min-h-0! print:[#view-kotiyan.active_&]:h-auto! print:[#view-kotiyan.active_&]:max-h-none! print:[#view-kotiyan.active_&]:block! print:[#view-kotiyan.active_&]:leading-tight! print:[#view-kotiyan.active_&]:zoom-(--kotiyan-sheet-zoom,1)! print:[#view-kotiyan.active_&]:[page-break-before:auto]! print:[#view-kotiyan.active_&]:break-before-auto! print:[#view-kotiyan.active_&]:[page-break-inside:auto]! print:[#view-kotiyan.active_&]:break-inside-auto! print:[#view-kotiyan.active_&]:relative! print:[body.is-printing-kotiyan_&]:p-0! print:[body.is-printing-kotiyan_&]:my-0! print:[body.is-printing-kotiyan_&]:mx-auto! print:[body.is-printing-kotiyan_&]:box-border! print:[body.is-printing-kotiyan_&]:w-full! print:[body.is-printing-kotiyan_&]:max-w-[287mm]! print:[body.is-printing-kotiyan_&]:min-h-0! print:[body.is-printing-kotiyan_&]:h-auto! print:[body.is-printing-kotiyan_&]:max-h-none! print:[body.is-printing-kotiyan_&]:block! print:[body.is-printing-kotiyan_&]:leading-tight! print:[body.is-printing-kotiyan_&]:zoom-(--kotiyan-sheet-zoom,1)! print:[body.is-printing-kotiyan_&]:[page-break-before:auto]! print:[body.is-printing-kotiyan_&]:break-before-auto! print:[body.is-printing-kotiyan_&]:[page-break-inside:auto]! print:[body.is-printing-kotiyan_&]:break-inside-auto! print:[body.is-printing-kotiyan_&]:relative! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a4_&]:max-w-[200mm]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a4_&]:max-w-[200mm]! print:[#view-kotiyan.active_&:not(.is-last-sheet):not(:last-child)]:min-h-0! print:[#view-kotiyan.active_&:not(.is-last-sheet):not(:last-child)]:block! print:[#view-kotiyan.active_&:not(.is-last-sheet):not(:last-child)]:[page-break-after:always]! print:[#view-kotiyan.active_&:not(.is-last-sheet):not(:last-child)]:break-after-page! print:[body.is-printing-kotiyan_&:not(.is-last-sheet):not(:last-child)]:min-h-0! print:[body.is-printing-kotiyan_&:not(.is-last-sheet):not(:last-child)]:block! print:[body.is-printing-kotiyan_&:not(.is-last-sheet):not(:last-child)]:[page-break-after:always]! print:[body.is-printing-kotiyan_&:not(.is-last-sheet):not(:last-child)]:break-after-page! print:[#view-kotiyan.active_&.is-last-sheet]:block! print:[#view-kotiyan.active_&.is-last-sheet]:min-h-0! print:[#view-kotiyan.active_&.is-last-sheet]:h-auto! print:[#view-kotiyan.active_&.is-last-sheet]:mb-0! print:[#view-kotiyan.active_&.is-last-sheet]:pb-0! print:[#view-kotiyan.active_&.is-last-sheet]:[page-break-after:avoid]! print:[#view-kotiyan.active_&.is-last-sheet]:break-after-avoid! print:[body.is-printing-kotiyan_&.is-last-sheet]:block! print:[body.is-printing-kotiyan_&.is-last-sheet]:min-h-0! print:[body.is-printing-kotiyan_&.is-last-sheet]:h-auto! print:[body.is-printing-kotiyan_&.is-last-sheet]:mb-0! print:[body.is-printing-kotiyan_&.is-last-sheet]:pb-0! print:[body.is-printing-kotiyan_&.is-last-sheet]:[page-break-after:avoid]! print:[body.is-printing-kotiyan_&.is-last-sheet]:break-after-avoid! print:[#view-kotiyan.active_&:last-child]:[page-break-after:avoid]! print:[#view-kotiyan.active_&:last-child]:break-after-avoid! print:[#view-kotiyan.active_&:last-child]:mb-0! print:[#view-kotiyan.active_&:last-child]:pb-0! print:[body.is-printing-kotiyan_&:last-child]:[page-break-after:avoid]! print:[body.is-printing-kotiyan_&:last-child]:break-after-avoid! print:[body.is-printing-kotiyan_&:last-child]:mb-0! print:[body.is-printing-kotiyan_&:last-child]:pb-0! print:[#view-kotiyan.active_&:first-child]:[page-break-before:avoid]! print:[#view-kotiyan.active_&:first-child]:break-before-avoid! print:[body.is-printing-kotiyan_&:first-child]:[page-break-before:avoid]! print:[body.is-printing-kotiyan_&:first-child]:break-before-avoid! print:[#view-kotiyan.active_&&.page-0]:[page-break-before:avoid]! print:[#view-kotiyan.active_&&.page-0]:break-before-avoid! print:[body.is-printing-kotiyan_&&.page-0]:[page-break-before:avoid]! print:[body.is-printing-kotiyan_&&.page-0]:break-before-avoid!">
        ${renderKotiyanMainHeaderHtml(aratName, rawOwnerName, mobileText, formattedDate, formattedTime, normalizedSize, '', selectedDates, profileMeta)}
        <div class="kotiyan-no-data" style="margin-top: 30px;">
          ${selectedDates && selectedDates.length > 1 ? 'নির্বাচিত তারিখে কোনো লেনদেন নেই' : 'আজকের দিনে কোনো লেনদেন নেই'}
        </div>
        ${renderKotiyanFinalSummaryHtml(grandTotal, normalizedSize === 'A3')}
      </div>
    `;
  }

  const pagesData = packKotiyanPages(customerMap, normalizedSize);
  const totalPages = pagesData.length;

  return pagesData
    .map((pageData, pIdx) => {
      const isFirst = pIdx === 0;
      const isLast = pIdx === totalPages - 1;
      const pageLabel = totalPages > 1 ? ` • পৃষ্ঠা: ${toBengaliNumber(pIdx + 1)}/${toBengaliNumber(totalPages)}` : '';

      const headerHtml = isFirst
        ? renderKotiyanMainHeaderHtml(aratName, rawOwnerName, mobileText, formattedDate, formattedTime, normalizedSize, pageLabel, selectedDates, profileMeta)
        : renderKotiyanCompactHeaderHtml(aratName, formattedDate, pIdx, totalPages, selectedDates);

      const tracksHtml = pageData.tracks
        .map(
          (track, tIdx) => `
          <div class="kotiyan-section-track track-${tIdx} print:[#view-kotiyan.active_&]:gap-[2mm]! print:[#view-kotiyan.active_&]:flex! print:[#view-kotiyan.active_&]:flex-col! print:[#view-kotiyan.active_&]:w-full! print:[#view-kotiyan.active_&]:min-w-0! print:[#view-kotiyan.active_&]:box-border! print:[#view-kotiyan.active_&]:items-stretch! print:[body.is-printing-kotiyan_&]:gap-[2mm]! print:[body.is-printing-kotiyan_&]:flex! print:[body.is-printing-kotiyan_&]:flex-col! print:[body.is-printing-kotiyan_&]:w-full! print:[body.is-printing-kotiyan_&]:min-w-0! print:[body.is-printing-kotiyan_&]:box-border! print:[body.is-printing-kotiyan_&]:items-stretch!">
            ${track.cards.map((c) => renderKotiyanCardHtml(c)).join('')}
          </div>
        `
        )
        .join('');

      const footerHtml = isLast
        ? renderKotiyanFinalSummaryHtml(grandTotal, normalizedSize === 'A3')
        : `
          <div class="kotiyan-intermediate-footer print:[#view-kotiyan.active_&]:[page-break-before:avoid]! print:[#view-kotiyan.active_&]:break-before-avoid! print:[#view-kotiyan.active_&]:[page-break-inside:avoid]! print:[#view-kotiyan.active_&]:break-inside-avoid! print:[#view-kotiyan.active_&]:leading-[1.2]! print:[body.is-printing-kotiyan_&]:[page-break-before:avoid]! print:[body.is-printing-kotiyan_&]:break-before-avoid! print:[body.is-printing-kotiyan_&]:[page-break-inside:avoid]! print:[body.is-printing-kotiyan_&]:break-inside-avoid! print:[body.is-printing-kotiyan_&]:leading-[1.2]!" style="margin-top: 1mm; padding-top: 2.5px; border-top: 1px dashed #86efac; display: flex; justify-content: flex-end; align-items: center; font-size: 11px; color: #166534; font-weight: 600; line-height: 1.2; page-break-before: avoid; break-before: avoid; page-break-inside: avoid; break-inside: avoid;">
            <span>চলমান (পৃষ্ঠা ${toBengaliNumber(pIdx + 1)} / ${toBengaliNumber(totalPages)}) ${icon('arrowRight')}</span>
          </div>
        `;

      return `
        <div class="kotiyan-print-sheet page-${pIdx} ${isLast ? 'is-last-sheet' : ''} print:[#view-kotiyan.active_&]:p-0! print:[#view-kotiyan.active_&]:my-0! print:[#view-kotiyan.active_&]:mx-auto! print:[#view-kotiyan.active_&]:box-border! print:[#view-kotiyan.active_&]:w-full! print:[#view-kotiyan.active_&]:max-w-[287mm]! print:[#view-kotiyan.active_&]:min-h-0! print:[#view-kotiyan.active_&]:h-auto! print:[#view-kotiyan.active_&]:max-h-none! print:[#view-kotiyan.active_&]:block! print:[#view-kotiyan.active_&]:leading-tight! print:[#view-kotiyan.active_&]:zoom-(--kotiyan-sheet-zoom,1)! print:[#view-kotiyan.active_&]:[page-break-before:auto]! print:[#view-kotiyan.active_&]:break-before-auto! print:[#view-kotiyan.active_&]:[page-break-inside:auto]! print:[#view-kotiyan.active_&]:break-inside-auto! print:[#view-kotiyan.active_&]:relative! print:[body.is-printing-kotiyan_&]:p-0! print:[body.is-printing-kotiyan_&]:my-0! print:[body.is-printing-kotiyan_&]:mx-auto! print:[body.is-printing-kotiyan_&]:box-border! print:[body.is-printing-kotiyan_&]:w-full! print:[body.is-printing-kotiyan_&]:max-w-[287mm]! print:[body.is-printing-kotiyan_&]:min-h-0! print:[body.is-printing-kotiyan_&]:h-auto! print:[body.is-printing-kotiyan_&]:max-h-none! print:[body.is-printing-kotiyan_&]:block! print:[body.is-printing-kotiyan_&]:leading-tight! print:[body.is-printing-kotiyan_&]:zoom-(--kotiyan-sheet-zoom,1)! print:[body.is-printing-kotiyan_&]:[page-break-before:auto]! print:[body.is-printing-kotiyan_&]:break-before-auto! print:[body.is-printing-kotiyan_&]:[page-break-inside:auto]! print:[body.is-printing-kotiyan_&]:break-inside-auto! print:[body.is-printing-kotiyan_&]:relative! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a4_&]:max-w-[200mm]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a4_&]:max-w-[200mm]! print:[#view-kotiyan.active_&:not(.is-last-sheet):not(:last-child)]:min-h-0! print:[#view-kotiyan.active_&:not(.is-last-sheet):not(:last-child)]:block! print:[#view-kotiyan.active_&:not(.is-last-sheet):not(:last-child)]:[page-break-after:always]! print:[#view-kotiyan.active_&:not(.is-last-sheet):not(:last-child)]:break-after-page! print:[body.is-printing-kotiyan_&:not(.is-last-sheet):not(:last-child)]:min-h-0! print:[body.is-printing-kotiyan_&:not(.is-last-sheet):not(:last-child)]:block! print:[body.is-printing-kotiyan_&:not(.is-last-sheet):not(:last-child)]:[page-break-after:always]! print:[body.is-printing-kotiyan_&:not(.is-last-sheet):not(:last-child)]:break-after-page! print:[#view-kotiyan.active_&.is-last-sheet]:block! print:[#view-kotiyan.active_&.is-last-sheet]:min-h-0! print:[#view-kotiyan.active_&.is-last-sheet]:h-auto! print:[#view-kotiyan.active_&.is-last-sheet]:mb-0! print:[#view-kotiyan.active_&.is-last-sheet]:pb-0! print:[#view-kotiyan.active_&.is-last-sheet]:[page-break-after:avoid]! print:[#view-kotiyan.active_&.is-last-sheet]:break-after-avoid! print:[body.is-printing-kotiyan_&.is-last-sheet]:block! print:[body.is-printing-kotiyan_&.is-last-sheet]:min-h-0! print:[body.is-printing-kotiyan_&.is-last-sheet]:h-auto! print:[body.is-printing-kotiyan_&.is-last-sheet]:mb-0! print:[body.is-printing-kotiyan_&.is-last-sheet]:pb-0! print:[body.is-printing-kotiyan_&.is-last-sheet]:[page-break-after:avoid]! print:[body.is-printing-kotiyan_&.is-last-sheet]:break-after-avoid! print:[#view-kotiyan.active_&:last-child]:[page-break-after:avoid]! print:[#view-kotiyan.active_&:last-child]:break-after-avoid! print:[#view-kotiyan.active_&:last-child]:mb-0! print:[#view-kotiyan.active_&:last-child]:pb-0! print:[body.is-printing-kotiyan_&:last-child]:[page-break-after:avoid]! print:[body.is-printing-kotiyan_&:last-child]:break-after-avoid! print:[body.is-printing-kotiyan_&:last-child]:mb-0! print:[body.is-printing-kotiyan_&:last-child]:pb-0! print:[#view-kotiyan.active_&:first-child]:[page-break-before:avoid]! print:[#view-kotiyan.active_&:first-child]:break-before-avoid! print:[body.is-printing-kotiyan_&:first-child]:[page-break-before:avoid]! print:[body.is-printing-kotiyan_&:first-child]:break-before-avoid! print:[#view-kotiyan.active_&&.page-0]:[page-break-before:avoid]! print:[#view-kotiyan.active_&&.page-0]:break-before-avoid! print:[body.is-printing-kotiyan_&&.page-0]:[page-break-before:avoid]! print:[body.is-printing-kotiyan_&&.page-0]:break-before-avoid!">
          ${headerHtml}
          <div class="kotiyan-sheet-body print:[#view-kotiyan.active_&]:p-0! print:[#view-kotiyan.active_&]:m-0! print:[#view-kotiyan.active_&]:w-full! print:[#view-kotiyan.active_&]:box-border! print:[#view-kotiyan.active_&]:block! print:[#view-kotiyan.active_&]:[page-break-before:avoid]! print:[#view-kotiyan.active_&]:break-before-avoid! print:[body.is-printing-kotiyan_&]:p-0! print:[body.is-printing-kotiyan_&]:m-0! print:[body.is-printing-kotiyan_&]:w-full! print:[body.is-printing-kotiyan_&]:box-border! print:[body.is-printing-kotiyan_&]:block! print:[body.is-printing-kotiyan_&]:[page-break-before:avoid]! print:[body.is-printing-kotiyan_&]:break-before-avoid!">
            <div class="kotiyan-page-columns print:[#view-kotiyan.active_&]:my-[1mm]! print:[#view-kotiyan.active_&]:gap-[3mm]! print:[#view-kotiyan.active_&]:grid! print:[#view-kotiyan.active_&]:grid-cols-3! print:[#view-kotiyan.active_&]:w-full! print:[#view-kotiyan.active_&]:[align-items:start]! print:[#view-kotiyan.active_&]:[page-break-inside:auto]! print:[#view-kotiyan.active_&]:break-inside-auto! print:[#view-kotiyan.active_&]:[page-break-before:avoid]! print:[#view-kotiyan.active_&]:break-before-avoid! print:[#view-kotiyan.active_&]:box-border! print:[body.is-printing-kotiyan_&]:my-[1mm]! print:[body.is-printing-kotiyan_&]:gap-[3mm]! print:[body.is-printing-kotiyan_&]:grid! print:[body.is-printing-kotiyan_&]:grid-cols-3! print:[body.is-printing-kotiyan_&]:w-full! print:[body.is-printing-kotiyan_&]:[align-items:start]! print:[body.is-printing-kotiyan_&]:[page-break-inside:auto]! print:[body.is-printing-kotiyan_&]:break-inside-auto! print:[body.is-printing-kotiyan_&]:[page-break-before:avoid]! print:[body.is-printing-kotiyan_&]:break-before-avoid! print:[body.is-printing-kotiyan_&]:box-border! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a4_&]:gap-1.5! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a4_&]:grid-cols-2! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a4_&]:gap-1.5! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a4_&]:grid-cols-2!">
              ${tracksHtml}
            </div>
          </div>
          ${footerHtml}
        </div>
      `;
    })
    .join('');
}

export function buildKotiyanCardsHtml(
  customerMap: Map<string, KotiyanCustomerGroup>,
  paperSize: KotiyanPaperSize = 'A3'
): string {
  if (customerMap.size === 0) {
    return `
      <div class="kotiyan-no-data" style="width: 100%;">
        আজকের দিনে কোনো লেনদেন নেই
      </div>
    `;
  }

  const pagesData = packKotiyanPages(customerMap, paperSize);
  return pagesData
    .map(
      (page) => `
      <div class="kotiyan-page-columns print:[#view-kotiyan.active_&]:my-[1mm]! print:[#view-kotiyan.active_&]:gap-[3mm]! print:[#view-kotiyan.active_&]:grid! print:[#view-kotiyan.active_&]:grid-cols-3! print:[#view-kotiyan.active_&]:w-full! print:[#view-kotiyan.active_&]:[align-items:start]! print:[#view-kotiyan.active_&]:[page-break-inside:auto]! print:[#view-kotiyan.active_&]:break-inside-auto! print:[#view-kotiyan.active_&]:[page-break-before:avoid]! print:[#view-kotiyan.active_&]:break-before-avoid! print:[#view-kotiyan.active_&]:box-border! print:[body.is-printing-kotiyan_&]:my-[1mm]! print:[body.is-printing-kotiyan_&]:gap-[3mm]! print:[body.is-printing-kotiyan_&]:grid! print:[body.is-printing-kotiyan_&]:grid-cols-3! print:[body.is-printing-kotiyan_&]:w-full! print:[body.is-printing-kotiyan_&]:[align-items:start]! print:[body.is-printing-kotiyan_&]:[page-break-inside:auto]! print:[body.is-printing-kotiyan_&]:break-inside-auto! print:[body.is-printing-kotiyan_&]:[page-break-before:avoid]! print:[body.is-printing-kotiyan_&]:break-before-avoid! print:[body.is-printing-kotiyan_&]:box-border! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a4_&]:gap-1.5! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a4_&]:grid-cols-2! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a4_&]:gap-1.5! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a4_&]:grid-cols-2!">
        ${page.tracks
          .map(
            (track, tIdx) => `
            <div class="kotiyan-section-track track-${tIdx} print:[#view-kotiyan.active_&]:gap-[2mm]! print:[#view-kotiyan.active_&]:flex! print:[#view-kotiyan.active_&]:flex-col! print:[#view-kotiyan.active_&]:w-full! print:[#view-kotiyan.active_&]:min-w-0! print:[#view-kotiyan.active_&]:box-border! print:[#view-kotiyan.active_&]:items-stretch! print:[body.is-printing-kotiyan_&]:gap-[2mm]! print:[body.is-printing-kotiyan_&]:flex! print:[body.is-printing-kotiyan_&]:flex-col! print:[body.is-printing-kotiyan_&]:w-full! print:[body.is-printing-kotiyan_&]:min-w-0! print:[body.is-printing-kotiyan_&]:box-border! print:[body.is-printing-kotiyan_&]:items-stretch!">
              ${track.cards.map((c) => renderKotiyanCardHtml(c)).join('')}
            </div>
          `
          )
          .join('')}
      </div>
    `
    )
    .join('');
}

function fitKotiyanInPageSheets(container: HTMLElement, paperSize: KotiyanPaperSize): void {
  if (typeof document === 'undefined' || !container) return;
  const sheets = Array.from(container.querySelectorAll('.kotiyan-print-sheet')) as HTMLElement[];
  if (sheets.length === 0) return;

  const isA3 = paperSize !== 'A4';
  const targetWidthMm = isA3 ? 287 : 200;
  const maxAllowedMm = isA3 ? 403 : 280;

  const prevCssText = container.style.cssText;
  const prevClassName = container.className;
  const prevWasMeasuringBody = document.body.classList.contains('is-measuring-kotiyan-sheets');
  document.body.classList.add('is-measuring-kotiyan-sheets');
  container.classList.add('is-measuring-print-sheets');
  container.style.cssText = `display: block !important; position: fixed !important; left: -99999px !important; top: 0 !important; visibility: hidden !important; width: ${targetWidthMm}mm !important; max-width: ${targetWidthMm}mm !important; margin: 0 !important; padding: 0 !important; box-sizing: border-box !important; line-height: 1.25 !important;`;

  const prevWasPrinting = document.body.classList.contains('is-printing-kotiyan');
  try {
    const measuredWidthPx = container.getBoundingClientRect().width;
    if (measuredWidthPx > 0) {
      const pxPerMm = measuredWidthPx / targetWidthMm;
      const maxAllowedPx = maxAllowedMm * pxPerMm;
      for (const sheet of sheets) {
        sheet.style.removeProperty('--kotiyan-sheet-zoom');
        sheet.style.width = '100%';
        sheet.style.maxWidth = `${targetWidthMm}mm`;
        sheet.style.padding = '0';
        sheet.style.margin = '0 auto';
        const h = sheet.getBoundingClientRect().height;
        if (h > maxAllowedPx && h > 0) {
          const ratio = Math.max(0.62, Math.floor((maxAllowedPx / h) * 0.995 * 10000) / 10000);
          sheet.style.setProperty('--kotiyan-sheet-zoom', String(ratio));
        }
        sheet.style.removeProperty('width');
        sheet.style.removeProperty('max-width');
        sheet.style.removeProperty('padding');
        sheet.style.removeProperty('margin');
      }
    }
  } finally {
    container.style.cssText = prevCssText;
    container.className = prevClassName;
    if (!prevWasMeasuringBody) {
      document.body.classList.remove('is-measuring-kotiyan-sheets');
    }
    if (!prevWasPrinting) {
      document.body.classList.remove('is-printing-kotiyan');
    }
  }
}

export function renderKotiyanPrintContainer(
  customerMap: Map<string, KotiyanCustomerGroup>,
  grandTotal: number,
  formattedDate: string,
  paperSize: KotiyanPaperSize = 'A3',
  selectedDates?: string[],
  skipMeasure: boolean = false
): void {
  const container = document.getElementById('kotiyan-print-container');
  if (!container) return;

  const normalizedSize: KotiyanPaperSize = paperSize === 'A4' ? 'A4' : 'A3';
  const isA3 = normalizedSize === 'A3';
  container.className = `kotiyan-print-container print-only ${isA3 ? 'paper-a3' : 'paper-a4'} hidden! print:[body.is-printing-kotiyan_&]:my-0! print:[body.is-printing-kotiyan_&]:mx-auto! print:[body.is-printing-kotiyan_&]:block! print:[body.is-printing-kotiyan_&]:w-full! print:[body.is-printing-kotiyan_&]:max-w-[287mm]! print:[#view-kotiyan.active:not(.printing-summary-mode)_&]:my-0! print:[#view-kotiyan.active:not(.printing-summary-mode)_&]:mx-auto! print:[#view-kotiyan.active:not(.printing-summary-mode)_&]:block! print:[#view-kotiyan.active:not(.printing-summary-mode)_&]:w-full! print:[#view-kotiyan.active:not(.printing-summary-mode)_&]:max-w-[287mm]! print:[body.is-printing-kotiyan_&.paper-a4]:max-w-[200mm]! print:[#view-kotiyan.active_&&.paper-a4]:max-w-[200mm]! print:[body.is-printing-pos-memo_&]:hidden! print:block!`;
  applyKotiyanDynamicPageStyle(normalizedSize);

  const formattedTime = getFormattedBengaliTime();
  const businessProfile = storageService.getBusinessProfile();
  const aratName = businessProfile.aratName || '';
  const rawOwnerName = businessProfile.ownerName || '';
  const mobileText = businessProfile.phone || '';

  const sheetsHtml = renderKotiyanPrintSheetsHtml({
    customerMap,
    grandTotal,
    formattedDate,
    formattedTime,
    paperSize: normalizedSize,
    bismillahText: businessProfile.bismillahText || '',
    aratName,
    rawOwnerName,
    marka: businessProfile.marka || '',
    address: businessProfile.address || '',
    founder: businessProfile.founder || '',
    mobileText,
    selectedDates,
  });

  container.innerHTML = `
    <div class="kotiyan-print-document" id="kotiyan-print-page">
      ${sheetsHtml}
    </div>
  `;
  if (!skipMeasure) {
    fitKotiyanInPageSheets(container, normalizedSize);
    kotiyanPrintContainerFitted = true;
  } else {
    kotiyanPrintContainerFitted = false;
  }
}

export function buildStandaloneKotiyanHtml(
  dataOrMap: StandaloneKotiyanData | Map<string, KotiyanCustomerGroup>,
  optGrandTotal?: number,
  optFormattedDate?: string,
  optPaperSize?: KotiyanPaperSize,
  optSelectedDates?: string[]
): string {
  let customerMap: Map<string, KotiyanCustomerGroup>;
  let grandTotal: number;
  let formattedDate: string;
  let paperSize: KotiyanPaperSize = 'A3';
  let selectedDates: string[] | undefined = optSelectedDates;

  if (dataOrMap instanceof Map) {
    customerMap = dataOrMap;
    grandTotal = optGrandTotal !== undefined ? optGrandTotal : 0;
    formattedDate = optFormattedDate || getFormattedBengaliDate();
    paperSize = optPaperSize === 'A4' ? 'A4' : 'A3';
  } else {
    customerMap = dataOrMap.customerMap;
    grandTotal = dataOrMap.grandTotal;
    formattedDate = dataOrMap.formattedDate;
    paperSize = dataOrMap.paperSize === 'A4' ? 'A4' : 'A3';
    selectedDates = dataOrMap.selectedDates || optSelectedDates;
  }

  const isA3 = paperSize === 'A3';
  const sz = (a4: string, a3: string) => (isA3 ? a3 : a4);
  const formattedTime = getFormattedBengaliTime();
  const businessProfile = storageService.getBusinessProfile();
  const aratName = businessProfile.aratName || '';
  const rawOwnerName = businessProfile.ownerName || '';
  const mobileText = businessProfile.phone || '';

  const sheetsHtml = renderKotiyanPrintSheetsHtml({
    customerMap,
    grandTotal,
    formattedDate,
    formattedTime,
    paperSize,
    bismillahText: businessProfile.bismillahText || '',
    aratName,
    rawOwnerName,
    marka: businessProfile.marka || '',
    address: businessProfile.address || '',
    founder: businessProfile.founder || '',
    mobileText,
    selectedDates,
  });

  return `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8">
  <title>দৈনিক খতিয়ান (${paperSize}) - ${formattedDate}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: ${isA3 ? 'A3 portrait' : 'A4 portrait'};
      margin: 5mm 5mm;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    html, body {
      width: 100%;
      min-height: 100%;
      height: auto;
      margin: 0;
      padding: 0;
      background: #f8fafc;
      color: #0f172a;
      font-family: 'Hind Siliguri', 'SolaimanLipi', 'Kalpurush', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      overflow-x: hidden;
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    @media print {
      html, body {
        overflow: visible !important;
        background: #ffffff !important;
        min-height: 0 !important;
        height: auto !important;
        width: 100% !important;
        margin: 0 !important;
        padding: 0 !important;
      }
      .no-print {
        display: none !important;
      }
      .kotiyan-print-document {
        width: 100% !important;
        margin: 0 auto !important;
        padding: 0 !important;
        display: block !important;
      }
      .kotiyan-print-sheet {
        box-sizing: border-box !important;
        width: 100% !important;
        max-width: ${isA3 ? '287mm' : '200mm'} !important;
        min-height: 0 !important;
        height: auto !important;
        max-height: none !important;
        display: block !important;
        line-height: 1.25 !important;
        zoom: var(--kotiyan-sheet-zoom, 1) !important;
        margin: 0 auto !important;
        padding: 0 !important;
        box-shadow: none !important;
        border-radius: 0 !important;
        background: transparent !important;
        page-break-before: auto !important;
        break-before: auto !important;
        page-break-inside: auto !important;
        break-inside: auto !important;
        position: relative !important;
      }
      .kotiyan-print-sheet:not(.is-last-sheet):not(:last-child) {
        page-break-after: always !important;
        break-after: page !important;
      }
      .kotiyan-print-sheet:first-child,
      .kotiyan-print-sheet.page-0 {
        page-break-before: avoid !important;
        break-before: avoid !important;
      }
      .kotiyan-print-sheet.is-last-sheet {
        page-break-after: avoid !important;
        break-after: avoid !important;
        min-height: 0 !important;
        height: auto !important;
        margin-bottom: 0 !important;
        padding-bottom: 0 !important;
        display: block !important;
      }
      .kotiyan-print-sheet:last-child {
        page-break-after: avoid !important;
        break-after: avoid !important;
        margin-bottom: 0 !important;
        padding-bottom: 0 !important;
      }
      .kotiyan-sheet-body {
        width: 100% !important;
        box-sizing: border-box !important;
        display: block !important;
        margin: 0 !important;
        padding: 0 !important;
        page-break-before: avoid !important;
        break-before: avoid !important;
      }
      .kotiyan-intermediate-footer {
        page-break-before: avoid !important;
        break-before: avoid !important;
        page-break-inside: avoid !important;
        break-inside: avoid !important;
        line-height: 1.2 !important;
      }
      .kotiyan-print-card {
        box-shadow: none !important;
        break-inside: avoid !important;
        page-break-inside: avoid !important;
        margin: 0 !important;
      }
      .kotiyan-final-summary-wrap {
        margin-top: 2mm !important;
        width: 100% !important;
        box-sizing: border-box !important;
        page-break-inside: avoid !important;
        break-inside: avoid !important;
        padding-top: 1.5mm !important;
        display: block !important;
      }
    }
    @media screen {
      .kotiyan-screen-toolbar {
        position: sticky;
        top: 0;
        z-index: 100;
        background: rgba(248, 250, 252, 0.96);
        backdrop-filter: blur(4px);
        padding: 10px 16px;
        max-width: ${isA3 ? '280mm' : '198mm'};
        margin: 0 auto 12px auto;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
        border-bottom: 1.5px solid #cbd5e1;
        border-radius: 0 0 8px 8px;
        box-shadow: 0 2px 6px rgba(0,0,0,0.05);
      }
      .kotiyan-tool-btn {
        font-family: inherit;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 7px 14px;
        font-size: 13px;
        font-weight: 700;
        border-radius: 6px;
        cursor: pointer;
        border: none;
      }
      .kotiyan-tool-btn-primary {
        background: #15803d;
        color: #ffffff;
      }
      .kotiyan-tool-btn-primary:hover {
        background: #166534;
      }
      .kotiyan-tool-btn-close {
        background: #e2e8f0;
        color: #334155;
      }
      .kotiyan-tool-btn-close:hover {
        background: #cbd5e1;
      }
      .kotiyan-print-sheet {
        box-sizing: border-box;
        width: 100%;
        max-width: ${isA3 ? '280mm' : '198mm'};
        min-height: 0;
        display: block;
        margin: 10px auto 30px auto;
        background: #ffffff;
        padding: ${isA3 ? '6mm 5mm' : '5mm 4mm'};
        position: relative;
        box-shadow: 0 4px 14px rgba(0,0,0,0.06);
        border-radius: 6px;
      }
    }
    .kotiyan-sheet-body {
      width: 100%;
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    .kotiyan-print-header-compact {
      position: relative;
      z-index: 1;
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: ${sz('2px 6px', '2.5px 8px')};
      background: #f0fdf4;
      border: 1px solid #86efac;
      border-radius: 4px;
      margin-bottom: 1.5mm;
      box-sizing: border-box;
      page-break-inside: avoid;
      break-inside: avoid;
      page-break-after: avoid;
      break-after: avoid;
    }
    .compact-brand {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .compact-arat-title {
      font-size: ${sz('12px', '14.5px')};
      font-weight: 800;
      color: #14532d;
    }
    .compact-badge {
      background: #14532d;
      color: #ffffff;
      padding: 1px 6px;
      border-radius: 3px;
      font-size: ${sz('9.5px', '12px')};
      font-weight: 700;
    }
    .compact-info {
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: ${sz('10.5px', '13px')};
      font-weight: 700;
      color: #166534;
    }
    .compact-date-wrap {
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }
    .compact-date-val {
      font-size: ${sz('12.5px', '15px')};
      font-weight: 800;
      color: #0f172a;
    }
    .compact-weekday-val {
      font-size: ${sz('11.5px', '14px')};
      font-weight: 800;
      color: #14532d;
      background: #dcfce7;
      border: 1px solid #86efac;
      border-radius: 3px;
      padding: 0 5px;
      line-height: 1.2;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .kotiyan-print-header {
      width: 100%;
      max-width: 100%;
      box-sizing: border-box;
      position: relative;
      z-index: 1;
      text-align: center;
      border-bottom: 1.5px solid #166534;
      padding-bottom: 3px;
      margin-bottom: 1.5mm;
      page-break-inside: avoid;
      break-inside: avoid;
      page-break-after: avoid;
      break-after: avoid;
      display: block;
      clear: both;
    }
    .kotiyan-print-bismillah {
      font-size: ${sz('11px', '13px')};
      font-weight: 700;
      color: #166534;
      margin-bottom: 1px;
      letter-spacing: 0.3px;
      line-height: 1.1;
    }
    .kotiyan-print-brand-title {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: ${sz('6px', '8px')};
      margin: 1px 0;
    }
    .kotiyan-print-title-text {
      font-size: ${sz('19px', '25.5px')};
      font-weight: 800;
      color: #14532d;
      line-height: 1.15;
    }
    .pan-header-logo {
      width: ${sz('16px', '20px')};
      height: ${sz('20px', '24px')};
    }
    .kotiyan-print-subtitle {
      font-size: ${sz('11px', '13.5px')};
      color: #166534;
      font-weight: 600;
      margin-bottom: 2px;
    }
    .kotiyan-print-badge-wrap {
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 1px 0 2px 0;
    }
    .kotiyan-print-badge {
      display: inline-block;
      padding: ${sz('1px 10px', '1.5px 14px')};
      border-radius: 4px;
      font-size: ${sz('11px', '14px')};
      font-weight: 800;
      background: #14532d;
      color: #ffffff;
      letter-spacing: 0.3px;
    }
    .kotiyan-print-info-box {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #f0fdf4;
      border: 1px solid #86efac;
      border-radius: 4px;
      padding: ${sz('2px 6px', '2.5px 8px')};
      font-size: ${sz('10.5px', '13px')};
      margin-top: 2px;
    }
    .kotiyan-print-info-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      width: 100%;
    }
    .kotiyan-print-info-cell {
      white-space: nowrap;
    }
    .kotiyan-print-info-cell-date {
      display: inline-flex;
      align-items: center;
      gap: ${sz('4px', '5px')};
    }
    .kotiyan-print-info-cell-date .info-lbl {
      font-size: ${sz('13px', '15.5px')};
      font-weight: 700;
      color: #166534;
    }
    .kotiyan-print-info-cell-date .info-date-val {
      font-size: ${sz('15px', '18.5px')};
      font-weight: 800;
      color: #0f172a;
      letter-spacing: 0.25px;
    }
    .kotiyan-print-info-cell-date .info-weekday-val {
      font-size: ${sz('13.5px', '16.5px')};
      font-weight: 800;
      color: #14532d;
      background: #dcfce7;
      border: 1px solid #86efac;
      border-radius: 3px;
      padding: ${sz('0 5px', '0 7px')};
      line-height: 1.25;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .info-lbl {
      color: #166534;
      font-weight: 600;
    }
    .info-val {
      color: #0f172a;
      font-weight: 700;
    }
    .kotiyan-date-list-box {
      margin-top: 3px;
      padding-top: 3px;
      border-top: 1px dashed #86efac;
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      align-items: center;
      gap: 3px 8px;
      font-size: ${sz('10.5px', '11.5px')};
      line-height: 1.3;
      width: 100%;
    }
    .kotiyan-date-list-title {
      font-weight: 800;
      color: #14532d;
    }
    .kotiyan-date-list-items {
      display: inline-flex;
      flex-wrap: wrap;
      justify-content: center;
      align-items: center;
      gap: 3px 6px;
    }
    .kotiyan-date-list-item {
      font-weight: 700;
      color: #0f172a;
      background: #dcfce7;
      border: 1px solid #86efac;
      border-radius: 3px;
      padding: 0 5px;
      white-space: nowrap;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .kotiyan-print-grid {
      position: relative;
      z-index: 1;
      display: flex !important;
      flex-direction: column !important;
      gap: 0 !important;
      width: 100%;
      box-sizing: border-box;
      page-break-inside: auto;
      break-inside: auto;
    }
    .kotiyan-page-columns {
      display: grid !important;
      grid-template-columns: ${isA3 ? 'repeat(3, minmax(0, 1fr))' : 'repeat(2, minmax(0, 1fr))'} !important;
      align-items: start !important;
      gap: ${isA3 ? '3mm' : '6px'} !important;
      width: 100%;
      box-sizing: border-box;
      margin-top: 1mm;
      margin-bottom: 1mm;
      page-break-inside: auto;
      break-inside: auto;
      page-break-before: avoid;
      break-before: avoid;
    }
    .kotiyan-section-track {
      display: flex !important;
      flex-direction: column !important;
      justify-content: flex-start !important;
      align-items: stretch !important;
      gap: ${isA3 ? '2mm' : '1.8mm'} !important;
      width: 100% !important;
      min-width: 0 !important;
      box-sizing: border-box !important;
    }
    .kotiyan-print-card {
      width: 100% !important;
      box-sizing: border-box;
      margin: 0 !important;
      border: 1.2px solid #166534;
      border-radius: 4px;
      background: #ffffff;
      overflow: hidden;
      display: block !important;
      box-shadow: none;
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
    .kotiyan-card-continue-footer {
      background: #f8fafc;
      border-top: 1px dashed #86efac;
      padding: ${sz('2px 4px', '2px 6px')};
      display: flex;
      justify-content: center;
      align-items: center;
      margin: 0;
    }
    .kotiyan-continue-text {
      font-size: ${sz('9.5px', '12.5px')};
      font-weight: 700;
      color: #15803d;
    }
    .kotiyan-no-data {
      width: 100%;
      text-align: center;
      color: #166534;
      padding: 30px 16px;
      font-size: ${sz('13px', '16px')};
      border: 1.5px dashed #86efac;
      border-radius: 6px;
      background: #f0fdf4;
    }
    .kotiyan-card-header {
      background: #eefbf2;
      border-bottom: 1.2px solid #166534;
      padding: ${sz('4px 5px', '3.5px 5px')};
      text-align: center;
      margin: 0;
      overflow: visible;
    }
    .kotiyan-wholesaler-title {
      font-size: ${sz('15px', '19px')};
      font-weight: 800;
      color: #14532d;
      white-space: normal;
      overflow: visible;
      overflow-wrap: break-word;
      text-align: center;
      letter-spacing: 0.2px;
      line-height: ${sz('1.45', '1.38')};
      padding: 1px 2px;
      margin: 0;
    }
    .kotiyan-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      margin: 0;
      padding: 0;
    }
    .kotiyan-table thead {
      display: table-header-group;
    }
    .kotiyan-table th {
      background: #f0fdf4;
      border-bottom: 1.2px solid #86efac;
      border-right: 1px solid #cbd5e1;
      padding: ${sz('2.5px 2px', '3px 2.5px')};
      font-weight: 700;
      color: #14532d;
      font-size: ${sz('10.5px', '14px')};
      line-height: ${sz('1.2', '1.18')};
      white-space: nowrap;
    }
    .kotiyan-table th:last-child {
      border-right: none;
    }
    .kotiyan-table td {
      padding: ${sz('2px 2px', '2.2px 2.5px')};
      color: #0f172a;
      border-bottom: 1px solid #e2e8f0;
      border-right: 1px solid #e2e8f0;
      font-size: ${sz('11px', '14.5px')};
      line-height: ${sz('1.22', '1.16')};
      vertical-align: middle;
      white-space: nowrap;
    }
    .kotiyan-table td:last-child {
      border-right: none;
    }
    .kotiyan-table tbody tr:nth-child(even) {
      background-color: #f7fee7;
    }
    .kotiyan-table tbody tr:nth-child(odd) {
      background-color: #ffffff;
    }
    .kotiyan-split-tables-wrap {
      display: flex;
      flex-direction: row;
      gap: 6px;
      width: 100%;
      box-sizing: border-box;
      align-items: stretch;
    }
    .kotiyan-split-col {
      flex: 1 1 50%;
      min-width: 0;
      width: 50%;
      box-sizing: border-box;
    }
    .kotiyan-split-col.left {
      border-right: 1.2px solid #86efac;
      padding-right: 4px;
    }
    .kotiyan-split-col.right {
      padding-left: 2px;
    }
    .col-k-sn {
      text-align: center;
      font-size: ${sz('10.5px', '13.5px')};
      font-weight: 700;
      color: #0f172a;
      width: 8.5%;
      padding: 0 1px;
    }
    th.col-k-sn {
      text-align: center;
      font-size: ${sz('10.5px', '14px')};
      font-weight: 700;
      color: #14532d;
      width: 8.5%;
      padding: 0 1px;
    }
    .col-k-writer {
      text-align: left;
      font-size: ${sz('10.5px', '13.5px')};
      font-weight: 600;
      color: #0f172a;
      width: 17.5%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      padding-left: 2px;
    }
    th.col-k-writer {
      text-align: left;
      font-size: ${sz('10.5px', '14px')};
      font-weight: 700;
      color: #14532d;
      width: 17.5%;
      padding-left: 2px;
    }
    .col-k-kachi {
      text-align: left;
      font-size: ${sz('10.5px', '13.5px')};
      font-weight: 600;
      color: #166534;
      width: 22%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      padding-left: 2px;
    }
    th.col-k-kachi {
      text-align: left;
      font-size: ${sz('10.5px', '14px')};
      font-weight: 700;
      color: #14532d;
      width: 22%;
      padding-left: 2px;
    }
    .col-k-qty {
      text-align: right;
      font-size: ${sz('12px', '15.5px')};
      font-weight: 800;
      color: #0f172a;
      width: 16%;
      padding-right: 2px;
    }
    th.col-k-qty {
      text-align: right;
      font-size: ${sz('10.5px', '14px')};
      font-weight: 700;
      color: #14532d;
      width: 16%;
      padding-right: 2px;
    }
    .col-k-rate {
      text-align: right;
      font-size: ${sz('12px', '15.5px')};
      font-weight: 800;
      color: #0f172a;
      width: 16%;
      padding-right: 2px;
    }
    th.col-k-rate {
      text-align: right;
      font-size: ${sz('10.5px', '14px')};
      font-weight: 700;
      color: #14532d;
      width: 16%;
      padding-right: 2px;
    }
    .col-k-total {
      text-align: right;
      font-size: ${sz('12.5px', '16.5px')};
      font-weight: 800;
      color: #14532d;
      width: 20%;
      padding-right: 3px;
    }
    th.col-k-total {
      text-align: right;
      font-size: ${sz('10.5px', '14px')};
      font-weight: 700;
      color: #14532d;
      width: 20%;
      padding-right: 3px;
    }
    .kotiyan-card-footer {
      border-top: 1.2px solid #166534;
      background: #f0fdf4;
      padding: ${sz('2.5px 4px', '2.5px 6px')};
      display: flex;
      justify-content: space-between;
      align-items: center;
      line-height: 1.2;
      margin: 0;
    }
    .kotiyan-card-total-lbl {
      font-size: ${sz('11.5px', '14.5px')};
      font-weight: 700;
      color: #166534;
    }
    .kotiyan-card-total-val {
      font-size: ${sz('14px', '18px')};
      font-weight: 800;
      color: #14532d;
    }
    .kotiyan-final-summary-wrap {
      position: relative;
      z-index: 1;
      width: 100%;
      page-break-inside: avoid !important;
      break-inside: avoid !important;
      margin-top: 3mm !important;
      padding-top: 2mm;
      box-sizing: border-box;
      display: block !important;
    }
    .kotiyan-grand-total-card {
      position: relative;
      z-index: 1;
      border: 1.5px solid #14532d;
      border-radius: 4px;
      background: #14532d;
      color: #ffffff;
      padding: ${sz('5px 10px', '6px 14px')};
      margin-top: 2mm;
      margin-bottom: 2mm;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .grand-total-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .grand-total-label {
      font-size: ${sz('15px', '19.5px')};
      font-weight: 800;
      color: #ffffff;
    }
    .grand-total-val {
      font-size: ${sz('20px', '27.5px')};
      font-weight: 800;
      color: #ffffff;
    }
    .kotiyan-signatures {
      position: relative;
      z-index: 1;
      display: flex;
      justify-content: space-between;
      margin-top: 3mm;
      padding-top: 2px;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .kotiyan-sig-box {
      text-align: center;
      width: ${sz('38%', '36%')};
    }
    .kotiyan-sig-line {
      border-top: 1.2px dashed #166534;
      margin-bottom: 3px;
      width: ${sz('120px', '160px')};
      margin-left: auto;
      margin-right: auto;
    }
    .kotiyan-sig-label {
      font-size: ${sz('11.5px', '14.5px')};
      font-weight: 700;
      color: #166534;
    }
    .kotiyan-footer-info {
      position: relative;
      z-index: 1;
      margin-top: 2mm;
      padding-top: 3px;
      border-top: 1px dotted #86efac;
      display: flex;
      justify-content: space-between;
      gap: 6px;
      font-size: ${sz('10.5px', '13.5px')};
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .footer-info-line {
      display: flex;
      align-items: baseline;
      gap: 4px;
    }
    .footer-lbl {
      color: #166534;
      font-weight: 600;
    }
    .footer-val {
      color: #14532d;
      font-weight: 700;
    }
  </style>
</head>
<body>
  <div class="kotiyan-screen-toolbar no-print print:hidden!">
    <div style="display: flex; align-items: center; gap: 10px;">
      <button type="button" class="kotiyan-tool-btn kotiyan-tool-btn-primary" onclick="window.print()">
        প্রিন্ট করুন (${paperSize})
      </button>
      <span style="font-size: 12.5px; font-weight: 700; color: #166534; background: #eefdf2; border: 1px solid #86efac; padding: 4px 10px; border-radius: 4px;">
        কাগজের সাইজ: <strong>${paperSize}</strong> (${isA3 ? '297 × 420 mm' : '210 × 297 mm'})
      </span>
    </div>
    <button type="button" class="kotiyan-tool-btn kotiyan-tool-btn-close" onclick="window.close()">
      উইন্ডো বন্ধ করুন
    </button>
  </div>
  <div class="kotiyan-print-document" id="kotiyan-print-page">
    ${sheetsHtml}
  </div>
  <script>
    (function() {
      var printFired = false;
      var printScheduled = false;
      var targetWidthMm = ${isA3 ? 287 : 200};
      var maxAllowedMm = ${isA3 ? 403 : 280};
      function fitKotiyanStandaloneSheetsToPage() {
        try {
          var sheets = document.querySelectorAll('.kotiyan-print-sheet');
          if (!sheets || !sheets.length) return;
          for (var i = 0; i < sheets.length; i++) {
            var s = sheets[i];
            var prevW = s.style.width;
            var prevMW = s.style.maxWidth;
            var prevPad = s.style.padding;
            var prevMar = s.style.margin;
            s.style.removeProperty('--kotiyan-sheet-zoom');
            s.style.width = targetWidthMm + 'mm';
            s.style.maxWidth = targetWidthMm + 'mm';
            s.style.padding = '0';
            s.style.margin = '0 auto';
            var rect = s.getBoundingClientRect();
            var pxPerMm = rect.width > 0 ? (rect.width / targetWidthMm) : (96 / 25.4);
            var maxAllowedPx = maxAllowedMm * pxPerMm;
            if (rect.height > maxAllowedPx && rect.height > 0) {
              var ratio = Math.max(0.62, Math.floor((maxAllowedPx / rect.height) * 0.995 * 10000) / 10000);
              s.style.setProperty('--kotiyan-sheet-zoom', String(ratio));
            }
            s.style.width = prevW;
            s.style.maxWidth = prevMW;
            s.style.padding = prevPad;
            s.style.margin = prevMar;
          }
        } catch (err) {}
      }
      function triggerKotiyanWindowPrint() {
        if (printFired) return;
        printFired = true;
        fitKotiyanStandaloneSheetsToPage();
        try {
          window.focus();
          window.print();
        } catch (err) {}
      }
      function scheduleStandalonePrint() {
        if (printScheduled) return;
        printScheduled = true;
        var fontsReady = (document.fonts && document.fonts.ready)
          ? Promise.race([
              document.fonts.ready,
              new Promise(function(resolve) { setTimeout(resolve, 1200); })
            ])
          : Promise.resolve();
        fontsReady.then(function() {
          fitKotiyanStandaloneSheetsToPage();
          setTimeout(triggerKotiyanWindowPrint, 180);
        });
      }
      window.addEventListener('beforeprint', fitKotiyanStandaloneSheetsToPage);
      if (document.readyState === 'complete') {
        scheduleStandalonePrint();
      } else {
        window.addEventListener('load', scheduleStandalonePrint);
      }
    })();
  </script>
</body>
</html>`;
}

let isInitializingKotiyanPrint = false;

export function handleKotiyanPrint(e?: Event, requestedSize?: KotiyanPaperSize): void {
  if (e) {
    if (typeof e.preventDefault === 'function') e.preventDefault();
    if (typeof e.stopPropagation === 'function') e.stopPropagation();
  }

  if (!storageService.canPerformAction('kotiyan', 'print')) {
    showToast('খতিয়ান প্রিন্ট করার অনুমতি নেই।', 'warning');
    return;
  }

  if (isInitializingKotiyanPrint) {
    return;
  }
  isInitializingKotiyanPrint = true;

  // Synchronous top-level window open on user click gesture
  let printWin: Window | null = null;
  try {
    printWin = window.open('', '_blank');
  } catch (wErr) {
    console.warn('[KOTIYAN PRINT] window.open blocked or failed:', wErr);
    printWin = null;
  }

  const printBtn = document.getElementById('btn-print-kotiyan') as HTMLButtonElement | null;
  const origBtnContent = printBtn ? printBtn.innerHTML : '';
  if (printBtn) {
    printBtn.disabled = true;
    printBtn.innerHTML = `<span>${icon('printer')} প্রস্তুত হচ্ছে...</span>`;
  }

  const requestedNormalized: KotiyanPaperSize | undefined =
    requestedSize === 'A4' ? 'A4' : requestedSize ? 'A3' : undefined;
  const paperSize: KotiyanPaperSize = requestedNormalized || (currentKotiyanPaperSize === 'A4' ? 'A4' : 'A3');
  currentKotiyanPaperSize = paperSize;
  updateKotiyanPaperSizeUI();

  try {
    const { customerMap, grandTotal, formattedDate, selectedDates } = compileKotiyanCustomerData();

    // 1. Render into in-page container as fallback
    renderKotiyanPrintContainer(customerMap, grandTotal, formattedDate, paperSize, selectedDates);

    // 2. Build complete standalone HTML
    const standaloneHtml = buildStandaloneKotiyanHtml({
      customerMap,
      grandTotal,
      formattedDate,
      paperSize,
      selectedDates,
    });

    // 3. Write into top-level popup window if opened
    let printedInPopup = false;
    if (printWin && !printWin.closed) {
      try {
        printWin.document.open();
        printWin.document.write(standaloneHtml);
        printWin.document.close();
        printWin.focus();
        printedInPopup = true;
      } catch (winWriteErr) {
        console.warn('[KOTIYAN PRINT] Popup write failed, falling back to in-page:', winWriteErr);
        printedInPopup = false;
      }
    }

    // 4. Fallback to in-page print if popup was blocked or failed
    if (!printedInPopup) {
      document.body.classList.remove('is-printing-chalan', 'is-printing-pos-memo', 'is-printing-kotiyan-summary');
      document.body.classList.add('is-printing-kotiyan');

      setTimeout(() => {
        let safetyTimer: ReturnType<typeof setTimeout> | null = null;
        const cleanup = () => {
          if (safetyTimer) {
            clearTimeout(safetyTimer);
            safetyTimer = null;
          }
          document.body.classList.remove('is-printing-kotiyan');
          window.removeEventListener('afterprint', cleanup);
        };
        window.addEventListener('afterprint', cleanup);
        safetyTimer = setTimeout(cleanup, 60000);

        try {
          const fallbackContainer = document.getElementById('kotiyan-print-container');
          if (fallbackContainer) {
            fitKotiyanInPageSheets(fallbackContainer, paperSize);
          }
          window.focus();
          window.print();
        } catch (printErr) {
          console.error('[KOTIYAN PRINT] in-page print failed:', printErr);
          cleanup();
        }
      }, 120);
    }

    // 5. Restore print button state
    setTimeout(() => {
      if (printBtn) {
        printBtn.disabled = false;
        if (origBtnContent) printBtn.innerHTML = origBtnContent;
      }
      isInitializingKotiyanPrint = false;
    }, 1000);

  } catch (err) {
    console.error('[KOTIYAN PRINT] error compiling kotiyan data:', err);
    if (printWin && !printWin.closed) try { printWin.close(); } catch (cErr) {}
    if (printBtn) {
      printBtn.disabled = false;
      if (origBtnContent) printBtn.innerHTML = origBtnContent;
    }
    isInitializingKotiyanPrint = false;
  }
}

export { handleKotiyanPrint as printKotiyan };

// ============================================================================
// Paikar Total Summary Print (পাইকারভিত্তিক মোট টাকার হিসাব প্রিন্ট)
// ============================================================================

export type PaikarSummaryPaperSize = 'A3' | 'A4';

export interface PaikarTotalSummaryRow {
  serial: number;
  customerId: string;
  customerCode: string;
  customerName: string;
  totalAmount: number;
}

export interface PaikarTotalSummaryData {
  rows: PaikarTotalSummaryRow[];
  grandTotal: number;
  formattedDate: string;
  formattedTime: string;
  kachiCount: number;
  kachiNames: string[];
  isFiltered: boolean;
  scopeMode: KotiyanDateFilterMode;
  selectedDates?: string[];
}

export interface PaikarSummaryPageData {
  pageIdx: number;
  totalPages: number;
  isLastPage: boolean;
  columns: PaikarTotalSummaryRow[][];
}

export function compilePaikarTotalSummaryData(
  targetDate?: string | { fromDate: string; toDate: string },
  filterKachiIds?: string[] | null
): PaikarTotalSummaryData {
  const compiled = compileKotiyanCustomerData(targetDate, filterKachiIds);
  const scope = getKotiyanDateFilterState();

  const rows: PaikarTotalSummaryRow[] = [];
  const consumedKeys = new Set<string>();
  let serialCounter = 1;
  let computedSum = 0;

  // 1. Preserve the Main Paikar List (storageService.getCustomers()) Serial Order,
  //    but show ONLY Paikars whose Kotiyan is completed (transactions > 0 && totalAmount > 0).
  const mainPaikarList = storageService.getCustomers();
  mainPaikarList.forEach((cust) => {
    const custKey = `cust_${cust.customerId}`;
    const group = compiled.customerMap.get(custKey);
    if (!group || group.transactions.length === 0) return;
    const cleanTotal = Math.round((Number(group.totalAmount) || 0) * 100) / 100;
    if (cleanTotal <= 0) return;
    consumedKeys.add(custKey);
    rows.push({
      serial: serialCounter++,
      customerId: cust.customerId,
      customerCode: cust.customerCode || '',
      customerName: cust.name,
      totalAmount: cleanTotal,
    });
    computedSum = Math.round((computedSum + cleanTotal) * 100) / 100;
  });

  // 2. Append any unregistered/adhoc Paikars with completed Kotiyan
  //    so zero sales money is ever lost and grandTotal stays 100% accurate.
  compiled.customerMap.forEach((group, custKey) => {
    if (consumedKeys.has(custKey)) return;
    if (!group || group.transactions.length === 0) return;
    const cleanTotal = Math.round((Number(group.totalAmount) || 0) * 100) / 100;
    if (cleanTotal <= 0) return;
    rows.push({
      serial: serialCounter++,
      customerId: group.customerId,
      customerCode: group.customerCode || '',
      customerName: group.customerName,
      totalAmount: cleanTotal,
    });
    computedSum = Math.round((computedSum + cleanTotal) * 100) / 100;
  });

  // Ensure exact parity with Detailed Kotiyan grandTotal
  const grandTotal = Math.round(compiled.grandTotal * 100) / 100;

  return {
    rows,
    grandTotal: Math.abs(computedSum - grandTotal) < 0.01 ? grandTotal : computedSum,
    formattedDate: compiled.formattedDate,
    formattedTime: getFormattedBengaliTime(),
    kachiCount: compiled.filteredKachis.length,
    kachiNames: compiled.filteredKachis.map((k) => k.name),
    isFiltered: compiled.isFiltered,
    scopeMode: scope.mode,
    selectedDates: compiled.selectedDates,
  };
}

export function packPaikarSummaryPages(
  rows: PaikarTotalSummaryRow[],
  paperSize: PaikarSummaryPaperSize = 'A4'
): PaikarSummaryPageData[] {
  const isA3 = paperSize === 'A3';
  const numCols = isA3 ? 3 : 2;
  const maxRowsNormalPage = isA3 ? 38 : 28;
  const maxRowsLastPage = isA3 ? 35 : 25;

  if (!rows || rows.length === 0) {
    return [
      {
        pageIdx: 0,
        totalPages: 1,
        isLastPage: true,
        columns: Array.from({ length: numCols }, () => []),
      },
    ];
  }

  const normalPageCap = numCols * maxRowsNormalPage;
  const lastPageCap = numCols * maxRowsLastPage;
  const rawPages: Array<{ columns: PaikarTotalSummaryRow[][]; isLastPage: boolean }> = [];

  let cursor = 0;
  while (cursor < rows.length) {
    const remaining = rows.length - cursor;
    if (remaining <= lastPageCap) {
      const perCol = Math.min(maxRowsLastPage, Math.max(1, Math.ceil(remaining / numCols)));
      const columns: PaikarTotalSummaryRow[][] = [];
      for (let c = 0; c < numCols; c++) {
        const start = cursor + c * perCol;
        const end = Math.min(rows.length, start + perCol);
        columns.push(start < end ? rows.slice(start, end) : []);
      }
      rawPages.push({ columns, isLastPage: true });
      cursor = rows.length;
    } else {
      const pageEnd = Math.min(rows.length, cursor + normalPageCap);
      const columns: PaikarTotalSummaryRow[][] = [];
      for (let c = 0; c < numCols; c++) {
        const start = cursor + c * maxRowsNormalPage;
        const end = Math.min(pageEnd, start + maxRowsNormalPage);
        columns.push(start < end ? rows.slice(start, end) : []);
      }
      rawPages.push({ columns, isLastPage: false });
      cursor = pageEnd;
    }
  }

  const totalPages = rawPages.length;
  return rawPages.map((p, idx) => ({
    pageIdx: idx,
    totalPages,
    isLastPage: idx === totalPages - 1,
    columns: p.columns,
  }));
}

export function renderPaikarSummaryBodyHtml(
  data: PaikarTotalSummaryData,
  paperSize: PaikarSummaryPaperSize = 'A4'
): string {
  const normalizedSize: PaikarSummaryPaperSize = paperSize === 'A3' ? 'A3' : 'A4';
  const isA3 = normalizedSize === 'A3';
  const pages = packPaikarSummaryPages(data.rows, normalizedSize);
  const sortedDates =
    data.selectedDates && data.selectedDates.length > 0 ? Array.from(new Set(data.selectedDates)).sort() : [];
  const isMultiDay = sortedDates.length > 1;
  const displayDateText = isMultiDay
    ? `${formatKotiyanDateWithDash(sortedDates[0])} থেকে ${formatKotiyanDateWithDash(sortedDates[sortedDates.length - 1])}`
    : toDisplayDate(data.formattedDate, true) || data.formattedDate;
  const weekdayName = isMultiDay
    ? `${toBengaliNumber(sortedDates.length)} দিন`
    : getBengaliWeekdayName(data.formattedDate);

  const dateListBoxHtml = isMultiDay
    ? `
      <div class="ps-date-list-box">
        <span class="ps-date-list-title">কোটিয়ানের তারিখসমূহ:</span>
        <span class="ps-date-list-items">
          ${sortedDates
            .map((dk) => {
              const wd = getBengaliWeekdayName(dk);
              const dt = formatKotiyanDateWithDash(dk);
              return `<span class="ps-date-list-item">${escapeHtml(wd ? `${wd}, ${dt}` : dt)}</span>`;
            })
            .join('')}
        </span>
      </div>
    `
    : '';

  const titleText =
    data.isFiltered && data.kachiNames.length > 0
      ? `পাইকারভিত্তিক মোট টাকার হিসাব (${toBengaliNumber(data.kachiNames.length)}টি কাঁচি)`
      : 'পাইকারভিত্তিক মোট টাকার হিসাব';

  return pages
    .map((page) => {
      const pageBadgeHtml =
        page.totalPages > 1
          ? `<span class="ps-page-num">পৃষ্ঠা: ${toBengaliNumber(page.pageIdx + 1)} / ${toBengaliNumber(page.totalPages)}</span>`
          : '';

      const headerHtml = `
        <div class="paikar-summary-header">
          <div class="ps-header-top-row">
            <div class="ps-header-title-wrap">
              <span class="ps-header-title">${escapeHtml(titleText)}</span>
              ${pageBadgeHtml}
            </div>
            <div class="ps-info-cell-date">
              <span class="ps-lbl">তারিখ:</span>
              <span class="ps-date-val">${escapeHtml(displayDateText)}</span>${weekdayName ? ` <span class="ps-weekday-val">${escapeHtml(weekdayName)}</span>` : ''}
            </div>
          </div>
          ${page.pageIdx === 0 ? dateListBoxHtml : ''}
        </div>
      `;

      let columnsHtml = '';
      if (data.rows.length === 0) {
        columnsHtml = `
          <div class="ps-empty-notice">
            নির্বাচিত খতিয়ানে কোনো পাইকারের হিসাব পাওয়া যায়নি
          </div>
        `;
      } else {
        const colsMarkup = page.columns
          .map((colRows) => {
            if (colRows.length === 0) {
              return `<div class="ps-col-spacer" aria-hidden="true"></div>`;
            }
            const tbodyHtml = colRows
              .map(
                (row) => `
                <tr>
                  <td class="ps-col-name">${escapeHtml(row.customerName)}</td>
                  <td class="ps-col-total">${formatPrintNumberBengali(row.totalAmount)}</td>
                </tr>
              `
              )
              .join('');

            return `
              <div class="ps-col-box">
                <table class="paikar-summary-table">
                  <thead>
                    <tr>
                      <th class="ps-col-name">পাইকারের নাম</th>
                      <th class="ps-col-total">মোট টাকা</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${tbodyHtml}
                  </tbody>
                </table>
              </div>
            `;
          })
          .join('');

        columnsHtml = `
          <div class="paikar-summary-columns ${isA3 ? 'cols-a3' : 'cols-a4'}">
            ${colsMarkup}
          </div>
        `;
      }

      const footerHtml = page.isLastPage
        ? `
          <div class="paikar-summary-grand-total-bar">
            <span class="ps-grand-count">মোট পাইকার: ${toBengaliNumber(data.rows.length)} জন</span>
            <div class="ps-grand-right">
              <span class="ps-grand-lbl">সর্বমোট:</span>
              <span class="ps-grand-val">${formatPrintNumberBengali(data.grandTotal)}</span>
            </div>
          </div>
        `
        : '';

      return `
        <div class="paikar-summary-sheet ${isA3 ? 'paper-a3' : 'paper-a4'} page-${page.pageIdx} ${page.isLastPage ? 'is-last-sheet' : ''}">
          ${headerHtml}
          <div class="paikar-summary-body">
            ${columnsHtml}
          </div>
          ${footerHtml}
        </div>
      `;
    })
    .join('');
}

export function getPaikarSummaryPrintCss(paperSize: PaikarSummaryPaperSize = 'A4'): string {
  const isA3 = paperSize === 'A3';
  return `
  .paikar-summary-document {
    width: 100%;
    margin: 0 auto;
    color: #0f172a;
    font-family: 'Hind Siliguri', 'SolaimanLipi', 'Kalpurush', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  }
  .paikar-summary-sheet {
    box-sizing: border-box;
    width: 100%;
    max-width: ${isA3 ? '281mm' : '194mm'};
    min-height: 0;
    height: auto;
    display: block;
    margin: 0 auto;
    padding: 0;
    color: #0f172a;
    background: #ffffff;
    font-family: 'Hind Siliguri', 'SolaimanLipi', 'Kalpurush', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    page-break-inside: avoid;
    break-inside: avoid;
    zoom: var(--ps-sheet-zoom, 1);
  }
  .paikar-summary-sheet:first-child,
  .paikar-summary-sheet.page-0 {
    page-break-before: avoid;
    break-before: avoid;
  }
  .paikar-summary-sheet:not(.is-last-sheet):not(:last-child) {
    page-break-after: always;
    break-after: page;
  }
  .paikar-summary-sheet.is-last-sheet,
  .paikar-summary-sheet:last-child {
    page-break-after: avoid;
    break-after: avoid;
    margin-bottom: 0;
    padding-bottom: 0;
  }
  .paikar-summary-header {
    display: flex;
    flex-direction: column;
    gap: 4px;
    border-bottom: 1.5px solid #14532d;
    padding-bottom: 4px;
    margin-bottom: ${isA3 ? '3.5mm' : '3mm'};
    page-break-inside: avoid;
    break-inside: avoid;
    page-break-after: avoid;
    break-after: avoid;
  }
  .ps-header-top-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    width: 100%;
  }
  .ps-date-list-box {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 3px 7px;
    padding-top: 3px;
    border-top: 1px dashed #86efac;
    font-size: ${isA3 ? '11.5px' : '10.5px'};
    line-height: 1.3;
  }
  .ps-date-list-title {
    font-weight: 800;
    color: #14532d;
  }
  .ps-date-list-items {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 3px 6px;
  }
  .ps-date-list-item {
    font-weight: 700;
    color: #0f172a;
    background: #dcfce7;
    border: 1px solid #86efac;
    border-radius: 3px;
    padding: 0 5px;
    white-space: nowrap;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .ps-header-title-wrap {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .ps-header-title {
    font-size: ${isA3 ? '19.5px' : '17px'};
    font-weight: 800;
    color: #14532d;
    line-height: 1.2;
  }
  .ps-page-num {
    font-size: ${isA3 ? '13.5px' : '12px'};
    font-weight: 700;
    color: #166534;
    background: #f0fdf4;
    border: 1px solid #86efac;
    border-radius: 4px;
    padding: 1px 7px;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .ps-info-cell-date {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    white-space: nowrap;
  }
  .ps-info-cell-date .ps-lbl {
    font-size: ${isA3 ? '14.5px' : '13px'};
    font-weight: 700;
    color: #166534;
  }
  .ps-info-cell-date .ps-date-val {
    font-size: ${isA3 ? '16.5px' : '15px'};
    font-weight: 800;
    color: #0f172a;
    letter-spacing: 0.2px;
  }
  .ps-info-cell-date .ps-weekday-val {
    font-size: ${isA3 ? '14.5px' : '13px'};
    font-weight: 800;
    color: #14532d;
    background: #dcfce7;
    border: 1px solid #86efac;
    border-radius: 3px;
    padding: 0 6px;
    line-height: 1.25;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .paikar-summary-body {
    width: 100%;
    box-sizing: border-box;
  }
  .paikar-summary-columns {
    display: grid;
    width: 100%;
    align-items: start;
    box-sizing: border-box;
  }
  .paikar-summary-columns.cols-a3 {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    column-gap: 6mm;
  }
  .paikar-summary-columns.cols-a4 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: 7mm;
  }
  .ps-col-box,
  .ps-col-spacer {
    min-width: 0;
    width: 100%;
    box-sizing: border-box;
  }
  .paikar-summary-table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    border: 1.3px solid #166534;
    background: #ffffff;
  }
  .paikar-summary-table thead {
    display: table-header-group;
  }
  .paikar-summary-table tr {
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .paikar-summary-table th {
    background: #14532d;
    color: #ffffff;
    font-size: ${isA3 ? '16px' : '15px'};
    font-weight: 800;
    padding: ${isA3 ? '5.5px 9px' : '5px 8px'};
    border-bottom: 1.3px solid #14532d;
    border-right: 1px solid rgba(255, 255, 255, 0.28);
    line-height: 1.28;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .paikar-summary-table th:last-child {
    border-right: none;
  }
  .paikar-summary-table td {
    padding: ${isA3 ? '5px 9px' : '4.5px 8px'};
    font-size: ${isA3 ? '17.5px' : '16px'};
    border-bottom: 1px solid #cbd5e1;
    border-right: 1px solid #cbd5e1;
    color: #0f172a;
    vertical-align: middle;
    line-height: 1.32;
  }
  .paikar-summary-table td:last-child {
    border-right: none;
  }
  .paikar-summary-table tbody tr:last-child td {
    border-bottom: none;
  }
  .paikar-summary-table tbody tr:nth-child(even) {
    background: #f7fee7;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .paikar-summary-table .ps-col-name {
    width: 52%;
    text-align: left;
    font-size: ${isA3 ? '17.5px' : '16px'};
    font-weight: 700;
    padding-right: 8px;
    white-space: normal;
    word-break: break-word;
    overflow-wrap: break-word;
  }
  .paikar-summary-table th.ps-col-name {
    font-size: ${isA3 ? '16px' : '15px'};
    text-align: left;
  }
  .paikar-summary-table .ps-col-total {
    width: 48%;
    text-align: left;
    font-size: ${isA3 ? '18px' : '16.5px'};
    font-weight: 800;
    padding-left: 10px;
    padding-right: 12px;
    color: #14532d;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .paikar-summary-table th.ps-col-total {
    font-size: ${isA3 ? '16px' : '15px'};
    text-align: left;
    padding-left: 10px;
    color: #ffffff;
  }
  .ps-empty-notice {
    text-align: center;
    padding: 24px 16px;
    color: #64748b;
    font-size: 14px;
    font-weight: 600;
    border: 1px dashed #cbd5e1;
    border-radius: 6px;
  }
  .paikar-summary-grand-total-bar {
    margin-top: ${isA3 ? '3.5mm' : '3mm'};
    padding: ${isA3 ? '6px 12px' : '5px 10px'};
    background: #14532d;
    color: #ffffff;
    border-radius: 4px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    page-break-inside: avoid;
    break-inside: avoid;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .ps-grand-count {
    font-size: ${isA3 ? '14px' : '13px'};
    font-weight: 700;
    color: #dcfce7;
  }
  .ps-grand-right {
    display: inline-flex;
    align-items: baseline;
    gap: 10px;
  }
  .ps-grand-lbl {
    font-size: ${isA3 ? '16.5px' : '15.5px'};
    font-weight: 800;
    color: #ffffff;
  }
  .ps-grand-val {
    font-size: ${isA3 ? '19.5px' : '17.5px'};
    font-weight: 800;
    color: #ffffff;
    font-variant-numeric: tabular-nums;
  }
`;
}

export const PAIKAR_SUMMARY_PRINT_CSS = getPaikarSummaryPrintCss('A4');

export function buildStandalonePaikarSummaryHtml(
  data?: PaikarTotalSummaryData,
  paperSize: PaikarSummaryPaperSize = 'A4'
): string {
  const normalizedSize: PaikarSummaryPaperSize = paperSize === 'A3' ? 'A3' : 'A4';
  const isA3 = normalizedSize === 'A3';
  const summaryData = data || compilePaikarTotalSummaryData();
  const sheetsHtml = renderPaikarSummaryBodyHtml(summaryData, normalizedSize);
  const targetWidthMm = isA3 ? 281 : 194;
  const maxAllowedMm = isA3 ? 402 : 279;

  return `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8">
  <title>পাইকারভিত্তিক মোট টাকার হিসাব (${normalizedSize}) - ${escapeHtml(summaryData.formattedDate)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: ${isA3 ? 'A3 portrait' : 'A4 portrait'};
      margin: 7mm 8mm;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    html, body {
      width: 100%;
      min-height: 0;
      height: auto;
      margin: 0;
      padding: 0;
      background: #f8fafc;
      color: #0f172a;
      font-family: 'Hind Siliguri', 'SolaimanLipi', 'Kalpurush', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    @media print {
      html, body {
        background: #ffffff !important;
        min-height: 0 !important;
        height: auto !important;
        margin: 0 !important;
        padding: 0 !important;
      }
      .no-print {
        display: none !important;
      }
      .paikar-summary-screen-wrap {
        padding: 0 !important;
        margin: 0 !important;
        box-shadow: none !important;
        background: transparent !important;
        max-width: none !important;
      }
      .paikar-summary-sheet {
        min-height: 0 !important;
        height: auto !important;
        margin: 0 auto !important;
        padding: 0 !important;
        zoom: var(--ps-sheet-zoom, 1) !important;
      }
      .paikar-summary-sheet:not(.is-last-sheet):not(:last-child) {
        page-break-after: always !important;
        break-after: page !important;
      }
      .paikar-summary-sheet.is-last-sheet,
      .paikar-summary-sheet:last-child {
        page-break-after: avoid !important;
        break-after: avoid !important;
        margin-bottom: 0 !important;
        padding-bottom: 0 !important;
      }
    }
    @media screen {
      .paikar-summary-toolbar {
        position: sticky;
        top: 0;
        z-index: 100;
        background: rgba(248, 250, 252, 0.96);
        backdrop-filter: blur(4px);
        padding: 10px 16px;
        max-width: ${isA3 ? '297mm' : '210mm'};
        margin: 0 auto 12px auto;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
        border-bottom: 1.5px solid #cbd5e1;
        border-radius: 0 0 8px 8px;
        box-shadow: 0 2px 6px rgba(0,0,0,0.05);
      }
      .ps-tool-btn {
        font-family: inherit;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 7px 14px;
        font-size: 13px;
        font-weight: 700;
        border-radius: 6px;
        cursor: pointer;
        border: none;
      }
      .ps-tool-btn-primary {
        background: #15803d;
        color: #ffffff;
      }
      .ps-tool-btn-close {
        background: #e2e8f0;
        color: #334155;
      }
      .paikar-summary-screen-wrap {
        max-width: ${isA3 ? '297mm' : '210mm'};
        margin: 10px auto 30px auto;
        padding: 0 4px;
      }
      .paikar-summary-sheet {
        background: #ffffff;
        padding: 7mm 8mm;
        margin: 0 auto 16px auto;
        box-shadow: 0 4px 14px rgba(0,0,0,0.06);
        border-radius: 6px;
      }
    }
    ${getPaikarSummaryPrintCss(normalizedSize)}
  </style>
</head>
<body>
  <div class="paikar-summary-toolbar no-print print:hidden!">
    <div style="display: flex; align-items: center; gap: 10px;">
      <button type="button" class="ps-tool-btn ps-tool-btn-primary" onclick="window.print()">
        প্রিন্ট করুন (${normalizedSize})
      </button>
      <span style="font-size: 12.5px; font-weight: 700; color: #166534; background: #eefdf2; border: 1px solid #86efac; padding: 4px 10px; border-radius: 4px;">
        পাইকারভিত্তিক মোট টাকার হিসাব • <strong>${normalizedSize} (${isA3 ? '৩ কলাম' : '২ কলাম'})</strong>
      </span>
    </div>
    <button type="button" class="ps-tool-btn ps-tool-btn-close" onclick="window.close()">
      উইন্ডো বন্ধ করুন
    </button>
  </div>
  <div class="paikar-summary-screen-wrap">
    <div class="paikar-summary-document">
      ${sheetsHtml}
    </div>
  </div>
  <script>
    (function() {
      var printFired = false;
      var printScheduled = false;
      var targetWidthMm = ${targetWidthMm};
      var maxAllowedMm = ${maxAllowedMm};
      function fitPaikarSummarySheetsToPage() {
        try {
          var sheets = document.querySelectorAll('.paikar-summary-sheet');
          if (!sheets || !sheets.length) return;
          for (var i = 0; i < sheets.length; i++) {
            var s = sheets[i];
            var prevW = s.style.width;
            var prevMW = s.style.maxWidth;
            var prevPad = s.style.padding;
            s.style.removeProperty('--ps-sheet-zoom');
            s.style.width = targetWidthMm + 'mm';
            s.style.maxWidth = targetWidthMm + 'mm';
            s.style.padding = '0';
            var rect = s.getBoundingClientRect();
            var pxPerMm = rect.width > 0 ? (rect.width / targetWidthMm) : (96 / 25.4);
            var maxAllowedPx = maxAllowedMm * pxPerMm;
            if (rect.height > maxAllowedPx && rect.height > 0) {
              var ratio = Math.max(0.65, Math.floor((maxAllowedPx / rect.height) * 0.995 * 10000) / 10000);
              s.style.setProperty('--ps-sheet-zoom', String(ratio));
            }
            s.style.width = prevW;
            s.style.maxWidth = prevMW;
            s.style.padding = prevPad;
          }
        } catch (err) {}
      }
      function triggerSummaryPrint() {
        if (printFired) return;
        printFired = true;
        fitPaikarSummarySheetsToPage();
        try {
          window.focus();
          window.print();
        } catch (err) {}
      }
      function scheduleSummaryPrint() {
        if (printScheduled) return;
        printScheduled = true;
        var fontsReady = (document.fonts && document.fonts.ready)
          ? Promise.race([
              document.fonts.ready,
              new Promise(function(resolve) { setTimeout(resolve, 1200); })
            ])
          : Promise.resolve();
        fontsReady.then(function() {
          fitPaikarSummarySheetsToPage();
          setTimeout(triggerSummaryPrint, 180);
        });
      }
      window.addEventListener('beforeprint', fitPaikarSummarySheetsToPage);
      if (document.readyState === 'complete') {
        scheduleSummaryPrint();
      } else {
        window.addEventListener('load', scheduleSummaryPrint);
      }
    })();
  </script>
</body>
</html>`;
}

function fitPaikarSummaryInPageSheets(container: HTMLElement, paperSize: PaikarSummaryPaperSize): void {
  if (typeof document === 'undefined' || !container) return;
  const sheets = Array.from(container.querySelectorAll('.paikar-summary-sheet')) as HTMLElement[];
  if (sheets.length === 0) return;

  const isA3 = paperSize === 'A3';
  const targetWidthMm = isA3 ? 281 : 194;
  const maxAllowedMm = isA3 ? 402 : 279;

  const prevCssText = container.style.cssText;
  const prevClassName = container.className;
  container.classList.add('is-measuring-summary-sheets');
  container.style.cssText = `display: block !important; position: fixed !important; left: -99999px !important; top: 0 !important; visibility: hidden !important; width: ${targetWidthMm}mm !important; max-width: ${targetWidthMm}mm !important; margin: 0 !important; padding: 0 !important; box-sizing: border-box !important;`;

  try {
    const measuredWidthPx = container.getBoundingClientRect().width;
    if (measuredWidthPx > 0) {
      const pxPerMm = measuredWidthPx / targetWidthMm;
      const maxAllowedPx = maxAllowedMm * pxPerMm;
      for (const sheet of sheets) {
        sheet.style.removeProperty('--ps-sheet-zoom');
        sheet.style.width = `${targetWidthMm}mm`;
        sheet.style.maxWidth = `${targetWidthMm}mm`;
        sheet.style.padding = '0';
        const h = sheet.getBoundingClientRect().height;
        if (h > maxAllowedPx && h > 0) {
          const ratio = Math.max(0.65, Math.floor((maxAllowedPx / h) * 0.995 * 10000) / 10000);
          sheet.style.setProperty('--ps-sheet-zoom', String(ratio));
        }
        sheet.style.removeProperty('width');
        sheet.style.removeProperty('max-width');
        sheet.style.removeProperty('padding');
      }
    }
  } finally {
    container.style.cssText = prevCssText;
    container.className = prevClassName;
  }
}

export function renderPaikarSummaryPrintContainer(
  data?: PaikarTotalSummaryData,
  paperSize: PaikarSummaryPaperSize = 'A4'
): void {
  if (typeof document === 'undefined') return;
  const container = document.getElementById('kotiyan-summary-print-container');
  if (!container) return;

  const normalizedSize: PaikarSummaryPaperSize = paperSize === 'A3' ? 'A3' : 'A4';
  const isA3 = normalizedSize === 'A3';
  container.className = `kotiyan-summary-print-container print-only ${isA3 ? 'paper-a3' : 'paper-a4'} hidden! print:block!`;

  let styleEl = document.getElementById('kotiyan-summary-dynamic-page-style') as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'kotiyan-summary-dynamic-page-style';
    document.head.appendChild(styleEl);
  }
  const summaryCss = getPaikarSummaryPrintCss(normalizedSize);
  styleEl.textContent = `
    #kotiyan-summary-print-container.is-measuring-summary-sheets {
      display: block !important;
    }
    ${summaryCss}
    @media print {
      html, body, body.is-printing-kotiyan-summary {
        margin: 0 !important;
        padding: 0 !important;
        min-height: 0 !important;
        height: auto !important;
      }
      @page {
        size: ${isA3 ? 'A3 portrait' : 'A4 portrait'};
        margin: 7mm 8mm;
      }
      ${summaryCss}
      .paikar-summary-sheet {
        min-height: 0 !important;
        height: auto !important;
        zoom: var(--ps-sheet-zoom, 1) !important;
      }
      .paikar-summary-sheet:not(.is-last-sheet):not(:last-child) {
        page-break-after: always !important;
        break-after: page !important;
      }
      .paikar-summary-sheet.is-last-sheet,
      .paikar-summary-sheet:last-child {
        page-break-after: avoid !important;
        break-after: avoid !important;
        margin-bottom: 0 !important;
        padding-bottom: 0 !important;
      }
    }
  `;

  const summaryData = data || compilePaikarTotalSummaryData();
  container.innerHTML = `<div class="paikar-summary-document">${renderPaikarSummaryBodyHtml(summaryData, normalizedSize)}</div>`;
  fitPaikarSummaryInPageSheets(container, normalizedSize);
}

let isInitializingSummaryPrint = false;

export function handlePaikarTotalSummaryPrint(
  e?: Event,
  requestedPaperSize?: PaikarSummaryPaperSize,
  source?: 'toka' | 'kotiyan'
): void {
  if (e) {
    if (typeof e.preventDefault === 'function') e.preventDefault();
    if (typeof e.stopPropagation === 'function') e.stopPropagation();
  }

  if (!storageService.canPerformAction('kotiyan', 'print')) {
    showToast('খতিয়ান প্রিন্ট করার অনুমতি নেই।', 'warning');
    return;
  }

  const normalizedSize: PaikarSummaryPaperSize = requestedPaperSize === 'A3' ? 'A3' : 'A4';

  let printWin: Window | null = null;
  try {
    printWin = window.open('', '_blank');
  } catch (wErr) {
    console.warn('[KOTIYAN SUMMARY PRINT] window.open blocked or failed:', wErr);
    printWin = null;
  }

  if (isInitializingSummaryPrint) {
    if (printWin && !printWin.closed) {
      try { printWin.close(); } catch {}
    }
    return;
  }
  isInitializingSummaryPrint = true;

  const btnIds = ['btn-print-kotiyan-summary', 'btn-print-kotiyan-summary-a3', 'btn-toka-summary-a3', 'btn-toka-summary-a4'];
  const activeBtnStates: Array<{ btn: HTMLButtonElement; orig: string }> = [];
  btnIds.forEach((id) => {
    const b = document.getElementById(id) as HTMLButtonElement | null;
    if (b) {
      activeBtnStates.push({ btn: b, orig: b.innerHTML });
      b.disabled = true;
    }
  });

  try {
    let targetDateOpt: string | undefined = undefined;
    let filterKachiIdsOpt: string[] | null | undefined = undefined;
    if (source === 'toka') {
      const tokaScope = getTokaDateFilterState();
      if (tokaScope.mode === 'custom' && tokaScope.customDate) {
        targetDateOpt = tokaScope.customDate;
      } else if (tokaScope.mode === 'today') {
        targetDateOpt = toCanonicalDateKey(new Date());
      } else {
        targetDateOpt = 'all';
      }
      filterKachiIdsOpt = null;
    }

    const summaryData = compilePaikarTotalSummaryData(targetDateOpt, filterKachiIdsOpt);
    renderPaikarSummaryPrintContainer(summaryData, normalizedSize);
    const standaloneHtml = buildStandalonePaikarSummaryHtml(summaryData, normalizedSize);

    let printedInPopup = false;
    if (printWin && !printWin.closed) {
      try {
        printWin.document.open();
        printWin.document.write(standaloneHtml);
        printWin.document.close();
        printWin.focus();
        printedInPopup = true;
      } catch (winWriteErr) {
        console.warn('[KOTIYAN SUMMARY PRINT] Popup write failed, falling back to in-page:', winWriteErr);
        printedInPopup = false;
      }
    }

    if (!printedInPopup) {
      const kotiyanView = document.getElementById('view-kotiyan');
      document.body.classList.remove('is-printing-chalan', 'is-printing-pos-memo', 'is-printing-kotiyan');
      document.body.classList.add('is-printing-kotiyan-summary');
      if (kotiyanView) kotiyanView.classList.add('printing-summary-mode');

      setTimeout(() => {
        const cleanup = () => {
          document.body.classList.remove('is-printing-kotiyan-summary');
          if (kotiyanView) kotiyanView.classList.remove('printing-summary-mode');
          window.removeEventListener('afterprint', cleanup);
        };
        window.addEventListener('afterprint', cleanup);

        try {
          const fallbackContainer = document.getElementById('kotiyan-summary-print-container');
          if (fallbackContainer) {
            fitPaikarSummaryInPageSheets(fallbackContainer, normalizedSize);
          }
          window.focus();
          window.print();
        } catch (printErr) {
          console.error('[KOTIYAN SUMMARY PRINT] in-page print failed:', printErr);
        } finally {
          setTimeout(cleanup, 2500);
        }
      }, 120);
    }

    setTimeout(() => {
      activeBtnStates.forEach(({ btn, orig }) => {
        btn.disabled = false;
        btn.innerHTML = orig;
      });
      isInitializingSummaryPrint = false;
    }, 600);
  } catch (err) {
    console.error('[KOTIYAN SUMMARY PRINT] error:', err);
    if (printWin && !printWin.closed) try { printWin.close(); } catch {}
    activeBtnStates.forEach(({ btn, orig }) => {
      btn.disabled = false;
      btn.innerHTML = orig;
    });
    isInitializingSummaryPrint = false;
  }
}

let isTransferringKotiyanToBaki = false;

/**
 * Handle ONE button click to transfer all wholesalers' Kotiyan totals to Due ledger
 */
export function handleTransferAllKotiyanToDue(): void {
  if (!storageService.canUseKotiyanToBaki() || !storageService.canPerformAction('kotiyan', 'manage')) {
    showToast('অননুমোদিত: খতিয়ান থেকে বাকি হিসাবে পাঠানোর অনুমতি নেই।', 'error');
    return;
  }
  if (isTransferringKotiyanToBaki) {
    showToast('খতিয়ান থেকে বাকি এন্ট্রি প্রক্রিয়াধীন রয়েছে। অনুগ্রহ করে অপেক্ষা করুন।', 'warning');
    return;
  }

  const scope = getKotiyanDateFilterState();
  const { customerMap, filteredKachis, fromDate, toDate, isFiltered } = compileKotiyanCustomerData();
  const dateInput = document.getElementById('kotiyan-transfer-date-input') as HTMLInputElement | null;
  const chosenDate = (dateInput?.value || '').trim() || getFormattedBengaliDate();

  const items = Array.from(customerMap.values()).map((g) => ({
    customerId: g.customerId,
    customerName: g.customerName,
    totalAmount: g.totalAmount,
  }));

  const identityOptions = {
    scopeKey: isFiltered
      ? `${scope.scopeKey}::subset:${filteredKachis.map((k) => k.id).sort().join(',')}`
      : scope.scopeKey,
    canonicalDateKey: fromDate === toDate ? fromDate : '',
    kachiIds: filteredKachis.map((k) => k.id),
  };

  isTransferringKotiyanToBaki = true;
  const transferBtn = document.getElementById('btn-transfer-kotiyan-all') as HTMLButtonElement | null;
  if (transferBtn) {
    transferBtn.disabled = true;
    transferBtn.style.opacity = '0.7';
  }

  let shouldRender = false;
  try {
    const res = storageService.transferAllKotiyanTotalsToDue(items, chosenDate, identityOptions);
    if (res.alreadyInProgress) {
      showToast(res.message, 'warning');
    } else if (res.alreadyTransferred) {
      showToast(res.message, 'warning');
      shouldRender = true;
    } else if (res.success) {
      showToast(res.message, 'success');
      shouldRender = true;
    } else {
      showToast(res.message, 'error');
      shouldRender = true;
    }
  } finally {
    isTransferringKotiyanToBaki = false;
  }
  if (shouldRender) {
    renderKotiyanView();
  }
}

export function handleReopenKotiyanPosting(postingIdOrScopeKey: string): void {
  if (!storageService.canUseKotiyanToBaki() || !storageService.canPerformAction('kotiyan', 'manage')) {
    showToast('অননুমোদিত: খতিয়ান বাকি এন্ট্রি সংশোধনের অনুমতি নেই।', 'error');
    return;
  }
  const sessRole = authService.getCurrentUser()?.role;
  if (sessRole && sessRole !== 'platform_super_admin' && sessRole !== 'arot_admin') {
    showToast('অননুমোদিত: শুধুমাত্র আড়ত অ্যাডমিন বা সুপার অ্যাডমিন এই সংশোধন করতে পারবেন।', 'error');
    return;
  }
  const confirmed =
    typeof window !== 'undefined' && typeof window.confirm === 'function'
      ? window.confirm(
          'আপনি কি নিশ্চিত যে এই খতিয়ানের পূর্বের বাকি এন্ট্রি বাতিল করে পুনরায় সংশোধন ও পাঠানোর জন্য খুলতে চান?'
        )
      : true;
  if (!confirmed) return;

  const res = storageService.reopenPostedKotiyanForCorrection(
    postingIdOrScopeKey,
    'অ্যাডমিন কর্তৃক খতিয়ান বাকি এন্ট্রি সংশোধন'
  );
  if (res.success) {
    showToast(res.message, 'success');
    renderKotiyanView();
  } else {
    showToast(res.message, 'error');
  }
}

/**
 * Open modal to correct Kotiyan transfer date
 */
export function openCorrectKotiyanDateModal(): void {
  if (!storageService.canUseKotiyanToBaki() || !storageService.canPerformAction('kotiyan', 'manage')) {
    showToast('অননুমোদিত: খতিয়ান থেকে বাকি এন্ট্রির তারিখ সংশোধনের অনুমতি নেই।', 'error');
    return;
  }
  const modal = document.getElementById('modal-correct-kotiyan-date');
  if (!modal) return;
  const oldDateInput = document.getElementById('correct-kotiyan-old-date') as HTMLInputElement | null;
  const newDateInput = document.getElementById('correct-kotiyan-new-date') as HTMLInputElement | null;
  const defaultDate = getFormattedBengaliDate();
  if (oldDateInput) oldDateInput.value = defaultDate;
  if (newDateInput) newDateInput.value = defaultDate;
  modal.classList.add('active');
}

export function closeCorrectKotiyanDateModal(): void {
  const modal = document.getElementById('modal-correct-kotiyan-date');
  if (modal) modal.classList.remove('active');
}

export function confirmCorrectKotiyanDate(): void {
  if (!storageService.canUseKotiyanToBaki() || !storageService.canPerformAction('kotiyan', 'manage')) {
    showToast('অননুমোদিত: তারিখ সংশোধনের অনুমতি নেই।', 'error');
    closeCorrectKotiyanDateModal();
    return;
  }
  const oldDateInput = document.getElementById('correct-kotiyan-old-date') as HTMLInputElement | null;
  const newDateInput = document.getElementById('correct-kotiyan-new-date') as HTMLInputElement | null;
  const oldDate = (oldDateInput?.value || '').trim();
  const newDate = (newDateInput?.value || '').trim();

  if (!oldDate || !newDate) {
    showToast('অনুগ্রহ করে সঠিক পুরাতন ও নতুন তারিখ দিন', 'error');
    return;
  }
  if (oldDate === newDate) {
    showToast('পুরাতন ও নতুন তারিখ একই', 'warning');
    closeCorrectKotiyanDateModal();
    return;
  }

  const res = storageService.correctKotiyanTransferredDate(oldDate, newDate);
  if (res.success) {
    showToast(res.message, 'success');
    closeCorrectKotiyanDateModal();
    renderKotiyanView();
  } else {
    showToast(res.message, 'error');
  }
}

let editingKotiyanKachiId: string | null = null;
let editingKotiyanRowId: string | null = null;

export function openEditKotiyanRowModal(kachiId: string, rowId: string): void {
  if (!storageService.canPerformAction('kotiyan', 'edit')) {
    toast.warning('অননুমোদিত: আপনার অ্যাকাউন্টে খতিয়ান এন্ট্রি সম্পাদনার অনুমতি নেই।');
    return;
  }
  const kachi = storageService.findKachiById(kachiId);
  if (!kachi || !storageService.canAccessKachiForCurrentUser(kachi)) {
    showToast('অননুমোদিত: অন্য স্টাফের কাঁচি সম্পাদনা করা যাবে না।', 'error');
    return;
  }
  const row = kachi.rows.find((r) => r.id === rowId);
  if (!row || !storageService.canAccessRowForCurrentUser(row, kachi)) {
    showToast('অননুমোদিত: অন্য স্টাফের সারি সম্পাদনা করা যাবে না।', 'error');
    return;
  }

  editingKotiyanKachiId = kachiId;
  editingKotiyanRowId = rowId;

  const modal = document.getElementById('modal-edit-kotiyan-row');
  if (!modal) return;

  const kachiEl = document.getElementById('edit-kotiyan-kachi-name');
  if (kachiEl) kachiEl.textContent = kachi.name;

  const dateEl = document.getElementById('edit-kotiyan-date');
  if (dateEl) dateEl.textContent = kachi.date || '-';

  // Customer name cannot be changed: displayed as read-only
  const custNameEl = document.getElementById('edit-kotiyan-cust-name');
  if (custNameEl) custNameEl.textContent = row.customer || 'পাইকার';

  // Only Bira and Rate are editable
  const qtyInput = document.getElementById('edit-kotiyan-bira') as HTMLInputElement | null;
  if (qtyInput) qtyInput.value = row.quantity !== '' && row.quantity !== undefined ? toBengaliNumber(row.quantity) : '';

  const rateInput = document.getElementById('edit-kotiyan-rate') as HTMLInputElement | null;
  if (rateInput) rateInput.value = row.rate !== '' && row.rate !== undefined ? toBengaliNumber(row.rate) : '';

  const noteInput = document.getElementById('edit-kotiyan-reason') as HTMLInputElement | null;
  if (noteInput) noteInput.value = row.note || '';

  handleKotiyanEditCalc();

  modal.classList.add('active');
  setTimeout(() => {
    if (qtyInput) qtyInput.focus();
  }, 60);
}

export function closeEditKotiyanRowModal(): void {
  const modal = document.getElementById('modal-edit-kotiyan-row');
  if (modal) modal.classList.remove('active');
  editingKotiyanKachiId = null;
  editingKotiyanRowId = null;
}

export function handleKotiyanEditCalc(): void {
  const qtyInput = document.getElementById('edit-kotiyan-bira') as HTMLInputElement | null;
  const rateInput = document.getElementById('edit-kotiyan-rate') as HTMLInputElement | null;
  const totalInput = document.getElementById('edit-kotiyan-total') as HTMLInputElement | null;

  const rawQty = parseBengaliOrEnglishNumber(qtyInput?.value || '');
  const rawRate = parseBengaliOrEnglishNumber(rateInput?.value || '');
  const qty = typeof rawQty === 'number' ? rawQty : 0;
  const rate = typeof rawRate === 'number' ? rawRate : 0;
  const total = calculateRowTotal(qty, rate);

  if (totalInput) {
    totalInput.value = '৳ ' + toBengaliNumber(total.toLocaleString('en-US'));
  }
}

export function confirmEditKotiyanRow(): void {
  if (!storageService.canPerformAction('kotiyan', 'edit')) {
    toast.warning('অননুমোদিত: আপনার অ্যাকাউন্টে খতিয়ান এন্ট্রি সম্পাদনার অনুমতি নেই।');
    return;
  }
  if (!editingKotiyanKachiId || !editingKotiyanRowId) return;

  const kachi = storageService.findKachiById(editingKotiyanKachiId);
  const row = kachi?.rows.find((r) => r.id === editingKotiyanRowId);
  if (!kachi || !row || !storageService.canAccessKachiForCurrentUser(kachi) || !storageService.canAccessRowForCurrentUser(row, kachi)) {
    showToast('অননুমোদিত: অন্য স্টাফের সারি সম্পাদনা করা যাবে না।', 'error');
    return;
  }

  const qtyInput = document.getElementById('edit-kotiyan-bira') as HTMLInputElement | null;
  const rateInput = document.getElementById('edit-kotiyan-rate') as HTMLInputElement | null;
  const noteInput = document.getElementById('edit-kotiyan-reason') as HTMLInputElement | null;

  const rawQty = parseBengaliOrEnglishNumber(qtyInput?.value || '');
  const rawRate = parseBengaliOrEnglishNumber(rateInput?.value || '');
  const qty = typeof rawQty === 'number' ? rawQty : 0;
  const rate = typeof rawRate === 'number' ? rawRate : 0;
  const total = calculateRowTotal(qty, rate);

  // Preserve existing customer name intact
  const res = storageService.updateKotiyanRow(editingKotiyanKachiId, editingKotiyanRowId, {
    customer: row.customer,
    customerId: row.customerId,
    quantity: qty,
    rate: rate,
    total,
    note: (noteInput?.value || '').trim()
  });

  if (res.success) {
    showToast(res.message, 'success');
    closeEditKotiyanRowModal();
    renderKotiyanView();
  } else {
    showToast(res.message, 'error');
  }
}


/**
 * Admin Live Dashboard Manager
 * Provides centralized real-time monitoring of staff assignments, active kachis,
 * sync queue health, and transparent offline-first status.
 */

import { toast } from 'sonner';
import { icon } from '@/src/lib/icons';
import { storageService } from '../../services/storage/storageService';
import { authService } from '../../services/auth/authService';
import { syncService } from '../../services/sync/syncService';
import {
  toBengaliNumber,
  getFormattedBengaliDate,
  getFormattedBengaliTime,
  escapeHtml,
  formatPrintNumberBengali,
  parseBengaliOrEnglishNumber,
  toCanonicalDateKey,
  toDisplayDate,
} from '../../utils/bengali';
import { formatCurrency, formatCustomerCode, calculateRowTotal } from '../../utils/calculations';
import { switchView } from '../common/navigation';
import { showToast } from '../baki/bakiManager';
import { compileKotiyanCustomerData, setKotiyanKachiFilter, setKotiyanDateRange } from '../kotiyan/kotiyanManager';

export type DashboardDateFilterMode = 'today' | 'range';

let currentDashboardDateFilterMode: DashboardDateFilterMode = 'today';
let currentDashboardFromDate: string = toCanonicalDateKey(new Date());
let currentDashboardToDate: string = toCanonicalDateKey(new Date());
let adminKachiStaffFilter: string = 'all';
const DASHBOARD_KACHI_PAGE_SIZE = 30;
let dashboardKachiLimit = DASHBOARD_KACHI_PAGE_SIZE;

// Multi-Kachi selection state for Kotiyan
const selectedKachiIdsForKotiyan = new Set<string>();

export function loadMoreDashboardKachis(): void {
  dashboardKachiLimit += DASHBOARD_KACHI_PAGE_SIZE;
  renderAdminDashboard();
}

function formatDashboardDateWithDash(dateInput: string): string {
  const canonical = toCanonicalDateKey(dateInput);
  if (!canonical) return toDisplayDate(dateInput, true);
  return toDisplayDate(canonical, true).replace(/\//g, '-');
}

export function getDashboardDateFilterState(): {
  mode: DashboardDateFilterMode;
  fromDate: string;
  toDate: string;
  isMultiDay: boolean;
  displayDate: string;
} {
  const todayKey = toCanonicalDateKey(new Date());
  if (currentDashboardDateFilterMode === 'today') {
    return {
      mode: 'today',
      fromDate: todayKey,
      toDate: todayKey,
      isMultiDay: false,
      displayDate: toDisplayDate(todayKey, true),
    };
  }
  const f = toCanonicalDateKey(currentDashboardFromDate) || toCanonicalDateKey(currentDashboardToDate) || todayKey;
  const t = toCanonicalDateKey(currentDashboardToDate) || f;
  const [fromKey, toKey] = f <= t ? [f, t] : [t, f];
  const isMultiDay = Boolean(fromKey && toKey && fromKey !== toKey);
  return {
    mode: 'range',
    fromDate: fromKey,
    toDate: toKey,
    isMultiDay,
    displayDate: isMultiDay
      ? `${formatDashboardDateWithDash(fromKey)} থেকে ${formatDashboardDateWithDash(toKey)}`
      : toDisplayDate(fromKey, true),
  };
}

function getDashboardDateFilteredKachis() {
  const scope = getDashboardDateFilterState();
  const rawKachis = storageService.getKachis({ fromDate: scope.fromDate, toDate: scope.toDate });
  return authService.isAuthenticated()
    ? rawKachis.filter((k) => storageService.canAccessKachiForCurrentUser(k))
    : rawKachis;
}

function pruneSelectionToVisibleDashboardKachis(): void {
  const visibleIds = new Set(getDashboardDateFilteredKachis().map((k) => k.id));
  for (const id of Array.from(selectedKachiIdsForKotiyan)) {
    if (!visibleIds.has(id)) {
      selectedKachiIdsForKotiyan.delete(id);
    }
  }
}

export function setDashboardDateFilter(mode: DashboardDateFilterMode, shouldRender: boolean = true): void {
  const todayKey = toCanonicalDateKey(new Date());
  currentDashboardDateFilterMode = mode === 'range' ? 'range' : 'today';
  dashboardKachiLimit = DASHBOARD_KACHI_PAGE_SIZE;
  if (currentDashboardDateFilterMode === 'today') {
    currentDashboardFromDate = todayKey;
    currentDashboardToDate = todayKey;
  } else {
    if (!toCanonicalDateKey(currentDashboardFromDate)) currentDashboardFromDate = todayKey;
    if (!toCanonicalDateKey(currentDashboardToDate)) currentDashboardToDate = currentDashboardFromDate;
  }
  pruneSelectionToVisibleDashboardKachis();
  if (shouldRender) {
    renderAdminDashboard();
  }
}

export function setDashboardDateRange(fromDate: string, toDate: string, shouldRender: boolean = true): void {
  const todayKey = toCanonicalDateKey(new Date());
  const f = toCanonicalDateKey(fromDate);
  const t = toCanonicalDateKey(toDate);
  if (!f && !t) {
    setDashboardDateFilter('today', shouldRender);
    return;
  }
  const start = f || t || todayKey;
  const end = t || f || todayKey;
  const [minKey, maxKey] = start <= end ? [start, end] : [end, start];
  currentDashboardDateFilterMode = 'range';
  dashboardKachiLimit = DASHBOARD_KACHI_PAGE_SIZE;
  currentDashboardFromDate = minKey;
  currentDashboardToDate = maxKey;
  pruneSelectionToVisibleDashboardKachis();
  if (shouldRender) {
    renderAdminDashboard();
  }
}

export function applyDashboardDateRange(changedField?: 'from' | 'to'): void {
  const fromInput = document.getElementById('dash-from-date-input') as HTMLInputElement | null;
  const toInput = document.getElementById('dash-to-date-input') as HTMLInputElement | null;
  const rawFrom = (fromInput?.value || '').trim();
  const rawTo = (toInput?.value || '').trim();

  if (!rawFrom && !rawTo) {
    setDashboardDateFilter('today', true);
    return;
  }

  let f = toCanonicalDateKey(rawFrom);
  let t = toCanonicalDateKey(rawTo);

  if (!f && t) f = t;
  if (!t && f) t = f;
  if (!f && !t) {
    setDashboardDateFilter('today', true);
    return;
  }

  if (f > t) {
    if (changedField === 'from') {
      showToast('শুরু তারিখ শেষ তারিখের পরে হতে পারবে না।', 'warning');
      f = t;
    } else if (changedField === 'to') {
      f = t;
    } else {
      [f, t] = [t, f];
    }
  }

  if (fromInput) {
    fromInput.value = f;
    fromInput.max = t;
  }
  if (toInput) {
    toInput.value = t;
  }

  currentDashboardDateFilterMode = 'range';
  dashboardKachiLimit = DASHBOARD_KACHI_PAGE_SIZE;
  currentDashboardFromDate = f;
  currentDashboardToDate = t;
  pruneSelectionToVisibleDashboardKachis();
  renderAdminDashboard();
}

function renderDashboardDateFilterBarHtml(scope: ReturnType<typeof getDashboardDateFilterState>): string {
  const isToday = scope.mode === 'today';
  const indicatorText = isToday
    ? `প্রদর্শন: আজকের কাঁচি (${scope.displayDate})`
    : `প্রদর্শন: ${scope.displayDate}`;

  return `
    <div class="dashboard-date-filter-bar no-print print:hidden!" style="display: flex; align-items: center; justify-content: space-between; gap: 10px; background: #ffffff; border: 1.5px solid #dcfce7; border-radius: 8px; padding: 10px 16px; margin-bottom: 18px; flex-wrap: wrap; box-shadow: 0 1px 3px rgba(0,0,0,0.03);">
      <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
        <span style="font-size: 14px; font-weight: 800; color: #166534;">${icon('calendar')} তারিখ ফিল্টার:</span>
        <button
          type="button"
          id="dash-filter-btn-today"
          class="btn-date-filter${isToday ? ' active' : ''} not-print:[#view-toka_&]:py-1.5! not-print:[#view-toka_&]:px-3.5! not-print:[#view-toka_&]:text-[14.5px]! not-print:[#view-toka_&]:font-bold!"
          onclick="window.setDashboardDateFilter('today')"
          style="border: 1.5px solid #16a34a; border-radius: 6px; background: ${isToday ? '#15803d' : '#ffffff'}; color: ${isToday ? '#ffffff' : '#166534'}; padding: 6px 14px; font-size: 13.5px; font-weight: 700; cursor: pointer;"
        >
          আজকের কাঁচি
        </button>
        <div
          id="dash-date-range-wrap"
          style="display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; background: ${!isToday ? '#f0fdf4' : '#ffffff'}; border: 1.5px solid ${!isToday ? '#15803d' : '#cbd5e1'}; border-radius: 6px; padding: 3px 10px;"
        >
          <label for="dash-from-date-input" style="font-size: 12.5px; font-weight: 700; color: #166534; white-space: nowrap;">শুরু তারিখ:</label>
          <input
            type="date"
            id="dash-from-date-input"
            class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
            value="${escapeHtml(scope.fromDate)}"
            max="${escapeHtml(scope.toDate)}"
            onchange="window.applyDashboardDateRange('from')"
            title="শুরু তারিখ নির্বাচন করুন"
            style="width: 138px; padding: 3px 6px; font-size: 13px; font-weight: 700; border: none; background: transparent; color: #0f172a; cursor: pointer;"
          />
          <span style="font-size: 13px; font-weight: 700; color: #64748b;">–</span>
          <label for="dash-to-date-input" style="font-size: 12.5px; font-weight: 700; color: #166534; white-space: nowrap;">শেষ তারিখ:</label>
          <input
            type="date"
            id="dash-to-date-input"
            class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
            value="${escapeHtml(scope.toDate)}"
            onchange="window.applyDashboardDateRange('to')"
            title="শেষ তারিখ নির্বাচন করুন"
            style="width: 138px; padding: 3px 6px; font-size: 13px; font-weight: 700; border: none; background: transparent; color: #0f172a; cursor: pointer;"
          />
        </div>
      </div>
      <div id="dash-filter-indicator" style="font-size: 13px; font-weight: 700; color: #15803d; background: #f0fdf4; border: 1px solid #86efac; padding: 5px 12px; border-radius: 4px;">
        ${escapeHtml(indicatorText)}
      </div>
    </div>
  `;
}

export function getSelectedKachiIdsForKotiyan(): string[] {
  return Array.from(selectedKachiIdsForKotiyan);
}

export function toggleSelectKachiForKotiyan(kachiId: string, isChecked?: boolean): void {
  const chk = document.getElementById(`chk-kachi-${kachiId}`) as HTMLInputElement | null;
  const shouldSelect = isChecked !== undefined ? isChecked : !selectedKachiIdsForKotiyan.has(kachiId);
  if (shouldSelect) {
    selectedKachiIdsForKotiyan.add(kachiId);
  } else {
    selectedKachiIdsForKotiyan.delete(kachiId);
  }
  if (chk) chk.checked = shouldSelect;
  updateKachiSelectionUI();
}

export function selectAllKachisForKotiyan(all: boolean): void {
  const kachis = getDashboardDateFilteredKachis();
  const displayedKachis = adminKachiStaffFilter === 'all'
    ? kachis
    : kachis.filter((k) => (k.assignedStaffName || '').trim() === adminKachiStaffFilter);

  if (all) {
    displayedKachis.forEach((k) => selectedKachiIdsForKotiyan.add(k.id));
  } else {
    displayedKachis.forEach((k) => selectedKachiIdsForKotiyan.delete(k.id));
  }
  updateKachiSelectionUI();
}

export function clearSelectedKachisForKotiyan(): void {
  selectedKachiIdsForKotiyan.clear();
  updateKachiSelectionUI();
}

export function updateKachiSelectionUI(): void {
  const kachis = getDashboardDateFilteredKachis();
  const displayedKachis = adminKachiStaffFilter === 'all'
    ? kachis
    : kachis.filter((k) => (k.assignedStaffName || '').trim() === adminKachiStaffFilter);

  // Update card checkboxes and styling
  displayedKachis.forEach((k) => {
    const isSelected = selectedKachiIdsForKotiyan.has(k.id);
    const chk = document.getElementById(`chk-kachi-${k.id}`) as HTMLInputElement | null;
    if (chk) chk.checked = isSelected;
    const cardEl = document.getElementById(`admin-kachi-card-${k.id}`);
    if (cardEl) {
      if (isSelected) {
        cardEl.style.borderColor = '#15803d';
        cardEl.style.boxShadow = '0 0 0 2px #15803d, 0 4px 10px rgba(21,128,61,0.12)';
        cardEl.style.backgroundColor = '#fcfdfc';
      } else {
        cardEl.style.borderColor = '#86efac';
        cardEl.style.boxShadow = '0 2px 4px rgba(0,0,0,0.03)';
        cardEl.style.backgroundColor = '#ffffff';
      }
    }
    const labelEl = document.getElementById(`chk-lbl-kachi-${k.id}`);
    if (labelEl) {
      labelEl.textContent = isSelected ? 'নির্বাচিত' : 'নির্বাচন';
      labelEl.style.color = isSelected ? '#14532d' : '#475569';
      if (labelEl.parentElement) {
        labelEl.parentElement.style.background = isSelected ? '#dcfce7' : '#f8fafc';
        labelEl.parentElement.style.borderColor = isSelected ? '#15803d' : '#cbd5e1';
      }
    }
  });

  // Update Select All Checkbox
  const chkAll = document.getElementById('chk-select-all-kachis') as HTMLInputElement | null;
  if (chkAll) {
    const allSelected = displayedKachis.length > 0 && displayedKachis.every((k) => selectedKachiIdsForKotiyan.has(k.id));
    chkAll.checked = allSelected;
  }

  // Update counter and action button
  const countContainer = document.getElementById('selected-kachi-count-container');
  const btnMultiKotiyan = document.getElementById('btn-multi-kachi-kotiyan') as HTMLButtonElement | null;
  const count = selectedKachiIdsForKotiyan.size;

  if (countContainer) {
    if (count > 0) {
      countContainer.innerHTML = `
        <span style="font-size: 12.5px; font-weight: 800; background: #dcfce7; color: #14532d; border: 1.5px solid #86efac; padding: 3px 10px; border-radius: 16px;">
          ${icon('check')} ${toBengaliNumber(count)}টি কাঁচি নির্বাচিত
        </span>
        <button
          type="button"
          class="btn btn-link btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10"
          onclick="window.clearSelectedKachisForKotiyan()"
          style="font-size: 12px; color: #dc2626; text-decoration: underline; cursor: pointer; border: none; background: transparent; padding: 0;"
        >
          বাছাই মুছুন
        </button>
      `;
    } else {
      countContainer.innerHTML = `
        <span style="font-size: 12.5px; color: #64748b;">
          (একাধিক কাঁচি নির্বাচন করে একসাথে সম্মিলিত খতিয়ান তৈরি করুন)
        </span>
      `;
    }
  }

  if (btnMultiKotiyan) {
    if (count > 0) {
      btnMultiKotiyan.disabled = false;
      btnMultiKotiyan.style.background = '#15803d';
      btnMultiKotiyan.style.borderColor = '#14532d';
      btnMultiKotiyan.style.cursor = 'pointer';
      btnMultiKotiyan.style.boxShadow = '0 2px 6px rgba(21,128,61,0.25)';
      btnMultiKotiyan.innerHTML = `<span>${icon('fileText')} নির্বাচিত কাঁচিগুলোর খতিয়ান তৈরি করুন</span> <span style="background: rgba(255,255,255,0.3); padding: 1px 7px; border-radius: 10px; font-size: 12px;">${toBengaliNumber(count)}</span>`;
    } else {
      btnMultiKotiyan.disabled = true;
      btnMultiKotiyan.style.background = '#94a3b8';
      btnMultiKotiyan.style.borderColor = '#94a3b8';
      btnMultiKotiyan.style.cursor = 'not-allowed';
      btnMultiKotiyan.style.boxShadow = 'none';
      btnMultiKotiyan.innerHTML = `<span>${icon('fileText')} নির্বাচিত কাঁচিগুলোর খতিয়ান তৈরি করুন</span>`;
    }
  }
}

export function openSingleKachiKotiyan(kachiId: string): void {
  const target = storageService.findKachiById(kachiId);
  if (!target || !storageService.canAccessKachiForCurrentUser(target)) {
    showToast('অননুমোদিত: অন্য স্টাফের কাঁচির খতিয়ান দেখা যাবে না।', 'error');
    return;
  }
  selectedKachiIdsForKotiyan.clear();
  selectedKachiIdsForKotiyan.add(kachiId);
  updateKachiSelectionUI();
  openMultiKachiKotiyanModal(kachiId);
}

export function openMultiKachiKotiyanModal(optSingleKachiId?: string): void {
  if (optSingleKachiId) {
    const target = storageService.findKachiById(optSingleKachiId);
    if (!target || !storageService.canAccessKachiForCurrentUser(target)) {
      showToast('অননুমোদিত: অন্য স্টাফের কাঁচির খতিয়ান দেখা যাবে না।', 'error');
      return;
    }
    selectedKachiIdsForKotiyan.clear();
    selectedKachiIdsForKotiyan.add(optSingleKachiId);
    updateKachiSelectionUI();
  }

  if (selectedKachiIdsForKotiyan.size === 0) {
    toast.warning('অনুগ্রহ করে অন্তত একটি কাঁচি নির্বাচন করুন');
    return;
  }

  const allKachis = storageService.getKachis();
  const selectedKachis = allKachis.filter(
    (k) => selectedKachiIdsForKotiyan.has(k.id) && !k.isVoided && storageService.canAccessKachiForCurrentUser(k)
  );

  if (selectedKachis.length === 0) {
    toast.warning('নির্বাচিত কোনো অনুমোদিত সক্রিয় কাঁচি পাওয়া যায়নি');
    return;
  }

  const modal = document.getElementById('modal-confirm-multi-kachi-kotiyan');
  if (!modal) return;

  const titleEl = document.getElementById('multi-kachi-modal-title');
  const summaryBannerEl = document.getElementById('multi-kachi-modal-summary-banner');
  const listEl = document.getElementById('multi-kachi-modal-kachi-list');
  const calcBoxEl = document.getElementById('multi-kachi-modal-calc-box');
  const btnConfirm = document.getElementById('btn-confirm-multi-kachi-generate');

  const count = selectedKachis.length;
  const isSingle = count === 1;

  if (titleEl) {
    titleEl.textContent = isSingle
      ? 'কাঁচি খতিয়ান নিশ্চিতকরণ (১টি কাঁচি)'
      : `সম্মিলিত কাঁচি খতিয়ান নিশ্চিতকরণ (${toBengaliNumber(count)}টি কাঁচি)`;
  }

  if (btnConfirm) {
    btnConfirm.innerHTML = isSingle
      ? 'কাঁচির খতিয়ান প্রস্তুত করুন ' + icon('arrowRight') + ''
      : 'সম্মিলিত খতিয়ান প্রস্তুত করুন ' + icon('arrowRight') + '';
  }

  let totalRows = 0;
  let totalBira = 0;
  let totalTaka = 0;

  selectedKachis.forEach((k) => {
    const actRows = k.rows.filter((r) => !r.isVoided);
    totalRows += actRows.length;
    actRows.forEach((r) => {
      const q = Number(parseBengaliOrEnglishNumber(r.quantity)) || 0;
      const rt = Number(parseBengaliOrEnglishNumber(r.rate)) || 0;
      totalBira += q;
      totalTaka += calculateRowTotal(q, rt);
    });
  });
  totalTaka = Math.round(totalTaka * 100) / 100;

  if (summaryBannerEl) {
    summaryBannerEl.innerHTML = `
      <div style="display: flex; align-items: center; gap: 10px;">
        <span style="font-size: 26px;">${icon('clipboard')}</span>
        <div>
          <div style="font-size: 15px; font-weight: 800; color: #14532d;">
            ${isSingle ? `কাঁচি "${escapeHtml(selectedKachis[0].name)}"-এর খতিয়ান তৈরি করা হবে` : `${toBengaliNumber(count)}টি নির্দিষ্ট কাঁচির হিসাব একত্র করে সম্মিলিত খতিয়ান প্রস্তুত হবে`}
          </div>
          <div style="font-size: 12.5px; color: #166534; margin-top: 2px;">
            ${isSingle ? 'শুধুমাত্র এই কাঁচির টোকা হিসাব খতিয়ানে প্রস্তুত হবে।' : 'শুধুমাত্র নির্বাচিত এই কাঁচিগুলোর টোকা হিসাব যুক্ত হবে, অনির্বাচিত কোনো কাঁচির হিসাব আসবে না।'}
          </div>
        </div>
      </div>
    `;
  }

  if (listEl) {
    listEl.innerHTML = `
      <table style="width: 100%; font-size: 12.5px; border-collapse: collapse;">
        <thead>
          <tr style="background: #f8fafc; color: #475569; border-bottom: 1.5px solid #e2e8f0;">
            <th style="padding: 7px 10px; text-align: left;">কাঁচির নাম</th>
            <th style="padding: 7px 10px; text-align: left;">স্টাফ</th>
            <th style="padding: 7px 10px; text-align: center;">এন্ট্রি</th>
            <th style="padding: 7px 10px; text-align: right;">মোট বীড়া</th>
            <th style="padding: 7px 10px; text-align: right;">মোট বিক্রয়</th>
          </tr>
        </thead>
        <tbody>
          ${selectedKachis.map((k) => {
            const actRows = k.rows.filter((r) => !r.isVoided);
            let b = 0;
            let t = 0;
            actRows.forEach((r) => {
              const q = Number(parseBengaliOrEnglishNumber(r.quantity)) || 0;
              const rt = Number(parseBengaliOrEnglishNumber(r.rate)) || 0;
              b += q;
              t += calculateRowTotal(q, rt);
            });
            return `
              <tr style="border-bottom: 1px solid #f1f5f9;">
                <td style="padding: 7px 10px; font-weight: 700; color: #0f172a;">
                  ${escapeHtml(k.name)}
                </td>
                <td style="padding: 7px 10px; color: #64748b; font-size: 12px;">
                  ${escapeHtml(k.assignedStaffName || 'অনির্ধারিত')}
                </td>
                <td style="padding: 7px 10px; text-align: center; color: #0f172a; font-weight: 600;">
                  ${toBengaliNumber(actRows.length)} টি
                </td>
                <td style="padding: 7px 10px; text-align: right; font-weight: 700; color: #b45309;">
                  ${toBengaliNumber(b)}
                </td>
                <td style="padding: 7px 10px; text-align: right; font-weight: 800; color: #15803d;">
                  ৳ ${formatPrintNumberBengali(t)}
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;
  }

  if (calcBoxEl) {
    calcBoxEl.innerHTML = `
      <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; text-align: center;">
        <div style="background: #ffffff; padding: 6px 8px; border-radius: 6px; border: 1px solid #e2e8f0;">
          <div style="font-size: 11px; color: #64748b; font-weight: 700;">নির্বাচিত কাঁচি</div>
          <div style="font-size: 16px; font-weight: 800; color: #0f172a; margin-top: 2px;">${toBengaliNumber(count)} টি</div>
        </div>
        <div style="background: #ffffff; padding: 6px 8px; border-radius: 6px; border: 1px solid #e2e8f0;">
          <div style="font-size: 11px; color: #64748b; font-weight: 700;">মোট এন্ট্রি</div>
          <div style="font-size: 16px; font-weight: 800; color: #0f172a; margin-top: 2px;">${toBengaliNumber(totalRows)} টি</div>
        </div>
        <div style="background: #ffffff; padding: 6px 8px; border-radius: 6px; border: 1px solid #e2e8f0;">
          <div style="font-size: 11px; color: #64748b; font-weight: 700;">সম্মিলিত বীড়া</div>
          <div style="font-size: 16px; font-weight: 800; color: #b45309; margin-top: 2px;">${toBengaliNumber(totalBira)}</div>
        </div>
        <div style="background: #ffffff; padding: 6px 8px; border-radius: 6px; border: 1px solid #e2e8f0;">
          <div style="font-size: 11px; color: #64748b; font-weight: 700;">মোট বিক্রয় টাকা</div>
          <div style="font-size: 16px; font-weight: 800; color: #15803d; margin-top: 2px;">৳ ${formatPrintNumberBengali(totalTaka)}</div>
        </div>
      </div>
    `;
  }

  modal.classList.add('active');
}

export function closeMultiKachiKotiyanModal(): void {
  const modal = document.getElementById('modal-confirm-multi-kachi-kotiyan');
  if (modal) modal.classList.remove('active');
}

export function confirmGenerateMultiKachiKotiyan(): void {
  const selectedIds = Array.from(selectedKachiIdsForKotiyan).filter((id) =>
    storageService.canAccessKachiForCurrentUser(storageService.findKachiById(id))
  );
  if (selectedIds.length === 0) {
    toast.warning('কোনো অনুমোদিত কাঁচি নির্বাচন করা হয়নি');
    return;
  }
  closeMultiKachiKotiyanModal();
  const dateKeys = selectedIds
    .map((id) => storageService.findKachiById(id))
    .filter((k): k is NonNullable<typeof k> => Boolean(k))
    .map((k) => toCanonicalDateKey(k.date || k.createdAt))
    .filter((dk) => Boolean(dk))
    .sort();
  const todayKey = toCanonicalDateKey(new Date());
  const minDate = dateKeys.length > 0 ? dateKeys[0] : todayKey;
  const maxDate = dateKeys.length > 0 ? dateKeys[dateKeys.length - 1] : minDate;
  setKotiyanDateRange(minDate, maxDate, false);
  setKotiyanKachiFilter(selectedIds);
  switchView('kotiyan');
  showToast(`${toBengaliNumber(selectedIds.length)}টি কাঁচির সমন্বিত খতিয়ান প্রস্তুত করা হয়েছে`, 'success');
}

export function filterAdminDashboardKachis(staffName: string): void {
  adminKachiStaffFilter = staffName;
  dashboardKachiLimit = DASHBOARD_KACHI_PAGE_SIZE;
  renderAdminDashboard();
}

function renderStaffPersonalDashboard(container: HTMLElement): void {
  const user = authService.getCurrentUser();
  const activeArot = authService.getActiveArot();
  const profile = storageService.getBusinessProfile();
  const arotName = activeArot?.name || profile.aratName || '';
  const staffDisplayName = user?.displayName || storageService.getActiveAuthorName();
  const todayDate = getFormattedBengaliDate();
  const dashScope = getDashboardDateFilterState();
  const summary = storageService.getDashboardSummaryForCurrentUser({
    fromDate: dashScope.fromDate,
    toDate: dashScope.toDate,
  });

  container.innerHTML = `
    <div class="dashboard-content" id="staff-dashboard-content" style="max-width: 1300px; margin: 0 auto; padding-bottom: 50px;">
      <!-- Staff Personal Dashboard Top Header -->
      <header class="section-header gap-3 flex flex-col mb-4 sm:flex-row sm:justify-between sm:items-center" style="margin-bottom: 16px; background: #ffffff; padding: 16px 20px; border-radius: 8px; border: 1.5px solid #86efac; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
        <div class="section-title-wrap">
          <div style="display: flex; align-items: center; gap: 10px;">
            <span style="font-size: 26px;">${icon('chart')}</span>
            <div>
              <h2 class="section-title text-[20px] font-extrabold text-[#0f172a]" style="margin: 0; font-size: 22px; font-weight: 800; color: #14532d;">
                স্টাফ ড্যাশবোর্ড
              </h2>
              <div style="font-size: 13px; font-weight: 700; color: #15803d; margin-top: 3px;">
                ${escapeHtml(arotName)} • ${escapeHtml(staffDisplayName)}-এর ব্যক্তিগত হিসাব সারাংশ
              </div>
            </div>
          </div>
        </div>
        <div class="section-actions gap-2.5 flex flex-wrap items-center" style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
          <div class="date-badge py-1.75 px-3 gap-1.5 inline-flex items-center bg-[#f0fdf4] [border:1px_solid_#bbf7d0] [&&]:rounded-md text-[13.5px] font-semibold text-[#166534] not-print:[#view-toka_&]:py-2! not-print:[#view-toka_&]:px-3.5! not-print:[#view-toka_&]:text-[15px]! not-print:[#view-toka_&]:font-bold!" style="background: #f0fdf4; border: 1.5px solid #86efac; color: #166534; font-weight: 800;">
            <span>আজকের তারিখ: ${todayDate}</span>
          </div>
          <button
            type="button"
            class="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]"
            onclick="window.switchView('toka')"
            style="background-color: #15803d; border-color: #14532d; font-weight: 700;"
          >
            দৈনিক টোকায় যান
          </button>
        </div>
      </header>

      ${renderDashboardDateFilterBarHtml(dashScope)}

      <!-- Personal Summary Cards (ONLY 4 metrics for logged-in Staff) -->
      <section id="staff-dashboard-summary-cards" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 14px; margin-bottom: 24px;">
        <div style="background: #ffffff; border: 1.5px solid #cbd5e1; border-top: 3.5px solid #16a34a; border-radius: 8px; padding: 14px 16px; box-shadow: 0 1px 3px rgba(0,0,0,0.03);">
          <div style="font-size: 12px; font-weight: 700; color: #64748b;">মোট কাচি</div>
          <div id="staff-dash-total-kachi" style="font-size: 24px; font-weight: 800; color: #14532d; margin-top: 2px;">
            ${toBengaliNumber(summary.kachiCount)} টি
          </div>
          <div style="font-size: 11.5px; color: #64748b; margin-top: 2px;">
            আমার নিজস্ব কাঁচি
          </div>
        </div>

        <div style="background: #ffffff; border: 1.5px solid #cbd5e1; border-top: 3.5px solid #0284c7; border-radius: 8px; padding: 14px 16px; box-shadow: 0 1px 3px rgba(0,0,0,0.03);">
          <div style="font-size: 12px; font-weight: 700; color: #64748b;">মোট এন্ট্রি</div>
          <div id="staff-dash-total-entry" style="font-size: 24px; font-weight: 800; color: #0284c7; margin-top: 2px;">
            ${toBengaliNumber(summary.entryCount)} টি
          </div>
          <div style="font-size: 11.5px; color: #64748b; margin-top: 2px;">
            আমার মোট এন্ট্রি
          </div>
        </div>

        <div style="background: #ffffff; border: 1.5px solid #cbd5e1; border-top: 3.5px solid #d97706; border-radius: 8px; padding: 14px 16px; box-shadow: 0 1px 3px rgba(0,0,0,0.03);">
          <div style="font-size: 12px; font-weight: 700; color: #64748b;">মোট বীরা</div>
          <div id="staff-dash-total-bira" style="font-size: 24px; font-weight: 800; color: #b45309; margin-top: 2px;">
            ${toBengaliNumber(summary.totalBira)} বীড়া
          </div>
          <div style="font-size: 11.5px; color: #64748b; margin-top: 2px;">
            আমার মোট পানের পরিমাণ
          </div>
        </div>

        <div style="background: #ffffff; border: 1.5px solid #cbd5e1; border-top: 3.5px solid #15803d; border-radius: 8px; padding: 14px 16px; box-shadow: 0 1px 3px rgba(0,0,0,0.03);">
          <div style="font-size: 12px; font-weight: 700; color: #64748b;">মোট টাকা</div>
          <div id="staff-dash-total-taka" style="font-size: 24px; font-weight: 800; color: #15803d; margin-top: 2px;">
            ${formatCurrency(summary.totalTaka)}
          </div>
          <div style="font-size: 11.5px; color: #166534; margin-top: 2px;">
            আমার মোট বিক্রি
          </div>
        </div>
      </section>
    </div>
  `;
}

export function renderAdminDashboard(): void {
  const container = document.getElementById('view-dashboard');
  if (!container) return;

  if (!storageService.canPerformAction('dashboard', 'view')) {
    container.innerHTML = `
      <div style="background: #ffffff; border: 1.5px solid #cbd5e1; border-radius: 8px; padding: 40px 20px; text-align: center; max-width: 600px; margin: 40px auto;">
        <div style="font-size: 40px; margin-bottom: 12px;">${icon('lock')}</div>
        <h3 style="font-size: 18px; font-weight: 800; color: #0f172a;">অনুমতি প্রয়োজন</h3>
        <p style="font-size: 14px; color: #64748b; margin-top: 6px;">
          লাইভ ড্যাশবোর্ড অ্যাক্সেস করার অনুমতি আপনার অ্যাকাউন্টে নেই।
        </p>
        <button type="button" class="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]" onclick="window.switchView('toka')" style="margin-top: 16px;">
          দৈনিক টোকায় ফিরুন
        </button>
      </div>
    `;
    return;
  }

  if (authService.isAuthenticated() && authService.isStaff()) {
    renderStaffPersonalDashboard(container);
    return;
  }

  const dashScope = getDashboardDateFilterState();
  const kachis = getDashboardDateFilteredKachis();
  const rawStaffList = storageService.getStaffList();
  const staffList = authService.isAuthenticated()
    ? rawStaffList.filter((name) => authService.canObserveStaff(name))
    : rawStaffList;
  const syncState = syncService.getSyncState();
  const auditLogs = storageService.getAuditLogs();
  const todayDate = getFormattedBengaliDate();
  const nowTime = getFormattedBengaliTime();
  const kotiyanData = compileKotiyanCustomerData({ fromDate: dashScope.fromDate, toDate: dashScope.toDate }, null);
  const isKotiyanFinalized = storageService.getIsKotiyanFinalized();

  // Calculate live stats + single-pass staff activity aggregation
  let totalRows = 0;
  let totalBira = 0;
  let totalTaka = 0;
  interface StaffAgg {
    assignedKachis: typeof kachis;
    sRows: number;
    sBira: number;
    sTaka: number;
    lastUpdated: string;
  }
  const staffAggMap = new Map<string, StaffAgg>();
  const kachiCountByStaffTrimmed = new Map<string, number>();

  for (let ki = 0; ki < kachis.length; ki++) {
    const k = kachis[ki];
    const rawStaff = k.assignedStaffName || '';
    const trimmedStaff = rawStaff.trim();
    kachiCountByStaffTrimmed.set(trimmedStaff, (kachiCountByStaffTrimmed.get(trimmedStaff) || 0) + 1);

    let agg = staffAggMap.get(rawStaff);
    if (!agg) {
      agg = { assignedKachis: [], sRows: 0, sBira: 0, sTaka: 0, lastUpdated: '-' };
      staffAggMap.set(rawStaff, agg);
    }
    agg.assignedKachis.push(k);
    if (k.updatedAt) agg.lastUpdated = k.updatedAt;

    for (let ri = 0; ri < k.rows.length; ri++) {
      const r = k.rows[ri];
      if (!r.isVoided) {
        const qty = Number(r.quantity) || 0;
        const tot = Number(r.total) || 0;
        totalRows++;
        totalBira += qty;
        totalTaka += tot;
        agg.sRows++;
        agg.sBira += qty;
        agg.sTaka += tot;
        if (r.updatedAt) agg.lastUpdated = r.updatedAt;
      }
    }
  }

  const staffStats = staffList.map((staffName) => {
    const agg = staffAggMap.get(staffName);
    if (!agg) {
      return {
        staffName,
        assignedKachis: [],
        sRows: 0,
        sBira: 0,
        sTaka: 0,
        lastUpdated: '-',
        isActive: false,
      };
    }
    return {
      staffName,
      assignedKachis: agg.assignedKachis,
      sRows: agg.sRows,
      sBira: agg.sBira,
      sTaka: agg.sTaka,
      lastUpdated: agg.lastUpdated,
      isActive: agg.assignedKachis.length > 0 && agg.sRows > 0,
    };
  });

  container.innerHTML = `
    <div class="dashboard-content" style="max-width: 1300px; margin: 0 auto; padding-bottom: 50px;">
      <!-- Dashboard Top Header -->
      <header class="section-header gap-3 flex flex-col mb-4 sm:flex-row sm:justify-between sm:items-center" style="margin-bottom: 20px; background: #ffffff; padding: 16px 20px; border-radius: 8px; border: 1.5px solid #86efac; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
        <div class="section-title-wrap">
          <div style="display: flex; align-items: center; gap: 10px;">
            <span style="font-size: 26px;">${icon('chart')}</span>
            <div>
              <h2 class="section-title text-[20px] font-extrabold text-[#0f172a]" style="margin: 0; font-size: 22px; font-weight: 800; color: #14532d;">
                অ্যাডমিন লাইভ ড্যাশবোর্ড ও স্টাফ মনিটরিং
              </h2>
              <div style="font-size: 13px; font-weight: 700; color: #15803d; margin-top: 3px;">
                ${escapeHtml(storageService.getBusinessProfile().aratName || '')} • রিয়েল-টাইম কাচি, স্টাফ ও ডাটাবেস নিরাপত্তা কেন্দ্র
              </div>
            </div>
          </div>
        </div>
        <div class="section-actions gap-2.5 flex flex-wrap items-center" style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
          <div class="date-badge py-1.75 px-3 gap-1.5 inline-flex items-center bg-[#f0fdf4] [border:1px_solid_#bbf7d0] [&&]:rounded-md text-[13.5px] font-semibold text-[#166534] not-print:[#view-toka_&]:py-2! not-print:[#view-toka_&]:px-3.5! not-print:[#view-toka_&]:text-[15px]! not-print:[#view-toka_&]:font-bold!" style="background: ${syncState.isOnline ? '#f0fdf4' : '#fef2f2'}; border: 1.5px solid ${syncState.isOnline ? '#86efac' : '#fca5a5'}; color: ${syncState.isOnline ? '#166534' : '#b91c1c'}; font-weight: 800;">
            <span>${syncState.isOnline ? '' + icon('dotGreen') + ' অনলাইন (Online)' : '' + icon('dotRed') + ' অফলাইন (Offline)'}</span>
          </div>
          <button
            type="button"
            class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
            onclick="window.handleTriggerSyncQueue()"
            style="background: #ffffff; border: 1.5px solid #16a34a; color: #166534; font-weight: 700; font-size: 13.5px; display: inline-flex; align-items: center; gap: 6px;"
            title="সিঙ্ক কিউতে থাকা পরিবর্তনসমূহ প্রসেস করুন"
          >
            <span>${icon('refresh')} সিঙ্ক কিউ প্রসেস (${toBengaliNumber(syncState.pendingCount)})</span>
          </button>
          <button
            type="button"
            class="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]"
            onclick="window.switchView('toka')"
            style="background-color: #15803d; border-color: #14532d; font-weight: 700;"
          >
            দৈনিক টোকায় যান
          </button>
        </div>
      </header>

      <!-- System Architecture & Storage Health Bar -->
      <div style="background: #ffffff; border: 1.5px solid #cbd5e1; border-radius: 8px; padding: 14px 18px; margin-bottom: 20px; box-shadow: 0 1px 3px rgba(0,0,0,0.03);">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; border-bottom: 1px solid #f1f5f9; padding-bottom: 10px; margin-bottom: 12px;">
          <div style="display: flex; align-items: center; gap: 8px;">
            <span style="font-size: 18px;">${icon('shield')}</span>
            <strong style="font-size: 14.5px; color: #0f172a;">সিস্টেম স্টোরেজ ও সিঙ্ক আর্কিটেকচার স্থিতি</strong>
          </div>
          <div style="font-size: 12px; color: #64748b;">
            আজকের তারিখ: <strong>${todayDate}</strong> | বর্তমান সময়: <strong>${nowTime}</strong>
          </div>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px;">
          <!-- Card A: Local Database -->
          <div style="background: #f0fdf4; border: 1.5px solid #86efac; border-radius: 6px; padding: 10px 14px;">
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <span style="font-size: 12px; font-weight: 700; color: #166534;">১. লোকাল ডেটাবেস</span>
              <span style="font-size: 11px; font-weight: 800; background: #dcfce7; color: #15803d; padding: 1px 7px; border-radius: 10px;">
                শতভাগ সক্রিয়
              </span>
            </div>
            <div style="font-size: 13.5px; font-weight: 800; color: #14532d; margin-top: 4px;">
              IndexedDB + LocalStorage
            </div>
            <div style="font-size: 11.5px; color: #475569; margin-top: 2px;">
              প্রতিটি ক্লিকে Instant Auto-Save ও পেজ রিলোডে ডেটা অক্ষত।
            </div>
          </div>

          <!-- Card B: Sync Queue -->
          <div style="background: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 6px; padding: 10px 14px;">
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <span style="font-size: 12px; font-weight: 700; color: #475569;">২. সিঙ্ক কিউ (Sync Queue)</span>
              <span style="font-size: 11px; font-weight: 800; background: ${syncState.pendingCount > 0 ? '#fef3c7' : '#e0f2fe'}; color: ${syncState.pendingCount > 0 ? '#92400e' : '#0369a1'}; padding: 1px 7px; border-radius: 10px;">
                ${toBengaliNumber(syncState.pendingCount)} অপেক্ষমাণ
              </span>
            </div>
            <div style="font-size: 13.5px; font-weight: 800; color: #0f172a; margin-top: 4px;">
              Idempotent Queue সক্রিয়
            </div>
            <div style="font-size: 11.5px; color: #64748b; margin-top: 2px;">
              ডুপ্লিকেট প্রতিরোধে প্রতিটি এন্ট্রির আলাদা Idempotency Key আছে।
            </div>
          </div>

          <!-- Card C: Cloud Backend Readiness -->
          <div style="background: #fffbeb; border: 1.5px solid #fde68a; border-radius: 6px; padding: 10px 14px;">
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <span style="font-size: 12px; font-weight: 700; color: #92400e;">৩. ক্লাউড ব্যাকএন্ড</span>
              <span style="font-size: 11px; font-weight: 800; background: #fef3c7; color: #b45309; padding: 1px 7px; border-radius: 10px;">
                API অপেক্ষমাণ
              </span>
            </div>
            <div style="font-size: 13.5px; font-weight: 800; color: #92400e; margin-top: 4px;">
              অফলাইন-ফার্স্ট প্রস্তুত
            </div>
            <div style="font-size: 11.5px; color: #78350f; margin-top: 2px;">
              একাধিক ডিভাইসে লাইভ ক্লাউড সিঙ্কের জন্য সেন্ট্রাল সার্ভার API প্রয়োজন।
            </div>
          </div>
        </div>

        <!-- Honest Notice Banner -->
        <div style="margin-top: 12px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 6px; padding: 8px 12px; font-size: 12px; color: #166534; display: flex; align-items: center; gap: 8px;">
          <span>ℹ️</span>
          <span>
            <strong>স্বচ্ছ তথ্য:</strong> বর্তমান ডিভাইসে সমস্ত কাচি ও টোকা ডেটা IndexedDB-তে নিরাপদে সংরক্ষিত হচ্ছে। সেন্ট্রাল ক্লাউড সার্ভার ব্যাকএন্ড ছাড়া কোনো মিথ্যা লাইভ সিঙ্ক প্রদর্শন করা হয় না; সিঙ্ক কিউ সব এন্ট্রি সংগ্রহ করে রাখছে।
          </span>
        </div>
      </div>

      <!-- Dashboard Date Range Filter Bar (Default: Today) -->
      ${renderDashboardDateFilterBarHtml(dashScope)}

      <!-- Live Summary Cards -->
      <section style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 14px; margin-bottom: 24px;">
        <div style="background: #ffffff; border: 1.5px solid #cbd5e1; border-top: 3.5px solid #16a34a; border-radius: 8px; padding: 14px 16px; box-shadow: 0 1px 3px rgba(0,0,0,0.03);">
          <div style="font-size: 12px; font-weight: 700; color: #64748b;">মোট সক্রিয় কাঁচি</div>
          <div id="dash-summary-kachi-count" style="font-size: 24px; font-weight: 800; color: #14532d; margin-top: 2px;">
            ${toBengaliNumber(kachis.length)} টি
          </div>
          <div style="font-size: 11.5px; color: #64748b; margin-top: 2px;">
            কার্যরত স্টাফ: ${toBengaliNumber(staffStats.filter((s) => s.isActive).length)} জন
          </div>
        </div>

        <div style="background: #ffffff; border: 1.5px solid #cbd5e1; border-top: 3.5px solid #0284c7; border-radius: 8px; padding: 14px 16px; box-shadow: 0 1px 3px rgba(0,0,0,0.03);">
          <div style="font-size: 12px; font-weight: 700; color: #64748b;">${dashScope.mode === 'today' ? 'আজকের মোট এন্ট্রি / সারি' : 'মোট এন্ট্রি / সারি'}</div>
          <div id="dash-summary-row-count" style="font-size: 24px; font-weight: 800; color: #0284c7; margin-top: 2px;">
            ${toBengaliNumber(totalRows)} টি
          </div>
          <div style="font-size: 11.5px; color: #64748b; margin-top: 2px;">
            সব কাঁচি সমন্বিত
          </div>
        </div>

        <div style="background: #ffffff; border: 1.5px solid #cbd5e1; border-top: 3.5px solid #d97706; border-radius: 8px; padding: 14px 16px; box-shadow: 0 1px 3px rgba(0,0,0,0.03);">
          <div style="font-size: 12px; font-weight: 700; color: #64748b;">মোট পানের পরিমাণ (বীড়া)</div>
          <div id="dash-summary-bira-count" style="font-size: 24px; font-weight: 800; color: #b45309; margin-top: 2px;">
            ${toBengaliNumber(totalBira)} বীড়া
          </div>
          <div style="font-size: 11.5px; color: #64748b; margin-top: 2px;">
            সব স্টাফের কাঁচি মিলে
          </div>
        </div>

        <div style="background: #ffffff; border: 1.5px solid #cbd5e1; border-top: 3.5px solid #15803d; border-radius: 8px; padding: 14px 16px; box-shadow: 0 1px 3px rgba(0,0,0,0.03);">
          <div style="font-size: 12px; font-weight: 700; color: #64748b;">মোট বিক্রি (টাকা)</div>
          <div id="dash-summary-taka-count" style="font-size: 24px; font-weight: 800; color: #15803d; margin-top: 2px;">
            ${formatCurrency(totalTaka)}
          </div>
          <div style="font-size: 11.5px; color: #166534; margin-top: 2px;">
            সুপার অ্যাডমিন ফাইনাল মোট
          </div>
        </div>
      </section>

      <!-- Multi-Staff Kachi Aggregation & Central Final Kotiyan Card -->
      <section style="background: linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%); border: 2px solid #86efac; border-radius: 8px; padding: 18px 20px; margin-bottom: 24px; box-shadow: 0 2px 6px rgba(0,0,0,0.04);">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 14px;">
          <div style="flex: 1 1 320px;">
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <span style="font-size: 24px;">${icon('fileText')}</span>
              <h3 style="font-size: 18px; font-weight: 800; color: #14532d; margin: 0;">
                সকল স্টাফের কাঁচি একত্রীকরণ ও কেন্দ্রীয় চূড়ান্ত কোটিয়ান
              </h3>
              <span style="font-size: 11.5px; font-weight: 800; padding: 2px 8px; border-radius: 12px; background: ${isKotiyanFinalized ? '#dcfce7' : '#fef3c7'}; color: ${isKotiyanFinalized ? '#15803d' : '#92400e'}; border: 1px solid ${isKotiyanFinalized ? '#86efac' : '#fde68a'};">
                ${isKotiyanFinalized ? '' + icon('check') + ' চূড়ান্ত খতিয়ান অনুমোদিত' : 'চলতি ড্রাফট খতিয়ান'}
              </span>
            </div>
            <p style="font-size: 13px; color: #166534; margin: 4px 0 0 0; line-height: 1.45;">
              ৭–৮ জন স্টাফের আলাদা ডিভাইসের কাঁচি স্বয়ংক্রিয়ভাবে পাইকারভিত্তিক একত্র হয়ে <strong>১টি মাত্র চূড়ান্ত কোটিয়ান</strong> প্রস্তুত হয়েছে।
              ইউনিক পাইকার আইডি অনুযায়ী হিসাব সম্পূর্ণ সুরক্ষিত এবং প্রতি লাইনে লেখক ও কাঁচির উৎস সংরক্ষিত।
            </p>
          </div>
          <div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
            <div style="text-align: right; background: #ffffff; padding: 6px 14px; border-radius: 6px; border: 1.5px solid #86efac;">
              <div style="font-size: 11.5px; font-weight: 700; color: #64748b;">একত্রিত পাইকার সংখ্যা:</div>
              <div style="font-size: 17px; font-weight: 800; color: #14532d;">${toBengaliNumber(kotiyanData.customerMap.size)} জন</div>
            </div>
            <div style="text-align: right; background: #ffffff; padding: 6px 14px; border-radius: 6px; border: 1.5px solid #86efac;">
              <div style="font-size: 11.5px; font-weight: 700; color: #64748b;">চূড়ান্ত খতিয়ান মোট:</div>
              <div style="font-size: 17px; font-weight: 800; color: #15803d;">৳ ${formatPrintNumberBengali(kotiyanData.grandTotal)}</div>
            </div>
            <button
              type="button"
              class="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]"
              onclick="window.clearKotiyanKachiFilter && window.clearKotiyanKachiFilter(); window.switchView('kotiyan');"
              style="background: #15803d; border-color: #14532d; font-size: 13.5px; font-weight: 800; padding: 9px 16px; box-shadow: 0 2px 4px rgba(0,0,0,0.12);"
              title="সকল স্টাফের কাঁচি সমন্বিত চূড়ান্ত কোটিয়ান দেখুন ও অনুমোদন করুন"
            >
              <span>চূড়ান্ত কোটিয়ান খুলুন</span> ${icon('arrowRight')}
            </button>
          </div>
        </div>
      </section>

      <!-- 10-20 Staff & Kachi Allocation Matrix -->
      <section style="background: #ffffff; border: 1.5px solid #cbd5e1; border-radius: 8px; padding: 18px 20px; margin-bottom: 24px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; flex-wrap: wrap; gap: 10px; border-bottom: 1.5px solid #f1f5f9; padding-bottom: 10px;">
          <div>
            <h3 style="font-size: 17px; font-weight: 800; color: #14532d; margin: 0; display: flex; align-items: center; gap: 6px;">
              <span>${icon('users')}</span>
              <span>স্টাফ ও কাঁচি বণ্টন ম্যাট্রিক্স (১০–২০ জন স্টাফ সমর্থন)</span>
            </h3>
            <p style="font-size: 12.5px; color: #64748b; margin: 2px 0 0 0;">
              প্রত্যেক স্টাফ কেবল নিজের বরাদ্দকৃত কাচিতে লিখতে পারেন; অ্যাডমিন ড্যাশবোর্ডে সবার হিসাব আলাদাভাবে মনিটর হয়।
            </p>
          </div>
          <div>
            <button
              type="button"
              class="btn btn-secondary btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
              onclick="window.openAssignStaffModal()"
              style="font-size: 12.5px; font-weight: 700; border-color: #86efac; color: #166534; background: #f0fdf4;"
            >
              + কাঁচি স্টাফ বরাদ্দ পরিবর্তন
            </button>
          </div>
        </div>

        <div class="table-wrapper w-full max-w-full overflow-y-visible [-webkit-overflow-scrolling:touch] block overflow-x-auto!" style="overflow-x: auto;">
          <table class="cust-table w-full border-collapse text-left text-[13px] [&_th]:py-1.75 [&_th]:px-1.25 [&_th]:bg-[#f8fafc] [&_th]:text-[#14532d] [&_th]:font-extrabold [&_th]:text-[13.5px] [&_th]:[border-bottom:1.5px_solid_#cbd5e1] [&_th]:whitespace-nowrap [&_th]:leading-[1.35] [&_th]:align-middle! [&&_td]:p-1 [&&_td]:[border-bottom:1px_solid_#f1f5f9] [&_td]:align-middle [&_tr:hover_td]:bg-[#fafbfc]" style="width: 100%; border-collapse: collapse;">
            <thead>
              <tr style="background: #f8fafc; color: #14532d;">
                <th style="width: 45px; text-align: center;">ক্রঃ</th>
                <th style="min-width: 140px; text-align: left;">স্টাফের নাম</th>
                <th style="min-width: 190px; text-align: left;">বরাদ্দকৃত কাঁচি ও আইডি</th>
                <th style="width: 110px; text-align: center;">কাজের অবস্থা</th>
                <th style="width: 90px; text-align: right;">এন্ট্রি সংখ্যা</th>
                <th style="width: 110px; text-align: right;">মোট বীড়া</th>
                <th style="width: 130px; text-align: right;">মোট টাকা</th>
                <th style="width: 100px; text-align: center;">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody>
              ${
                staffStats.map((s, idx) => {
                  const assignedKachiNames = s.assignedKachis.map((k) => `
                    <div style="font-weight: 700; color: #166534; font-size: 13px;">
                      ${escapeHtml(k.name)}
                      <span style="font-size: 10.5px; font-weight: 600; color: #64748b; font-family: monospace;">(${k.id})</span>
                    </div>
                  `).join('');

                  return `
                    <tr style="border-bottom: 1px solid #f1f5f9; background: ${s.isActive ? '#ffffff' : '#fafafa'};">
                      <td style="text-align: center; font-weight: 700; color: #475569;">
                        ${toBengaliNumber(idx + 1)}
                      </td>
                      <td>
                        <strong style="color: #0f172a; font-size: 14px;">${escapeHtml(s.staffName)}</strong>
                        ${s.staffName === storageService.getStaffUserName() ? '<span style="font-size: 10.5px; font-weight: 700; background: #dcfce7; color: #15803d; padding: 1px 6px; border-radius: 4px; margin-left: 4px;">বর্তমান লগইন</span>' : ''}
                      </td>
                      <td>
                        ${s.assignedKachis.length > 0 ? assignedKachiNames : '<span style="color: #94a3b8; font-style: italic;">কাঁচি বরাদ্দ নেই</span>'}
                      </td>
                      <td style="text-align: center;">
                        ${
                          s.isActive
                            ? `<span style="font-size: 11px; font-weight: 800; background: #dcfce7; color: #15803d; border: 1px solid #86efac; padding: 2px 8px; border-radius: 10px;">${icon('dotGreen')} কাজ চলছে</span>`
                            : `<span style="font-size: 11px; font-weight: 600; background: #f1f5f9; color: #64748b; border: 1px solid #cbd5e1; padding: 2px 8px; border-radius: 10px;">অপেক্ষমাণ</span>`
                        }
                      </td>
                      <td style="text-align: right; font-weight: 700; color: #0f172a;">
                        ${toBengaliNumber(s.sRows)} টি
                      </td>
                      <td style="text-align: right; font-weight: 700; color: #b45309;">
                        ${toBengaliNumber(s.sBira)}
                      </td>
                      <td style="text-align: right; font-weight: 800; color: #15803d;">
                        ${formatCurrency(s.sTaka)}
                      </td>
                      <td style="text-align: center;">
                        <button
                          type="button"
                          class="btn btn-secondary btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
                          onclick="window.filterAdminDashboardKachis('${escapeHtml(s.staffName)}')"
                          style="font-size: 11.5px; padding: 3px 8px;"
                          title="এই স্টাফের কাঁচি ফিল্টার করুন"
                        >
                          কাঁচি দেখুন
                        </button>
                      </td>
                    </tr>
                  `;
                }).join('')
              }
            </tbody>
          </table>
        </div>
      </section>

      <!-- Active Kachis Live Breakdown -->
      <section style="background: #ffffff; border: 1.5px solid #cbd5e1; border-radius: 8px; padding: 18px 20px; margin-bottom: 24px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; flex-wrap: wrap; gap: 10px; border-bottom: 1.5px solid #f1f5f9; padding-bottom: 10px;">
          <div>
            <h3 style="font-size: 17px; font-weight: 800; color: #14532d; margin: 0; display: flex; align-items: center; gap: 6px;">
              <span>${icon('clipboard')}</span>
              <span>প্রতিটি কাঁচির লাইভ স্থিতি ও ইউনিক এন্ট্রি ট্র্যাকিং</span>
            </h3>
            <p style="font-size: 12.5px; color: #64748b; margin: 2px 0 0 0;">
              প্রতিটি কাচির স্বতন্ত্র ইউনিক আইডি এবং এন্ট্রি আইডি স্থায়ীভাবে সংরক্ষিত রয়েছে।
            </p>
          </div>
          <button
            type="button"
            class="btn btn-primary btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-bold rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]"
            onclick="window.openAddKachiModal()"
            style="font-size: 12.5px; font-weight: 700;"
          >
            + নতুন কাঁচি যোগ করুন
          </button>
        </div>

        <!-- Staff Filter Toolbar -->
        <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 14px; background: #f8fafc; padding: 6px 10px; border-radius: 6px; border: 1px solid #e2e8f0;">
          <span style="font-size: 12.5px; font-weight: 700; color: #166534;">স্টাফ ফিল্টার:</span>
          <button
            type="button"
            class="btn btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10"
            onclick="window.filterAdminDashboardKachis('all')"
            style="font-size: 12px; font-weight: 700; padding: 3px 10px; border-radius: 4px; ${adminKachiStaffFilter === 'all' ? 'background: #15803d; color: #ffffff; border: 1px solid #14532d;' : 'background: #ffffff; color: #166534; border: 1px solid #cbd5e1;'}"
          >
            সব কাঁচি (${toBengaliNumber(kachis.length)})
          </button>
          ${
            staffList.map((name) => {
              const count = kachiCountByStaffTrimmed.get(name) || 0;
              if (count === 0 && adminKachiStaffFilter !== name) return '';
              const isSelected = adminKachiStaffFilter === name;
              return `
                <button
                  type="button"
                  class="btn btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10"
                  onclick="window.filterAdminDashboardKachis('${escapeHtml(name)}')"
                  style="font-size: 12px; font-weight: 700; padding: 3px 10px; border-radius: 4px; ${isSelected ? 'background: #15803d; color: #ffffff; border: 1px solid #14532d;' : 'background: #ffffff; color: #166534; border: 1px solid #cbd5e1;'}"
                >
                  ${escapeHtml(name)} (${toBengaliNumber(count)})
                </button>
              `;
            }).join('')
          }
        </div>

        <!-- Multi-Kachi Selection Toolbar for Kotiyan -->
        ${
          (() => {
            const displayedKachis = adminKachiStaffFilter === 'all'
              ? kachis
              : kachis.filter((k) => (k.assignedStaffName || '').trim() === adminKachiStaffFilter);
            const count = selectedKachiIdsForKotiyan.size;
            const allSelected = displayedKachis.length > 0 && displayedKachis.every((k) => selectedKachiIdsForKotiyan.has(k.id));

            return `
              <div style="background: #ffffff; border: 2px solid ${count > 0 ? '#15803d' : '#e2e8f0'}; border-radius: 8px; padding: 12px 16px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; box-shadow: 0 2px 5px rgba(0,0,0,0.03);">
                <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
                  <label style="display: inline-flex; align-items: center; gap: 8px; cursor: pointer; user-select: none; font-size: 13px; font-weight: 700; color: #0f172a;">
                    <input
                      type="checkbox"
                      id="chk-select-all-kachis"
                      ${allSelected ? 'checked' : ''}
                      onchange="window.selectAllKachisForKotiyan(this.checked)"
                      style="width: 17px; height: 17px; accent-color: #15803d; cursor: pointer;"
                    />
                    <span>সব নির্বাচন (${toBengaliNumber(displayedKachis.length)}টি কাঁচি)</span>
                  </label>
                  <div id="selected-kachi-count-container" style="display: inline-flex; align-items: center; gap: 8px;">
                    ${count > 0 ? `
                      <span style="font-size: 12.5px; font-weight: 800; background: #dcfce7; color: #14532d; border: 1.5px solid #86efac; padding: 3px 10px; border-radius: 16px;">
                        ${icon('check')} ${toBengaliNumber(count)}টি কাঁচি নির্বাচিত
                      </span>
                      <button
                        type="button"
                        class="btn btn-link btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10"
                        onclick="window.clearSelectedKachisForKotiyan()"
                        style="font-size: 12px; color: #dc2626; text-decoration: underline; cursor: pointer; border: none; background: transparent; padding: 0;"
                      >
                        বাছাই মুছুন
                      </button>
                    ` : `
                      <span style="font-size: 12.5px; color: #64748b;">
                        (একাধিক কাঁচি নির্বাচন করে একসাথে সম্মিলিত খতিয়ান তৈরি করুন)
                      </span>
                    `}
                  </div>
                </div>
                <div style="display: flex; align-items: center; gap: 8px;">
                  <button
                    type="button"
                    class="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]"
                    id="btn-multi-kachi-kotiyan"
                    ${count === 0 ? 'disabled' : ''}
                    onclick="window.openMultiKachiKotiyanModal()"
                    style="background: ${count > 0 ? '#15803d' : '#94a3b8'}; border-color: ${count > 0 ? '#14532d' : '#94a3b8'}; color: #ffffff; font-weight: 800; font-size: 13.5px; padding: 8px 18px; border-radius: 6px; box-shadow: ${count > 0 ? '0 2px 6px rgba(21,128,61,0.25)' : 'none'}; cursor: ${count > 0 ? 'pointer' : 'not-allowed'}; display: inline-flex; align-items: center; gap: 8px;"
                    title="${count > 0 ? 'নির্বাচিত কাঁচিগুলোর সম্মিলিত খতিয়ান প্রস্তুত করুন' : 'কাঁচি নির্বাচন করুন'}"
                  >
                    <span>${icon('fileText')} নির্বাচিত কাঁচিগুলোর খতিয়ান তৈরি করুন</span>
                    ${count > 0 ? `<span style="background: rgba(255,255,255,0.3); padding: 1px 7px; border-radius: 10px; font-size: 12px;">${toBengaliNumber(count)}</span>` : ''}
                  </button>
                </div>
              </div>
            `;
          })()
        }

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(350px, 1fr)); gap: 16px;">
          ${
            (() => {
              const displayedKachis = adminKachiStaffFilter === 'all'
                ? kachis
                : kachis.filter((k) => (k.assignedStaffName || '').trim() === adminKachiStaffFilter);

              if (displayedKachis.length === 0) {
                return `
                  <div style="grid-column: 1 / -1; text-align: center; color: #94a3b8; padding: 30px; font-size: 13.5px; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 6px;">
                    নির্বাচিত ফিল্টারে কোনো কাঁচি পাওয়া যায়নি।
                  </div>
                `;
              }

              const visibleKachis = displayedKachis.slice(0, dashboardKachiLimit);
              const remainingKachis = displayedKachis.length - visibleKachis.length;

              const cardsHtml = visibleKachis.map((kachi) => {
                const activeRows: typeof kachi.rows = [];
                let kBira = 0;
                let kTaka = 0;
                for (let ri = 0; ri < kachi.rows.length; ri++) {
                  const r = kachi.rows[ri];
                  if (!r.isVoided) {
                    activeRows.push(r);
                    kBira += Number(r.quantity) || 0;
                    kTaka += Number(r.total) || 0;
                  }
                }
                const isSelected = selectedKachiIdsForKotiyan.has(kachi.id);

              return `
                <div class="admin-kachi-card not-print:contain-[layout_style] not-print:[content-visibility:auto] not-print:[contain-intrinsic-size:260px]" id="admin-kachi-card-${kachi.id}" style="background: ${isSelected ? '#fcfdfc' : '#ffffff'}; border: ${isSelected ? '2px solid #15803d' : '1.5px solid #86efac'}; border-radius: 8px; padding: 14px 16px; box-shadow: ${isSelected ? '0 0 0 2px #15803d, 0 4px 10px rgba(21,128,61,0.12)' : '0 2px 4px rgba(0,0,0,0.03)'};">
                  <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; border-bottom: 1px solid #dcfce7; padding-bottom: 8px; margin-bottom: 10px;">
                    <div style="display: flex; align-items: flex-start; gap: 8px;">
                      <label style="display: inline-flex; align-items: center; gap: 5px; cursor: pointer; user-select: none; background: ${isSelected ? '#dcfce7' : '#f8fafc'}; border: 1.5px solid ${isSelected ? '#15803d' : '#cbd5e1'}; padding: 3px 8px; border-radius: 6px; margin-top: 1px;">
                        <input
                          type="checkbox"
                          class="kachi-kotiyan-checkbox"
                          id="chk-kachi-${kachi.id}"
                          data-kachi-id="${kachi.id}"
                          ${isSelected ? 'checked' : ''}
                          onchange="window.toggleSelectKachiForKotiyan('${kachi.id}', this.checked)"
                          style="width: 15px; height: 15px; accent-color: #15803d; cursor: pointer;"
                        />
                        <span id="chk-lbl-kachi-${kachi.id}" style="font-size: 11px; font-weight: 700; color: ${isSelected ? '#14532d' : '#475569'};">
                          ${isSelected ? 'নির্বাচিত' : 'নির্বাচন'}
                        </span>
                      </label>
                      <div>
                        <h4 style="margin: 0; font-size: 16px; font-weight: 800; color: #14532d;">
                          ${escapeHtml(kachi.name)}
                        </h4>
                        <div style="font-size: 11px; font-weight: 700; color: #64748b; font-family: monospace; margin-top: 2px;">
                          তারিখ: <span style="color: #15803d;">${escapeHtml(toDisplayDate(kachi.date || kachi.createdAt, true) || '-')}</span> • ID: <span style="color: #0369a1;">${kachi.id}</span>
                        </div>
                      </div>
                    </div>
                    <span style="font-size: 12px; font-weight: 800; background: #dcfce7; color: #15803d; border: 1px solid #86efac; padding: 2px 8px; border-radius: 4px; white-space: nowrap;">
                      স্টাফ: ${escapeHtml(kachi.assignedStaffName || 'অনির্ধারিত')}
                    </span>
                  </div>

                  <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; background: #f8fafc; border-radius: 6px; padding: 8px 10px; margin-bottom: 10px; font-size: 12.5px;">
                    <div>
                      <span style="color: #64748b;">মোট সারি / এন্ট্রি:</span>
                      <strong style="color: #0f172a; margin-left: 4px;">${toBengaliNumber(activeRows.length)} টি</strong>
                    </div>
                    <div>
                      <span style="color: #64748b;">মোট বীড়া:</span>
                      <strong style="color: #b45309; margin-left: 4px;">${toBengaliNumber(kBira)}</strong>
                    </div>
                    <div style="grid-column: span 2; border-top: 1px dashed #cbd5e1; padding-top: 4px; margin-top: 2px; display: flex; justify-content: space-between;">
                      <span style="font-weight: 700; color: #166534;">মোট টাকার হিসাব:</span>
                      <strong style="font-size: 14px; font-weight: 800; color: #14532d;">${formatCurrency(kTaka)}</strong>
                    </div>
                  </div>

                  <!-- Quick View of Rows -->
                  <div style="max-height: 140px; overflow-y: auto; border: 1px solid #e2e8f0; border-radius: 4px; background: #ffffff; margin-bottom: 10px;">
                    ${
                      activeRows.length === 0
                        ? '<div style="font-size: 12px; color: #94a3b8; text-align: center; padding: 16px;">এখনো কোনো এন্ট্রি করা হয়নি</div>'
                        : `
                          <table style="width: 100%; font-size: 11.5px; border-collapse: collapse;">
                            <thead>
                              <tr style="background: #f1f5f9; color: #475569;">
                                <th style="padding: 3px 6px; text-align: left;">পাইকার</th>
                                <th style="padding: 3px 6px; text-align: right;">বীড়া</th>
                                <th style="padding: 3px 6px; text-align: right;">দর</th>
                                <th style="padding: 3px 6px; text-align: right;">মোট</th>
                              </tr>
                            </thead>
                            <tbody>
                              ${
                                activeRows.slice(0, 6).map((r) => {
                                  const custObj = r.customerId
                                    ? storageService.findCustomerById(r.customerId)
                                    : (r.customer ? storageService.findCustomerByNameOrCode(r.customer) : undefined);
                                  const codeBn = custObj?.customerCode ? toBengaliNumber(formatCustomerCode(custObj.customerCode)) : '';
                                  return `
                                  <tr style="border-bottom: 1px solid #f8fafc;">
                                    <td style="padding: 3px 6px; color: #0f172a; font-weight: 600;">${escapeHtml(r.customer || '---')}${codeBn ? `<span style="color: #15803d; font-weight: 700;">, ${codeBn}</span>` : ''}</td>
                                    <td style="padding: 3px 6px; text-align: right; color: #0f172a;">${toBengaliNumber(r.quantity)}</td>
                                    <td style="padding: 3px 6px; text-align: right; color: #0f172a;">${toBengaliNumber(r.rate)}</td>
                                    <td style="padding: 3px 6px; text-align: right; font-weight: 700; color: #15803d;">${formatPrintNumberBengali(r.total)}</td>
                                  </tr>
                                `;
                                }).join('')
                              }
                            </tbody>
                          </table>
                        `
                    }
                  </div>

                  <div style="display: flex; justify-content: flex-end; gap: 6px; flex-wrap: wrap;">
                    <button
                      type="button"
                      class="btn btn-outline btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10"
                      onclick="window.openSingleKachiKotiyan('${kachi.id}')"
                      style="font-size: 11.5px; padding: 3px 8px; font-weight: 700; color: #166534; border: 1.5px solid #86efac; background: #f0fdf4;"
                      title="শুধুমাত্র এই কাঁচির খতিয়ান তৈরি করুন"
                    >
                      ${icon('fileText')} কাঁচির খতিয়ান
                    </button>
                    <button
                      type="button"
                      class="btn btn-secondary btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
                      onclick="window.switchView('chalan', '${kachi.id}')"
                      style="font-size: 11.5px; padding: 3px 8px;"
                    >
                      চালান দেখুন
                    </button>
                    <button
                      type="button"
                      class="btn btn-primary btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-bold rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]"
                      onclick="window.switchView('toka'); window.scrollToKachiCard('${kachi.id}');"
                      style="font-size: 11.5px; padding: 3px 8px; background: #15803d;"
                    >
                      টোকায় খুলুন
                    </button>
                  </div>
                </div>
              `;
            }).join('');

            const loadMoreCardsHtml = remainingKachis > 0 ? `
              <div style="grid-column: 1 / -1; text-align: center; padding: 10px 0;">
                <button
                  type="button"
                  class="btn btn-secondary btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
                  onclick="window.loadMoreDashboardKachis()"
                  style="font-weight: 700; color: #166534; background: #f0fdf4; border: 1.5px solid #86efac; padding: 7px 20px;"
                >
                  আরও ${toBengaliNumber(remainingKachis)}টি কাঁচি দেখুন (${toBengaliNumber(visibleKachis.length)}/${toBengaliNumber(displayedKachis.length)})
                </button>
              </div>
            ` : '';

            return cardsHtml + loadMoreCardsHtml;
          })()
        }
        </div>
      </section>

      <!-- Live Audit Stream -->
      <section style="background: #ffffff; border: 1.5px solid #cbd5e1; border-radius: 8px; padding: 18px 20px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; border-bottom: 1.5px solid #f1f5f9; padding-bottom: 8px;">
          <h3 style="font-size: 16px; font-weight: 800; color: #0f172a; margin: 0; display: flex; align-items: center; gap: 6px;">
            <span>${icon('notebook')}</span>
            <span>লাইভ অডিট ও এন্ট্রি পরিবর্তনের হিস্ট্রি লগ</span>
          </h3>
          <span style="font-size: 12px; color: #64748b; font-weight: 600;">
            সর্বশেষ ${toBengaliNumber(Math.min(auditLogs.length, 15))} টি ইভেন্ট
          </span>
        </div>

        <div style="max-height: 240px; overflow-y: auto; border: 1px solid #e2e8f0; border-radius: 6px;">
          ${
            auditLogs.length === 0
              ? '<div style="font-size: 13px; color: #94a3b8; text-align: center; padding: 24px;">কোনো অডিট রেকর্ড নেই।</div>'
              : `
                <table class="cust-table w-full border-collapse text-left text-[13px] [&_th]:py-1.75 [&_th]:px-1.25 [&_th]:bg-[#f8fafc] [&_th]:text-[#14532d] [&_th]:font-extrabold [&_th]:text-[13.5px] [&_th]:[border-bottom:1.5px_solid_#cbd5e1] [&_th]:whitespace-nowrap [&_th]:leading-[1.35] [&_th]:align-middle! [&&_td]:p-1 [&&_td]:[border-bottom:1px_solid_#f1f5f9] [&_td]:align-middle [&_tr:hover_td]:bg-[#fafbfc]" style="width: 100%; font-size: 12px; border-collapse: collapse;">
                  <thead>
                    <tr style="background: #f8fafc; color: #475569;">
                      <th style="width: 130px; text-align: left;">সময়</th>
                      <th style="width: 90px; text-align: center;">অ্যাকশন</th>
                      <th style="width: 100px; text-align: left;">ইউজার / রোল</th>
                      <th style="text-align: left;">বিবরণ / পরিবর্তন</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${
                      auditLogs.slice(-15).reverse().map((log) => {
                        let actionBadge = '';
                        if (log.action === 'CREATE') {
                          actionBadge = '<span style="background: #dcfce7; color: #15803d; padding: 1px 6px; border-radius: 4px; font-weight: 700; font-size: 11px;">তৈরি</span>';
                        } else if (log.action === 'UPDATE') {
                          actionBadge = '<span style="background: #fef3c7; color: #92400e; padding: 1px 6px; border-radius: 4px; font-weight: 700; font-size: 11px;">আপডেট</span>';
                        } else {
                          actionBadge = '<span style="background: #fee2e2; color: #b91c1c; padding: 1px 6px; border-radius: 4px; font-weight: 700; font-size: 11px;">বাতিল (Void)</span>';
                        }

                        let desc = '';
                        if (log.action === 'UPDATE' && log.previousValues && log.newValues) {
                          const changes: string[] = [];
                          if (log.previousValues.quantity !== log.newValues.quantity) {
                            changes.push(`পরিমাণ: ${toBengaliNumber(log.previousValues.quantity)} → ${toBengaliNumber(log.newValues.quantity)}`);
                          }
                          if (log.previousValues.rate !== log.newValues.rate) {
                            changes.push(`দর: ${toBengaliNumber(log.previousValues.rate)} → ${toBengaliNumber(log.newValues.rate)}`);
                          }
                          if (log.previousValues.customer !== log.newValues.customer) {
                            changes.push(`পাইকার: ${escapeHtml(log.previousValues.customer)} → ${escapeHtml(log.newValues.customer)}`);
                          }
                          desc = changes.join(' | ') || 'মান আপডেট করা হয়েছে';
                        } else if (log.newValues) {
                          desc = `পাইকার: ${escapeHtml(log.newValues.customer || '---')}, পরিমাণ: ${toBengaliNumber(log.newValues.quantity || 0)}, মোট: ${toBengaliNumber(log.newValues.total || 0)}`;
                        } else if (log.previousValues) {
                          desc = `বাতিলকৃত সারি: ${escapeHtml(log.previousValues.customer || '---')} (${toBengaliNumber(log.previousValues.total || 0)} টাকা)`;
                        }

                        const timeFormatted = log.timestamp ? new Date(log.timestamp).toLocaleTimeString('bn-BD') : '-';

                        return `
                          <tr style="border-bottom: 1px solid #f1f5f9;">
                            <td style="color: #64748b; font-family: monospace;">${timeFormatted}</td>
                            <td style="text-align: center;">${actionBadge}</td>
                            <td style="font-weight: 700; color: #0f172a;">${escapeHtml(log.userRole || log.userId || 'স্টাফ')}</td>
                            <td style="color: #334155;">${desc}</td>
                          </tr>
                        `;
                      }).join('')
                    }
                  </tbody>
                </table>
              `
          }
        </div>
      </section>
    </div>
  `;
}

export function quickSwitchStaffView(staffName: string): void {
  if (authService.isAuthenticated() && (authService.isStaff() || authService.isModerator())) {
    showToast('অননুমোদিত: স্টাফ পরিবর্তন করার অনুমতি নেই।', 'error');
    return;
  }
  storageService.setStaffUserName(staffName);
  storageService.syncStaffAssignmentUI?.();
  switchView('toka');
  showToast(`স্টাফ নির্বাচন: "${staffName}"`, 'info');
}

export function handleTriggerSyncQueue(): void {
  syncService.processQueue().then((res) => {
    if (res.success) {
      showToast(res.message, 'success');
    } else {
      showToast(res.message, 'warning');
    }
    renderAdminDashboard();
  });
}

// Staff Assignment Modal Handlers
export function openAssignStaffModal(optKachiId?: string): void {
  if (!storageService.canPerformAction('dashboard', 'manage')) {
    showToast('অননুমোদিত: স্টাফ বরাদ্দ পরিবর্তন করার অনুমতি নেই।', 'error');
    return;
  }
  const modal = document.getElementById('modal-assign-staff');
  const kachiSelect = document.getElementById('assign-kachi-select') as HTMLSelectElement | null;
  const staffSelect = document.getElementById('assign-staff-select') as HTMLSelectElement | null;
  const customInput = document.getElementById('assign-custom-staff-input') as HTMLInputElement | null;

  if (!modal) return;

  const kachis = storageService.getKachis().filter((k) => !k.isVoided);
  const staffList = storageService.getStaffList();

  if (kachiSelect) {
    if (kachis.length === 0) {
      kachiSelect.innerHTML = '<option value="">কোনো সক্রিয় কাঁচি নেই</option>';
    } else {
      kachiSelect.innerHTML = kachis
        .map(
          (k) =>
            `<option value="${escapeHtml(k.id)}"${k.id === optKachiId ? ' selected' : ''}>${escapeHtml(k.name)} (${escapeHtml(k.assignedStaffName || 'অনির্ধারিত')})</option>`
        )
        .join('');
    }
  }

  if (staffSelect) {
    staffSelect.innerHTML = staffList
      .map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`)
      .join('');
  }

  if (customInput) {
    customInput.value = '';
  }

  modal.classList.add('active');
}

export function closeAssignStaffModal(): void {
  const modal = document.getElementById('modal-assign-staff');
  if (modal) {
    modal.classList.remove('active');
  }
}

export function confirmAssignStaff(): void {
  if (!storageService.canPerformAction('dashboard', 'manage')) {
    showToast('অননুমোদিত: স্টাফ বরাদ্দ পরিবর্তন করার অনুমতি নেই।', 'error');
    return;
  }
  const kachiSelect = document.getElementById('assign-kachi-select') as HTMLSelectElement | null;
  const staffSelect = document.getElementById('assign-staff-select') as HTMLSelectElement | null;
  const customInput = document.getElementById('assign-custom-staff-input') as HTMLInputElement | null;

  const kachiId = kachiSelect?.value || '';
  if (!kachiId) {
    toast.warning('অনুগ্রহ করে একটি কাঁচি নির্বাচন করুন');
    return;
  }

  let staffName = '';
  const customName = customInput?.value?.trim() || '';
  if (customName) {
    storageService.addCustomStaffMember(customName);
    staffName = customName;
  } else {
    staffName = staffSelect?.value?.trim() || '';
  }

  if (!staffName) {
    toast.warning('অনুগ্রহ করে দায়িত্বপ্রাপ্ত স্টাফ নির্বাচন করুন বা নাম লিখুন');
    return;
  }

  const success = storageService.assignStaffToKachi(kachiId, staffName);
  if (success) {
    storageService.syncStaffAssignmentUI?.();
    closeAssignStaffModal();
    showToast(`কাঁচিতে "${staffName}"-কে সফলভাবে বরাদ্দ করা হয়েছে`, 'success');

    // Refresh active view
    const currentView = storageService.getCurrentView();
    if (currentView === 'dashboard') {
      renderAdminDashboard();
    } else {
      const gWin = window as unknown as Record<string, unknown>;
      if (typeof gWin.renderToka === 'function') {
        (gWin.renderToka as () => void)();
      }
    }
  } else {
    toast.warning('স্টাফ বরাদ্দ সংরক্ষণ করা যায়নি');
  }
}

// Global window attachment
if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).renderAdminDashboard = renderAdminDashboard;
  (window as unknown as Record<string, unknown>).quickSwitchStaffView = quickSwitchStaffView;
  (window as unknown as Record<string, unknown>).handleTriggerSyncQueue = handleTriggerSyncQueue;
  (window as unknown as Record<string, unknown>).openAssignStaffModal = openAssignStaffModal;
  (window as unknown as Record<string, unknown>).closeAssignStaffModal = closeAssignStaffModal;
  (window as unknown as Record<string, unknown>).confirmAssignStaff = confirmAssignStaff;
  (window as unknown as Record<string, unknown>).filterAdminDashboardKachis = filterAdminDashboardKachis;
  (window as unknown as Record<string, unknown>).toggleSelectKachiForKotiyan = toggleSelectKachiForKotiyan;
  (window as unknown as Record<string, unknown>).selectAllKachisForKotiyan = selectAllKachisForKotiyan;
  (window as unknown as Record<string, unknown>).clearSelectedKachisForKotiyan = clearSelectedKachisForKotiyan;
  (window as unknown as Record<string, unknown>).openSingleKachiKotiyan = openSingleKachiKotiyan;
  (window as unknown as Record<string, unknown>).openMultiKachiKotiyanModal = openMultiKachiKotiyanModal;
  (window as unknown as Record<string, unknown>).closeMultiKachiKotiyanModal = closeMultiKachiKotiyanModal;
  (window as unknown as Record<string, unknown>).confirmGenerateMultiKachiKotiyan = confirmGenerateMultiKachiKotiyan;
  (window as unknown as Record<string, unknown>).setDashboardDateFilter = setDashboardDateFilter;
  (window as unknown as Record<string, unknown>).setDashboardDateRange = setDashboardDateRange;
  (window as unknown as Record<string, unknown>).applyDashboardDateRange = applyDashboardDateRange;
  (window as unknown as Record<string, unknown>).getDashboardDateFilterState = getDashboardDateFilterState;
}

/**
 * Restore / মুছে ফেলা হিসাব Manager
 * Manages soft-deleted Toka rows, Kachis, Cash Receipts, Cash Expenses, and Baki entries.
 * Allows super_admin to audit, review, and restore deleted records without duplicating ledger balances.
 */

import { icon } from '@/src/lib/icons';
import { storageService, type DeletedItem } from '../../services/storage/storageService';
import { toBengaliNumber, escapeHtml } from '../../utils/bengali';
import { formatCurrency } from '../../utils/calculations';
import { showToast } from '../baki/bakiManager';

const RESTORE_PAGE_LIMIT = 50;
let activeCategoryFilter: 'all' | 'row' | 'kachi' | 'cash_receipt' | 'cash_expense' | 'due' | 'payment' = 'all';
let searchQuery: string = '';
let restorePageLimit: number = RESTORE_PAGE_LIMIT;
let restoreSearchDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let pendingRestoreItem: DeletedItem | null = null;
let pendingPermanentDeleteItem: DeletedItem | null = null;

function filterDeletedItemsList(allDeletedItems: DeletedItem[]): DeletedItem[] {
  const q = searchQuery.trim().toLowerCase();
  const filtered: DeletedItem[] = [];
  for (let i = 0; i < allDeletedItems.length; i++) {
    const item = allDeletedItems[i];
    if (activeCategoryFilter === 'due' || activeCategoryFilter === 'payment') {
      if (item.type !== 'due' && item.type !== 'payment') continue;
    } else if (activeCategoryFilter !== 'all' && item.type !== activeCategoryFilter) {
      continue;
    }
    if (q) {
      if (
        !item.title.toLowerCase().includes(q) &&
        !item.detail.toLowerCase().includes(q) &&
        !item.date.toLowerCase().includes(q) &&
        !item.deletedBy.toLowerCase().includes(q)
      ) {
        continue;
      }
    }
    filtered.push(item);
  }
  return filtered;
}

function buildRestoreRowsHtml(filtered: DeletedItem[]): string {
  if (filtered.length === 0) {
    return `
      <tr>
        <td colspan="6" style="padding: 36px 16px; text-align: center; color: #94a3b8; font-size: 14px;">
          কোনো মুছে ফেলা এন্ট্রি পাওয়া যায়নি
        </td>
      </tr>
    `;
  }

  const visibleCount = Math.min(filtered.length, restorePageLimit);
  const rowsHtml: string[] = new Array(visibleCount);

  for (let i = 0; i < visibleCount; i++) {
    const item = filtered[i];
    let typeBadge = '';
    if (item.type === 'row') {
      typeBadge = `<span style="background: #fef3c7; color: #92400e; border: 1px solid #fde68a; padding: 2px 7px; border-radius: 4px; font-weight: 700; font-size: 11px;">টোকা সারি</span>`;
    } else if (item.type === 'kachi') {
      typeBadge = `<span style="background: #fee2e2; color: #991b1b; border: 1px solid #fca5a5; padding: 2px 7px; border-radius: 4px; font-weight: 700; font-size: 11px;">কাঁচি</span>`;
    } else if (item.type === 'cash_receipt') {
      typeBadge = `<span style="background: #dcfce7; color: #166534; border: 1px solid #bbf7d0; padding: 2px 7px; border-radius: 4px; font-weight: 700; font-size: 11px;">ক্যাশ জমা</span>`;
    } else if (item.type === 'cash_expense') {
      typeBadge = `<span style="background: #f1f5f9; color: #475569; border: 1px solid #cbd5e1; padding: 2px 7px; border-radius: 4px; font-weight: 700; font-size: 11px;">ক্যাশ খরচ</span>`;
    } else {
      typeBadge = `<span style="background: #ede9fe; color: #5b21b6; border: 1px solid #ddd6fe; padding: 2px 7px; border-radius: 4px; font-weight: 700; font-size: 11px;">বাকি/জমা</span>`;
    }

    const moneyStr =
      item.amount !== undefined
        ? `৳ ${toBengaliNumber(item.amount.toLocaleString('en-US'))}`
        : item.quantity !== undefined
        ? `${toBengaliNumber(item.quantity)} বিরা`
        : '—';

    rowsHtml[i] = `
      <tr style="border-bottom: 1px solid #f1f5f9;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='#ffffff'">
        <td style="padding: 10px 12px; vertical-align: middle;">
          ${typeBadge}
        </td>
        <td style="padding: 10px 12px; vertical-align: middle;">
          <div style="font-weight: 700; color: #0f172a;">${escapeHtml(item.title)}</div>
          <div style="font-size: 11.5px; color: #64748b; margin-top: 2px;">${escapeHtml(item.detail)}</div>
        </td>
        <td style="padding: 10px 12px; vertical-align: middle; color: #475569; font-weight: 600;">
          ${escapeHtml(item.date || '—')}
        </td>
        <td style="padding: 10px 12px; vertical-align: middle; text-align: right; font-weight: 800; color: #0f172a;">
          ${moneyStr}
        </td>
        <td style="padding: 10px 12px; vertical-align: middle;">
          <div style="font-weight: 600; color: #334155; font-size: 12px;">${escapeHtml(item.deletedBy || 'অ্যাডমিন')}</div>
          <div style="font-size: 11px; color: #94a3b8;">${item.deletedAt ? new Date(item.deletedAt).toLocaleString('bn-BD') : '—'}</div>
        </td>
        <td style="padding: 10px 12px; vertical-align: middle; text-align: center;">
          <div style="display: flex; gap: 6px; justify-content: center; align-items: center; flex-wrap: wrap;">
            <button
              type="button"
              class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
              data-action="restore-item"
              onclick="window.openRestoreConfirmModal('${escapeHtml(item.type)}', '${escapeHtml(item.id)}', '${escapeHtml(item.parentId || '')}')"
              style="font-size: 12px; font-weight: 700; padding: 4px 10px; border-color: #86efac; color: #15803d; background: #f0fdf4;"
              title="রেকর্ডটি পুনরুদ্ধার করুন"
            >
              <span>${icon('restore')} রিস্টোর</span>
            </button>
            <button
              type="button"
              class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
              data-action="permanent-delete-item"
              onclick="window.openPermanentDeleteConfirmModal('${escapeHtml(item.type)}', '${escapeHtml(item.id)}', '${escapeHtml(item.parentId || '')}')"
              style="font-size: 12px; font-weight: 700; padding: 4px 10px; border-color: #fca5a5; color: #b91c1c; background: #fef2f2;"
              title="রেকর্ডটি স্থায়ীভাবে মুছে ফেলুন"
            >
              <span>${icon('trash')} স্থায়ী ডিলিট</span>
            </button>
          </div>
        </td>
      </tr>
    `;
  }

  const remaining = filtered.length - visibleCount;
  const loadMoreHtml =
    remaining > 0
      ? `
      <tr>
        <td colspan="6" style="padding: 12px; text-align: center; background: #f8fafc;">
          <button
            type="button"
            class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
            onclick="window.loadMoreRestoreItems()"
            style="font-size: 12.5px; font-weight: 700; padding: 6px 16px; color: #166534; background: #f0fdf4; border: 1.5px solid #86efac;"
          >
            ${icon('arrowDown')} আরও ${toBengaliNumber(remaining)} টি এন্ট্রি দেখুন (মোট ${toBengaliNumber(filtered.length)} টি)
          </button>
        </td>
      </tr>
    `
      : '';

  return rowsHtml.join('') + loadMoreHtml;
}

export function loadMoreRestoreItems(): void {
  restorePageLimit += RESTORE_PAGE_LIMIT;
  renderRestoreRowsOnly();
}

export function renderRestoreRowsOnly(): void {
  const tbody = document.getElementById('restore-items-tbody');
  if (!tbody) {
    renderRestoreView();
    return;
  }
  const allDeletedItems = storageService.getDeletedItems();
  const filtered = filterDeletedItemsList(allDeletedItems);
  tbody.innerHTML = buildRestoreRowsHtml(filtered);
}

export function renderRestoreView(): void {
  const container = document.getElementById('view-restore');
  if (!container) return;

  const isAdmin = storageService.canPerformAction('restore', 'view');

  if (!isAdmin) {
    container.innerHTML = `
      <div style="background: #ffffff; border: 1.5px solid #fecaca; border-radius: 8px; padding: 32px 20px; text-align: center; margin: 20px 0;">
        <div style="font-size: 36px; margin-bottom: 10px;">${icon('lock')}</div>
        <div style="font-size: 18px; font-weight: 800; color: #991b1b; margin-bottom: 6px;">অননুমোদিত অ্যাক্সেস</div>
        <div style="font-size: 14px; color: #64748b;">
          "Restore / মুছে ফেলা হিসাব" অংশটি শুধুমাত্র সুপার অ্যাডমিন অ্যাক্সেস এবং পরিচালনা করতে পারেন।
        </div>
      </div>
    `;
    return;
  }

  const allDeletedItems = storageService.getDeletedItems();
  const badgeEl = document.getElementById('nav-restore-count');
  if (badgeEl) {
    if (allDeletedItems.length > 0) {
      badgeEl.textContent = toBengaliNumber(allDeletedItems.length);
      badgeEl.style.display = 'inline-flex';
    } else {
      badgeEl.style.display = 'none';
    }
  }

  // Single-pass category counts + filtered list
  const filtered = filterDeletedItemsList(allDeletedItems);
  const countAll = allDeletedItems.length;
  let countRow = 0;
  let countKachi = 0;
  let countReceipt = 0;
  let countExpense = 0;
  let countDue = 0;
  for (let i = 0; i < allDeletedItems.length; i++) {
    const t = allDeletedItems[i].type;
    if (t === 'row') countRow++;
    else if (t === 'kachi') countKachi++;
    else if (t === 'cash_receipt') countReceipt++;
    else if (t === 'cash_expense') countExpense++;
    else if (t === 'due' || t === 'payment') countDue++;
  }

  container.innerHTML = `
    <header class="section-header gap-3 flex flex-col mb-4 sm:flex-row sm:justify-between sm:items-center" style="margin-bottom: 16px;">
      <div>
        <h2 style="font-size: 20px; font-weight: 800; color: #14532d; display: flex; align-items: center; gap: 8px;">
          <span>${icon('restore')}</span> Restore / মুছে ফেলা হিসাব
        </h2>
        <p style="font-size: 13px; color: #64748b; margin-top: 2px;">
          মুছে ফেলা টোকা সারি, কাঁচি, ক্যাশ জমা, ক্যাশ খরচ এবং বাকি রেকর্ডসমূহ নিরাপদে পুনরুদ্ধার বা স্থায়ীভাবে মুছে ফেলুন
        </p>
      </div>
      <div style="display: flex; gap: 8px; align-items: center;">
        <span style="font-size: 12.5px; font-weight: 700; color: #991b1b; background: #fee2e2; border: 1px solid #fca5a5; padding: 5px 12px; border-radius: 6px;">
          মোট মুছে ফেলা এন্ট্রি: ${toBengaliNumber(allDeletedItems.length)} টি
        </span>
      </div>
    </header>

    <!-- Filters & Search Toolbar -->
    <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 16px; background: #f8fafc; border: 1px solid #e2e8f0; padding: 10px 14px; border-radius: 8px;">
      <div style="display: flex; gap: 6px; flex-wrap: wrap;">
        <button
          type="button"
          class="btn ${activeCategoryFilter === 'all' ? 'btn-primary bg-[#166534] text-[#ffffff] [border:1px_solid_#14532d] [&&]:border-[#14532d] [&&]:font-bold hover:bg-[#14532d] hover:border-[#14532d]' : 'btn-secondary bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] hover:bg-[#f8fafc] [&&]:hover:border-[#94a3b8]'} py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10"
          onclick="window.setRestoreCategoryFilter('all')"
          style="font-size: 12px; font-weight: 700; padding: 5px 11px;"
        >
          সকল (${toBengaliNumber(countAll)})
        </button>
        <button
          type="button"
          class="btn ${activeCategoryFilter === 'row' ? 'btn-primary bg-[#166534] text-[#ffffff] [border:1px_solid_#14532d] [&&]:border-[#14532d] [&&]:font-bold hover:bg-[#14532d] hover:border-[#14532d]' : 'btn-secondary bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] hover:bg-[#f8fafc] [&&]:hover:border-[#94a3b8]'} py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10"
          onclick="window.setRestoreCategoryFilter('row')"
          style="font-size: 12px; font-weight: 700; padding: 5px 11px;"
        >
          টোকা সারি (${toBengaliNumber(countRow)})
        </button>
        <button
          type="button"
          class="btn ${activeCategoryFilter === 'kachi' ? 'btn-primary bg-[#166534] text-[#ffffff] [border:1px_solid_#14532d] [&&]:border-[#14532d] [&&]:font-bold hover:bg-[#14532d] hover:border-[#14532d]' : 'btn-secondary bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] hover:bg-[#f8fafc] [&&]:hover:border-[#94a3b8]'} py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10"
          onclick="window.setRestoreCategoryFilter('kachi')"
          style="font-size: 12px; font-weight: 700; padding: 5px 11px;"
        >
          কাঁচি (${toBengaliNumber(countKachi)})
        </button>
        <button
          type="button"
          class="btn ${activeCategoryFilter === 'cash_receipt' ? 'btn-primary bg-[#166534] text-[#ffffff] [border:1px_solid_#14532d] [&&]:border-[#14532d] [&&]:font-bold hover:bg-[#14532d] hover:border-[#14532d]' : 'btn-secondary bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] hover:bg-[#f8fafc] [&&]:hover:border-[#94a3b8]'} py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10"
          onclick="window.setRestoreCategoryFilter('cash_receipt')"
          style="font-size: 12px; font-weight: 700; padding: 5px 11px;"
        >
          ক্যাশ জমা (${toBengaliNumber(countReceipt)})
        </button>
        <button
          type="button"
          class="btn ${activeCategoryFilter === 'cash_expense' ? 'btn-primary bg-[#166534] text-[#ffffff] [border:1px_solid_#14532d] [&&]:border-[#14532d] [&&]:font-bold hover:bg-[#14532d] hover:border-[#14532d]' : 'btn-secondary bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] hover:bg-[#f8fafc] [&&]:hover:border-[#94a3b8]'} py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10"
          onclick="window.setRestoreCategoryFilter('cash_expense')"
          style="font-size: 12px; font-weight: 700; padding: 5px 11px;"
        >
          ক্যাশ খরচ (${toBengaliNumber(countExpense)})
        </button>
        <button
          type="button"
          class="btn ${activeCategoryFilter === 'due' || activeCategoryFilter === 'payment' ? 'btn-primary bg-[#166534] text-[#ffffff] [border:1px_solid_#14532d] [&&]:border-[#14532d] [&&]:font-bold hover:bg-[#14532d] hover:border-[#14532d]' : 'btn-secondary bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] hover:bg-[#f8fafc] [&&]:hover:border-[#94a3b8]'} py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10"
          onclick="window.setRestoreCategoryFilter('due')"
          style="font-size: 12px; font-weight: 700; padding: 5px 11px;"
        >
          বাকি ও জমা (${toBengaliNumber(countDue)})
        </button>
      </div>

      <div style="min-width: 220px; flex: 1; max-width: 320px;">
        <input
          type="text"
          id="restore-search-input"
          class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
          placeholder="নাম, বিবরণ বা তারিখ দিয়ে খুঁজুন..."
          value="${escapeHtml(searchQuery)}"
          oninput="window.handleRestoreSearch(this.value)"
          style="font-size: 12.5px; padding: 5px 10px; width: 100%;"
        />
      </div>
    </div>

    <!-- Items Table -->
    <div style="background: #ffffff; border: 1.5px solid #e2e8f0; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.02); margin-bottom: 20px;">
      <table style="width: 100%; border-collapse: collapse; text-align: left; font-size: 13px;">
        <thead>
          <tr style="background: #f1f5f9; border-bottom: 1.5px solid #cbd5e1; color: #334155;">
            <th style="padding: 10px 12px; font-weight: 800; width: 110px;">ধরন</th>
            <th style="padding: 10px 12px; font-weight: 800;">বিবরণ / শিরোনাম</th>
            <th style="padding: 10px 12px; font-weight: 800; width: 130px;">তারিখ</th>
            <th style="padding: 10px 12px; font-weight: 800; width: 130px; text-align: right;">পরিমাণ / টাকা</th>
            <th style="padding: 10px 12px; font-weight: 800; width: 180px;">কে ও কখন মুছেছেন</th>
            <th style="padding: 10px 12px; font-weight: 800; width: 235px; text-align: center;">অ্যাকশন</th>
          </tr>
        </thead>
        <tbody id="restore-items-tbody">
          ${buildRestoreRowsHtml(filtered)}
        </tbody>
      </table>
    </div>

    <!-- Data Backup, Export & Import Panel (Local vs Cloud transparent separation) -->
    <section id="data-backup-export-panel" style="background: #ffffff; border: 1.5px solid #cbd5e1; border-radius: 10px; padding: 18px; box-shadow: 0 1px 3px rgba(0,0,0,0.03);">
      <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 12px; margin-bottom: 14px; border-bottom: 1px solid #e2e8f0; padding-bottom: 12px;">
        <div>
          <h3 style="font-size: 17px; font-weight: 800; color: #0f172a; display: flex; align-items: center; gap: 8px; margin: 0;">
            <span>${icon('archive')}</span> সম্পূর্ণ ডেটা ব্যাকআপ, এক্সপোর্ট ও ইম্পোর্ট (IndexedDB + JSON)
          </h3>
          <p style="font-size: 12.5px; color: #475569; margin: 4px 0 0 0;">
            বড় ডেটাসেট (২,০০০+ কাঁচি ও হাজার হাজার টোকা) স্থায়ীভাবে IndexedDB-তে সংরক্ষিত হয়। নিরাপদ অফলাইন কপি রাখতে নিয়মিত JSON এক্সপোর্ট ডাউনলোড করুন।
          </p>
        </div>
        <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
          <button
            type="button"
            class="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]"
            onclick="window.exportFullBackupJson()"
            style="font-size: 12.5px; font-weight: 800; padding: 7px 14px;"
          >
            ${icon('arrowDown')} সম্পূর্ণ JSON ব্যাকআপ ডাউনলোড
          </button>
          <button
            type="button"
            class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
            onclick="window.createLocalSnapshotBackup()"
            style="font-size: 12.5px; font-weight: 700; padding: 7px 13px; border-color: #86efac; color: #166534; background: #f0fdf4;"
          >
            ${icon('camera')} যাচাইকৃত লোকাল স্ন্যাপশট সেভ
          </button>
        </div>
      </div>

      <!-- Storage Stats & Local vs Cloud Notice -->
      <div id="backup-storage-stats-box" style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 14px; margin-bottom: 14px; font-size: 12.5px; color: #334155;">
        স্টোরেজ তথ্য লোড হচ্ছে...
      </div>

      <!-- JSON Import Controls -->
      <div style="display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 12px 14px; margin-bottom: 14px;">
        <div style="font-size: 12.5px; color: #78350f;">
          <strong>${icon('inbox')} ব্যাকআপ ফাইল ইম্পোর্ট (Restore from JSON):</strong> পূর্বের সংরক্ষিত <code>.json</code> ব্যাকআপ ফাইল নির্বাচন করুন। ইম্পোর্টের আগে বর্তমান ডেটার একটি নিরাপত্তা স্ন্যাপশট স্বয়ংক্রিয়ভাবে সংরক্ষিত হবে।
        </div>
        <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
          <select id="backup-import-mode" class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!" style="font-size: 12.5px; padding: 5px 8px; width: auto;">
            <option value="merge">নিরাপদ মার্জ (পুরনো ও নতুন একত্র করুন)</option>
            <option value="replace">সম্পূর্ণ প্রতিস্থাপন (ব্যাকআপ দিয়ে রিপ্লেস)</option>
          </select>
          <label class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]" style="font-size: 12.5px; font-weight: 700; padding: 6px 12px; cursor: pointer; margin: 0;">
            ${icon('folderOpen')} JSON ফাইল বাছুন
            <input
              type="file"
              accept=".json,application/json"
              style="display: none;"
              onchange="window.handleBackupFileImport(this)"
            />
          </label>
        </div>
      </div>

      <!-- Saved Local Snapshot List -->
      <div>
        <div style="font-size: 13px; font-weight: 800; color: #1e293b; margin-bottom: 8px;">
          সংরক্ষিত যাচাইকৃত লোকাল ব্যাকআপ স্ন্যাপশট (IndexedDB)
        </div>
        <div id="local-backup-snapshots-list" style="font-size: 12.5px; color: #64748b;">
          তালিকা লোড হচ্ছে...
        </div>
      </div>
    </section>
  `;

  void refreshBackupDiagnosticsUI();
}

async function refreshBackupDiagnosticsUI(): Promise<void> {
  const statsBox = document.getElementById('backup-storage-stats-box');
  const listBox = document.getElementById('local-backup-snapshots-list');
  if (!statsBox && !listBox) return;

  try {
    const diag = await storageService.getStorageDiagnosticsSummary();
    if (statsBox) {
      const idbUsedMB = (diag.idbUsageBytes / (1024 * 1024)).toFixed(2);
      const idbQuotaMB = diag.idbQuotaBytes > 0 ? (diag.idbQuotaBytes / (1024 * 1024)).toFixed(0) : 'প্রচুর';
      statsBox.innerHTML = `
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px;">
          <div><strong>মোট কাঁচি (সক্রিয়/মোট):</strong> ${toBengaliNumber(diag.activeKachisCount)} / ${toBengaliNumber(diag.kachisCount)} টি</div>
          <div><strong>মোট টোকা এন্ট্রি:</strong> ${toBengaliNumber(diag.activeRowsCount)} / ${toBengaliNumber(diag.rowsCount)} টি</div>
          <div><strong>পাইকার সংখ্যা:</strong> ${toBengaliNumber(diag.customersCount)} জন</div>
          <div><strong>অডিট লগ:</strong> ${toBengaliNumber(diag.auditLogsCount)} টি</div>
          <div><strong>LocalStorage (৫ MB সীমা):</strong> ${toBengaliNumber(diag.localStorageUsedKB)} KB ${diag.localStorageLimitReached ? '<span style="color:#b45309; font-weight:700;">(সীমা পূর্ণ — IndexedDB সক্রিয়)</span>' : '<span style="color:#15803d;">(স্বাভাবিক)</span>'}</div>
          <div><strong>IndexedDB স্টোরেজ:</strong> ${idbUsedMB} MB / ${idbQuotaMB} MB</div>
        </div>
        <div style="margin-top: 8px; padding-top: 8px; border-top: 1px dashed #cbd5e1; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; font-size: 12px;">
          <span>${icon('save')} <strong>Local Storage / IndexedDB:</strong> সক্রিয় ও স্বয়ংক্রিয়ভাবে সংরক্ষিত (জিরো অটো-ডিলিট)</span>
          <span>${icon('cloud')} <strong>Cloud Backup:</strong> সংযুক্ত নয় (ডিভাইসের বাইরে কপি রাখতে JSON ব্যাকআপ ডাউনলোড করুন)</span>
        </div>
      `;
    }

    if (listBox) {
      const backups = await storageService.listLocalBackups();
      if (backups.length === 0) {
        listBox.innerHTML = '<div style="padding: 10px; background: #f8fafc; border-radius: 6px; color: #64748b;">এখনো কোনো ম্যানুয়াল স্ন্যাপশট তৈরি করা হয়নি। উপরে "যাচাইকৃত লোকাল স্ন্যাপশট সেভ" বাটনে ক্লিক করে সংরক্ষণ করতে পারেন।</div>';
      } else {
        listBox.innerHTML = backups
          .slice(0, 10)
          .map(
            (b) => `
              <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; padding: 8px 10px; border: 1px solid #e2e8f0; border-radius: 6px; margin-bottom: 6px; background: #f8fafc;">
                <div>
                  <strong style="color: #0f172a;">${escapeHtml(b.label)}</strong>
                  <span style="margin-left: 8px; color: #475569;">(${toBengaliNumber(b.summary.kachis)} কাঁচি, ${toBengaliNumber(b.summary.rows)} এন্ট্রি, ${toBengaliNumber(b.summary.customers)} পাইকার)</span>
                  <div style="font-size: 11px; color: #64748b;">সময়: ${new Date(b.createdAt).toLocaleString('bn-BD')}</div>
                </div>
                <button
                  type="button"
                  class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
                  onclick="window.restoreLocalSnapshotBackup('${b.id}')"
                  style="font-size: 12px; font-weight: 700; padding: 4px 10px; border-color: #93c5fd; color: #1d4ed8; background: #eff6ff;"
                >
                  ${icon('restore')} এই স্ন্যাপশট রিস্টোর
                </button>
              </div>
            `
          )
          .join('');
      }
    }
  } catch (err) {
    if (statsBox) statsBox.textContent = 'স্টোরেজ তথ্য লোড করা যায়নি।';
    console.warn('[RestoreManager] backup diagnostics error:', err);
  }
}

export async function exportFullBackupJson(): Promise<void> {
  await storageService.waitForAllPendingSaves();
  const snapshot = storageService.createExportSnapshot();
  const json = JSON.stringify(snapshot, null, 2);
  const verification = storageService.verifyBackupSnapshot(json);
  if (!verification.valid) {
    showToast(`ব্যাকআপ যাচাই ব্যর্থ: ${verification.error || 'অজানা ত্রুটি'}`, 'error');
    return;
  }

  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  a.href = url;
  a.download = `toka-hisab-backup-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  showToast(
    `সম্পূর্ণ JSON ব্যাকআপ ডাউনলোড হয়েছে (${toBengaliNumber(verification.stats.kachisCount)} কাঁচি, ${toBengaliNumber(verification.stats.rowsCount)} এন্ট্রি)।`,
    'success'
  );
}

export async function createLocalSnapshotBackup(): Promise<void> {
  const res = await storageService.createVerifiedLocalBackup('অ্যাডমিন ম্যানুয়াল ব্যাকআপ');
  if (res.success && res.record) {
    showToast(
      `যাচাইকৃত লোকাল স্ন্যাপশট সংরক্ষিত (${toBengaliNumber(res.record.summary.kachis)} কাঁচি, ${toBengaliNumber(res.record.summary.rows)} এন্ট্রি)`,
      'success'
    );
    await refreshBackupDiagnosticsUI();
  } else {
    showToast(res.error || 'স্ন্যাপশট সংরক্ষণ ব্যর্থ হয়েছে', 'error');
  }
}

export async function restoreLocalSnapshotBackup(backupId: string): Promise<void> {
  const res = await storageService.restoreFromLocalBackup(backupId, 'merge');
  if (res.success) {
    showToast(res.message, 'success');
    renderRestoreView();
  } else {
    showToast(res.message, 'error');
  }
}

export async function handleBackupFileImport(input: HTMLInputElement): Promise<void> {
  const file = input.files && input.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    const modeSelect = document.getElementById('backup-import-mode') as HTMLSelectElement | null;
    const mode = modeSelect?.value === 'replace' ? 'replace' : 'merge';
    const res = await storageService.importBackupSnapshot(text, mode);
    if (res.success) {
      showToast(res.message, 'success');
      renderRestoreView();
    } else {
      showToast(res.message, 'error');
    }
  } catch (err) {
    showToast(err instanceof Error ? err.message : 'ফাইল পড়া যায়নি', 'error');
  } finally {
    input.value = '';
  }
}

export function setRestoreCategoryFilter(cat: typeof activeCategoryFilter): void {
  activeCategoryFilter = cat;
  restorePageLimit = RESTORE_PAGE_LIMIT;
  renderRestoreView();
}

export function handleRestoreSearch(q: string): void {
  searchQuery = q;
  restorePageLimit = RESTORE_PAGE_LIMIT;
  if (restoreSearchDebounceTimer) {
    clearTimeout(restoreSearchDebounceTimer);
  }
  restoreSearchDebounceTimer = setTimeout(() => {
    restoreSearchDebounceTimer = null;
    renderRestoreRowsOnly();
  }, 100);
}

export function openRestoreConfirmModal(type: DeletedItem['type'], id: string, parentId?: string): void {
  const allDeletedItems = storageService.getDeletedItems();
  const target = allDeletedItems.find(
    (i) => i.type === type && i.id === id && (!parentId || (i.parentId || '') === parentId)
  );
  if (!target) {
    showToast('রেকর্ডটি পাওয়া যায়নি', 'error');
    return;
  }

  pendingRestoreItem = target;
  const modal = document.getElementById('modal-restore-confirm');
  if (!modal) return;

  const descEl = document.getElementById('restore-confirm-detail');
  if (descEl) {
    descEl.innerHTML = `
      <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px; margin: 12px 0; text-align: left; font-size: 13.5px; line-height: 1.5;">
        <div><strong>ধরন:</strong> ${escapeHtml(target.typeName)}</div>
        <div><strong>শিরোনাম:</strong> ${escapeHtml(target.title)}</div>
        <div><strong>বিবরণ:</strong> ${escapeHtml(target.detail)}</div>
        <div><strong>তারিখ:</strong> ${escapeHtml(target.date)}</div>
        ${target.amount !== undefined ? `<div><strong>টাকার পরিমাণ:</strong> ৳ ${toBengaliNumber(target.amount.toLocaleString('en-US'))}</div>` : ''}
        ${target.quantity !== undefined ? `<div><strong>বিরা:</strong> ${toBengaliNumber(target.quantity)}</div>` : ''}
        <div style="font-size: 12px; color: #64748b; margin-top: 6px;">
          মুছেছেন: ${escapeHtml(target.deletedBy)} • ${target.deletedAt ? new Date(target.deletedAt).toLocaleString('bn-BD') : ''}
        </div>
      </div>
    `;
  }

  modal.classList.add('active');
}

export function closeRestoreConfirmModal(): void {
  const modal = document.getElementById('modal-restore-confirm');
  if (modal) modal.classList.remove('active');
  pendingRestoreItem = null;
}

export function confirmRestoreItem(): void {
  if (!pendingRestoreItem) return;

  const { type, id, parentId } = pendingRestoreItem;
  let success = false;

  if (type === 'row' && parentId) {
    success = storageService.restoreKachiRow(parentId, id);
  } else if (type === 'kachi') {
    success = storageService.restoreKachi(id);
  } else if (type === 'cash_receipt') {
    success = storageService.restoreCashReceipt(id);
  } else if (type === 'cash_expense') {
    success = storageService.restoreCashExpense(id);
  } else if (type === 'due' && parentId) {
    success = storageService.restoreDueEntry(parentId, id);
  } else if (type === 'payment' && parentId) {
    success = storageService.restorePaymentEntry(parentId, id);
  }

  if (success) {
    showToast(`রেকর্ডটি সফলভাবে পুনরুদ্ধার (Restore) করা হয়েছে!`, 'success');
    closeRestoreConfirmModal();
    renderRestoreView();
  } else {
    showToast('পুনরুদ্ধার ব্যর্থ হয়েছে বা অনুমতি নেই', 'error');
  }
}

export function openPermanentDeleteConfirmModal(
  type: DeletedItem['type'],
  id: string,
  parentId?: string
): void {
  if (!storageService.canPerformAction('restore', 'delete')) {
    showToast('অননুমোদিত: স্থায়ীভাবে মুছে ফেলার অনুমতি নেই', 'error');
    return;
  }

  const allDeletedItems = storageService.getDeletedItems();
  const target = allDeletedItems.find(
    (i) => i.type === type && i.id === id && (!parentId || (i.parentId || '') === parentId)
  );
  if (!target) {
    showToast('রেকর্ডটি পাওয়া যায়নি', 'error');
    return;
  }

  pendingPermanentDeleteItem = target;
  const modal = document.getElementById('modal-permanent-delete-confirm');
  if (!modal) return;

  const textEl = document.getElementById('permanent-delete-confirm-text');
  if (textEl) {
    textEl.textContent = 'আপনি কি নিশ্চিত? এই হিসাব স্থায়ীভাবে মুছে যাবে এবং আর ফিরিয়ে আনা যাবে না।';
  }

  const descEl = document.getElementById('permanent-delete-confirm-detail');
  if (descEl) {
    descEl.innerHTML = `
      <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 6px; padding: 12px; margin-top: 12px; text-align: left; font-size: 13.5px; line-height: 1.5; color: #1e293b;">
        <div><strong>ধরন:</strong> ${escapeHtml(target.typeName)}</div>
        <div><strong>শিরোনাম:</strong> ${escapeHtml(target.title)}</div>
        <div><strong>বিবরণ:</strong> ${escapeHtml(target.detail)}</div>
        <div><strong>তারিখ:</strong> ${escapeHtml(target.date || '—')}</div>
        ${target.amount !== undefined ? `<div><strong>টাকার পরিমাণ:</strong> ৳ ${toBengaliNumber(target.amount.toLocaleString('en-US'))}</div>` : ''}
        ${target.quantity !== undefined ? `<div><strong>বিরা:</strong> ${toBengaliNumber(target.quantity)}</div>` : ''}
        <div style="font-size: 12px; color: #64748b; margin-top: 6px;">
          মুছেছেন: ${escapeHtml(target.deletedBy)} • ${target.deletedAt ? new Date(target.deletedAt).toLocaleString('bn-BD') : '—'}
        </div>
      </div>
    `;
  }

  modal.classList.add('active');
}

export function closePermanentDeleteConfirmModal(): void {
  const modal = document.getElementById('modal-permanent-delete-confirm');
  if (modal) modal.classList.remove('active');
  pendingPermanentDeleteItem = null;
}

export function confirmPermanentDeleteItem(): void {
  if (!pendingPermanentDeleteItem) return;

  const { type, id, parentId } = pendingPermanentDeleteItem;
  const success = storageService.permanentlyDeleteDeletedItem(type, id, parentId);

  if (success) {
    showToast('রেকর্ডটি স্থায়ীভাবে মুছে ফেলা হয়েছে!', 'success');
    closePermanentDeleteConfirmModal();
    renderRestoreView();
  } else {
    showToast('স্থায়ীভাবে মুছে ফেলা ব্যর্থ হয়েছে বা অনুমতি নেই', 'error');
  }
}

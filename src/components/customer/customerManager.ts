/**
 * Customer Directory Manager
 * Handles customer listings, search, filtering by status,
 * customer creation, profile editing, and transaction history inspection.
 */

import { toast } from 'sonner';
import { icon } from '@/src/lib/icons';
import { storageService } from '../../services/storage/storageService';
import {
  toBengaliNumber,
  getFormattedToday,
  escapeHtml,
  parseBengaliOrEnglishNumber,
  bengaliToEnglishDigits
} from '../../utils/bengali';
import { generateCustomerCode, formatCustomerCode, formatCurrency } from '../../utils/calculations';
import { updateCustomerCountBadge } from '../common/navigation';
import type { Customer, CustomerStatusFilter } from '../../types/index';

const CUSTOMER_PAGE_LIMIT = 50;
let customerPageLimit = CUSTOMER_PAGE_LIMIT;
let customerSearchDebounceTimer: ReturnType<typeof setTimeout> | null = null;

interface CustomerSearchTokens {
  codeRaw: string;
  codeStripped: string;
  nameLower: string;
  mobileLower: string;
  addressLower: string;
  formattedCodeBn: string;
  mobileBn: string;
}

const customerSearchTokensMap = new WeakMap<Customer, CustomerSearchTokens>();

function getCustomerSearchTokens(cust: Customer): CustomerSearchTokens {
  const existing = customerSearchTokensMap.get(cust);
  if (existing) return existing;
  const codeRaw = (cust.customerCode || '').toLowerCase();
  const tokens: CustomerSearchTokens = {
    codeRaw,
    codeStripped: codeRaw.replace(/^[c][-_]?/, ''),
    nameLower: (cust.name || '').toLowerCase(),
    mobileLower: (cust.mobile || '').toLowerCase(),
    addressLower: (cust.address || '').toLowerCase(),
    formattedCodeBn: toBengaliNumber(formatCustomerCode(cust.customerCode)),
    mobileBn: cust.mobile ? toBengaliNumber(escapeHtml(cust.mobile)) : '',
  };
  customerSearchTokensMap.set(cust, tokens);
  return tokens;
}

export function loadMoreCustomers(): void {
  customerPageLimit += CUSTOMER_PAGE_LIMIT;
  renderCustomerTable();
}

export function renderCustomerTable(): void {
  const tbody = document.getElementById('customers-tbody');
  if (!tbody) return;

  const customers = storageService.getCustomers();
  const q = storageService.getCustomerSearchQuery().trim().toLowerCase();
  const qEng = q ? bengaliToEnglishDigits(q).toLowerCase() : '';
  const filter = storageService.getCustomerStatusFilter();
  const strippedQ = q ? q.replace(/^[c][-_]?/, '') : '';
  const strippedQEng = qEng ? qEng.replace(/^[c][-_]?/, '') : '';

  const filtered: Customer[] = [];
  for (let i = 0; i < customers.length; i++) {
    const cust = customers[i];
    if (filter !== 'all' && cust.status !== filter) {
      continue;
    }
    if (q) {
      const tok = getCustomerSearchTokens(cust);
      const matchCode =
        tok.codeRaw.includes(q) ||
        tok.codeRaw.includes(qEng) ||
        (strippedQ.length > 0 && tok.codeStripped.includes(strippedQ)) ||
        (strippedQEng.length > 0 && tok.codeStripped.includes(strippedQEng));
      if (
        !matchCode &&
        !tok.nameLower.includes(q) &&
        !tok.mobileLower.includes(q) &&
        !tok.mobileLower.includes(qEng) &&
        !tok.addressLower.includes(q)
      ) {
        continue;
      }
    }
    filtered.push(cust);
  }

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" style="text-align: center; color: #94a3b8; padding: 28px 14px;">
          কোনো পার্টি বা খরিদ্দার পাওয়া যায়নি
        </td>
      </tr>
    `;
    return;
  }

  const visibleCount = Math.min(filtered.length, customerPageLimit);
  const rowsHtml: string[] = new Array(visibleCount);

  for (let i = 0; i < visibleCount; i++) {
    const cust = filtered[i];
    const tok = getCustomerSearchTokens(cust);
    const statusHtml =
      cust.status === 'active'
        ? '<span class="status-badge status-active py-0.75 px-2 gap-1.25 inline-flex items-center rounded-xl text-[12px] font-semibold bg-[#ecfdf5] text-[#059669] [border:1px_solid_#a7f3d0]">সক্রিয়</span>'
        : '<span class="status-badge status-inactive py-0.75 px-2 gap-1.25 inline-flex items-center rounded-xl text-[12px] font-semibold bg-[#f1f5f9] text-[#64748b] [border:1px_solid_#cbd5e1]">নিষ্ক্রিয়</span>';

    rowsHtml[i] = `
      <tr id="cust-row-${cust.customerId}">
        <td>
          <span class="code-badge py-0.5 px-1.5 [font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace] text-[12.5px] font-bold text-[#0284c7] bg-[#f0f9ff] [border:1px_solid_#bae6fd] [&&]:rounded-sm">${tok.formattedCodeBn}</span>
        </td>
        <td style="font-weight: 600; color: #0f172a;">
          ${escapeHtml(cust.name)}
        </td>
        <td style="color: #475569;">
          ${cust.address ? escapeHtml(cust.address) : '<span style="color: #cbd5e1;">-</span>'}
        </td>
        <td style="color: #475569; font-family: ui-monospace, SFMono-Regular, monospace;">
          ${tok.mobileBn || '<span style="color: #cbd5e1;">-</span>'}
        </td>
        <td>${statusHtml}</td>
        <td style="text-align: right;">
          <div class="action-btn-group gap-1.5 flex items-center" style="justify-content: flex-end; gap: 4px;">
            <button type="button" class="btn btn-secondary btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]" onclick="viewCustomerDetails('${cust.customerId}')" title="বিবরণ দেখুন">
              বিবরণ
            </button>
            <button type="button" class="btn btn-secondary btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]" onclick="openEditCustomerModal('${cust.customerId}')" title="তথ্য সম্পাদনা করুন">
              সম্পাদনা
            </button>
            <button type="button" class="btn btn-sm py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10" style="background-color: #fee2e2; color: #b91c1c; border: 1px solid #fca5a5; font-weight: 700;" onclick="openDeleteCustomerModal('${cust.customerId}')" title="পাইকার মুছে ফেলুন">
              ডিলিট
            </button>
          </div>
        </td>
      </tr>
    `;
  }

  const remaining = filtered.length - visibleCount;
  const loadMoreRowHtml =
    remaining > 0
      ? `
      <tr>
        <td colspan="6" style="text-align: center; padding: 12px; background: #f8fafc;">
          <button
            type="button"
            class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
            onclick="window.loadMoreCustomers()"
            style="font-weight: 700; color: #166534; background: #f0fdf4; border: 1.5px solid #86efac; padding: 7px 18px;"
          >
            ${icon('arrowDown')} আরও ${toBengaliNumber(remaining)} জন পাইকার দেখুন (মোট ${toBengaliNumber(filtered.length)} জন)
          </button>
        </td>
      </tr>
    `
      : '';

  tbody.innerHTML = rowsHtml.join('') + loadMoreRowHtml;
}

export function handleCustomerSearch(val: string): void {
  storageService.setCustomerSearchQuery(val);
  customerPageLimit = CUSTOMER_PAGE_LIMIT;
  if (customerSearchDebounceTimer) {
    clearTimeout(customerSearchDebounceTimer);
  }
  customerSearchDebounceTimer = setTimeout(() => {
    customerSearchDebounceTimer = null;
    renderCustomerTable();
  }, 100);
}

export function setCustomerStatusFilter(status: CustomerStatusFilter): void {
  storageService.setCustomerStatusFilter(status);
  customerPageLimit = CUSTOMER_PAGE_LIMIT;
  (['all', 'active', 'inactive'] as CustomerStatusFilter[]).forEach((s) => {
    const btn = document.getElementById(`filter-${s}`);
    if (btn) {
      if (s === status) btn.classList.add('active');
      else btn.classList.remove('active');
    }
  });
  renderCustomerTable();
}

/**
 * Add Customer Modal Handlers
 */
export function openAddCustomerModal(): void {
  if (!storageService.canPerformAction('customer', 'create')) {
    toast.warning('আপনার অ্যাকাউন্টে নতুন পাইকার যোগ করার অনুমতি নেই।');
    return;
  }
  const addCustModal = document.getElementById('add-customer-modal');
  const custNewName = document.getElementById('cust-new-name') as HTMLInputElement | null;
  const custNewAddress = document.getElementById('cust-new-address') as HTMLInputElement | null;
  const custNewMobile = document.getElementById('cust-new-mobile') as HTMLInputElement | null;

  if (addCustModal) {
    addCustModal.classList.add('active');
    if (custNewName) custNewName.value = '';
    if (custNewAddress) custNewAddress.value = '';
    if (custNewMobile) custNewMobile.value = '';
    setTimeout(() => {
      if (custNewName) custNewName.focus();
    }, 60);
  }
}

export function closeAddCustomerModal(): void {
  const addCustModal = document.getElementById('add-customer-modal');
  if (addCustModal) addCustModal.classList.remove('active');
}

export function confirmAddCustomer(): void {
  if (!storageService.canPerformAction('customer', 'create')) {
    closeAddCustomerModal();
    return;
  }
  const custNewName = document.getElementById('cust-new-name') as HTMLInputElement | null;
  const custNewAddress = document.getElementById('cust-new-address') as HTMLInputElement | null;
  const custNewMobile = document.getElementById('cust-new-mobile') as HTMLInputElement | null;

  const name = custNewName ? custNewName.value.trim() : '';
  if (!name) {
    toast.warning('পাইকারের নাম অবশ্যই লিখতে হবে!');
    if (custNewName) custNewName.focus();
    return;
  }

  // Check for duplicate name (collapsed whitespace)
  const normNewName = name.replace(/\s+/g, ' ').toLowerCase();
  const existingCust = storageService.getCustomers().find(
    (c) => c.name.trim().replace(/\s+/g, ' ').toLowerCase() === normNewName
  );
  if (existingCust) {
    toast.warning(`সতর্কতা: "${name}" নামে একজন পাইকার ইতিমধ্যে তালিকায় বিদ্যমান (কোড: ${toBengaliNumber(formatCustomerCode(existingCust.customerCode))})!`);
    if (custNewName) custNewName.focus();
    return;
  }

  const address = custNewAddress ? custNewAddress.value.trim() : '';
  const mobile = custNewMobile ? custNewMobile.value.trim() : '';

  const newCode = storageService.allocateNextCustomerCode();
  const newId = 'cust_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4);

  const newCust: Customer = {
    customerId: newId,
    customerCode: newCode,
    name: name,
    address: address,
    mobile: mobile,
    status: 'active',
    createdAt: getFormattedToday(),
  };

  const added = storageService.addCustomer(newCust);
  if (!added) {
    toast.warning('এই নামে বা কোডে একজন পাইকার ইতিমধ্যে বিদ্যমান!');
    return;
  }
  updateCustomerCountBadge();
  closeAddCustomerModal();
  renderCustomerTable();
}

/**
 * Edit Customer Modal Handlers
 */
export function openEditCustomerModal(customerId: string): void {
  if (!storageService.canPerformAction('customer', 'edit')) {
    toast.warning('আপনার অ্যাকাউন্টে পাইকারের তথ্য সম্পাদনার অনুমতি নেই।');
    return;
  }
  const cust = storageService.findCustomerById(customerId);
  if (!cust) return;

  const custEditId = document.getElementById('cust-edit-id') as HTMLInputElement | null;
  const custEditCode = document.getElementById('cust-edit-code') as HTMLInputElement | null;
  const custEditName = document.getElementById('cust-edit-name') as HTMLInputElement | null;
  const custEditAddress = document.getElementById('cust-edit-address') as HTMLInputElement | null;
  const custEditMobile = document.getElementById('cust-edit-mobile') as HTMLInputElement | null;
  const custEditStatus = document.getElementById('cust-edit-status') as HTMLSelectElement | null;
  const editCustModal = document.getElementById('edit-customer-modal');

  if (custEditId) custEditId.value = cust.customerId;
  if (custEditCode) custEditCode.value = formatCustomerCode(cust.customerCode);
  if (custEditName) custEditName.value = cust.name;
  if (custEditAddress) custEditAddress.value = cust.address || '';
  if (custEditMobile) custEditMobile.value = cust.mobile || '';
  if (custEditStatus) custEditStatus.value = cust.status;

  if (editCustModal) {
    editCustModal.classList.add('active');
    setTimeout(() => {
      if (custEditName) custEditName.focus();
    }, 60);
  }
}

export function closeEditCustomerModal(): void {
  const editCustModal = document.getElementById('edit-customer-modal');
  if (editCustModal) editCustModal.classList.remove('active');
}

export function confirmEditCustomer(): void {
  if (!storageService.canPerformAction('customer', 'edit')) {
    closeEditCustomerModal();
    return;
  }
  const custEditId = document.getElementById('cust-edit-id') as HTMLInputElement | null;
  const custEditName = document.getElementById('cust-edit-name') as HTMLInputElement | null;
  const custEditAddress = document.getElementById('cust-edit-address') as HTMLInputElement | null;
  const custEditMobile = document.getElementById('cust-edit-mobile') as HTMLInputElement | null;
  const custEditStatus = document.getElementById('cust-edit-status') as HTMLSelectElement | null;

  const id = custEditId ? custEditId.value : '';
  const cust = storageService.findCustomerById(id);
  if (!cust) return;

  const newName = custEditName ? custEditName.value.trim() : '';
  if (!newName) {
    toast.warning('পাইকারের নাম অবশ্যই দিতে হবে!');
    return;
  }

  // Check duplicate with another customer
  const normEditName = newName.replace(/\s+/g, ' ').toLowerCase();
  const dupOther = storageService.getCustomers().find(
    (c) => c.customerId !== id && c.name.trim().replace(/\s+/g, ' ').toLowerCase() === normEditName
  );
  if (dupOther) {
    toast.warning(`সতর্কতা: "${newName}" নামে অন্য একজন পাইকার তালিকায় রয়েছে! অনুগ্রহ করে ভিন্ন নাম দিন।`);
    return;
  }

  cust.name = newName;
  cust.address = custEditAddress ? custEditAddress.value.trim() : '';
  cust.mobile = custEditMobile ? custEditMobile.value.trim() : '';
  cust.status = (custEditStatus ? custEditStatus.value : 'active') as 'active' | 'inactive';

  // Synchronize customer name in existing Toka rows with this customerId (keep permanent customerCode unchanged)
  const nowIso = new Date().toISOString();
  const kachis = storageService.getKachis();
  let anyRowUpdated = false;
  kachis.forEach((kachi) => {
    let kachiChanged = false;
    kachi.rows.forEach((r) => {
      if (r.customerId === id && r.customer !== newName) {
        r.customer = newName;
        r.updatedAt = nowIso;
        r.version = (r.version || 1) + 1;
        kachiChanged = true;
        storageService.markKachiDirty(kachi.id, r.id);
      }
    });
    if (kachiChanged) {
      kachi.updatedAt = nowIso;
      kachi.version = (kachi.version || 1) + 1;
      anyRowUpdated = true;
    }
  });

  storageService.saveCustomers();
  if (anyRowUpdated) {
    storageService.saveKachis();
  }
  closeEditCustomerModal();
  renderCustomerTable();
}

/**
 * View Customer Details Modal Handlers
 */
export function viewCustomerDetails(customerId: string): void {
  const cust = storageService.findCustomerById(customerId);
  if (!cust) return;

  storageService.setCurrentViewingCustomerId(customerId);

  const codeEl = document.getElementById('view-cust-code');
  const nameEl = document.getElementById('view-cust-name');
  const addrEl = document.getElementById('view-cust-address');
  const mobEl = document.getElementById('view-cust-mobile');
  const statEl = document.getElementById('view-cust-status');
  const creatEl = document.getElementById('view-cust-created');

  if (codeEl) codeEl.textContent = toBengaliNumber(formatCustomerCode(cust.customerCode));
  if (nameEl) nameEl.textContent = cust.name;
  if (addrEl) addrEl.textContent = cust.address || 'ঠিকানা নেই';
  if (mobEl) mobEl.textContent = cust.mobile ? toBengaliNumber(cust.mobile) : 'মোবাইল নেই';
  if (statEl) statEl.textContent = cust.status === 'active' ? 'সক্রিয়' : 'নিষ্ক্রিয়';
  if (creatEl) creatEl.textContent = toBengaliNumber(cust.createdAt || '০১ জানুয়ারি ২০২৬');

  // Calculate transactions for this customer across all current Toka rows
  let trxCount = 0;
  let trxTotal = 0;
  const kachis = storageService.getKachis();
  kachis.forEach((k) => {
    if (k.isVoided) return;
    k.rows.forEach((r) => {
      if (r.isVoided) return;
      if (r.customerId === cust.customerId || (r.customer && r.customer.trim() === cust.name.trim())) {
        trxCount++;
        const qty = Number(parseBengaliOrEnglishNumber(r.quantity)) || 0;
        const rate = Number(parseBengaliOrEnglishNumber(r.rate)) || 0;
        trxTotal += qty * rate;
      }
    });
  });

  const trxCountEl = document.getElementById('view-cust-trx-count');
  const trxTotalEl = document.getElementById('view-cust-trx-total');
  if (trxCountEl) trxCountEl.textContent = toBengaliNumber(trxCount);
  if (trxTotalEl) trxTotalEl.textContent = formatCurrency(trxTotal);

  const viewCustModal = document.getElementById('view-customer-modal');
  if (viewCustModal) viewCustModal.classList.add('active');
}

export function closeViewCustomerModal(): void {
  storageService.setCurrentViewingCustomerId(null);
  const viewCustModal = document.getElementById('view-customer-modal');
  if (viewCustModal) viewCustModal.classList.remove('active');
}

export function openEditCustomerModalFromView(): void {
  const id = storageService.getCurrentViewingCustomerId();
  closeViewCustomerModal();
  if (id) {
    openEditCustomerModal(id);
  }
}

/**
 * Toggle Customer Status (Active / Inactive)
 */
export function toggleCustomerStatus(customerId: string): void {
  if (!storageService.canPerformAction('customer', 'edit')) {
    toast.warning('আপনার অ্যাকাউন্টে পাইকারের অবস্থা পরিবর্তনের অনুমতি নেই।');
    return;
  }
  storageService.toggleCustomerStatus(customerId);
  renderCustomerTable();
}

/**
 * Delete Wholesaler Modal Handlers
 */
export function openDeleteCustomerModal(customerId: string): void {
  if (!storageService.canPerformAction('customer', 'delete')) {
    toast.warning('আপনার অ্যাকাউন্টে পাইকার মুছে ফেলার অনুমতি নেই।');
    return;
  }
  const cust = storageService.findCustomerById(customerId);
  if (!cust) return;

  const modal = document.getElementById('delete-customer-modal');
  const idInput = document.getElementById('cust-delete-id') as HTMLInputElement | null;
  const infoEl = document.getElementById('delete-customer-info');

  if (idInput) idInput.value = cust.customerId;
  if (infoEl) {
    infoEl.innerHTML = `
      <div style="font-weight: 800; color: #0f172a; font-size: 15px;">${escapeHtml(cust.name)}</div>
      <div style="font-size: 12.5px; color: #64748b; margin-top: 3px;">
        কোড: <strong style="color: #166534;">${toBengaliNumber(formatCustomerCode(cust.customerCode))}</strong>
        ${cust.mobile ? ` | মোবাইল: <strong>${toBengaliNumber(escapeHtml(cust.mobile))}</strong>` : ''}
      </div>
    `;
  }

  if (modal) modal.classList.add('active');
}

export function closeDeleteCustomerModal(): void {
  const modal = document.getElementById('delete-customer-modal');
  const idInput = document.getElementById('cust-delete-id') as HTMLInputElement | null;
  if (idInput) idInput.value = '';
  if (modal) modal.classList.remove('active');
}

export function confirmDeleteCustomer(): void {
  if (!storageService.canPerformAction('customer', 'delete')) {
    closeDeleteCustomerModal();
    return;
  }
  const idInput = document.getElementById('cust-delete-id') as HTMLInputElement | null;
  const customerId = idInput ? idInput.value : '';
  if (!customerId) return;

  storageService.deleteCustomer(customerId);
  closeDeleteCustomerModal();
  updateCustomerCountBadge();
  renderCustomerTable();
}

/**
 * Customer Directory Manager
 * Handles customer listings, search, filtering by status,
 * customer creation, profile editing, and transaction history inspection.
 */

import { toast } from 'sonner';
import { invalidateView } from '@/src/lib/viewStore';
import { storageService } from '../../services/storage/storageService';
import {
  toBengaliNumber,
  getFormattedToday,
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
    mobileBn: cust.mobile ? toBengaliNumber(cust.mobile) : '',
  };
  customerSearchTokensMap.set(cust, tokens);
  return tokens;
}

export function loadMoreCustomers(): void {
  customerPageLimit += CUSTOMER_PAGE_LIMIT;
  renderCustomerTable();
}

export function getCustomerDisplay(cust: Customer): { code: string; mobile: string } {
  const tok = getCustomerSearchTokens(cust);
  return { code: tok.formattedCodeBn, mobile: tok.mobileBn };
}

export interface CustomerViewModel {
  statusFilter: CustomerStatusFilter;
  filteredCount: number;
  visibleCustomers: Customer[];
  remaining: number;
}

function filterCustomers(): Customer[] {
  const customers = storageService.getCustomers();
  const q = storageService.getCustomerSearchQuery().trim().toLowerCase();
  const qEng = q ? bengaliToEnglishDigits(q).toLowerCase() : '';
  const filter = storageService.getCustomerStatusFilter();
  const strippedQ = q ? q.replace(/^[c][-_]?/, '') : '';
  const strippedQEng = qEng ? qEng.replace(/^[c][-_]?/, '') : '';

  return customers.filter((cust) => {
    if (filter !== 'all' && cust.status !== filter) return false;
    if (!q) return true;
    const tok = getCustomerSearchTokens(cust);
    const matchCode =
      tok.codeRaw.includes(q) ||
      tok.codeRaw.includes(qEng) ||
      (strippedQ.length > 0 && tok.codeStripped.includes(strippedQ)) ||
      (strippedQEng.length > 0 && tok.codeStripped.includes(strippedQEng));
    return (
      matchCode ||
      tok.nameLower.includes(q) ||
      tok.mobileLower.includes(q) ||
      tok.mobileLower.includes(qEng) ||
      tok.addressLower.includes(q)
    );
  });
}

export function getCustomerViewModel(): CustomerViewModel {
  const filtered = filterCustomers();
  const visibleCustomers = filtered.slice(0, customerPageLimit);
  return {
    statusFilter: storageService.getCustomerStatusFilter(),
    filteredCount: filtered.length,
    visibleCustomers,
    remaining: filtered.length - visibleCustomers.length,
  };
}

export function renderCustomerTable(): void {
  invalidateView('customer');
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
let pendingDeleteCustomerId = '';

/** Customer shown in the delete confirmation modal (rendered by DeleteCustomerInfo). */
export function getPendingDeleteCustomer() {
  return pendingDeleteCustomerId ? storageService.findCustomerById(pendingDeleteCustomerId) || null : null;
}

export function openDeleteCustomerModal(customerId: string): void {
  if (!storageService.canPerformAction('customer', 'delete')) {
    toast.warning('আপনার অ্যাকাউন্টে পাইকার মুছে ফেলার অনুমতি নেই।');
    return;
  }
  const cust = storageService.findCustomerById(customerId);
  if (!cust) return;

  pendingDeleteCustomerId = cust.customerId;
  invalidateView('customer-delete-modal');
  document.getElementById('delete-customer-modal')?.classList.add('active');
}

export function closeDeleteCustomerModal(): void {
  pendingDeleteCustomerId = '';
  invalidateView('customer-delete-modal');
  document.getElementById('delete-customer-modal')?.classList.remove('active');
}

export function confirmDeleteCustomer(): void {
  if (!storageService.canPerformAction('customer', 'delete')) {
    closeDeleteCustomerModal();
    return;
  }
  const customerId = pendingDeleteCustomerId;
  if (!customerId) return;

  storageService.deleteCustomer(customerId);
  closeDeleteCustomerModal();
  updateCustomerCountBadge();
  renderCustomerTable();
}

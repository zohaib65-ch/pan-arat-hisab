/**
 * Platform Super Admin Console (#view-super-admin)
 * Multi-Arot account creation, status control, admin reset,
 * and Read-Only / Authorized Edit Arot Inspection Mode.
 * Never exposes Arot accounting rows on the main Super Admin dashboard.
 */

import { authService, type SuperAdminOverviewResponse } from '../../services/auth/authService';
import { storageService } from '../../services/storage/storageService';
import { invalidateView } from '@/src/lib/viewStore';
import type { ArotAccount } from '../../types/auth';

export type ArotSummaryItem = NonNullable<SuperAdminOverviewResponse['arots']>[number];

let saOverviewCache: SuperAdminOverviewResponse | null = null;
type SuperAdminTab = 'arots';
let saActiveTab: SuperAdminTab = 'arots';
let saSearchQuery = '';
let saStatusFilter: 'all' | 'active' | 'inactive' = 'all';
let saEditingArotId: string | null = null;

let onAuthNavigationSync: ((targetView?: 'super_admin' | 'toka' | 'users') => void) | null = null;

export function registerSuperAdminNavSync(cb: (targetView?: 'super_admin' | 'toka' | 'users') => void): void {
  onAuthNavigationSync = cb;
}

type SuperAdminLoadStatus = 'loading' | 'denied' | 'error' | 'ready';
let saLoadStatus: SuperAdminLoadStatus = 'loading';
let saLoadError = '';

function drawSuperAdminUi(): void {
  invalidateView('super_admin');
}

export async function renderSuperAdminView(): Promise<void> {
  if (!authService.isPlatformSuperAdmin()) {
    saLoadStatus = 'denied';
    drawSuperAdminUi();
    return;
  }

  saLoadStatus = 'loading';
  drawSuperAdminUi();

  const res = await authService.fetchSuperAdminOverview();
  if (!res.ok) {
    saLoadStatus = 'error';
    saLoadError = res.error || 'অজানা ত্রুটি';
    drawSuperAdminUi();
    return;
  }

  saOverviewCache = res;
  saLoadStatus = 'ready';
  drawSuperAdminUi();
}


export interface SuperAdminViewModel {
  status: SuperAdminLoadStatus;
  error: string;
  stats: { totalArots: number; activeArots: number; inactiveArots: number; totalUsers: number };
  totalArotCount: number;
  filteredArots: ArotSummaryItem[];
  activeTab: 'arots';
  searchQuery: string;
  statusFilter: 'all' | 'active' | 'inactive';
}

/** Pure view model for the platform super admin console. */
export function getSuperAdminViewModel(): SuperAdminViewModel {
  const stats = saOverviewCache?.stats || { totalArots: 0, activeArots: 0, inactiveArots: 0, totalUsers: 0 };
  const arots = saOverviewCache?.arots || [];
  const q = saSearchQuery.trim().toLowerCase();
  const filteredArots = arots.filter((a) => {
    if (saStatusFilter !== 'all' && a.status !== saStatusFilter) return false;
    if (!q) return true;
    return (
      a.arotId.toLowerCase().includes(q) ||
      a.code.toLowerCase().includes(q) ||
      a.name.toLowerCase().includes(q) ||
      a.ownerName.toLowerCase().includes(q) ||
      a.phone.toLowerCase().includes(q) ||
      (a.adminUser?.username || '').toLowerCase().includes(q) ||
      (a.adminUser?.displayName || '').toLowerCase().includes(q)
    );
  });
  return {
    status: saLoadStatus,
    error: saLoadError,
    stats,
    totalArotCount: arots.length,
    filteredArots,
    activeTab: saActiveTab,
    searchQuery: saSearchQuery,
    statusFilter: saStatusFilter,
  };
}

export function setSuperAdminSubTab(tab: 'arots'): void {
  saActiveTab = tab;
  drawSuperAdminUi();
}

export function handleSuperAdminArotSearch(val: string): void {
  saSearchQuery = val;
  drawSuperAdminUi();
}

export function setSuperAdminStatusFilter(status: 'all' | 'active' | 'inactive'): void {
  saStatusFilter = status;
  drawSuperAdminUi();
}

export function openCreateArotModal(): void {
  const modal = document.getElementById('modal-create-arot');
  if (!modal) return;
  const ids = [
    'ca-bismillah',
    'ca-arot-name',
    'ca-owner-name',
    'ca-marka',
    'ca-founder',
    'ca-phone',
    'ca-address',
    'ca-admin-name',
    'ca-admin-mobile',
    'ca-admin-username',
    'ca-admin-password',
  ];
  ids.forEach((id) => {
    const el = document.getElementById(id) as HTMLInputElement | null;
    if (el) el.value = id === 'ca-bismillah' ? 'বিসমিল্লাহির রাহমানির রাহিম' : '';
  });
  const err = document.getElementById('ca-error-msg');
  if (err) {
    err.style.display = 'none';
    err.textContent = '';
  }
  modal.classList.add('active');
  const first = document.getElementById('ca-arot-name') as HTMLInputElement | null;
  if (first) setTimeout(() => first.focus(), 40);
}

export function closeCreateArotModal(): void {
  const modal = document.getElementById('modal-create-arot');
  if (modal) modal.classList.remove('active');
}

export async function confirmCreateArot(): Promise<void> {
  const bismillahText = (document.getElementById('ca-bismillah') as HTMLInputElement | null)?.value?.trim() || '';
  const name = (document.getElementById('ca-arot-name') as HTMLInputElement | null)?.value?.trim() || '';
  const ownerName = (document.getElementById('ca-owner-name') as HTMLInputElement | null)?.value?.trim() || '';
  const marka = (document.getElementById('ca-marka') as HTMLInputElement | null)?.value?.trim() || '';
  const founder = (document.getElementById('ca-founder') as HTMLInputElement | null)?.value?.trim() || '';
  const phone = (document.getElementById('ca-phone') as HTMLInputElement | null)?.value?.trim() || '';
  const address = (document.getElementById('ca-address') as HTMLInputElement | null)?.value?.trim() || '';
  const adminDisplayName = (document.getElementById('ca-admin-name') as HTMLInputElement | null)?.value?.trim() || '';
  const adminMobile = (document.getElementById('ca-admin-mobile') as HTMLInputElement | null)?.value?.trim() || '';
  const adminUsername = (document.getElementById('ca-admin-username') as HTMLInputElement | null)?.value?.trim() || '';
  const adminPassword = (document.getElementById('ca-admin-password') as HTMLInputElement | null)?.value || '';
  const err = document.getElementById('ca-error-msg');

  if (err) {
    err.style.display = 'none';
    err.textContent = '';
  }

  if (!name || !ownerName || !adminDisplayName || !adminUsername || adminPassword.length < 6) {
    if (err) {
      err.textContent = 'আড়তের নাম, মালিকের নাম, অ্যাডমিনের নাম, ইউজারনেম এবং কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।';
      err.style.display = 'block';
    }
    return;
  }

  const res = await authService.createArot({
    bismillahText,
    name,
    ownerName,
    marka,
    founder,
    phone,
    address,
    adminDisplayName,
    adminMobile: adminMobile || phone,
    adminUsername,
    adminPassword,
  });

  if (!res.ok) {
    if (err) {
      err.textContent = res.error || 'আড়ত তৈরি করা যায়নি।';
      err.style.display = 'block';
    }
    return;
  }

  closeCreateArotModal();
  const win = window as any;
  if (typeof win?.showToast === 'function') {
    win.showToast(`নতুন আড়ত "${name}" এবং আড়ত অ্যাডমিন তৈরি হয়েছে।`, 'success');
  }
  await renderSuperAdminView();
}

export function openEditArotModal(arotId: string): void {
  const modal = document.getElementById('modal-edit-arot');
  const arot = saOverviewCache?.arots?.find((a) => a.arotId === arotId);
  if (!modal || !arot) return;

  saEditingArotId = arotId;
  const setVal = (id: string, val: string) => {
    const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null;
    if (el) el.value = val;
  };
  setVal('ea-bismillah', arot.bismillahText || '');
  setVal('ea-arot-name', arot.name || '');
  setVal('ea-owner-name', arot.ownerName || '');
  setVal('ea-marka', arot.marka || '');
  setVal('ea-founder', arot.founder || '');
  setVal('ea-phone', arot.phone || '');
  setVal('ea-address', arot.address || '');
  setVal('ea-admin-name', arot.adminUser?.displayName || '');
  setVal('ea-admin-username', arot.adminUser?.username || '');
  setVal('ea-admin-mobile', arot.adminUser?.mobile || '');
  setVal('ea-admin-status', arot.adminUser?.status || 'active');
  setVal('ea-admin-password', '');

  const err = document.getElementById('ea-error-msg');
  if (err) {
    err.style.display = 'none';
    err.textContent = '';
  }
  modal.classList.add('active');
}

export function closeEditArotModal(): void {
  saEditingArotId = null;
  const modal = document.getElementById('modal-edit-arot');
  if (modal) modal.classList.remove('active');
}

export async function confirmEditArot(): Promise<void> {
  if (!saEditingArotId) return;
  const editingId = saEditingArotId;
  const getVal = (id: string) => (document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null)?.value || '';
  const err = document.getElementById('ea-error-msg');
  if (err) {
    err.style.display = 'none';
    err.textContent = '';
  }

  const bismillahText = getVal('ea-bismillah').trim();
  const name = getVal('ea-arot-name').trim();
  const ownerName = getVal('ea-owner-name').trim();
  const marka = getVal('ea-marka').trim();
  const founder = getVal('ea-founder').trim();
  const phone = getVal('ea-phone').trim();
  const address = getVal('ea-address').trim();
  const adminDisplayName = getVal('ea-admin-name').trim();
  const adminUsername = getVal('ea-admin-username').trim();
  const adminMobile = getVal('ea-admin-mobile').trim();
  const adminStatus = getVal('ea-admin-status') as 'active' | 'inactive';
  const adminPassword = getVal('ea-admin-password');

  if (!name || !ownerName) {
    if (err) {
      err.textContent = 'আড়তের নাম ও মালিকের নাম আবশ্যক।';
      err.style.display = 'block';
    }
    return;
  }
  if (adminPassword && adminPassword.length < 6) {
    if (err) {
      err.textContent = 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।';
      err.style.display = 'block';
    }
    return;
  }

  const res = await authService.updateArotAndAdmin(editingId, {
    bismillahText,
    name,
    ownerName,
    marka,
    founder,
    phone,
    address,
    adminDisplayName,
    adminUsername,
    adminMobile,
    adminStatus,
    adminPassword: adminPassword || undefined,
  });

  if (!res.ok) {
    if (err) {
      err.textContent = res.error || 'তথ্য হালনাগাদ করা যায়নি।';
      err.style.display = 'block';
    }
    return;
  }

  if (res.arot) {
    storageService.syncActiveArotProfileOverride(editingId, {
      bismillahText: res.arot.bismillahText || '',
      aratName: res.arot.name || '',
      ownerName: res.arot.ownerName || '',
      marka: res.arot.marka || '',
      founder: res.arot.founder || '',
      phone: res.arot.phone || '',
      address: res.arot.address || '',
    });
  }

  closeEditArotModal();
  const win = window as any;
  if (typeof win?.showToast === 'function') {
    win.showToast('আড়ত ও অ্যাডমিন তথ্য হালনাগাদ হয়েছে।', 'success');
  }
  if (onAuthNavigationSync) {
    onAuthNavigationSync('super_admin');
  } else {
    await renderSuperAdminView();
  }
}

export async function toggleArotStatusConfirm(arotId: string, status: 'active' | 'inactive'): Promise<void> {
  const res = await authService.updateArotStatus(arotId, status);
  const win = window as any;
  if (!res.ok) {
    if (typeof win?.showToast === 'function') {
      win.showToast(res.error || 'অবস্থা পরিবর্তন করা যায়নি।', 'error');
    }
    return;
  }
  if (typeof win?.showToast === 'function') {
    win.showToast(
      status === 'active' ? 'আড়ত পুনরায় সক্রিয় করা হয়েছে।' : 'আড়তটি নিষ্ক্রিয় করা হয়েছে (লগইন স্থগিত)।',
      'info'
    );
  }
  await renderSuperAdminView();
}

export async function enterArotInspectionView(arotId: string): Promise<void> {
  const res = await authService.enterArotInspection(arotId);
  const win = window as any;
  if (!res.ok) {
    if (typeof win?.showToast === 'function') {
      win.showToast(res.error || 'আড়তে প্রবেশ করা যায়নি।', 'error');
    }
    return;
  }
  renderInspectionBanner();
  if (onAuthNavigationSync) {
    onAuthNavigationSync('toka');
  }
  if (typeof win?.showToast === 'function') {
    win.showToast(
      `${res.inspectedArot?.name || 'আড়ত'}-এ রিড-অনলি নিরীক্ষণ মোডে প্রবেশ করা হয়েছে।`,
      'info'
    );
  }
}

export async function toggleSuperAdminEditMode(readOnly: boolean): Promise<void> {
  const activeArot = authService.getActiveArot();
  if (!activeArot) return;
  const res = await authService.setInspectionMode(activeArot.arotId, readOnly);
  const win = window as any;
  if (!res.ok) {
    if (typeof win?.showToast === 'function') {
      win.showToast(res.error || 'মোড পরিবর্তন করা যায়নি।', 'error');
    }
    return;
  }
  renderInspectionBanner();
  if (onAuthNavigationSync) {
    onAuthNavigationSync();
  }
  if (typeof win?.showToast === 'function') {
    win.showToast(
      readOnly
        ? 'রিড-অনলি নিরীক্ষণ মোড চালু করা হয়েছে।'
        : 'অনুমোদিত সম্পাদনা মোড (Authorized Edit Mode) চালু হয়েছে।',
      readOnly ? 'info' : 'warning'
    );
  }
}

export async function exitArotInspectionToConsole(): Promise<void> {
  await authService.exitArotInspection();
  renderInspectionBanner();
  if (onAuthNavigationSync) {
    onAuthNavigationSync('super_admin');
  }
}

export interface InspectionBannerModel {
  visible: boolean;
  arotLabel: string;
  readOnly: boolean;
}

export function getInspectionBannerModel(): InspectionBannerModel {
  if (!authService.isInspectingArot()) return { visible: false, arotLabel: '', readOnly: true };
  const arot: ArotAccount | null = authService.getActiveArot();
  return {
    visible: true,
    arotLabel: `${arot?.name || ''} (${arot?.code || arot?.arotId || ''})`,
    readOnly: authService.isReadOnlyInspection(),
  };
}

/** Banner host lives in AppHeader; its content is rendered by InspectionBanner (React portal). */
export function renderInspectionBanner(): void {
  const banner = document.getElementById('super-admin-inspection-banner');
  if (banner) {
    const { visible, readOnly } = getInspectionBannerModel();
    banner.style.display = visible ? 'flex' : 'none';
    if (visible) {
      banner.style.background = readOnly ? '#f8fafc' : '#fef3c7';
      banner.style.borderColor = readOnly ? '#cbd5e1' : '#f59e0b';
      banner.style.color = '#0f172a';
    }
  }
  invalidateView('inspection-banner');
}

/** Drops cached platform data (used on logout so the next user never sees stale UI). */
export function resetSuperAdminViewState(): void {
  saOverviewCache = null;
  saLoadStatus = 'loading';
  saLoadError = '';
  drawSuperAdminUi();
  invalidateView('inspection-banner');
}

/**
 * Navigation and Role Management
 */

import { storageService } from '../../services/storage/storageService';
import { authService } from '../../services/auth/authService';
import { saveStatusService } from '../../services/storage/saveStatusService';
import { toBengaliNumber, escapeHtml } from '../../utils/bengali';
import { formatCurrency } from '../../utils/calculations';
import type { UserRole, ViewType } from '../../types/index';
import type { ModuleId } from '../../types/auth';

// Forward component render declarations
let renderTokaFn: () => void = () => {};
let renderCustomerTableFn: () => void = () => {};
let renderKotiyanViewFn: () => void = () => {};
let renderChalanViewFn: (kachiId?: string) => void = () => {};
let renderDagSomostiFn: () => void = () => {};
let renderBakiViewFn: () => void = () => {};
let renderCashViewFn: () => void = () => {};
let renderDashboardFn: () => void = () => {};
let renderRestoreViewFn: () => void = () => {};
let renderSuperAdminViewFn: () => void = () => {};
let renderUsersViewFn: () => void = () => {};
let getTokaFilterScopeFn: (() => { fromDate: string; toDate: string; staffNameFilter?: string }) | null = null;
let getKotiyanStateSignatureFn: (() => string) | null = null;

const ACTIVE_VIEW_SESSION_KEY = 'amararot_active_view_v1';

const renderedViewSignatures = new Map<ViewType, string>();
let lastBadgeSignature = '';

export function invalidateViewRenderCache(viewName?: ViewType): void {
  if (viewName) {
    renderedViewSignatures.delete(viewName);
  } else {
    renderedViewSignatures.clear();
  }
}

function getExpectedViewSignature(viewName: ViewType, optKachiId?: string): string {
  const scopeSig = storageService.getActiveScopeSignature();
  switch (viewName) {
    case 'toka':
      return `${storageService.getKachiDataVersion()}|${storageService.getCustomerDataVersion()}|${scopeSig}`;
    case 'customer':
      return `${storageService.getCustomerDataVersion()}|${scopeSig}`;
    case 'kotiyan':
      return `${storageService.getKachiDataVersion()}|${storageService.getCustomerDataVersion()}|${scopeSig}|${getKotiyanStateSignatureFn ? getKotiyanStateSignatureFn() : ''}`;
    case 'chalan':
      return `${storageService.getKachiDataVersion()}|${storageService.getChalanDataVersion()}|${optKachiId || storageService.getSelectedChalanKachiId()}|${scopeSig}`;
    case 'dag_somosti':
      return `${storageService.getDagSourceVersion()}|${storageService.getCustomerDataVersion()}|${scopeSig}`;
    case 'baki':
      return `${storageService.getDueDataVersion()}|${storageService.getCustomerDataVersion()}|${scopeSig}`;
    case 'cash':
      return `${storageService.getCashDataVersion()}|${storageService.getCustomerDataVersion()}|${scopeSig}`;
    case 'dashboard':
      return `${storageService.getKachiDataVersion()}|${storageService.getCustomerDataVersion()}|${scopeSig}`;
    case 'restore':
      return `${storageService.getKachiDataVersion()}|${storageService.getDueDataVersion()}|${storageService.getCashDataVersion()}|${storageService.getCustomerDataVersion()}|${scopeSig}`;
    default:
      return `${Date.now()}`;
  }
}

function isViewDomPopulated(viewName: ViewType): boolean {
  if (viewName === 'toka') {
    const kl = document.getElementById('kachi-list');
    return Boolean(kl && kl.childElementCount > 0);
  }
  if (viewName === 'customer') {
    const tb = document.getElementById('customers-tbody');
    return Boolean(tb && tb.childElementCount > 0);
  }
  if (viewName === 'kotiyan') {
    const grid = document.getElementById('kotiyan-customer-grid');
    return Boolean(grid && grid.childElementCount > 0);
  }
  if (viewName === 'chalan') {
    const vc = document.getElementById('view-chalan');
    return Boolean(vc && vc.childElementCount > 0);
  }
  if (viewName === 'dag_somosti') {
    const vd = document.getElementById('view-dag-somosti');
    return Boolean(vd && vd.childElementCount > 0);
  }
  if (viewName === 'baki') {
    const vb = document.getElementById('view-baki');
    return Boolean(vb && vb.childElementCount > 0);
  }
  if (viewName === 'cash') {
    const vc = document.getElementById('view-cash');
    return Boolean(vc && vc.childElementCount > 0);
  }
  if (viewName === 'dashboard') {
    const vd = document.getElementById('view-dashboard');
    return Boolean(vd && vd.childElementCount > 0);
  }
  if (viewName === 'restore') {
    const vr = document.getElementById('view-restore');
    return Boolean(vr && vr.childElementCount > 0);
  }
  return false;
}

export function registerTokaFilterScopeProvider(
  provider: () => { fromDate: string; toDate: string; staffNameFilter?: string }
): void {
  getTokaFilterScopeFn = provider;
}

export function registerKotiyanStateSignatureProvider(provider: () => string): void {
  getKotiyanStateSignatureFn = provider;
}

export function registerViewRenderers(renderers: {
  renderToka: () => void;
  renderCustomerTable: () => void;
  renderKotiyanView: () => void;
  renderChalanView: (kachiId?: string) => void;
  renderDagSomosti?: () => void;
  renderBakiView?: () => void;
  renderCashView?: () => void;
  renderDashboard?: () => void;
  renderRestoreView?: () => void;
  renderSuperAdminView?: () => void;
  renderUsersView?: () => void;
}) {
  renderTokaFn = renderers.renderToka;
  renderCustomerTableFn = renderers.renderCustomerTable;
  renderKotiyanViewFn = renderers.renderKotiyanView;
  renderChalanViewFn = renderers.renderChalanView;
  if (renderers.renderDagSomosti) {
    renderDagSomostiFn = renderers.renderDagSomosti;
  }
  if (renderers.renderBakiView) {
    renderBakiViewFn = renderers.renderBakiView;
  }
  if (renderers.renderCashView) {
    renderCashViewFn = renderers.renderCashView;
  }
  if (renderers.renderDashboard) {
    renderDashboardFn = renderers.renderDashboard;
  }
  if (renderers.renderRestoreView) {
    renderRestoreViewFn = renderers.renderRestoreView;
  }
  if (renderers.renderSuperAdminView) {
    renderSuperAdminViewFn = renderers.renderSuperAdminView;
  }
  if (renderers.renderUsersView) {
    renderUsersViewFn = renderers.renderUsersView;
  }
}

const VIEW_TO_MODULE_MAP: Partial<Record<ViewType, ModuleId>> = {
  dashboard: 'dashboard',
  toka: 'toka',
  customer: 'customer',
  kotiyan: 'kotiyan',
  chalan: 'chalan',
  dag_somosti: 'dag_somosti',
  baki: 'baki',
  cash: 'cash',
  restore: 'restore',
};

export function getFirstPermittedView(): ViewType {
  if (authService.isAuthenticated()) {
    if (authService.isPlatformSuperAdmin() && !authService.isInspectingArot()) {
      return 'super_admin';
    }
    const order: ViewType[] = ['toka', 'chalan', 'customer', 'dag_somosti', 'baki', 'cash', 'kotiyan', 'dashboard', 'restore'];
    for (const v of order) {
      const mod = VIEW_TO_MODULE_MAP[v];
      if (mod && authService.canViewModule(mod)) {
        return v;
      }
    }
    if (authService.canManageUsers()) {
      return 'users';
    }
    return 'toka';
  }
  return 'toka';
}

function getAuthRoleLabel(role: string | null): string {
  if (role === 'platform_super_admin') return 'প্ল্যাটফর্ম সুপার অ্যাডমিন';
  if (role === 'arot_admin') return 'আড়ত অ্যাডমিন';
  if (role === 'moderator') return 'মডারেটর';
  if (role === 'staff') return 'স্টাফ';
  return '';
}

export function applyAuthUIState(): void {
  const isAuth = authService.isAuthenticated();
  const user = authService.getCurrentUser();
  const activeArot = authService.getActiveArot();
  const isSA = authService.isPlatformSuperAdmin();
  const isInspecting = authService.isInspectingArot();

  // Dynamic Header Branding for Multi-Arot Tenant (central BusinessProfile — zero primary Arot leakage)
  const profile = storageService.getBusinessProfile();
  const brandTitleEl = document.querySelector('.brand-title') as HTMLElement | null;
  const brandSubtitleEl = document.querySelector('.brand-subtitle') as HTMLElement | null;
  const bannerLine = storageService.getFormattedArotBannerLine(profile);

  if (isAuth && isSA && !isInspecting) {
    if (brandTitleEl) brandTitleEl.textContent = 'টোকা হিসাব ইআরপি — প্ল্যাটফর্ম নিয়ন্ত্রণ কেন্দ্র';
    if (brandSubtitleEl) brandSubtitleEl.textContent = 'মাল্টি-আড়ত পরিচালনা · সুপার অ্যাডমিন পোর্টাল';
    if (typeof document !== 'undefined') document.title = 'সুপার অ্যাডমিন কনসোল - টোকা হিসাব ইআরপি';
  } else {
    const effectiveTitle = (activeArot?.name || profile.aratName || '').trim();
    if (brandTitleEl) brandTitleEl.textContent = effectiveTitle;
    const subParts: string[] = [];
    const ownerClean = (activeArot?.ownerName ?? profile.ownerName ?? '').trim().replace(/^প্রোঃ\s*/, '');
    if (ownerClean) subParts.push(`প্রোঃ ${ownerClean}`);
    const founderClean = (activeArot?.founder ?? profile.founder ?? '').trim().replace(/^প্রতিষ্ঠাতা\s*[:ঃ]?\s*/, '');
    if (founderClean) subParts.push(`প্রতিষ্ঠাতা: ${founderClean}`);
    const addrClean = (activeArot?.address ?? profile.address ?? '').trim();
    if (addrClean && (!founderClean || activeArot)) {
      subParts.push(addrClean);
    }
    if (brandSubtitleEl) {
      brandSubtitleEl.textContent = subParts.join(' • ');
    }
    if (typeof document !== 'undefined' && effectiveTitle) {
      document.title = `${effectiveTitle} - টোকা হিসাব`;
    }
  }

  ['kotiyan-arot-banner', 'chalan-arot-banner', 'cust-arot-banner'].forEach((elId) => {
    const bannerEl = document.getElementById(elId);
    if (bannerEl) {
      bannerEl.textContent = bannerLine;
      bannerEl.style.display = bannerLine ? '' : 'none';
    }
  });

  // Hide legacy manual role-switcher dropdown when authenticated via login
  const roleWraps = document.querySelectorAll('.role-selector-wrap');
  roleWraps.forEach((el) => {
    (el as HTMLElement).style.display = isAuth ? 'none' : 'inline-flex';
  });

  // Render Header Authenticated User Strip
  const authArea = document.getElementById('header-auth-user-area');
  if (authArea) {
    if (isAuth && user) {
      authArea.style.display = 'flex';
      const roleLabel = getAuthRoleLabel(user.role);
      const arotCodeLabel = activeArot ? ` · ${activeArot.code}` : '';
      authArea.innerHTML = `
        <span style="font-size: 12.5px; font-weight: 700; color: #0f172a;">
          ${escapeHtml(user.displayName)}
        </span>
        <span style="color: #94a3b8;">·</span>
        <span style="font-size: 12px; font-weight: 700; color: #15803d;">
          ${escapeHtml(roleLabel)}${escapeHtml(arotCodeLabel)}
        </span>
        <button type="button" class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]" onclick="openChangePasswordModal()" style="padding: 3px 9px; font-size: 11.5px; font-weight: 700;">
          পাসওয়ার্ড পরিবর্তন
        </button>
        <button type="button" class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]" onclick="handleLogoutClick()" style="padding: 3px 9px; font-size: 11.5px; font-weight: 700; color: #b91c1c; border-color: #fecaca;">
          লগআউট
        </button>
      `;
    } else {
      authArea.style.display = 'none';
      authArea.innerHTML = '';
    }
  }

  // Show/Hide Nav Tabs based strictly on Authenticated Permissions
  const erpTabMap: Array<{ tabId: string; moduleId: ModuleId }> = [
    { tabId: 'tab-dashboard-btn', moduleId: 'dashboard' },
    { tabId: 'tab-toka-btn', moduleId: 'toka' },
    { tabId: 'tab-customer-btn', moduleId: 'customer' },
    { tabId: 'tab-kotiyan-btn', moduleId: 'kotiyan' },
    { tabId: 'tab-chalan-btn', moduleId: 'chalan' },
    { tabId: 'tab-dag-somosti-btn', moduleId: 'dag_somosti' },
    { tabId: 'tab-baki-btn', moduleId: 'baki' },
    { tabId: 'tab-cash-btn', moduleId: 'cash' },
    { tabId: 'tab-restore-btn', moduleId: 'restore' },
  ];

  const saTab = document.getElementById('tab-super-admin-btn');
  const usersTab = document.getElementById('tab-users-btn');

  if (isAuth) {
    const showErpTabs = !isSA || isInspecting;
    erpTabMap.forEach(({ tabId, moduleId }) => {
      const btn = document.getElementById(tabId);
      if (btn) {
        const visible = showErpTabs && authService.canViewModule(moduleId);
        btn.style.display = visible ? 'inline-flex' : 'none';
        if (moduleId === 'dashboard') {
          const labelSpan = btn.querySelector('span:last-child');
          if (labelSpan) {
            labelSpan.textContent = authService.isStaff() ? 'ড্যাশবোর্ড' : 'লাইভ ড্যাশবোর্ড';
          }
        }
      }
    });
    if (saTab) {
      saTab.style.display = isSA && !isInspecting ? 'inline-flex' : 'none';
    }
    if (usersTab) {
      usersTab.style.display = showErpTabs && authService.canManageUsers() ? 'inline-flex' : 'none';
    }
  } else {
    erpTabMap.forEach(({ tabId }) => {
      const btn = document.getElementById(tabId);
      if (btn) btn.style.display = 'inline-flex';
    });
    if (saTab) saTab.style.display = 'none';
    if (usersTab) usersTab.style.display = 'none';
  }

  syncStaffSelectorUI();
  renderEndOfDayActions();
  renderedViewSignatures.clear();
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(updateNavScrollButtonsVisibility);
  } else {
    updateNavScrollButtonsVisibility();
  }
}

/**
 * Switch views: Super Admin, Dashboard, Toka, Customer, Kotiyan, Chalan, Dag Somosti, Baki, Cash, Restore, Users
 */
export function switchView(viewName: ViewType, optKachiId?: string): void {
  const globalWin = window as any;
  const isAuth = authService.isAuthenticated();
  const prevView = storageService.getCurrentView();

  if (isAuth) {
    if (authService.isPlatformSuperAdmin() && !authService.isInspectingArot() && viewName !== 'super_admin') {
      viewName = 'super_admin';
    } else if (viewName === 'super_admin' && (!authService.isPlatformSuperAdmin() || authService.isInspectingArot())) {
      if (typeof globalWin?.showToast === 'function') {
        globalWin.showToast('সুপার অ্যাডমিন কনসোলে প্রবেশের অনুমতি নেই।', 'error');
      }
      viewName = getFirstPermittedView();
    } else if (viewName === 'users' && !authService.canManageUsers()) {
      if (typeof globalWin?.showToast === 'function') {
        globalWin.showToast('ব্যবহারকারী ও অনুমতি ব্যবস্থাপনা শুধুমাত্র আড়ত অ্যাডমিনের জন্য।', 'error');
      }
      viewName = getFirstPermittedView();
    } else {
      const mod = VIEW_TO_MODULE_MAP[viewName];
      if (mod && !authService.canViewModule(mod)) {
        if (typeof globalWin?.showToast === 'function') {
          globalWin.showToast('আপনার অ্যাকাউন্টে এই মডিউলে প্রবেশের অনুমতি নেই।', 'error');
        }
        viewName = getFirstPermittedView();
      }
    }
  } else {
    const currentUserRole = storageService.getCurrentUserRole();
    if ((viewName === 'kotiyan' || viewName === 'dashboard' || viewName === 'restore') && currentUserRole !== 'super_admin') {
      if (typeof globalWin?.showToast === 'function') {
        globalWin.showToast('এই অংশটি শুধুমাত্র সুপার অ্যাডমিন (Super Admin) অ্যাক্সেস করতে পারবেন।', 'error');
      }
      viewName = 'toka';
    }
  }

  // Safely flush any pending edits before navigating away so zero data is lost
  if (prevView !== viewName && !authService.isReadOnlyInspection()) {
    if (prevView === 'toka' && typeof globalWin?.flushAllPendingDataSaves === 'function') {
      globalWin.flushAllPendingDataSaves();
    } else {
      storageService.flushPendingSaves();
    }
  }

  storageService.setCurrentView(viewName);
  if (typeof sessionStorage !== 'undefined') {
    try {
      const sessScope = `${authService.getActiveArotId() || 'default'}|${authService.getCurrentUser()?.userId || 'anon'}`;
      sessionStorage.setItem(ACTIVE_VIEW_SESSION_KEY, JSON.stringify({ scopeKey: sessScope, viewName }));
    } catch {
      // ignore sessionStorage quota/access errors
    }
  }

  const viewDefinitions: { id: string; name: ViewType; tabId: string }[] = [
    { id: 'view-super-admin', name: 'super_admin', tabId: 'tab-super-admin-btn' },
    { id: 'view-dashboard', name: 'dashboard', tabId: 'tab-dashboard-btn' },
    { id: 'view-toka', name: 'toka', tabId: 'tab-toka-btn' },
    { id: 'view-customer', name: 'customer', tabId: 'tab-customer-btn' },
    { id: 'view-kotiyan', name: 'kotiyan', tabId: 'tab-kotiyan-btn' },
    { id: 'view-chalan', name: 'chalan', tabId: 'tab-chalan-btn' },
    { id: 'view-dag-somosti', name: 'dag_somosti', tabId: 'tab-dag-somosti-btn' },
    { id: 'view-baki', name: 'baki', tabId: 'tab-baki-btn' },
    { id: 'view-cash', name: 'cash', tabId: 'tab-cash-btn' },
    { id: 'view-restore', name: 'restore', tabId: 'tab-restore-btn' },
    { id: 'view-users', name: 'users', tabId: 'tab-users-btn' },
  ];

  const navTabsEl = document.getElementById('nav-tabs');

  // Completely isolate all views: hide all inactive, show only the target
  viewDefinitions.forEach((def) => {
    const el = document.getElementById(def.id);
    const tabBtn = document.getElementById(def.tabId);

    if (def.name === viewName) {
      if (el) {
        el.classList.add('active');
        el.style.display = 'block';
      }
      if (tabBtn) {
        tabBtn.classList.add('active');
        if (navTabsEl && navTabsEl.clientWidth > 0) {
          const btnLeft = tabBtn.offsetLeft;
          const btnRight = btnLeft + tabBtn.offsetWidth;
          const viewLeft = navTabsEl.scrollLeft;
          const viewRight = viewLeft + navTabsEl.clientWidth;
          if (btnLeft < viewLeft + 10) {
            navTabsEl.scrollLeft = Math.max(0, btnLeft - 12);
          } else if (btnRight > viewRight - 10) {
            navTabsEl.scrollLeft = Math.max(0, btnRight - navTabsEl.clientWidth + 12);
          }
        }
      }
    } else {
      if (el) {
        el.classList.remove('active');
        el.style.display = 'none';
      }
      if (tabBtn) tabBtn.classList.remove('active');
    }
  });

  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(updateNavScrollButtonsVisibility);
  } else {
    updateNavScrollButtonsVisibility();
  }

  if (viewName !== 'dag_somosti' && typeof globalWin?.cleanupDagSomostiDomListeners === 'function') {
    globalWin.cleanupDagSomostiDomListeners();
  }

  const nextSig = getExpectedViewSignature(viewName, optKachiId);
  const canSkipRender =
    !optKachiId &&
    renderedViewSignatures.get(viewName) === nextSig &&
    isViewDomPopulated(viewName);

  if (!canSkipRender) {
    if (viewName === 'super_admin') {
      renderSuperAdminViewFn();
    } else if (viewName === 'users') {
      renderUsersViewFn();
    } else if (viewName === 'dashboard') {
      renderDashboardFn();
    } else if (viewName === 'toka') {
      renderTokaFn();
    } else if (viewName === 'customer') {
      renderCustomerTableFn();
    } else if (viewName === 'baki') {
      renderBakiViewFn();
    } else if (viewName === 'cash') {
      renderCashViewFn();
    } else if (viewName === 'kotiyan') {
      renderKotiyanViewFn();
    } else if (viewName === 'restore') {
      renderRestoreViewFn();
    } else if (viewName === 'chalan') {
      if (optKachiId) {
        storageService.setSelectedChalanKachiId(optKachiId);
      }
      renderChalanViewFn(optKachiId);
    } else if (viewName === 'dag_somosti') {
      renderDagSomostiFn();
    }
    renderedViewSignatures.set(viewName, getExpectedViewSignature(viewName, optKachiId));
  }

  if (viewName !== 'toka' && viewName !== 'customer') {
    try {
      window.scrollTo({ top: 0, behavior: 'auto' });
    } catch {
      // ignore
    }
  }

  updateCustomerCountBadge();
  saveStatusService.render();
}

/**
 * Handle switching role between super_admin, moderator, and employee
 * Blocked when authenticated via server-verified login session.
 */
export function handleRoleChange(newRole: UserRole): void {
  if (authService.isAuthenticated()) {
    const globalWin = window as any;
    if (typeof globalWin?.showToast === 'function') {
      globalWin.showToast('লগইন করা অবস্থায় ভূমিকা পরিবর্তন করা যায় না।', 'warning');
    }
    return;
  }

  storageService.setCurrentUserRole(newRole);
  const select = document.getElementById('user-role-select') as HTMLSelectElement | null;
  if (select && select.value !== newRole) {
    select.value = newRole;
  }
  const staffWrap = document.getElementById('staff-account-selector-wrap');
  if (staffWrap) {
    staffWrap.style.display = 'inline-flex';
  }

  const currentView = storageService.getCurrentView();
  // If on kotiyan, dashboard or restore view and switched to employee without access, return to toka view
  if ((currentView === 'kotiyan' || currentView === 'dashboard' || currentView === 'restore') && newRole === 'employee') {
    const globalWin = window as any;
    if (typeof globalWin?.showToast === 'function') {
      globalWin.showToast('স্টাফ মোডে লাইভ ড্যাশবোর্ড, খতিয়ান বা মুছে ফেলা হিসাব প্রযোজ্য নয়। দৈনিক টোকায় স্থানান্তর করা হচ্ছে।', 'warning');
    }
    switchView('toka');
    return;
  }

  syncStaffSelectorUI();
  renderEndOfDayActions();

  if (currentView === 'toka') {
    renderTokaFn();
  } else if (currentView === 'chalan') {
    renderChalanViewFn(storageService.getSelectedChalanKachiId());
  } else if (currentView === 'dashboard') {
    renderDashboardFn();
  } else if (currentView === 'dag_somosti') {
    renderDagSomostiFn();
  } else if (currentView === 'restore') {
    renderRestoreViewFn();
  }
}

/**
 * Synchronize staff selector UI dropdown with active staff account name in storage
 * Locked to logged-in identity when authenticated as Staff or Moderator.
 */
export function syncStaffSelectorUI(): void {
  const staffWrap = document.getElementById('staff-account-selector-wrap');
  const staffSelect = document.getElementById('staff-account-select') as HTMLSelectElement | null;
  const customInput = document.getElementById('custom-staff-name-input') as HTMLInputElement | null;

  if (authService.isAuthenticated()) {
    const authUser = authService.getCurrentUser();
    if (authUser && (authUser.role === 'staff' || authUser.role === 'moderator')) {
      if (staffSelect) {
        staffSelect.innerHTML = `<option value="${escapeHtml(authUser.displayName)}">${escapeHtml(authUser.displayName)} (লকড)</option>`;
        staffSelect.value = authUser.displayName;
        staffSelect.disabled = true;
      }
      if (customInput) customInput.style.display = 'none';
      if (staffWrap) staffWrap.style.display = 'inline-flex';
      return;
    }
  }

  if (staffWrap) {
    staffWrap.style.display = 'inline-flex';
  }
  if (staffSelect) {
    staffSelect.disabled = false;
  }

  const staffName = storageService.getStaffUserName();
  const allStaff = storageService.getStaffList();

  if (staffSelect) {
    staffSelect.innerHTML = allStaff
      .map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`)
      .join('') + '<option value="অন্যান্য">অন্যান্য...</option>';

    let matched = false;
    const opts = staffSelect.options;
    if (opts) {
      for (let i = 0; i < opts.length; i++) {
        if (opts[i].value === staffName) {
          staffSelect.selectedIndex = i;
          matched = true;
          break;
        }
      }
    }
    if (!matched && staffName) {
      staffSelect.value = 'অন্যান্য';
      if (customInput) {
        customInput.style.display = 'inline-block';
        customInput.value = staffName;
      }
    } else if (customInput) {
      customInput.style.display = 'none';
    }
  }
}

storageService.syncStaffAssignmentUI = syncStaffSelectorUI;

export function updateNetworkStatusBadge(isOnline: boolean, pendingCount: number): void {
  const dot = document.getElementById('nav-network-dot');
  const text = document.getElementById('nav-network-text');
  const badge = document.getElementById('nav-network-status');
  if (badge) {
    if (isOnline) {
      badge.style.backgroundColor = '#f0fdf4';
      badge.style.borderColor = '#86efac';
      badge.style.color = '#166534';
      if (dot) dot.style.backgroundColor = '#16a34a';
      if (text) {
        text.textContent = pendingCount > 0 ? `অনলাইন (${toBengaliNumber(pendingCount)} অপেক্ষমাণ)` : 'অনলাইন';
      }
    } else {
      badge.style.backgroundColor = '#fef2f2';
      badge.style.borderColor = '#fca5a5';
      badge.style.color = '#991b1b';
      if (dot) dot.style.backgroundColor = '#dc2626';
      if (text) {
        text.textContent = `অফলাইন (${toBengaliNumber(pendingCount)} জমা)`;
      }
    }
  }
}

/**
 * Handle changing active staff account name
 */
export function handleStaffNameChange(val: string): void {
  if (authService.isAuthenticated()) {
    const u = authService.getCurrentUser();
    if (u && (u.role === 'staff' || u.role === 'moderator')) {
      syncStaffSelectorUI();
      return;
    }
  }
  const customInput = document.getElementById('custom-staff-name-input') as HTMLInputElement | null;
  if (val === 'অন্যান্য') {
    if (customInput) {
      customInput.style.display = 'inline-block';
      customInput.focus();
    }
  } else {
    if (customInput) {
      customInput.style.display = 'none';
    }
    storageService.setStaffUserName(val);
    const currentView = storageService.getCurrentView();
    if (currentView === 'toka') {
      renderTokaFn();
    } else if (currentView === 'dashboard') {
      renderDashboardFn();
    }
  }
}

export function handleCustomStaffNameChange(val: string): void {
  if (authService.isAuthenticated()) {
    const u = authService.getCurrentUser();
    if (u && (u.role === 'staff' || u.role === 'moderator')) {
      syncStaffSelectorUI();
      return;
    }
  }
  if (val && val.trim()) {
    storageService.addCustomStaffMember(val.trim());
    storageService.setStaffUserName(val.trim());
    const currentView = storageService.getCurrentView();
    if (currentView === 'toka') {
      renderTokaFn();
    } else if (currentView === 'dashboard') {
      renderDashboardFn();
    }
  }
}

/**
 * Update the customer count badge in navigation bar (lightweight & dirty-checked)
 */
export function updateCustomerCountBadge(): void {
  const sig = `${storageService.getCustomerDataVersion()}|${storageService.getDueDataVersion()}|${storageService.getCashDataVersion()}|${storageService.getKachiDataVersion()}|${storageService.getChalanDataVersion()}|${storageService.getActiveScopeSignature()}`;
  const badge = document.getElementById('nav-customer-count');
  const bakiBadge = document.getElementById('nav-baki-count');
  const cashBadge = document.getElementById('nav-cash-count');
  const chalanBadge = document.getElementById('nav-chalan-count');
  if (sig === lastBadgeSignature && badge && badge.textContent !== '') {
    return;
  }
  lastBadgeSignature = sig;

  if (badge) {
    badge.textContent = toBengaliNumber(storageService.getCustomers().length);
  }
  if (bakiBadge) {
    const summary = storageService.getOverallDueSummary();
    bakiBadge.textContent = toBengaliNumber(summary.totalWholesalersWithDue);
  }
  if (cashBadge) {
    const receipts = storageService.getCashReceipts();
    let pendingTransfers = 0;
    for (let i = 0; i < receipts.length; i++) {
      const r = receipts[i];
      if (r.status === 'received' && !r.isTransferredToDue) pendingTransfers++;
    }
    cashBadge.textContent = toBengaliNumber(pendingTransfers);
  }
  if (chalanBadge) {
    chalanBadge.textContent = toBengaliNumber(storageService.getChalanBadgeCount());
  }
}

/**
 * Recalculate and update top summary totals (total kachis, rows, grand total)
 */
export function updateTotals(
  scopeOverride?: { fromDate?: string; toDate?: string; staffNameFilter?: string }
): void {
  const scope = scopeOverride || (getTokaFilterScopeFn ? getTokaFilterScopeFn() : undefined);
  const dateRange =
    scope && (scope.fromDate || scope.toDate)
      ? { fromDate: scope.fromDate, toDate: scope.toDate }
      : undefined;
  const summary = storageService.getTokaSummaryForCurrentUser(dateRange, scope?.staffNameFilter);

  const kachiCountElem = document.getElementById('total-kachi-count');
  const rowCountElem = document.getElementById('total-row-count');
  const qtyCountElem = document.getElementById('total-qty-count');
  const grandTotalElem = document.getElementById('grand-total-amount');

  const kachiStr = toBengaliNumber(summary.kachiCount);
  const rowStr = toBengaliNumber(summary.entryCount);
  const qtyStr = toBengaliNumber(summary.totalBira);
  const takaStr = formatCurrency(summary.totalTaka);

  if (kachiCountElem && kachiCountElem.textContent !== kachiStr) kachiCountElem.textContent = kachiStr;
  if (rowCountElem && rowCountElem.textContent !== rowStr) rowCountElem.textContent = rowStr;
  if (qtyCountElem && qtyCountElem.textContent !== qtyStr) qtyCountElem.textContent = qtyStr;
  if (grandTotalElem && grandTotalElem.textContent !== takaStr) grandTotalElem.textContent = takaStr;

  if (storageService.getCurrentView() === 'dashboard') {
    renderDashboardFn();
  }

  renderEndOfDayActions();
}

/**
 * Render end-of-day actions button based on current role and finalization state
 */
let lastRenderedEodStateKey = '';

export function renderEndOfDayActions(): void {
  const chalanCard = document.getElementById('eod-chalan-card');
  const canViewChalan = authService.isAuthenticated()
    ? storageService.canPerformAction('chalan', 'view')
    : true;
  if (chalanCard) {
    const desiredChalanDisplay = canViewChalan ? '' : 'none';
    if (chalanCard.style.display !== desiredChalanDisplay) {
      chalanCard.style.display = desiredChalanDisplay;
    }
  }

  const canViewKotiyan = authService.isAuthenticated()
    ? storageService.canPerformAction('kotiyan', 'view')
    : storageService.getCurrentUserRole() === 'super_admin';
  const canPrintKotiyan = authService.isAuthenticated()
    ? storageService.canPerformAction('kotiyan', 'print')
    : storageService.getCurrentUserRole() === 'super_admin';

  const paikarSummaryCard = document.getElementById('eod-paikar-summary-card');
  if (paikarSummaryCard) {
    const desiredDisplay = canViewKotiyan && canPrintKotiyan ? '' : 'none';
    if (paikarSummaryCard.style.display !== desiredDisplay) {
      paikarSummaryCard.style.display = desiredDisplay;
    }
  }

  const kotiyanBtnWrap = document.getElementById('kotiyan-btn-wrap');
  if (!kotiyanBtnWrap) return;

  const canManageKotiyan = storageService.canPerformAction('kotiyan', 'manage');
  const isKotiyanFinalized = storageService.getIsKotiyanFinalized();
  const stateKey = `${canViewKotiyan ? 1 : 0}_${canManageKotiyan ? 1 : 0}_${isKotiyanFinalized ? 1 : 0}`;
  if (lastRenderedEodStateKey === stateKey && kotiyanBtnWrap.childElementCount > 0) {
    return;
  }
  lastRenderedEodStateKey = stateKey;

  if (canViewKotiyan) {
    if (!canManageKotiyan) {
      kotiyanBtnWrap.innerHTML = `
        <button type="button" class="btn btn-primary eod-btn eod-btn-admin py-2.5 px-4 gap-1.5 inline-flex items-center justify-center text-[14px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-10.5 bg-[#0f172a] text-[#ffffff] w-full [&&]:border-[#0f172a] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#334155] hover:[&&]:border-[#334155] not-print:[#view-toka_#end-of-day-actions_&]:text-[15.5px] not-print:[#view-toka_#end-of-day-actions_&]:font-bold not-print:[#view-toka_#end-of-day-actions_&]:min-h-11.5" onclick="openKotiyanView()">
          নিজস্ব খতিয়ান দেখুন ও প্রিন্ট
        </button>
      `;
    } else if (isKotiyanFinalized) {
      kotiyanBtnWrap.innerHTML = `
        <div style="display: flex; gap: 8px; align-items: center; justify-content: flex-end; flex-wrap: wrap;">
          <span class="role-badge py-0.5 px-1.5 text-[11px] font-bold rounded-sm bg-[#f1f5f9] text-[#334155] [&.badge-admin]:bg-[#fef3c7] [&.badge-admin]:text-[#92400e] [&.badge-admin]:[border:1px_solid_#fde68a] [&.badge-employee]:bg-[#e0f2fe] [&.badge-employee]:text-[#0369a1] [&.badge-employee]:[border:1px_solid_#bae6fd] print:hidden!" style="background-color: #f0fdf4; color: #166534; border: 1px solid #86efac; padding: 6px 10px;">
            চূড়ান্ত খতিয়ান সম্পন্ন
          </span>
          <button type="button" class="btn btn-primary eod-btn eod-btn-admin py-2.5 px-4 gap-1.5 inline-flex items-center justify-center text-[14px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-10.5 bg-[#0f172a] text-[#ffffff] w-full [&&]:border-[#0f172a] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#334155] hover:[&&]:border-[#334155] not-print:[#view-toka_#end-of-day-actions_&]:text-[15.5px] not-print:[#view-toka_#end-of-day-actions_&]:font-bold not-print:[#view-toka_#end-of-day-actions_&]:min-h-11.5" onclick="openKotiyanView()">
            খতিয়ান দেখুন ও প্রিন্ট
          </button>
        </div>
      `;
    } else {
      kotiyanBtnWrap.innerHTML = `
        <button type="button" class="btn btn-primary eod-btn eod-btn-admin py-2.5 px-4 gap-1.5 inline-flex items-center justify-center text-[14px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-10.5 bg-[#0f172a] text-[#ffffff] w-full [&&]:border-[#0f172a] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#334155] hover:[&&]:border-[#334155] not-print:[#view-toka_#end-of-day-actions_&]:text-[15.5px] not-print:[#view-toka_#end-of-day-actions_&]:font-bold not-print:[#view-toka_#end-of-day-actions_&]:min-h-11.5" onclick="openKotiyanView()">
          খতিয়ান প্রস্তুত ও ফাইনাল করুন
        </button>
      `;
    }
  } else {
    kotiyanBtnWrap.innerHTML = `
      <div class="eod-restricted-notice py-2 px-3 gap-1.5 text-[12.5px] text-[#94a3b8] bg-[#f1f5f9] [border:1px_dashed_#cbd5e1] [&&]:rounded-md text-center flex items-center justify-center min-h-10.5">
        খতিয়ান শুধুমাত্র অনুমোদিত অ্যাডমিন / অনুমতিপ্রাপ্ত ব্যবহারকারী অ্যাক্সেস করতে পারবেন
      </div>
    `;
  }
}

/**
 * Scroll Top Horizontal Navigation Menu left or right
 */
export function scrollNavTabs(direction: 'left' | 'right'): void {
  const navTabs = document.getElementById('nav-tabs');
  if (!navTabs) return;
  const scrollAmount = Math.max(220, Math.round((navTabs.clientWidth || 400) * 0.55));
  const delta = direction === 'left' ? -scrollAmount : scrollAmount;
  if (typeof navTabs.scrollBy === 'function') {
    navTabs.scrollBy({
      left: delta,
      behavior: 'smooth',
    });
  } else {
    navTabs.scrollLeft += delta;
  }
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(updateNavScrollButtonsVisibility);
  } else {
    updateNavScrollButtonsVisibility();
  }
  setTimeout(updateNavScrollButtonsVisibility, 320);
}

/**
 * Check if navTabs is scrollable and update left/right button visibility
 */
export function updateNavScrollButtonsVisibility(): void {
  const navTabs = document.getElementById('nav-tabs');
  const leftBtn = document.getElementById('nav-scroll-left');
  const rightBtn = document.getElementById('nav-scroll-right');
  if (!navTabs || !leftBtn || !rightBtn) return;

  const scrollLeft = navTabs.scrollLeft;
  const scrollWidth = navTabs.scrollWidth;
  const clientWidth = navTabs.clientWidth;
  const maxScroll = scrollWidth - clientWidth;

  // Only show buttons if content actually overflows
  if (maxScroll <= 4) {
    leftBtn.style.display = 'none';
    rightBtn.style.display = 'none';
    return;
  }

  leftBtn.style.display = scrollLeft > 6 ? 'flex' : 'none';
  rightBtn.style.display = scrollLeft < maxScroll - 6 ? 'flex' : 'none';
}

/**
 * Initialize wheel, touch, resize observer and resize listeners for horizontal nav bar
 */
export function initNavScrollListeners(): void {
  const navTabs = document.getElementById('nav-tabs');
  if (!navTabs) return;

  navTabs.addEventListener(
    'scroll',
    () => {
      updateNavScrollButtonsVisibility();
    },
    { passive: true }
  );

  navTabs.addEventListener(
    'wheel',
    (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && e.deltaY !== 0 && !e.shiftKey) {
        e.preventDefault();
        navTabs.scrollLeft += e.deltaY * 1.15;
        updateNavScrollButtonsVisibility();
      }
    },
    { passive: false }
  );

  window.addEventListener(
    'resize',
    () => {
      updateNavScrollButtonsVisibility();
    },
    { passive: true }
  );

  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => {
      updateNavScrollButtonsVisibility();
    });
    ro.observe(navTabs);
  }

  setTimeout(updateNavScrollButtonsVisibility, 120);
  setTimeout(updateNavScrollButtonsVisibility, 450);
}


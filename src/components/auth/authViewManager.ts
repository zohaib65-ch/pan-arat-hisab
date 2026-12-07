/**
 * Authentication Screen (First-Run Super Admin Setup + Secure Multi-Arot Login),
 * Change Own Password Modal & Logout Flow
 */

import { authService } from '../../services/auth/authService';
import { storageService } from '../../services/storage/storageService';
import { invalidateView } from '@/src/lib/viewStore';
import { resetSuperAdminViewState } from '../superAdmin/superAdminManager';
import { resetUsersViewState } from '../users/userPermissionManager';

type AuthReadyCallback = () => void | Promise<void>;

let onAuthReadyCallback: AuthReadyCallback | null = null;
let lastAuthBannerMessage: { text: string; type: 'info' | 'success' | 'error' } | null = null;

export type AuthScreenMode = 'booting' | 'checking' | 'login' | 'setup';
let authScreenMode: AuthScreenMode = 'booting';
let bootstrapPrimaryArotName = '';
let bootstrapIncludePrimary = true;
let loginPasswordVisible = false;
let authFormError = '';
let authSubmitting = false;

export interface AuthScreenViewModel {
  mode: AuthScreenMode;
  banner: { text: string; type: 'info' | 'success' | 'error' } | null;
  primaryArotName: string;
  includePrimaryArotAdmin: boolean;
  passwordVisible: boolean;
  error: string;
  submitting: boolean;
}

/** Pure view model for the auth screen (login / first-run setup). */
export function getAuthScreenViewModel(): AuthScreenViewModel {
  return {
    mode: authScreenMode,
    banner: lastAuthBannerMessage,
    primaryArotName: bootstrapPrimaryArotName,
    includePrimaryArotAdmin: bootstrapIncludePrimary,
    passwordVisible: loginPasswordVisible,
    error: authFormError,
    submitting: authSubmitting,
  };
}

function setAuthScreenMode(mode: AuthScreenMode): void {
  authScreenMode = mode;
  authFormError = '';
  authSubmitting = false;
  loginPasswordVisible = false;
  invalidateView('auth');
}

function setAuthFormState(error: string, submitting: boolean): void {
  authFormError = error;
  authSubmitting = submitting;
  invalidateView('auth');
}

function readFormValue(form: HTMLFormElement | null, name: string): string {
  const v = form ? new FormData(form).get(name) : null;
  return typeof v === 'string' ? v : '';
}

function formFromEvent(e: Event): HTMLFormElement | null {
  // React passes the native event, whose currentTarget is the React root, not the form.
  for (const c of [e.target, e.currentTarget]) {
    if (c instanceof HTMLFormElement) return c;
    if (c instanceof HTMLElement && c.closest('form')) return c.closest('form');
  }
  return document.getElementById('auth-login-form') as HTMLFormElement | null;
}

export function registerAuthReadyCallback(cb: AuthReadyCallback): void {
  onAuthReadyCallback = cb;
}

export function setAuthBannerMessage(text: string, type: 'info' | 'success' | 'error' = 'info'): void {
  lastAuthBannerMessage = text ? { text, type } : null;
}

export function showAppShell(): void {
  const authRoot = document.getElementById('auth-screen-root');
  const appShell = document.getElementById('app-shell-root');
  if (authRoot) {
    authRoot.style.setProperty('display', 'none', 'important');
  }
  if (appShell) {
    appShell.style.setProperty('display', 'block', 'important');
  }
}

export function showAuthScreen(): void {
  const authRoot = document.getElementById('auth-screen-root');
  const appShell = document.getElementById('app-shell-root');
  if (appShell) {
    appShell.style.setProperty('display', 'none', 'important');
  }
  if (authRoot) {
    authRoot.style.setProperty('display', 'flex', 'important');
  }
}

export async function initAuthGate(): Promise<void> {
  if (authService.isAuthenticated() || (await authService.restoreSession())) {
    showAppShell();
    if (onAuthReadyCallback) {
      await onAuthReadyCallback();
    }
    return;
  }

  showAuthScreen();
  setAuthScreenMode('checking');

  const status = await authService.checkBootstrapStatus();
  if (status.needsInitialSetup) {
    renderFirstRunSetupScreen(status.primaryArotName || 'বিসমিল্লাহ ও খাজা আজমির পান আড়ত');
  } else {
    renderLoginScreen();
  }
}

export function renderLoginScreen(): void {
  setAuthScreenMode('login');
}

export function renderFirstRunSetupScreen(primaryArotName: string): void {
  bootstrapPrimaryArotName = primaryArotName;
  bootstrapIncludePrimary = true;
  setAuthScreenMode('setup');
}

export function toggleBootstrapPrimaryAdminFields(checked: boolean): void {
  bootstrapIncludePrimary = checked;
  invalidateView('auth');
}

export function toggleAuthPasswordVisibility(): void {
  loginPasswordVisible = !loginPasswordVisible;
  invalidateView('auth');
}

export async function handleAuthLoginSubmit(e: Event): Promise<void> {
  e.preventDefault();
  const form = formFromEvent(e);
  const username = readFormValue(form, 'username').trim();
  const password = readFormValue(form, 'password');

  if (!username || !password) {
    setAuthFormState('অনুগ্রহ করে ইউজারনেম এবং পাসওয়ার্ড দিন।', false);
    return;
  }

  setAuthFormState('', true);

  const result = await authService.login(username, password);
  if (!result.ok || !result.session) {
    setAuthFormState(result.error || 'লগইন ব্যর্থ হয়েছে।', false);
    return;
  }

  lastAuthBannerMessage = null;
  setAuthScreenMode('booting'); // unmount the login form so typed credentials are not kept in the DOM
  showAppShell();
  if (onAuthReadyCallback) {
    await onAuthReadyCallback();
  }
}

export async function handleAuthBootstrapSubmit(e: Event): Promise<void> {
  e.preventDefault();
  const form = formFromEvent(e);
  setAuthFormState('', false);

  const superAdminName = readFormValue(form, 'saName').trim();
  const superAdminUsername = readFormValue(form, 'saUsername').trim();
  const superAdminPassword = readFormValue(form, 'saPassword');
  const superAdminConfirm = readFormValue(form, 'saPasswordConfirm');

  const includePrimary = bootstrapIncludePrimary;
  const arotAdminName = readFormValue(form, 'aaName').trim();
  const arotAdminMobile = readFormValue(form, 'aaMobile').trim();
  const arotAdminUsername = readFormValue(form, 'aaUsername').trim();
  const arotAdminPassword = readFormValue(form, 'aaPassword');

  if (!superAdminName || !superAdminUsername || superAdminPassword.length < 8) {
    setAuthFormState('সুপার অ্যাডমিনের নাম, ইউজারনেম এবং কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড দিন।', false);
    return;
  }

  if (superAdminPassword !== superAdminConfirm) {
    setAuthFormState('সুপার অ্যাডমিনের দুটি পাসওয়ার্ড মেলেনি।', false);
    return;
  }

  if (includePrimary && (arotAdminUsername || arotAdminPassword)) {
    if (!arotAdminUsername || arotAdminPassword.length < 6) {
      setAuthFormState('প্রাথমিক আড়ত অ্যাডমিন তৈরি করতে ইউজারনেম এবং কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।', false);
      return;
    }
    if (arotAdminUsername.toLowerCase() === superAdminUsername.toLowerCase()) {
      setAuthFormState('সুপার অ্যাডমিন এবং আড়ত অ্যাডমিনের ইউজারনেম ভিন্ন হতে হবে।', false);
      return;
    }
  }

  setAuthFormState('', true);

  try {
    const res = await authService.bootstrapFirstRun({
      superAdminName,
      superAdminUsername,
      superAdminPassword,
      arotAdminName: includePrimary ? arotAdminName : undefined,
      arotAdminMobile: includePrimary ? arotAdminMobile : undefined,
      arotAdminUsername: includePrimary && arotAdminUsername ? arotAdminUsername : undefined,
      arotAdminPassword: includePrimary && arotAdminPassword ? arotAdminPassword : undefined,
    });

    if (!res.ok) {
      setAuthFormState(res.error || 'প্রথম সেটআপ ব্যর্থ হয়েছে।', false);
      return;
    }

    // Automatically log in as the newly created Super Admin
    const loginRes = await authService.login(superAdminUsername, superAdminPassword);
    if (loginRes.ok) {
      setAuthScreenMode('booting');
      showAppShell();
      if (onAuthReadyCallback) {
        await onAuthReadyCallback();
      }
      return;
    }

    setAuthBannerMessage('সুপার অ্যাডমিন অ্যাকাউন্ট তৈরি হয়েছে। এখন লগইন করুন।', 'success');
    renderLoginScreen();
  } catch {
    setAuthFormState('সার্ভারের সাথে সংযোগ করতে সমস্যা হয়েছে।', false);
  }
}

export async function handleLogoutClick(): Promise<void> {
  if (!authService.isReadOnlyInspection()) {
    try {
      await storageService.waitForAllPendingSaves();
    } catch {
      // non-fatal
    }
  }
  await authService.logout();

  if (typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.removeItem('amararot_active_view_v1');
      sessionStorage.removeItem('amararot_kotiyan_filter_v1');
    } catch {
      // ignore
    }
  }

  // Clear privileged console and module views so the next user never sees stale UI
  resetSuperAdminViewState();
  resetUsersViewState();
  invalidateView('chalan');
  invalidateView('kotiyan');
  const banner = document.getElementById('super-admin-inspection-banner');
  if (banner) banner.style.display = 'none';

  setAuthBannerMessage('আপনি নিরাপদভাবে লগআউট করেছেন।', 'info');
  showAuthScreen();
  renderLoginScreen();
}

export function openChangePasswordModal(): void {
  const modal = document.getElementById('auth-change-password-modal');
  if (!modal) return;
  const cur = document.getElementById('cp-current-password') as HTMLInputElement | null;
  const nxt = document.getElementById('cp-new-password') as HTMLInputElement | null;
  const cnf = document.getElementById('cp-confirm-password') as HTMLInputElement | null;
  const err = document.getElementById('cp-error-msg');
  if (cur) cur.value = '';
  if (nxt) nxt.value = '';
  if (cnf) cnf.value = '';
  if (err) {
    err.style.display = 'none';
    err.textContent = '';
  }
  modal.classList.add('active');
  if (cur) setTimeout(() => cur.focus(), 50);
}

export function closeChangePasswordModal(): void {
  const modal = document.getElementById('auth-change-password-modal');
  if (modal) modal.classList.remove('active');
}

export async function confirmChangeOwnPassword(): Promise<void> {
  const cur = (document.getElementById('cp-current-password') as HTMLInputElement | null)?.value || '';
  const nxt = (document.getElementById('cp-new-password') as HTMLInputElement | null)?.value || '';
  const cnf = (document.getElementById('cp-confirm-password') as HTMLInputElement | null)?.value || '';
  const err = document.getElementById('cp-error-msg');

  if (err) {
    err.style.display = 'none';
    err.textContent = '';
  }

  if (!cur || nxt.length < 6) {
    if (err) {
      err.textContent = 'বর্তমান পাসওয়ার্ড এবং কমপক্ষে ৬ অক্ষরের নতুন পাসওয়ার্ড দিন।';
      err.style.display = 'block';
    }
    return;
  }

  if (nxt !== cnf) {
    if (err) {
      err.textContent = 'নতুন পাসওয়ার্ড দুটি মেলেনি।';
      err.style.display = 'block';
    }
    return;
  }

  const res = await authService.changeOwnPassword(cur, nxt);
  if (!res.ok) {
    if (err) {
      err.textContent = res.error || 'পাসওয়ার্ড পরিবর্তন করা যায়নি।';
      err.style.display = 'block';
    }
    return;
  }

  closeChangePasswordModal();
  const win = window as any;
  if (typeof win?.showToast === 'function') {
    win.showToast('আপনার পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে।', 'success');
  }
}

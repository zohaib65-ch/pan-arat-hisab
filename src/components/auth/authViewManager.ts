/**
 * Authentication Screen (First-Run Super Admin Setup + Secure Multi-Arot Login),
 * Change Own Password Modal & Logout Flow
 */

import { authService } from '../../services/auth/authService';
import { storageService } from '../../services/storage/storageService';
import { escapeHtml } from '../../utils/bengali';

type AuthReadyCallback = () => void | Promise<void>;

let onAuthReadyCallback: AuthReadyCallback | null = null;
let lastAuthBannerMessage: { text: string; type: 'info' | 'success' | 'error' } | null = null;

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
  const root = document.getElementById('auth-screen-root');
  if (!root) return;

  root.innerHTML = `
    <div class="auth-card" style="max-width: 440px; width: 100%; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 32px;">
      <div style="text-align: center; color: #475569; font-size: 15px; font-weight: 600;">
        সিস্টেম স্থিতি যাচাই করা হচ্ছে...
      </div>
    </div>
  `;

  const status = await authService.checkBootstrapStatus();
  if (status.needsInitialSetup) {
    renderFirstRunSetupScreen(status.primaryArotName || 'বিসমিল্লাহ ও খাজা আজমির পান আড়ত');
  } else {
    renderLoginScreen();
  }
}

function renderBannerHtml(): string {
  if (!lastAuthBannerMessage) return '';
  const { text, type } = lastAuthBannerMessage;
  const styles =
    type === 'error'
      ? 'background: #fef2f2; border: 1px solid #fecaca; color: #991b1b;'
      : type === 'success'
        ? 'background: #f0fdf4; border: 1px solid #bbf7d0; color: #166534;'
        : 'background: #f8fafc; border: 1px solid #cbd5e1; color: #334155;';
  return `
    <div style="${styles} border-radius: 8px; padding: 10px 14px; font-size: 13.5px; font-weight: 600; margin-bottom: 16px;">
      ${escapeHtml(text)}
    </div>
  `;
}

export function renderLoginScreen(): void {
  const root = document.getElementById('auth-screen-root');
  if (!root) return;

  root.innerHTML = `
    <div class="auth-card" style="max-width: 440px; width: 100%; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 10px; padding: 32px; box-shadow: 0 4px 20px rgba(15, 23, 42, 0.06);">
      <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 20px; padding-bottom: 16px; border-bottom: 1px solid #e2e8f0;">
        <div translate="no" class="notranslate w-11 h-11 rounded-lg bg-[#14532d] text-white flex items-center justify-center text-[21px] font-extrabold shrink-0 overflow-hidden whitespace-nowrap select-none">পান</div>
        <div>
          <h1 style="margin: 0; font-size: 20px; font-weight: 800; color: #0f172a; line-height: 1.25;">টোকা হিসাব — আড়ত অ্যাকাউন্টিং</h1>
          <div style="font-size: 13px; font-weight: 600; color: #475569; margin-top: 2px;">মাল্টি-আড়ত নিরাপদ লগইন পোর্টাল</div>
        </div>
      </div>

      ${renderBannerHtml()}

      <form id="auth-login-form" onsubmit="handleAuthLoginSubmit(event)" novalidate>
        <div style="margin-bottom: 14px;">
          <label for="auth-login-username" style="display: block; font-size: 13.5px; font-weight: 700; color: #1e293b; margin-bottom: 6px;">
            ইউজারনেম (Username) <span style="color: #dc2626;">*</span>
          </label>
          <input
            type="text"
            id="auth-login-username"
            class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
            autocomplete="username"
            placeholder="আপনার ইউজারনেম লিখুন"
            required
            style="width: 100%; height: 42px; font-size: 15px; padding: 8px 12px; border: 1.5px solid #cbd5e1; border-radius: 7px;"
          />
        </div>

        <div style="margin-bottom: 16px;">
          <label for="auth-login-password" style="display: block; font-size: 13.5px; font-weight: 700; color: #1e293b; margin-bottom: 6px;">
            পাসওয়ার্ড (Password) <span style="color: #dc2626;">*</span>
          </label>
          <div style="position: relative; display: flex; align-items: center;">
            <input
              type="password"
              id="auth-login-password"
              class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
              autocomplete="current-password"
              placeholder="আপনার পাসওয়ার্ড লিখুন"
              required
              style="width: 100%; height: 42px; font-size: 15px; padding: 8px 72px 8px 12px; border: 1.5px solid #cbd5e1; border-radius: 7px;"
            />
            <button
              type="button"
              id="auth-toggle-pwd-btn"
              onclick="toggleAuthPasswordVisibility('auth-login-password', 'auth-toggle-pwd-btn')"
              style="position: absolute; right: 8px; background: #f1f5f9; border: 1px solid #cbd5e1; color: #334155; border-radius: 5px; padding: 4px 8px; font-size: 12px; font-weight: 700; cursor: pointer;"
            >দেখুন</button>
          </div>
        </div>

        <div id="auth-login-error" style="display: none; background: #fef2f2; border: 1px solid #fecaca; color: #b91c1c; border-radius: 7px; padding: 10px 12px; font-size: 13.5px; font-weight: 600; margin-bottom: 14px;"></div>

        <button
          type="submit"
          id="auth-login-submit"
          class="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]"
          style="width: 100%; height: 44px; font-size: 15.5px; font-weight: 800; background: #15803d; border: 1px solid #14532d; color: #ffffff; border-radius: 7px; cursor: pointer;"
        >
          লগইন করুন
        </button>
      </form>

      <div style="margin-top: 18px; padding-top: 14px; border-top: 1px solid #e2e8f0; font-size: 12.5px; color: #64748b; line-height: 1.55;">
        সুপার অ্যাডমিন, আড়ত অ্যাডমিন, মডারেটর বা স্টাফ নিজ নিজ নির্ধারিত ইউজারনেম ও পাসওয়ার্ড ব্যবহার করে প্রবেশ করুন। আপনার অ্যাকাউন্ট না থাকলে আড়ত অ্যাডমিনের সাথে যোগাযোগ করুন।
      </div>
    </div>
  `;

  setTimeout(() => {
    const u = document.getElementById('auth-login-username') as HTMLInputElement | null;
    if (u) u.focus();
  }, 40);
}

export function renderFirstRunSetupScreen(primaryArotName: string): void {
  const root = document.getElementById('auth-screen-root');
  if (!root) return;

  root.innerHTML = `
    <div class="auth-card" style="max-width: 560px; width: 100%; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 10px; padding: 28px 32px; box-shadow: 0 4px 20px rgba(15, 23, 42, 0.06);">
      <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 16px; padding-bottom: 14px; border-bottom: 1px solid #e2e8f0;">
        <div translate="no" class="notranslate w-[42px] h-[42px] rounded-lg bg-[#14532d] text-white flex items-center justify-center text-[20px] font-extrabold shrink-0 overflow-hidden whitespace-nowrap select-none">পান</div>
        <div>
          <h1 style="margin: 0; font-size: 19px; font-weight: 800; color: #0f172a;">সিস্টেম প্রথম সেটআপ — প্ল্যাটফর্ম সুপার অ্যাডমিন</h1>
          <div style="font-size: 13px; font-weight: 600; color: #475569; margin-top: 2px;">নিরাপদ মাল্টি-আড়ত অ্যাক্সেস চালু করতে প্রাথমিক অ্যাকাউন্ট তৈরি করুন</div>
        </div>
      </div>

      <form id="auth-bootstrap-form" onsubmit="handleAuthBootstrapSubmit(event)" novalidate>
        <div style="margin-bottom: 16px;">
          <div style="font-size: 14px; font-weight: 800; color: #14532d; margin-bottom: 10px;">
            ১. প্ল্যাটফর্ম সুপার অ্যাডমিন অ্যাকাউন্ট (সফটওয়্যার মালিক)
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
            <div>
              <label for="boot-sa-name" style="display: block; font-size: 12.5px; font-weight: 700; color: #334155; margin-bottom: 4px;">পূর্ণ নাম <span style="color:#dc2626;">*</span></label>
              <input type="text" id="boot-sa-name" class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!" value="প্ল্যাটফর্ম সুপার অ্যাডমিন" required style="width: 100%; height: 38px; padding: 6px 10px; border: 1.5px solid #cbd5e1; border-radius: 6px;" />
            </div>
            <div>
              <label for="boot-sa-username" style="display: block; font-size: 12.5px; font-weight: 700; color: #334155; margin-bottom: 4px;">সুপার অ্যাডমিন ইউজারনেম <span style="color:#dc2626;">*</span></label>
              <input type="text" id="boot-sa-username" class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!" placeholder="যেমন: superadmin" required style="width: 100%; height: 38px; padding: 6px 10px; border: 1.5px solid #cbd5e1; border-radius: 6px;" />
            </div>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 10px;">
            <div>
              <label for="boot-sa-password" style="display: block; font-size: 12.5px; font-weight: 700; color: #334155; margin-bottom: 4px;">পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর) <span style="color:#dc2626;">*</span></label>
              <input type="password" id="boot-sa-password" class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!" minlength="8" placeholder="শক্তিশালী পাসওয়ার্ড দিন" required style="width: 100%; height: 38px; padding: 6px 10px; border: 1.5px solid #cbd5e1; border-radius: 6px;" />
            </div>
            <div>
              <label for="boot-sa-password-confirm" style="display: block; font-size: 12.5px; font-weight: 700; color: #334155; margin-bottom: 4px;">পাসওয়ার্ড নিশ্চিত করুন <span style="color:#dc2626;">*</span></label>
              <input type="password" id="boot-sa-password-confirm" class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!" minlength="8" placeholder="পুনরায় পাসওয়ার্ড দিন" required style="width: 100%; height: 38px; padding: 6px 10px; border: 1.5px solid #cbd5e1; border-radius: 6px;" />
            </div>
          </div>
        </div>

        <div style="padding-top: 14px; border-top: 1px solid #e2e8f0; margin-bottom: 16px;">
          <label style="display: flex; align-items: center; gap: 8px; cursor: pointer; margin-bottom: 10px;">
            <input type="checkbox" id="boot-create-primary-arot-admin" checked onchange="toggleBootstrapPrimaryAdminFields(this.checked)" />
            <span style="font-size: 13.5px; font-weight: 800; color: #0f172a;">
              ২. প্রাথমিক আড়ত (${escapeHtml(primaryArotName)})-এর অ্যাডমিনও একসাথে তৈরি করুন
            </span>
          </label>
          <div id="boot-primary-arot-fields" style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
            <div>
              <label for="boot-aa-name" style="display: block; font-size: 12.5px; font-weight: 700; color: #334155; margin-bottom: 4px;">আড়ত অ্যাডমিনের নাম</label>
              <input type="text" id="boot-aa-name" class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!" value="হাজী মোহাম্মদ হারুন সওদাগর" style="width: 100%; height: 38px; padding: 6px 10px; border: 1.5px solid #cbd5e1; border-radius: 6px;" />
            </div>
            <div>
              <label for="boot-aa-mobile" style="display: block; font-size: 12.5px; font-weight: 700; color: #334155; margin-bottom: 4px;">মোবাইল নম্বর</label>
              <input type="text" id="boot-aa-mobile" class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!" value="01819642527" style="width: 100%; height: 38px; padding: 6px 10px; border: 1.5px solid #cbd5e1; border-radius: 6px;" />
            </div>
            <div>
              <label for="boot-aa-username" style="display: block; font-size: 12.5px; font-weight: 700; color: #334155; margin-bottom: 4px;">আড়ত অ্যাডমিন ইউজারনেম</label>
              <input type="text" id="boot-aa-username" class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!" placeholder="যেমন: harun_admin" style="width: 100%; height: 38px; padding: 6px 10px; border: 1.5px solid #cbd5e1; border-radius: 6px;" />
            </div>
            <div>
              <label for="boot-aa-password" style="display: block; font-size: 12.5px; font-weight: 700; color: #334155; margin-bottom: 4px;">আড়ত অ্যাডমিন পাসওয়ার্ড</label>
              <input type="password" id="boot-aa-password" class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!" minlength="6" placeholder="কমপক্ষে ৬ অক্ষর" style="width: 100%; height: 38px; padding: 6px 10px; border: 1.5px solid #cbd5e1; border-radius: 6px;" />
            </div>
          </div>
        </div>

        <div id="auth-bootstrap-error" style="display: none; background: #fef2f2; border: 1px solid #fecaca; color: #b91c1c; border-radius: 7px; padding: 10px 12px; font-size: 13.5px; font-weight: 600; margin-bottom: 14px;"></div>

        <button
          type="submit"
          id="auth-bootstrap-submit"
          class="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]"
          style="width: 100%; height: 44px; font-size: 15px; font-weight: 800; background: #15803d; border: 1px solid #14532d; color: #ffffff; border-radius: 7px; cursor: pointer;"
        >
          সেটআপ সম্পন্ন করে শুরু করুন
        </button>
      </form>
    </div>
  `;
}

export function toggleBootstrapPrimaryAdminFields(checked: boolean): void {
  const box = document.getElementById('boot-primary-arot-fields');
  if (box) {
    box.style.display = checked ? 'grid' : 'none';
  }
}

export function toggleAuthPasswordVisibility(inputId: string, btnId: string): void {
  const input = document.getElementById(inputId) as HTMLInputElement | null;
  const btn = document.getElementById(btnId);
  if (!input || !btn) return;
  if (input.type === 'password') {
    input.type = 'text';
    btn.textContent = 'লুকান';
  } else {
    input.type = 'password';
    btn.textContent = 'দেখুন';
  }
}

export async function handleAuthLoginSubmit(e: Event): Promise<void> {
  e.preventDefault();
  const usernameEl = document.getElementById('auth-login-username') as HTMLInputElement | null;
  const passwordEl = document.getElementById('auth-login-password') as HTMLInputElement | null;
  const errEl = document.getElementById('auth-login-error');
  const submitBtn = document.getElementById('auth-login-submit') as HTMLButtonElement | null;

  const username = usernameEl?.value?.trim() || '';
  const password = passwordEl?.value || '';

  if (errEl) {
    errEl.style.display = 'none';
    errEl.textContent = '';
  }

  if (!username || !password) {
    if (errEl) {
      errEl.textContent = 'অনুগ্রহ করে ইউজারনেম এবং পাসওয়ার্ড দিন।';
      errEl.style.display = 'block';
    }
    return;
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'যাচাই করা হচ্ছে...';
  }

  const result = await authService.login(username, password);
  if (!result.ok || !result.session) {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'লগইন করুন';
    }
    if (errEl) {
      errEl.textContent = result.error || 'লগইন ব্যর্থ হয়েছে।';
      errEl.style.display = 'block';
    }
    return;
  }

  lastAuthBannerMessage = null;
  showAppShell();
  if (onAuthReadyCallback) {
    await onAuthReadyCallback();
  }
}

export async function handleAuthBootstrapSubmit(e: Event): Promise<void> {
  e.preventDefault();
  const errEl = document.getElementById('auth-bootstrap-error');
  const submitBtn = document.getElementById('auth-bootstrap-submit') as HTMLButtonElement | null;
  if (errEl) {
    errEl.style.display = 'none';
    errEl.textContent = '';
  }

  const superAdminName = (document.getElementById('boot-sa-name') as HTMLInputElement | null)?.value?.trim() || '';
  const superAdminUsername = (document.getElementById('boot-sa-username') as HTMLInputElement | null)?.value?.trim() || '';
  const superAdminPassword = (document.getElementById('boot-sa-password') as HTMLInputElement | null)?.value || '';
  const superAdminConfirm = (document.getElementById('boot-sa-password-confirm') as HTMLInputElement | null)?.value || '';

  const includePrimary = Boolean((document.getElementById('boot-create-primary-arot-admin') as HTMLInputElement | null)?.checked);
  const arotAdminName = (document.getElementById('boot-aa-name') as HTMLInputElement | null)?.value?.trim() || '';
  const arotAdminMobile = (document.getElementById('boot-aa-mobile') as HTMLInputElement | null)?.value?.trim() || '';
  const arotAdminUsername = (document.getElementById('boot-aa-username') as HTMLInputElement | null)?.value?.trim() || '';
  const arotAdminPassword = (document.getElementById('boot-aa-password') as HTMLInputElement | null)?.value || '';

  if (!superAdminName || !superAdminUsername || superAdminPassword.length < 8) {
    if (errEl) {
      errEl.textContent = 'সুপার অ্যাডমিনের নাম, ইউজারনেম এবং কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড দিন।';
      errEl.style.display = 'block';
    }
    return;
  }

  if (superAdminPassword !== superAdminConfirm) {
    if (errEl) {
      errEl.textContent = 'সুপার অ্যাডমিনের দুটি পাসওয়ার্ড মেলেনি।';
      errEl.style.display = 'block';
    }
    return;
  }

  if (includePrimary && (arotAdminUsername || arotAdminPassword)) {
    if (!arotAdminUsername || arotAdminPassword.length < 6) {
      if (errEl) {
        errEl.textContent = 'প্রাথমিক আড়ত অ্যাডমিন তৈরি করতে ইউজারনেম এবং কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।';
        errEl.style.display = 'block';
      }
      return;
    }
    if (arotAdminUsername.toLowerCase() === superAdminUsername.toLowerCase()) {
      if (errEl) {
        errEl.textContent = 'সুপার অ্যাডমিন এবং আড়ত অ্যাডমিনের ইউজারনেম ভিন্ন হতে হবে।';
        errEl.style.display = 'block';
      }
      return;
    }
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'সেটআপ সংরক্ষণ হচ্ছে...';
  }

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
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'সেটআপ সম্পন্ন করে শুরু করুন';
      }
      if (errEl) {
        errEl.textContent = res.error || 'প্রথম সেটআপ ব্যর্থ হয়েছে।';
        errEl.style.display = 'block';
      }
      return;
    }

    // Automatically log in as the newly created Super Admin
    const loginRes = await authService.login(superAdminUsername, superAdminPassword);
    if (loginRes.ok) {
      showAppShell();
      if (onAuthReadyCallback) {
        await onAuthReadyCallback();
      }
      return;
    }

    setAuthBannerMessage('সুপার অ্যাডমিন অ্যাকাউন্ট তৈরি হয়েছে। এখন লগইন করুন।', 'success');
    renderLoginScreen();
  } catch {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'সেটআপ সম্পন্ন করে শুরু করুন';
    }
    if (errEl) {
      errEl.textContent = 'সার্ভারের সাথে সংযোগ করতে সমস্যা হয়েছে।';
      errEl.style.display = 'block';
    }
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

  // Clear privileged console and module DOM containers so next user never sees stale UI
  const saView = document.getElementById('view-super-admin');
  if (saView) saView.innerHTML = '';
  const usersView = document.getElementById('view-users');
  if (usersView) usersView.innerHTML = '';
  const chalanHub = document.getElementById('chalan-hub-container');
  if (chalanHub) {
    chalanHub.innerHTML = '';
    chalanHub.style.display = 'block';
  }
  const chalanSheet = document.getElementById('chalan-sheet-container');
  if (chalanSheet) chalanSheet.style.display = 'none';
  const kotiyanGrid = document.getElementById('kotiyan-customer-grid');
  if (kotiyanGrid) kotiyanGrid.innerHTML = '';
  const kotiyanActionWrap = document.getElementById('kotiyan-header-action-wrap');
  if (kotiyanActionWrap) kotiyanActionWrap.innerHTML = '';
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

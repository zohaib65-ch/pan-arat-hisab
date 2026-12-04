/**
 * Platform Super Admin Console (#view-super-admin)
 * Multi-Arot account creation, status control, admin reset, security audit log,
 * and Read-Only / Authorized Edit Arot Inspection Mode.
 * Never exposes Arot accounting rows on the main Super Admin dashboard.
 */

import { authService, type SuperAdminOverviewResponse } from '../../services/auth/authService';
import { storageService } from '../../services/storage/storageService';
import { escapeHtml, toBengaliNumber } from '../../utils/bengali';
import type { ArotAccount, SecurityAuditLogEntry } from '../../types/auth';

type ArotSummaryItem = NonNullable<SuperAdminOverviewResponse['arots']>[number];

let saOverviewCache: SuperAdminOverviewResponse | null = null;
let saActiveTab: 'arots' | 'audit' = 'arots';
let saSearchQuery = '';
let saStatusFilter: 'all' | 'active' | 'inactive' = 'all';
let saEditingArotId: string | null = null;

let onAuthNavigationSync: ((targetView?: 'super_admin' | 'toka' | 'users') => void) | null = null;

export function registerSuperAdminNavSync(cb: (targetView?: 'super_admin' | 'toka' | 'users') => void): void {
  onAuthNavigationSync = cb;
}

export async function renderSuperAdminView(): Promise<void> {
  const container = document.getElementById('view-super-admin');
  if (!container) return;

  if (!authService.isPlatformSuperAdmin()) {
    container.innerHTML = `
      <div class="kachi-card bg-[#ffffff] [border:1.5px_solid_#cbd5e1] [&&]:rounded-lg [box-shadow:0_1px_3px_rgba(0,0,0,0.04)] flex flex-col [transition:box-shadow_0.15s_ease,border-color_0.15s_ease] overflow-visible relative min-w-0 max-w-full w-full box-border hover:border-[#166534] hover:[box-shadow:0_4px_12px_-2px_rgba(20,83,45,0.08)] [&.is-horizontally-full]:col-span-full! [&.is-horizontally-full]:w-full [&.is-horizontally-full]:border-[#86efac] [&.is-horizontally-full]:[box-shadow:0_3px_12px_-2px_rgba(20,83,45,0.1)] not-print:max-md:[#view-toka_&.is-horizontally-full]:-mx-1.5 not-print:max-md:[#view-toka_&.is-horizontally-full]:w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:max-w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:rounded-md" style="padding: 32px; text-align: center; border: 1px solid #fecaca; background: #fef2f2;">
        <h3 style="color: #991b1b; font-size: 18px; font-weight: 800;">অনুমতি নেই</h3>
        <p style="color: #7f1d1d; margin-top: 6px; font-size: 14px;">এই কনসোল শুধুমাত্র প্ল্যাটফর্ম সুপার অ্যাডমিনের জন্য সংরক্ষিত।</p>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div style="padding: 28px; text-align: center; color: #475569; font-weight: 600;">
      সুপার অ্যাডমিন প্ল্যাটফর্ম তথ্য লোড হচ্ছে...
    </div>
  `;

  const res = await authService.fetchSuperAdminOverview();
  if (!res.ok) {
    container.innerHTML = `
      <div class="kachi-card bg-[#ffffff] [border:1.5px_solid_#cbd5e1] [&&]:rounded-lg [box-shadow:0_1px_3px_rgba(0,0,0,0.04)] flex flex-col [transition:box-shadow_0.15s_ease,border-color_0.15s_ease] overflow-visible relative min-w-0 max-w-full w-full box-border hover:border-[#166534] hover:[box-shadow:0_4px_12px_-2px_rgba(20,83,45,0.08)] [&.is-horizontally-full]:col-span-full! [&.is-horizontally-full]:w-full [&.is-horizontally-full]:border-[#86efac] [&.is-horizontally-full]:[box-shadow:0_3px_12px_-2px_rgba(20,83,45,0.1)] not-print:max-md:[#view-toka_&.is-horizontally-full]:-mx-1.5 not-print:max-md:[#view-toka_&.is-horizontally-full]:w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:max-w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:rounded-md" style="padding: 24px; border: 1px solid #fecaca; background: #fef2f2; color: #991b1b;">
        <strong>লোড করতে সমস্যা হয়েছে:</strong> ${escapeHtml(res.error || 'অজানা ত্রুটি')}
      </div>
    `;
    return;
  }

  saOverviewCache = res;
  drawSuperAdminUi();
}

function drawSuperAdminUi(): void {
  const container = document.getElementById('view-super-admin');
  if (!container || !saOverviewCache) return;

  const stats = saOverviewCache.stats || {
    totalArots: 0,
    activeArots: 0,
    inactiveArots: 0,
    totalUsers: 0,
  };
  const arots = saOverviewCache.arots || [];
  const auditLogs = saOverviewCache.auditLogs || [];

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

  container.innerHTML = `
    <header class="section-header gap-3 flex flex-col mb-4 sm:flex-row sm:justify-between sm:items-center" style="margin-bottom: 18px;">
      <div class="section-title-wrap">
        <h2 class="section-title text-[20px] font-extrabold text-[#0f172a]" style="margin: 0; font-size: 23px; font-weight: 800; color: #0f172a;">
          প্ল্যাটফর্ম সুপার অ্যাডমিন কনসোল
        </h2>
        <div style="font-size: 13.5px; color: #475569; margin-top: 3px;">
          সকল পান আড়ত অ্যাকাউন্ট নিয়ন্ত্রণ, অনুমোদন ও সিকিউরিটি তদারকি · কোনো আড়তের ব্যক্তিগত হিসাব এখানে প্রদর্শিত হয় না
        </div>
      </div>
      <div class="section-actions gap-2.5 flex flex-wrap items-center" style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
        <button type="button" class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]" onclick="renderSuperAdminView()" style="white-space: nowrap;">
          তথ্য রিফ্রেশ
        </button>
        <button type="button" class="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]" onclick="openCreateArotModal()" style="background: #15803d; border-color: #14532d; white-space: nowrap;">
          + নতুন আড়ত তৈরি করুন
        </button>
      </div>
    </header>

    <!-- 4-Column Platform KPI Strip -->
    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; margin-bottom: 18px;">
      <div class="kachi-card bg-[#ffffff] [border:1.5px_solid_#cbd5e1] [&&]:rounded-lg [box-shadow:0_1px_3px_rgba(0,0,0,0.04)] flex flex-col [transition:box-shadow_0.15s_ease,border-color_0.15s_ease] overflow-visible relative min-w-0 max-w-full w-full box-border hover:border-[#166534] hover:[box-shadow:0_4px_12px_-2px_rgba(20,83,45,0.08)] [&.is-horizontally-full]:col-span-full! [&.is-horizontally-full]:w-full [&.is-horizontally-full]:border-[#86efac] [&.is-horizontally-full]:[box-shadow:0_3px_12px_-2px_rgba(20,83,45,0.1)] not-print:max-md:[#view-toka_&.is-horizontally-full]:-mx-1.5 not-print:max-md:[#view-toka_&.is-horizontally-full]:w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:max-w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:rounded-md" style="padding: 16px 18px; border: 1px solid #e2e8f0; background: #ffffff;">
        <div style="font-size: 12.5px; font-weight: 700; color: #64748b;">মোট নিবন্ধিত আড়ত</div>
        <div style="font-size: 26px; font-weight: 800; color: #0f172a; font-variant-numeric: tabular-nums; margin-top: 4px;">
          ${toBengaliNumber(stats.totalArots)}
        </div>
      </div>
      <div class="kachi-card bg-[#ffffff] [border:1.5px_solid_#cbd5e1] [&&]:rounded-lg [box-shadow:0_1px_3px_rgba(0,0,0,0.04)] flex flex-col [transition:box-shadow_0.15s_ease,border-color_0.15s_ease] overflow-visible relative min-w-0 max-w-full w-full box-border hover:border-[#166534] hover:[box-shadow:0_4px_12px_-2px_rgba(20,83,45,0.08)] [&.is-horizontally-full]:col-span-full! [&.is-horizontally-full]:w-full [&.is-horizontally-full]:border-[#86efac] [&.is-horizontally-full]:[box-shadow:0_3px_12px_-2px_rgba(20,83,45,0.1)] not-print:max-md:[#view-toka_&.is-horizontally-full]:-mx-1.5 not-print:max-md:[#view-toka_&.is-horizontally-full]:w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:max-w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:rounded-md" style="padding: 16px 18px; border: 1px solid #e2e8f0; background: #ffffff;">
        <div style="font-size: 12.5px; font-weight: 700; color: #166534;">সক্রিয় (Active) আড়ত</div>
        <div style="font-size: 26px; font-weight: 800; color: #16a34a; font-variant-numeric: tabular-nums; margin-top: 4px;">
          ${toBengaliNumber(stats.activeArots)}
        </div>
      </div>
      <div class="kachi-card bg-[#ffffff] [border:1.5px_solid_#cbd5e1] [&&]:rounded-lg [box-shadow:0_1px_3px_rgba(0,0,0,0.04)] flex flex-col [transition:box-shadow_0.15s_ease,border-color_0.15s_ease] overflow-visible relative min-w-0 max-w-full w-full box-border hover:border-[#166534] hover:[box-shadow:0_4px_12px_-2px_rgba(20,83,45,0.08)] [&.is-horizontally-full]:col-span-full! [&.is-horizontally-full]:w-full [&.is-horizontally-full]:border-[#86efac] [&.is-horizontally-full]:[box-shadow:0_3px_12px_-2px_rgba(20,83,45,0.1)] not-print:max-md:[#view-toka_&.is-horizontally-full]:-mx-1.5 not-print:max-md:[#view-toka_&.is-horizontally-full]:w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:max-w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:rounded-md" style="padding: 16px 18px; border: 1px solid #e2e8f0; background: #ffffff;">
        <div style="font-size: 12.5px; font-weight: 700; color: #991b1b;">নিষ্ক্রিয় (Inactive) আড়ত</div>
        <div style="font-size: 26px; font-weight: 800; color: #dc2626; font-variant-numeric: tabular-nums; margin-top: 4px;">
          ${toBengaliNumber(stats.inactiveArots)}
        </div>
      </div>
      <div class="kachi-card bg-[#ffffff] [border:1.5px_solid_#cbd5e1] [&&]:rounded-lg [box-shadow:0_1px_3px_rgba(0,0,0,0.04)] flex flex-col [transition:box-shadow_0.15s_ease,border-color_0.15s_ease] overflow-visible relative min-w-0 max-w-full w-full box-border hover:border-[#166534] hover:[box-shadow:0_4px_12px_-2px_rgba(20,83,45,0.08)] [&.is-horizontally-full]:col-span-full! [&.is-horizontally-full]:w-full [&.is-horizontally-full]:border-[#86efac] [&.is-horizontally-full]:[box-shadow:0_3px_12px_-2px_rgba(20,83,45,0.1)] not-print:max-md:[#view-toka_&.is-horizontally-full]:-mx-1.5 not-print:max-md:[#view-toka_&.is-horizontally-full]:w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:max-w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:rounded-md" style="padding: 16px 18px; border: 1px solid #e2e8f0; background: #ffffff;">
        <div style="font-size: 12.5px; font-weight: 700; color: #475569;">সর্বমোট ব্যবহারকারী</div>
        <div style="font-size: 26px; font-weight: 800; color: #0f172a; font-variant-numeric: tabular-nums; margin-top: 4px;">
          ${toBengaliNumber(stats.totalUsers)}
        </div>
      </div>
    </div>

    <!-- Segmented Sub-Tab Controls -->
    <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 14px;">
      <div style="display: inline-flex; gap: 4px; padding: 4px; background: #f1f5f9; border: 1px solid #e2e8f0; border-radius: 8px;">
        <button
          type="button"
          onclick="setSuperAdminSubTab('arots')"
          style="padding: 7px 14px; font-size: 13.5px; font-weight: 700; border: none; border-radius: 6px; cursor: pointer; white-space: nowrap; ${
            saActiveTab === 'arots'
              ? 'background: #ffffff; color: #0f172a; box-shadow: 0 1px 3px rgba(0,0,0,0.08);'
              : 'background: transparent; color: #475569;'
          }"
        >
          আড়ত তালিকা (${toBengaliNumber(arots.length)})
        </button>
        <button
          type="button"
          onclick="setSuperAdminSubTab('audit')"
          style="padding: 7px 14px; font-size: 13.5px; font-weight: 700; border: none; border-radius: 6px; cursor: pointer; white-space: nowrap; ${
            saActiveTab === 'audit'
              ? 'background: #ffffff; color: #0f172a; box-shadow: 0 1px 3px rgba(0,0,0,0.08);'
              : 'background: transparent; color: #475569;'
          }"
        >
          প্ল্যাটফর্ম সিকিউরিটি লগ (${toBengaliNumber(auditLogs.length)})
        </button>
      </div>

      ${
        saActiveTab === 'arots'
          ? `
        <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
          <input
            type="text"
            id="sa-arot-search-input"
            class="input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
            placeholder="আড়ত নাম, কোড, মালিক বা অ্যাডমিন খুঁজুন..."
            value="${escapeHtml(saSearchQuery)}"
            oninput="handleSuperAdminArotSearch(this.value)"
            style="width: 260px; height: 38px; padding: 6px 12px; font-size: 13.5px;"
          />
          <div style="display: inline-flex; gap: 4px; padding: 3px; background: #f1f5f9; border: 1px solid #e2e8f0; border-radius: 7px;">
            <button type="button" onclick="setSuperAdminStatusFilter('all')" style="padding: 5px 11px; font-size: 12.5px; font-weight: 700; border: none; border-radius: 5px; cursor: pointer; ${saStatusFilter === 'all' ? 'background: #ffffff; color: #0f172a;' : 'background: transparent; color: #475569;'}">সকল</button>
            <button type="button" onclick="setSuperAdminStatusFilter('active')" style="padding: 5px 11px; font-size: 12.5px; font-weight: 700; border: none; border-radius: 5px; cursor: pointer; ${saStatusFilter === 'active' ? 'background: #ffffff; color: #166534;' : 'background: transparent; color: #475569;'}">সক্রিয়</button>
            <button type="button" onclick="setSuperAdminStatusFilter('inactive')" style="padding: 5px 11px; font-size: 12.5px; font-weight: 700; border: none; border-radius: 5px; cursor: pointer; ${saStatusFilter === 'inactive' ? 'background: #ffffff; color: #dc2626;' : 'background: transparent; color: #475569;'}">নিষ্ক্রিয়</button>
          </div>
        </div>
      `
          : ''
      }
    </div>

    ${saActiveTab === 'arots' ? renderArotTableHtml(filteredArots) : renderAuditLogTableHtml(auditLogs)}
  `;
}

function renderArotTableHtml(arots: ArotSummaryItem[]): string {
  if (arots.length === 0) {
    return `
      <div class="kachi-card bg-[#ffffff] [border:1.5px_solid_#cbd5e1] [&&]:rounded-lg [box-shadow:0_1px_3px_rgba(0,0,0,0.04)] flex flex-col [transition:box-shadow_0.15s_ease,border-color_0.15s_ease] overflow-visible relative min-w-0 max-w-full w-full box-border hover:border-[#166534] hover:[box-shadow:0_4px_12px_-2px_rgba(20,83,45,0.08)] [&.is-horizontally-full]:col-span-full! [&.is-horizontally-full]:w-full [&.is-horizontally-full]:border-[#86efac] [&.is-horizontally-full]:[box-shadow:0_3px_12px_-2px_rgba(20,83,45,0.1)] not-print:max-md:[#view-toka_&.is-horizontally-full]:-mx-1.5 not-print:max-md:[#view-toka_&.is-horizontally-full]:w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:max-w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:rounded-md" style="padding: 36px 20px; text-align: center; border: 1px solid #e2e8f0; color: #64748b;">
        <div style="font-size: 16px; font-weight: 700; color: #334155;">কোনো আড়ত পাওয়া যায়নি</div>
        <div style="font-size: 13px; margin-top: 4px;">নতুন আড়ত যুক্ত করতে "+ নতুন আড়ত তৈরি করুন" বাটনে ক্লিক করুন।</div>
      </div>
    `;
  }

  return `
    <div class="kachi-card bg-[#ffffff] [border:1.5px_solid_#cbd5e1] [&&]:rounded-lg [box-shadow:0_1px_3px_rgba(0,0,0,0.04)] flex flex-col [transition:box-shadow_0.15s_ease,border-color_0.15s_ease] overflow-visible relative min-w-0 max-w-full w-full box-border hover:border-[#166534] hover:[box-shadow:0_4px_12px_-2px_rgba(20,83,45,0.08)] [&.is-horizontally-full]:col-span-full! [&.is-horizontally-full]:w-full [&.is-horizontally-full]:border-[#86efac] [&.is-horizontally-full]:[box-shadow:0_3px_12px_-2px_rgba(20,83,45,0.1)] not-print:max-md:[#view-toka_&.is-horizontally-full]:-mx-1.5 not-print:max-md:[#view-toka_&.is-horizontally-full]:w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:max-w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:rounded-md" style="border: 1px solid #e2e8f0; overflow: hidden;">
      <div class="table-wrapper w-full max-w-full overflow-y-visible [-webkit-overflow-scrolling:touch] block overflow-x-auto!">
        <table class="cust-table w-full border-collapse text-left text-[13px] [&_th]:py-1.75 [&_th]:px-1.25 [&_th]:bg-[#f8fafc] [&_th]:text-[#14532d] [&_th]:font-extrabold [&_th]:text-[13.5px] [&_th]:[border-bottom:1.5px_solid_#cbd5e1] [&_th]:whitespace-nowrap [&_th]:leading-[1.35] [&_th]:align-middle! [&&_td]:p-1 [&&_td]:[border-bottom:1px_solid_#f1f5f9] [&_td]:align-middle [&_tr:hover_td]:bg-[#fafbfc]" style="width: 100%; border-collapse: collapse;">
          <thead>
            <tr style="background: #f8fafc; border-bottom: 1px solid #e2e8f0;">
              <th style="padding: 11px 14px; text-align: left; font-size: 12.5px; color: #475569;">আড়ত আইডি ও কোড</th>
              <th style="padding: 11px 14px; text-align: left; font-size: 12.5px; color: #475569;">আড়তের নাম ও মালিক</th>
              <th style="padding: 11px 14px; text-align: left; font-size: 12.5px; color: #475569;">আড়ত অ্যাডমিন</th>
              <th style="padding: 11px 14px; text-align: right; font-size: 12.5px; color: #475569;">স্টাফ / মডারেটর</th>
              <th style="padding: 11px 14px; text-align: left; font-size: 12.5px; color: #475569;">অবস্থা</th>
              <th style="padding: 11px 14px; text-align: right; font-size: 12.5px; color: #475569;">ব্যবস্থাপনা</th>
            </tr>
          </thead>
          <tbody>
            ${arots
              .map((a) => {
                const isActive = a.status === 'active';
                const nextStatus = isActive ? 'inactive' : 'active';
                const adminInfo = a.adminUser
                  ? `<div style="font-weight: 700; color: #0f172a;">${escapeHtml(a.adminUser.displayName)}</div>
                     <div style="font-size: 12px; color: #475569;">ইউজার: <strong>${escapeHtml(a.adminUser.username)}</strong> · ${a.adminUser.status === 'active' ? 'সক্রিয়' : 'নিষ্ক্রিয়'}</div>`
                  : `<span style="color: #b45309; font-weight: 700; font-size: 12.5px;">এখনও নির্ধারিত নয়</span>`;

                return `
                  <tr style="border-bottom: 1px solid #f1f5f9;">
                    <td style="padding: 12px 14px; vertical-align: middle; font-variant-numeric: tabular-nums;">
                      <div style="font-weight: 800; color: #0f172a;">${escapeHtml(a.code)}</div>
                      <div style="font-size: 12px; color: #64748b;">ID: ${escapeHtml(a.arotId)}</div>
                    </td>
                    <td style="padding: 12px 14px; vertical-align: middle;">
                      <div style="font-weight: 800; color: #14532d; font-size: 14.5px;">${escapeHtml(a.name)}</div>
                      <div style="font-size: 12.5px; color: #475569;">
                        প্রোঃ ${escapeHtml(a.ownerName)} · ${escapeHtml(a.phone || 'ফোন নেই')}
                      </div>
                      <div style="font-size: 12px; color: #64748b;">${escapeHtml(a.address || '')}</div>
                    </td>
                    <td style="padding: 12px 14px; vertical-align: middle;">
                      ${adminInfo}
                    </td>
                    <td style="padding: 12px 14px; vertical-align: middle; text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; color: #0f172a;">
                      ${toBengaliNumber(a.staffCount)} জন
                    </td>
                    <td style="padding: 12px 14px; vertical-align: middle;">
                      <span style="font-size: 13px; font-weight: 800; color: ${isActive ? '#16a34a' : '#dc2626'};">
                        ${isActive ? 'সক্রিয় (Active)' : 'নিষ্ক্রিয় (Inactive)'}
                      </span>
                    </td>
                    <td style="padding: 12px 14px; vertical-align: middle; text-align: right; white-space: nowrap;">
                      <div style="display: inline-flex; gap: 6px; align-items: center;">
                        <button
                          type="button"
                          class="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]"
                          onclick="enterArotInspectionView('${escapeHtml(a.arotId)}')"
                          style="padding: 6px 11px; font-size: 12.5px; background: #1e293b; border-color: #0f172a; color: #ffffff;"
                        >
                          প্রবেশ (রিড-অনলি)
                        </button>
                        <button
                          type="button"
                          class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
                          onclick="openEditArotModal('${escapeHtml(a.arotId)}')"
                          style="padding: 6px 10px; font-size: 12.5px;"
                        >
                          সম্পাদনা
                        </button>
                        <button
                          type="button"
                          class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
                          onclick="toggleArotStatusConfirm('${escapeHtml(a.arotId)}', '${nextStatus}')"
                          style="padding: 6px 10px; font-size: 12.5px; color: ${isActive ? '#dc2626' : '#16a34a'}; border-color: ${isActive ? '#fecaca' : '#bbf7d0'};"
                        >
                          ${isActive ? 'নিষ্ক্রিয় করুন' : 'সক্রিয় করুন'}
                        </button>
                      </div>
                    </td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderAuditLogTableHtml(logs: SecurityAuditLogEntry[]): string {
  if (logs.length === 0) {
    return `
      <div class="kachi-card bg-[#ffffff] [border:1.5px_solid_#cbd5e1] [&&]:rounded-lg [box-shadow:0_1px_3px_rgba(0,0,0,0.04)] flex flex-col [transition:box-shadow_0.15s_ease,border-color_0.15s_ease] overflow-visible relative min-w-0 max-w-full w-full box-border hover:border-[#166534] hover:[box-shadow:0_4px_12px_-2px_rgba(20,83,45,0.08)] [&.is-horizontally-full]:col-span-full! [&.is-horizontally-full]:w-full [&.is-horizontally-full]:border-[#86efac] [&.is-horizontally-full]:[box-shadow:0_3px_12px_-2px_rgba(20,83,45,0.1)] not-print:max-md:[#view-toka_&.is-horizontally-full]:-mx-1.5 not-print:max-md:[#view-toka_&.is-horizontally-full]:w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:max-w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:rounded-md" style="padding: 32px; text-align: center; color: #64748b;">
        এখনও কোনো সিকিউরিটি অডিট লগ রেকর্ড হয়নি।
      </div>
    `;
  }

  return `
    <div class="kachi-card bg-[#ffffff] [border:1.5px_solid_#cbd5e1] [&&]:rounded-lg [box-shadow:0_1px_3px_rgba(0,0,0,0.04)] flex flex-col [transition:box-shadow_0.15s_ease,border-color_0.15s_ease] overflow-visible relative min-w-0 max-w-full w-full box-border hover:border-[#166534] hover:[box-shadow:0_4px_12px_-2px_rgba(20,83,45,0.08)] [&.is-horizontally-full]:col-span-full! [&.is-horizontally-full]:w-full [&.is-horizontally-full]:border-[#86efac] [&.is-horizontally-full]:[box-shadow:0_3px_12px_-2px_rgba(20,83,45,0.1)] not-print:max-md:[#view-toka_&.is-horizontally-full]:-mx-1.5 not-print:max-md:[#view-toka_&.is-horizontally-full]:w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:max-w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:rounded-md" style="border: 1px solid #e2e8f0; overflow: hidden;">
      <div class="table-wrapper w-full max-w-full overflow-y-visible [-webkit-overflow-scrolling:touch] block overflow-x-auto!">
        <table class="cust-table w-full border-collapse text-left text-[13px] [&_th]:py-1.75 [&_th]:px-1.25 [&_th]:bg-[#f8fafc] [&_th]:text-[#14532d] [&_th]:font-extrabold [&_th]:text-[13.5px] [&_th]:[border-bottom:1.5px_solid_#cbd5e1] [&_th]:whitespace-nowrap [&_th]:leading-[1.35] [&_th]:align-middle! [&&_td]:p-1 [&&_td]:[border-bottom:1px_solid_#f1f5f9] [&_td]:align-middle [&_tr:hover_td]:bg-[#fafbfc]" style="width: 100%; border-collapse: collapse;">
          <thead>
            <tr style="background: #f8fafc; border-bottom: 1px solid #e2e8f0;">
              <th style="padding: 10px 14px; text-align: left; font-size: 12.5px; color: #475569;">সময়</th>
              <th style="padding: 10px 14px; text-align: left; font-size: 12.5px; color: #475569;">সম্পাদনাকারী</th>
              <th style="padding: 10px 14px; text-align: left; font-size: 12.5px; color: #475569;">কার্যক্রম</th>
              <th style="padding: 10px 14px; text-align: left; font-size: 12.5px; color: #475569;">বিবরণ</th>
            </tr>
          </thead>
          <tbody>
            ${logs
              .slice(0, 120)
              .map((log) => {
                const timeStr = new Date(log.timestamp).toLocaleString('bn-BD');
                return `
                  <tr style="border-bottom: 1px solid #f1f5f9;">
                    <td style="padding: 9px 14px; font-size: 12.5px; color: #475569; font-variant-numeric: tabular-nums; white-space: nowrap;">${escapeHtml(timeStr)}</td>
                    <td style="padding: 9px 14px; font-size: 13px;">
                      <strong style="color: #0f172a;">${escapeHtml(log.actorName)}</strong>
                      <span style="color: #64748b; font-size: 12px;"> · ${escapeHtml(log.actorUsername)} (${escapeHtml(log.actorRole)})</span>
                    </td>
                    <td style="padding: 9px 14px; font-size: 12.5px; font-weight: 700; color: #334155;">${escapeHtml(log.action)}</td>
                    <td style="padding: 9px 14px; font-size: 13px; color: #1e293b;">${escapeHtml(log.summary)}</td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export function setSuperAdminSubTab(tab: 'arots' | 'audit'): void {
  saActiveTab = tab;
  drawSuperAdminUi();
}

export function handleSuperAdminArotSearch(val: string): void {
  saSearchQuery = val;
  drawSuperAdminUi();
  const input = document.getElementById('sa-arot-search-input') as HTMLInputElement | null;
  if (input) {
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }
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

export function renderInspectionBanner(): void {
  const banner = document.getElementById('super-admin-inspection-banner');
  if (!banner) return;

  if (!authService.isInspectingArot()) {
    banner.style.display = 'none';
    banner.innerHTML = '';
    return;
  }

  const arot: ArotAccount | null = authService.getActiveArot();
  const readOnly = authService.isReadOnlyInspection();
  banner.style.display = 'flex';
  banner.style.background = readOnly ? '#f8fafc' : '#fef3c7';
  banner.style.borderColor = readOnly ? '#cbd5e1' : '#f59e0b';
  banner.style.color = '#0f172a';

  banner.innerHTML = `
    <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
      <strong style="font-size: 14px; color: #14532d;">সুপার অ্যাডমিন নিরীক্ষণ:</strong>
      <span style="font-size: 14px; font-weight: 700;">${escapeHtml(arot?.name || '')} (${escapeHtml(arot?.code || arot?.arotId || '')})</span>
      <span style="color: #64748b;">·</span>
      <span style="font-size: 13.5px; font-weight: 800; color: ${readOnly ? '#1e293b' : '#b45309'};">
        ${readOnly ? 'শুধুমাত্র দেখার অনুমতি (Read-Only)' : 'অনুমোদিত সম্পাদনা মোড (Authorized Edit)'}
      </span>
    </div>
    <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
      <button
        type="button"
        class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
        onclick="toggleSuperAdminEditMode(${readOnly ? 'false' : 'true'})"
        style="padding: 6px 12px; font-size: 12.5px; font-weight: 700; white-space: nowrap; ${readOnly ? 'border-color: #d97706; color: #b45309;' : 'border-color: #16a34a; color: #166534;'}"
      >
        ${readOnly ? 'অনুমোদিত সম্পাদনা চালু করুন' : 'রিড-অনলি মোডে ফিরুন'}
      </button>
      <button
        type="button"
        class="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]"
        onclick="exitArotInspectionToConsole()"
        style="padding: 6px 12px; font-size: 12.5px; font-weight: 700; background: #0f172a; border-color: #0f172a; white-space: nowrap;"
      >
        সুপার অ্যাডমিন কনসোলে ফিরুন
      </button>
    </div>
  `;
}

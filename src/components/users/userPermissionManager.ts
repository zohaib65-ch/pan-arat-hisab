/**
 * Arot Admin Users, Role & 10x7 Granular Permission Matrix Manager (#view-users)
 * Strictly scoped to the authenticated Arot Admin's (or Super Admin Authorized Edit's) arotId.
 */

import { authService } from '../../services/auth/authService';
import { storageService } from '../../services/storage/storageService';
import { escapeHtml, toBengaliNumber } from '../../utils/bengali';
import {
  ACTION_DEFINITIONS,
  MODULE_DEFINITIONS,
  createDefaultModeratorPermissionMatrix,
  createDefaultStaffPermissionMatrix,
  createPresetPermissionMatrix,
  normalizePermissionMatrix,
  sanitizeRolePermissionMatrix,
  type ArotUserPublic,
  type ModuleId,
  type PermissionAction,
  type PermissionPresetId,
  type RolePermissionMatrix,
  type SecurityAuditLogEntry,
  type StaffScopeConfig,
} from '../../types/auth';

let usersCache: ArotUserPublic[] = [];
let auditLogsCache: SecurityAuditLogEntry[] = [];
let selectedUserId: string | null = null;
let workingPermissions: RolePermissionMatrix | null = null;
let workingStaffScope: StaffScopeConfig | null = null;
let usersRightTab: 'permissions' | 'audit' = 'permissions';
let userModalMode: 'create' | 'edit' = 'create';
let editingModalUserId: string | null = null;

export async function renderUsersView(): Promise<void> {
  const container = document.getElementById('view-users');
  if (!container) return;

  if (!authService.canManageUsers()) {
    container.innerHTML = `
      <div class="kachi-card bg-[#ffffff] [border:1.5px_solid_#cbd5e1] [&&]:rounded-lg [box-shadow:0_1px_3px_rgba(0,0,0,0.04)] flex flex-col [transition:box-shadow_0.15s_ease,border-color_0.15s_ease] overflow-visible relative min-w-0 max-w-full w-full box-border hover:border-[#166534] hover:[box-shadow:0_4px_12px_-2px_rgba(20,83,45,0.08)] [&.is-horizontally-full]:col-span-full! [&.is-horizontally-full]:w-full [&.is-horizontally-full]:border-[#86efac] [&.is-horizontally-full]:[box-shadow:0_3px_12px_-2px_rgba(20,83,45,0.1)] not-print:max-md:[#view-toka_&.is-horizontally-full]:-mx-1.5 not-print:max-md:[#view-toka_&.is-horizontally-full]:w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:max-w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:rounded-md" style="padding: 28px; text-align: center; border: 1px solid #fecaca; background: #fef2f2;">
        <h3 style="color: #991b1b; font-size: 18px; font-weight: 800;">অনুমতি নেই</h3>
        <p style="color: #7f1d1d; margin-top: 6px; font-size: 14px;">
          ব্যবহারকারী ও অনুমতি ব্যবস্থাপনা শুধুমাত্র আড়ত অ্যাডমিন (অথবা অনুমোদিত সম্পাদনা মোডে সুপার অ্যাডমিন) ব্যবহার করতে পারবেন।
        </p>
      </div>
    `;
    return;
  }

  const arotId = authService.getActiveArotId();
  container.innerHTML = `
    <div style="padding: 28px; text-align: center; color: #475569; font-weight: 600;">
      ব্যবহারকারী ও অনুমতি তালিকা লোড হচ্ছে...
    </div>
  `;

  const res = await authService.fetchArotUsers(arotId);
  if (!res.ok) {
    container.innerHTML = `
      <div class="kachi-card bg-[#ffffff] [border:1.5px_solid_#cbd5e1] [&&]:rounded-lg [box-shadow:0_1px_3px_rgba(0,0,0,0.04)] flex flex-col [transition:box-shadow_0.15s_ease,border-color_0.15s_ease] overflow-visible relative min-w-0 max-w-full w-full box-border hover:border-[#166534] hover:[box-shadow:0_4px_12px_-2px_rgba(20,83,45,0.08)] [&.is-horizontally-full]:col-span-full! [&.is-horizontally-full]:w-full [&.is-horizontally-full]:border-[#86efac] [&.is-horizontally-full]:[box-shadow:0_3px_12px_-2px_rgba(20,83,45,0.1)] not-print:max-md:[#view-toka_&.is-horizontally-full]:-mx-1.5 not-print:max-md:[#view-toka_&.is-horizontally-full]:w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:max-w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:rounded-md" style="padding: 24px; border: 1px solid #fecaca; background: #fef2f2; color: #991b1b;">
        <strong>লোড করা যায়নি:</strong> ${escapeHtml(res.error || 'অজানা ত্রুটি')}
      </div>
    `;
    return;
  }

  usersCache = res.users || [];
  auditLogsCache = res.auditLogs || [];

  const manageableUsers = usersCache.filter((u) => u.role === 'moderator' || u.role === 'staff');
  if (!selectedUserId || !manageableUsers.some((u) => u.userId === selectedUserId)) {
    selectedUserId = manageableUsers.length > 0 ? manageableUsers[0].userId : null;
    loadSelectedUserDraft();
  } else if (!workingPermissions) {
    loadSelectedUserDraft();
  }

  drawUsersUi();
}

function loadSelectedUserDraft(): void {
  const u = usersCache.find((item) => item.userId === selectedUserId);
  if (!u) {
    workingPermissions = null;
    workingStaffScope = null;
    return;
  }
  workingPermissions = sanitizeRolePermissionMatrix(u.role, normalizePermissionMatrix(u.permissions));
  workingStaffScope = {
    canViewAllStaff: Boolean(u.staffScope?.canViewAllStaff),
    allowedStaffNames: [...(u.staffScope?.allowedStaffNames || [])],
  };
}

function drawUsersUi(): void {
  const container = document.getElementById('view-users');
  if (!container) return;

  const activeArot = authService.getActiveArot();
  const arotAdmins = usersCache.filter((u) => u.role === 'arot_admin');
  const teamUsers = usersCache.filter((u) => u.role === 'moderator' || u.role === 'staff');
  const selectedUser = teamUsers.find((u) => u.userId === selectedUserId) || null;

  const staffNameCandidates = new Set<string>(storageService.getStaffList());
  teamUsers.forEach((u) => {
    if (u.displayName) staffNameCandidates.add(u.displayName);
  });
  const allCandidateNames = Array.from(staffNameCandidates).filter(Boolean);

  container.innerHTML = `
    <header class="section-header gap-3 flex flex-col mb-4 sm:flex-row sm:justify-between sm:items-center" style="margin-bottom: 16px;">
      <div class="section-title-wrap">
        <h2 class="section-title text-[20px] font-extrabold text-[#0f172a]" style="margin: 0; font-size: 22px; font-weight: 800; color: #0f172a;">
          ব্যবহারকারী ও অনুমতি ব্যবস্থাপনা
        </h2>
        <div style="font-size: 13.5px; color: #475569; margin-top: 3px;">
          আড়ত: <strong>${escapeHtml(activeArot?.name || '')}</strong> · মডারেটর এবং স্টাফ অ্যাকাউন্ট তৈরি ও মডিউলভিত্তিক পূর্ণ নিয়ন্ত্রণ
        </div>
      </div>
      <div class="section-actions gap-2.5 flex flex-wrap items-center" style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
        <button type="button" class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]" onclick="renderUsersView()" style="white-space: nowrap;">
          রিফ্রেশ
        </button>
        <button type="button" class="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]" onclick="openCreateUserModal()" style="background: #15803d; border-color: #14532d; white-space: nowrap;">
          + নতুন মডারেটর / স্টাফ
        </button>
      </div>
    </header>

    <div style="display: grid; grid-template-columns: minmax(290px, 340px) minmax(0, 1fr); gap: 16px; align-items: start;">
      <!-- LEFT: User Roster -->
      <div class="kachi-card bg-[#ffffff] [border:1.5px_solid_#cbd5e1] [&&]:rounded-lg [box-shadow:0_1px_3px_rgba(0,0,0,0.04)] flex flex-col [transition:box-shadow_0.15s_ease,border-color_0.15s_ease] overflow-visible relative min-w-0 max-w-full w-full box-border hover:border-[#166534] hover:[box-shadow:0_4px_12px_-2px_rgba(20,83,45,0.08)] [&.is-horizontally-full]:col-span-full! [&.is-horizontally-full]:w-full [&.is-horizontally-full]:border-[#86efac] [&.is-horizontally-full]:[box-shadow:0_3px_12px_-2px_rgba(20,83,45,0.1)] not-print:max-md:[#view-toka_&.is-horizontally-full]:-mx-1.5 not-print:max-md:[#view-toka_&.is-horizontally-full]:w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:max-w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:rounded-md" style="border: 1px solid #e2e8f0; padding: 14px;">
        <div style="font-size: 13px; font-weight: 800; color: #64748b; margin-bottom: 10px;">
          আড়ত অ্যাডমিন (সর্বোচ্চ নিয়ন্ত্রণ)
        </div>
        ${arotAdmins
          .map(
            (adm) => `
          <div style="padding: 10px 12px; border: 1px solid #dcfce7; background: #f0fdf4; border-radius: 7px; margin-bottom: 12px;">
            <div style="font-weight: 800; color: #14532d; font-size: 14px;">${escapeHtml(adm.displayName)}</div>
            <div style="font-size: 12px; color: #166534; margin-top: 2px;">
              ইউজার: <strong>${escapeHtml(adm.username)}</strong> · পূর্ণ ক্ষমতা (সকল মডিউল)
            </div>
          </div>
        `
          )
          .join('')}

        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; padding-top: 6px; border-top: 1px solid #e2e8f0;">
          <span style="font-size: 13px; font-weight: 800; color: #0f172a;">
            মডারেটর ও স্টাফ (${toBengaliNumber(teamUsers.length)})
          </span>
        </div>

        ${
          teamUsers.length === 0
            ? `
          <div style="padding: 20px 12px; text-align: center; color: #64748b; font-size: 13px;">
            এখনও কোনো মডারেটর বা স্টাফ তৈরি করা হয়নি।
          </div>
        `
            : `<div style="display: flex; flex-direction: column; gap: 8px;">
                ${teamUsers
                  .map((u) => {
                    const isSelected = u.userId === selectedUserId;
                    const isActive = u.status === 'active';
                    const roleLabel = u.role === 'moderator' ? 'মডারেটর' : 'স্টাফ';
                    return `
                      <div
                        onclick="selectManagedUser('${escapeHtml(u.userId)}')"
                        style="padding: 10px 12px; border-radius: 7px; cursor: pointer; border: 1.5px solid ${
                          isSelected ? '#15803d' : '#e2e8f0'
                        }; background: ${isSelected ? '#f0fdf4' : '#ffffff'};"
                      >
                        <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
                          <strong style="font-size: 14px; color: #0f172a;">${escapeHtml(u.displayName)}</strong>
                          <span style="font-size: 12px; font-weight: 800; color: ${isActive ? '#16a34a' : '#dc2626'};">
                            ${isActive ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                          </span>
                        </div>
                        <div style="font-size: 12px; color: #475569; margin-top: 2px;">
                          ${roleLabel} · @${escapeHtml(u.username)} · ${escapeHtml(u.mobile || 'মোবাইল নেই')}
                        </div>
                        <div style="display: flex; gap: 6px; margin-top: 8px;">
                          <button
                            type="button"
                            class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
                            onclick="event.stopPropagation(); openEditUserModal('${escapeHtml(u.userId)}')"
                            style="padding: 4px 8px; font-size: 11.5px;"
                          >
                            তথ্য / পাসওয়ার্ড
                          </button>
                          <button
                            type="button"
                            class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
                            onclick="event.stopPropagation(); toggleUserStatus('${escapeHtml(u.userId)}', '${isActive ? 'inactive' : 'active'}')"
                            style="padding: 4px 8px; font-size: 11.5px; color: ${isActive ? '#dc2626' : '#16a34a'};"
                          >
                            ${isActive ? 'নিষ্ক্রিয় করুন' : 'সক্রিয় করুন'}
                          </button>
                        </div>
                      </div>
                    `;
                  })
                  .join('')}
              </div>`
        }
      </div>

      <!-- RIGHT: Granular Permission Matrix or Audit Log -->
      <div class="kachi-card bg-[#ffffff] [border:1.5px_solid_#cbd5e1] [&&]:rounded-lg [box-shadow:0_1px_3px_rgba(0,0,0,0.04)] flex flex-col [transition:box-shadow_0.15s_ease,border-color_0.15s_ease] overflow-visible relative min-w-0 max-w-full w-full box-border hover:border-[#166534] hover:[box-shadow:0_4px_12px_-2px_rgba(20,83,45,0.08)] [&.is-horizontally-full]:col-span-full! [&.is-horizontally-full]:w-full [&.is-horizontally-full]:border-[#86efac] [&.is-horizontally-full]:[box-shadow:0_3px_12px_-2px_rgba(20,83,45,0.1)] not-print:max-md:[#view-toka_&.is-horizontally-full]:-mx-1.5 not-print:max-md:[#view-toka_&.is-horizontally-full]:w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:max-w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:rounded-md" style="border: 1px solid #e2e8f0; padding: 16px;">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 14px; padding-bottom: 10px; border-bottom: 1px solid #e2e8f0;">
          <div style="display: inline-flex; gap: 4px; padding: 3px; background: #f1f5f9; border: 1px solid #e2e8f0; border-radius: 7px;">
            <button type="button" onclick="setUsersRightTab('permissions')" style="padding: 6px 12px; font-size: 13px; font-weight: 700; border: none; border-radius: 5px; cursor: pointer; ${usersRightTab === 'permissions' ? 'background: #ffffff; color: #0f172a;' : 'background: transparent; color: #475569;'}">
              মডিউল অনুমতি ম্যাট্রিক্স
            </button>
            <button type="button" onclick="setUsersRightTab('audit')" style="padding: 6px 12px; font-size: 13px; font-weight: 700; border: none; border-radius: 5px; cursor: pointer; ${usersRightTab === 'audit' ? 'background: #ffffff; color: #0f172a;' : 'background: transparent; color: #475569;'}">
              আড়ত সিকিউরিটি লগ (${toBengaliNumber(auditLogsCache.length)})
            </button>
          </div>
          ${
            usersRightTab === 'permissions' && selectedUser
              ? `<button type="button" class="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]" onclick="saveSelectedUserPermissions()" style="background: #15803d; border-color: #14532d; white-space: nowrap;">
                  অনুমতি ও স্কোপ সংরক্ষণ করুন
                </button>`
              : ''
          }
        </div>

        ${
          usersRightTab === 'audit'
            ? renderArotAuditLogHtml()
            : selectedUser && workingPermissions && workingStaffScope
              ? renderPermissionEditorHtml(selectedUser, workingPermissions, workingStaffScope, allCandidateNames)
              : `<div style="padding: 40px 20px; text-align: center; color: #64748b; font-size: 14px;">
                  বাম পাশ থেকে একজন মডারেটর বা স্টাফ নির্বাচন করুন অথবা নতুন অ্যাকাউন্ট তৈরি করুন।
                </div>`
        }
      </div>
    </div>
  `;
}

function renderPermissionEditorHtml(
  user: ArotUserPublic,
  matrix: RolePermissionMatrix,
  scope: StaffScopeConfig,
  allCandidateNames: string[]
): string {
  const roleLabel = user.role === 'moderator' ? 'মডারেটর (Moderator)' : 'স্টাফ / কর্মচারী (Staff)';
  const presets: Array<{ id: PermissionPresetId; label: string }> = [
    { id: 'toka_only', label: 'শুধুমাত্র টোকা' },
    { id: 'toka_chalan', label: 'টোকা ও চালান' },
    { id: 'kotiyan_only', label: 'শুধুমাত্র খতিয়ান' },
    { id: 'baki_cash', label: 'বাকি ও ক্যাশ' },
    { id: 'moderator_standard', label: 'মডারেটর স্ট্যান্ডার্ড' },
    { id: 'clear_all', label: 'সব বাতিল' },
  ];

  return `
    <div style="margin-bottom: 14px;">
      <div style="font-size: 16px; font-weight: 800; color: #0f172a;">
        ${escapeHtml(user.displayName)} <span style="font-size: 13px; color: #475569; font-weight: 600;">· ${roleLabel} · @${escapeHtml(user.username)}</span>
      </div>
      <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 10px;">
        <span style="font-size: 12.5px; font-weight: 700; color: #475569;">দ্রুত প্রিসেট:</span>
        ${presets
          .map(
            (p) => `
          <button
            type="button"
            class="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
            onclick="applyPermissionPreset('${p.id}')"
            style="padding: 4px 9px; font-size: 12px; font-weight: 700;"
          >
            ${escapeHtml(p.label)}
          </button>
        `
          )
          .join('')}
      </div>
    </div>

    <!-- 10x7 Matrix Table -->
    <div class="table-wrapper w-full max-w-full overflow-y-visible [-webkit-overflow-scrolling:touch] block overflow-x-auto!" style="border: 1px solid #e2e8f0; border-radius: 8px; overflow-x: auto;">
      <table class="cust-table w-full border-collapse text-left text-[13px] [&_th]:py-1.75 [&_th]:px-1.25 [&_th]:bg-[#f8fafc] [&_th]:text-[#14532d] [&_th]:font-extrabold [&_th]:text-[13.5px] [&_th]:[border-bottom:1.5px_solid_#cbd5e1] [&_th]:whitespace-nowrap [&_th]:leading-[1.35] [&_th]:align-middle! [&&_td]:p-1 [&&_td]:[border-bottom:1px_solid_#f1f5f9] [&_td]:align-middle [&_tr:hover_td]:bg-[#fafbfc]" style="width: 100%; border-collapse: collapse; font-size: 13px;">
        <thead>
          <tr style="background: #f8fafc; border-bottom: 1px solid #e2e8f0;">
            <th style="padding: 10px 12px; text-align: left; min-width: 210px;">মডিউল</th>
            ${ACTION_DEFINITIONS.map(
              (act) => `
              <th style="padding: 10px 8px; text-align: center; white-space: nowrap; font-size: 12px; color: #334155;">
                ${escapeHtml(act.shortLabel)}
              </th>
            `
            ).join('')}
          </tr>
        </thead>
        <tbody>
          ${MODULE_DEFINITIONS.map((mod) => {
            const modPerm = matrix[mod.id];
            return `
              <tr style="border-bottom: 1px solid #f1f5f9;">
                <td style="padding: 10px 12px; vertical-align: middle;">
                  <div style="font-weight: 800; color: #0f172a;">${escapeHtml(mod.label)}</div>
                  <div style="font-size: 11.5px; color: #64748b;">${escapeHtml(mod.description)}</div>
                </td>
                ${ACTION_DEFINITIONS.map((act) => {
                  const isRelevant = mod.relevantActions.includes(act.id);
                  if (!isRelevant) {
                    return `<td style="padding: 10px 8px; text-align: center; color: #cbd5e1;">—</td>`;
                  }
                  const isLockedForStaff =
                    user.role === 'staff' &&
                    ((mod.id === 'kotiyan' && act.id === 'manage') ||
                      (mod.id === 'chalan' && act.id === 'manage') ||
                      (mod.id === 'dashboard' && act.id === 'manage'));
                  const checked = isLockedForStaff ? false : Boolean(modPerm?.[act.id]);
                  return `
                    <td style="padding: 10px 8px; text-align: center;">
                      <input
                        type="checkbox"
                        ${checked ? 'checked' : ''}
                        ${isLockedForStaff ? 'disabled title="স্টাফের জন্য খতিয়ান ফাইনাল বা বাকি এন্ট্রি সর্বদা বন্ধ"' : ''}
                        onchange="toggleMatrixCell('${mod.id}', '${act.id}', this.checked)"
                        style="width: 17px; height: 17px; cursor: ${isLockedForStaff ? 'not-allowed' : 'pointer'}; accent-color: #15803d;"
                        aria-label="${escapeHtml(mod.label)} - ${escapeHtml(act.label)}"
                      />
                    </td>
                  `;
                }).join('')}
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>

    <!-- Staff Supervision Scope -->
    <div style="margin-top: 16px; padding: 14px; border: 1px solid #e2e8f0; border-radius: 8px; background: #f8fafc;">
      <div style="font-size: 14px; font-weight: 800; color: #0f172a; margin-bottom: 8px;">
        স্টাফ তথ্য দেখার পরিধি (Supervision Scope)
      </div>
      <div style="display: flex; gap: 18px; flex-wrap: wrap; margin-bottom: 10px;">
        <label style="display: flex; align-items: center; gap: 6px; font-size: 13.5px; font-weight: 700; cursor: pointer;">
          <input
            type="radio"
            name="staff-scope-mode"
            ${scope.canViewAllStaff ? 'checked' : ''}
            onchange="setWorkingStaffScopeAll(true)"
          />
          <span>সকল স্টাফের হিসাব দেখতে পারবে</span>
        </label>
        <label style="display: flex; align-items: center; gap: 6px; font-size: 13.5px; font-weight: 700; cursor: pointer;">
          <input
            type="radio"
            name="staff-scope-mode"
            ${!scope.canViewAllStaff ? 'checked' : ''}
            onchange="setWorkingStaffScopeAll(false)"
          />
          <span>নিজ এবং শুধুমাত্র নির্বাচিত স্টাফদের হিসাব দেখবে</span>
        </label>
      </div>
      ${
        !scope.canViewAllStaff
          ? `
        <div style="display: flex; flex-wrap: wrap; gap: 8px; padding-top: 8px; border-top: 1px solid #e2e8f0;">
          ${allCandidateNames
            .map((name) => {
              const checked = scope.allowedStaffNames.includes(name);
              return `
                <label style="display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 12.5px; font-weight: 600; cursor: pointer;">
                  <input
                    type="checkbox"
                    ${checked ? 'checked' : ''}
                    onchange="toggleAllowedStaffScopeName('${escapeHtml(name)}', this.checked)"
                  />
                  <span>${escapeHtml(name)}</span>
                </label>
              `;
            })
            .join('')}
        </div>
      `
          : `<div style="font-size: 12.5px; color: #475569;">এই ব্যবহারকারী আড়তের সকল স্টাফের এন্ট্রি দেখতে ও তদারকি করতে পারবেন (অনুমোদিত মডিউল অনুযায়ী)।</div>`
      }
    </div>
  `;
}

function renderArotAuditLogHtml(): string {
  if (auditLogsCache.length === 0) {
    return `<div style="padding: 28px; text-align: center; color: #64748b;">এখনও কোনো নিরাপত্তা লগ নেই।</div>`;
  }
  return `
    <div class="table-wrapper w-full max-w-full overflow-y-visible [-webkit-overflow-scrolling:touch] block overflow-x-auto!" style="border: 1px solid #e2e8f0; border-radius: 8px; overflow-x: auto;">
      <table class="cust-table w-full border-collapse text-left text-[13px] [&_th]:py-1.75 [&_th]:px-1.25 [&_th]:bg-[#f8fafc] [&_th]:text-[#14532d] [&_th]:font-extrabold [&_th]:text-[13.5px] [&_th]:[border-bottom:1.5px_solid_#cbd5e1] [&_th]:whitespace-nowrap [&_th]:leading-[1.35] [&_th]:align-middle! [&&_td]:p-1 [&&_td]:[border-bottom:1px_solid_#f1f5f9] [&_td]:align-middle [&_tr:hover_td]:bg-[#fafbfc]" style="width: 100%; border-collapse: collapse; font-size: 13px;">
        <thead>
          <tr style="background: #f8fafc; border-bottom: 1px solid #e2e8f0;">
            <th style="padding: 9px 12px; text-align: left;">সময়</th>
            <th style="padding: 9px 12px; text-align: left;">ব্যবহারকারী</th>
            <th style="padding: 9px 12px; text-align: left;">কার্যক্রম</th>
            <th style="padding: 9px 12px; text-align: left;">বিবরণ</th>
          </tr>
        </thead>
        <tbody>
          ${auditLogsCache
            .slice(0, 100)
            .map(
              (l) => `
            <tr style="border-bottom: 1px solid #f1f5f9;">
              <td style="padding: 8px 12px; white-space: nowrap; color: #475569; font-variant-numeric: tabular-nums;">${escapeHtml(new Date(l.timestamp).toLocaleString('bn-BD'))}</td>
              <td style="padding: 8px 12px;"><strong>${escapeHtml(l.actorName)}</strong> (@${escapeHtml(l.actorUsername)})</td>
              <td style="padding: 8px 12px; font-weight: 700;">${escapeHtml(l.action)}</td>
              <td style="padding: 8px 12px;">${escapeHtml(l.summary)}</td>
            </tr>
          `
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

export function selectManagedUser(userId: string): void {
  selectedUserId = userId;
  usersRightTab = 'permissions';
  loadSelectedUserDraft();
  drawUsersUi();
}

export function setUsersRightTab(tab: 'permissions' | 'audit'): void {
  usersRightTab = tab;
  drawUsersUi();
}

export function toggleMatrixCell(moduleId: ModuleId, action: PermissionAction, checked: boolean): void {
  if (!workingPermissions) return;
  const selectedUser = usersCache.find((u) => u.userId === selectedUserId);
  if (
    selectedUser?.role === 'staff' &&
    checked &&
    ((moduleId === 'kotiyan' && action === 'manage') ||
      (moduleId === 'chalan' && action === 'manage') ||
      (moduleId === 'dashboard' && action === 'manage'))
  ) {
    return;
  }
  workingPermissions[moduleId][action] = checked;
  // Auto-enable 'view' when granting an actionable capability; auto-clear dependents when disabling 'view'
  if (action !== 'view' && checked) {
    workingPermissions[moduleId].view = true;
  } else if (action === 'view' && !checked) {
    workingPermissions[moduleId] = {
      view: false,
      create: false,
      edit: false,
      delete: false,
      print: false,
      restore: false,
      manage: false,
    };
  }
  if (selectedUser) {
    workingPermissions = sanitizeRolePermissionMatrix(selectedUser.role, workingPermissions);
  }
  drawUsersUi();
}

export function applyPermissionPreset(presetId: PermissionPresetId): void {
  const selectedUser = usersCache.find((u) => u.userId === selectedUserId);
  const raw = createPresetPermissionMatrix(presetId);
  workingPermissions = selectedUser ? sanitizeRolePermissionMatrix(selectedUser.role, raw) : raw;
  drawUsersUi();
}

export function setWorkingStaffScopeAll(canViewAll: boolean): void {
  if (!workingStaffScope) return;
  workingStaffScope.canViewAllStaff = canViewAll;
  drawUsersUi();
}

export function toggleAllowedStaffScopeName(name: string, checked: boolean): void {
  if (!workingStaffScope) return;
  const set = new Set(workingStaffScope.allowedStaffNames);
  if (checked) {
    set.add(name);
  } else {
    set.delete(name);
  }
  workingStaffScope.allowedStaffNames = Array.from(set);
}

export async function saveSelectedUserPermissions(): Promise<void> {
  if (!selectedUserId || !workingPermissions || !workingStaffScope) return;
  const selectedUser = usersCache.find((u) => u.userId === selectedUserId);
  const payloadPermissions = selectedUser
    ? sanitizeRolePermissionMatrix(selectedUser.role, workingPermissions)
    : workingPermissions;
  const arotId = authService.getActiveArotId();
  const res = await authService.updateArotUser(arotId, selectedUserId, {
    permissions: payloadPermissions,
    staffScope: workingStaffScope,
  });

  const win = window as any;
  if (!res.ok) {
    if (typeof win?.showToast === 'function') {
      win.showToast(res.error || 'অনুমতি সংরক্ষণ করা যায়নি।', 'error');
    }
    return;
  }
  if (typeof win?.showToast === 'function') {
    win.showToast('ব্যবহারকারীর অনুমতি ও স্কোপ সফলভাবে সংরক্ষিত হয়েছে।', 'success');
  }
  await renderUsersView();
}

export async function toggleUserStatus(userId: string, status: 'active' | 'inactive'): Promise<void> {
  const arotId = authService.getActiveArotId();
  const res = await authService.updateArotUser(arotId, userId, { status });
  const win = window as any;
  if (!res.ok) {
    if (typeof win?.showToast === 'function') {
      win.showToast(res.error || 'অবস্থা পরিবর্তন করা যায়নি।', 'error');
    }
    return;
  }
  if (typeof win?.showToast === 'function') {
    win.showToast(status === 'active' ? 'অ্যাকাউন্ট সক্রিয় করা হয়েছে।' : 'অ্যাকাউন্ট নিষ্ক্রিয় করা হয়েছে।', 'info');
  }
  await renderUsersView();
}

export function openCreateUserModal(): void {
  const modal = document.getElementById('modal-arot-user');
  if (!modal) return;
  userModalMode = 'create';
  editingModalUserId = null;

  const titleEl = document.getElementById('au-modal-title');
  if (titleEl) titleEl.textContent = 'নতুন মডারেটর / স্টাফ অ্যাকাউন্ট তৈরি';

  const setVal = (id: string, val: string) => {
    const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null;
    if (el) el.value = val;
  };
  setVal('au-display-name', '');
  setVal('au-mobile', '');
  setVal('au-username', '');
  setVal('au-password', '');
  setVal('au-role', 'staff');
  setVal('au-status', 'active');

  const uInput = document.getElementById('au-username') as HTMLInputElement | null;
  if (uInput) uInput.disabled = false;

  const pwdHint = document.getElementById('au-password-hint');
  if (pwdHint) pwdHint.textContent = 'কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন *';

  const err = document.getElementById('au-error-msg');
  if (err) {
    err.style.display = 'none';
    err.textContent = '';
  }

  modal.classList.add('active');
  const first = document.getElementById('au-display-name') as HTMLInputElement | null;
  if (first) setTimeout(() => first.focus(), 40);
}

export function openEditUserModal(userId: string): void {
  const user = usersCache.find((u) => u.userId === userId);
  const modal = document.getElementById('modal-arot-user');
  if (!user || !modal) return;

  userModalMode = 'edit';
  editingModalUserId = userId;

  const titleEl = document.getElementById('au-modal-title');
  if (titleEl) titleEl.textContent = `অ্যাকাউন্ট সম্পাদনা: ${user.displayName}`;

  const setVal = (id: string, val: string) => {
    const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null;
    if (el) el.value = val;
  };
  setVal('au-display-name', user.displayName || '');
  setVal('au-mobile', user.mobile || '');
  setVal('au-username', user.username || '');
  setVal('au-password', '');
  setVal('au-role', user.role === 'moderator' ? 'moderator' : 'staff');
  setVal('au-status', user.status || 'active');

  const uInput = document.getElementById('au-username') as HTMLInputElement | null;
  if (uInput) uInput.disabled = true;

  const pwdHint = document.getElementById('au-password-hint');
  if (pwdHint) pwdHint.textContent = 'পাসওয়ার্ড পরিবর্তন করতে চাইলে নতুন পাসওয়ার্ড দিন (ফাঁকা রাখলে অপরিবর্তিত থাকবে)';

  const err = document.getElementById('au-error-msg');
  if (err) {
    err.style.display = 'none';
    err.textContent = '';
  }
  modal.classList.add('active');
}

export function closeArotUserModal(): void {
  const modal = document.getElementById('modal-arot-user');
  if (modal) modal.classList.remove('active');
}

export async function confirmSaveArotUserModal(): Promise<void> {
  const getVal = (id: string) => (document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null)?.value || '';
  const err = document.getElementById('au-error-msg');
  if (err) {
    err.style.display = 'none';
    err.textContent = '';
  }

  const displayName = getVal('au-display-name').trim();
  const mobile = getVal('au-mobile').trim();
  const username = getVal('au-username').trim();
  const password = getVal('au-password');
  const role = getVal('au-role') as 'moderator' | 'staff';
  const status = getVal('au-status') as 'active' | 'inactive';

  if (!displayName) {
    if (err) {
      err.textContent = 'ব্যবহারকারীর পূর্ণ নাম আবশ্যক।';
      err.style.display = 'block';
    }
    return;
  }

  const arotId = authService.getActiveArotId();
  const win = window as any;

  if (userModalMode === 'create') {
    if (!username || password.length < 6) {
      if (err) {
        err.textContent = 'ইউজারনেম এবং কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।';
        err.style.display = 'block';
      }
      return;
    }

    const defaultPermissions =
      role === 'moderator' ? createDefaultModeratorPermissionMatrix() : createDefaultStaffPermissionMatrix();
    const res = await authService.createArotUser(arotId, {
      displayName,
      mobile,
      username,
      password,
      role,
      status,
      permissions: defaultPermissions,
      staffScope: {
        canViewAllStaff: role === 'moderator',
        allowedStaffNames: [],
      },
    });

    if (!res.ok) {
      if (err) {
        err.textContent = res.error || 'অ্যাকাউন্ট তৈরি করা যায়নি।';
        err.style.display = 'block';
      }
      return;
    }

    if (res.user) {
      selectedUserId = res.user.userId;
      workingPermissions = null;
    }
    closeArotUserModal();
    if (typeof win?.showToast === 'function') {
      win.showToast(`নতুন ${role === 'moderator' ? 'মডারেটর' : 'স্টাফ'} "${displayName}" তৈরি হয়েছে।`, 'success');
    }
    await renderUsersView();
  } else if (editingModalUserId) {
    if (password && password.length < 6) {
      if (err) {
        err.textContent = 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।';
        err.style.display = 'block';
      }
      return;
    }

    const res = await authService.updateArotUser(arotId, editingModalUserId, {
      displayName,
      mobile,
      role,
      status,
      newPassword: password || undefined,
    });
    if (!res.ok) {
      if (err) {
        err.textContent = res.error || 'তথ্য হালনাগাদ করা যায়নি।';
        err.style.display = 'block';
      }
      return;
    }
    closeArotUserModal();
    if (typeof win?.showToast === 'function') {
      win.showToast('ব্যবহারকারীর তথ্য ও পাসওয়ার্ড হালনাগাদ হয়েছে।', 'success');
    }
    await renderUsersView();
  }
}

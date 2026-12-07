/**
 * Arot Admin Users, Role & 10x7 Granular Permission Matrix Manager (#view-users)
 * Strictly scoped to the authenticated Arot Admin's (or Super Admin Authorized Edit's) arotId.
 */

import { authService } from '../../services/auth/authService';
import { storageService } from '../../services/storage/storageService';
import { invalidateView } from '@/src/lib/viewStore';
import {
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
  type StaffScopeConfig,
} from '../../types/auth';

let usersCache: ArotUserPublic[] = [];
let selectedUserId: string | null = null;
let workingPermissions: RolePermissionMatrix | null = null;
let workingStaffScope: StaffScopeConfig | null = null;
type UsersRightTab = 'permissions';
let usersRightTab: UsersRightTab = 'permissions';
let userModalMode: 'create' | 'edit' = 'create';
let editingModalUserId: string | null = null;

type UsersLoadStatus = 'loading' | 'denied' | 'error' | 'ready';
let usersLoadStatus: UsersLoadStatus = 'loading';
let usersLoadError = '';

function drawUsersUi(): void {
  invalidateView('users');
}

export async function renderUsersView(): Promise<void> {
  if (!authService.canManageUsers()) {
    usersLoadStatus = 'denied';
    drawUsersUi();
    return;
  }

  const arotId = authService.getActiveArotId();
  usersLoadStatus = 'loading';
  drawUsersUi();

  const res = await authService.fetchArotUsers(arotId);
  if (!res.ok) {
    usersLoadStatus = 'error';
    usersLoadError = res.error || 'অজানা ত্রুটি';
    drawUsersUi();
    return;
  }

  usersCache = res.users || [];

  const manageableUsers = usersCache.filter((u) => u.role === 'moderator' || u.role === 'staff');
  if (!selectedUserId || !manageableUsers.some((u) => u.userId === selectedUserId)) {
    selectedUserId = manageableUsers.length > 0 ? manageableUsers[0].userId : null;
    loadSelectedUserDraft();
  } else if (!workingPermissions) {
    loadSelectedUserDraft();
  }

  usersLoadStatus = 'ready';
  drawUsersUi();
}

export interface UsersViewModel {
  status: UsersLoadStatus;
  error: string;
  arotName: string;
  arotAdmins: ArotUserPublic[];
  teamUsers: ArotUserPublic[];
  selectedUserId: string | null;
  selectedUser: ArotUserPublic | null;
  rightTab: 'permissions';
  permissions: RolePermissionMatrix | null;
  staffScope: StaffScopeConfig | null;
  staffNameCandidates: string[];
}

/** Pure view model for the users & permissions screen. */
export function getUsersViewModel(): UsersViewModel {
  const teamUsers = usersCache.filter((u) => u.role === 'moderator' || u.role === 'staff');
  const staffNameCandidates = new Set<string>(storageService.getStaffList());
  teamUsers.forEach((u) => {
    if (u.displayName) staffNameCandidates.add(u.displayName);
  });
  return {
    status: usersLoadStatus,
    error: usersLoadError,
    arotName: authService.getActiveArot()?.name || '',
    arotAdmins: usersCache.filter((u) => u.role === 'arot_admin'),
    teamUsers,
    selectedUserId,
    selectedUser: teamUsers.find((u) => u.userId === selectedUserId) || null,
    rightTab: usersRightTab,
    permissions: workingPermissions,
    staffScope: workingStaffScope,
    staffNameCandidates: Array.from(staffNameCandidates).filter(Boolean),
  };
}

/** Staff may never hold these capabilities. */
export function isMatrixCellLockedForStaff(role: ArotUserPublic['role'], moduleId: ModuleId, action: PermissionAction): boolean {
  return (
    role === 'staff' &&
    ((moduleId === 'kotiyan' && action === 'manage') ||
      (moduleId === 'chalan' && action === 'manage') ||
      (moduleId === 'dashboard' && action === 'manage'))
  );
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

export function selectManagedUser(userId: string): void {
  selectedUserId = userId;
  usersRightTab = 'permissions';
  loadSelectedUserDraft();
  drawUsersUi();
}

export function setUsersRightTab(tab: 'permissions'): void {
  usersRightTab = tab;
  drawUsersUi();
}

export function toggleMatrixCell(moduleId: ModuleId, action: PermissionAction, checked: boolean): void {
  if (!workingPermissions) return;
  const selectedUser = usersCache.find((u) => u.userId === selectedUserId);
  if (
    selectedUser &&
    checked &&
    isMatrixCellLockedForStaff(selectedUser.role, moduleId, action)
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
  drawUsersUi();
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

/** Drops cached users data (used on logout so the next user never sees stale UI). */
export function resetUsersViewState(): void {
  usersCache = [];
  selectedUserId = null;
  workingPermissions = null;
  workingStaffScope = null;
  usersLoadStatus = 'loading';
  usersLoadError = '';
  drawUsersUi();
}

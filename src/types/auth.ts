/**
 * Multi-Arot Authentication, Role-Based Access & Granular Permission Types
 */

export type AuthRole = 'platform_super_admin' | 'arot_admin' | 'moderator' | 'staff';

export type ModuleId =
  | 'dashboard'
  | 'toka'
  | 'kachi'
  | 'customer'
  | 'chalan'
  | 'kotiyan'
  | 'dag_somosti'
  | 'baki'
  | 'cash'
  | 'restore';

export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'delete'
  | 'print'
  | 'restore'
  | 'manage';

export interface ModulePermissions {
  view: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
  print: boolean;
  restore: boolean;
  manage: boolean;
}

export type RolePermissionMatrix = Record<ModuleId, ModulePermissions>;

export interface StaffScopeConfig {
  canViewAllStaff: boolean;
  allowedStaffNames: string[];
}

export interface PersonalDashboardSummary {
  scope: 'staff_personal' | 'arot_full';
  staffUserId: string | null;
  staffDisplayName: string;
  kachiCount: number;
  entryCount: number;
  totalBira: number;
  totalTaka: number;
  ownedKachiIds: string[];
}

export interface ArotAccount {
  arotId: string;
  code: string;
  bismillahText?: string;
  name: string;
  ownerName: string;
  phone: string;
  address: string;
  founder?: string;
  marka?: string;
  status: 'active' | 'inactive';
  createdAt: string;
  updatedAt: string;
}

export interface ArotUserPublic {
  userId: string;
  arotId: string | null;
  username: string;
  displayName: string;
  mobile: string;
  role: AuthRole;
  status: 'active' | 'inactive';
  permissions: RolePermissionMatrix;
  staffScope: StaffScopeConfig;
  assignedKachiIds: string[];
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export interface AuthSession {
  token: string;
  user: ArotUserPublic;
  arot: ArotAccount | null;
  inspectedArot: ArotAccount | null;
  inspectionReadOnly: boolean;
  expiresAt: string;
}

export interface SecurityAuditLogEntry {
  id: string;
  timestamp: string;
  actorUserId: string;
  actorUsername: string;
  actorName: string;
  actorRole: AuthRole;
  targetArotId: string | null;
  action:
    | 'LOGIN_SUCCESS'
    | 'LOGIN_FAILED'
    | 'LOGOUT'
    | 'BOOTSTRAP_SETUP'
    | 'CREATE_AROT'
    | 'UPDATE_AROT'
    | 'UPDATE_AROT_STATUS'
    | 'SUPER_ADMIN_ENTER_AROT'
    | 'SUPER_ADMIN_CHANGE_MODE'
    | 'SUPER_ADMIN_EXIT_AROT'
    | 'CREATE_USER'
    | 'UPDATE_USER'
    | 'UPDATE_USER_STATUS'
    | 'UPDATE_USER_PERMISSIONS'
    | 'RESET_USER_PASSWORD'
    | 'CHANGE_OWN_PASSWORD'
    | 'UNAUTHORIZED_ACCESS_ATTEMPT';
  summary: string;
  details?: Record<string, unknown>;
}

export interface ModuleDefinition {
  id: ModuleId;
  label: string;
  description: string;
  relevantActions: PermissionAction[];
}

export interface ActionDefinition {
  id: PermissionAction;
  label: string;
  shortLabel: string;
}

export const ALL_MODULE_IDS: ModuleId[] = [
  'toka',
  'kachi',
  'customer',
  'chalan',
  'kotiyan',
  'dag_somosti',
  'baki',
  'cash',
  'restore',
  'dashboard',
];

export const ALL_PERMISSION_ACTIONS: PermissionAction[] = [
  'view',
  'create',
  'edit',
  'delete',
  'print',
  'restore',
  'manage',
];

export const ACTION_DEFINITIONS: ActionDefinition[] = [
  { id: 'view', label: 'হিসাব দেখা (View)', shortLabel: 'View' },
  { id: 'create', label: 'নতুন তৈরি (Create)', shortLabel: 'Create' },
  { id: 'edit', label: 'সম্পাদনা (Edit)', shortLabel: 'Edit' },
  { id: 'delete', label: 'মুছে ফেলা (Delete)', shortLabel: 'Delete' },
  { id: 'print', label: 'প্রিন্ট (Print)', shortLabel: 'Print' },
  { id: 'restore', label: 'পুনরুদ্ধার (Restore)', shortLabel: 'Restore' },
  { id: 'manage', label: 'ব্যবস্থাপনা (Manage)', shortLabel: 'Manage' },
];

export const MODULE_DEFINITIONS: ModuleDefinition[] = [
  {
    id: 'toka',
    label: '১. দৈনিক টোকা (Toka Hisab)',
    description: 'দৈনিক পানের টোকা এন্ট্রি, সারি ও দর হিসাব',
    relevantActions: ['view', 'create', 'edit', 'delete', 'print', 'manage'],
  },
  {
    id: 'kachi',
    label: '২. কাঁচি ব্যবস্থাপনা (Kachi Management)',
    description: 'নতুন কাঁচি তৈরি, নাম পরিবর্তন, স্টাফ বরাদ্দ ও বাতিল',
    relevantActions: ['view', 'create', 'edit', 'delete', 'manage'],
  },
  {
    id: 'customer',
    label: '৩. পাইকার ব্যবস্থাপনা (Customer Management)',
    description: 'পাইকার তালিকা, নতুন পাইকার, সম্পাদনা ও ইমপোর্ট',
    relevantActions: ['view', 'create', 'edit', 'delete', 'manage'],
  },
  {
    id: 'chalan',
    label: '৪. চালান (Chalan)',
    description: 'মহাজন চালান তৈরি, কর্তন, সম্পাদনা ও প্রিন্ট',
    relevantActions: ['view', 'create', 'edit', 'delete', 'print', 'manage'],
  },
  {
    id: 'kotiyan',
    label: '৫. খতিয়ান (Kotiyan)',
    description: 'চূড়ান্ত খতিয়ান দর্শন, সম্পাদনা, ফাইনাল, প্রিন্ট ও বাকিতে ট্রান্সফার',
    relevantActions: ['view', 'edit', 'print', 'manage'],
  },
  {
    id: 'dag_somosti',
    label: '৬. পানের দাগ সমষ্টি (Dag Somosti)',
    description: 'পাইকারভিত্তিক পানের দাগ সমষ্টি ও ক্যাশ মেমো প্রিন্ট',
    relevantActions: ['view', 'print'],
  },
  {
    id: 'baki',
    label: '৭. বাকি হিসাব (Baki Hisab)',
    description: 'পাইকারের বাকি লেজার, বকেয়া, জমা ও স্টেটমেন্ট প্রিন্ট',
    relevantActions: ['view', 'create', 'edit', 'delete', 'print', 'manage'],
  },
  {
    id: 'cash',
    label: '৮. ক্যাশ খাতা (Cash Khata)',
    description: 'দৈনিক নগদ জমা, খরচ, হাওলাত ও চালান পেমেন্ট',
    relevantActions: ['view', 'create', 'edit', 'delete', 'manage'],
  },
  {
    id: 'restore',
    label: '৯. পুনরুদ্ধার ও ব্যাকআপ (Restore)',
    description: 'মুছে ফেলা হিসাব পুনরুদ্ধার, স্থায়ী মুছা ও ডেটা ব্যাকআপ',
    relevantActions: ['view', 'delete', 'restore', 'manage'],
  },
  {
    id: 'dashboard',
    label: '১০. লাইভ ড্যাশবোর্ড (Admin Live Dashboard)',
    description: 'স্টাফ কাজের মনিটরিং ও কাঁচি সমন্বয় ড্যাশবোর্ড',
    relevantActions: ['view', 'manage'],
  },
];

export function emptyModulePermissions(): ModulePermissions {
  return {
    view: false,
    create: false,
    edit: false,
    delete: false,
    print: false,
    restore: false,
    manage: false,
  };
}

export function fullModulePermissions(): ModulePermissions {
  return {
    view: true,
    create: true,
    edit: true,
    delete: true,
    print: true,
    restore: true,
    manage: true,
  };
}

export function createEmptyPermissionMatrix(): RolePermissionMatrix {
  return {
    dashboard: emptyModulePermissions(),
    toka: emptyModulePermissions(),
    kachi: emptyModulePermissions(),
    customer: emptyModulePermissions(),
    chalan: emptyModulePermissions(),
    kotiyan: emptyModulePermissions(),
    dag_somosti: emptyModulePermissions(),
    baki: emptyModulePermissions(),
    cash: emptyModulePermissions(),
    restore: emptyModulePermissions(),
  };
}

export function createFullPermissionMatrix(): RolePermissionMatrix {
  return {
    dashboard: fullModulePermissions(),
    toka: fullModulePermissions(),
    kachi: fullModulePermissions(),
    customer: fullModulePermissions(),
    chalan: fullModulePermissions(),
    kotiyan: fullModulePermissions(),
    dag_somosti: fullModulePermissions(),
    baki: fullModulePermissions(),
    cash: fullModulePermissions(),
    restore: fullModulePermissions(),
  };
}

export function createDefaultStaffPermissionMatrix(): RolePermissionMatrix {
  const m = createEmptyPermissionMatrix();
  m.dashboard = { view: true, create: false, edit: false, delete: false, print: false, restore: false, manage: false };
  m.toka = { view: true, create: true, edit: true, delete: false, print: true, restore: false, manage: false };
  m.kachi = { view: true, create: true, edit: true, delete: false, print: false, restore: false, manage: false };
  m.customer = { view: true, create: false, edit: false, delete: false, print: false, restore: false, manage: false };
  m.chalan = { view: true, create: true, edit: true, delete: false, print: true, restore: false, manage: false };
  m.kotiyan = { view: true, create: false, edit: false, delete: false, print: true, restore: false, manage: false };
  m.dag_somosti = { view: true, create: false, edit: false, delete: false, print: true, restore: false, manage: false };
  return m;
}

export function createDefaultModeratorPermissionMatrix(): RolePermissionMatrix {
  const m = createEmptyPermissionMatrix();
  m.dashboard = { view: true, create: false, edit: false, delete: false, print: false, restore: false, manage: false };
  m.toka = { view: true, create: true, edit: true, delete: false, print: true, restore: false, manage: true };
  m.kachi = { view: true, create: true, edit: true, delete: false, print: false, restore: false, manage: true };
  m.customer = { view: true, create: true, edit: true, delete: false, print: false, restore: false, manage: false };
  m.chalan = { view: true, create: true, edit: true, delete: false, print: true, restore: false, manage: false };
  m.kotiyan = { view: true, create: false, edit: false, delete: false, print: true, restore: false, manage: false };
  m.dag_somosti = { view: true, create: false, edit: false, delete: false, print: true, restore: false, manage: false };
  m.baki = { view: true, create: true, edit: false, delete: false, print: true, restore: false, manage: false };
  m.cash = { view: true, create: true, edit: false, delete: false, print: false, restore: false, manage: false };
  return m;
}

export type PermissionPresetId =
  | 'toka_only'
  | 'toka_chalan'
  | 'kotiyan_only'
  | 'baki_cash'
  | 'moderator_standard'
  | 'clear_all';

export function createPresetPermissionMatrix(preset: PermissionPresetId): RolePermissionMatrix {
  const m = createEmptyPermissionMatrix();
  if (preset === 'clear_all') return m;

  if (preset === 'toka_only') {
    m.toka = { view: true, create: true, edit: true, delete: false, print: true, restore: false, manage: false };
    m.kachi = { view: true, create: true, edit: false, delete: false, print: false, restore: false, manage: false };
    m.customer = { view: true, create: false, edit: false, delete: false, print: false, restore: false, manage: false };
    return m;
  }

  if (preset === 'toka_chalan') {
    m.toka = { view: true, create: true, edit: true, delete: false, print: true, restore: false, manage: false };
    m.kachi = { view: true, create: true, edit: true, delete: false, print: false, restore: false, manage: false };
    m.customer = { view: true, create: false, edit: false, delete: false, print: false, restore: false, manage: false };
    m.chalan = { view: true, create: true, edit: true, delete: false, print: true, restore: false, manage: false };
    return m;
  }

  if (preset === 'kotiyan_only') {
    m.kotiyan = { view: true, create: false, edit: false, delete: false, print: true, restore: false, manage: false };
    m.dag_somosti = { view: true, create: false, edit: false, delete: false, print: true, restore: false, manage: false };
    return m;
  }

  if (preset === 'baki_cash') {
    m.baki = { view: true, create: true, edit: true, delete: false, print: true, restore: false, manage: false };
    m.cash = { view: true, create: true, edit: true, delete: false, print: false, restore: false, manage: false };
    m.customer = { view: true, create: false, edit: false, delete: false, print: false, restore: false, manage: false };
    return m;
  }

  if (preset === 'moderator_standard') {
    return createDefaultModeratorPermissionMatrix();
  }

  return m;
}

export function normalizePermissionMatrix(raw?: Partial<RolePermissionMatrix> | null): RolePermissionMatrix {
  const base = createEmptyPermissionMatrix();
  if (!raw || typeof raw !== 'object') return base;
  for (const modId of ALL_MODULE_IDS) {
    const src = (raw as Record<string, Partial<ModulePermissions> | undefined>)[modId];
    if (src && typeof src === 'object') {
      base[modId] = {
        view: Boolean(src.view),
        create: Boolean(src.create),
        edit: Boolean(src.edit),
        delete: Boolean(src.delete),
        print: Boolean(src.print),
        restore: Boolean(src.restore),
        manage: Boolean(src.manage),
      };
    }
  }
  return base;
}

export function sanitizeRolePermissionMatrix(
  role: AuthRole,
  raw?: Partial<RolePermissionMatrix> | null
): RolePermissionMatrix {
  const matrix = normalizePermissionMatrix(raw);
  if (role === 'staff') {
    // Staff can NEVER finalize Kotiyan, send Kotiyan totals to Baki Hisab, or manage Arot-wide Dashboard
    matrix.kotiyan.manage = false;
    matrix.chalan.manage = false;
    matrix.dashboard.create = false;
    matrix.dashboard.edit = false;
    matrix.dashboard.delete = false;
    matrix.dashboard.print = false;
    matrix.dashboard.restore = false;
    matrix.dashboard.manage = false;
  }
  return matrix;
}

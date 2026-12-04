/**
 * Storage & Data Service
 * Centralizes all data operations, state storage, and queries.
 * Keeps storage distinct from UI presentation layers.
 */

import type {
  Customer,
  Kachi,
  KachiRow,
  KachiDag,
  UserRole,
  ViewType,
  CustomerStatusFilter,
  PendingDeleteRowInfo,
  AuditActionType,
  AuditChangedField,
  TokaRowAuditValues,
  TokaAuditRecord,
  ChalanDeductions,
  ChalanRow,
  ChalanPermissionConfig,
  ChalanRecord,
  BusinessProfile,
  ChalanSupplierInfo,
  DueEntry,
  PaymentEntry,
  CustomerDueLedger,
  DueStatusFilter,
  CashKhataReceipt,
  CashKhataExpense,
  CashKhataSummary,
  KotiyanBakiPostingRecord
} from '../../types/index';
import {
  generateCustomerCode,
  formatCustomerCode,
  calculateRowTotal,
  calculateChalanCommission,
  calculateTotalChalanDeductions,
  calculateChalanAfterKorton,
  calculateChalanGrandTotal
} from '../../utils/calculations';
import {
  getFormattedToday,
  bengaliToEnglishDigits,
  englishToBengaliDigits,
  toBengaliNumber,
  parseBengaliOrEnglishNumber,
  toDisplayDate,
  toCanonicalDateKey,
  parseDateStringToDate
} from '../../utils/bengali';
import { indexedDbService, type LocalBackupRecord } from './indexedDbService';
import { syncService } from '../sync/syncService';
import { cloudStateSync } from '../sync/cloudStateSync';
import { saveStatusService } from './saveStatusService';
import { authService } from '../auth/authService';
import type { ModuleId, PermissionAction, PersonalDashboardSummary } from '../../types/auth';

export interface DeletedItem {
  id: string;
  type: 'row' | 'kachi' | 'cash_receipt' | 'cash_expense' | 'due' | 'payment';
  typeName: string;
  parentId?: string;
  parentName?: string;
  title: string;
  detail: string;
  amount?: number;
  quantity?: number | string;
  date: string;
  deletedBy: string;
  deletedAt: string;
}

export const DEFAULT_STAFF_MEMBERS: string[] = [
  'মননা',
  'হাসান',
  'সুমন',
  'আরিফ',
  'কবির',
  'ফারুক',
  'আলমগীর',
  'সোহেল',
  'রাজু',
  'খোকন',
  'বাবুল',
  'সাইফুল',
  'জসিম',
  'শাহীন',
  'কামাল',
  'রশিদ',
  'তারেক',
  'মিলন',
  'ইকবাল',
  'বশির'
];

export function generateUniqueId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

const KACHIS_STORAGE_KEY = 'dainik_toka_kachis_v1';
const CUSTOMERS_STORAGE_KEY = 'dainik_toka_customers_v1';
const SEQ_STORAGE_KEY = 'dainik_toka_customer_seq_v1';
const KOTIYAN_FINALIZED_KEY = 'dainik_toka_kotiyan_finalized_v1';
const AUDIT_LOGS_STORAGE_KEY = 'dainik_toka_audit_logs_v1';
const CHALAN_DEDUCTIONS_KEY = 'dainik_toka_chalan_deductions_v1';
const CHALAN_WORKING_ROWS_KEY = 'dainik_toka_chalan_working_rows_v1';
const CHALAN_NUMBERS_KEY = 'dainik_toka_chalan_numbers_v1';
const CHALAN_SEQ_KEY = 'dainik_toka_chalan_seq_v1';
const CHALAN_SUPPLIER_INFO_KEY = 'dainik_toka_chalan_supplier_info_v1';
const CHALAN_PERMISSIONS_KEY = 'dainik_toka_chalan_permissions_v1';
const DUE_LEDGERS_STORAGE_KEY = 'dainik_toka_due_ledgers_v1';
const KOTIYAN_BAKI_POSTINGS_KEY = 'dainik_toka_kotiyan_baki_postings_v1';
const CASH_RECEIPTS_STORAGE_KEY = 'dainik_toka_cash_receipts_v1';
const CASH_EXPENSES_STORAGE_KEY = 'dainik_toka_cash_expenses_v1';

const initialCashReceipts: CashKhataReceipt[] = [
  {
    id: 'cr_1',
    date: '০১ জানুয়ারি ২০২৬',
    customerId: 'cust_1',
    customerCode: '001',
    customerName: 'আব্দুল জলিল',
    amount: 15000,
    description: 'নগদ আদায়',
    status: 'received',
    isTransferredToDue: true,
    transferredAt: '2026-01-01T10:00:00.000Z',
    createdAt: '2026-01-01T09:30:00.000Z',
    recordedBy: 'হাজী মোহাম্মদ হারুন সওদাগর'
  },
  {
    id: 'cr_2',
    date: '০১ জানুয়ারি ২০২৬',
    customerId: 'cust_2',
    customerCode: '002',
    customerName: 'মোবারক হোসেন',
    amount: 12000,
    description: 'ব্যাংক / ক্যাশ জমা',
    status: 'received',
    isTransferredToDue: true,
    transferredAt: '2026-01-01T10:00:00.000Z',
    createdAt: '2026-01-01T09:40:00.000Z',
    recordedBy: 'মননা'
  },
  {
    id: 'cr_3',
    date: getFormattedToday(),
    customerId: 'cust_3',
    customerCode: '003',
    customerName: 'রফিকুল ইসলাম',
    amount: 8500,
    description: 'আজকের নগদ আদায়',
    status: 'received',
    isTransferredToDue: false,
    createdAt: new Date().toISOString(),
    recordedBy: 'মননা'
  },
  {
    id: 'cr_4',
    date: getFormattedToday(),
    customerId: 'cust_4',
    customerCode: '004',
    customerName: 'আলমগীর কবির',
    amount: 6000,
    description: 'আংশিক জমা চেক/নগদ',
    status: 'pending',
    isTransferredToDue: false,
    createdAt: new Date().toISOString(),
    recordedBy: 'মননা'
  }
];

const initialCashExpenses: CashKhataExpense[] = [
  {
    id: 'ce_1',
    date: getFormattedToday(),
    category: 'নাস্তা ও চা',
    description: 'আড়তের সকালের নাস্তা ও চা',
    amount: 350,
    recordedBy: 'মননা',
    createdAt: new Date().toISOString()
  },
  {
    id: 'ce_2',
    date: getFormattedToday(),
    category: 'কুলি ও লেবার',
    description: 'পান লোড-আনলোড কুলি খরচ',
    amount: 1200,
    recordedBy: 'মননা',
    createdAt: new Date().toISOString()
  }
];

/** Signature of a record ignoring volatile fields (dates, computed totals) — used to spot untouched demo data. */
const SAMPLE_VOLATILE_FIELDS = new Set(['date', 'createdAt', 'updatedAt', 'total', 'isCollapsed', 'syncPending', 'syncedToCloud', 'kachiId', 'arotId', 'status', 'version', 'idempotencyKey']);
/** Content fingerprint used to recognise the built-in demo records (ignores fields the app fills in on load). */
function sampleSignature(value: unknown): string {
  return JSON.stringify(value, (k, v) =>
    SAMPLE_VOLATILE_FIELDS.has(k) || (Array.isArray(v) && v.length === 0 && k !== '') ? undefined : v
  );
}

export function getSafeStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof localStorage !== 'undefined') {
      return localStorage;
    }
  } catch (e) {
    return null;
  }
  return null;
}

export function getRowChangedFields(
  prev: TokaRowAuditValues | null,
  next: TokaRowAuditValues | null
): AuditChangedField[] {
  if (!prev || !next) return [];
  const changed: AuditChangedField[] = [];
  const prevCust = (prev.customer ?? '').trim();
  const nextCust = (next.customer ?? '').trim();
  if (prevCust !== nextCust) {
    changed.push('customer');
  }
  const prevQty =
    prev.quantity === '' || prev.quantity === undefined || prev.quantity === null
      ? ''
      : Number(prev.quantity);
  const nextQty =
    next.quantity === '' || next.quantity === undefined || next.quantity === null
      ? ''
      : Number(next.quantity);
  if (prevQty !== nextQty) {
    changed.push('পরিমাণ');
  }
  const prevRate =
    prev.rate === '' || prev.rate === undefined || prev.rate === null
      ? ''
      : Number(prev.rate);
  const nextRate =
    next.rate === '' || next.rate === undefined || next.rate === null
      ? ''
      : Number(next.rate);
  if (prevRate !== nextRate) {
    changed.push('দর');
  }
  const prevTotal = Number(prev.total || 0);
  const nextTotal = Number(next.total || 0);
  if (prevTotal !== nextTotal) {
    changed.push('মোট');
  }
  return changed;
}

export function getRowChangedFieldsEnglish(
  bengaliFields: AuditChangedField[]
): ('customer' | 'quantity' | 'rate' | 'total')[] {
  const map: Record<AuditChangedField, 'customer' | 'quantity' | 'rate' | 'total'> = {
    customer: 'customer',
    'পরিমাণ': 'quantity',
    'দর': 'rate',
    'মোট': 'total',
  };
  return bengaliFields.map((f) => map[f]);
}

// Initial Customer Data
const initialCustomers: Customer[] = [
  {
    customerId: 'cust_1',
    customerCode: '001',
    name: 'আব্দুল জলিল',
    address: 'কাওরান বাজার',
    mobile: '01711234567',
    status: 'active',
    createdAt: '০১ জানুয়ারি ২০২৬',
  },
  {
    customerId: 'cust_2',
    customerCode: '002',
    name: 'মোবারক হোসেন',
    address: 'যাত্রাবাড়ী',
    mobile: '01812345678',
    status: 'active',
    createdAt: '০১ জানুয়ারি ২০২৬',
  },
  {
    customerId: 'cust_3',
    customerCode: '003',
    name: 'রফিকুল ইসলাম',
    address: 'শ্যামবাজার',
    mobile: '01913456789',
    status: 'active',
    createdAt: '০১ জানুয়ারি ২০২৬',
  },
  {
    customerId: 'cust_4',
    customerCode: '004',
    name: 'আলমগীর কবির',
    address: 'বাদামতলী',
    mobile: '01614567890',
    status: 'active',
    createdAt: '০১ জানুয়ারি ২০২৬',
  },
  {
    customerId: 'cust_5',
    customerCode: '005',
    name: 'হানিফ মিয়া',
    address: 'নিউমার্কেট',
    mobile: '01715678901',
    status: 'active',
    createdAt: '০১ জানুয়ারি ২০২৬',
  },
  {
    customerId: 'cust_6',
    customerCode: '006',
    name: 'সাইফুল আলম',
    address: 'মিরপুর-১',
    mobile: '01516789012',
    status: 'active',
    createdAt: '০১ জানুয়ারি ২০২৬',
  },
];

// Initial Kachi State
const initialKachis: Kachi[] = [
  {
    id: 'kachi_1',
    kachiId: 'kachi_1',
    name: 'কাঁচি-১ (মেসার্স করিম ব্রাদার্স)',
    date: getFormattedToday(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    arotId: 'arot_1',
    assignedStaffName: 'মননা',
    assignedStaffId: 'staff_মননা',
    version: 1,
    bechal: '',
    rows: [
      { id: 'r_1_1', entryId: 'r_1_1', kachiId: 'kachi_1', arotId: 'arot_1', staffId: 'মননা', version: 1, customerId: 'cust_1', customer: 'আব্দুল জলিল', quantity: 50, rate: 120, recordedBy: 'মননা' },
      { id: 'r_1_2', entryId: 'r_1_2', kachiId: 'kachi_1', arotId: 'arot_1', staffId: 'মননা', version: 1, customerId: 'cust_2', customer: 'মোবারক হোসেন', quantity: 25, rate: 130, recordedBy: 'মননা' },
    ],
  },
  {
    id: 'kachi_2',
    kachiId: 'kachi_2',
    name: 'কাঁচি-২ (মেসার্স রহমান ট্রেডার্স)',
    date: getFormattedToday(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    arotId: 'arot_1',
    assignedStaffName: 'হাসান',
    assignedStaffId: 'staff_হাসান',
    version: 1,
    bechal: '',
    rows: [
      { id: 'r_2_1', entryId: 'r_2_1', kachiId: 'kachi_2', arotId: 'arot_1', staffId: 'হাসান', version: 1, customerId: 'cust_3', customer: 'রফিকুল ইসলাম', quantity: 40, rate: 115, recordedBy: 'হাসান' },
      { id: 'r_2_2', entryId: 'r_2_2', kachiId: 'kachi_2', arotId: 'arot_1', staffId: 'হাসান', version: 1, customerId: 'cust_4', customer: 'আলমগীর কবির', quantity: 30, rate: 125, recordedBy: 'হাসান' },
    ],
  },
];

// Initial Due Ledger State
const initialDueLedgers: Record<string, CustomerDueLedger> = {
  cust_1: {
    customerId: 'cust_1',
    dueEntries: [
      { id: 'due_init_1_1', customerId: 'cust_1', serial: 1, date: '১৯ অক্টোবর ২০২৬', amount: 9500, description: 'পূর্বের বকেয়া জের', createdAt: '2026-10-19T10:00:00Z' },
      { id: 'due_init_1_2', customerId: 'cust_1', serial: 2, date: '২১ অক্টোবর ২০২৬', amount: 6000, description: 'দৈনিক খতিয়ান - ২১ অক্টোবর ২০২৬', kotiyanRef: 'kotiyan_2026-10-21_cust_1', createdAt: '2026-10-21T18:00:00Z' }
    ],
    paymentEntries: [
      { id: 'pay_init_1_1', customerId: 'cust_1', serial: 1, date: '২২ অক্টোবর ২০২৬', amount: 5000, description: 'নগদ জমা / ক্যাশ আদায়', createdAt: '2026-10-22T10:30:00Z' }
    ]
  },
  cust_2: {
    customerId: 'cust_2',
    dueEntries: [
      { id: 'due_init_2_1', customerId: 'cust_2', serial: 1, date: '২০ অক্টোবর ২০২৬', amount: 7200, description: 'দৈনিক খতিয়ান - ২০ অক্টোবর ২০২৬', kotiyanRef: 'kotiyan_2026-10-20_cust_2', createdAt: '2026-10-20T17:00:00Z' }
    ],
    paymentEntries: [
      { id: 'pay_init_2_1', customerId: 'cust_2', serial: 1, date: '২১ অক্টোবর ২০২৬', amount: 7200, description: 'সম্পূর্ণ পরিশোধ (ক্লিয়ার)', createdAt: '2026-10-21T14:00:00Z' }
    ]
  },
  cust_3: {
    customerId: 'cust_3',
    dueEntries: [
      { id: 'due_init_3_1', customerId: 'cust_3', serial: 1, date: '২১ অক্টোবর ২০২৬', amount: 12500, description: 'চালান ও খতিয়ান জের', createdAt: '2026-10-21T16:00:00Z' }
    ],
    paymentEntries: [
      { id: 'pay_init_3_1', customerId: 'cust_3', serial: 1, date: '২২ অক্টোবর ২০২৬', amount: 4500, description: 'আংশিক নগদ জমা', createdAt: '2026-10-22T09:30:00Z' }
    ]
  },
  cust_4: {
    customerId: 'cust_4',
    dueEntries: [
      { id: 'due_init_4_1', customerId: 'cust_4', serial: 1, date: '২২ অক্টোবর ২০২৬', amount: 8400, description: 'দৈনিক খতিয়ান - ২২ অক্টোবর ২০২৬', kotiyanRef: 'kotiyan_2026-10-22_cust_4', createdAt: '2026-10-22T14:00:00Z' }
    ],
    paymentEntries: []
  }
};

export class StorageService {
  private activeArotId: string = 'arot_1';
  private activeArotProfileOverride: BusinessProfile | null = null;
  private customers: Customer[] = [...initialCustomers];
  private kachis: Kachi[] = JSON.parse(JSON.stringify(initialKachis));
  private nextCustomerCodeSeq = 7;
  private currentView: ViewType = 'toka';
  private currentUserRole: UserRole = 'super_admin';
  private currentUserName: string = 'হাজী মোহাম্মদ হারুন সওদাগর';
  private selectedChalanKachiId = 'kachi_1';
  private assignedEmployeeKachiId = 'kachi_1';
  private isKotiyanFinalized = false;
  private customerSearchQuery = '';
  private customerStatusFilter: CustomerStatusFilter = 'all';
  private currentViewingCustomerId: string | null = null;
  private pendingDeleteKachiId: string | null = null;
  private pendingDeleteRowInfo: PendingDeleteRowInfo | null = null;
  private auditLogs: TokaAuditRecord[] = [];
  private lastAuditedRowSnapshots: Map<string, TokaRowAuditValues> = new Map();
  private chalanDeductionsMap: Record<string, ChalanDeductions> = {};
  private chalanSupplierInfoMap: Record<string, ChalanSupplierInfo> = {};
  private chalanWorkingRowsMap: Record<string, ChalanRow[]> = {};
  private chalanNumbersMap: Record<string, string> = {};
  private nextChalanSeq = 1001;
  private staffUserName: string = 'মননা';
  private dueLedgersMap: Record<string, CustomerDueLedger> = JSON.parse(JSON.stringify(initialDueLedgers));
  private kotiyanBakiPostings: KotiyanBakiPostingRecord[] = [];
  private kotiyanTransferInFlightKeys = new Set<string>();
  private dueSummaryCache = new Map<string, { totalDue: number; totalPaid: number; balance: number; status: 'unpaid' | 'partial' | 'cleared' }>();
  private selectedBakiCustomerId: string | null = null;
  private bakiStatusFilter: DueStatusFilter = 'all';
  private bakiSearchQuery: string = '';
  private cashReceipts: CashKhataReceipt[] = JSON.parse(JSON.stringify(initialCashReceipts));
  private cashExpenses: CashKhataExpense[] = JSON.parse(JSON.stringify(initialCashExpenses));
  private moderatorChalanPermissions: ChalanPermissionConfig = {
    canViewAllStaffChalan: false,
    canCreateChalan: true,
    canEditChalan: true,
    canDeleteChalan: false,
    canPrintChalan: true,
  };

  private dirtyKachiIds = new Set<string>();
  private dirtyRowIds = new Set<string>();
  private dirtyWholeKachiAuditIds = new Set<string>();
  private auditedRowIdsByKachi = new Map<string, Set<string>>();
  private dirtyAuditLogs: TokaAuditRecord[] = [];
  private kachiRevisionSnapshots = new Map<string, string>();
  private kachiWriteQueue: Promise<void> = Promise.resolve();
  private metaWriteQueue: Promise<void> = Promise.resolve();
  private auditWriteQueue: Promise<void> = Promise.resolve();
  private auditFlushScheduled = false;
  private pendingKachiSavePromise: Promise<void> | null = null;
  private pendingKachiFlushCallbacks: Array<{ resolve: () => void; reject: (err: unknown) => void }> = [];
  private kachiFlushScheduled = false;
  private localStorageKachiLimitReached = false;
  private localStorageAuditLimitReached = false;
  private localStorageCustomerLimitReached = false;
  private isHydratedFromIdb = false;
  private dagSourceVersion = 1;
  private kachiDataVersion = 1;
  private customerDataVersion = 1;
  private dueDataVersion = 1;
  private cashDataVersion = 1;
  private chalanDataVersion = 1;

  // O(1) auto-invalidated lookup indexes
  private indexedCustomersRef: Customer[] | null = null;
  private indexedCustomersLen = -1;
  private indexedCustomerVer = -1;
  private customerByIdMap = new Map<string, Customer>();
  private activeCustByExactCodeMap = new Map<string, Customer[]>();
  private activeCustByNumCodeMap = new Map<number, Customer[]>();
  private activeCustByNormNameMap = new Map<string, Customer>();
  private allCustByNormNameMap = new Map<string, Customer>();
  private custCodeMetaMap = new WeakMap<Customer, { orig: string; eng: string; strippedEng: string; bengali: string; isNum: boolean; num: number }>();
  private custTokaSearchMetaMap = new WeakMap<Customer, { nameLower: string; addrLower: string; mobileClean: string }>();
  private activeCustomersCache: Customer[] = [];
  private activeCustomersCacheRef: Customer[] | null = null;
  private activeCustomersCacheLen = -1;
  private activeCustomersCacheVer = -1;

  private indexedKachisRef: Kachi[] | null = null;
  private indexedKachisLen = -1;
  private indexedKachiVer = -1;
  private kachiByIdMap = new Map<string, Kachi>();

  // Memoized derived read caches
  private overallDueSummaryCache: {
    key: string;
    value: {
      totalDue: number;
      totalPaid: number;
      totalBalance: number;
      totalWholesalersWithDue: number;
      unpaidCount: number;
      partialCount: number;
      clearedCount: number;
    };
  } | null = null;
  private summaryCache = new Map<string, PersonalDashboardSummary>();
  private summaryCacheVer = -1;
  private chalanRecordsCache = new Map<string, ChalanRecord[]>();
  private chalanRecordsCacheVer = -1;
  private chalanMetaFlushTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingChalanMetaFlags = {
    deductions: false,
    supplierInfo: false,
    workingRows: false,
    numbers: false,
  };

  private fastClone<T>(val: T): T {
    if (typeof structuredClone === 'function') {
      try {
        return structuredClone(val);
      } catch {
        // fallback below
      }
    }
    return JSON.parse(JSON.stringify(val));
  }

  public getDagSourceVersion(): number {
    return this.dagSourceVersion;
  }

  public bumpDagSourceVersion(): void {
    this.dagSourceVersion += 1;
    this.kachiDataVersion += 1;
    this.chalanDataVersion += 1;
    this.summaryCache.clear();
    this.chalanRecordsCache.clear();
  }

  public getKachiDataVersion(): number {
    return this.kachiDataVersion;
  }

  public getCustomerDataVersion(): number {
    return this.customerDataVersion;
  }

  public getDueDataVersion(): number {
    return this.dueDataVersion;
  }

  public getCashDataVersion(): number {
    return this.cashDataVersion;
  }

  public getChalanDataVersion(): number {
    return this.chalanDataVersion;
  }

  public getActiveScopeSignature(): string {
    const sess = authService.getSession();
    const userPart = sess
      ? `${sess.user.userId}|${sess.user.role}|${sess.user.displayName}`
      : `legacy|${this.currentUserRole}|${this.staffUserName}`;
    return `${this.getActiveArotId()}|${userPart}|${this.isKotiyanFinalized ? 1 : 0}`;
  }

  constructor() {
    this.loadFromStorage();
    this.ensureConsistency(true);
    this.initAuditedSnapshots();
    this.refreshKachiRevisionSnapshots();
    cloudStateSync.register({
      getSections: () => this.getCloudSections(),
      applyChanges: (changes) => this.applyCloudChanges(changes),
    });
  }

  public getActiveArotId(): string {
    const sess = authService.getSession();
    if (sess) {
      return authService.getActiveArotId();
    }
    return this.activeArotId || 'arot_1';
  }

  private scopedKey(legacyKey: string): string {
    const id = (this.activeArotId || 'arot_1').trim();
    if (!id || id === 'arot_1') {
      return legacyKey;
    }
    return `arot_${id}__${legacyKey}`;
  }

  public canPerformAction(moduleId: ModuleId, action: PermissionAction): boolean {
    const sess = authService.getSession();
    if (sess) {
      if (sess.user.role === 'staff' && moduleId === 'kotiyan' && action === 'manage') {
        return false;
      }
      if (sess.user.role === 'staff' && moduleId === 'dashboard' && action !== 'view') {
        return false;
      }
      return authService.hasPermission(moduleId, action);
    }
    // Headless/unit test mode fallback (no active auth session)
    if (action === 'delete' || action === 'restore' || action === 'manage') {
      return this.currentUserRole === 'super_admin';
    }
    if (moduleId === 'kotiyan' && action !== 'view' && action !== 'print') {
      return this.currentUserRole === 'super_admin';
    }
    if ((moduleId === 'dashboard' || moduleId === 'restore') && this.currentUserRole !== 'super_admin') {
      return false;
    }
    return true;
  }

  public canUseKotiyanToBaki(): boolean {
    if (authService.isAuthenticated()) {
      return authService.canUseKotiyanToBaki();
    }
    return this.currentUserRole === 'super_admin';
  }

  public canAccessKachiForCurrentUser(kachi: Kachi | undefined | null): boolean {
    if (!kachi) return false;
    if (!authService.isAuthenticated()) return true;
    const user = authService.getCurrentUser();
    if (!user) return false;
    if (user.role === 'platform_super_admin' || user.role === 'arot_admin') return true;
    if (user.role === 'moderator' && user.staffScope?.canViewAllStaff) return true;
    if (authService.canAccessOwnedRecord(kachi)) return true;
    return (kachi.rows || []).some((r) => !r.isVoided && authService.canAccessOwnedRecord(r));
  }

  public canAccessRowForCurrentUser(row: KachiRow | undefined | null, parentKachi?: Kachi | null): boolean {
    if (!row) return false;
    if (!authService.isAuthenticated()) return true;
    return authService.canAccessOwnedRecord(row, parentKachi);
  }

  private computeSummaryForCurrentUser(
    requiredModule: 'toka' | 'dashboard',
    dateFilter?: string | { fromDate?: string; toDate?: string },
    staffNameFilter?: string
  ): PersonalDashboardSummary {
    const scopeSig = this.getActiveScopeSignature();
    const dateKey = !dateFilter
      ? 'ALL'
      : typeof dateFilter === 'string'
      ? `S:${dateFilter}`
      : `R:${dateFilter.fromDate || ''}:${dateFilter.toDate || ''}`;
    const cacheKey = `${requiredModule}|${dateKey}|${(staffNameFilter || '').trim()}|${scopeSig}|${this.kachis.length}`;
    if (this.summaryCacheVer === this.kachiDataVersion) {
      const hit = this.summaryCache.get(cacheKey);
      if (hit) return hit;
    } else {
      this.summaryCache.clear();
      this.summaryCacheVer = this.kachiDataVersion;
    }

    const sess = authService.getSession();
    const user = sess?.user || null;
    const isAuth = Boolean(sess && user);
    const isStaff = Boolean(isAuth && user && user.role === 'staff');
    const isRestrictedScope = Boolean(
      isAuth &&
        user &&
        (user.role === 'staff' || (user.role === 'moderator' && !user.staffScope?.canViewAllStaff))
    );

    if (isAuth && !this.canPerformAction(requiredModule, 'view')) {
      const emptyRes: PersonalDashboardSummary = {
        scope: isStaff ? 'staff_personal' : 'arot_full',
        staffUserId: user?.userId || null,
        staffDisplayName: user?.displayName || '',
        kachiCount: 0,
        entryCount: 0,
        totalBira: 0,
        totalTaka: 0,
        ownedKachiIds: [],
      };
      this.summaryCache.set(cacheKey, emptyRes);
      return emptyRes;
    }

    const activeArotId = this.getActiveArotId();
    let allKachis = this.getKachis(dateFilter);
    if (staffNameFilter && staffNameFilter.trim() && staffNameFilter !== 'all') {
      const targetStaff = staffNameFilter.trim();
      allKachis = allKachis.filter((k) => (k.assignedStaffName || '').trim() === targetStaff);
    }
    const seenKachiIds = new Set<string>();
    const seenRowIds = new Set<string>();
    const ownedKachiIds: string[] = [];

    let entryCount = 0;
    let totalBira = 0;
    let totalTaka = 0;

    for (const kachi of allKachis) {
      if (!kachi || kachi.isVoided || !kachi.id) continue;
      if (seenKachiIds.has(kachi.id)) continue;
      if (kachi.arotId && activeArotId && kachi.arotId !== activeArotId) continue;

      if (isAuth && !this.canAccessKachiForCurrentUser(kachi)) {
        continue;
      }

      seenKachiIds.add(kachi.id);

      const directlyOwnsKachi = !isRestrictedScope || authService.canAccessOwnedRecord(kachi);
      let matchedRowsInKachi = 0;

      for (const row of kachi.rows || []) {
        if (!row || row.isVoided || !row.id) continue;
        if (seenRowIds.has(row.id)) continue;
        if (isRestrictedScope && !this.canAccessRowForCurrentUser(row, kachi)) {
          continue;
        }
        seenRowIds.add(row.id);
        matchedRowsInKachi++;
        const qty =
          typeof row.quantity === 'number'
            ? (isNaN(row.quantity) ? 0 : row.quantity)
            : (Number(parseBengaliOrEnglishNumber(row.quantity)) || 0);
        const rate =
          typeof row.rate === 'number'
            ? (isNaN(row.rate) ? 0 : row.rate)
            : (Number(parseBengaliOrEnglishNumber(row.rate)) || 0);
        const computed = calculateRowTotal(qty, rate);
        const rowTotal =
          qty > 0 || rate > 0
            ? computed
            : (row.total !== undefined && row.total !== null && !isNaN(Number(row.total)) ? Number(row.total) : 0);
        totalBira += qty;
        totalTaka += rowTotal;
      }

      if (directlyOwnsKachi || matchedRowsInKachi > 0) {
        ownedKachiIds.push(kachi.id);
        entryCount += matchedRowsInKachi;
      }
    }

    const res: PersonalDashboardSummary = {
      scope: isStaff ? 'staff_personal' : 'arot_full',
      staffUserId: user?.userId || null,
      staffDisplayName: user?.displayName || this.getActiveAuthorName(),
      kachiCount: ownedKachiIds.length,
      entryCount,
      totalBira: Math.round(totalBira * 100) / 100,
      totalTaka: Math.round(totalTaka * 100) / 100,
      ownedKachiIds,
    };
    if (this.summaryCache.size > 24) this.summaryCache.clear();
    this.summaryCache.set(cacheKey, res);
    return res;
  }

  public getDashboardSummaryForCurrentUser(
    dateFilter?: string | { fromDate?: string; toDate?: string }
  ): PersonalDashboardSummary {
    return this.computeSummaryForCurrentUser('dashboard', dateFilter);
  }

  public getTokaSummaryForCurrentUser(
    dateFilter?: string | { fromDate?: string; toDate?: string },
    staffNameFilter?: string
  ): PersonalDashboardSummary {
    return this.computeSummaryForCurrentUser('toka', dateFilter, staffNameFilter);
  }

  public async switchArotWorkspace(
    arotId: string,
    profile?: Partial<BusinessProfile> | null
  ): Promise<void> {
    const targetId = (arotId || '').trim() || 'arot_1';

    // Flush current workspace only if not in read-only inspection
    if (!authService.isReadOnlyInspection()) {
      try {
        await this.waitForAllPendingSaves();
      } catch {
        // ignore flush error before switch
      }
    }

    this.activeArotId = targetId;
    if (profile) {
      this.activeArotProfileOverride = {
        bismillahText: profile.bismillahText || '',
        aratName: profile.aratName || '',
        ownerName: profile.ownerName || '',
        phone: profile.phone || '',
        address: profile.address || '',
        founder: profile.founder || '',
        marka: profile.marka || '',
      };
    } else if (targetId === 'arot_1') {
      this.activeArotProfileOverride = null;
    }

    if (this.debouncedSaveTimer) {
      clearTimeout(this.debouncedSaveTimer);
      this.debouncedSaveTimer = null;
    }
    this.dirtyKachiIds.clear();
    this.dirtyRowIds.clear();
    this.dirtyWholeKachiAuditIds.clear();
    this.auditedRowIdsByKachi.clear();
    this.dirtyAuditLogs = [];
    this.kachiRevisionSnapshots.clear();
    this.dueSummaryCache.clear();
    this.overallDueSummaryCache = null;
    this.summaryCache.clear();
    this.chalanRecordsCache.clear();
    this.customerDataVersion += 1;
    this.dueDataVersion += 1;
    this.cashDataVersion += 1;
    this.chalanDataVersion += 1;
    this.kachiDataVersion += 1;
    this.localStorageKachiLimitReached = false;
    this.localStorageAuditLimitReached = false;
    this.localStorageCustomerLimitReached = false;
    this.isHydratedFromIdb = false;
    this.isIndexedDbChecked = false;
    this.selectedBakiCustomerId = null;
    this.currentViewingCustomerId = null;
    this.pendingDeleteKachiId = null;
    this.pendingDeleteRowInfo = null;

    this.dueLedgersMap = targetId === 'arot_1' ? JSON.parse(JSON.stringify(initialDueLedgers)) : {};
    this.kotiyanBakiPostings = [];
    this.kotiyanTransferInFlightKeys.clear();
    if (targetId === 'arot_1') {
      this.cashReceipts = JSON.parse(JSON.stringify(initialCashReceipts));
      this.cashExpenses = JSON.parse(JSON.stringify(initialCashExpenses));
      this.selectedChalanKachiId = 'kachi_1';
      this.assignedEmployeeKachiId = 'kachi_1';
    } else {
      // Strictly isolated clean workspace for new Arots (never leak arot_1 sample data)
      this.customers = [];
      this.kachis = [];
      this.nextCustomerCodeSeq = 1;
      this.dueLedgersMap = {};
      this.cashReceipts = [];
      this.cashExpenses = [];
      this.selectedChalanKachiId = '';
      this.assignedEmployeeKachiId = '';
    }

    this.auditLogs = [];
    this.chalanDeductionsMap = {};
    this.chalanSupplierInfoMap = {};
    this.chalanWorkingRowsMap = {};
    this.chalanNumbersMap = {};
    this.nextChalanSeq = 1001;
    this.isKotiyanFinalized = false;

    await indexedDbService.setNamespace(targetId);
    await syncService.switchArotNamespace(targetId);

    this.loadFromStorage();
    await this.restoreFromIndexedDbIfEmpty();
    this.ensureConsistency(true);
    this.initAuditedSnapshots();
    this.refreshKachiRevisionSnapshots();
    this.bumpDagSourceVersion();

    if (targetId !== 'arot_1' && profile && !authService.isReadOnlyInspection()) {
      const storage = getSafeStorage();
      const profileKey = this.scopedKey('dainik_toka_business_profile_v1');
      if (storage && !storage.getItem(profileKey)) {
        this.saveBusinessProfile(profile);
      }
    }
  }

  private getKachiSignature(kachi: Kachi): string {
    return `${kachi.version || 1}|${kachi.updatedAt || ''}|${kachi.rows?.length || 0}|${kachi.name}|${kachi.date || ''}|${kachi.bechal ?? ''}|${kachi.bechalName ?? ''}|${Boolean(kachi.isCollapsed)}|${Boolean(kachi.isVoided)}|${kachi.assignedStaffName || ''}`;
  }

  private refreshKachiRevisionSnapshots(): void {
    this.kachiRevisionSnapshots.clear();
    for (const k of this.kachis) {
      this.kachiRevisionSnapshots.set(k.id, this.getKachiSignature(k));
    }
  }

  public markKachiDirty(kachiId: string, rowId?: string): void {
    if (kachiId) {
      this.dirtyKachiIds.add(kachiId);
      if (!rowId) {
        this.dirtyWholeKachiAuditIds.add(kachiId);
      }
    }
    if (rowId) {
      this.dirtyRowIds.add(rowId);
    }
  }

  public updateRowLiveField(
    kachiId: string,
    rowId: string,
    field: 'quantity' | 'rate',
    value: number | string,
    total: number
  ): void {
    const kachi = this.findKachiById(kachiId);
    if (!kachi) return;
    const row = kachi.rows.find((r) => r.id === rowId);
    if (!row || row.isVoided) return;
    if (!this.canAccessRowForCurrentUser(row, kachi)) return;
    const nowIso = new Date().toISOString();
    const sess = authService.getSession();
    if (sess && !row.createdByUserId) {
      row.createdByUserId = sess.user.userId;
      row.createdBy = sess.user.displayName.trim();
      row.createdByUsername = sess.user.username;
    }
    if (!row.recordedBy || !row.recordedBy.trim()) {
      row.recordedBy = this.getActiveAuthorName();
    }
    row[field] = value;
    row.total = total;
    row.version = (row.version || 1) + 1;
    row.updatedAt = nowIso;
    row.syncPending = true;
    kachi.updatedAt = nowIso;
    kachi.version = (kachi.version || 1) + 1;
    this.kachiDataVersion += 1;
    this.chalanDataVersion += 1;
    this.markKachiDirty(kachiId, rowId);
  }

  public updateRowLiveCustomer(
    kachiId: string,
    rowId: string,
    customer: string,
    customerId: string
  ): void {
    const kachi = this.findKachiById(kachiId);
    if (!kachi) return;
    const row = kachi.rows.find((r) => r.id === rowId);
    if (!row || row.isVoided) return;
    if (!this.canAccessRowForCurrentUser(row, kachi)) return;
    const nowIso = new Date().toISOString();
    const sess = authService.getSession();
    if (sess && !row.createdByUserId) {
      row.createdByUserId = sess.user.userId;
      row.createdBy = sess.user.displayName.trim();
      row.createdByUsername = sess.user.username;
    }
    if (!row.recordedBy || !row.recordedBy.trim()) {
      row.recordedBy = this.getActiveAuthorName();
    }
    row.customer = customer;
    row.customerId = customerId;
    row.version = (row.version || 1) + 1;
    row.updatedAt = nowIso;
    row.syncPending = true;
    kachi.updatedAt = nowIso;
    kachi.version = (kachi.version || 1) + 1;
    this.kachiDataVersion += 1;
    this.chalanDataVersion += 1;
    this.markKachiDirty(kachiId, rowId);
  }

  private initAuditedSnapshots(): void {
    this.lastAuditedRowSnapshots.clear();
    this.auditedRowIdsByKachi.clear();
    this.kachis.forEach((kachi) => {
      if (kachi.isVoided) return;
      const set = new Set<string>();
      kachi.rows.forEach((row) => {
        if (!row.isVoided) {
          this.lastAuditedRowSnapshots.set(row.id, this.createRowSnapshot(row, kachi.id));
          set.add(row.id);
        }
      });
      if (set.size > 0) {
        this.auditedRowIdsByKachi.set(kachi.id, set);
      }
    });
  }

  private isIndexedDbChecked: boolean = false;

  private mergeKachisSafe(localList: Kachi[], idbList: Kachi[]): { merged: Kachi[]; idbHadMoreOrNewer: boolean; localHadMissingInIdb: boolean } {
    const mergedMap = new Map<string, Kachi>();
    const orderIds: string[] = [];
    const idbIds = new Set<string>();
    let idbHadMoreOrNewer = false;
    let localHadMissingInIdb = false;

    for (const k of localList) {
      mergedMap.set(k.id, k);
      orderIds.push(k.id);
    }

    for (const idbK of idbList) {
      idbIds.add(idbK.id);
      const localK = mergedMap.get(idbK.id);
      if (!localK) {
        mergedMap.set(idbK.id, idbK);
        orderIds.push(idbK.id);
        idbHadMoreOrNewer = true;
      } else {
        const idbVer = idbK.version || 1;
        const localVer = localK.version || 1;
        const idbTime = idbK.updatedAt ? Date.parse(idbK.updatedAt) : 0;
        const localTime = localK.updatedAt ? Date.parse(localK.updatedAt) : 0;

        // Reconcile rows from both without losing any entry
        const rowMap = new Map<string, KachiRow>();
        const rowOrder: string[] = [];
        for (const lr of localK.rows || []) {
          rowMap.set(lr.id, lr);
          rowOrder.push(lr.id);
        }
        for (const ir of idbK.rows || []) {
          const lr = rowMap.get(ir.id);
          if (!lr) {
            rowMap.set(ir.id, ir);
            rowOrder.push(ir.id);
            idbHadMoreOrNewer = true;
          } else {
            const irVer = ir.version || 1;
            const lrVer = lr.version || 1;
            const irTime = ir.updatedAt ? Date.parse(ir.updatedAt) : 0;
            const lrTime = lr.updatedAt ? Date.parse(lr.updatedAt) : 0;
            if (irVer > lrVer || (irVer === lrVer && irTime > lrTime)) {
              rowMap.set(ir.id, ir);
              idbHadMoreOrNewer = true;
            }
          }
        }

        const preferIdbHeader = idbVer > localVer || (idbVer === localVer && idbTime > localTime);
        if (preferIdbHeader) {
          idbHadMoreOrNewer = true;
        }
        const baseK = preferIdbHeader ? idbK : localK;
        mergedMap.set(idbK.id, {
          ...baseK,
          rows: rowOrder.map((rid) => rowMap.get(rid)!).filter(Boolean),
        });
      }
    }

    for (const k of localList) {
      if (!idbIds.has(k.id)) {
        localHadMissingInIdb = true;
        break;
      }
    }

    const merged = orderIds.map((id) => mergedMap.get(id)!).filter(Boolean);
    return { merged, idbHadMoreOrNewer, localHadMissingInIdb };
  }

  public async restoreFromIndexedDbIfEmpty(): Promise<boolean> {
    if (this.isHydratedFromIdb) return false;
    const storage = getSafeStorage();
    await indexedDbService.initDB();
    let changedFromIdb = false;

    // 1. Reconcile Customers (never ignore IndexedDB even if LocalStorage exists!)
    try {
      const idbCusts = await indexedDbService.getCustomersBackup();
      const localCustsRaw = storage?.getItem(this.scopedKey(CUSTOMERS_STORAGE_KEY));
      if (idbCusts && Array.isArray(idbCusts) && idbCusts.length > 0) {
        if (!localCustsRaw) {
          this.customers = idbCusts;
          changedFromIdb = true;
        } else {
          const custMap = new Map<string, Customer>();
          this.customers.forEach((c) => custMap.set(c.customerId, c));
          idbCusts.forEach((c) => {
            if (!custMap.has(c.customerId)) {
              custMap.set(c.customerId, c);
              changedFromIdb = true;
            }
          });
          this.customers = Array.from(custMap.values());
        }
        this.customers.forEach((c: Customer) => {
          if (c.customerCode) c.customerCode = formatCustomerCode(c.customerCode);
          if (!c.status) c.status = 'active';
        });
        this.tryMirrorToLocalStorage(this.scopedKey(CUSTOMERS_STORAGE_KEY), JSON.stringify(this.customers));
      } else if (this.customers.length > 0) {
        await indexedDbService.saveCustomers(this.customers);
      }
    } catch (err) {
      console.warn('[StorageService] Error reconciling customers from IndexedDB:', err);
    }

    // 2. Reconcile Kachis & Toka Rows (ALWAYS reconcile IndexedDB + LocalStorage so overflowed data never vanishes!)
    try {
      const idbKachis = await indexedDbService.getKachisReconciled();
      const localKachisRaw = storage?.getItem(this.scopedKey(KACHIS_STORAGE_KEY));
      this.isIndexedDbChecked = true;

      if (idbKachis && Array.isArray(idbKachis) && idbKachis.length > 0) {
        if (!localKachisRaw) {
          this.kachis = idbKachis;
          changedFromIdb = true;
        } else {
          const { merged, idbHadMoreOrNewer, localHadMissingInIdb } = this.mergeKachisSafe(this.kachis, idbKachis);
          this.kachis = merged;
          if (idbHadMoreOrNewer) {
            changedFromIdb = true;
          }
          if (localHadMissingInIdb) {
            await indexedDbService.saveKachisBatched(this.kachis, 100);
          }
        }
        this.ensureConsistency(true);
        this.initAuditedSnapshots();
        this.refreshKachiRevisionSnapshots();
        this.tryMirrorKachisToLocalStorage();
      } else if (this.kachis.length > 0) {
        await indexedDbService.saveKachisBatched(this.kachis, 100);
      }
    } catch (e) {
      console.warn('[StorageService] Error reconciling kachis from IndexedDB:', e);
    }

    // 3. Reconcile Audit Logs, Due Ledgers, Cash Khata, Chalan Maps & Seq from IndexedDB
    try {
      const idbLogs = await indexedDbService.getAuditLogs();
      if (idbLogs && idbLogs.length > 0) {
        const logMap = new Map<string, TokaAuditRecord>();
        this.auditLogs.forEach((l) => logMap.set(l.auditId, l));
        idbLogs.forEach((l) => {
          if (!logMap.has(l.auditId)) {
            logMap.set(l.auditId, l);
          }
        });
        this.auditLogs = Array.from(logMap.values()).sort((a, b) =>
          (a.timestamp || '').localeCompare(b.timestamp || '')
        );
      }

      const idbDueLedgers = await indexedDbService.getMetaValue<Record<string, CustomerDueLedger>>('due_ledgers');
      if (idbDueLedgers && typeof idbDueLedgers === 'object') {
        const localDueRaw = storage?.getItem(this.scopedKey(DUE_LEDGERS_STORAGE_KEY));
        if (!localDueRaw || Object.keys(idbDueLedgers).length > Object.keys(this.dueLedgersMap).length) {
          this.dueLedgersMap = idbDueLedgers;
          this.dueSummaryCache.clear();
          changedFromIdb = true;
        } else {
          // Merge individual due & payment entries by ID
          for (const [cid, idbLedger] of Object.entries(idbDueLedgers)) {
            if (!this.dueLedgersMap[cid]) {
              this.dueLedgersMap[cid] = idbLedger;
              changedFromIdb = true;
            } else {
              const localLedger = this.dueLedgersMap[cid];
              const existingDueIds = new Set(localLedger.dueEntries.map((d) => d.id));
              for (const d of idbLedger.dueEntries || []) {
                if (!existingDueIds.has(d.id)) {
                  localLedger.dueEntries.push(d);
                  changedFromIdb = true;
                }
              }
              const existingPayIds = new Set(localLedger.paymentEntries.map((p) => p.id));
              for (const p of idbLedger.paymentEntries || []) {
                if (!existingPayIds.has(p.id)) {
                  localLedger.paymentEntries.push(p);
                  changedFromIdb = true;
                }
              }
            }
          }
          this.dueSummaryCache.clear();
        }
      }

      const idbReceipts = await indexedDbService.getMetaValue<CashKhataReceipt[]>('cash_receipts');
      if (idbReceipts && Array.isArray(idbReceipts) && idbReceipts.length > 0) {
        const rMap = new Map<string, CashKhataReceipt>();
        this.cashReceipts.forEach((r) => rMap.set(r.id, r));
        idbReceipts.forEach((r) => {
          if (!rMap.has(r.id)) {
            rMap.set(r.id, r);
            changedFromIdb = true;
          }
        });
        this.cashReceipts = Array.from(rMap.values());
      }

      const idbExpenses = await indexedDbService.getMetaValue<CashKhataExpense[]>('cash_expenses');
      if (idbExpenses && Array.isArray(idbExpenses) && idbExpenses.length > 0) {
        const eMap = new Map<string, CashKhataExpense>();
        this.cashExpenses.forEach((e) => eMap.set(e.id, e));
        idbExpenses.forEach((e) => {
          if (!eMap.has(e.id)) {
            eMap.set(e.id, e);
            changedFromIdb = true;
          }
        });
        this.cashExpenses = Array.from(eMap.values());
      }

      const idbChalanDeducts = await indexedDbService.getMetaValue<Record<string, ChalanDeductions>>('chalan_deductions');
      if (idbChalanDeducts) {
        this.chalanDeductionsMap = { ...idbChalanDeducts, ...this.chalanDeductionsMap };
      }
      const idbSupplierInfo = await indexedDbService.getMetaValue<Record<string, ChalanSupplierInfo>>('chalan_supplier_info');
      if (idbSupplierInfo) {
        this.chalanSupplierInfoMap = { ...idbSupplierInfo, ...this.chalanSupplierInfoMap };
      }
      const idbChalanRows = await indexedDbService.getMetaValue<Record<string, ChalanRow[]>>('chalan_working_rows');
      if (idbChalanRows) {
        this.chalanWorkingRowsMap = { ...idbChalanRows, ...this.chalanWorkingRowsMap };
      }
      const idbChalanNumbers = await indexedDbService.getMetaValue<Record<string, string>>('chalan_numbers');
      if (idbChalanNumbers) {
        this.chalanNumbersMap = { ...idbChalanNumbers, ...this.chalanNumbersMap };
      }
      const idbChalanSeq = await indexedDbService.getMetaValue<number>('chalan_seq');
      if (typeof idbChalanSeq === 'number' && idbChalanSeq > this.nextChalanSeq) {
        this.nextChalanSeq = idbChalanSeq;
      }
      const idbCustSeq = await indexedDbService.getMetaValue<number>('customer_seq');
      if (typeof idbCustSeq === 'number' && idbCustSeq > this.nextCustomerCodeSeq) {
        this.nextCustomerCodeSeq = idbCustSeq;
      }

      const idbKotiyanPostings = await indexedDbService.getMetaValue<KotiyanBakiPostingRecord[]>('kotiyan_baki_postings');
      if (idbKotiyanPostings && Array.isArray(idbKotiyanPostings) && idbKotiyanPostings.length > 0) {
        const postMap = new Map<string, KotiyanBakiPostingRecord>();
        this.kotiyanBakiPostings.forEach((rec) => postMap.set(rec.postingId, rec));
        idbKotiyanPostings.forEach((rec) => {
          const existing = postMap.get(rec.postingId);
          if (!existing) {
            postMap.set(rec.postingId, rec);
            changedFromIdb = true;
          } else if (rec.status === 'corrected' && existing.status !== 'corrected') {
            postMap.set(rec.postingId, rec);
            changedFromIdb = true;
          }
        });
        this.kotiyanBakiPostings = Array.from(postMap.values());
      }

      await syncService.restoreQueueFromIndexedDb();
    } catch (metaErr) {
      console.warn('[StorageService] Error reconciling meta from IndexedDB:', metaErr);
    }

    this.isIndexedDbChecked = true;
    this.isHydratedFromIdb = true;
    if (changedFromIdb) {
      this.bumpDagSourceVersion();
    }
    return changedFromIdb;
  }

  private tryMirrorToLocalStorage(key: string, value: string): boolean {
    const storage = getSafeStorage();
    if (!storage) return false;
    try {
      storage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  private tryMirrorKachisToLocalStorage(): boolean {
    if (this.localStorageKachiLimitReached) return false;
    const storage = getSafeStorage();
    if (!storage) return false;
    try {
      const json = JSON.stringify(this.kachis);
      storage.setItem(this.scopedKey(KACHIS_STORAGE_KEY), json);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        (err instanceof Error && err.name === 'QuotaExceededError') ||
        msg.toLowerCase().includes('quota')
      ) {
        // LocalStorage 5MB limit reached: DO NOT delete old LocalStorage data; switch cleanly to IndexedDB primary!
        this.localStorageKachiLimitReached = true;
        console.warn('[StorageService] LocalStorage quota reached for kachis; IndexedDB is handling full storage.');
      }
      return false;
    }
  }

  private commitKachisNow(alreadyNotifiedSaving: boolean = false): Promise<void> {
    if (authService.isReadOnlyInspection()) {
      return Promise.resolve();
    }
    if (!alreadyNotifiedSaving) {
      saveStatusService.notifyLocalSaving();
    }

    // 1. Snapshot explicitly dirty Kachis & Rows first
    const dirtyKachiIdSnapshot = new Set(this.dirtyKachiIds);
    const dirtyRowIdSnapshot = new Set(this.dirtyRowIds);
    const dirtyWholeAuditSnapshot = new Set(this.dirtyWholeKachiAuditIds);
    this.dirtyKachiIds.clear();
    this.dirtyRowIds.clear();
    this.dirtyWholeKachiAuditIds.clear();

    // 2. Auto-detect any directly mutated Kachis if markKachiDirty wasn't called explicitly
    for (const k of this.kachis) {
      const sig = this.getKachiSignature(k);
      if (this.kachiRevisionSnapshots.get(k.id) !== sig) {
        if (!dirtyKachiIdSnapshot.has(k.id)) {
          dirtyKachiIdSnapshot.add(k.id);
          dirtyWholeAuditSnapshot.add(k.id);
        }
      }
    }

    // 3. Run O(dirtyRow) / O(dirtyKachi) audit detection instead of scanning 20,000+ rows
    if (dirtyKachiIdSnapshot.size > 0) {
      this.detectAndAuditRowChanges(dirtyKachiIdSnapshot, dirtyRowIdSnapshot, dirtyWholeAuditSnapshot);
    }

    const kachisToPersist: Kachi[] = [];
    const rowsToPersist: KachiRow[] = [];

    if (dirtyKachiIdSnapshot.size > 0) {
      for (const k of this.kachis) {
        if (dirtyKachiIdSnapshot.has(k.id)) {
          const clonedKachi: Kachi = {
            ...k,
            rows: Array.isArray(k.rows) ? k.rows.map((r) => ({ ...r })) : [],
          };
          kachisToPersist.push(clonedKachi);
          this.kachiRevisionSnapshots.set(k.id, this.getKachiSignature(k));
          const hasSpecificDirtyRow =
            dirtyRowIdSnapshot.size > 0 &&
            clonedKachi.rows.some((r) => dirtyRowIdSnapshot.has(r.id));
          if (hasSpecificDirtyRow) {
            for (const r of clonedKachi.rows) {
              if (dirtyRowIdSnapshot.has(r.id)) {
                rowsToPersist.push({ ...r, kachiId: clonedKachi.id });
              }
            }
          } else {
            for (const r of clonedKachi.rows) {
              rowsToPersist.push({ ...r, kachiId: clonedKachi.id });
            }
          }
        }
      }
    }

    // 4. Mirror to LocalStorage if still within 5MB quota
    const localMirrorOk = this.tryMirrorKachisToLocalStorage();

    // 5. Enqueue serialized IndexedDB write (guarantees zero overwrite & sequential completion)
    const runSaveTask = async (): Promise<void> => {
      try {
        let idbOk = false;
        let idbErrorMsg: string | undefined;

        if (kachisToPersist.length > 0 || rowsToPersist.length > 0) {
          const res = await indexedDbService.saveDirtyEntities({
            kachis: kachisToPersist,
            rows: rowsToPersist,
          });
          idbOk = res.success;
          idbErrorMsg = res.error;
        } else if (this.kachis.length > 0) {
          // Ensure IDB initialized & synced when saveKachis() was called with no detected diff
          const db = await indexedDbService.initDB();
          idbOk = Boolean(db);
        } else {
          idbOk = true;
        }

        if (idbOk || localMirrorOk) {
          saveStatusService.notifyLocalSaved();
        } else {
          throw new Error(idbErrorMsg || 'LocalStorage ও IndexedDB উভয় স্টোরেজে সেভ ব্যর্থ হয়েছে!');
        }
      } catch (err) {
        console.error('Failed to save kachis persistently:', err);
        saveStatusService.notifyLocalError(err);
      }
    };

    const nextPromise = this.kachiWriteQueue.then(runSaveTask, runSaveTask);
    this.kachiWriteQueue = nextPromise;
    return nextPromise;
  }

  private drainScheduledKachiSave(alreadyNotifiedSaving: boolean = true): Promise<void> {
    this.kachiFlushScheduled = false;
    this.pendingKachiSavePromise = null;
    const callbacks = this.pendingKachiFlushCallbacks.splice(0, this.pendingKachiFlushCallbacks.length);
    const p = this.commitKachisNow(alreadyNotifiedSaving);
    p.then(
      () => {
        for (const cb of callbacks) cb.resolve();
      },
      (err) => {
        for (const cb of callbacks) cb.reject(err);
      }
    );
    return p;
  }

  public saveKachis(alreadyNotifiedSaving: boolean = false): Promise<void> {
    this.bumpDagSourceVersion();
    if (!alreadyNotifiedSaving) {
      saveStatusService.notifyLocalSaving();
    }

    if (!this.pendingKachiSavePromise) {
      this.pendingKachiSavePromise = new Promise<void>((resolve, reject) => {
        this.pendingKachiFlushCallbacks.push({ resolve, reject });
        if (!this.kachiFlushScheduled) {
          this.kachiFlushScheduled = true;
          queueMicrotask(() => {
            if (this.kachiFlushScheduled) {
              this.drainScheduledKachiSave(true);
            }
          });
        }
      });
    }

    return this.pendingKachiSavePromise;
  }

  private debouncedSaveTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * High-performance debounced save for rapid typing.
   * Updates state in-memory immediately, signals saving status,
   * and commits dirty entities via serialized IndexedDB transaction after a short debounce (150ms).
   */
  public scheduleDebouncedSaveKachis(delayMs: number = 150): void {
    this.bumpDagSourceVersion();
    if (!this.debouncedSaveTimer) {
      saveStatusService.notifyLocalSaving();
    }
    if (this.debouncedSaveTimer) {
      clearTimeout(this.debouncedSaveTimer);
    }
    this.debouncedSaveTimer = setTimeout(() => {
      this.debouncedSaveTimer = null;
      this.commitKachisNow(true);
    }, delayMs);
  }

  /**
   * Immediately flushes any pending debounced or microtask-queued save to persistent storage.
   * Guarantees zero data loss on blur, navigation, or unload.
   */
  public flushPendingSaves(): Promise<void> {
    this.flushPendingChalanMetaSavesNow();
    if (this.debouncedSaveTimer) {
      clearTimeout(this.debouncedSaveTimer);
      this.debouncedSaveTimer = null;
    }
    if (this.kachiFlushScheduled) {
      return this.drainScheduledKachiSave(true);
    }
    return this.commitKachisNow(true);
  }

  /**
   * Awaits completion of every queued write transaction across Kachis, Customers, Ledgers, Audit Logs, and Cash.
   */
  public async waitForAllPendingSaves(): Promise<void> {
    this.flushAuditLogsNow();
    this.flushPendingChalanMetaSavesNow();
    await this.flushPendingSaves();
    await this.kachiWriteQueue;
    await this.metaWriteQueue;
    await this.auditWriteQueue;
  }

  private enqueueMetaWrite(task: () => Promise<boolean>, fallbackOk: boolean, errorLabel: string): Promise<void> {
    const run = async () => {
      try {
        const idbOk = await task();
        if (idbOk || fallbackOk) {
          saveStatusService.notifyLocalSaved();
        } else {
          throw new Error(`${errorLabel} সংরক্ষণ ব্যর্থ হয়েছে`);
        }
      } catch (err) {
        console.error(`Failed to persist ${errorLabel}:`, err);
        saveStatusService.notifyLocalError(err);
      }
    };
    const next = this.metaWriteQueue.then(run, run);
    this.metaWriteQueue = next;
    return next;
  }

  public saveCustomers(): Promise<void> {
    this.customerDataVersion += 1;
    this.overallDueSummaryCache = null;
    this.bumpDagSourceVersion();
    if (authService.isReadOnlyInspection()) return Promise.resolve();
    saveStatusService.notifyLocalSaving();
    const customersSnapshot: Customer[] = this.fastClone(this.customers);
    const seqSnapshot = this.nextCustomerCodeSeq;
    let localOk1 = false;
    if (!this.localStorageCustomerLimitReached) {
      try {
        const storage = getSafeStorage();
        if (storage) {
          storage.setItem(this.scopedKey(CUSTOMERS_STORAGE_KEY), JSON.stringify(customersSnapshot));
          localOk1 = true;
        }
      } catch {
        this.localStorageCustomerLimitReached = true;
      }
    }
    const localOk2 = this.tryMirrorToLocalStorage(this.scopedKey(SEQ_STORAGE_KEY), String(seqSnapshot));

    return this.enqueueMetaWrite(
      async () => {
        const r1 = await indexedDbService.saveCustomers(customersSnapshot);
        const r2 = await indexedDbService.saveMetaValue('customer_seq', seqSnapshot);
        return r1 && r2;
      },
      localOk1 && localOk2,
      'পাইকার তালিকা'
    );
  }

  private flushAuditLogsNow(): void {
    this.auditFlushScheduled = false;
    if (authService.isReadOnlyInspection()) return;
    if (this.dirtyAuditLogs.length === 0) return;

    const newLogs = [...this.dirtyAuditLogs];
    this.dirtyAuditLogs = [];

    const runAuditWrite = async () => {
      try {
        await indexedDbService.saveAuditLogs(newLogs);
      } catch (err) {
        console.warn('[StorageService] IndexedDB saveAuditLogs warning:', err);
      }
    };
    this.auditWriteQueue = this.auditWriteQueue.then(runAuditWrite, runAuditWrite);

    if (!this.localStorageAuditLimitReached) {
      const storage = getSafeStorage();
      if (storage) {
        try {
          // Keep LocalStorage audit mirror bounded safely (last 200 entries) so LocalStorage never chokes
          const bounded = this.auditLogs.length > 200 ? this.auditLogs.slice(-200) : this.auditLogs;
          storage.setItem(this.scopedKey(AUDIT_LOGS_STORAGE_KEY), JSON.stringify(bounded));
        } catch {
          this.localStorageAuditLimitReached = true;
        }
      }
    }
  }

  private persistAuditLogs(): void {
    if (!this.auditFlushScheduled) {
      this.auditFlushScheduled = true;
      queueMicrotask(() => {
        if (this.auditFlushScheduled) {
          this.flushAuditLogsNow();
        }
      });
    }
  }

  private loadFromStorage(): void {
    try {
      const storage = getSafeStorage();
      if (!storage) return;
      const isLegacyPrimary = !this.activeArotId || this.activeArotId === 'arot_1';

      // 1. Load customers
      const savedCusts = storage.getItem(this.scopedKey(CUSTOMERS_STORAGE_KEY));
      if (savedCusts) {
        const parsed = JSON.parse(savedCusts);
        if (Array.isArray(parsed) && (isLegacyPrimary ? parsed.length > 0 : true)) {
          parsed.forEach((c: Customer) => {
            if (c.customerCode) {
              c.customerCode = formatCustomerCode(c.customerCode);
            }
            if (!c.status) {
              c.status = 'active';
            }
          });
          this.customers = parsed;
        }
      } else if (isLegacyPrimary) {
        this.tryMirrorToLocalStorage(this.scopedKey(CUSTOMERS_STORAGE_KEY), JSON.stringify(this.customers));
        this.tryMirrorToLocalStorage(this.scopedKey(SEQ_STORAGE_KEY), String(this.nextCustomerCodeSeq));
      } else {
        this.customers = [];
      }

      // 2. Load sequence
      const savedSeq = storage.getItem(this.scopedKey(SEQ_STORAGE_KEY));
      if (savedSeq) {
        const num = parseInt(savedSeq, 10);
        if (!isNaN(num) && num > 0) {
          this.nextCustomerCodeSeq = num;
        }
      } else {
        let maxSeq = isLegacyPrimary ? 6 : 0;
        this.customers.forEach((c) => {
          const m = c.customerCode.match(/\d+/);
          if (m) {
            const val = parseInt(m[0], 10);
            if (!isNaN(val) && val > maxSeq) {
              maxSeq = val;
            }
          }
        });
        this.nextCustomerCodeSeq = maxSeq + 1;
      }

      // 3. Load kachis
      const savedKachis = storage.getItem(this.scopedKey(KACHIS_STORAGE_KEY));
      if (savedKachis) {
        const parsed = JSON.parse(savedKachis);
        if (Array.isArray(parsed) && (isLegacyPrimary ? parsed.length > 0 : true)) {
          this.kachis = parsed;
          this.ensureConsistency(true);
        }
      } else if (isLegacyPrimary) {
        this.kachis.forEach((kachi) => {
          kachi.rows.forEach((row) => {
            row.total = calculateRowTotal(row.quantity, row.rate);
          });
        });
        this.tryMirrorToLocalStorage(this.scopedKey(KACHIS_STORAGE_KEY), JSON.stringify(this.kachis));
      } else {
        this.kachis = [];
      }
      this.bumpDagSourceVersion();

      // 4. Load kotiyan finalized state
      const savedKotiyanFinalized = storage.getItem(this.scopedKey(KOTIYAN_FINALIZED_KEY));
      if (savedKotiyanFinalized !== null) {
        this.isKotiyanFinalized = savedKotiyanFinalized === 'true';
      }

      // 5. Load audit logs
      const savedAuditLogs = storage.getItem(this.scopedKey(AUDIT_LOGS_STORAGE_KEY));
      if (savedAuditLogs) {
        try {
          const parsed = JSON.parse(savedAuditLogs);
          if (Array.isArray(parsed)) {
            this.auditLogs = parsed;
          }
        } catch (e) {
          console.error('Error loading audit logs from localStorage:', e);
        }
      }

      // 6. Load chalan deductions
      const savedChalanDeducts = storage.getItem(this.scopedKey(CHALAN_DEDUCTIONS_KEY));
      if (savedChalanDeducts) {
        try {
          this.chalanDeductionsMap = JSON.parse(savedChalanDeducts) || {};
        } catch (e) {
          console.error('Error loading chalan deductions from localStorage:', e);
        }
      }

      // 6.0 Load chalan supplier info
      const savedSupplierInfo = storage.getItem(this.scopedKey(CHALAN_SUPPLIER_INFO_KEY));
      if (savedSupplierInfo) {
        try {
          this.chalanSupplierInfoMap = JSON.parse(savedSupplierInfo) || {};
        } catch (e) {
          console.error('Error loading chalan supplier info from localStorage:', e);
        }
      }

      // 6.1 Load chalan working rows
      const savedChalanRows = storage.getItem(this.scopedKey(CHALAN_WORKING_ROWS_KEY));
      if (savedChalanRows) {
        try {
          this.chalanWorkingRowsMap = JSON.parse(savedChalanRows) || {};
        } catch (e) {
          console.error('Error loading chalan working rows from localStorage:', e);
        }
      }

      // 7. Load chalan numbers & sequence
      const savedChalanNumbers = storage.getItem(this.scopedKey(CHALAN_NUMBERS_KEY));
      if (savedChalanNumbers) {
        try {
          this.chalanNumbersMap = JSON.parse(savedChalanNumbers) || {};
        } catch (e) {
          console.error('Error loading chalan numbers from localStorage:', e);
        }
      }
      const savedChalanSeq = storage.getItem(this.scopedKey(CHALAN_SEQ_KEY));
      if (savedChalanSeq) {
        const num = parseInt(savedChalanSeq, 10);
        if (!isNaN(num) && num > 0) {
          this.nextChalanSeq = num;
        }
      }

      // 7.1 Load moderator chalan permissions
      const savedPerms = storage.getItem(this.scopedKey(CHALAN_PERMISSIONS_KEY));
      if (savedPerms) {
        try {
          const parsed = JSON.parse(savedPerms);
          if (parsed && typeof parsed === 'object') {
            this.moderatorChalanPermissions = {
              ...this.moderatorChalanPermissions,
              ...parsed
            };
          }
        } catch (e) {
          console.error('Error loading chalan permissions from localStorage:', e);
        }
      }

      const savedUserName = storage.getItem(this.scopedKey('dainik_toka_current_user_name_v1'));
      if (savedUserName && savedUserName.trim()) {
        const trimmed = savedUserName.trim();
        this.currentUserName = trimmed;
      }

      const savedStaffName = storage.getItem(this.scopedKey('dainik_toka_staff_user_name_v1'));
      if (savedStaffName && savedStaffName.trim()) {
        this.staffUserName = savedStaffName.trim();
      }

      // 8. Load due ledgers & Kotiyan posting lock registry
      const savedDueLedgers = storage.getItem(this.scopedKey(DUE_LEDGERS_STORAGE_KEY));
      if (savedDueLedgers) {
        try {
          const parsed = JSON.parse(savedDueLedgers);
          if (parsed && typeof parsed === 'object') {
            this.dueLedgersMap = parsed;
          }
        } catch (e) {
          console.error('Error loading due ledgers from localStorage:', e);
        }
      } else {
        this.dueLedgersMap = isLegacyPrimary ? JSON.parse(JSON.stringify(initialDueLedgers)) : {};
      }

      const savedKotiyanPostings = storage.getItem(this.scopedKey(KOTIYAN_BAKI_POSTINGS_KEY));
      if (savedKotiyanPostings) {
        try {
          const parsed = JSON.parse(savedKotiyanPostings);
          if (Array.isArray(parsed)) {
            this.kotiyanBakiPostings = parsed;
          }
        } catch (e) {
          console.error('Error loading Kotiyan Baki postings from localStorage:', e);
        }
      } else {
        this.kotiyanBakiPostings = [];
      }

      // 9. Load cash khata receipts
      const savedCashReceipts = storage.getItem(this.scopedKey(CASH_RECEIPTS_STORAGE_KEY));
      if (savedCashReceipts) {
        try {
          const parsed = JSON.parse(savedCashReceipts);
          if (Array.isArray(parsed)) {
            this.cashReceipts = parsed;
          }
        } catch (e) {
          console.error('Error loading cash receipts from localStorage:', e);
        }
      } else if (!isLegacyPrimary) {
        this.cashReceipts = [];
      }

      // 10. Load cash khata expenses
      const savedCashExpenses = storage.getItem(this.scopedKey(CASH_EXPENSES_STORAGE_KEY));
      if (savedCashExpenses) {
        try {
          const parsed = JSON.parse(savedCashExpenses);
          if (Array.isArray(parsed)) {
            this.cashExpenses = parsed;
          }
        } catch (e) {
          console.error('Error loading cash expenses from localStorage:', e);
        }
      } else if (!isLegacyPrimary) {
        this.cashExpenses = [];
      }
    } catch (e) {
      console.error('Error loading data from localStorage:', e);
    }
  }

  public saveDueLedgers(): Promise<void> {
    this.dueDataVersion += 1;
    this.dueSummaryCache.clear();
    this.overallDueSummaryCache = null;
    if (authService.isReadOnlyInspection()) return Promise.resolve();
    saveStatusService.notifyLocalSaving();
    const snapshot = this.fastClone(this.dueLedgersMap);
    const localOk = this.tryMirrorToLocalStorage(this.scopedKey(DUE_LEDGERS_STORAGE_KEY), JSON.stringify(snapshot));
    return this.enqueueMetaWrite(
      () => indexedDbService.saveMetaValue('due_ledgers', snapshot),
      localOk,
      'বাকি হিসাব'
    );
  }

  public saveKotiyanBakiPostings(): Promise<void> {
    if (authService.isReadOnlyInspection()) return Promise.resolve();
    saveStatusService.notifyLocalSaving();
    const snapshot = this.fastClone(this.kotiyanBakiPostings);
    const localOk = this.tryMirrorToLocalStorage(this.scopedKey(KOTIYAN_BAKI_POSTINGS_KEY), JSON.stringify(snapshot));
    return this.enqueueMetaWrite(
      () => indexedDbService.saveMetaValue('kotiyan_baki_postings', snapshot),
      localOk,
      'খতিয়ান বাকি লক'
    );
  }

  public saveCashReceipts(): Promise<void> {
    this.cashDataVersion += 1;
    if (authService.isReadOnlyInspection()) return Promise.resolve();
    saveStatusService.notifyLocalSaving();
    const snapshot = this.fastClone(this.cashReceipts);
    const localOk = this.tryMirrorToLocalStorage(this.scopedKey(CASH_RECEIPTS_STORAGE_KEY), JSON.stringify(snapshot));
    return this.enqueueMetaWrite(
      () => indexedDbService.saveMetaValue('cash_receipts', snapshot),
      localOk,
      'ক্যাশ জমা'
    );
  }

  public saveCashExpenses(): Promise<void> {
    this.cashDataVersion += 1;
    if (authService.isReadOnlyInspection()) return Promise.resolve();
    saveStatusService.notifyLocalSaving();
    const snapshot = this.fastClone(this.cashExpenses);
    const localOk = this.tryMirrorToLocalStorage(this.scopedKey(CASH_EXPENSES_STORAGE_KEY), JSON.stringify(snapshot));
    return this.enqueueMetaWrite(
      () => indexedDbService.saveMetaValue('cash_expenses', snapshot),
      localOk,
      'ক্যাশ খরচ'
    );
  }

  private ensureConsistency(skipSave: boolean = false): void {
    let customerAdded = false;
    let kachiUpdated = false;
    const currentArotId = this.activeArotId || 'arot_1';
    this.kachis.forEach((kachi) => {
      // 1. Skip voided kachis - do not process rows or add customers from voided kachis
      if (kachi.isVoided) {
        return;
      }

      let thisKachiChanged = false;
      kachi.kachiId = kachi.id;
      if (!kachi.arotId) kachi.arotId = currentArotId;
      if (!kachi.version) kachi.version = 1;
      if (!kachi.assignedStaffName) {
        const rowStaff = kachi.rows.find((r) => r.recordedBy && r.recordedBy.trim())?.recordedBy;
        // Do not guess a staff name for legacy kachis; keep unassigned if no recorded author
        kachi.assignedStaffName = rowStaff ? rowStaff.trim() : '';
      }
      if (!kachi.assignedStaffId) {
        kachi.assignedStaffId = kachi.assignedStaffName ? 'staff_' + kachi.assignedStaffName : '';
      }
      if (!kachi.createdAt) {
        kachi.createdAt = new Date().toISOString();
        kachiUpdated = true;
        thisKachiChanged = true;
      }
      if (!kachi.updatedAt) {
        kachi.updatedAt = kachi.createdAt;
        kachiUpdated = true;
        thisKachiChanged = true;
      }
      if (!kachi.date) {
        kachi.date = getFormattedToday();
        kachiUpdated = true;
        thisKachiChanged = true;
      }
      if (!kachi.dags) {
        kachi.dags = [];
        kachiUpdated = true;
        thisKachiChanged = true;
      }
      kachi.rows.forEach((row) => {
        row.entryId = row.id;
        row.kachiId = kachi.id;
        row.arotId = kachi.arotId || currentArotId;
        if (!row.version) row.version = 1;
        if (!row.staffId) {
          row.staffId = row.recordedBy || kachi.assignedStaffName || '';
          kachiUpdated = true;
          thisKachiChanged = true;
        }
        if (!row.createdAt) {
          row.createdAt = kachi.createdAt;
          kachiUpdated = true;
          thisKachiChanged = true;
        }
        if (!row.updatedAt) {
          row.updatedAt = row.createdAt;
          kachiUpdated = true;
          thisKachiChanged = true;
        }
        if (!row.idempotencyKey) {
          row.idempotencyKey = `row_${row.id}_v${row.version}_INIT`;
        }
        if (row.isVoided) return;
        const computedTotal = calculateRowTotal(row.quantity, row.rate);
        if (row.total !== computedTotal) {
          row.total = computedTotal;
          kachiUpdated = true;
          thisKachiChanged = true;
        }
        const trimmed = (row.customer || '').trim();
        if (trimmed) {
          const existing = row.customerId ? this.findCustomerById(row.customerId) : undefined;
          if (!existing) {
            const match = this.findCustomerByNameOrCode(trimmed);
            if (match) {
              row.customerId = match.customerId;
              kachiUpdated = true;
              thisKachiChanged = true;
            } else {
              const newRes = this.getOrCreateCustomer(trimmed);
              row.customerId = newRes.customerId;
              customerAdded = true;
              kachiUpdated = true;
              thisKachiChanged = true;
            }
          }
        }
      });
      if (thisKachiChanged) {
        this.markKachiDirty(kachi.id);
      }
    });
    if (!skipSave) {
      if (customerAdded) {
        this.saveCustomers();
      }
      if (kachiUpdated) {
        this.saveKachis();
      }
    }
  }

  // --- Customer Operations ---
  public getCustomers(): Customer[] {
    return this.customers.filter((c) => !c.isDeleted);
  }

  public getAllCustomers(): Customer[] {
    return this.customers;
  }

  public setCustomers(customers: Customer[]): void {
    this.customers = customers;
    this.saveCustomers();
  }

  private getCustCodeMeta(c: Customer): { orig: string; eng: string; strippedEng: string; bengali: string; isNum: boolean; num: number } {
    const existing = this.custCodeMetaMap.get(c);
    if (existing) return existing;
    const orig = (c.customerCode || '').trim();
    const eng = bengaliToEnglishDigits(orig).toLowerCase();
    const strippedEng = eng.replace(/^[cp][-_]?/, '').trim();
    const bengali = englishToBengaliDigits(strippedEng);
    const isNum = /^\d+$/.test(strippedEng);
    const num = isNum ? parseInt(strippedEng, 10) : NaN;
    const meta = { orig, eng, strippedEng, bengali, isNum, num };
    this.custCodeMetaMap.set(c, meta);
    return meta;
  }

  private ensureCustomerIndexes(): void {
    if (
      this.indexedCustomersRef === this.customers &&
      this.indexedCustomersLen === this.customers.length &&
      this.indexedCustomerVer === this.customerDataVersion
    ) {
      return;
    }
    this.customerByIdMap.clear();
    this.activeCustByExactCodeMap.clear();
    this.activeCustByNumCodeMap.clear();
    this.activeCustByNormNameMap.clear();
    this.allCustByNormNameMap.clear();

    const pushMapArr = <K>(map: Map<K, Customer[]>, key: K, cust: Customer) => {
      if (key === '' || key === null || key === undefined) return;
      let arr = map.get(key);
      if (!arr) {
        arr = [cust];
        map.set(key, arr);
      } else if (arr[arr.length - 1] !== cust && !arr.includes(cust)) {
        arr.push(cust);
      }
    };

    for (let i = 0; i < this.customers.length; i++) {
      const c = this.customers[i];
      if (!c) continue;
      this.customerByIdMap.set(c.customerId, c);
      if (c.isDeleted) continue;

      const normName = (c.name || '').trim().replace(/\s+/g, ' ').toLowerCase();
      if (normName && !this.allCustByNormNameMap.has(normName)) {
        this.allCustByNormNameMap.set(normName, c);
      }

      const statusLower = (c.status || '').toLowerCase();
      const isActive = statusLower !== 'inactive' && statusLower !== 'নিষ্ক্রিয়';
      if (!isActive) continue;

      if (normName && !this.activeCustByNormNameMap.has(normName)) {
        this.activeCustByNormNameMap.set(normName, c);
      }

      const v = this.getCustCodeMeta(c);
      pushMapArr(this.activeCustByExactCodeMap, v.strippedEng, c);
      pushMapArr(this.activeCustByExactCodeMap, v.eng, c);
      pushMapArr(this.activeCustByExactCodeMap, v.orig.toLowerCase(), c);
      pushMapArr(this.activeCustByExactCodeMap, v.bengali, c);
      if (v.isNum && !isNaN(v.num)) {
        pushMapArr(this.activeCustByNumCodeMap, v.num, c);
      }
    }

    this.indexedCustomersRef = this.customers;
    this.indexedCustomersLen = this.customers.length;
    this.indexedCustomerVer = this.customerDataVersion;
  }

  public findCustomerById(id: string): Customer | undefined {
    if (!id) return undefined;
    this.ensureCustomerIndexes();
    return this.customerByIdMap.get(id);
  }

  /**
   * Precise Customer Code Lookup (O(1) Indexed)
   */
  public findCustomerByCode(codeQuery: string): Customer | undefined {
    const raw = (codeQuery || '').trim();
    if (!raw) return undefined;

    this.ensureCustomerIndexes();

    const rawLower = raw.toLowerCase();
    const qEng = bengaliToEnglishDigits(raw).toLowerCase();
    const strippedQ = qEng.replace(/^[cp][-_]?/, '').trim();
    const qBengali = englishToBengaliDigits(strippedQ);
    const isNumericQ = /^\d+$/.test(strippedQ);
    const numQ = isNumericQ ? parseInt(strippedQ, 10) : NaN;

    // 1. Exact match on raw customerCode or stripped code (preserving exact leading zeros)
    const exactCandidates =
      this.activeCustByExactCodeMap.get(strippedQ) ||
      this.activeCustByExactCodeMap.get(qEng) ||
      this.activeCustByExactCodeMap.get(rawLower) ||
      this.activeCustByExactCodeMap.get(qBengali) ||
      this.activeCustByExactCodeMap.get(raw);

    if (exactCandidates && exactCandidates.length > 0) {
      if (exactCandidates.length === 1) {
        return exactCandidates[0];
      }
      const exactRaw = exactCandidates.find((c) => (c.customerCode || '').trim() === raw);
      if (exactRaw) return exactRaw;
      return exactCandidates[0];
    }

    // 2. Unambiguous numeric equivalent match (e.g. user typed '25' and code is '025')
    if (isNumericQ && !isNaN(numQ)) {
      const numMatches = this.activeCustByNumCodeMap.get(numQ);
      if (numMatches && numMatches.length > 0) {
        if (numMatches.length === 1) {
          return numMatches[0];
        }
        const exactStripped = numMatches.find((c) => this.getCustCodeMeta(c).strippedEng === strippedQ);
        if (exactStripped) return exactStripped;
        let best = numMatches[0];
        let bestDiff = Math.abs(this.getCustCodeMeta(best).strippedEng.length - strippedQ.length);
        for (let i = 1; i < numMatches.length; i++) {
          const curr = numMatches[i];
          const currDiff = Math.abs(this.getCustCodeMeta(curr).strippedEng.length - strippedQ.length);
          if (currDiff < bestDiff) {
            best = curr;
            bestDiff = currDiff;
          }
        }
        return best;
      }
    }

    return undefined;
  }

  public findCustomerByNameOrCode(query: string): Customer | undefined {
    const trimmed = (query || '').trim();
    if (!trimmed) return undefined;

    // 1. Try code lookup first
    const byCode = this.findCustomerByCode(trimmed);
    if (byCode) return byCode;

    this.ensureCustomerIndexes();
    // 2. Exact name match (case-insensitive, collapsed whitespace)
    const trimmedLower = trimmed.replace(/\s+/g, ' ').toLowerCase();
    const byActiveName = this.activeCustByNormNameMap.get(trimmedLower);
    if (byActiveName) return byActiveName;

    // 3. Fallback to all non-deleted customers if inactive
    const byAllName = this.allCustByNormNameMap.get(trimmedLower);
    if (byAllName) return byAllName;

    // 4. Support "Paikar Name, Paikar Code" display format (e.g., "মোঃ রহিম, ০০২" or "মোঃ রহিম, P-102")
    const pairMatch = trimmed.match(/^(.+?),\s*([a-zA-Z]{0,3}[-_]?[\d০-৯]+)$/);
    if (pairMatch) {
      const namePartNorm = pairMatch[1].trim().replace(/\s+/g, ' ').toLowerCase();
      const codePart = pairMatch[2].trim();
      const byPairCode = this.findCustomerByCode(codePart);
      const byPairName =
        this.activeCustByNormNameMap.get(namePartNorm) ||
        this.allCustByNormNameMap.get(namePartNorm);

      if (byPairCode && byPairName && byPairCode.customerId === byPairName.customerId) {
        return byPairCode;
      }
      if (byPairName) {
        return byPairName;
      }
      if (byPairCode) {
        const codeCustNameNorm = (byPairCode.name || '').trim().replace(/\s+/g, ' ').toLowerCase();
        if (codeCustNameNorm === namePartNorm) {
          return byPairCode;
        }
      }
    }

    return undefined;
  }

  public allocateNextCustomerCode(): string {
    const usedStrippedCodes = new Set<string>();
    const usedNumericCodes = new Set<number>();

    for (const c of this.customers) {
      if (c.isDeleted) continue;
      const raw = bengaliToEnglishDigits((c.customerCode || '').trim()).toLowerCase();
      const stripped = raw.replace(/^[cp][-_]?/, '').trim();
      if (stripped) {
        usedStrippedCodes.add(stripped);
        if (/^\d+$/.test(stripped)) {
          usedNumericCodes.add(parseInt(stripped, 10));
        }
      }
    }

    while (true) {
      const candidate = generateCustomerCode(this.nextCustomerCodeSeq);
      const candidateNum = parseInt(candidate, 10);
      if (!usedStrippedCodes.has(candidate) && !usedNumericCodes.has(candidateNum)) {
        this.nextCustomerCodeSeq++;
        this.tryMirrorToLocalStorage(this.scopedKey(SEQ_STORAGE_KEY), String(this.nextCustomerCodeSeq));
        indexedDbService.saveMetaValue('customer_seq', this.nextCustomerCodeSeq).catch(() => {});
        return candidate;
      }
      this.nextCustomerCodeSeq++;
    }
  }

  public addCustomer(customer: Customer): boolean {
    const trimmedName = (customer.name || '').trim().replace(/\s+/g, ' ').toLowerCase();
    const normalizedDigits = bengaliToEnglishDigits(customer.customerCode || '').toLowerCase();
    const strippedCode = normalizedDigits.replace(/^[cp][-_]?/, '').trim();
    const isNumNew = /^\d+$/.test(strippedCode);
    const numNew = isNumNew ? parseInt(strippedCode, 10) : NaN;

    const isDup = this.customers.some((c) => {
      if (c.isDeleted) return false;
      const cNameNorm = (c.name || '').trim().replace(/\s+/g, ' ').toLowerCase();
      const cCodeRaw = bengaliToEnglishDigits(c.customerCode || '').toLowerCase().trim();
      const cCodeStripped = cCodeRaw.replace(/^[cp][-_]?/, '').trim();
      const isNumC = /^\d+$/.test(cCodeStripped);
      const numC = isNumC ? parseInt(cCodeStripped, 10) : NaN;
      return (
        cNameNorm === trimmedName ||
        cCodeRaw === normalizedDigits ||
        (strippedCode.length > 0 && cCodeStripped === strippedCode) ||
        (isNumNew && isNumC && numNew === numC)
      );
    });

    if (isDup) {
      return false;
    }

    this.customers.unshift(customer);
    this.saveCustomers();
    return true;
  }

  public getOrCreateCustomer(inputStr: string): { customerId: string; name: string } {
    let trimmed = (inputStr || '').trim().replace(/\s+/g, ' ');
    if (!trimmed) return { customerId: '', name: '' };

    // 1. Check if matches existing customer by code or name (or "Name, Code" format)
    const existing = this.findCustomerByNameOrCode(trimmed);
    if (existing) {
      return { customerId: existing.customerId, name: existing.name };
    }

    // Strip any accidental ", <code>" suffix before checking/creating a new customer name
    const pairMatch = trimmed.match(/^(.+?),\s*([a-zA-Z]{0,3}[-_]?[\d০-৯]+)$/);
    if (pairMatch) {
      trimmed = pairMatch[1].trim().replace(/\s+/g, ' ');
      if (!trimmed) return { customerId: '', name: '' };
      const existingClean = this.findCustomerByNameOrCode(trimmed);
      if (existingClean) {
        return { customerId: existingClean.customerId, name: existingClean.name };
      }
    }

    // 2. If input is purely numeric or code-like (digits, C-xxx), do NOT create a fake customer!
    const strippedDigits = bengaliToEnglishDigits(trimmed).toLowerCase().replace(/^[cp][-_]?/, '');
    if (/^\d+$/.test(strippedDigits)) {
      return { customerId: '', name: '' };
    }

    // 3. Create new customer with guaranteed unique sequential code
    const newCode = this.allocateNextCustomerCode();
    const newId = 'cust_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4);

    const newCustomer: Customer = {
      customerId: newId,
      customerCode: newCode,
      name: trimmed,
      address: '',
      mobile: '',
      status: 'active',
      createdAt: getFormattedToday(),
    };

    this.customers.push(newCustomer);
    this.saveCustomers();

    return { customerId: newId, name: trimmed };
  }

  private getActiveCustomersFast(): Customer[] {
    if (
      this.activeCustomersCacheRef === this.customers &&
      this.activeCustomersCacheLen === this.customers.length &&
      this.activeCustomersCacheVer === this.customerDataVersion
    ) {
      return this.activeCustomersCache;
    }
    const list: Customer[] = [];
    for (let i = 0; i < this.customers.length; i++) {
      const c = this.customers[i];
      if (!c || c.isDeleted) continue;
      const statusLower = (c.status || '').toLowerCase();
      if (statusLower !== 'inactive' && statusLower !== 'নিষ্ক্রিয়') {
        list.push(c);
      }
    }
    this.activeCustomersCache = list;
    this.activeCustomersCacheRef = this.customers;
    this.activeCustomersCacheLen = this.customers.length;
    this.activeCustomersCacheVer = this.customerDataVersion;
    return list;
  }

  private getCustTokaSearchMeta(c: Customer): { nameLower: string; addrLower: string; mobileClean: string } {
    const existing = this.custTokaSearchMetaMap.get(c);
    if (existing) return existing;
    const meta = {
      nameLower: (c.name || '').trim().toLowerCase(),
      addrLower: (c.address || '').toLowerCase(),
      mobileClean: (c.mobile || '').replace(/[^0-9]/g, ''),
    };
    this.custTokaSearchMetaMap.set(c, meta);
    return meta;
  }

  public searchCustomersForToka(query: string): Customer[] {
    const raw = (query || '').trim();
    const activeCusts = this.getActiveCustomersFast();

    if (!raw) {
      return activeCusts.slice(0, 10);
    }

    const qLower = raw.toLowerCase();
    const qEng = bengaliToEnglishDigits(raw).toLowerCase();
    const strippedQ = qEng.replace(/^[cp][-_]?/, '').trim();
    const qBengali = englishToBengaliDigits(strippedQ);
    const isNumericQ = /^\d+$/.test(strippedQ);
    const numQ = isNumericQ ? parseInt(strippedQ, 10) : NaN;
    const checkMobile = strippedQ.length >= 3;
    const checkAddress = raw.length >= 2;

    const scored: Array<{ cust: Customer; score: number }> = [];

    for (let i = 0; i < activeCusts.length; i++) {
      const c = activeCusts[i];
      const codeMeta = this.getCustCodeMeta(c);
      const textMeta = this.getCustTokaSearchMeta(c);

      let score = 0;

      // 1. Exact code match (Highest priority)
      if (
        codeMeta.strippedEng === strippedQ ||
        codeMeta.eng === qEng ||
        codeMeta.orig.toLowerCase() === qLower ||
        codeMeta.bengali === qBengali ||
        codeMeta.bengali === raw
      ) {
        score += 100;
      }
      // 2. Numeric equivalence (e.g. user typed '25' and customer code is '025', or '০২৫')
      else if (isNumericQ && codeMeta.isNum && numQ === codeMeta.num) {
        score += 95;
      }
      // 3. Code starts with query (e.g. '02' for '025')
      else if (
        (strippedQ.length > 0 && codeMeta.strippedEng.startsWith(strippedQ)) ||
        (qEng.length > 0 && codeMeta.eng.startsWith(qEng)) ||
        (qBengali.length > 0 && codeMeta.bengali.startsWith(qBengali))
      ) {
        score += 70;
      }
      // 4. Code includes query
      else if (
        (strippedQ.length > 0 && codeMeta.strippedEng.includes(strippedQ)) ||
        (qEng.length > 0 && codeMeta.eng.includes(qEng)) ||
        (qBengali.length > 0 && codeMeta.bengali.includes(qBengali))
      ) {
        score += 50;
      }

      // Name matches
      if (textMeta.nameLower === qLower) {
        score += 90;
      } else if (textMeta.nameLower.startsWith(qLower)) {
        score += 65;
      } else if (textMeta.nameLower.includes(qLower)) {
        score += 40;
      }

      // Mobile match
      if (checkMobile && textMeta.mobileClean.includes(strippedQ)) {
        score += 35;
      }

      // Address match
      if (checkAddress && textMeta.addrLower.includes(qLower)) {
        score += 20;
      }

      if (score > 0) {
        scored.push({ cust: c, score });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    const limit = Math.min(15, scored.length);
    const out: Customer[] = new Array(limit);
    for (let i = 0; i < limit; i++) {
      out[i] = scored[i].cust;
    }
    return out;
  }

  public toggleCustomerStatus(customerId: string): boolean {
    const cust = this.findCustomerById(customerId);
    if (!cust) return false;
    cust.status = cust.status === 'active' ? 'inactive' : 'active';
    this.saveCustomers();
    return true;
  }

  public deleteCustomer(customerId: string): boolean {
    const cust = this.findCustomerById(customerId);
    if (!cust) return false;
    cust.isDeleted = true;
    cust.status = 'inactive';
    cust.deletedAt = new Date().toISOString();
    this.saveCustomers();
    return true;
  }

  // --- Due & Payment Ledger Operations ---
  public sortEntriesAscending<T extends { date: string; createdAt?: string; serial?: number; id?: string }>(
    entries: T[]
  ): T[] {
    return [...entries].sort((a, b) => {
      const da = parseDateStringToDate(a.date) || (a.createdAt ? parseDateStringToDate(a.createdAt) : null);
      const db = parseDateStringToDate(b.date) || (b.createdAt ? parseDateStringToDate(b.createdAt) : null);
      const ta = da ? da.getTime() : 0;
      const tb = db ? db.getTime() : 0;
      if (ta !== tb) return ta - tb;
      return (a.serial || 0) - (b.serial || 0);
    });
  }

  public getDueLedger(customerId: string): CustomerDueLedger {
    if (!this.dueLedgersMap[customerId]) {
      this.dueLedgersMap[customerId] = {
        customerId,
        dueEntries: [],
        paymentEntries: []
      };
    }
    const ledger = this.dueLedgersMap[customerId];
    ledger.dueEntries = this.sortEntriesAscending(ledger.dueEntries || []);
    ledger.dueEntries.forEach((e, idx) => {
      e.serial = idx + 1;
    });
    ledger.paymentEntries = this.sortEntriesAscending(ledger.paymentEntries || []);
    ledger.paymentEntries.forEach((e, idx) => {
      e.serial = idx + 1;
    });
    return ledger;
  }

  public getAllDueLedgers(): Record<string, CustomerDueLedger> {
    return this.dueLedgersMap;
  }

  public saveDueLedger(
    customerId: string,
    dueEntries: DueEntry[],
    paymentEntries: PaymentEntry[]
  ): void {
    const existing = this.dueLedgersMap[customerId];
    const existingDeletedDues = (existing?.dueEntries || []).filter((d) => d.isDeleted);
    const existingDeletedPays = (existing?.paymentEntries || []).filter((p) => p.isDeleted);

    const sortedDues = this.sortEntriesAscending(dueEntries);
    sortedDues.forEach((e, idx) => {
      e.serial = idx + 1;
      e.amount = Number(e.amount) || 0;
    });
    const sortedPays = this.sortEntriesAscending(paymentEntries);
    sortedPays.forEach((e, idx) => {
      e.serial = idx + 1;
      e.amount = Number(e.amount) || 0;
    });
    this.dueLedgersMap[customerId] = {
      customerId,
      dueEntries: [...sortedDues, ...existingDeletedDues],
      paymentEntries: [...sortedPays, ...existingDeletedPays]
    };
    this.saveDueLedgers();
  }

  public deleteDueEntry(customerId: string, id: string): boolean {
    const ledger = this.getDueLedger(customerId);
    const entry = ledger.dueEntries.find((d) => d.id === id);
    if (!entry) return false;
    entry.isDeleted = true;
    entry.deletedAt = new Date().toISOString();
    entry.deletedBy = this.getActiveAuthorName();
    this.recordAudit('DELETE_DUE', id, { ...entry }, null);
    this.saveDueLedgers();
    return true;
  }

  public deletePaymentEntry(customerId: string, id: string): boolean {
    const ledger = this.getDueLedger(customerId);
    const entry = ledger.paymentEntries.find((p) => p.id === id);
    if (!entry) return false;
    entry.isDeleted = true;
    entry.deletedAt = new Date().toISOString();
    entry.deletedBy = this.getActiveAuthorName();
    this.recordAudit('DELETE_PAYMENT', id, { ...entry }, null);
    this.saveDueLedgers();
    return true;
  }

  public addDueEntry(
    customerId: string,
    entry: { date: string; amount: number; description: string; kotiyanRef?: string }
  ): DueEntry {
    const ledger = this.getDueLedger(customerId);
    const normalizedDate = entry.date ? toDisplayDate(entry.date) : getFormattedToday();
    const newEntry: DueEntry = {
      id: 'due_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      customerId,
      serial: ledger.dueEntries.length + 1,
      date: normalizedDate,
      amount: Math.round(Number(entry.amount || 0) * 100) / 100,
      description: entry.description || 'বাকি এন্ট্রি',
      kotiyanRef: entry.kotiyanRef,
      createdAt: new Date().toISOString()
    };
    ledger.dueEntries.push(newEntry);
    ledger.dueEntries = this.sortEntriesAscending(ledger.dueEntries);
    ledger.dueEntries.forEach((e, idx) => {
      e.serial = idx + 1;
    });
    this.saveDueLedgers();
    return newEntry;
  }

  public addPaymentEntry(
    customerId: string,
    entry: { date: string; amount: number; description: string }
  ): PaymentEntry {
    const ledger = this.getDueLedger(customerId);
    const normalizedDate = entry.date ? toDisplayDate(entry.date) : getFormattedToday();
    const newEntry: PaymentEntry = {
      id: 'pay_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      customerId,
      serial: ledger.paymentEntries.length + 1,
      date: normalizedDate,
      amount: Math.round(Number(entry.amount || 0) * 100) / 100,
      description: entry.description || 'জমা / আদায়',
      createdAt: new Date().toISOString()
    };
    ledger.paymentEntries.push(newEntry);
    ledger.paymentEntries = this.sortEntriesAscending(ledger.paymentEntries);
    ledger.paymentEntries.forEach((e, idx) => {
      e.serial = idx + 1;
    });
    this.saveDueLedgers();
    return newEntry;
  }

  private normalizeKotiyanPostingIdentity(
    dateStr: string,
    options?: {
      scopeKey?: string;
      canonicalDateKey?: string;
      kachiIds?: string[];
      sourceRefId?: string;
      explicitKotiyanRef?: string;
    }
  ): {
    canonicalDateKey: string;
    rawDateKey: string;
    scopeKey: string;
    sortedKachiIds: string[];
    sourceRefId: string;
    postingKey: string;
    kotiyanRefForCustomer: (customerId: string) => string;
    legacyKotiyanRefForCustomer: (customerId: string) => string;
  } {
    const cleanDate = (dateStr || getFormattedToday()).trim();
    const canonicalDateKey = toCanonicalDateKey(options?.canonicalDateKey || cleanDate) || '';
    const rawDateKey = cleanDate.replace(/\s+/g, '_');
    const sortedKachiIds = Array.from(
      new Set((options?.kachiIds || []).map((id) => String(id || '').trim()).filter(Boolean))
    ).sort();
    const scopeKey = (options?.scopeKey || canonicalDateKey || rawDateKey || 'today').trim();
    const effectiveDateToken = canonicalDateKey || rawDateKey;
    const sourceRefId =
      (options?.sourceRefId || '').trim() ||
      (sortedKachiIds.length > 0
        ? `ksrc_${scopeKey}__${sortedKachiIds.join(',')}`
        : `ksrc_${effectiveDateToken}`);
    const postingKey = sortedKachiIds.length > 0 ? `${scopeKey}::${sortedKachiIds.join(',')}` : scopeKey;

    return {
      canonicalDateKey,
      rawDateKey,
      scopeKey,
      sortedKachiIds,
      sourceRefId,
      postingKey,
      kotiyanRefForCustomer: (customerId: string) =>
        options?.explicitKotiyanRef || `kotiyan_${effectiveDateToken}_${customerId}`,
      legacyKotiyanRefForCustomer: (customerId: string) => `kotiyan_${rawDateKey}_${customerId}`,
    };
  }

  private isDueEntryMatchingKotiyan(
    entry: DueEntry,
    targetCustomerId: string,
    identity: ReturnType<StorageService['normalizeKotiyanPostingIdentity']>
  ): boolean {
    if (!entry || entry.isDeleted) return false;

    if (entry.kotiyanSourceRef && entry.kotiyanSourceRef === identity.sourceRefId) {
      return true;
    }
    const primaryRef = identity.kotiyanRefForCustomer(targetCustomerId);
    const legacyRef = identity.legacyKotiyanRefForCustomer(targetCustomerId);
    if (entry.kotiyanRef && (entry.kotiyanRef === primaryRef || entry.kotiyanRef === legacyRef)) {
      return true;
    }

    // Legacy canonical date reconciliation: e.g. `kotiyan_২৯_নভেম্বর_২০২৬_cust_1` matches `2026-11-29`
    if (
      entry.kotiyanRef &&
      entry.kotiyanRef.startsWith('kotiyan_') &&
      identity.canonicalDateKey
    ) {
      const custSuffix = `_${targetCustomerId}`;
      if (entry.kotiyanRef.endsWith(custSuffix)) {
        const refDatePart = entry.kotiyanRef.slice('kotiyan_'.length, entry.kotiyanRef.length - custSuffix.length).replace(/_/g, ' ');
        if (toCanonicalDateKey(refDatePart) === identity.canonicalDateKey) {
          return true;
        }
      }
    }

    // Kachi-level overlap guard: same Kachi + same customer cannot be posted twice even if date string changed
    if (
      identity.sortedKachiIds.length > 0 &&
      Array.isArray(entry.kotiyanKachiIds) &&
      entry.kotiyanKachiIds.length > 0 &&
      (!entry.customerId || entry.customerId === targetCustomerId)
    ) {
      const targetSet = new Set(identity.sortedKachiIds);
      if (entry.kotiyanKachiIds.some((kId) => targetSet.has(kId))) {
        return true;
      }
    }

    // Fallback reconciliation for older imported Kotiyan due entries without kotiyanRef
    if (
      identity.canonicalDateKey &&
      (entry.source === 'kotiyan' || (entry.description || '').trim().startsWith('দৈনিক খতিয়ান')) &&
      toCanonicalDateKey(entry.date) === identity.canonicalDateKey
    ) {
      return true;
    }

    return false;
  }

  private findActiveKotiyanPostingRecord(
    identity: ReturnType<StorageService['normalizeKotiyanPostingIdentity']>
  ): KotiyanBakiPostingRecord | null {
    const currentArotId = this.getActiveArotId();
    for (let i = this.kotiyanBakiPostings.length - 1; i >= 0; i--) {
      const rec = this.kotiyanBakiPostings[i];
      if (!rec || rec.status !== 'posted') continue;
      if (rec.arotId && currentArotId && rec.arotId !== currentArotId) continue;

      if (rec.sourceRefId === identity.sourceRefId || rec.postingKey === identity.postingKey) {
        return rec;
      }
      if (
        identity.sortedKachiIds.length === 0 &&
        rec.kachiIds.length === 0 &&
        ((identity.scopeKey && rec.scopeKey === identity.scopeKey) ||
          (identity.canonicalDateKey && rec.canonicalDateKey === identity.canonicalDateKey))
      ) {
        return rec;
      }
    }

    // Also detect if all requested kachiIds are already covered by active posted records for this Arot
    if (identity.sortedKachiIds.length > 0) {
      const postedKachiSet = new Set<string>();
      let lastCoveringRec: KotiyanBakiPostingRecord | null = null;
      for (const rec of this.kotiyanBakiPostings) {
        if (!rec || rec.status !== 'posted') continue;
        if (rec.arotId && currentArotId && rec.arotId !== currentArotId) continue;
        for (const kid of rec.kachiIds || []) {
          postedKachiSet.add(kid);
        }
        if (rec.kachiIds?.some((k) => identity.sortedKachiIds.includes(k))) {
          lastCoveringRec = rec;
        }
      }
      if (identity.sortedKachiIds.every((kid) => postedKachiSet.has(kid))) {
        return lastCoveringRec;
      }
    }
    return null;
  }

  public getKotiyanBakiPostings(): KotiyanBakiPostingRecord[] {
    const currentArotId = this.getActiveArotId();
    return this.kotiyanBakiPostings
      .filter((r) => !r.arotId || r.arotId === currentArotId)
      .map((r) => ({ ...r, kachiIds: [...(r.kachiIds || [])], entryIds: [...(r.entryIds || [])] }));
  }

  public getKotiyanBakiPostingStatus(
    items: Array<{ customerId?: string; customerName: string; totalAmount: number }>,
    dateStr: string,
    options?: { scopeKey?: string; canonicalDateKey?: string; kachiIds?: string[]; sourceRefId?: string }
  ): {
    isPosted: boolean;
    isInProgress: boolean;
    postingRecord: KotiyanBakiPostingRecord | null;
    sourceRefId: string;
    scopeKey: string;
    alreadyPostedCount: number;
    unpostedCount: number;
  } {
    const identity = this.normalizeKotiyanPostingIdentity(dateStr, options);
    const validItems = (items || []).filter((it) => (Number(it.totalAmount) || 0) > 0);
    const isInProgress =
      this.kotiyanTransferInFlightKeys.has(identity.sourceRefId) ||
      this.kotiyanTransferInFlightKeys.has(identity.scopeKey);
    const activeRec = this.findActiveKotiyanPostingRecord(identity);

    if (validItems.length === 0) {
      return {
        isPosted: false,
        isInProgress,
        postingRecord: activeRec,
        sourceRefId: identity.sourceRefId,
        scopeKey: identity.scopeKey,
        alreadyPostedCount: 0,
        unpostedCount: 0,
      };
    }

    let alreadyPostedCount = 0;
    let unpostedCount = 0;
    for (const item of validItems) {
      let targetId = item.customerId;
      if (!targetId) {
        const found = this.findCustomerByNameOrCode(item.customerName);
        if (found) targetId = found.customerId;
      }
      if (!targetId) {
        unpostedCount++;
        continue;
      }
      const ledger = this.getDueLedger(targetId);
      const matched = ledger.dueEntries.some((d) => this.isDueEntryMatchingKotiyan(d, targetId!, identity));
      if (matched) {
        alreadyPostedCount++;
      } else {
        unpostedCount++;
      }
    }

    const isPosted = Boolean(activeRec) || (validItems.length > 0 && unpostedCount === 0);
    return {
      isPosted,
      isInProgress,
      postingRecord: activeRec,
      sourceRefId: identity.sourceRefId,
      scopeKey: identity.scopeKey,
      alreadyPostedCount,
      unpostedCount,
    };
  }

  public isKotiyanTransferred(
    customerId: string,
    kotiyanRef: string,
    dateStr?: string,
    options?: { scopeKey?: string; canonicalDateKey?: string; kachiIds?: string[]; sourceRefId?: string }
  ): boolean {
    if (!customerId) return false;
    const ledger = this.getDueLedger(customerId);
    if (kotiyanRef && ledger.dueEntries.some((d) => !d.isDeleted && d.kotiyanRef === kotiyanRef)) {
      return true;
    }
    if (dateStr || options) {
      const identity = this.normalizeKotiyanPostingIdentity(dateStr || '', {
        ...options,
        explicitKotiyanRef: kotiyanRef || undefined,
      });
      return ledger.dueEntries.some((d) => this.isDueEntryMatchingKotiyan(d, customerId, identity));
    }
    return false;
  }

  public transferKotiyanToDue(
    customerId: string,
    customerName: string,
    amount: number,
    dateStr: string,
    kotiyanRef: string,
    options?: { scopeKey?: string; canonicalDateKey?: string; kachiIds?: string[]; sourceRefId?: string }
  ): { success: boolean; message: string; alreadyTransferred?: boolean; alreadyInProgress?: boolean } {
    if (!this.canUseKotiyanToBaki()) {
      return {
        success: false,
        message: 'অননুমোদিত: স্টাফ অ্যাকাউন্ট থেকে খতিয়ান বাকি হিসাবে পাঠানো যাবে না।',
      };
    }

    const cleanAmount = Math.round(Number(amount || 0) * 100) / 100;
    if (cleanAmount <= 0 || isNaN(cleanAmount)) {
      return {
        success: false,
        message: `${customerName}-এর খতিয়ানের টাকা শূন্য বা অকার্যকর, বাকি এন্ট্রি করা যায়নি।`,
      };
    }

    const identity = this.normalizeKotiyanPostingIdentity(dateStr, {
      ...options,
      explicitKotiyanRef: kotiyanRef || undefined,
    });
    const inFlightKey = `single_${customerId || customerName.trim().toLowerCase()}_${identity.sourceRefId}`;
    if (this.kotiyanTransferInFlightKeys.has(inFlightKey)) {
      return {
        success: false,
        alreadyInProgress: true,
        message: 'বাকি এন্ট্রি প্রক্রিয়াধীন রয়েছে। অনুগ্রহ করে অপেক্ষা করুন।',
      };
    }
    this.kotiyanTransferInFlightKeys.add(inFlightKey);

    const backupLedgersSnapshot = JSON.stringify(this.dueLedgersMap);
    const backupPostingsSnapshot = JSON.stringify(this.kotiyanBakiPostings);

    try {
      let targetCustomerId = customerId;
      if (!targetCustomerId) {
        const found = this.findCustomerByNameOrCode(customerName);
        if (found) {
          targetCustomerId = found.customerId;
        } else {
          const created = this.getOrCreateCustomer(customerName);
          targetCustomerId = created.customerId;
        }
      }
      const ledger = this.getDueLedger(targetCustomerId);
      const existing = ledger.dueEntries.find((d) =>
        this.isDueEntryMatchingKotiyan(d, targetCustomerId, identity)
      );
      if (existing) {
        return {
          success: false,
          alreadyTransferred: true,
          message: `সতর্কতা: ${customerName}-এর খতিয়ানের হিসাব (৳ ${toBengaliNumber(cleanAmount)}) ইতিমধ্যে বাকি হিসাবে এন্ট্রি করা হয়েছে!`
        };
      }

      const finalRef = kotiyanRef || identity.kotiyanRefForCustomer(targetCustomerId);
      const postingId = generateUniqueId('kpost');
      const newDue: DueEntry = {
        id: 'due_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
        customerId: targetCustomerId,
        serial: ledger.dueEntries.length + 1,
        date: dateStr || getFormattedToday(),
        amount: cleanAmount,
        description: `দৈনিক খতিয়ান - ${dateStr || getFormattedToday()}`,
        kotiyanRef: finalRef,
        kotiyanSourceRef: identity.sourceRefId,
        kotiyanScopeKey: identity.scopeKey,
        kotiyanKachiIds: identity.sortedKachiIds.length > 0 ? [...identity.sortedKachiIds] : undefined,
        kotiyanPostingId: postingId,
        source: 'kotiyan',
        createdAt: new Date().toISOString()
      };
      ledger.dueEntries.push(newDue);

      this.kotiyanBakiPostings.push({
        postingId,
        postingKey: `${identity.postingKey}::${targetCustomerId}`,
        sourceRefId: `${identity.sourceRefId}::${targetCustomerId}`,
        arotId: this.getActiveArotId(),
        scopeKey: identity.scopeKey,
        canonicalDateKey: identity.canonicalDateKey,
        dateDisplay: dateStr || getFormattedToday(),
        kachiIds: [...identity.sortedKachiIds],
        totalAmount: cleanAmount,
        customerCount: 1,
        entryIds: [newDue.id],
        postedAt: newDue.createdAt,
        postedBy: this.getActiveAuthorName() || 'অ্যাডমিন',
        status: 'posted',
      });

      this.saveDueLedgers();
      this.saveKotiyanBakiPostings();

      return {
        success: true,
        alreadyTransferred: false,
        message: `সফল: ${customerName}-এর খতিয়ানের ৳ ${toBengaliNumber(cleanAmount)} বাকি হিসাবে সফলভাবে যুক্ত হয়েছে!`
      };
    } catch (err) {
      console.error('Error in single transfer Kotiyan to Due:', err);
      try {
        this.dueLedgersMap = JSON.parse(backupLedgersSnapshot);
        this.kotiyanBakiPostings = JSON.parse(backupPostingsSnapshot);
        this.dueSummaryCache.clear();
      } catch {
        // ignore rollback parse error
      }
      return {
        success: false,
        message: 'ত্রুটি: বাকি হিসাব এন্ট্রি সম্পন্ন হয়নি। পুনরায় চেষ্টা করুন।',
      };
    } finally {
      this.kotiyanTransferInFlightKeys.delete(inFlightKey);
    }
  }

  public areAllKotiyanTotalsTransferred(
    items: Array<{ customerId?: string; customerName: string; totalAmount: number }>,
    dateStr: string,
    options?: { scopeKey?: string; canonicalDateKey?: string; kachiIds?: string[]; sourceRefId?: string }
  ): boolean {
    return this.getKotiyanBakiPostingStatus(items, dateStr, options).isPosted;
  }

  public transferAllKotiyanTotalsToDue(
    items: Array<{ customerId?: string; customerName: string; totalAmount: number }>,
    dateStr: string,
    options?: { scopeKey?: string; canonicalDateKey?: string; kachiIds?: string[]; sourceRefId?: string }
  ): {
    success: boolean;
    alreadyTransferred?: boolean;
    alreadyInProgress?: boolean;
    postingId?: string;
    sourceRefId?: string;
    transferredCount: number;
    skippedCount: number;
    totalTransferredAmount: number;
    message: string;
  } {
    if (!this.canUseKotiyanToBaki()) {
      return {
        success: false,
        transferredCount: 0,
        skippedCount: items.length,
        totalTransferredAmount: 0,
        message: 'অননুমোদিত: স্টাফ অ্যাকাউন্ট থেকে খতিয়ান বাকি হিসাবে পাঠানো যাবে না।',
      };
    }
    const validItems = items.filter((it) => (Number(it.totalAmount) || 0) > 0);
    if (validItems.length === 0) {
      return {
        success: false,
        transferredCount: 0,
        skippedCount: 0,
        totalTransferredAmount: 0,
        message: 'আজকের খতিয়ানে কোনো পাইকারের আদায়যোগ্য মোট টাকা নেই।'
      };
    }

    const identity = this.normalizeKotiyanPostingIdentity(dateStr, options);
    if (
      this.kotiyanTransferInFlightKeys.has(identity.sourceRefId) ||
      this.kotiyanTransferInFlightKeys.has(identity.scopeKey)
    ) {
      return {
        success: false,
        alreadyInProgress: true,
        sourceRefId: identity.sourceRefId,
        transferredCount: 0,
        skippedCount: validItems.length,
        totalTransferredAmount: 0,
        message: 'খতিয়ান থেকে বাকি এন্ট্রি প্রক্রিয়াধীন রয়েছে। অনুগ্রহ করে অপেক্ষা করুন।'
      };
    }

    const existingPosting = this.findActiveKotiyanPostingRecord(identity);
    if (existingPosting) {
      return {
        success: false,
        alreadyTransferred: true,
        postingId: existingPosting.postingId,
        sourceRefId: identity.sourceRefId,
        transferredCount: 0,
        skippedCount: validItems.length,
        totalTransferredAmount: 0,
        message: 'সতর্কতা: এই খতিয়ানের হিসাব ইতিমধ্যেই বাকি হিসাবে এন্ট্রি করা হয়েছে! একই খতিয়ান পুনরায় পাঠানো যাবে না।'
      };
    }

    this.kotiyanTransferInFlightKeys.add(identity.sourceRefId);
    this.kotiyanTransferInFlightKeys.add(identity.scopeKey);

    // Save atomic snapshots to rollback cleanly if any error occurs
    const backupLedgersSnapshot = JSON.stringify(this.dueLedgersMap);
    const backupPostingsSnapshot = JSON.stringify(this.kotiyanBakiPostings);

    try {
      const postingId = generateUniqueId('kpost');
      const nowIso = new Date().toISOString();
      let count = 0;
      let totalTransferredAmount = 0;
      const createdEntryIds: string[] = [];

      for (const item of validItems) {
        let targetCustomerId = item.customerId;
        if (!targetCustomerId) {
          const found = this.findCustomerByNameOrCode(item.customerName);
          if (found) {
            targetCustomerId = found.customerId;
          } else {
            const created = this.getOrCreateCustomer(item.customerName);
            targetCustomerId = created.customerId;
          }
        }

        const ledger = this.getDueLedger(targetCustomerId);
        const alreadyExists = ledger.dueEntries.some((d) =>
          this.isDueEntryMatchingKotiyan(d, targetCustomerId!, identity)
        );

        if (!alreadyExists) {
          const newDue: DueEntry = {
            id: 'due_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
            customerId: targetCustomerId,
            serial: ledger.dueEntries.length + 1,
            date: dateStr || getFormattedToday(),
            amount: Math.round(Number(item.totalAmount || 0) * 100) / 100,
            description: `দৈনিক খতিয়ান - ${dateStr || getFormattedToday()}`,
            kotiyanRef: identity.kotiyanRefForCustomer(targetCustomerId),
            kotiyanSourceRef: identity.sourceRefId,
            kotiyanScopeKey: identity.scopeKey,
            kotiyanKachiIds: identity.sortedKachiIds.length > 0 ? [...identity.sortedKachiIds] : undefined,
            kotiyanPostingId: postingId,
            source: 'kotiyan',
            createdAt: nowIso
          };
          ledger.dueEntries.push(newDue);
          createdEntryIds.push(newDue.id);
          count++;
          totalTransferredAmount += newDue.amount;
        }
      }

      if (count === 0) {
        return {
          success: false,
          alreadyTransferred: true,
          sourceRefId: identity.sourceRefId,
          transferredCount: 0,
          skippedCount: validItems.length,
          totalTransferredAmount: 0,
          message: 'সতর্কতা: আজকের খতিয়ানের সব পাইকারের হিসাব ইতিমধ্যে বাকি হিসাবে এন্ট্রি করা হয়েছে!'
        };
      }

      const cleanGrandTotal = Math.round(totalTransferredAmount * 100) / 100;
      this.kotiyanBakiPostings.push({
        postingId,
        postingKey: identity.postingKey,
        sourceRefId: identity.sourceRefId,
        arotId: this.getActiveArotId(),
        scopeKey: identity.scopeKey,
        canonicalDateKey: identity.canonicalDateKey,
        dateDisplay: dateStr || getFormattedToday(),
        kachiIds: [...identity.sortedKachiIds],
        totalAmount: cleanGrandTotal,
        customerCount: count,
        entryIds: createdEntryIds,
        postedAt: nowIso,
        postedBy: this.getActiveAuthorName() || 'অ্যাডমিন',
        status: 'posted',
      });

      this.saveDueLedgers();
      this.saveKotiyanBakiPostings();

      return {
        success: true,
        alreadyTransferred: false,
        postingId,
        sourceRefId: identity.sourceRefId,
        transferredCount: count,
        skippedCount: validItems.length - count,
        totalTransferredAmount: cleanGrandTotal,
        message: `সফল: মোট ${toBengaliNumber(count)} জন পাইকারের খতিয়ান মোট (৳ ${toBengaliNumber(cleanGrandTotal.toLocaleString('en-US'))}) বাকি হিসাবে সফলভাবে এন্ট্রি করা হয়েছে!`
      };
    } catch (err) {
      console.error('Error in batch transfer Kotiyan to Due:', err);
      try {
        this.dueLedgersMap = JSON.parse(backupLedgersSnapshot);
        this.kotiyanBakiPostings = JSON.parse(backupPostingsSnapshot);
        this.dueSummaryCache.clear();
        this.saveDueLedgers();
        this.saveKotiyanBakiPostings();
      } catch (rollbackErr) {
        console.error('Rollback failed:', rollbackErr);
      }
      return {
        success: false,
        transferredCount: 0,
        skippedCount: validItems.length,
        totalTransferredAmount: 0,
        message: 'ত্রুটি: বাকি হিসাব এন্ট্রি করার সময় একটি সমস্যা হয়েছে। ডাটা পূর্বাবস্থায় ফিরিয়ে নেওয়া হয়েছে — পুনরায় চেষ্টা করুন।'
      };
    } finally {
      this.kotiyanTransferInFlightKeys.delete(identity.sourceRefId);
      this.kotiyanTransferInFlightKeys.delete(identity.scopeKey);
    }
  }

  public reopenPostedKotiyanForCorrection(
    postingIdOrScopeKey: string,
    reason?: string
  ): { success: boolean; removedEntries: number; message: string } {
    if (!this.canUseKotiyanToBaki() || !this.canPerformAction('kotiyan', 'manage')) {
      return {
        success: false,
        removedEntries: 0,
        message: 'অননুমোদিত: খতিয়ান বাকি এন্ট্রি বাতিল বা সংশোধনের অনুমতি নেই।',
      };
    }
    const sess = authService.getSession();
    if (sess && sess.user.role !== 'platform_super_admin' && sess.user.role !== 'arot_admin') {
      return {
        success: false,
        removedEntries: 0,
        message: 'অননুমোদিত: শুধুমাত্র আড়ত অ্যাডমিন বা সুপার অ্যাডমিন এই সংশোধন করতে পারবেন।',
      };
    }

    const activeArotId = this.getActiveArotId();
    const rec = this.kotiyanBakiPostings.find(
      (r) =>
        r.status === 'posted' &&
        (!r.arotId || r.arotId === activeArotId) &&
        (r.postingId === postingIdOrScopeKey ||
          r.sourceRefId === postingIdOrScopeKey ||
          r.scopeKey === postingIdOrScopeKey)
    );
    if (!rec) {
      return {
        success: false,
        removedEntries: 0,
        message: 'সংশোধনের জন্য কোনো সক্রিয় খতিয়ান পোস্ট রেকর্ড পাওয়া যায়নি।',
      };
    }

    const nowIso = new Date().toISOString();
    const actor = this.getActiveAuthorName() || 'অ্যাডমিন';
    const entryIdSet = new Set(rec.entryIds || []);
    let removedEntries = 0;

    for (const ledger of Object.values(this.dueLedgersMap)) {
      for (const due of ledger.dueEntries || []) {
        if (due.isDeleted) continue;
        const matchesBatch =
          (due.kotiyanPostingId && due.kotiyanPostingId === rec.postingId) ||
          entryIdSet.has(due.id) ||
          (due.kotiyanSourceRef && due.kotiyanSourceRef === rec.sourceRefId);
        if (matchesBatch) {
          due.isDeleted = true;
          due.deletedAt = nowIso;
          due.deletedBy = actor;
          removedEntries++;
        }
      }
    }

    rec.status = 'corrected';
    rec.correctedAt = nowIso;
    rec.correctedBy = actor;
    rec.correctionReason = (reason || 'অ্যাডমিন কর্তৃক সংশোধন').trim();

    this.saveDueLedgers();
    this.saveKotiyanBakiPostings();

    return {
      success: true,
      removedEntries,
      message: `সফল: পূর্বের ভুল বাকি এন্ট্রি (${toBengaliNumber(removedEntries)}টি) বাতিল করা হয়েছে। এখন সংশোধিত খতিয়ান পুনরায় বাকি হিসাবে পাঠানো যাবে।`,
    };
  }

  public getWholesalerDueSummary(customerId: string): {
    totalDue: number;
    totalPaid: number;
    balance: number;
    status: 'unpaid' | 'partial' | 'cleared';
  } {
    const cached = this.dueSummaryCache.get(customerId);
    if (cached) {
      return cached;
    }

    const ledger = this.getDueLedger(customerId);
    const totalDue = (ledger.dueEntries || [])
      .filter((d) => !d.isDeleted)
      .reduce((sum, d) => sum + (Number(d.amount) || 0), 0);
    const totalPaid = (ledger.paymentEntries || [])
      .filter((p) => !p.isDeleted)
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const balance = Math.round((totalDue - totalPaid) * 100) / 100;

    let status: 'unpaid' | 'partial' | 'cleared' = 'cleared';
    if (totalDue <= 0 && totalPaid <= 0) {
      status = 'cleared';
    } else if (totalPaid <= 0 && totalDue > 0) {
      status = 'unpaid';
    } else if (balance > 0) {
      status = 'partial';
    } else {
      status = 'cleared';
    }

    const result = {
      totalDue: Math.round(totalDue * 100) / 100,
      totalPaid: Math.round(totalPaid * 100) / 100,
      balance,
      status
    };

    this.dueSummaryCache.set(customerId, result);
    return result;
  }

  public getOverallDueSummary(): {
    totalDue: number;
    totalPaid: number;
    totalBalance: number;
    totalWholesalersWithDue: number;
    unpaidCount: number;
    partialCount: number;
    clearedCount: number;
  } {
    const cacheKey = `${this.dueDataVersion}|${this.customerDataVersion}|${this.customers.length}|${this.getActiveArotId()}`;
    if (this.overallDueSummaryCache && this.overallDueSummaryCache.key === cacheKey) {
      return this.overallDueSummaryCache.value;
    }

    const customers = this.getCustomers();
    let totalDue = 0;
    let totalPaid = 0;
    let totalBalance = 0;
    let totalWholesalersWithDue = 0;
    let unpaidCount = 0;
    let partialCount = 0;
    let clearedCount = 0;

    for (let i = 0; i < customers.length; i++) {
      const cust = customers[i];
      const summary = this.getWholesalerDueSummary(cust.customerId);
      if (summary.totalDue > 0 || summary.totalPaid > 0) {
        totalWholesalersWithDue++;
      }
      totalDue += summary.totalDue;
      totalPaid += summary.totalPaid;
      totalBalance += summary.balance;

      if (summary.status === 'unpaid') unpaidCount++;
      else if (summary.status === 'partial') partialCount++;
      else if (summary.status === 'cleared') clearedCount++;
    }

    const res = {
      totalDue: Math.round(totalDue * 100) / 100,
      totalPaid: Math.round(totalPaid * 100) / 100,
      totalBalance: Math.round(totalBalance * 100) / 100,
      totalWholesalersWithDue,
      unpaidCount,
      partialCount,
      clearedCount
    };
    this.overallDueSummaryCache = { key: cacheKey, value: res };
    return res;
  }

  public getSelectedBakiCustomerId(): string | null {
    return this.selectedBakiCustomerId;
  }

  public setSelectedBakiCustomerId(id: string | null): void {
    this.selectedBakiCustomerId = id;
  }

  public getBakiStatusFilter(): DueStatusFilter {
    return this.bakiStatusFilter;
  }

  public setBakiStatusFilter(filter: DueStatusFilter): void {
    this.bakiStatusFilter = filter;
  }

  public getBakiSearchQuery(): string {
    return this.bakiSearchQuery;
  }

  public setBakiSearchQuery(q: string): void {
    this.bakiSearchQuery = q;
  }

  public correctKotiyanTransferredDate(
    oldDateStr: string,
    newDateStr: string
  ): { success: boolean; count: number; message: string } {
    if (!this.canUseKotiyanToBaki()) {
      return {
        success: false,
        count: 0,
        message: 'অননুমোদিত: স্টাফ অ্যাকাউন্ট থেকে খতিয়ানের তারিখ সংশোধন করা যাবে না।',
      };
    }
    if (!oldDateStr || !newDateStr || oldDateStr.trim() === newDateStr.trim()) {
      return { success: false, count: 0, message: 'অনুগ্রহ করে সঠিক পুরাতন ও নতুন তারিখ প্রদান করুন।' };
    }
    const oldKey = oldDateStr.trim().replace(/\s+/g, '_');
    const oldCanon = toCanonicalDateKey(oldDateStr.trim());
    const newCanon = toCanonicalDateKey(newDateStr.trim());
    const newKey = newCanon || newDateStr.trim().replace(/\s+/g, '_');
    const targetPrefix = `kotiyan_${oldKey}_`;
    const canonPrefix = oldCanon ? `kotiyan_${oldCanon}_` : '';

    let updatedCount = 0;
    for (const ledger of Object.values(this.dueLedgersMap)) {
      for (const due of ledger.dueEntries) {
        if (due.isDeleted) continue;
        const matchByPrefix = due.kotiyanRef && (due.kotiyanRef.startsWith(targetPrefix) || (canonPrefix && due.kotiyanRef.startsWith(canonPrefix)));
        const matchByCanon =
          !matchByPrefix &&
          oldCanon &&
          (due.source === 'kotiyan' || Boolean(due.kotiyanRef?.startsWith('kotiyan_'))) &&
          toCanonicalDateKey(due.date) === oldCanon;
        if (matchByPrefix || matchByCanon) {
          const custId = due.customerId || ledger.customerId;
          due.date = newDateStr.trim();
          due.description = `দৈনিক খতিয়ান - ${newDateStr.trim()}`;
          due.kotiyanRef = `kotiyan_${newKey}_${custId}`;
          updatedCount++;
        }
      }
    }

    for (const rec of this.kotiyanBakiPostings) {
      if (rec.status !== 'posted') continue;
      if (rec.dateDisplay.trim() === oldDateStr.trim() || (oldCanon && rec.canonicalDateKey === oldCanon)) {
        rec.dateDisplay = newDateStr.trim();
        if (newCanon) rec.canonicalDateKey = newCanon;
      }
    }

    if (updatedCount > 0) {
      this.saveDueLedgers();
      this.saveKotiyanBakiPostings();
      return {
        success: true,
        count: updatedCount,
        message: `সফল: খতিয়ানের ${toBengaliNumber(updatedCount)} টি বাকি রেকর্ডের তারিখ সফলভাবে "${toBengaliNumber(newDateStr)}" এ সংশোধন করা হয়েছে!`
      };
    }

    return {
      success: false,
      count: 0,
      message: `সতর্কতা: "${oldDateStr}" তারিখের কোনো খতিয়ান ট্রান্সফার রেকর্ড পাওয়া যায়নি।`
    };
  }

  // --- Cash Khata (ক্যাশ খাতা) Operations ---
  public getCashReceipts(dateFilter?: string): CashKhataReceipt[] {
    const active = this.cashReceipts.filter((r) => !r.isDeleted);
    if (dateFilter && dateFilter.trim()) {
      return active.filter((r) => r.date === dateFilter.trim()).map((r) => ({ ...r }));
    }
    return active.map((r) => ({ ...r }));
  }

  public addCashReceipt(receipt: {
    customerId: string;
    customerName: string;
    customerCode?: string;
    amount: number;
    date?: string;
    description?: string;
    status?: 'received' | 'pending';
    recordedBy?: string;
  }): CashKhataReceipt {
    const cust = this.findCustomerById(receipt.customerId) || this.findCustomerByNameOrCode(receipt.customerName);
    const newReceipt: CashKhataReceipt = {
      id: 'cr_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
      date: receipt.date || getFormattedToday(),
      customerId: cust ? cust.customerId : receipt.customerId,
      customerCode: cust ? cust.customerCode : receipt.customerCode || '---',
      customerName: cust ? cust.name : receipt.customerName,
      amount: Math.round(Number(receipt.amount || 0) * 100) / 100,
      description: (receipt.description || 'নগদ আদায়').trim(),
      status: receipt.status || 'received',
      isTransferredToDue: false,
      recordedBy: receipt.recordedBy || this.getActiveAuthorName(),
      createdAt: new Date().toISOString()
    };
    this.cashReceipts.unshift(newReceipt);
    this.saveCashReceipts();
    return newReceipt;
  }

  public updateCashReceipt(id: string, updates: Partial<CashKhataReceipt>): boolean {
    const idx = this.cashReceipts.findIndex((r) => r.id === id);
    if (idx === -1) return false;
    const current = this.cashReceipts[idx];
    this.cashReceipts[idx] = {
      ...current,
      ...updates
    };
    this.saveCashReceipts();
    return true;
  }

  public deleteCashReceipt(id: string): boolean {
    if (!this.canPerformAction('cash', 'delete')) {
      console.warn('Unauthorized: Missing permission to delete cash receipts.');
      return false;
    }
    const target = this.cashReceipts.find((r) => r.id === id);
    if (!target) return false;
    target.isDeleted = true;
    target.deletedAt = new Date().toISOString();
    target.deletedBy = this.getActiveAuthorName();
    this.recordAudit('DELETE_CASH_RECEIPT', id, { ...target }, null);
    this.saveCashReceipts();
    return true;
  }

  public restoreCashReceipt(id: string): boolean {
    if (!this.canPerformAction('restore', 'restore')) return false;
    const target = this.cashReceipts.find((r) => r.id === id);
    if (!target) return false;
    target.isDeleted = false;
    target.deletedAt = undefined;
    target.deletedBy = undefined;
    target.updatedAt = new Date().toISOString();
    this.recordAudit('RESTORE_CASH_RECEIPT', id, null, { ...target });
    this.saveCashReceipts();
    return true;
  }

  public getCashExpenses(dateFilter?: string): CashKhataExpense[] {
    const active = this.cashExpenses.filter((e) => !e.isDeleted);
    if (dateFilter && dateFilter.trim()) {
      return active.filter((e) => e.date === dateFilter.trim()).map((e) => ({ ...e }));
    }
    return active.map((e) => ({ ...e }));
  }

  public addCashExpense(expense: {
    category?: string;
    description: string;
    amount: number;
    date?: string;
    expenseType?: 'daily' | 'howlad' | 'chalan_payment';
    chalanRef?: string;
    note?: string;
    recordedBy?: string;
  }): CashKhataExpense {
    const rawCategory = (expense.category || 'দৈনিক খরচ').trim();
    let computedType = expense.expenseType;
    if (!computedType) {
      if (rawCategory === 'হাওলাত' || (expense.description && expense.description.includes('হাওলাত'))) {
        computedType = 'howlad';
      } else if (rawCategory.includes('চালান') || (expense.description && expense.description.includes('চালান'))) {
        computedType = 'chalan_payment';
      } else {
        computedType = 'daily';
      }
    }
    const newExpense: CashKhataExpense = {
      id: 'ce_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
      date: expense.date ? toDisplayDate(expense.date) : getFormattedToday(),
      category: rawCategory,
      description: (expense.description || '').trim(),
      amount: Math.round(Number(expense.amount || 0) * 100) / 100,
      expenseType: computedType,
      chalanRef: expense.chalanRef ? expense.chalanRef.trim() : undefined,
      note: expense.note ? expense.note.trim() : undefined,
      recordedBy: expense.recordedBy || this.getActiveAuthorName(),
      createdAt: new Date().toISOString()
    };
    this.cashExpenses.unshift(newExpense);
    this.saveCashExpenses();
    return newExpense;
  }

  public updateCashExpense(id: string, updates: Partial<CashKhataExpense>): boolean {
    const idx = this.cashExpenses.findIndex((e) => e.id === id);
    if (idx === -1) return false;
    const current = this.cashExpenses[idx];
    this.cashExpenses[idx] = {
      ...current,
      ...updates
    };
    this.saveCashExpenses();
    return true;
  }

  public deleteCashExpense(id: string): boolean {
    if (!this.canPerformAction('cash', 'delete')) {
      console.warn('Unauthorized: Missing permission to delete cash expenses.');
      return false;
    }
    const target = this.cashExpenses.find((e) => e.id === id);
    if (!target) return false;
    target.isDeleted = true;
    target.deletedAt = new Date().toISOString();
    target.deletedBy = this.getActiveAuthorName();
    this.recordAudit('DELETE_CASH_EXPENSE', id, { ...target }, null);
    this.saveCashExpenses();
    return true;
  }

  public restoreCashExpense(id: string): boolean {
    if (!this.canPerformAction('restore', 'restore')) return false;
    const target = this.cashExpenses.find((e) => e.id === id);
    if (!target) return false;
    target.isDeleted = false;
    target.deletedAt = undefined;
    target.deletedBy = undefined;
    target.updatedAt = new Date().toISOString();
    this.recordAudit('RESTORE_CASH_EXPENSE', id, null, { ...target });
    this.saveCashExpenses();
    return true;
  }

  public getCashKhataSummary(dateFilter?: string): CashKhataSummary {
    const receipts = this.getCashReceipts(dateFilter);
    const expenses = this.getCashExpenses(dateFilter);

    const totalReceived = receipts
      .filter((r) => r.status === 'received')
      .reduce((sum, r) => sum + (Number(r.amount) || 0), 0);

    const totalPending = receipts
      .filter((r) => r.status === 'pending')
      .reduce((sum, r) => sum + (Number(r.amount) || 0), 0);

    const totalExpense = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const netCash = totalReceived - totalExpense;

    const allReceived = this.cashReceipts
      .filter((r) => r.status === 'received')
      .reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    const allExpense = this.cashExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const cumulativeBalance = allReceived - allExpense;

    return {
      totalReceived: Math.round(totalReceived * 100) / 100,
      totalExpense: Math.round(totalExpense * 100) / 100,
      netCash: Math.round(netCash * 100) / 100,
      cumulativeBalance: Math.round(cumulativeBalance * 100) / 100,
      totalPending: Math.round(totalPending * 100) / 100
    };
  }

  public transferCashKhataPaymentsToDue(dateFilter?: string): {
    success: boolean;
    transferredCount: number;
    totalAmount: number;
    message: string;
    alreadyTransferred?: boolean;
  } {
    let eligible = this.cashReceipts.filter(
      (r) => r.status === 'received' && !r.isTransferredToDue && Number(r.amount) > 0
    );
    if (dateFilter && dateFilter.trim()) {
      eligible = eligible.filter((r) => r.date === dateFilter.trim());
    }

    if (eligible.length === 0) {
      const alreadyDone = this.cashReceipts.some(
        (r) => r.status === 'received' && r.isTransferredToDue && (!dateFilter || r.date === dateFilter.trim())
      );
      return {
        success: false,
        alreadyTransferred: alreadyDone,
        transferredCount: 0,
        totalAmount: 0,
        message: alreadyDone
          ? 'সতর্কতা: নির্বাচিত তারিখের সকল পাইকারের নগদ জমা ইতিমধ্যে বাকি লেজারে ট্রান্সফার করা হয়েছে!'
          : 'কোনো অপেক্ষমাণ আসল আদায়কৃত জমা পাওয়া যায়নি যা বাকি হিসাবে পাঠানো সম্ভব।'
      };
    }

    let transferredCount = 0;
    let totalAmount = 0;
    const nowIso = new Date().toISOString();

    for (const item of eligible) {
      let targetCustomerId = item.customerId;
      if (!targetCustomerId) {
        const found = this.findCustomerByNameOrCode(item.customerName);
        if (found) targetCustomerId = found.customerId;
        else {
          const created = this.getOrCreateCustomer(item.customerName);
          targetCustomerId = created.customerId;
        }
      }

      const ledger = this.getDueLedger(targetCustomerId);
      const newEntry: PaymentEntry = {
        id: 'pay_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
        customerId: targetCustomerId,
        serial: ledger.paymentEntries.length + 1,
        date: item.date || getFormattedToday(),
        amount: Math.round(Number(item.amount || 0) * 100) / 100,
        description: item.description
          ? `ক্যাশ খাতা জমা: ${item.description}`
          : 'ক্যাশ খাতা থেকে আদায়কৃত নগদ জমা',
        cashKhataRef: item.id,
        createdAt: nowIso
      };
      ledger.paymentEntries.push(newEntry);

      item.isTransferredToDue = true;
      item.transferredAt = nowIso;
      transferredCount++;
      totalAmount += newEntry.amount;
    }

    this.saveDueLedgers();
    this.saveCashReceipts();

    return {
      success: true,
      transferredCount,
      totalAmount: Math.round(totalAmount * 100) / 100,
      message: `সফল: মোট ${toBengaliNumber(transferredCount)} টি জমার এন্ট্রি (৳ ${toBengaliNumber(
        totalAmount.toLocaleString('en-US')
      )}) পাইকারদের বাকি লেজারে সফলভাবে যোগ হয়েছে!`
    };
  }

  public getKachis(dateFilter?: string | { fromDate?: string; toDate?: string }): Kachi[] {
    const list = this.kachis.filter((k) => !k.isVoided);
    if (!dateFilter) {
      return list;
    }
    if (typeof dateFilter === 'object') {
      const f = toCanonicalDateKey(dateFilter.fromDate || '');
      const t = toCanonicalDateKey(dateFilter.toDate || '');
      if (!f && !t) return list;
      const start = f || t;
      const end = t || f;
      const [minKey, maxKey] = start <= end ? [start, end] : [end, start];
      return list.filter((k) => {
        const kachiKey = toCanonicalDateKey(k.date || k.createdAt);
        return Boolean(kachiKey && kachiKey >= minKey && kachiKey <= maxKey);
      });
    }
    if (dateFilter.trim() === '' || dateFilter === 'all') {
      return list;
    }
    const filterKey = toCanonicalDateKey(dateFilter);
    if (!filterKey) return list;
    return list.filter((k) => {
      const kachiKey = toCanonicalDateKey(k.date || k.createdAt);
      return kachiKey === filterKey;
    });
  }

  public getAllKachis(): Kachi[] {
    return this.kachis;
  }

  private ensureKachiIndex(): void {
    if (
      this.indexedKachisRef === this.kachis &&
      this.indexedKachisLen === this.kachis.length &&
      this.indexedKachiVer === this.kachiDataVersion
    ) {
      return;
    }
    this.kachiByIdMap.clear();
    for (let i = 0; i < this.kachis.length; i++) {
      const k = this.kachis[i];
      if (k && k.id) {
        this.kachiByIdMap.set(k.id, k);
      }
    }
    this.indexedKachisRef = this.kachis;
    this.indexedKachisLen = this.kachis.length;
    this.indexedKachiVer = this.kachiDataVersion;
  }

  public setKachis(kachis: Kachi[]): void {
    this.kachis = kachis;
    this.kachis.forEach((k) => this.markKachiDirty(k.id));
    this.saveKachis();
  }

  public findKachiById(id: string): Kachi | undefined {
    if (!id) return undefined;
    this.ensureKachiIndex();
    return this.kachiByIdMap.get(id);
  }

  public addKachi(name: string, date?: string, assignedStaffName?: string): Kachi {
    const finalName = (name || '').trim() || 'নতুন কাঁচি';
    const newKachiId = generateUniqueId('kachi');
    const sess = authService.getSession();
    const staff =
      sess && (sess.user.role === 'staff' || sess.user.role === 'moderator')
        ? sess.user.displayName.trim()
        : (assignedStaffName || '').trim() || this.getActiveAuthorName();
    const rowId = generateUniqueId('r');
    const nowIso = new Date().toISOString();
    const currentArotId = this.getActiveArotId();
    const initialRow: KachiRow = {
      id: rowId,
      entryId: rowId,
      kachiId: newKachiId,
      arotId: currentArotId,
      customerId: '',
      customer: '',
      quantity: '',
      rate: '',
      total: 0,
      isVoided: false,
      status: 'active',
      staffId: staff,
      recordedBy: staff,
      createdBy: sess ? sess.user.displayName.trim() : staff,
      createdByUserId: sess ? sess.user.userId : undefined,
      createdByUsername: sess ? sess.user.username : undefined,
      version: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
      syncedToCloud: false,
      syncPending: true,
      idempotencyKey: `row_${rowId}_v1_CREATE`,
    };
    const newKachi: Kachi = {
      id: newKachiId,
      kachiId: newKachiId,
      name: finalName,
      date: date ? toDisplayDate(date) : getFormattedToday(),
      createdAt: nowIso,
      updatedAt: nowIso,
      arotId: currentArotId,
      assignedStaffName: staff,
      assignedStaffId:
        sess && (sess.user.role === 'staff' || sess.user.role === 'moderator')
          ? sess.user.userId
          : 'staff_' + staff,
      createdBy: sess ? sess.user.displayName.trim() : staff,
      createdByUserId: sess ? sess.user.userId : undefined,
      createdByUsername: sess ? sess.user.username : undefined,
      version: 1,
      rows: [initialRow],
      isVoided: false,
    };
    this.kachis.push(newKachi);
    const newSnapshot = this.createRowSnapshot(initialRow, newKachiId);
    this.recordAudit('CREATE', initialRow.id, null, newSnapshot, newKachiId);
    this.markKachiDirty(newKachiId, initialRow.id);
    this.saveKachis();

    syncService.enqueue('kachi', newKachi.id, 'CREATE', newKachi, {
      kachiId: newKachi.id,
      staffName: staff,
      version: 1
    });
    syncService.enqueue('row', initialRow.id, 'CREATE', initialRow, {
      kachiId: newKachi.id,
      staffName: staff,
      version: 1
    });

    return newKachi;
  }

  public deleteKachi(id: string): void {
    if (!this.canPerformAction('kachi', 'delete')) {
      console.warn('Unauthorized: Missing permission to void or delete kachi.');
      return;
    }
    const targetKachi = this.findKachiById(id);
    if (targetKachi && !this.canAccessKachiForCurrentUser(targetKachi)) {
      console.warn('Unauthorized: Cannot delete another staff member kachi.');
      return;
    }
    if (targetKachi) {
      const actorRole = this.getCurrentUserRole();
      targetKachi.rows.forEach((row) => {
        if (!row.isVoided) {
          const prevSnapshot = this.createRowSnapshot(row, id);
          row.isVoided = true;
          row.status = 'voided';
          row.version = (row.version || 1) + 1;
          row.voidedAt = new Date().toISOString();
          row.voidedBy = actorRole;
          this.recordAudit('VOID', row.id, prevSnapshot, null, id);
          syncService.enqueue('row', row.id, 'VOID', row, {
            kachiId: id,
            staffName: actorRole,
            version: row.version
          });
        }
      });
      targetKachi.isVoided = true;
      targetKachi.version = (targetKachi.version || 1) + 1;
      targetKachi.voidedAt = new Date().toISOString();
      targetKachi.updatedAt = targetKachi.voidedAt;
      targetKachi.voidedBy = actorRole;
      this.markKachiDirty(targetKachi.id);
      syncService.enqueue('kachi', targetKachi.id, 'VOID', targetKachi, {
        kachiId: targetKachi.id,
        staffName: actorRole,
        version: targetKachi.version
      });
    }
    this.saveKachis();
  }

  public addRowToKachi(kachiId: string): KachiRow | null {
    const kachi = this.findKachiById(kachiId);
    if (!kachi) return null;
    if (authService.isAuthenticated() && !this.canAccessKachiForCurrentUser(kachi)) return null;
    kachi.isCollapsed = false;
    const rowId = generateUniqueId('r');
    const sess = authService.getSession();
    const staff = this.getActiveAuthorName();
    const nowIso = new Date().toISOString();
    const newRow: KachiRow = {
      id: rowId,
      entryId: rowId,
      kachiId: kachi.id,
      arotId: kachi.arotId || this.getActiveArotId(),
      customerId: '',
      customer: '',
      quantity: '',
      rate: '',
      total: 0,
      isVoided: false,
      status: 'active',
      biraToka: '',
      isBiraTokaFound: false,
      staffId: staff,
      recordedBy: staff,
      createdBy: sess ? sess.user.displayName.trim() : staff,
      createdByUserId: sess ? sess.user.userId : undefined,
      createdByUsername: sess ? sess.user.username : undefined,
      version: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
      syncedToCloud: false,
      syncPending: true,
      idempotencyKey: `row_${rowId}_v1_CREATE`,
    };
    kachi.rows.push(newRow);
    kachi.updatedAt = nowIso;
    kachi.version = (kachi.version || 1) + 1;
    const newSnapshot = this.createRowSnapshot(newRow, kachiId);
    this.recordAudit('CREATE', newRow.id, null, newSnapshot, kachiId);
    this.markKachiDirty(kachiId, newRow.id);
    this.saveKachis();

    syncService.enqueue('row', newRow.id, 'CREATE', newRow, {
      kachiId: kachi.id,
      staffName: staff,
      version: 1
    });

    return newRow;
  }

  public addRowAfterInKachi(kachiId: string, afterRowId: string): KachiRow | null {
    const kachi = this.findKachiById(kachiId);
    if (!kachi) return null;
    if (authService.isAuthenticated() && !this.canAccessKachiForCurrentUser(kachi)) return null;
    kachi.isCollapsed = false;
    const targetIdx = kachi.rows.findIndex((r) => r.id === afterRowId);
    const rowId = generateUniqueId('r');
    const sess = authService.getSession();
    const staff = this.getActiveAuthorName();
    const nowIso = new Date().toISOString();
    const newRow: KachiRow = {
      id: rowId,
      entryId: rowId,
      kachiId: kachi.id,
      arotId: kachi.arotId || this.getActiveArotId(),
      customerId: '',
      customer: '',
      quantity: '',
      rate: '',
      total: 0,
      isVoided: false,
      status: 'active',
      biraToka: '',
      isBiraTokaFound: false,
      staffId: staff,
      recordedBy: staff,
      createdBy: sess ? sess.user.displayName.trim() : staff,
      createdByUserId: sess ? sess.user.userId : undefined,
      createdByUsername: sess ? sess.user.username : undefined,
      version: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
      syncedToCloud: false,
      syncPending: true,
      idempotencyKey: `row_${rowId}_v1_CREATE`,
    };

    if (targetIdx !== -1) {
      kachi.rows.splice(targetIdx + 1, 0, newRow);
    } else {
      kachi.rows.push(newRow);
    }

    kachi.updatedAt = nowIso;
    kachi.version = (kachi.version || 1) + 1;
    const newSnapshot = this.createRowSnapshot(newRow, kachiId);
    this.recordAudit('CREATE', newRow.id, null, newSnapshot, kachiId);
    this.markKachiDirty(kachiId, newRow.id);
    this.saveKachis();

    syncService.enqueue('row', newRow.id, 'CREATE', newRow, {
      kachiId: kachi.id,
      staffName: staff,
      version: 1
    });

    return newRow;
  }

  public updateKotiyanEntryAndAdjustDue(
    kachiId: string,
    rowId: string,
    updates: {
      customer: string;
      quantity: number | string;
      rate: number | string;
      note?: string;
    }
  ): { success: boolean; message: string; row?: KachiRow } {
    const kachi = this.findKachiById(kachiId);
    if (!kachi) return { success: false, message: 'কাঁচি খুঁজে পাওয়া যায়নি।' };
    const row = kachi.rows.find((r) => r.id === rowId);
    if (!row) return { success: false, message: 'টোকা রেকর্ড খুঁজে পাওয়া যায়নি।' };

    const oldCustomerName = (row.customer || '').trim();
    const oldCustomerId = row.customerId || '';
    const newCustomerName = (updates.customer || '').trim();
    if (!newCustomerName) return { success: false, message: 'পাইকারের নাম অবশ্যই দিতে হবে।' };

    const targetCustomer = this.getOrCreateCustomer(newCustomerName);
    const newCustomerId = targetCustomer.customerId;

    const oldSnapshot = this.createRowSnapshot(row, kachiId);
    const nowIso = new Date().toISOString();
    const newQty = parseBengaliOrEnglishNumber(updates.quantity);
    const newRate = parseBengaliOrEnglishNumber(updates.rate);
    const newTotal = calculateRowTotal(newQty, newRate);

    row.customer = newCustomerName;
    row.customerId = newCustomerId;
    row.quantity = newQty !== '' ? newQty : '';
    row.rate = newRate !== '' ? newRate : '';
    row.total = newTotal;
    if (updates.note !== undefined) {
      row.note = updates.note;
    }
    row.version = (row.version || 1) + 1;
    row.updatedAt = nowIso;
    row.syncedToCloud = false;
    row.syncPending = true;

    kachi.version = (kachi.version || 1) + 1;
    kachi.updatedAt = nowIso;

    const newSnapshot = this.createRowSnapshot(row, kachiId);
    this.recordAudit('UPDATE', row.id, oldSnapshot, newSnapshot, kachiId);
    this.markKachiDirty(kachiId, row.id);
    this.saveKachis();

    syncService.enqueue('row', row.id, 'UPDATE', row, {
      kachiId: kachi.id,
      staffName: row.recordedBy || this.getActiveAuthorName(),
      version: row.version,
    });

    // Safely adjust related Baki records if already transferred for this date
    try {
      const kachiDate = kachi.date || getFormattedToday();
      const dateKey = kachiDate.replace(/\s+/g, '_');

      // Helper to compute a customer's total kotiyan amount for kachiDate across all active rows
      const computeCustomerKotiyanTotal = (cName: string) => {
        let sum = 0;
        const matchingKachis = this.getKachis(kachiDate);
        matchingKachis.forEach((k) => {
          if (k.isVoided) return;
          k.rows.forEach((r) => {
            if (r.isVoided) return;
            if ((r.customer || '').trim().toLowerCase() === cName.toLowerCase()) {
              const q = Number(parseBengaliOrEnglishNumber(r.quantity)) || 0;
              const rt = Number(parseBengaliOrEnglishNumber(r.rate)) || 0;
              sum += calculateRowTotal(q, rt);
            }
          });
        });
        return Math.round(sum * 100) / 100;
      };

      let dueAdjusted = false;

      // 1. Check if old customer had a transferred due entry
      if (oldCustomerId && this.dueLedgersMap[oldCustomerId]) {
        const oldLedger = this.dueLedgersMap[oldCustomerId];
        const oldKotiyanRef = `kotiyan_${dateKey}_${oldCustomerId}`;
        const existingOldDue = oldLedger.dueEntries.find((d) => d.kotiyanRef === oldKotiyanRef);
        if (existingOldDue) {
          const newOldTotal = computeCustomerKotiyanTotal(oldCustomerName);
          existingOldDue.amount = newOldTotal;
          dueAdjusted = true;
        }
      }

      // 2. Check if new customer has a transferred due entry
      if (newCustomerId && this.dueLedgersMap[newCustomerId]) {
        const newLedger = this.dueLedgersMap[newCustomerId];
        const newKotiyanRef = `kotiyan_${dateKey}_${newCustomerId}`;
        const existingNewDue = newLedger.dueEntries.find((d) => d.kotiyanRef === newKotiyanRef);
        if (existingNewDue) {
          const newTotal = computeCustomerKotiyanTotal(newCustomerName);
          existingNewDue.amount = newTotal;
          dueAdjusted = true;
        }
      }

      if (dueAdjusted) {
        this.saveDueLedgers();
      }
    } catch (dueErr) {
      console.warn('Error adjusting transferred due ledger:', dueErr);
    }

    return { success: true, message: 'রেকর্ড সফলভাবে হালনাগাদ করা হয়েছে।', row };
  }

  public createExportSnapshot(): Record<string, unknown> {
    const activeKachis = this.kachis.filter((k) => !k.isVoided);
    const totalRowsCount = this.kachis.reduce((sum, k) => sum + (k.rows?.length || 0), 0);
    return {
      appName: 'Toka Hisab',
      version: 2,
      exportedAt: new Date().toISOString(),
      summary: {
        kachisCount: this.kachis.length,
        activeKachisCount: activeKachis.length,
        rowsCount: totalRowsCount,
        customersCount: this.customers.length,
        auditLogsCount: this.auditLogs.length,
      },
      businessProfile: this.getBusinessProfile(),
      kachis: this.kachis,
      customers: this.customers,
      nextCustomerCodeSeq: this.nextCustomerCodeSeq,
      isKotiyanFinalized: this.isKotiyanFinalized,
      dueLedgers: this.dueLedgersMap,
      cashReceipts: this.cashReceipts,
      cashExpenses: this.cashExpenses,
      auditLogs: this.auditLogs,
      chalanDeductionsMap: this.chalanDeductionsMap,
      chalanSupplierInfoMap: this.chalanSupplierInfoMap,
      chalanWorkingRowsMap: this.chalanWorkingRowsMap,
      chalanNumbersMap: this.chalanNumbersMap,
      nextChalanSeq: this.nextChalanSeq,
      moderatorChalanPermissions: this.moderatorChalanPermissions,
    };
  }

  // ------------------------------------------------------------------
  // Cloud state sync (see src/services/sync/cloudStateSync.ts)
  // ------------------------------------------------------------------
  private sampleSignatures: Set<string> | null = null;

  /** Built-in demo records of the primary arot are never uploaded unless the user changed them. */
  private isUntouchedSampleRecord(value: unknown): boolean {
    if (!this.sampleSignatures) {
      const all: unknown[] = [
        ...initialKachis,
        ...initialCustomers,
        ...initialCashReceipts,
        ...initialCashExpenses,
        ...Object.values(initialDueLedgers),
      ];
      this.sampleSignatures = new Set(all.map((v) => sampleSignature(v)));
    }
    return this.sampleSignatures.has(sampleSignature(value));
  }

  /** All syncable data of the active arot: section -> record id -> value. */
  public getCloudSections(): Record<string, Record<string, unknown>> {
    const isPrimary = !this.activeArotId || this.activeArotId === 'arot_1';
    const keep = (v: unknown) => !(isPrimary && this.isUntouchedSampleRecord(v));
    const byId = (arr: unknown[], field: string): Record<string, unknown> => {
      const out: Record<string, unknown> = {};
      for (const item of arr || []) {
        const id = item && typeof item === 'object' ? (item as Record<string, unknown>)[field] : null;
        if (typeof id === 'string' && id && keep(item)) out[id] = item;
      }
      return out;
    };
    const mapOf = (obj: Record<string, unknown> | null | undefined): Record<string, unknown> => {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(obj || {})) if (v !== undefined && keep(v)) out[k] = v;
      return out;
    };
    return {
      kachis: byId(this.kachis, 'id'),
      customers: byId(this.customers, 'customerId'),
      dueLedgers: mapOf(this.dueLedgersMap as unknown as Record<string, unknown>),
      cashReceipts: byId(this.cashReceipts, 'id'),
      cashExpenses: byId(this.cashExpenses, 'id'),
      auditLogs: byId(this.auditLogs, 'auditId'),
      kotiyanBakiPostings: byId(this.kotiyanBakiPostings, 'postingId'),
      chalanDeductions: mapOf(this.chalanDeductionsMap as unknown as Record<string, unknown>),
      chalanSupplierInfo: mapOf(this.chalanSupplierInfoMap as unknown as Record<string, unknown>),
      chalanWorkingRows: mapOf(this.chalanWorkingRowsMap as unknown as Record<string, unknown>),
      chalanNumbers: mapOf(this.chalanNumbersMap as unknown as Record<string, unknown>),
      meta: {
        nextCustomerCodeSeq: this.nextCustomerCodeSeq,
        nextChalanSeq: this.nextChalanSeq,
        isKotiyanFinalized: this.isKotiyanFinalized,
        businessProfile: this.getBusinessProfile(),
        moderatorChalanPermissions: this.moderatorChalanPermissions,
      },
    };
  }

  /**
   * Applies records pulled from the cloud (value undefined = deleted) to memory + local storage,
   * without creating audit entries for them. Returns true if anything changed.
   */
  public async applyCloudChanges(
    changes: Array<{ section: string; id: string; value: unknown }>
  ): Promise<boolean> {
    if (changes.length === 0) return false;
    const touched = new Set<string>();
    const changedKachiIds = new Set<string>();
    const deletedKachiIds: Array<{ id: string; rowIds: string[] }> = [];
    const removedRowIds: string[] = [];

    const upsertArray = <T>(arr: T[], field: string, id: string, value: unknown): T[] => {
      const idx = arr.findIndex((x) => (x as Record<string, unknown>)?.[field] === id);
      if (value === undefined) {
        if (idx >= 0) arr.splice(idx, 1);
      } else if (idx >= 0) {
        arr[idx] = value as T;
      } else {
        arr.push(value as T);
      }
      return arr;
    };
    const setMap = (obj: Record<string, unknown>, id: string, value: unknown) => {
      if (value === undefined) delete obj[id];
      else obj[id] = value;
    };

    for (const { section, id, value } of changes) {
      touched.add(section);
      switch (section) {
        case 'kachis': {
          const local = this.kachis.find((k) => k.id === id);
          if (value === undefined) {
            if (local) deletedKachiIds.push({ id, rowIds: (local.rows || []).map((r) => r.id) });
          } else {
            const next = value as Kachi;
            if (!Array.isArray(next.rows)) next.rows = [];
            if (local && typeof local.isCollapsed === 'boolean') next.isCollapsed = local.isCollapsed;
            if (local && Array.isArray(local.rows)) {
              const keep = new Set(next.rows.map((r) => r.id));
              for (const r of local.rows) if (r?.id && !keep.has(r.id)) removedRowIds.push(r.id);
            }
            changedKachiIds.add(id);
          }
          upsertArray(this.kachis, 'id', id, value);
          break;
        }
        case 'customers':
          upsertArray(this.customers, 'customerId', id, value);
          break;
        case 'cashReceipts':
          upsertArray(this.cashReceipts, 'id', id, value);
          break;
        case 'cashExpenses':
          upsertArray(this.cashExpenses, 'id', id, value);
          break;
        case 'auditLogs':
          upsertArray(this.auditLogs, 'auditId', id, value);
          break;
        case 'kotiyanBakiPostings':
          upsertArray(this.kotiyanBakiPostings, 'postingId', id, value);
          break;
        case 'dueLedgers':
          setMap(this.dueLedgersMap as unknown as Record<string, unknown>, id, value);
          break;
        case 'chalanDeductions':
          setMap(this.chalanDeductionsMap as unknown as Record<string, unknown>, id, value);
          break;
        case 'chalanSupplierInfo':
          setMap(this.chalanSupplierInfoMap as unknown as Record<string, unknown>, id, value);
          break;
        case 'chalanWorkingRows':
          setMap(this.chalanWorkingRowsMap as unknown as Record<string, unknown>, id, value);
          break;
        case 'chalanNumbers':
          setMap(this.chalanNumbersMap as unknown as Record<string, unknown>, id, value);
          break;
        case 'meta':
          if (value === undefined) break;
          if (id === 'nextCustomerCodeSeq' && typeof value === 'number') this.nextCustomerCodeSeq = value;
          else if (id === 'nextChalanSeq' && typeof value === 'number') this.nextChalanSeq = value;
          else if (id === 'isKotiyanFinalized' && typeof value === 'boolean') this.isKotiyanFinalized = value;
          else if (id === 'moderatorChalanPermissions' && value && typeof value === 'object') {
            this.moderatorChalanPermissions = value as ChalanPermissionConfig;
          } else if (id === 'businessProfile' && value && typeof value === 'object') {
            this.saveBusinessProfile(value as Partial<BusinessProfile>);
          }
          break;
        default:
          break;
      }
    }

    // Caches & versions (same as a workspace reload)
    this.kachiDataVersion++;
    this.customerDataVersion++;
    this.dueDataVersion++;
    this.cashDataVersion++;
    this.chalanDataVersion++;
    this.dagSourceVersion++;
    this.dueSummaryCache.clear();
    this.overallDueSummaryCache = null;
    this.summaryCache.clear();
    this.chalanRecordsCache.clear();
    if (touched.has('kachis')) this.ensureConsistency(true);
    // Remote changes are not local edits: do not audit them again
    this.initAuditedSnapshots();
    this.refreshKachiRevisionSnapshots();
    for (const { id } of deletedKachiIds) {
      this.dirtyKachiIds.delete(id);
      this.kachiRevisionSnapshots.delete(id);
    }

    if (authService.isReadOnlyInspection()) return true;

    // Persist locally (IndexedDB + LocalStorage mirror)
    saveStatusService.notifyLocalSaving();
    try {
      if (changedKachiIds.size > 0) {
        await indexedDbService.saveKachisBatched(this.kachis.filter((k) => changedKachiIds.has(k.id)), 100);
      }
      if (removedRowIds.length > 0) await indexedDbService.deleteRowsPermanently(removedRowIds);
      for (const d of deletedKachiIds) {
        await indexedDbService.deleteKachiPermanently(d.id, d.rowIds);
      }
      if (touched.has('kachis')) this.tryMirrorKachisToLocalStorage();
      if (touched.has('customers') || touched.has('meta')) await this.saveCustomers();
      if (touched.has('dueLedgers')) await this.saveDueLedgers();
      if (touched.has('cashReceipts')) await this.saveCashReceipts();
      if (touched.has('cashExpenses')) await this.saveCashExpenses();
      if (touched.has('kotiyanBakiPostings')) await this.saveKotiyanBakiPostings();
      if (touched.has('auditLogs')) await indexedDbService.saveAuditLogs(this.auditLogs);
      const chalanTouched = ['chalanDeductions', 'chalanSupplierInfo', 'chalanWorkingRows', 'chalanNumbers', 'meta'].some((s) =>
        touched.has(s)
      );
      if (chalanTouched) {
        const mirror = (key: string, v: unknown) => this.tryMirrorToLocalStorage(this.scopedKey(key), typeof v === 'string' ? v : JSON.stringify(v));
        mirror(CHALAN_DEDUCTIONS_KEY, this.chalanDeductionsMap);
        mirror(CHALAN_SUPPLIER_INFO_KEY, this.chalanSupplierInfoMap);
        mirror(CHALAN_WORKING_ROWS_KEY, this.chalanWorkingRowsMap);
        mirror(CHALAN_NUMBERS_KEY, this.chalanNumbersMap);
        mirror(CHALAN_SEQ_KEY, String(this.nextChalanSeq));
        mirror(CHALAN_PERMISSIONS_KEY, this.moderatorChalanPermissions);
        mirror(KOTIYAN_FINALIZED_KEY, String(this.isKotiyanFinalized));
        await indexedDbService.saveMetaValue('chalan_deductions', this.chalanDeductionsMap);
        await indexedDbService.saveMetaValue('chalan_supplier_info', this.chalanSupplierInfoMap);
        await indexedDbService.saveMetaValue('chalan_working_rows', this.chalanWorkingRowsMap);
        await indexedDbService.saveMetaValue('chalan_numbers', this.chalanNumbersMap);
        await indexedDbService.saveMetaValue('chalan_seq', this.nextChalanSeq);
      }
      saveStatusService.notifyLocalSaved();
    } catch (err) {
      saveStatusService.notifyLocalError(err);
    }
    return true;
  }

  public verifyBackupSnapshot(rawInput: unknown): {
    valid: boolean;
    error?: string;
    parsed?: Record<string, unknown>;
    stats: {
      kachisCount: number;
      rowsCount: number;
      customersCount: number;
      dueLedgersCount: number;
      cashReceiptsCount: number;
      cashExpensesCount: number;
      exportedAt: string;
    };
  } {
    const emptyStats = {
      kachisCount: 0,
      rowsCount: 0,
      customersCount: 0,
      dueLedgersCount: 0,
      cashReceiptsCount: 0,
      cashExpensesCount: 0,
      exportedAt: '',
    };
    try {
      const obj = typeof rawInput === 'string' ? JSON.parse(rawInput) : rawInput;
      if (!obj || typeof obj !== 'object') {
        return { valid: false, error: 'ভুল ব্যাকআপ ফাইল ফরম্যাট (JSON অবজেক্ট নয়)', stats: emptyStats };
      }
      const data = obj as Record<string, unknown>;
      if (!Array.isArray(data.kachis)) {
        return { valid: false, error: 'ব্যাকআপ ফাইলে কাঁচি (kachis) ডেটা পাওয়া যায়নি', stats: emptyStats };
      }
      if (!Array.isArray(data.customers)) {
        return { valid: false, error: 'ব্যাকআপ ফাইলে পাইকার (customers) ডেটা পাওয়া যায়নি', stats: emptyStats };
      }
      const kachisArr = data.kachis as Kachi[];
      for (let i = 0; i < kachisArr.length; i++) {
        const k = kachisArr[i];
        if (!k || typeof k !== 'object' || !k.id || !Array.isArray(k.rows)) {
          return {
            valid: false,
            error: `কাঁচি #${i + 1}-এর গঠন ত্রুটিপূর্ণ`,
            stats: emptyStats,
          };
        }
      }
      const rowsCount = kachisArr.reduce((acc, k) => acc + (k.rows?.length || 0), 0);
      const dueMap = (data.dueLedgers && typeof data.dueLedgers === 'object') ? (data.dueLedgers as Record<string, unknown>) : {};
      const receiptsArr = Array.isArray(data.cashReceipts) ? data.cashReceipts : [];
      const expensesArr = Array.isArray(data.cashExpenses) ? data.cashExpenses : [];
      return {
        valid: true,
        parsed: data,
        stats: {
          kachisCount: kachisArr.length,
          rowsCount,
          customersCount: (data.customers as unknown[]).length,
          dueLedgersCount: Object.keys(dueMap).length,
          cashReceiptsCount: receiptsArr.length,
          cashExpensesCount: expensesArr.length,
          exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : '',
        },
      };
    } catch (err) {
      return {
        valid: false,
        error: err instanceof Error ? `JSON পার্স ত্রুটি: ${err.message}` : 'অকার্যকর JSON ব্যাকআপ ফাইল',
        stats: emptyStats,
      };
    }
  }

  public async createVerifiedLocalBackup(label: string = 'স্বয়ংক্রিয়/ম্যানুয়াল ব্যাকআপ'): Promise<{
    success: boolean;
    record?: LocalBackupRecord;
    error?: string;
  }> {
    try {
      await this.waitForAllPendingSaves();
      const snapshot = this.createExportSnapshot();
      const snapshotJson = JSON.stringify(snapshot);
      const verification = this.verifyBackupSnapshot(snapshotJson);
      if (!verification.valid) {
        return { success: false, error: verification.error || 'ব্যাকআপ যাচাই ব্যর্থ হয়েছে' };
      }
      const record: LocalBackupRecord = {
        id: 'bkp_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
        label,
        createdAt: new Date().toISOString(),
        summary: {
          kachis: verification.stats.kachisCount,
          rows: verification.stats.rowsCount,
          customers: verification.stats.customersCount,
        },
        snapshotJson,
      };
      const saved = await indexedDbService.saveBackupSnapshotRecord(record);
      if (!saved) {
        return { success: false, error: 'IndexedDB ব্যাকআপ স্টোরে সংরক্ষণ ব্যর্থ হয়েছে' };
      }
      return { success: true, record };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'ব্যাকআপ তৈরিতে ত্রুটি হয়েছে',
      };
    }
  }

  public async listLocalBackups(): Promise<LocalBackupRecord[]> {
    return indexedDbService.getBackupSnapshotRecords();
  }

  public async restoreFromLocalBackup(
    backupId: string,
    mode: 'merge' | 'replace' = 'merge'
  ): Promise<{ success: boolean; message: string }> {
    const record = await indexedDbService.getBackupSnapshotById(backupId);
    if (!record) {
      return { success: false, message: 'নির্বাচিত লোকাল ব্যাকআপটি পাওয়া যায়নি।' };
    }
    return this.importBackupSnapshot(record.snapshotJson, mode);
  }

  public async importBackupSnapshot(
    rawInput: string | Record<string, unknown>,
    mode: 'merge' | 'replace' = 'merge'
  ): Promise<{
    success: boolean;
    message: string;
    stats?: { kachis: number; rows: number; customers: number };
  }> {
    const check = this.verifyBackupSnapshot(rawInput);
    if (!check.valid || !check.parsed) {
      return { success: false, message: check.error || 'ব্যাকআপ যাচাই ব্যর্থ হয়েছে।' };
    }

    const data = check.parsed;
    // Always store a pre-import safety snapshot first so live data is never lost
    await this.createVerifiedLocalBackup(`Pre-Import Safety (${mode})`);

    const importedKachis = (data.kachis as Kachi[]).map((k) => JSON.parse(JSON.stringify(k)) as Kachi);
    const importedCustomers = (data.customers as Customer[]).map((c) => ({ ...c }));
    const importedDueLedgers = (data.dueLedgers && typeof data.dueLedgers === 'object')
      ? (JSON.parse(JSON.stringify(data.dueLedgers)) as Record<string, CustomerDueLedger>)
      : {};
    const importedReceipts = Array.isArray(data.cashReceipts)
      ? (JSON.parse(JSON.stringify(data.cashReceipts)) as CashKhataReceipt[])
      : [];
    const importedExpenses = Array.isArray(data.cashExpenses)
      ? (JSON.parse(JSON.stringify(data.cashExpenses)) as CashKhataExpense[])
      : [];
    const importedLogs = Array.isArray(data.auditLogs)
      ? (JSON.parse(JSON.stringify(data.auditLogs)) as TokaAuditRecord[])
      : [];

    if (mode === 'replace') {
      this.kachis = importedKachis;
      this.customers = importedCustomers;
      this.dueLedgersMap = importedDueLedgers;
      this.cashReceipts = importedReceipts;
      this.cashExpenses = importedExpenses;
      if (importedLogs.length > 0) this.auditLogs = importedLogs;
      if (typeof data.nextCustomerCodeSeq === 'number') {
        this.nextCustomerCodeSeq = data.nextCustomerCodeSeq;
      }
      if (typeof data.isKotiyanFinalized === 'boolean') {
        this.isKotiyanFinalized = data.isKotiyanFinalized;
      }
      if (data.chalanDeductionsMap && typeof data.chalanDeductionsMap === 'object') {
        this.chalanDeductionsMap = data.chalanDeductionsMap as Record<string, ChalanDeductions>;
      }
      if (data.chalanSupplierInfoMap && typeof data.chalanSupplierInfoMap === 'object') {
        this.chalanSupplierInfoMap = data.chalanSupplierInfoMap as Record<string, ChalanSupplierInfo>;
      }
      if (data.chalanWorkingRowsMap && typeof data.chalanWorkingRowsMap === 'object') {
        this.chalanWorkingRowsMap = data.chalanWorkingRowsMap as Record<string, ChalanRow[]>;
      }
      if (data.chalanNumbersMap && typeof data.chalanNumbersMap === 'object') {
        this.chalanNumbersMap = data.chalanNumbersMap as Record<string, string>;
      }
      if (typeof data.nextChalanSeq === 'number') {
        this.nextChalanSeq = data.nextChalanSeq;
      }
    } else {
      // Safe non-destructive merge
      const { merged } = this.mergeKachisSafe(this.kachis, importedKachis);
      this.kachis = merged;

      const custMap = new Map<string, Customer>();
      this.customers.forEach((c) => custMap.set(c.customerId, c));
      importedCustomers.forEach((c) => {
        if (!custMap.has(c.customerId)) custMap.set(c.customerId, c);
      });
      this.customers = Array.from(custMap.values());

      for (const [cid, impLedger] of Object.entries(importedDueLedgers)) {
        if (!this.dueLedgersMap[cid]) {
          this.dueLedgersMap[cid] = impLedger;
        } else {
          const cur = this.dueLedgersMap[cid];
          const dueIds = new Set(cur.dueEntries.map((d) => d.id));
          (impLedger.dueEntries || []).forEach((d) => {
            if (!dueIds.has(d.id)) cur.dueEntries.push(d);
          });
          const payIds = new Set(cur.paymentEntries.map((p) => p.id));
          (impLedger.paymentEntries || []).forEach((p) => {
            if (!payIds.has(p.id)) cur.paymentEntries.push(p);
          });
        }
      }

      const rMap = new Map<string, CashKhataReceipt>();
      this.cashReceipts.forEach((r) => rMap.set(r.id, r));
      importedReceipts.forEach((r) => { if (!rMap.has(r.id)) rMap.set(r.id, r); });
      this.cashReceipts = Array.from(rMap.values());

      const eMap = new Map<string, CashKhataExpense>();
      this.cashExpenses.forEach((e) => eMap.set(e.id, e));
      importedExpenses.forEach((e) => { if (!eMap.has(e.id)) eMap.set(e.id, e); });
      this.cashExpenses = Array.from(eMap.values());

      const logMap = new Map<string, TokaAuditRecord>();
      this.auditLogs.forEach((l) => logMap.set(l.auditId, l));
      importedLogs.forEach((l) => { if (!logMap.has(l.auditId)) logMap.set(l.auditId, l); });
      this.auditLogs = Array.from(logMap.values());

      if (data.chalanDeductionsMap && typeof data.chalanDeductionsMap === 'object') {
        this.chalanDeductionsMap = { ...(data.chalanDeductionsMap as Record<string, ChalanDeductions>), ...this.chalanDeductionsMap };
      }
      if (data.chalanSupplierInfoMap && typeof data.chalanSupplierInfoMap === 'object') {
        this.chalanSupplierInfoMap = { ...(data.chalanSupplierInfoMap as Record<string, ChalanSupplierInfo>), ...this.chalanSupplierInfoMap };
      }
      if (data.chalanWorkingRowsMap && typeof data.chalanWorkingRowsMap === 'object') {
        this.chalanWorkingRowsMap = { ...(data.chalanWorkingRowsMap as Record<string, ChalanRow[]>), ...this.chalanWorkingRowsMap };
      }
      if (data.chalanNumbersMap && typeof data.chalanNumbersMap === 'object') {
        this.chalanNumbersMap = { ...(data.chalanNumbersMap as Record<string, string>), ...this.chalanNumbersMap };
      }
    }

    this.kachiDataVersion++;
    this.customerDataVersion++;
    this.dueDataVersion++;
    this.cashDataVersion++;
    this.chalanDataVersion++;
    this.dagSourceVersion++;
    this.dueSummaryCache.clear();
    this.ensureConsistency(true);
    this.initAuditedSnapshots();
    this.refreshKachiRevisionSnapshots();

    // Persist everything cleanly via batched IndexedDB + safe LocalStorage mirror
    saveStatusService.notifyLocalSaving();
    const batchRes = await indexedDbService.saveKachisBatched(this.kachis, 100);
    if (!batchRes.success) {
      saveStatusService.notifyLocalError(batchRes.error || 'Import IDB save failed');
      return { success: false, message: `ইমপোর্ট সংরক্ষণ ব্যর্থ: ${batchRes.error || 'Unknown error'}` };
    }
    this.tryMirrorKachisToLocalStorage();

    await this.saveCustomers();
    await this.saveDueLedgers();
    await this.saveCashReceipts();
    await this.saveCashExpenses();
    await indexedDbService.saveAuditLogs(this.auditLogs);
    await indexedDbService.saveMetaValue('chalan_deductions', this.chalanDeductionsMap);
    await indexedDbService.saveMetaValue('chalan_supplier_info', this.chalanSupplierInfoMap);
    await indexedDbService.saveMetaValue('chalan_working_rows', this.chalanWorkingRowsMap);
    await indexedDbService.saveMetaValue('chalan_numbers', this.chalanNumbersMap);
    await indexedDbService.saveMetaValue('chalan_seq', this.nextChalanSeq);
    saveStatusService.notifyLocalSaved();

    const totalRows = this.kachis.reduce((s, k) => s + (k.rows?.length || 0), 0);
    return {
      success: true,
      message: `ব্যাকআপ সফলভাবে ইমপোর্ট ও যাচাই হয়েছে (${toBengaliNumber(this.kachis.length)} টি কাঁচি, ${toBengaliNumber(totalRows)} টি এন্ট্রি)।`,
      stats: {
        kachis: this.kachis.length,
        rows: totalRows,
        customers: this.customers.length,
      },
    };
  }

  public async getStorageDiagnosticsSummary(): Promise<{
    kachisCount: number;
    activeKachisCount: number;
    rowsCount: number;
    activeRowsCount: number;
    customersCount: number;
    auditLogsCount: number;
    localStorageUsedKB: number;
    localStorageLimitReached: boolean;
    idbUsageBytes: number;
    idbQuotaBytes: number;
  }> {
    let lsChars = 0;
    const storage = getSafeStorage();
    if (storage) {
      try {
        for (let i = 0; i < storage.length; i++) {
          const k = storage.key(i);
          if (k) {
            const v = storage.getItem(k) || '';
            lsChars += k.length + v.length;
          }
        }
      } catch {
        // ignore
      }
    }
    const est = await indexedDbService.getStorageEstimate();
    const activeKachis = this.kachis.filter((k) => !k.isVoided);
    const rowsCount = this.kachis.reduce((s, k) => s + (k.rows?.length || 0), 0);
    const activeRowsCount = activeKachis.reduce(
      (s, k) => s + (k.rows || []).filter((r) => !r.isVoided).length,
      0
    );
    return {
      kachisCount: this.kachis.length,
      activeKachisCount: activeKachis.length,
      rowsCount,
      activeRowsCount,
      customersCount: this.customers.length,
      auditLogsCount: this.auditLogs.length,
      localStorageUsedKB: Math.round((lsChars * 2) / 1024),
      localStorageLimitReached: this.localStorageKachiLimitReached,
      idbUsageBytes: est?.usageBytes || 0,
      idbQuotaBytes: est?.quotaBytes || 0,
    };
  }

  public toggleChalanRowSameDag(kachiId: string, rowId: string): boolean {
    const rows = this.getChalanWorkingRows(kachiId);
    const row = rows.find((r) => r.id === rowId);
    if (!row) return false;
    row.isSameDag = !row.isSameDag;
    if (!row.isSameDag) {
      row.isDagGroupStart = false;
    }
    this.saveChalanWorkingRows(kachiId, rows);
    return Boolean(row.isSameDag);
  }

  public toggleChalanRowDagGroupStart(kachiId: string, rowId: string): boolean {
    const rows = this.getChalanWorkingRows(kachiId);
    const row = rows.find((r) => r.id === rowId);
    if (!row) return false;
    row.isSameDag = true;
    row.isDagGroupStart = !row.isDagGroupStart;
    this.saveChalanWorkingRows(kachiId, rows);
    return Boolean(row.isDagGroupStart);
  }

  public deleteRowFromKachi(kachiId: string, rowId: string): boolean {
    if (!this.canPerformAction('toka', 'delete')) {
      console.warn('Unauthorized: Missing permission to void or delete financial records.');
      return false;
    }
    const kachi = this.findKachiById(kachiId);
    if (!kachi || !this.canAccessKachiForCurrentUser(kachi)) return false;
    const targetRow = kachi.rows.find((r) => r.id === rowId);
    if (!targetRow || !this.canAccessRowForCurrentUser(targetRow, kachi)) return false;
    if (targetRow.isVoided) return true;

    const actorRole = this.getCurrentUserRole();
    const prevSnapshot = this.createRowSnapshot(targetRow, kachiId);
    targetRow.isVoided = true;
    targetRow.status = 'voided';
    targetRow.version = (targetRow.version || 1) + 1;
    targetRow.voidedAt = new Date().toISOString();
    targetRow.updatedAt = targetRow.voidedAt;
    targetRow.voidedBy = actorRole;

    this.recordAudit('VOID', rowId, prevSnapshot, null, kachiId);
    this.markKachiDirty(kachiId, rowId);
    this.saveKachis();
    syncService.enqueue('row', rowId, 'VOID', targetRow, {
      kachiId: kachi.id,
      staffName: actorRole,
      version: targetRow.version
    });
    return true;
  }

  public voidRow(kachiId: string, rowId: string): boolean {
    return this.deleteRowFromKachi(kachiId, rowId);
  }

  public restoreKachiRow(kachiId: string, rowId: string): boolean {
    if (!this.canPerformAction('restore', 'restore')) {
      console.warn('Unauthorized: Missing permission to restore rows.');
      return false;
    }
    const kachi = this.findKachiById(kachiId);
    if (!kachi) return false;
    const row = kachi.rows.find((r) => r.id === rowId);
    if (!row) return false;
    row.isVoided = false;
    row.status = 'active';
    row.voidedAt = undefined;
    row.voidedBy = undefined;
    row.updatedAt = new Date().toISOString();
    row.version = (row.version || 1) + 1;
    kachi.updatedAt = row.updatedAt;
    kachi.version = (kachi.version || 1) + 1;
    this.recordAudit('RESTORE_ROW', row.id, null, this.createRowSnapshot(row, kachiId), kachiId);
    this.markKachiDirty(kachiId, row.id);
    this.saveKachis();
    try {
      this.reconcileKotiyanTransferredDues(kachi.date || getFormattedToday());
    } catch (e) {
      console.warn('Reconcile after row restore notice:', e);
    }
    return true;
  }

  public restoreKachi(kachiId: string): boolean {
    if (!this.canPerformAction('restore', 'restore')) {
      console.warn('Unauthorized: Missing permission to restore kachis.');
      return false;
    }
    const kachi = this.findKachiById(kachiId);
    if (!kachi) return false;
    kachi.isVoided = false;
    kachi.voidedAt = undefined;
    kachi.updatedAt = new Date().toISOString();
    kachi.version = (kachi.version || 1) + 1;
    // Also restore rows that were voided together with the kachi
    kachi.rows.forEach((r) => {
      r.isVoided = false;
      r.status = 'active';
      r.voidedAt = undefined;
      r.updatedAt = kachi.updatedAt;
      r.version = (r.version || 1) + 1;
    });
    this.recordAudit('RESTORE_KACHI', kachi.id, null, { id: kachi.id, name: kachi.name });
    this.markKachiDirty(kachiId);
    this.saveKachis();
    return true;
  }

  public restoreDueEntry(customerId: string, id: string): boolean {
    if (!this.canPerformAction('restore', 'restore')) return false;
    const ledger = this.getDueLedger(customerId);
    const entry = ledger.dueEntries.find((d) => d.id === id);
    if (!entry) return false;
    entry.isDeleted = false;
    entry.deletedAt = undefined;
    entry.deletedBy = undefined;
    this.recordAudit('RESTORE_DUE', id, null, { ...entry });
    this.saveDueLedgers();
    return true;
  }

  public restorePaymentEntry(customerId: string, id: string): boolean {
    if (!this.canPerformAction('restore', 'restore')) return false;
    const ledger = this.getDueLedger(customerId);
    const entry = ledger.paymentEntries.find((p) => p.id === id);
    if (!entry) return false;
    entry.isDeleted = false;
    entry.deletedAt = undefined;
    entry.deletedBy = undefined;
    this.recordAudit('RESTORE_PAYMENT', id, null, { ...entry });
    this.saveDueLedgers();
    return true;
  }

  public permanentlyDeleteKachiRow(kachiId: string, rowId: string): boolean {
    if (!this.canPerformAction('restore', 'delete')) {
      console.warn('Unauthorized: Missing permission to permanently delete rows.');
      return false;
    }
    const kachi = this.findKachiById(kachiId);
    if (!kachi || !Array.isArray(kachi.rows)) return false;
    const rowIdx = kachi.rows.findIndex((r) => r.id === rowId);
    if (rowIdx === -1) return false;
    const targetRow = kachi.rows[rowIdx];
    // Safety guard: NEVER permanently delete an active (non-voided) row
    if (!targetRow.isVoided) {
      console.warn('Refused: Cannot permanently delete an active non-voided row.');
      return false;
    }

    const prevSnapshot = this.createRowSnapshot(targetRow, kachiId);
    kachi.rows.splice(rowIdx, 1);
    kachi.updatedAt = new Date().toISOString();
    kachi.version = (kachi.version || 1) + 1;

    this.dirtyRowIds.delete(rowId);
    this.lastAuditedRowSnapshots.delete(rowId);
    this.auditedRowIdsByKachi.get(kachiId)?.delete(rowId);
    this.kachiRevisionSnapshots.set(kachi.id, this.getKachiSignature(kachi));

    if (Array.isArray(this.chalanWorkingRowsMap[kachiId])) {
      const beforeLen = this.chalanWorkingRowsMap[kachiId].length;
      const filteredWorking = this.chalanWorkingRowsMap[kachiId].filter((r) => r.id !== rowId);
      if (filteredWorking.length !== beforeLen) {
        this.chalanWorkingRowsMap[kachiId] = filteredWorking;
        this.persistChalanWorkingRows();
      }
    }

    const clonedKachi: Kachi = {
      ...kachi,
      rows: kachi.rows.map((r) => ({ ...r }))
    };

    saveStatusService.notifyLocalSaving();
    const localMirrorOk = this.tryMirrorKachisToLocalStorage();

    const runDeleteTask = async (): Promise<void> => {
      try {
        const idbOk = await indexedDbService.deleteRowPermanently(clonedKachi, rowId);
        if (idbOk || localMirrorOk) {
          saveStatusService.notifyLocalSaved();
        } else {
          throw new Error('স্থায়ীভাবে মুছে ফেলা সংরক্ষণে সমস্যা হয়েছে');
        }
      } catch (err) {
        console.error('Failed to persist permanent row deletion:', err);
        saveStatusService.notifyLocalError(err);
      }
    };

    const nextPromise = this.kachiWriteQueue.then(runDeleteTask, runDeleteTask);
    this.kachiWriteQueue = nextPromise;

    this.recordAudit('PERMANENT_DELETE_ROW', rowId, prevSnapshot, null, kachiId);
    return true;
  }

  public permanentlyDeleteKachi(kachiId: string): boolean {
    if (!this.canPerformAction('restore', 'delete')) {
      console.warn('Unauthorized: Missing permission to permanently delete kachis.');
      return false;
    }
    const idx = this.kachis.findIndex((k) => k.id === kachiId);
    if (idx === -1) return false;
    const target = this.kachis[idx];
    // Safety guard: NEVER permanently delete an active (non-voided) kachi
    if (!target.isVoided) {
      console.warn('Refused: Cannot permanently delete an active non-voided kachi.');
      return false;
    }

    const rowIds = (target.rows || []).map((r) => r.id);
    this.kachis.splice(idx, 1);

    this.dirtyKachiIds.delete(kachiId);
    this.dirtyWholeKachiAuditIds.delete(kachiId);
    this.kachiRevisionSnapshots.delete(kachiId);
    this.auditedRowIdsByKachi.delete(kachiId);
    for (const rid of rowIds) {
      this.dirtyRowIds.delete(rid);
      this.lastAuditedRowSnapshots.delete(rid);
    }

    if (this.selectedChalanKachiId === kachiId) {
      const firstActive = this.kachis.find((k) => !k.isVoided);
      this.selectedChalanKachiId = firstActive ? firstActive.id : '';
    }

    if (this.chalanDeductionsMap[kachiId]) {
      delete this.chalanDeductionsMap[kachiId];
      const snap = JSON.parse(JSON.stringify(this.chalanDeductionsMap));
      const ok = this.tryMirrorToLocalStorage(this.scopedKey(CHALAN_DEDUCTIONS_KEY), JSON.stringify(snap));
      this.enqueueMetaWrite(() => indexedDbService.saveMetaValue('chalan_deductions', snap), ok, 'চালান কর্তন');
    }
    if (this.chalanSupplierInfoMap[kachiId]) {
      delete this.chalanSupplierInfoMap[kachiId];
      const snap = JSON.parse(JSON.stringify(this.chalanSupplierInfoMap));
      const ok = this.tryMirrorToLocalStorage(this.scopedKey(CHALAN_SUPPLIER_INFO_KEY), JSON.stringify(snap));
      this.enqueueMetaWrite(() => indexedDbService.saveMetaValue('chalan_supplier_info', snap), ok, 'চালান মহাজন তথ্য');
    }
    if (this.chalanWorkingRowsMap[kachiId]) {
      delete this.chalanWorkingRowsMap[kachiId];
      this.persistChalanWorkingRows();
    }
    if (this.chalanNumbersMap[kachiId]) {
      delete this.chalanNumbersMap[kachiId];
      const snap = JSON.parse(JSON.stringify(this.chalanNumbersMap));
      const ok = this.tryMirrorToLocalStorage(this.scopedKey(CHALAN_NUMBERS_KEY), JSON.stringify(snap));
      this.enqueueMetaWrite(() => indexedDbService.saveMetaValue('chalan_numbers', snap), ok, 'চালান নম্বর');
    }

    saveStatusService.notifyLocalSaving();
    const localMirrorOk = this.tryMirrorKachisToLocalStorage();

    const runDeleteTask = async (): Promise<void> => {
      try {
        const idbOk = await indexedDbService.deleteKachiPermanently(kachiId, rowIds);
        if (idbOk || localMirrorOk) {
          saveStatusService.notifyLocalSaved();
        } else {
          throw new Error('স্থায়ীভাবে কাঁচি মুছে ফেলা সংরক্ষণে সমস্যা হয়েছে');
        }
      } catch (err) {
        console.error('Failed to persist permanent kachi deletion:', err);
        saveStatusService.notifyLocalError(err);
      }
    };

    const nextPromise = this.kachiWriteQueue.then(runDeleteTask, runDeleteTask);
    this.kachiWriteQueue = nextPromise;

    this.recordAudit(
      'PERMANENT_DELETE_KACHI',
      kachiId,
      { id: kachiId, kachiId, customer: target.name },
      null,
      kachiId
    );
    return true;
  }

  public permanentlyDeleteCashReceipt(id: string): boolean {
    if (!this.canPerformAction('restore', 'delete')) return false;
    const idx = this.cashReceipts.findIndex((r) => r.id === id);
    if (idx === -1) return false;
    const target = this.cashReceipts[idx];
    // Safety guard: NEVER permanently delete an active cash receipt
    if (!target.isDeleted) {
      console.warn('Refused: Cannot permanently delete an active cash receipt.');
      return false;
    }
    this.cashReceipts.splice(idx, 1);
    this.recordAudit('PERMANENT_DELETE_CASH_RECEIPT', id, { ...target }, null);
    this.saveCashReceipts();
    return true;
  }

  public permanentlyDeleteCashExpense(id: string): boolean {
    if (!this.canPerformAction('restore', 'delete')) return false;
    const idx = this.cashExpenses.findIndex((e) => e.id === id);
    if (idx === -1) return false;
    const target = this.cashExpenses[idx];
    // Safety guard: NEVER permanently delete an active cash expense
    if (!target.isDeleted) {
      console.warn('Refused: Cannot permanently delete an active cash expense.');
      return false;
    }
    this.cashExpenses.splice(idx, 1);
    this.recordAudit('PERMANENT_DELETE_CASH_EXPENSE', id, { ...target }, null);
    this.saveCashExpenses();
    return true;
  }

  public permanentlyDeleteDueEntry(customerId: string, id: string): boolean {
    if (!this.canPerformAction('restore', 'delete')) return false;
    const ledger = this.dueLedgersMap[customerId];
    if (!ledger || !Array.isArray(ledger.dueEntries)) return false;
    const idx = ledger.dueEntries.findIndex((d) => d.id === id);
    if (idx === -1) return false;
    const target = ledger.dueEntries[idx];
    // Safety guard: NEVER permanently delete an active due entry
    if (!target.isDeleted) {
      console.warn('Refused: Cannot permanently delete an active due entry.');
      return false;
    }
    ledger.dueEntries.splice(idx, 1);
    ledger.dueEntries.forEach((d, i) => {
      d.serial = i + 1;
    });
    this.recordAudit('PERMANENT_DELETE_DUE', id, { ...target }, null);
    this.saveDueLedgers();
    return true;
  }

  public permanentlyDeletePaymentEntry(customerId: string, id: string): boolean {
    if (!this.canPerformAction('restore', 'delete')) return false;
    const ledger = this.dueLedgersMap[customerId];
    if (!ledger || !Array.isArray(ledger.paymentEntries)) return false;
    const idx = ledger.paymentEntries.findIndex((p) => p.id === id);
    if (idx === -1) return false;
    const target = ledger.paymentEntries[idx];
    // Safety guard: NEVER permanently delete an active payment entry
    if (!target.isDeleted) {
      console.warn('Refused: Cannot permanently delete an active payment entry.');
      return false;
    }
    ledger.paymentEntries.splice(idx, 1);
    ledger.paymentEntries.forEach((p, i) => {
      p.serial = i + 1;
    });
    this.recordAudit('PERMANENT_DELETE_PAYMENT', id, { ...target }, null);
    this.saveDueLedgers();
    return true;
  }

  public permanentlyDeleteDeletedItem(
    type: DeletedItem['type'],
    id: string,
    parentId?: string
  ): boolean {
    if (type === 'row' && parentId) {
      return this.permanentlyDeleteKachiRow(parentId, id);
    }
    if (type === 'kachi') {
      return this.permanentlyDeleteKachi(id);
    }
    if (type === 'cash_receipt') {
      return this.permanentlyDeleteCashReceipt(id);
    }
    if (type === 'cash_expense') {
      return this.permanentlyDeleteCashExpense(id);
    }
    if (type === 'due' && parentId) {
      return this.permanentlyDeleteDueEntry(parentId, id);
    }
    if (type === 'payment' && parentId) {
      return this.permanentlyDeletePaymentEntry(parentId, id);
    }
    return false;
  }

  public updateKotiyanRow(
    kachiId: string,
    rowId: string,
    updates: {
      customer: string;
      customerId?: string;
      quantity: number | string;
      rate: number | string;
      total?: number;
      note?: string;
    }
  ): { success: boolean; message: string } {
    if (!this.canPerformAction('kotiyan', 'edit')) {
      return { success: false, message: 'অননুমোদিত: আপনার খতিয়ান সম্পাদনা করার অনুমতি নেই।' };
    }
    const kachi = this.findKachiById(kachiId);
    if (!kachi) return { success: false, message: 'কাঁচি পাওয়া যায়নি' };
    const row = kachi.rows.find((r) => r.id === rowId);
    if (!row) return { success: false, message: 'সারি পাওয়া যায়নি' };
    if (authService.isAuthenticated() && !this.canAccessRowForCurrentUser(row, kachi)) {
      return { success: false, message: 'অননুমোদিত: অন্য স্টাফের খতিয়ান এন্ট্রি সম্পাদনা করা যাবে না।' };
    }

    const oldSnapshot = this.createRowSnapshot(row, kachiId);

    const trimmedCust = updates.customer.trim();
    let custId = updates.customerId || row.customerId;
    if (trimmedCust) {
      const existing = this.findCustomerByNameOrCode(trimmedCust);
      if (existing) {
        custId = existing.customerId;
      } else {
        const created = this.getOrCreateCustomer(trimmedCust);
        custId = created.customerId;
      }
    }

    const qty = updates.quantity;
    const rate = updates.rate;
    const total = updates.total !== undefined
      ? updates.total
      : calculateRowTotal(qty, rate);

    row.customer = trimmedCust;
    row.customerId = custId;
    row.quantity = typeof qty === 'number' ? toBengaliNumber(qty) : qty;
    row.rate = typeof rate === 'number' ? toBengaliNumber(rate) : rate;
    row.total = total;
    if (updates.note !== undefined) row.note = updates.note;
    row.updatedAt = new Date().toISOString();
    row.version = (row.version || 1) + 1;
    kachi.updatedAt = row.updatedAt;
    kachi.version = (kachi.version || 1) + 1;

    const newSnapshot = this.createRowSnapshot(row, kachiId);
    this.recordAudit('UPDATE', row.id, oldSnapshot, newSnapshot, kachiId);
    this.markKachiDirty(kachiId, row.id);
    this.saveKachis();

    try {
      this.reconcileKotiyanTransferredDues(kachi.date || getFormattedToday());
    } catch (e) {
      console.warn('Reconcile after kotiyan edit notice:', e);
    }

    return { success: true, message: 'খতিয়ান এন্ট্রি সফলভাবে সম্পাদিত হয়েছে।' };
  }

  public reconcileKotiyanTransferredDues(dateStr: string): void {
    const targetDate = dateStr || getFormattedToday();
    const dateKey = targetDate.replace(/\s+/g, '_');
    const kachis = this.getKachis(targetDate);

    // Calculate actual active totals per customer for this date
    const customerTotals = new Map<string, number>();
    kachis.forEach((k) => {
      if (k.isVoided) return;
      k.rows.forEach((r) => {
        if (r.isVoided) return;
        const name = (r.customer || '').trim();
        if (!name) return;
        const custId = r.customerId;
        if (!custId) return;
        const current = customerTotals.get(custId) || 0;
        customerTotals.set(custId, current + (Number(r.total) || 0));
      });
    });

    // Check each customer in dueLedgersMap for a transferred entry matching this dateKey
    let changed = false;
    Object.keys(this.dueLedgersMap).forEach((custId) => {
      const ledger = this.dueLedgersMap[custId];
      if (!ledger || !ledger.dueEntries) return;
      const kotiyanRef = `kotiyan_${dateKey}_${custId}`;
      const entry = ledger.dueEntries.find((d) => d.kotiyanRef === kotiyanRef);
      if (entry) {
        const newTotal = Math.round((customerTotals.get(custId) || 0) * 100) / 100;
        if (entry.amount !== newTotal) {
          entry.amount = newTotal;
          changed = true;
        }
      }
    });

    if (changed) {
      this.saveDueLedgers();
    }
  }

  public getDeletedItems(): DeletedItem[] {
    const items: DeletedItem[] = [];

    // 1. Voided Kachis
    this.kachis.forEach((k) => {
      if (k.isVoided) {
        items.push({
          id: k.id,
          type: 'kachi',
          typeName: 'কাঁচি',
          title: k.name,
          detail: 'সম্পূর্ণ কাঁচি বাতিল',
          date: k.date ? toDisplayDate(k.date) : '',
          deletedBy: 'সুপার অ্যাডমিন',
          deletedAt: k.voidedAt || k.updatedAt || k.createdAt || ''
        });
      }
      // 2. Voided Rows inside Kachis
      if (k.rows) {
        k.rows.forEach((r) => {
          if (r.isVoided) {
            items.push({
              id: r.id,
              parentId: k.id,
              parentName: k.name,
              type: 'row',
              typeName: 'টোকা সারি',
              title: r.customer || 'নামহীন পাইকার',
              detail: `কাঁচি: ${k.name} • বিরা: ${toBengaliNumber(r.quantity)} • দর: ${toBengaliNumber(r.rate)}`,
              amount: r.total,
              quantity: r.quantity,
              date: k.date ? toDisplayDate(k.date) : '',
              deletedBy: r.voidedBy || 'স্টাফ',
              deletedAt: r.voidedAt || r.updatedAt || r.createdAt || ''
            });
          }
        });
      }
    });

    // 3. Deleted Cash Receipts
    this.cashReceipts.forEach((r) => {
      if (r.isDeleted) {
        items.push({
          id: r.id,
          type: 'cash_receipt',
          typeName: 'ক্যাশ জমা',
          title: r.customerName || 'পাইকার',
          detail: r.description || 'নগদ জমা বাতিল',
          amount: r.amount,
          date: r.date,
          deletedBy: r.deletedBy || 'অ্যাডমিন',
          deletedAt: r.deletedAt || r.updatedAt || r.createdAt || ''
        });
      }
    });

    // 4. Deleted Cash Expenses
    this.cashExpenses.forEach((e) => {
      if (e.isDeleted) {
        items.push({
          id: e.id,
          type: 'cash_expense',
          typeName: 'ক্যাশ খরচ',
          title: e.category || 'খরচ',
          detail: e.description || 'খরচ বাতিল',
          amount: e.amount,
          date: e.date,
          deletedBy: e.deletedBy || 'অ্যাডমিন',
          deletedAt: e.deletedAt || e.updatedAt || e.createdAt || ''
        });
      }
    });

    // 5. Deleted Due and Payment Entries in Baki
    Object.keys(this.dueLedgersMap).forEach((custId) => {
      const ledger = this.dueLedgersMap[custId];
      if (!ledger) return;
      const cust = this.findCustomerById(custId);
      const custName = cust ? cust.name : 'পাইকার';

      if (ledger.dueEntries) {
        ledger.dueEntries.forEach((d) => {
          if (d.isDeleted) {
            items.push({
              id: d.id,
              parentId: custId,
              parentName: custName,
              type: 'due',
              typeName: 'বাকি এন্ট্রি',
              title: custName,
              detail: d.description || 'বাকি এন্ট্রি বাতিল',
              amount: d.amount,
              date: d.date,
              deletedBy: d.deletedBy || 'অ্যাডমিন',
              deletedAt: d.deletedAt || d.createdAt || ''
            });
          }
        });
      }

      if (ledger.paymentEntries) {
        ledger.paymentEntries.forEach((p) => {
          if (p.isDeleted) {
            items.push({
              id: p.id,
              parentId: custId,
              parentName: custName,
              type: 'payment',
              typeName: 'জমা এন্ট্রি',
              title: custName,
              detail: p.description || 'জমা এন্ট্রি বাতিল',
              amount: p.amount,
              date: p.date,
              deletedBy: p.deletedBy || 'অ্যাডমিন',
              deletedAt: p.deletedAt || p.createdAt || ''
            });
          }
        });
      }
    });

    // Sort newest deleted first
    items.sort((a, b) => (b.deletedAt || '').localeCompare(a.deletedAt || ''));
    return items;
  }

  // --- Kachi Dag Tracking Operations ---
  public getDagsForKachi(kachiId: string): KachiDag[] {
    const kachi = this.findKachiById(kachiId);
    if (!kachi) return [];
    if (!kachi.dags) kachi.dags = [];
    return kachi.dags;
  }

  public findDagById(kachiId: string, dagId: string): KachiDag | undefined {
    const dags = this.getDagsForKachi(kachiId);
    return dags.find((d) => d.dagId === dagId);
  }

  public addDagToKachi(kachiId: string, bira: number | string, note?: string): KachiDag | null {
    const kachi = this.findKachiById(kachiId);
    if (!kachi) return null;
    if (!kachi.dags) kachi.dags = [];
    const rawBira = parseBengaliOrEnglishNumber(bira);
    const numBira = typeof rawBira === 'number' ? rawBira : 0;
    if (numBira <= 0) return null;
    const newDag: KachiDag = {
      dagId: 'dag_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
      bira: numBira,
      isFound: false,
      note: (note || '').trim(),
      createdAt: new Date().toISOString(),
    };
    kachi.dags.push(newDag);
    kachi.updatedAt = new Date().toISOString();
    kachi.version = (kachi.version || 1) + 1;
    this.markKachiDirty(kachiId);
    this.saveKachis();
    return newDag;
  }

  public updateDag(
    kachiId: string,
    dagId: string,
    updates: Partial<Pick<KachiDag, 'bira' | 'isFound' | 'note'>>
  ): boolean {
    const kachi = this.findKachiById(kachiId);
    if (!kachi || !kachi.dags) return false;
    const dag = kachi.dags.find((d) => d.dagId === dagId);
    if (!dag) return false;
    if (updates.bira !== undefined) {
      const rawBira = parseBengaliOrEnglishNumber(updates.bira);
      const numBira = typeof rawBira === 'number' ? rawBira : 0;
      if (numBira > 0) {
        dag.bira = numBira;
      }
    }
    if (updates.isFound !== undefined) {
      dag.isFound = Boolean(updates.isFound);
    }
    if (updates.note !== undefined) {
      dag.note = String(updates.note || '').trim();
    }
    kachi.updatedAt = new Date().toISOString();
    kachi.version = (kachi.version || 1) + 1;
    this.markKachiDirty(kachiId);
    this.saveKachis();
    return true;
  }

  public toggleDagFound(kachiId: string, dagId: string): boolean {
    const kachi = this.findKachiById(kachiId);
    if (!kachi || !kachi.dags) return false;
    const dag = kachi.dags.find((d) => d.dagId === dagId);
    if (!dag) return false;
    dag.isFound = !dag.isFound;
    kachi.updatedAt = new Date().toISOString();
    kachi.version = (kachi.version || 1) + 1;
    this.markKachiDirty(kachiId);
    this.saveKachis();
    return dag.isFound;
  }

  public deleteDagFromKachi(kachiId: string, dagId: string): boolean {
    const kachi = this.findKachiById(kachiId);
    if (!kachi || !kachi.dags) return false;
    const idx = kachi.dags.findIndex((d) => d.dagId === dagId);
    if (idx === -1) return false;
    kachi.dags.splice(idx, 1);
    kachi.rows.forEach((r) => {
      if (r.dagId === dagId) {
        delete r.dagId;
      }
    });
    kachi.updatedAt = new Date().toISOString();
    kachi.version = (kachi.version || 1) + 1;
    this.markKachiDirty(kachiId);
    this.saveKachis();
    return true;
  }

  public setRowDagId(kachiId: string, rowId: string, dagId?: string): boolean {
    const kachi = this.findKachiById(kachiId);
    if (!kachi) return false;
    const row = kachi.rows.find((r) => r.id === rowId);
    if (!row || row.isVoided) return false;
    if (dagId && dagId.trim()) {
      row.dagId = dagId.trim();
    } else {
      delete row.dagId;
    }
    row.updatedAt = new Date().toISOString();
    row.version = (row.version || 1) + 1;
    kachi.updatedAt = row.updatedAt;
    kachi.version = (kachi.version || 1) + 1;
    this.markKachiDirty(kachiId, rowId);
    this.saveKachis();
    return true;
  }

  public getRowsForDag(kachiId: string, dagId: string): KachiRow[] {
    const kachi = this.findKachiById(kachiId);
    if (!kachi) return [];
    return kachi.rows.filter((r) => !r.isVoided && r.dagId === dagId);
  }

  public setRowBiraToka(kachiId: string, rowId: string, val: string | number): boolean {
    const kachi = this.findKachiById(kachiId);
    if (!kachi || !this.canAccessKachiForCurrentUser(kachi)) return false;
    const row = kachi.rows.find((r) => r.id === rowId);
    if (!row || row.isVoided || !this.canAccessRowForCurrentUser(row, kachi)) return false;
    row.biraToka = val;
    row.updatedAt = new Date().toISOString();
    row.version = (row.version || 1) + 1;
    kachi.updatedAt = row.updatedAt;
    kachi.version = (kachi.version || 1) + 1;
    this.markKachiDirty(kachiId, rowId);
    this.scheduleDebouncedSaveKachis(150);
    return true;
  }

  public toggleRowBiraTokaFound(kachiId: string, rowId: string): boolean {
    const kachi = this.findKachiById(kachiId);
    if (!kachi || !this.canAccessKachiForCurrentUser(kachi)) return false;
    const row = kachi.rows.find((r) => r.id === rowId);
    if (!row || row.isVoided || !this.canAccessRowForCurrentUser(row, kachi)) return false;
    row.isBiraTokaFound = !row.isBiraTokaFound;
    row.updatedAt = new Date().toISOString();
    row.version = (row.version || 1) + 1;
    kachi.updatedAt = row.updatedAt;
    kachi.version = (kachi.version || 1) + 1;
    this.markKachiDirty(kachiId, rowId);
    this.saveKachis();
    return Boolean(row.isBiraTokaFound);
  }

  public setRowBiraTokaFound(kachiId: string, rowId: string, isFound: boolean): boolean {
    const kachi = this.findKachiById(kachiId);
    if (!kachi || !this.canAccessKachiForCurrentUser(kachi)) return false;
    const row = kachi.rows.find((r) => r.id === rowId);
    if (!row || row.isVoided || !this.canAccessRowForCurrentUser(row, kachi)) return false;
    row.isBiraTokaFound = Boolean(isFound);
    row.updatedAt = new Date().toISOString();
    row.version = (row.version || 1) + 1;
    kachi.updatedAt = row.updatedAt;
    kachi.version = (kachi.version || 1) + 1;
    this.markKachiDirty(kachiId, rowId);
    this.saveKachis();
    return true;
  }

  public setRowNote(kachiId: string, rowId: string, noteVal: string): boolean {
    const kachi = this.findKachiById(kachiId);
    if (!kachi || !this.canAccessKachiForCurrentUser(kachi)) return false;
    const row = kachi.rows.find((r) => r.id === rowId);
    if (!row || row.isVoided || !this.canAccessRowForCurrentUser(row, kachi)) return false;
    row.note = noteVal;
    row.updatedAt = new Date().toISOString();
    row.version = (row.version || 1) + 1;
    kachi.updatedAt = row.updatedAt;
    kachi.version = (kachi.version || 1) + 1;
    this.markKachiDirty(kachiId, rowId);
    this.scheduleDebouncedSaveKachis(150);
    return true;
  }

  public toggleRowSameDag(kachiId: string, rowId: string): boolean {
    const kachi = this.findKachiById(kachiId);
    if (!kachi || !this.canAccessKachiForCurrentUser(kachi)) return false;
    const row = kachi.rows.find((r) => r.id === rowId);
    if (!row || row.isVoided || !this.canAccessRowForCurrentUser(row, kachi)) return false;
    row.isSameDag = !row.isSameDag;
    if (!row.isSameDag) {
      row.isDagGroupStart = false;
    }
    row.updatedAt = new Date().toISOString();
    row.version = (row.version || 1) + 1;
    kachi.updatedAt = row.updatedAt;
    kachi.version = (kachi.version || 1) + 1;
    this.markKachiDirty(kachiId, rowId);
    this.saveKachis();
    return Boolean(row.isSameDag);
  }

  public toggleRowDagGroupStart(kachiId: string, rowId: string): boolean {
    const kachi = this.findKachiById(kachiId);
    if (!kachi || !this.canAccessKachiForCurrentUser(kachi)) return false;
    const row = kachi.rows.find((r) => r.id === rowId);
    if (!row || row.isVoided || !this.canAccessRowForCurrentUser(row, kachi)) return false;
    row.isSameDag = true;
    row.isDagGroupStart = !row.isDagGroupStart;
    row.updatedAt = new Date().toISOString();
    row.version = (row.version || 1) + 1;
    kachi.updatedAt = row.updatedAt;
    kachi.version = (kachi.version || 1) + 1;
    this.markKachiDirty(kachiId, rowId);
    this.saveKachis();
    return Boolean(row.isDagGroupStart);
  }

  public setKachiCustomerNote(kachiId: string, customerKey: string, note: string): boolean {
    const kachi = this.findKachiById(kachiId);
    if (!kachi || !this.canAccessKachiForCurrentUser(kachi)) return false;
    if (!kachi.customerNotes) {
      kachi.customerNotes = {};
    }
    kachi.customerNotes[customerKey] = note;
    kachi.updatedAt = new Date().toISOString();
    kachi.version = (kachi.version || 1) + 1;
    this.markKachiDirty(kachiId);
    this.saveKachis();
    return true;
  }

  public getKachiCustomerNotes(kachiId: string): Record<string, string> {
    const kachi = this.findKachiById(kachiId);
    if (!kachi || !kachi.customerNotes) return {};
    return kachi.customerNotes;
  }

  public getActiveRows(kachiId?: string): KachiRow[] {
    if (kachiId) {
      const k = this.findKachiById(kachiId);
      return k && !k.isVoided ? k.rows.filter((r) => !r.isVoided) : [];
    }
    const result: KachiRow[] = [];
    this.kachis.forEach((k) => {
      if (!k.isVoided) {
        result.push(...k.rows.filter((r) => !r.isVoided));
      }
    });
    return result;
  }

  public getVoidedRows(kachiId?: string): KachiRow[] {
    if (kachiId) {
      const k = this.findKachiById(kachiId);
      return k ? k.rows.filter((r) => r.isVoided) : [];
    }
    const result: KachiRow[] = [];
    this.kachis.forEach((k) => {
      result.push(...k.rows.filter((r) => r.isVoided));
    });
    return result;
  }

  public getAllRows(kachiId?: string): KachiRow[] {
    if (kachiId) {
      const k = this.findKachiById(kachiId);
      return k ? [...k.rows] : [];
    }
    const result: KachiRow[] = [];
    this.kachis.forEach((k) => {
      result.push(...k.rows);
    });
    return result;
  }

  public findRowById(rowId: string): { kachi: Kachi; row: KachiRow } | null {
    for (const kachi of this.kachis) {
      const row = kachi.rows.find((r) => r.id === rowId);
      if (row) {
        return { kachi, row };
      }
    }
    return null;
  }

  public restoreVoidedRow(kachiId: string, rowId: string): boolean {
    if (!this.canPerformAction('restore', 'restore')) {
      console.warn('Unauthorized: Missing permission to restore voided rows.');
      return false;
    }
    const kachi = this.findKachiById(kachiId);
    if (!kachi) return false;
    const targetRow = kachi.rows.find((r) => r.id === rowId);
    if (!targetRow || !targetRow.isVoided) return false;
    targetRow.isVoided = false;
    targetRow.status = 'active';
    delete targetRow.voidedAt;
    delete targetRow.voidedBy;
    targetRow.updatedAt = new Date().toISOString();
    targetRow.version = (targetRow.version || 1) + 1;
    kachi.updatedAt = targetRow.updatedAt;
    kachi.version = (kachi.version || 1) + 1;
    const newSnapshot = this.createRowSnapshot(targetRow, kachiId);
    this.recordAudit('CREATE', rowId, null, newSnapshot, kachiId);
    this.markKachiDirty(kachiId, rowId);
    this.saveKachis();
    return true;
  }

  public createRowSnapshot(row: KachiRow, kachiId?: string): TokaRowAuditValues {
    const totalVal =
      typeof row.total === 'number'
        ? row.total
        : calculateRowTotal(row.quantity, row.rate);
    const qtyVal =
      row.quantity !== undefined && row.quantity !== null ? row.quantity : '';
    const rateVal =
      row.rate !== undefined && row.rate !== null ? row.rate : '';
    return {
      rowId: row.id,
      id: row.id,
      kachiId: kachiId || '',
      customerId: row.customerId || '',
      customer: row.customer || '',
      quantity: qtyVal,
      rate: rateVal,
      total: totalVal,
      'পরিমাণ': qtyVal,
      'দর': rateVal,
      'মোট': totalVal,
    };
  }

  public recordAudit(
    action: AuditActionType,
    rowId: string,
    prevValues: TokaRowAuditValues | null,
    newValues: TokaRowAuditValues | null,
    kachiId?: string
  ): TokaAuditRecord | null {
    let changedFields: AuditChangedField[] = [];
    if (action === 'UPDATE') {
      changedFields = getRowChangedFields(prevValues, newValues);
      if (changedFields.length === 0) {
        return null;
      }
    }
    const auditId = 'aud_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8);
    const role = this.currentUserRole;
    const record: TokaAuditRecord = {
      auditId,
      transactionId: rowId,
      rowId,
      kachiId: kachiId || prevValues?.kachiId || newValues?.kachiId || '',
      action,
      actionType: action,
      type: action,
      previousValues: prevValues ? { ...prevValues } : null,
      prevValues: prevValues ? { ...prevValues } : null,
      newValues: newValues ? { ...newValues } : null,
      changedFields,
      changedFieldsEnglish: getRowChangedFieldsEnglish(changedFields),
      timestamp: new Date().toISOString(),
      userIdentifier: role,
      userId: role,
      userRole: role,
      employeeId: role,
    };
    this.auditLogs.push(record);
    this.dirtyAuditLogs.push(record);
    this.persistAuditLogs();
    const targetKachiId = kachiId || prevValues?.kachiId || newValues?.kachiId || '';
    if (newValues) {
      this.lastAuditedRowSnapshots.set(rowId, { ...newValues });
      if (targetKachiId) {
        let set = this.auditedRowIdsByKachi.get(targetKachiId);
        if (!set) {
          set = new Set<string>();
          this.auditedRowIdsByKachi.set(targetKachiId, set);
        }
        set.add(rowId);
      }
    } else if (action === 'VOID') {
      this.lastAuditedRowSnapshots.delete(rowId);
      if (targetKachiId) {
        this.auditedRowIdsByKachi.get(targetKachiId)?.delete(rowId);
      }
    }
    return record;
  }

  public detectAndAuditRowChanges(
    targetKachiIds?: Set<string>,
    targetRowIds?: Set<string>,
    wholeKachiIds?: Set<string>
  ): void {
    const isPartial = Boolean(targetKachiIds && targetKachiIds.size > 0);
    const hasSpecificRows = Boolean(targetRowIds && targetRowIds.size > 0);
    const currentRowIds = new Set<string>();

    for (const kachi of this.kachis) {
      if (isPartial && !targetKachiIds!.has(kachi.id)) {
        continue;
      }

      const forceFullKachiScan = !isPartial || !hasSpecificRows || Boolean(wholeKachiIds && wholeKachiIds.has(kachi.id));

      if (kachi.isVoided) {
        for (const row of kachi.rows) {
          if (!row.isVoided) {
            row.isVoided = true;
          }
          if (this.lastAuditedRowSnapshots.has(row.id)) {
            const lastSnapshot = this.lastAuditedRowSnapshots.get(row.id)!;
            this.recordAudit('VOID', row.id, lastSnapshot, null, kachi.id);
          }
        }
        continue;
      }

      if (!forceFullKachiScan) {
        // Fast O(dirtyRow) path: inspect only rows in targetRowIds inside this Kachi
        const rowMap = new Map<string, KachiRow>();
        for (const r of kachi.rows) {
          if (targetRowIds!.has(r.id)) {
            rowMap.set(r.id, r);
          }
        }
        for (const r of rowMap.values()) {
          if (r.isVoided) {
            if (this.lastAuditedRowSnapshots.has(r.id)) {
              const lastSnapshot = this.lastAuditedRowSnapshots.get(r.id)!;
              this.recordAudit('VOID', r.id, lastSnapshot, null, kachi.id);
            }
            continue;
          }
          const lastSnapshot = this.lastAuditedRowSnapshots.get(r.id);
          const currentSnapshot = this.createRowSnapshot(r, kachi.id);
          if (!lastSnapshot) {
            this.recordAudit('CREATE', r.id, null, currentSnapshot, kachi.id);
          } else {
            const changed = getRowChangedFields(lastSnapshot, currentSnapshot);
            if (changed.length > 0) {
              this.recordAudit('UPDATE', r.id, lastSnapshot, currentSnapshot, kachi.id);
            }
          }
        }
        continue;
      }

      const kachiActiveIds = isPartial ? new Set<string>() : currentRowIds;
      for (const row of kachi.rows) {
        if (row.isVoided) {
          if (this.lastAuditedRowSnapshots.has(row.id)) {
            const lastSnapshot = this.lastAuditedRowSnapshots.get(row.id)!;
            this.recordAudit('VOID', row.id, lastSnapshot, null, kachi.id);
          }
          continue;
        }
        kachiActiveIds.add(row.id);
        const lastSnapshot = this.lastAuditedRowSnapshots.get(row.id);
        const currentSnapshot = this.createRowSnapshot(row, kachi.id);
        if (!lastSnapshot) {
          this.recordAudit('CREATE', row.id, null, currentSnapshot, kachi.id);
        } else {
          const changed = getRowChangedFields(lastSnapshot, currentSnapshot);
          if (changed.length > 0) {
            this.recordAudit('UPDATE', row.id, lastSnapshot, currentSnapshot, kachi.id);
          }
        }
      }

      if (isPartial) {
        const auditedSet = this.auditedRowIdsByKachi.get(kachi.id);
        if (auditedSet) {
          for (const rid of Array.from(auditedSet)) {
            if (!kachiActiveIds.has(rid)) {
              const oldSnapshot = this.lastAuditedRowSnapshots.get(rid);
              if (oldSnapshot) {
                this.recordAudit('VOID', rid, oldSnapshot, null, kachi.id);
              }
            }
          }
        }
      }
    }

    if (!isPartial) {
      for (const [rowId, oldSnapshot] of this.lastAuditedRowSnapshots.entries()) {
        if (!currentRowIds.has(rowId)) {
          this.recordAudit('VOID', rowId, oldSnapshot, null, oldSnapshot.kachiId);
        }
      }
    }
  }

  public getAuditLogs(): readonly TokaAuditRecord[] {
    return [...this.auditLogs];
  }

  public getAuditLogsForRow(rowId: string): TokaAuditRecord[] {
    return this.auditLogs.filter(
      (log) => log.rowId === rowId || log.transactionId === rowId
    );
  }

  public getAuditLogById(auditId: string): TokaAuditRecord | undefined {
    return this.auditLogs.find((log) => log.auditId === auditId);
  }

  public updateRow(
    kachiId: string,
    rowId: string,
    updates: {
      customer?: string;
      customerId?: string;
      quantity?: number | string;
      rate?: number | string;
      total?: number;
    }
  ): KachiRow | null {
    const kachi = this.findKachiById(kachiId);
    if (!kachi) return null;
    const row = kachi.rows.find((r) => r.id === rowId);
    if (!row) return null;
    if (row.isVoided) return null;
    if (!this.canAccessRowForCurrentUser(row, kachi)) return null;
    const prevSnapshot = this.createRowSnapshot(row, kachiId);
    const activeAuthor = this.getActiveAuthorName();
    row.recordedBy = activeAuthor;
    row.staffId = activeAuthor;
    const sess = authService.getSession();
    if (sess && !row.createdByUserId) {
      row.createdByUserId = sess.user.userId;
      row.createdBy = sess.user.displayName.trim();
      row.createdByUsername = sess.user.username;
    }
    if (updates.customer !== undefined) row.customer = updates.customer;
    if (updates.customerId !== undefined) row.customerId = updates.customerId;
    if (updates.quantity !== undefined) row.quantity = updates.quantity;
    if (updates.rate !== undefined) row.rate = updates.rate;
    if (updates.total !== undefined) {
      row.total = updates.total;
    } else if (updates.quantity !== undefined || updates.rate !== undefined) {
      row.total = calculateRowTotal(row.quantity, row.rate);
    }
    row.version = (row.version || 1) + 1;
    row.updatedAt = new Date().toISOString();
    row.syncPending = true;
    kachi.updatedAt = row.updatedAt;
    kachi.version = (kachi.version || 1) + 1;
    const nextSnapshot = this.createRowSnapshot(row, kachiId);
    this.recordAudit('UPDATE', row.id, prevSnapshot, nextSnapshot, kachiId);
    this.markKachiDirty(kachiId, row.id);
    this.saveKachis();

    syncService.enqueue('row', row.id, 'UPDATE', row, {
      kachiId: kachi.id,
      staffName: row.recordedBy || this.getActiveAuthorName(),
      version: row.version
    });

    return row;
  }

  public syncStaffAssignmentUI?: () => void;

  public getStaffList(): string[] {
    const storage = getSafeStorage();
    if (storage) {
      const saved = storage.getItem(this.scopedKey('dainik_toka_staff_list_v1'));
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        } catch (e) {}
      }
    }
    if (!this.activeArotId || this.activeArotId === 'arot_1') {
      return [...DEFAULT_STAFF_MEMBERS];
    }
    return [];
  }

  public addCustomStaffMember(name: string): void {
    const trimmed = (name || '').trim();
    if (!trimmed) return;
    const list = this.getStaffList();
    if (!list.includes(trimmed)) {
      list.push(trimmed);
      this.tryMirrorToLocalStorage(this.scopedKey('dainik_toka_staff_list_v1'), JSON.stringify(list));
    }
  }

  public assignStaffToKachi(kachiId: string, staffName: string): boolean {
    const kachi = this.findKachiById(kachiId);
    if (!kachi) return false;
    kachi.assignedStaffName = staffName.trim();
    kachi.assignedStaffId = 'staff_' + staffName.trim();
    kachi.updatedAt = new Date().toISOString();
    kachi.version = (kachi.version || 1) + 1;
    this.markKachiDirty(kachiId);
    this.saveKachis();
    syncService.enqueue('kachi', kachi.id, 'UPDATE', kachi, {
      kachiId: kachi.id,
      staffName: staffName.trim(),
      version: kachi.version
    });
    return true;
  }

  public getKachisForStaff(staffName?: string): Kachi[] {
    const target = (staffName || this.getActiveAuthorName()).trim();
    return this.getKachis().filter((k) => k.assignedStaffName === target);
  }

  // --- State Accessors & Controls ---
  public getCurrentView(): ViewType {
    return this.currentView;
  }

  public setCurrentView(view: ViewType): void {
    this.currentView = view;
  }

  public getCurrentUserRole(): UserRole {
    const sess = authService.getSession();
    if (sess) {
      if (sess.user.role === 'platform_super_admin' || sess.user.role === 'arot_admin') {
        return 'super_admin';
      }
      if (sess.user.role === 'moderator') {
        return 'moderator';
      }
      return 'employee';
    }
    return this.currentUserRole;
  }

  public setCurrentUserRole(role: UserRole): void {
    this.currentUserRole = role;
  }

  public getStaffUserName(): string {
    const sess = authService.getSession();
    if (sess && (sess.user.role === 'staff' || sess.user.role === 'moderator')) {
      return sess.user.displayName.trim();
    }
    if (this.staffUserName && this.staffUserName.trim()) {
      return this.staffUserName.trim();
    }
    const storage = getSafeStorage();
    if (storage) {
      const saved = storage.getItem(this.scopedKey('dainik_toka_staff_user_name_v1'));
      if (saved && saved.trim()) {
        this.staffUserName = saved.trim();
        return this.staffUserName;
      }
    }
    if (sess) {
      return sess.user.displayName.trim();
    }
    return 'মননা';
  }

  public getActiveAuthorName(): string {
    const sess = authService.getSession();
    if (sess) {
      if (sess.user.role === 'staff' || sess.user.role === 'moderator') {
        return sess.user.displayName.trim();
      }
    }
    const staffName = this.getStaffUserName();
    if (staffName && staffName.trim()) {
      return staffName.trim();
    }
    return sess ? sess.user.displayName.trim() : 'মননা';
  }

  public setStaffUserName(name: string): void {
    const sess = authService.getSession();
    if (sess && (sess.user.role === 'staff' || sess.user.role === 'moderator')) {
      this.staffUserName = sess.user.displayName.trim();
      return;
    }
    this.staffUserName = (name || '').trim();
    try {
      const storage = getSafeStorage();
      if (storage) {
        storage.setItem(this.scopedKey('dainik_toka_staff_user_name_v1'), this.staffUserName);
      }
    } catch (e) {
      console.error('Failed to save staff user name:', e);
    }
  }

  public getCurrentUserName(): string {
    const sess = authService.getSession();
    if (sess) {
      return sess.user.displayName.trim();
    }
    if (this.currentUserRole === 'super_admin') {
      return 'হাজী মোহাম্মদ হারুন সওদাগর';
    }
    return this.getStaffUserName();
  }

  public setCurrentUserName(name: string): void {
    this.currentUserName = (name || '').trim();
    try {
      const storage = getSafeStorage();
      if (storage) {
        storage.setItem(this.scopedKey('dainik_toka_current_user_name_v1'), this.currentUserName);
      }
    } catch (e) {
      console.error('Failed to save current user name:', e);
    }
  }

  public syncActiveArotProfileOverride(arotId: string, profile: Partial<BusinessProfile>): void {
    const active = authService.getActiveArot();
    const effectiveId = active?.arotId || this.activeArotId || 'arot_1';
    if (arotId !== effectiveId) return;
    this.activeArotProfileOverride = {
      bismillahText: profile.bismillahText || '',
      aratName: profile.aratName || '',
      ownerName: profile.ownerName || '',
      phone: profile.phone || '',
      address: profile.address || '',
      founder: profile.founder || '',
      marka: profile.marka || '',
    };
  }

  public getFormattedArotBannerLine(profileArg?: BusinessProfile): string {
    const profile = profileArg || this.getBusinessProfile();
    const parts: string[] = [];
    if (profile.aratName && profile.aratName.trim()) {
      parts.push(profile.aratName.trim());
    }
    if (profile.ownerName && profile.ownerName.trim()) {
      const cleanOwner = profile.ownerName.trim().replace(/^প্রোঃ\s*/, '');
      if (cleanOwner) parts.push(`প্রোঃ ${cleanOwner}`);
    }
    if (profile.founder && profile.founder.trim()) {
      const cleanFounder = profile.founder.trim().replace(/^প্রতিষ্ঠাতা\s*[:ঃ]?\s*/, '');
      if (cleanFounder) parts.push(`প্রতিষ্ঠাতা: ${cleanFounder}`);
    }
    return parts.join(' • ');
  }

  public getBusinessProfile(): BusinessProfile {
    const storage = getSafeStorage();
    const activeArot = authService.getActiveArot();
    const effectiveArotId = activeArot?.arotId || this.activeArotId || 'arot_1';

    if (effectiveArotId !== 'arot_1') {
      const baseProfile: BusinessProfile = {
        bismillahText: activeArot?.bismillahText ?? this.activeArotProfileOverride?.bismillahText ?? '',
        aratName: activeArot?.name || this.activeArotProfileOverride?.aratName || 'নতুন পান আড়ত',
        ownerName: activeArot?.ownerName ?? this.activeArotProfileOverride?.ownerName ?? '',
        phone: activeArot?.phone ?? this.activeArotProfileOverride?.phone ?? '',
        address: activeArot?.address ?? this.activeArotProfileOverride?.address ?? '',
        founder: activeArot?.founder ?? this.activeArotProfileOverride?.founder ?? '',
        marka: activeArot?.marka ?? this.activeArotProfileOverride?.marka ?? '',
      };
      if (storage) {
        const scopedRaw = storage.getItem(this.scopedKey('dainik_toka_business_profile_v1'));
        if (scopedRaw) {
          try {
            const parsed = JSON.parse(scopedRaw);
            if (parsed && typeof parsed === 'object') {
              return {
                bismillahText: activeArot?.bismillahText !== undefined ? activeArot.bismillahText : (parsed.bismillahText ?? baseProfile.bismillahText),
                aratName: activeArot?.name || parsed.aratName || baseProfile.aratName,
                ownerName: activeArot?.ownerName !== undefined ? activeArot.ownerName : (parsed.ownerName ?? baseProfile.ownerName),
                phone: activeArot?.phone !== undefined ? activeArot.phone : (parsed.phone ?? baseProfile.phone),
                address: activeArot?.address !== undefined ? activeArot.address : (parsed.address ?? baseProfile.address),
                founder: activeArot?.founder !== undefined ? activeArot.founder : (parsed.founder ?? baseProfile.founder),
                marka: activeArot?.marka !== undefined ? activeArot.marka : (parsed.marka ?? baseProfile.marka),
              };
            }
          } catch {
            // ignore
          }
        }
      }
      return baseProfile;
    }

    const PRIMARY_DEFAULT: Required<BusinessProfile> = {
      bismillahText: 'বিসমিল্লাহির রাহমানির রাহিম',
      aratName: 'বিসমিল্লাহ ও খাজা আজমির পান আড়ত',
      ownerName: 'হাজী মোহাম্মদ হারুন সওদাগর',
      phone: '০১৮১৯৬৪২৫২৭, ০১৭৯১৯৮০০০৯',
      address: 'মুনিরী মার্কেট, শাহ আমানত সেতু সংযোগ, এক কিলোমিটার, রাহাত্তারপুল, চট্টগ্রাম।',
      founder: 'আলহাজ্ব নুরুল ইসলাম সওদাগর',
      marka: 'H+N মার্কায় পান বিক্রয় করা হয়',
    };

    const profile: BusinessProfile = {
      bismillahText: activeArot?.bismillahText || this.activeArotProfileOverride?.bismillahText || PRIMARY_DEFAULT.bismillahText,
      aratName: activeArot?.name || this.activeArotProfileOverride?.aratName || PRIMARY_DEFAULT.aratName,
      ownerName: activeArot?.ownerName || this.activeArotProfileOverride?.ownerName || PRIMARY_DEFAULT.ownerName,
      phone: activeArot?.phone || this.activeArotProfileOverride?.phone || PRIMARY_DEFAULT.phone,
      address: activeArot?.address || this.activeArotProfileOverride?.address || PRIMARY_DEFAULT.address,
      founder: activeArot?.founder || this.activeArotProfileOverride?.founder || PRIMARY_DEFAULT.founder,
      marka: activeArot?.marka || this.activeArotProfileOverride?.marka || PRIMARY_DEFAULT.marka,
    };

    if (!activeArot && !this.activeArotProfileOverride && storage) {
      const candidateKeys = [
        this.scopedKey('dainik_toka_business_profile_v1'),
        'dainik_toka_business_profile_v1',
        'business_profile',
        'businessProfile',
        'account_profile',
        'accountProfile',
        'arat_profile',
        'shop_profile'
      ];
      for (const k of candidateKeys) {
        const raw = storage.getItem(k);
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
              if (parsed.bismillahText) {
                profile.bismillahText = String(parsed.bismillahText).trim();
              }
              if (parsed.aratName || parsed.arotName || parsed.businessName || parsed.name) {
                const aName = (parsed.aratName || parsed.arotName || parsed.businessName || parsed.name || '').trim();
                profile.aratName = (aName === 'মেসার্স মুনা এন্টারপ্রাইজ' || !aName) ? PRIMARY_DEFAULT.aratName : aName;
              }
              if (parsed.ownerName || parsed.owner || parsed.proprietor || parsed.userName) {
                const ownerCandidate = (parsed.ownerName || parsed.owner || parsed.proprietor || parsed.userName || '').trim();
                profile.ownerName = (ownerCandidate === 'Monna' || ownerCandidate === 'মোঃ হাসানুজ্জামান (মননা)' || !ownerCandidate) ? PRIMARY_DEFAULT.ownerName : ownerCandidate;
              }
              if (parsed.phone || parsed.mobile) {
                const pCandidate = (parsed.phone || parsed.mobile || '').trim();
                profile.phone = (!pCandidate || pCandidate === '০১৭১১-২৩৪৫৬৭' || pCandidate === '০১৮১৯৬৪২৫২৭') ? PRIMARY_DEFAULT.phone : pCandidate;
              }
              if (parsed.address) {
                const aCandidate = parsed.address.trim().replace(/এক\s*কিলমিটার/g, 'এক কিলোমিটার');
                profile.address = (!aCandidate || aCandidate.includes('কাওরান বাজার')) ? PRIMARY_DEFAULT.address : aCandidate;
              }
              if (parsed.founder) {
                const fCandidate = parsed.founder.trim();
                profile.founder = (fCandidate === 'হাজী মোঃ সামসুল হক' || !fCandidate) ? PRIMARY_DEFAULT.founder : fCandidate;
              }
              if (parsed.marka) {
                profile.marka = parsed.marka.trim();
              }
              break;
            }
          } catch {
            // skip
          }
        }
      }
      const directOwner = storage.getItem('dainik_toka_owner_name_v1') || storage.getItem('owner_name') || storage.getItem('ownerName');
      if (directOwner && directOwner.trim()) {
        const trimmedOwner = directOwner.trim();
        profile.ownerName = (trimmedOwner === 'Monna' || trimmedOwner === 'মোঃ হাসানুজ্জামান (মননা)') ? PRIMARY_DEFAULT.ownerName : trimmedOwner;
      }
      const directArat = storage.getItem('dainik_toka_arat_name_v1') || storage.getItem('arat_name') || storage.getItem('aratName');
      if (directArat && directArat.trim()) {
        const trimmedArat = directArat.trim();
        profile.aratName = (trimmedArat === 'মেসার্স মুনা এন্টারপ্রাইজ') ? PRIMARY_DEFAULT.aratName : trimmedArat;
      }
    }

    if (!profile.bismillahText || !profile.bismillahText.trim()) {
      profile.bismillahText = PRIMARY_DEFAULT.bismillahText;
    }
    if (!profile.ownerName || !profile.ownerName.trim() || profile.ownerName === 'Monna' || profile.ownerName === 'মোঃ হাসানুজ্জামান (মননা)') {
      profile.ownerName = PRIMARY_DEFAULT.ownerName;
    }
    if (!profile.aratName || !profile.aratName.trim() || profile.aratName === 'মেসার্স মুনা এন্টারপ্রাইজ') {
      profile.aratName = PRIMARY_DEFAULT.aratName;
    }
    if (!profile.founder || !profile.founder.trim() || profile.founder === 'হাজী মোঃ সামসুল হক') {
      profile.founder = PRIMARY_DEFAULT.founder;
    }
    if (!profile.phone || !profile.phone.trim() || profile.phone === '০১৭১১-২৩৪৫৬৭' || profile.phone === '০১৮১৯৬৪২৫২৭') {
      profile.phone = PRIMARY_DEFAULT.phone;
    }
    if (!profile.address || !profile.address.trim() || profile.address.includes('কাওরান বাজার')) {
      profile.address = PRIMARY_DEFAULT.address;
    } else {
      profile.address = profile.address.replace(/এক\s*কিলমিটার/g, 'এক কিলোমিটার');
    }
    if (!profile.marka || !profile.marka.trim()) {
      profile.marka = PRIMARY_DEFAULT.marka;
    }
    return profile;
  }

  public saveBusinessProfile(updates: Partial<BusinessProfile>): void {
    if (authService.isReadOnlyInspection()) return;
    const current = this.getBusinessProfile();
    const updated: BusinessProfile = {
      ...current,
      ...updates,
    };
    if (!this.activeArotId || this.activeArotId === 'arot_1') {
      if (updated.ownerName === 'Monna' || updated.ownerName === 'মোঃ হাসানুজ্জামান (মননা)') {
        updated.ownerName = 'হাজী মোহাম্মদ হারুন সওদাগর';
      }
      if (updated.aratName === 'মেসার্স মুনা এন্টারপ্রাইজ') {
        updated.aratName = 'বিসমিল্লাহ ও খাজা আজমির পান আড়ত';
      }
      if (updated.founder === 'হাজী মোঃ সামসুল হক') {
        updated.founder = 'আলহাজ্ব নুরুল ইসলাম সওদাগর';
      }
    } else {
      this.activeArotProfileOverride = updated;
    }
    saveStatusService.notifyLocalSaving();
    const localOk = this.tryMirrorToLocalStorage(this.scopedKey('dainik_toka_business_profile_v1'), JSON.stringify(updated));
    if (updated.ownerName) {
      this.tryMirrorToLocalStorage(this.scopedKey('dainik_toka_owner_name_v1'), updated.ownerName);
      this.setCurrentUserName(updated.ownerName);
    }
    if (updated.aratName) {
      this.tryMirrorToLocalStorage(this.scopedKey('dainik_toka_arat_name_v1'), updated.aratName);
    }
    this.enqueueMetaWrite(
      () => indexedDbService.saveMetaValue('business_profile', updated),
      localOk,
      'ব্যবসায়িক প্রোফাইল'
    );
  }

  public getSelectedChalanKachiId(): string {
    return this.selectedChalanKachiId;
  }

  public setSelectedChalanKachiId(id: string): void {
    this.selectedChalanKachiId = id;
  }

  public getAssignedEmployeeKachiId(): string {
    return this.assignedEmployeeKachiId;
  }

  public setAssignedEmployeeKachiId(id: string): void {
    this.assignedEmployeeKachiId = id;
  }

  public getIsKotiyanFinalized(): boolean {
    return this.isKotiyanFinalized;
  }

  public setIsKotiyanFinalized(finalized: boolean): void {
    if (authService.isReadOnlyInspection()) return;
    this.isKotiyanFinalized = finalized;
    saveStatusService.notifyLocalSaving();
    const localOk = this.tryMirrorToLocalStorage(this.scopedKey(KOTIYAN_FINALIZED_KEY), String(finalized));
    this.enqueueMetaWrite(
      () => indexedDbService.saveMetaValue('kotiyan_finalized', finalized),
      localOk,
      'খতিয়ান চূড়ান্ত অবস্থা'
    );
  }

  public getCustomerSearchQuery(): string {
    return this.customerSearchQuery;
  }

  public setCustomerSearchQuery(query: string): void {
    this.customerSearchQuery = query;
  }

  public getCustomerStatusFilter(): CustomerStatusFilter {
    return this.customerStatusFilter;
  }

  public setCustomerStatusFilter(filter: CustomerStatusFilter): void {
    this.customerStatusFilter = filter;
  }

  public getCurrentViewingCustomerId(): string | null {
    return this.currentViewingCustomerId;
  }

  public setCurrentViewingCustomerId(id: string | null): void {
    this.currentViewingCustomerId = id;
  }

  public getPendingDeleteKachiId(): string | null {
    return this.pendingDeleteKachiId;
  }

  public setPendingDeleteKachiId(id: string | null): void {
    this.pendingDeleteKachiId = id;
  }

  public getPendingDeleteRowInfo(): PendingDeleteRowInfo | null {
    return this.pendingDeleteRowInfo;
  }

  public setPendingDeleteRowInfo(info: PendingDeleteRowInfo | null): void {
    this.pendingDeleteRowInfo = info;
  }

  public getNextCustomerCodeSeq(): number {
    return this.nextCustomerCodeSeq;
  }

  public incrementCustomerCodeSeq(): number {
    return this.nextCustomerCodeSeq++;
  }

  public setNextCustomerCodeSeq(seq: number): void {
    if (seq >= this.nextCustomerCodeSeq) {
      this.nextCustomerCodeSeq = seq;
      this.tryMirrorToLocalStorage(this.scopedKey(SEQ_STORAGE_KEY), String(this.nextCustomerCodeSeq));
      indexedDbService.saveMetaValue('customer_seq', this.nextCustomerCodeSeq).catch(() => {});
    }
  }

  public getChalanDeductions(kachiId: string): ChalanDeductions {
    const kachi = this.findKachiById(kachiId);
    const kachiBechal =
      kachi && kachi.bechal !== undefined && kachi.bechal !== null && kachi.bechal !== ''
        ? String(kachi.bechal)
        : '';
    if (!this.chalanDeductionsMap[kachiId]) {
      this.chalanDeductionsMap[kachiId] = {
        commissionPercent: '12',
        pani: '',
        hasil: '',
        kuli: '',
        kata: '',
        bhara: '',
        bechal: kachiBechal,
        onnano: '',
        briddhi: '',
        howlad: '',
      };
    } else {
      const d = this.chalanDeductionsMap[kachiId];
      if (d.commissionPercent === undefined || d.commissionPercent === '') {
        d.commissionPercent = '12';
      }
      if (d.pani === undefined) {
        d.pani = '';
      }
      if (d.hasil === undefined) {
        d.hasil = '';
      }
      if (d.bechal === undefined) {
        d.bechal = kachiBechal;
      }
      if (d.briddhi === undefined) {
        d.briddhi = '';
      }
      if (d.howlad === undefined) {
        d.howlad = '';
      }
      const effectiveKuli = (d.kuli !== undefined && d.kuli !== null && String(d.kuli).trim() !== '')
        ? d.kuli
        : ((d.onnano !== undefined && d.onnano !== null && String(d.onnano).trim() !== '') ? d.onnano : '');
      d.kuli = effectiveKuli;
      d.onnano = effectiveKuli;
    }
    return { ...this.chalanDeductionsMap[kachiId] };
  }

  private scheduleChalanMetaFlush(flag: 'deductions' | 'supplierInfo' | 'workingRows' | 'numbers'): void {
    this.chalanDataVersion += 1;
    this.chalanRecordsCache.clear();
    this.pendingChalanMetaFlags[flag] = true;
    saveStatusService.notifyLocalSaving();
    if (this.chalanMetaFlushTimer) {
      clearTimeout(this.chalanMetaFlushTimer);
    }
    this.chalanMetaFlushTimer = setTimeout(() => {
      this.chalanMetaFlushTimer = null;
      this.flushPendingChalanMetaSavesNow();
    }, 80);
  }

  public flushPendingChalanMetaSavesNow(): void {
    if (this.chalanMetaFlushTimer) {
      clearTimeout(this.chalanMetaFlushTimer);
      this.chalanMetaFlushTimer = null;
    }
    if (authService.isReadOnlyInspection()) {
      this.pendingChalanMetaFlags.deductions = false;
      this.pendingChalanMetaFlags.supplierInfo = false;
      this.pendingChalanMetaFlags.workingRows = false;
      this.pendingChalanMetaFlags.numbers = false;
      return;
    }
    if (this.pendingChalanMetaFlags.deductions) {
      this.pendingChalanMetaFlags.deductions = false;
      const snapshot = this.fastClone(this.chalanDeductionsMap);
      const localOk = this.tryMirrorToLocalStorage(this.scopedKey(CHALAN_DEDUCTIONS_KEY), JSON.stringify(snapshot));
      this.enqueueMetaWrite(
        () => indexedDbService.saveMetaValue('chalan_deductions', snapshot),
        localOk,
        'চালান কর্তন'
      );
    }
    if (this.pendingChalanMetaFlags.supplierInfo) {
      this.pendingChalanMetaFlags.supplierInfo = false;
      const snapshot = this.fastClone(this.chalanSupplierInfoMap);
      const localOk = this.tryMirrorToLocalStorage(this.scopedKey(CHALAN_SUPPLIER_INFO_KEY), JSON.stringify(snapshot));
      this.enqueueMetaWrite(
        () => indexedDbService.saveMetaValue('chalan_supplier_info', snapshot),
        localOk,
        'চালান মহাজন তথ্য'
      );
    }
    if (this.pendingChalanMetaFlags.workingRows) {
      this.pendingChalanMetaFlags.workingRows = false;
      const snapshot = this.fastClone(this.chalanWorkingRowsMap);
      const localOk = this.tryMirrorToLocalStorage(this.scopedKey(CHALAN_WORKING_ROWS_KEY), JSON.stringify(snapshot));
      this.enqueueMetaWrite(
        () => indexedDbService.saveMetaValue('chalan_working_rows', snapshot),
        localOk,
        'চালান সারি'
      );
    }
    if (this.pendingChalanMetaFlags.numbers) {
      this.pendingChalanMetaFlags.numbers = false;
      const numMapSnap = this.fastClone(this.chalanNumbersMap);
      const seqSnap = this.nextChalanSeq;
      const localOk1 = this.tryMirrorToLocalStorage(this.scopedKey(CHALAN_NUMBERS_KEY), JSON.stringify(numMapSnap));
      const localOk2 = this.tryMirrorToLocalStorage(this.scopedKey(CHALAN_SEQ_KEY), String(seqSnap));
      this.enqueueMetaWrite(
        async () => {
          const a = await indexedDbService.saveMetaValue('chalan_numbers', numMapSnap);
          const b = await indexedDbService.saveMetaValue('chalan_seq', seqSnap);
          return a && b;
        },
        localOk1 && localOk2,
        'চালান নম্বর'
      );
    }
  }

  public saveChalanDeductions(kachiId: string, deductions: Partial<ChalanDeductions>): void {
    if (authService.isReadOnlyInspection()) return;
    const kachi = this.findKachiById(kachiId);
    if (authService.isAuthenticated() && kachi && !this.canAccessKachiForCurrentUser(kachi)) return;
    const current = this.getChalanDeductions(kachiId);
    const updated = {
      ...current,
      ...deductions,
    };
    if (deductions.kuli !== undefined && String(deductions.kuli).trim() !== '') {
      updated.kuli = deductions.kuli;
      updated.onnano = deductions.kuli;
    } else if (deductions.onnano !== undefined && String(deductions.onnano).trim() !== '') {
      updated.kuli = deductions.onnano;
      updated.onnano = deductions.onnano;
    } else if (deductions.kuli === '' && deductions.onnano === undefined) {
      updated.onnano = '';
    } else if (deductions.onnano === '' && deductions.kuli === undefined) {
      updated.kuli = '';
    }
    this.chalanDeductionsMap[kachiId] = updated;
    this.scheduleChalanMetaFlush('deductions');
  }

  public getChalanSupplierInfo(kachiId: string): ChalanSupplierInfo {
    if (this.chalanSupplierInfoMap[kachiId]) {
      const saved = this.chalanSupplierInfoMap[kachiId];
      return {
        ...saved,
        phone: saved.phone === '০১XXXXXXXXX' ? '' : (saved.phone || ''),
      };
    }
    const kachi = this.findKachiById(kachiId);
    let defaultName = kachi ? kachi.name : 'মহাজন';
    let defaultAddress = 'গ্রাম/উপজেলা';
    const defaultPhone = '';
    if (kachi && kachi.name && kachi.name.trim() && kachi.name !== 'নতুন কাঁচি') {
      const parts = kachi.name.split('/');
      const nameLoc = parts[0].trim();
      if (nameLoc.includes(',')) {
        const subParts = nameLoc.split(',');
        defaultName = subParts[0].trim();
        defaultAddress = subParts.slice(1).join(',').trim();
      } else {
        defaultName = nameLoc;
      }
    }
    const info: ChalanSupplierInfo = {
      name: defaultName,
      address: defaultAddress,
      phone: defaultPhone,
    };
    this.chalanSupplierInfoMap[kachiId] = info;
    return { ...info };
  }

  public saveChalanSupplierInfo(kachiId: string, info: Partial<ChalanSupplierInfo>): void {
    if (authService.isReadOnlyInspection()) return;
    const kachi = this.findKachiById(kachiId);
    if (authService.isAuthenticated() && kachi && !this.canAccessKachiForCurrentUser(kachi)) return;
    const current = this.getChalanSupplierInfo(kachiId);
    this.chalanSupplierInfoMap[kachiId] = {
      ...current,
      ...info,
    };
    this.scheduleChalanMetaFlush('supplierInfo');
  }

  public getChalanWorkingRows(kachiId: string, readOnlyPreview: boolean = false): ChalanRow[] {
    const kachi = this.findKachiById(kachiId);
    if (authService.isAuthenticated() && kachi && !this.canAccessKachiForCurrentUser(kachi)) {
      return [];
    }
    const filterRowsForMixedOwnership = (rows: ChalanRow[]): ChalanRow[] => {
      if (!authService.isAuthenticated() || this.canUserViewAllChalans()) {
        return rows.map((r) => ({ ...r }));
      }
      if (kachi && authService.canAccessOwnedRecord(kachi)) {
        return rows.map((r) => ({ ...r }));
      }
      // Mixed-author Kachi not directly owned by this Staff: only show rows recorded/created by this Staff
      return rows
        .filter((r) => {
          const matchingSource = kachi?.rows.find((kr) => kr.id === r.id);
          if (matchingSource) return authService.canAccessOwnedRecord(matchingSource);
          return authService.canAccessOwnedRecord(r);
        })
        .map((r) => ({ ...r }));
    };

    if (this.chalanWorkingRowsMap[kachiId] && Array.isArray(this.chalanWorkingRowsMap[kachiId])) {
      return filterRowsForMixedOwnership(this.chalanWorkingRowsMap[kachiId]);
    }
    if (!kachi) return [];
    const activeRows = kachi.rows.filter((r) => !r.isVoided);
    const initialRows: ChalanRow[] = activeRows.map((r) => ({
      id: r.id,
      quantity: r.quantity,
      rate: r.rate,
      biraToka: r.biraToka !== undefined && r.biraToka !== null ? r.biraToka : '',
      isSameDag: Boolean(r.isSameDag),
      isDagGroupStart: Boolean(r.isDagGroupStart),
      recordedBy: r.recordedBy || '',
    }));
    if (!readOnlyPreview) {
      this.chalanWorkingRowsMap[kachiId] = initialRows;
      this.persistChalanWorkingRows();
    }
    return filterRowsForMixedOwnership(initialRows);
  }

  public saveChalanWorkingRows(kachiId: string, rows: ChalanRow[]): void {
    if (authService.isReadOnlyInspection()) return;
    const kachi = this.findKachiById(kachiId);
    if (authService.isAuthenticated() && kachi && !this.canAccessKachiForCurrentUser(kachi)) return;
    this.chalanWorkingRowsMap[kachiId] = rows.map(r => ({ ...r }));
    this.persistChalanWorkingRows();
  }

  public resetChalanWorkingRows(kachiId: string): ChalanRow[] {
    const kachi = this.findKachiById(kachiId);
    if (!kachi) return [];
    if (authService.isAuthenticated() && !this.canAccessKachiForCurrentUser(kachi)) return [];
    const activeRows = kachi.rows.filter((r) => !r.isVoided);
    const resetRows: ChalanRow[] = activeRows.map((r) => ({
      id: r.id,
      quantity: r.quantity,
      rate: r.rate,
      biraToka: r.biraToka !== undefined && r.biraToka !== null ? r.biraToka : '',
      isSameDag: Boolean(r.isSameDag),
      isDagGroupStart: Boolean(r.isDagGroupStart),
      recordedBy: r.recordedBy || '',
    }));
    this.chalanWorkingRowsMap[kachiId] = resetRows;
    this.persistChalanWorkingRows();
    return resetRows.map(r => ({ ...r }));
  }

  private persistChalanWorkingRows(): void {
    if (authService.isReadOnlyInspection()) return;
    this.scheduleChalanMetaFlush('workingRows');
  }

  public getOrCreateChalanNumber(kachiId: string): string {
    if (this.chalanNumbersMap[kachiId]) {
      return this.chalanNumbersMap[kachiId];
    }
    const chalanNo = 'চালান-' + toBengaliNumber(this.nextChalanSeq);
    this.nextChalanSeq++;
    this.chalanNumbersMap[kachiId] = chalanNo;
    if (!authService.isReadOnlyInspection()) {
      this.scheduleChalanMetaFlush('numbers');
    }
    return chalanNo;
  }

  public getChalanNumber(kachiId: string): string {
    return this.getOrCreateChalanNumber(kachiId);
  }

  /**
   * Lightweight O(K) count of Chalan-eligible Kachis for navigation badge
   * without cloning or computing row-level commission records.
   */
  public getChalanBadgeCount(): number {
    if (authService.isAuthenticated() && !this.canPerformAction('chalan', 'view')) {
      return 0;
    }
    const activeStaff = this.getActiveAuthorName().trim();
    const canViewAll = this.canUserViewAllChalans();
    const sess = authService.getSession();
    let count = 0;
    for (let i = 0; i < this.kachis.length; i++) {
      const k = this.kachis[i];
      if (!k || k.isVoided) continue;
      if (!canViewAll) {
        if (sess) {
          if (!this.canAccessKachiForCurrentUser(k)) continue;
        } else {
          const staffAssigned = (k.assignedStaffName || '').trim();
          if (staffAssigned !== activeStaff && !k.rows.some((r) => !r.isVoided && (r.recordedBy || '').trim() === activeStaff)) {
            continue;
          }
        }
      }
      count++;
    }
    return count;
  }

  // --- Chalan Permissions & Multi-Tenant Archive Helpers ---

  public getModeratorChalanPermissions(): ChalanPermissionConfig {
    return { ...this.moderatorChalanPermissions };
  }

  public saveModeratorChalanPermissions(perms: Partial<ChalanPermissionConfig>): void {
    if (authService.isReadOnlyInspection()) return;
    this.moderatorChalanPermissions = {
      ...this.moderatorChalanPermissions,
      ...perms
    };
    saveStatusService.notifyLocalSaving();
    const snap = { ...this.moderatorChalanPermissions };
    const localOk = this.tryMirrorToLocalStorage(this.scopedKey(CHALAN_PERMISSIONS_KEY), JSON.stringify(snap));
    this.enqueueMetaWrite(
      () => indexedDbService.saveMetaValue('chalan_permissions', snap),
      localOk,
      'চালান অনুমতি'
    );
  }

  public canUserViewAllChalans(role?: UserRole): boolean {
    const sess = authService.getSession();
    if (sess && !role) {
      if (sess.user.role === 'platform_super_admin' || sess.user.role === 'arot_admin') return true;
      if (sess.user.role === 'moderator') {
        return Boolean(sess.user.staffScope?.canViewAllStaff || sess.user.permissions?.chalan?.manage);
      }
      return false;
    }
    const userRole = role || this.getCurrentUserRole();
    if (userRole === 'super_admin') return true;
    if (userRole === 'moderator') return Boolean(this.moderatorChalanPermissions.canViewAllStaffChalan);
    return false; // employee: view own chalan only
  }

  public canUserCreateChalan(role?: UserRole): boolean {
    if (authService.getSession() && !role) {
      return authService.hasPermission('chalan', 'create');
    }
    const userRole = role || this.getCurrentUserRole();
    if (userRole === 'super_admin') return true;
    if (userRole === 'moderator') return Boolean(this.moderatorChalanPermissions.canCreateChalan);
    return true; // employee can create their own chalan
  }

  public canUserEditChalan(role?: UserRole): boolean {
    if (authService.getSession() && !role) {
      return authService.hasPermission('chalan', 'edit');
    }
    const userRole = role || this.getCurrentUserRole();
    if (userRole === 'super_admin') return true;
    if (userRole === 'moderator') return Boolean(this.moderatorChalanPermissions.canEditChalan);
    return true; // employee can edit their own chalan
  }

  public canUserDeleteChalan(role?: UserRole): boolean {
    if (authService.getSession() && !role) {
      return authService.hasPermission('chalan', 'delete');
    }
    const userRole = role || this.getCurrentUserRole();
    if (userRole === 'super_admin') return true;
    if (userRole === 'moderator') return Boolean(this.moderatorChalanPermissions.canDeleteChalan);
    return false; // employee cannot delete/cancel chalan
  }

  public canUserPrintChalan(role?: UserRole): boolean {
    if (authService.getSession() && !role) {
      return authService.hasPermission('chalan', 'print');
    }
    const userRole = role || this.getCurrentUserRole();
    if (userRole === 'super_admin') return true;
    if (userRole === 'moderator') return Boolean(this.moderatorChalanPermissions.canPrintChalan);
    return true; // employee can print
  }

  public getChalanRecord(kachiId: string): ChalanRecord | null {
    const kachi = this.findKachiById(kachiId);
    if (!kachi) return null;
    if (authService.isAuthenticated() && !this.canAccessKachiForCurrentUser(kachi)) {
      return null;
    }

    const supplierInfo = this.getChalanSupplierInfo(kachiId);
    const deductions = this.getChalanDeductions(kachiId);
    const workingRows = this.getChalanWorkingRows(kachiId, true);
    const chalanNo = this.getOrCreateChalanNumber(kachiId);

    let totalBira = 0;
    let ponnoMulya = 0;

    workingRows.forEach((r) => {
      const q = Number(parseBengaliOrEnglishNumber(r.quantity)) || 0;
      const rate = Number(parseBengaliOrEnglishNumber(r.rate)) || 0;
      totalBira += q;
      ponnoMulya += q * rate;
    });

    const rawPct = deductions.commissionPercent !== undefined && deductions.commissionPercent !== ''
      ? Number(parseBengaliOrEnglishNumber(deductions.commissionPercent))
      : 12;
    const pct = !isNaN(rawPct) && rawPct >= 0 ? rawPct : 12;
    const commission = calculateChalanCommission(ponnoMulya, pct);
    const totalDeductions = calculateTotalChalanDeductions(commission, deductions);
    const afterKorton = calculateChalanAfterKorton(ponnoMulya, totalDeductions);
    const numBriddhi = Number(parseBengaliOrEnglishNumber(deductions.briddhi)) || 0;
    const numHowlad = Number(parseBengaliOrEnglishNumber(deductions.howlad)) || 0;
    const grandTotal = calculateChalanGrandTotal(ponnoMulya, totalDeductions, numBriddhi, numHowlad);

    const assignedStaff = (kachi.assignedStaffName || '').trim() || this.getActiveAuthorName();

    return {
      id: kachi.id,
      chalanNo,
      kachiName: kachi.name,
      kachiId: kachi.id,
      arotId: kachi.arotId || this.getActiveArotId(),
      assignedStaffName: assignedStaff,
      assignedStaffId: kachi.assignedStaffId,
      createdByUserId: kachi.createdByUserId,
      recordedBy: assignedStaff,
      date: kachi.date || getFormattedToday(),
      supplierInfo,
      deductions,
      rows: workingRows,
      totalBira,
      ponnoMulya: Math.round(ponnoMulya * 100) / 100,
      commissionAmount: commission,
      totalDeductions: Math.round(totalDeductions * 100) / 100,
      afterKorton: Math.round(afterKorton * 100) / 100,
      briddhiAmount: numBriddhi,
      howladAmount: numHowlad,
      grandTotal: Math.round(grandTotal * 100) / 100,
      createdAt: kachi.createdAt,
      updatedAt: kachi.updatedAt,
      status: kachi.isVoided ? 'voided' : 'active'
    };
  }

  public getAllChalanRecords(filters?: {
    staffName?: string;
    date?: string;
    dateRange?: { from: string; to: string };
    searchQuery?: string;
    arotId?: string;
    role?: UserRole;
    activeStaff?: string;
  }): ChalanRecord[] {
    if (authService.isAuthenticated() && !this.canPerformAction('chalan', 'view')) {
      return [];
    }
    const activeStaff = (filters?.activeStaff || this.getActiveAuthorName()).trim();
    const canViewAll = this.canUserViewAllChalans(filters?.role);
    const sess = authService.getSession();

    const versionSig = `${this.kachiDataVersion}|${this.chalanDataVersion}|${this.kachis.length}|${this.getActiveScopeSignature()}`;
    const cacheKey = `${versionSig}|${filters?.staffName || ''}|${filters?.date || ''}|${filters?.dateRange?.from || ''}:${filters?.dateRange?.to || ''}|${filters?.searchQuery || ''}|${filters?.role || ''}|${activeStaff}`;
    if (this.chalanRecordsCacheVer === this.chalanDataVersion) {
      const hit = this.chalanRecordsCache.get(cacheKey);
      if (hit) return hit;
    } else {
      this.chalanRecordsCache.clear();
      this.chalanRecordsCacheVer = this.chalanDataVersion;
    }

    let kachis = this.getKachis().filter((k) => !k.isVoided);

    // 1. Role & Staff Supervision Scoping
    if (!canViewAll) {
      kachis = kachis.filter((k) => {
        if (sess) {
          return this.canAccessKachiForCurrentUser(k);
        }
        const staffAssigned = (k.assignedStaffName || '').trim();
        if (staffAssigned === activeStaff) return true;
        return k.rows.some((r) => !r.isVoided && (r.recordedBy || '').trim() === activeStaff);
      });
    } else if (filters?.staffName && filters.staffName !== 'all') {
      const filterStaff = filters.staffName.trim();
      kachis = kachis.filter((k) => {
        const staffAssigned = (k.assignedStaffName || '').trim();
        return staffAssigned === filterStaff || k.rows.some((r) => !r.isVoided && (r.recordedBy || '').trim() === filterStaff);
      });
    }

    // 2. Date filtering BEFORE constructing ChalanRecords so untouched past Kachis aren't converted unnecessarily
    if (filters?.date && filters.date !== 'all') {
      const targetDateKey = toCanonicalDateKey(filters.date);
      kachis = kachis.filter((k) => toCanonicalDateKey(k.date || k.createdAt) === targetDateKey);
    } else if (filters?.dateRange && filters.dateRange.from && filters.dateRange.to) {
      const fromD = parseDateStringToDate(filters.dateRange.from);
      const toD = parseDateStringToDate(filters.dateRange.to);
      if (fromD && toD) {
        kachis = kachis.filter((k) => {
          const recD = parseDateStringToDate(k.date || k.createdAt);
          return recD && recD >= fromD && recD <= toD;
        });
      }
    }

    // 3. Map to authoritative ChalanRecords
    const records: ChalanRecord[] = [];
    for (let i = 0; i < kachis.length; i++) {
      const rec = this.getChalanRecord(kachis[i].id);
      if (rec) records.push(rec);
    }

    // 4. Live Search filtering
    let filtered = records;
    if (filters?.searchQuery && filters.searchQuery.trim()) {
      const q = filters.searchQuery.trim().toLowerCase();
      const qEng = bengaliToEnglishDigits(q).toLowerCase();
      filtered = filtered.filter((r) => {
        const cNo = r.chalanNo.toLowerCase();
        const cNoEng = bengaliToEnglishDigits(cNo).toLowerCase();
        const kName = r.kachiName.toLowerCase();
        const sName = (r.supplierInfo.name || '').toLowerCase();
        const sAddr = (r.supplierInfo.address || '').toLowerCase();
        const sPhone = (r.supplierInfo.phone || '').toLowerCase();
        const staff = r.assignedStaffName.toLowerCase();

        return (
          cNo.includes(q) ||
          cNoEng.includes(qEng) ||
          kName.includes(q) ||
          kName.includes(qEng) ||
          sName.includes(q) ||
          sAddr.includes(q) ||
          sPhone.includes(q) ||
          sPhone.includes(qEng) ||
          staff.includes(q)
        );
      });
    }

    if (this.chalanRecordsCache.size > 16) this.chalanRecordsCache.clear();
    this.chalanRecordsCache.set(cacheKey, filtered);
    return filtered;
  }
}

export const storageService = new StorageService();

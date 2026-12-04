/**
 * Shared TypeScript definitions for Dainik Toka Hisab
 */

export interface Customer {
  customerId: string;
  customerCode: string;
  name: string;
  address: string;
  mobile: string;
  status: 'active' | 'inactive';
  createdAt: string;
  isDeleted?: boolean;
  deletedAt?: string;
}

export interface KachiDag {
  dagId: string;
  bira: number | string;
  isFound?: boolean;
  note?: string;
  createdAt?: string;
}

export interface KachiRow {
  id: string;
  customerId: string;
  customer: string;
  quantity: number | string;
  rate: number | string;
  total?: number;
  isVoided?: boolean;
  voidedAt?: string;
  voidedBy?: string;
  status?: 'active' | 'voided' | 'inactive';
  dagId?: string;
  dagGroupId?: string;
  isDagOriginal?: boolean;
  originalBira?: number;
  biraToka?: string | number;
  isBiraTokaFound?: boolean;
  isSameDag?: boolean;
  isDagGroupStart?: boolean;
  note?: string;
  recordedBy?: string;
  createdBy?: string;
  createdByUserId?: string;
  createdByUsername?: string;
  entryId?: string;
  kachiId?: string;
  arotId?: string;
  staffId?: string;
  version?: number;
  createdAt?: string;
  updatedAt?: string;
  syncedToCloud?: boolean;
  syncPending?: boolean;
  idempotencyKey?: string;
}

export interface Kachi {
  id: string;
  kachiId?: string;
  name: string;
  date?: string;
  createdAt?: string;
  updatedAt?: string;
  arotId?: string;
  assignedStaffName?: string;
  assignedStaffId?: string;
  createdBy?: string;
  createdByUserId?: string;
  createdByUsername?: string;
  version?: number;
  bechal?: number | string;
  bechalName?: string;
  rows: KachiRow[];
  dags?: KachiDag[];
  customerNotes?: Record<string, string>;
  isCollapsed?: boolean;
  isVoided?: boolean;
  voidedAt?: string;
  voidedBy?: string;
}

export * from './auth';

export type UserRole = 'super_admin' | 'moderator' | 'employee';
export type ViewType = 'dashboard' | 'toka' | 'customer' | 'kotiyan' | 'chalan' | 'dag_somosti' | 'baki' | 'cash' | 'restore' | 'users' | 'super_admin';
export type CustomerStatusFilter = 'all' | 'active' | 'inactive';
export type KotiyanPaperSize = 'A4' | 'A3';
export type DueStatusFilter = 'all' | 'unpaid' | 'partial' | 'cleared';

export interface ChalanPermissionConfig {
  canViewAllStaffChalan: boolean;
  canCreateChalan: boolean;
  canEditChalan: boolean;
  canDeleteChalan: boolean;
  canPrintChalan: boolean;
}

export interface ChalanRecord {
  id: string; // kachiId
  chalanNo: string;
  kachiName: string;
  kachiId: string;
  arotId?: string;
  assignedStaffName: string;
  assignedStaffId?: string;
  createdByUserId?: string;
  recordedBy: string;
  date: string;
  supplierInfo: ChalanSupplierInfo;
  deductions: ChalanDeductions;
  rows: ChalanRow[];
  totalBira: number;
  ponnoMulya: number;
  commissionAmount: number;
  totalDeductions: number;
  afterKorton: number;
  briddhiAmount: number;
  howladAmount: number;
  grandTotal: number;
  createdAt?: string;
  updatedAt?: string;
  status?: 'active' | 'voided';
}

export interface SyncQueueItem {
  queueId: string;
  idempotencyKey: string;
  entityType: 'kachi' | 'row' | 'customer' | 'due' | 'payment' | 'cash_receipt' | 'cash_expense';
  entityId: string;
  kachiId?: string;
  action: 'CREATE' | 'UPDATE' | 'VOID' | 'DELETE';
  data: unknown;
  timestamp: string;
  clientTimestamp: number;
  status: 'pending' | 'syncing' | 'synced' | 'failed';
  retryCount: number;
  error?: string;
  staffName?: string;
  version?: number;
}

export interface StaffMember {
  id: string;
  name: string;
  assignedKachiIds: string[];
  role: UserRole;
  isOnline?: boolean;
  lastActive?: string;
}

export interface SyncState {
  isOnline: boolean;
  pendingCount: number;
  lastSyncedAt: string | null;
  isSyncing: boolean;
  lastError: string | null;
  failedCount: number;
}

export type LocalSaveStatus = 'idle' | 'saving' | 'saved' | 'error';
export type CloudSaveStatus =
  | 'not_connected'
  | 'offline_pending'
  | 'syncing'
  | 'synced'
  | 'error';

export interface SaveStatusState {
  localStatus: LocalSaveStatus;
  localText: string;
  localLastSavedTime: string | null;
  localError: string | null;
  cloudStatus: CloudSaveStatus;
  cloudText: string;
  cloudLastSyncedTime: string | null;
  cloudError: string | null;
  isOnline: boolean;
  isCloudConnected: boolean;
  pendingQueueCount: number;
}

export interface DueEntry {
  id: string;
  customerId: string;
  serial?: number;
  date: string;
  amount: number;
  description: string;
  kotiyanRef?: string;
  kotiyanSourceRef?: string;
  kotiyanScopeKey?: string;
  kotiyanKachiIds?: string[];
  kotiyanPostingId?: string;
  createdAt: string;
  importBatchId?: string;
  source?: 'manual' | 'kotiyan' | 'legacy_import';
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
}

export interface KotiyanBakiPostingRecord {
  postingId: string;
  postingKey: string;
  sourceRefId: string;
  arotId: string;
  scopeKey: string;
  canonicalDateKey: string;
  dateDisplay: string;
  kachiIds: string[];
  totalAmount: number;
  customerCount: number;
  entryIds: string[];
  postedAt: string;
  postedBy: string;
  status: 'posted' | 'corrected';
  correctedAt?: string;
  correctedBy?: string;
  correctionReason?: string;
}

export interface PaymentEntry {
  id: string;
  customerId: string;
  serial?: number;
  date: string;
  amount: number;
  description: string;
  cashKhataRef?: string;
  createdAt: string;
  importBatchId?: string;
  source?: 'manual' | 'cash_receipt' | 'legacy_import';
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
}

export interface CustomerDueLedger {
  customerId: string;
  dueEntries: DueEntry[];
  paymentEntries: PaymentEntry[];
}

export interface CashKhataReceipt {
  id: string;
  customerId: string;
  customerName: string;
  customerCode?: string;
  date: string;
  amount: number;
  expectedAmount?: number;
  status: 'received' | 'pending';
  description: string;
  isTransferredToDue: boolean;
  transferredAt?: string;
  transferredPaymentId?: string;
  recordedBy?: string;
  createdAt: string;
  updatedAt?: string;
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
}

export interface CashKhataExpense {
  id: string;
  date: string;
  amount: number;
  description: string;
  category: string;
  expenseType?: 'daily' | 'howlad' | 'chalan_payment';
  chalanRef?: string;
  note?: string;
  recordedBy?: string;
  createdAt: string;
  updatedAt?: string;
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
}

export interface CashKhataSummary {
  totalReceived: number;
  totalExpense: number;
  netCash: number;
  cumulativeBalance: number;
  totalPending: number;
  dailyReceived?: number;
  dailyExpense?: number;
  dailyRemaining?: number;
  dailyPendingCollection?: number;
  cumulativeReceived?: number;
  cumulativeExpense?: number;
  cumulativeRemaining?: number;
}

export interface KotiyanTransaction {
  rowId?: string;
  kachiId: string;
  kachiName: string;
  biraToka?: string | number;
  quantity: number;
  rate: number;
  total: number;
  recordedBy?: string;
}

export interface ChalanSupplierInfo {
  name: string;
  address: string;
  phone: string;
}

export interface KotiyanCustomerGroup {
  customerId: string;
  customerCode?: string;
  customerName: string;
  transactions: KotiyanTransaction[];
  totalQuantity: number;
  totalAmount: number;
}

export interface PendingDeleteRowInfo {
  kachiId: string;
  rowId: string;
}

export type AuditActionType =
  | 'CREATE'
  | 'UPDATE'
  | 'VOID'
  | 'RESTORE'
  | 'RESTORE_ROW'
  | 'RESTORE_KACHI'
  | 'RESTORE_DUE'
  | 'RESTORE_PAYMENT'
  | 'RESTORE_CASH_RECEIPT'
  | 'RESTORE_CASH_EXPENSE'
  | 'DELETE_CASH_RECEIPT'
  | 'DELETE_CASH_EXPENSE'
  | 'DELETE_DUE'
  | 'DELETE_PAYMENT'
  | 'PERMANENT_DELETE_ROW'
  | 'PERMANENT_DELETE_KACHI'
  | 'PERMANENT_DELETE_CASH_RECEIPT'
  | 'PERMANENT_DELETE_CASH_EXPENSE'
  | 'PERMANENT_DELETE_DUE'
  | 'PERMANENT_DELETE_PAYMENT'
  | 'LEGACY_IMPORT'
  | 'EDIT_KOTIYAN_ROW'
  | 'CREATE_CHALAN'
  | 'UPDATE_CHALAN'
  | 'DELETE_CHALAN'
  | 'PRINT_CHALAN';
export type AuditChangedField = 'customer' | 'পরিমাণ' | 'দর' | 'মোট';

export interface TokaRowAuditValues {
  rowId?: string;
  id?: string;
  kachiId?: string;
  customerId?: string;
  customer?: string;
  customerName?: string;
  quantity?: number | string;
  rate?: number | string;
  total?: number;
  amount?: number;
  description?: string;
  category?: string;
  পরিমাণ?: number | string;
  দর?: number | string;
  মোট?: number;
  [key: string]: unknown;
}

export interface ChalanRow {
  id: string;
  quantity: number | string;
  rate: number | string;
  biraToka?: string | number;
  isSameDag?: boolean;
  isDagGroupStart?: boolean;
  recordedBy?: string;
}

export interface ChalanDeductions {
  commissionPercent?: number | string; // কমিশন %
  pani: number | string;      // পানি
  hasil: number | string;     // হাসিল
  kuli?: number | string;     // কুলি
  kata?: number | string;     // কাটা
  bhara: number | string;     // ভাড়া
  bechal: number | string;    // বেচাল
  onnano: number | string;    // অন্যান্য
  briddhi?: number | string;  // বৃদ্ধি (+)
  howlad?: number | string;   // হাওলাদ (-)
}

export interface TokaAuditRecord {
  auditId: string;
  transactionId: string;
  rowId: string;
  kachiId?: string;
  action: AuditActionType;
  actionType?: AuditActionType;
  type?: AuditActionType;
  previousValues: TokaRowAuditValues | null;
  prevValues?: TokaRowAuditValues | null;
  newValues: TokaRowAuditValues | null;
  changedFields: AuditChangedField[];
  changedFieldsEnglish?: ('customer' | 'quantity' | 'rate' | 'total')[];
  timestamp: string;
  userIdentifier: string;
  userId?: string;
  userRole?: string;
  employeeId?: string;
}

export interface BusinessProfile {
  bismillahText?: string;
  aratName?: string;
  ownerName?: string;
  phone?: string;
  address?: string;
  founder?: string;
  marka?: string;
}

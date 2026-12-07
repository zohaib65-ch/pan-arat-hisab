/**
 * Main Application Entry Point
 * Wires together modular architecture, binds event handlers to window object
 * for HTML event attributes compatibility, and initializes state and views.
 */

import { initDate } from './utils/bengali';
import { storageService } from './services/storage/storageService';
import { authService } from './services/auth/authService';
import {
  saveStatusService,
  openSaveStatusModal,
  closeSaveStatusModal,
  retryCloudSync
} from './services/storage/saveStatusService';
import {
  switchView,
  handleRoleChange,
  handleStaffNameChange,
  handleCustomStaffNameChange,
  syncStaffSelectorUI,
  updateCustomerCountBadge,
  registerViewRenderers,
  scrollNavTabs,
  initNavScrollListeners,
  updateNavScrollButtonsVisibility,
  applyAuthUIState,
  getFirstPermittedView,
  initViewRouting,
  invalidateViewRenderCache
} from './components/common/navigation';
import { viewFromPath } from './lib/routes';
import { cloudStateSync } from './services/sync/cloudStateSync';
import {
  initAuthGate,
  registerAuthReadyCallback,
  setAuthBannerMessage,
  showAuthScreen,
  renderLoginScreen,
  handleAuthLoginSubmit,
  handleAuthBootstrapSubmit,
  toggleBootstrapPrimaryAdminFields,
  toggleAuthPasswordVisibility,
  handleLogoutClick,
  openChangePasswordModal,
  closeChangePasswordModal,
  confirmChangeOwnPassword
} from './components/auth/authViewManager';
import {
  renderSuperAdminView,
  registerSuperAdminNavSync,
  setSuperAdminSubTab,
  handleSuperAdminArotSearch,
  setSuperAdminStatusFilter,
  openCreateArotModal,
  closeCreateArotModal,
  confirmCreateArot,
  openEditArotModal,
  closeEditArotModal,
  confirmEditArot,
  toggleArotStatusConfirm,
  enterArotInspectionView,
  toggleSuperAdminEditMode,
  exitArotInspectionToConsole,
  renderInspectionBanner
} from './components/superAdmin/superAdminManager';
import {
  renderUsersView,
  selectManagedUser,
  setUsersRightTab,
  toggleMatrixCell,
  applyPermissionPreset,
  setWorkingStaffScopeAll,
  toggleAllowedStaffScopeName,
  saveSelectedUserPermissions,
  toggleUserStatus,
  openCreateUserModal,
  openEditUserModal,
  closeArotUserModal,
  confirmSaveArotUserModal
} from './components/users/userPermissionManager';
import { initGlobalListeners } from './components/common/modals';
import {
  renderToka,
  toggleTokaMyStaffFilter,
  setTokaDateFilterMode,
  applyTokaCustomDateFilter,
  handleNumericInput,
  updateRowField,
  handleCustomerInputFocus,
  handleCustomerInputClick,
  handleCustomerInput,
  handleCustomerInputBlur,
  handleCustomerInputKeyDown,
  selectCustomerForTokaRow,
  addRow,
  addRowAfter,
  requestDeleteRow,
  closeDeleteRowModal,
  confirmDeleteRow,
  handleUnauthorizedVoidAttempt,
  openAddKachiModal,
  closeAddKachiModal,
  selectSampleName,
  confirmAddKachi,
  requestDeleteKachi,
  closeDeleteModal,
  confirmDeleteKachi,
  openEditKachiModal,
  closeEditKachiModal,
  confirmEditKachiName,
  toggleKachiMenu,
  closeAllKachiMenus,
  toggleCollapseKachi,
  toggleKachiRowsExpand,
  toggleKachiHorizontalExpand,
  setGlobalTokaLayoutMode,
  initTokaModalKeyListeners,
  handleBiraTokaInput,
  handleBiraTokaBlur,
  handleBiraTokaDblClick,
  handleBiraTokaTouchEnd,
  handleQtyKeyDown,
  handleQtyBlur,
  handleRateBlur,
  handleRateKeyDown,
  handleToggleSameDagMark,
  handleSameDagDblClick,
  handleCustomerNoteChange,
  handleRowNoteInput,
  handleRowNoteBlur,
  flushAllPendingDataSaves,
  handleTokaCellKeyDown,
  handleKachiBechalInput,
  handleKachiBechalNameInput,
  handleSaveNewWholesaler,
  recalculateDagGroup,
  scrollToKachiCard,
  loadMoreTokaKachis,
  handleKachiHeaderClick
} from './components/toka/tokaManager';
import {
  openCustomerCashMemoModal,
  closeCustomerCashMemoModal,
  handleMemoCustomerSearch,
  selectCustomerForCashMemo,
  confirmPrintCustomerCashMemo,
  setPosReceiptPaperSize,
  setMemoDateFilterMode,
  applyMemoSingleDate,
  applyMemoDateRange,
  getMemoDateFilterState
} from './components/toka/customerCashMemoManager';
import {
  renderCustomerTable,
  handleCustomerSearch,
  setCustomerStatusFilter,
  openAddCustomerModal,
  closeAddCustomerModal,
  confirmAddCustomer,
  openEditCustomerModal,
  closeEditCustomerModal,
  confirmEditCustomer,
  viewCustomerDetails,
  closeViewCustomerModal,
  openEditCustomerModalFromView,
  toggleCustomerStatus,
  openDeleteCustomerModal,
  closeDeleteCustomerModal,
  confirmDeleteCustomer,
  loadMoreCustomers
} from './components/customer/customerManager';
import {
  openCustomerImportModal,
  closeCustomerImportModal,
  setCustomerImportTab,
  handleCustomerImportFileSelect,
  handleCustomerImportDragOver,
  handleCustomerImportDragLeave,
  handleCustomerImportDrop,
  parseAndValidatePastedCustomerText,
  updateCustomerImportField,
  removeCustomerImportRow,
  setExistingCustomerHandlingMode,
  handleCustomerImportPreviewSearch,
  confirmSaveCustomerImport,
  closeCustomerImportResultModal
} from './components/customer/customerImportManager';
import {
  openKotiyanView,
  openConfirmKotiyanModal,
  closeConfirmKotiyanModal,
  finalizeKotiyan,
  renderKotiyanView,
  handleKotiyanPrint,
  printKotiyan,
  handlePaikarTotalSummaryPrint,
  selectKotiyanPaperSize,
  triggerKotiyanPrintWithSize,
  getKotiyanPaperSize,
  compileKotiyanCustomerData,
  renderKotiyanPrintContainer,
  handleTransferAllKotiyanToDue,
  handleReopenKotiyanPosting,
  openCorrectKotiyanDateModal,
  closeCorrectKotiyanDateModal,
  confirmCorrectKotiyanDate,
  setKotiyanDateFilter,
  setKotiyanDateRange,
  applyKotiyanDateRange,
  applyKotiyanCustomDate,
  toggleDateWiseKachiSelection,
  selectAllDateWiseKachis,
  openEditKotiyanRowModal,
  closeEditKotiyanRowModal,
  handleKotiyanEditCalc,
  confirmEditKotiyanRow,
  setKotiyanKachiFilter,
  getKotiyanKachiFilter,
  clearKotiyanKachiFilter,
  clearKotiyanKachiFilterAndRender,
  loadMoreKotiyanCards,
  ensureKotiyanPrintContainerFitted
} from './components/kotiyan/kotiyanManager';
import {
  renderCashKhataView,
  handleTransferAllCashReceiptsToDue,
  setCashDateFilterMode,
  handleCashCustomDateChange,
  applyCashCustomDate,
  setExpenseTab,
  handleExpenseTypeSelectChange,
  toggleCashReceiptStatus,
  openAddCashReceiptModal,
  openEditCashReceiptModal,
  closeCashReceiptModal,
  confirmSaveCashReceipt,
  openDeleteCashReceiptModal,
  confirmDeleteCashItem,
  closeCashDeleteModal,
  openAddCashExpenseModal,
  openEditCashExpenseModal,
  closeCashExpenseModal,
  confirmSaveCashExpense,
  openDeleteCashExpenseModal,
  handleCashReceiptCustSearch,
  selectCashReceiptCustomer,
  clearCashReceiptSelectedCust,
  handleCashReceiptSelectChange,
  loadMoreCashReceipts,
  loadMoreCashExpenses
} from './components/cash/cashKhataManager';
import {
  renderRestoreView,
  setRestoreCategoryFilter,
  handleRestoreSearch,
  openRestoreConfirmModal,
  closeRestoreConfirmModal,
  confirmRestoreItem,
  openPermanentDeleteConfirmModal,
  closePermanentDeleteConfirmModal,
  confirmPermanentDeleteItem,
  exportFullBackupJson,
  createLocalSnapshotBackup,
  restoreLocalSnapshotBackup,
  handleBackupFileImport,
  loadMoreRestoreItems
} from './components/restore/restoreManager';
import {
  openLegacyImportModal,
  closeLegacyImportModal,
  setLegacyImportType,
  handleImportCustomerChange,
  handleLegacyImportCustSearch,
  parseAndValidatePastedText,
  updateImportRowField,
  deleteImportRow,
  addEmptyImportRow,
  confirmSaveLegacyImport,
  closeImportResultModal
} from './components/baki/legacyImportManager';
import {
  openChalanView,
  renderChalanView,
  openChalanHub,
  openChalanSheet,
  printChalanDirect,
  setChalanDateFilterMode,
  applyChalanCustomDate,
  applyChalanDateRange,
  setChalanStaffFilter,
  setChalanSearchQuery,
  toggleModeratorPermsPanel,
  handleToggleModeratorPerm,
  openChalanSelectorModal,
  closeChalanSelectorModal,
  handleDeductionChange,
  handleChalanRowQtyChange,
  handleChalanRowRateChange,
  handleChalanAddRow,
  handleChalanDeleteRow,
  handleChalanResetFromToka,
  handleChalanSupplierInfoChange,
  handleChalanCellKeyDown,
  handleToggleChalanSameDagMark,
  handleChalanSameDagDblClick,
  handleChalanPrint,
  printChalan,
  renderChalanPrintCopies,
  loadMoreChalanHubRows,
  flushPendingChalanPrintRender
} from './components/chalan/chalanManager';
import {
  renderDagSomostiView,
  setDagSearchQuery,
  handleDagSearchInput,
  handleDagSearchKeyDown,
  setDagStaffFilter,
  toggleDagCustomerExpand,
  expandAllDagCustomers,
  loadMoreDagWholesalers,
  cleanupDagSomostiDomListeners,
  printDagCustomerCashMemo,
  setDagDateFilter,
  setDagDateFilterMode,
  setDagDateRange,
  applyDagDateRange,
  resetDagDateToToday,
  getDagSelectedDateKey,
  getDagDateFilterState
} from './components/dagSomosti/dagSomostiManager';
import {
  renderBakiView,
  selectBakiWholesaler,
  handleBakiSearch,
  clearBakiSearch,
  handleBakiStatusFilter,
  handleBakiDateOption,
  handleBakiCustomDateChange,
  handleBakiCellKeyDown,
  openBakiDetailModal,
  closeBakiDetailModal,
  addWorkingDueRow,
  removeWorkingDueRow,
  requestDeleteWorkingDueRow,
  requestDeleteWorkingPayRow,
  closeBakiDeleteModal,
  confirmBakiDeleteAction,
  updateWorkingDueField,
  addWorkingPayRow,
  removeWorkingPayRow,
  updateWorkingPayField,
  saveWorkingLedger,
  openManualDueModal,
  closeManualDueModal,
  confirmAddManualDue,
  openAddPaymentModal,
  closeAddPaymentModal,
  confirmAddPayment,
  handleTransferKotiyanToDue,
  openWholesalerStatementModal,
  closeWholesalerStatementModal,
  handleStatementOptionChange,
  handlePrintWholesalerStatement,
  loadMoreBakiCards,
  toggleShowAllBakiPanelEntries,
  showToast
} from './components/baki/bakiManager';
import {
  renderAdminDashboard,
  openAssignStaffModal,
  closeAssignStaffModal,
  confirmAssignStaff,
  quickSwitchStaffView,
  handleTriggerSyncQueue,
  filterAdminDashboardKachis,
  toggleSelectKachiForKotiyan,
  selectAllKachisForKotiyan,
  clearSelectedKachisForKotiyan,
  openSingleKachiKotiyan,
  openMultiKachiKotiyanModal,
  closeMultiKachiKotiyanModal,
  confirmGenerateMultiKachiKotiyan,
  loadMoreDashboardKachis
} from './components/dashboard/adminDashboardManager';

let __tokaHisabBootPromise: Promise<void> | null = null;

export async function startTokaHisabApp(): Promise<void> {
  if (typeof window === 'undefined') return;
  const w = window as unknown as Record<string, unknown>;
  if (w.__tokaHisabInitialized) return;
  if (__tokaHisabBootPromise) return __tokaHisabBootPromise;

  __tokaHisabBootPromise = (async () => {
    w.__tokaHisabInitialized = true;
  // Universal Native Browser Print Handler (invoked by Print buttons or Ctrl+P)
  function handlePrint(e?: Event): void {
    if (e) {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
    }
    const currentView = storageService.getCurrentView();
    if (currentView === 'chalan') {
      handleChalanPrint(e);
      return;
    }
    // On kotiyan, or when on toka/customer ledger, print Kotiyan
    handleKotiyanPrint(e);
  }

  // Global Keyboard Shortcut: Intercept Ctrl+P / Cmd+P to invoke the application's working printout
  window.addEventListener(
    'keydown',
    (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'p' || e.key === 'P' || e.keyCode === 80)) {
        e.preventDefault();
        e.stopPropagation();
        handlePrint(e);
      }
    },
    true // capture phase to intercept before native browser print
  );

  // Native beforeprint / afterprint life-cycle hooks for full-fidelity fallback
  window.addEventListener('beforeprint', () => {
    if (
      document.body.classList.contains('is-printing-pos-memo') ||
      document.body.classList.contains('is-printing-chalan') ||
      document.body.classList.contains('is-printing-kotiyan-summary')
    ) {
      return;
    }
    const currentView = storageService.getCurrentView();
    if (currentView === 'chalan') {
      if (!storageService.canPerformAction('chalan', 'print')) return;
      flushPendingChalanPrintRender();
      const kachis = storageService.getKachis().filter((k) => storageService.canAccessKachiForCurrentUser(k));
      const selectedKachiId =
        storageService.getSelectedChalanKachiId() || (kachis.length > 0 ? kachis[0].id : undefined);
      const kachi =
        (selectedKachiId ? kachis.find((k) => k.id === selectedKachiId) : undefined) ||
        kachis.find((k) => !k.isVoided);
      if (kachi && storageService.canAccessKachiForCurrentUser(kachi)) {
        document.body.classList.add('is-printing-chalan');
        renderChalanPrintCopies(kachi);
      }
    } else if (currentView === 'kotiyan') {
      if (!document.body.classList.contains('is-printing-kotiyan')) {
        document.body.classList.add('is-printing-kotiyan');
        const paperSize = getKotiyanPaperSize() || 'A3';
        const { customerMap, grandTotal, formattedDate, selectedDates } = compileKotiyanCustomerData();
        renderKotiyanPrintContainer(customerMap, grandTotal, formattedDate, paperSize, selectedDates);
      } else {
        ensureKotiyanPrintContainerFitted();
      }
    }
  });

  window.addEventListener('afterprint', () => {
    document.body.classList.remove(
      'is-printing-kotiyan',
      'is-printing-kotiyan-summary',
      'is-printing-chalan',
      'is-printing-pos-memo',
      'paper-58mm',
      'paper-80mm'
    );
    const kotiyanView = document.getElementById('view-kotiyan');
    if (kotiyanView) kotiyanView.classList.remove('printing-summary-mode');
  });

  // Bind handlers to global window for seamless HTML attribute compatibility
  const globalWindow = window as unknown as Record<string, unknown>;

  // Storage service & audit logs
  globalWindow.storageService = storageService;

  // Print handlers
  globalWindow.handlePrint = handlePrint;
  globalWindow.printKotiyan = handleKotiyanPrint;
  globalWindow.handleKotiyanPrint = handleKotiyanPrint;
  globalWindow.handlePaikarTotalSummaryPrint = handlePaikarTotalSummaryPrint;
  globalWindow.handleChalanPrint = handleChalanPrint;
  globalWindow.printChalan = handleChalanPrint;
  globalWindow.setPosReceiptPaperSize = setPosReceiptPaperSize;
  globalWindow.confirmPrintCustomerCashMemo = confirmPrintCustomerCashMemo;

  // Navigation & Roles
  globalWindow.switchView = switchView;
  globalWindow.handleRoleChange = handleRoleChange;
  globalWindow.handleStaffNameChange = handleStaffNameChange;
  globalWindow.handleCustomStaffNameChange = handleCustomStaffNameChange;
  globalWindow.syncStaffSelectorUI = syncStaffSelectorUI;

  // Toka & Kachi
  globalWindow.handleNumericInput = handleNumericInput;
  globalWindow.updateRowField = updateRowField;
  globalWindow.handleCustomerInputFocus = handleCustomerInputFocus;
  globalWindow.handleCustomerInputClick = handleCustomerInputClick;
  globalWindow.handleCustomerInput = handleCustomerInput;
  globalWindow.handleCustomerInputBlur = handleCustomerInputBlur;
  globalWindow.handleCustomerInputKeyDown = handleCustomerInputKeyDown;
  globalWindow.selectCustomerForTokaRow = selectCustomerForTokaRow;
  globalWindow.addRow = addRow;
  globalWindow.addRowAfter = addRowAfter;
  globalWindow.requestDeleteRow = requestDeleteRow;
  globalWindow.closeDeleteRowModal = closeDeleteRowModal;
  globalWindow.confirmDeleteRow = confirmDeleteRow;
  globalWindow.handleUnauthorizedVoidAttempt = handleUnauthorizedVoidAttempt;
  globalWindow.openAddKachiModal = openAddKachiModal;
  globalWindow.closeAddKachiModal = closeAddKachiModal;
  globalWindow.selectSampleName = selectSampleName;
  globalWindow.confirmAddKachi = confirmAddKachi;
  globalWindow.requestDeleteKachi = requestDeleteKachi;
  globalWindow.closeDeleteModal = closeDeleteModal;
  globalWindow.confirmDeleteKachi = confirmDeleteKachi;
  globalWindow.openEditKachiModal = openEditKachiModal;
  globalWindow.closeEditKachiModal = closeEditKachiModal;
  globalWindow.confirmEditKachiName = confirmEditKachiName;
  globalWindow.toggleKachiMenu = toggleKachiMenu;
  globalWindow.closeAllKachiMenus = closeAllKachiMenus;
  globalWindow.toggleCollapseKachi = toggleCollapseKachi;
  globalWindow.handleKachiHeaderClick = handleKachiHeaderClick;
  globalWindow.scrollToKachiCard = scrollToKachiCard;
  globalWindow.loadMoreTokaKachis = loadMoreTokaKachis;
  globalWindow.toggleKachiRowsExpand = toggleKachiRowsExpand;
  globalWindow.toggleKachiHorizontalExpand = toggleKachiHorizontalExpand;
  globalWindow.setGlobalTokaLayoutMode = setGlobalTokaLayoutMode;
  globalWindow.setTokaDateFilterMode = setTokaDateFilterMode;
  globalWindow.applyTokaCustomDateFilter = applyTokaCustomDateFilter;
  globalWindow.toggleTokaMyStaffFilter = toggleTokaMyStaffFilter;
  globalWindow.storageService = storageService;
  globalWindow.flushPendingSaves = () => storageService.flushPendingSaves();

  // Bira Toka & Same Dag Mark & Customer Note
  globalWindow.handleBiraTokaInput = handleBiraTokaInput;
  globalWindow.handleBiraTokaBlur = handleBiraTokaBlur;
  globalWindow.handleBiraTokaDblClick = handleBiraTokaDblClick;
  globalWindow.handleBiraTokaTouchEnd = handleBiraTokaTouchEnd;
  globalWindow.handleQtyKeyDown = handleQtyKeyDown;
  globalWindow.handleQtyBlur = handleQtyBlur;
  globalWindow.handleRateBlur = handleRateBlur;
  globalWindow.handleRateKeyDown = handleRateKeyDown;
  globalWindow.handleToggleSameDagMark = handleToggleSameDagMark;
  globalWindow.handleSameDagDblClick = handleSameDagDblClick;
  globalWindow.handleCustomerNoteChange = handleCustomerNoteChange;
  globalWindow.handleRowNoteInput = handleRowNoteInput;
  globalWindow.handleRowNoteBlur = handleRowNoteBlur;
  globalWindow.flushAllPendingDataSaves = flushAllPendingDataSaves;
  globalWindow.handleTokaCellKeyDown = handleTokaCellKeyDown;
  globalWindow.handleKachiBechalInput = handleKachiBechalInput;
  globalWindow.handleKachiBechalNameInput = handleKachiBechalNameInput;
  globalWindow.handleSaveNewWholesaler = handleSaveNewWholesaler;
  globalWindow.recalculateDagGroup = recalculateDagGroup;

  // Wholesale Customer Cash Memo (from Toka)
  globalWindow.openCustomerCashMemoModal = openCustomerCashMemoModal;
  globalWindow.closeCustomerCashMemoModal = closeCustomerCashMemoModal;
  globalWindow.handleMemoCustomerSearch = handleMemoCustomerSearch;
  globalWindow.selectCustomerForCashMemo = selectCustomerForCashMemo;
  globalWindow.confirmPrintCustomerCashMemo = confirmPrintCustomerCashMemo;
  globalWindow.setMemoDateFilterMode = setMemoDateFilterMode;
  globalWindow.applyMemoSingleDate = applyMemoSingleDate;
  globalWindow.applyMemoDateRange = applyMemoDateRange;
  globalWindow.getMemoDateFilterState = getMemoDateFilterState;

  // Customer Management
  globalWindow.handleCustomerSearch = handleCustomerSearch;
  globalWindow.setCustomerStatusFilter = setCustomerStatusFilter;
  globalWindow.openAddCustomerModal = openAddCustomerModal;
  globalWindow.closeAddCustomerModal = closeAddCustomerModal;
  globalWindow.confirmAddCustomer = confirmAddCustomer;
  globalWindow.openEditCustomerModal = openEditCustomerModal;
  globalWindow.closeEditCustomerModal = closeEditCustomerModal;
  globalWindow.confirmEditCustomer = confirmEditCustomer;
  globalWindow.viewCustomerDetails = viewCustomerDetails;
  globalWindow.closeViewCustomerModal = closeViewCustomerModal;
  globalWindow.openEditCustomerModalFromView = openEditCustomerModalFromView;
  globalWindow.toggleCustomerStatus = toggleCustomerStatus;
  globalWindow.openDeleteCustomerModal = openDeleteCustomerModal;
  globalWindow.closeDeleteCustomerModal = closeDeleteCustomerModal;
  globalWindow.confirmDeleteCustomer = confirmDeleteCustomer;
  globalWindow.renderCustomerTable = renderCustomerTable;
  globalWindow.loadMoreCustomers = loadMoreCustomers;

  // Bulk Customer Import
  globalWindow.openCustomerImportModal = openCustomerImportModal;
  globalWindow.closeCustomerImportModal = closeCustomerImportModal;
  globalWindow.setCustomerImportTab = setCustomerImportTab;
  globalWindow.handleCustomerImportFileSelect = handleCustomerImportFileSelect;
  globalWindow.handleCustomerImportDragOver = handleCustomerImportDragOver;
  globalWindow.handleCustomerImportDragLeave = handleCustomerImportDragLeave;
  globalWindow.handleCustomerImportDrop = handleCustomerImportDrop;
  globalWindow.parseAndValidatePastedCustomerText = parseAndValidatePastedCustomerText;
  globalWindow.updateCustomerImportField = updateCustomerImportField;
  globalWindow.removeCustomerImportRow = removeCustomerImportRow;
  globalWindow.setExistingCustomerHandlingMode = setExistingCustomerHandlingMode;
  globalWindow.handleCustomerImportPreviewSearch = handleCustomerImportPreviewSearch;
  globalWindow.confirmSaveCustomerImport = confirmSaveCustomerImport;
  globalWindow.closeCustomerImportResultModal = closeCustomerImportResultModal;

  // Kotiyan
  globalWindow.openKotiyanView = openKotiyanView;
  globalWindow.renderKotiyanView = renderKotiyanView;
  globalWindow.openConfirmKotiyanModal = openConfirmKotiyanModal;
  globalWindow.closeConfirmKotiyanModal = closeConfirmKotiyanModal;
  globalWindow.finalizeKotiyan = finalizeKotiyan;
  globalWindow.selectKotiyanPaperSize = selectKotiyanPaperSize;
  globalWindow.triggerKotiyanPrintWithSize = triggerKotiyanPrintWithSize;
  globalWindow.getKotiyanPaperSize = getKotiyanPaperSize;
  globalWindow.setKotiyanDateFilter = setKotiyanDateFilter;
  globalWindow.setKotiyanDateRange = setKotiyanDateRange;
  globalWindow.applyKotiyanDateRange = applyKotiyanDateRange;
  globalWindow.applyKotiyanCustomDate = applyKotiyanCustomDate;
  globalWindow.toggleDateWiseKachiSelection = toggleDateWiseKachiSelection;
  globalWindow.selectAllDateWiseKachis = selectAllDateWiseKachis;
  globalWindow.loadMoreKotiyanCards = loadMoreKotiyanCards;
  globalWindow.ensureKotiyanPrintContainerFitted = ensureKotiyanPrintContainerFitted;

  // Chalan
  globalWindow.openChalanView = openChalanView;
  globalWindow.renderChalanView = renderChalanView;
  globalWindow.openChalanHub = openChalanHub;
  globalWindow.openChalanSheet = openChalanSheet;
  globalWindow.printChalanDirect = printChalanDirect;
  globalWindow.setChalanDateFilterMode = setChalanDateFilterMode;
  globalWindow.applyChalanCustomDate = applyChalanCustomDate;
  globalWindow.applyChalanDateRange = applyChalanDateRange;
  globalWindow.setChalanStaffFilter = setChalanStaffFilter;
  globalWindow.setChalanSearchQuery = setChalanSearchQuery;
  globalWindow.loadMoreChalanHubRows = loadMoreChalanHubRows;
  globalWindow.flushPendingChalanPrintRender = flushPendingChalanPrintRender;
  globalWindow.toggleModeratorPermsPanel = toggleModeratorPermsPanel;
  globalWindow.handleToggleModeratorPerm = handleToggleModeratorPerm;
  globalWindow.openChalanSelectorModal = openChalanSelectorModal;
  globalWindow.closeChalanSelectorModal = closeChalanSelectorModal;
  globalWindow.handleDeductionChange = handleDeductionChange;
  globalWindow.handleChalanRowQtyChange = handleChalanRowQtyChange;
  globalWindow.handleChalanRowRateChange = handleChalanRowRateChange;
  globalWindow.handleChalanAddRow = handleChalanAddRow;
  globalWindow.handleChalanDeleteRow = handleChalanDeleteRow;
  globalWindow.handleChalanResetFromToka = handleChalanResetFromToka;
  globalWindow.handleChalanSupplierInfoChange = handleChalanSupplierInfoChange;
  globalWindow.handleChalanCellKeyDown = handleChalanCellKeyDown;
  globalWindow.handleToggleChalanSameDagMark = handleToggleChalanSameDagMark;
  globalWindow.handleChalanSameDagDblClick = handleChalanSameDagDblClick;

  // Paner Dag Somosti (পানের দাগ সমষ্টি)
  globalWindow.renderDagSomostiView = renderDagSomostiView;
  globalWindow.setDagSearchQuery = setDagSearchQuery;
  globalWindow.handleDagSearchInput = handleDagSearchInput;
  globalWindow.handleDagSearchKeyDown = handleDagSearchKeyDown;
  globalWindow.setDagStaffFilter = setDagStaffFilter;
  globalWindow.toggleDagCustomerExpand = toggleDagCustomerExpand;
  globalWindow.expandAllDagCustomers = expandAllDagCustomers;
  globalWindow.loadMoreDagWholesalers = loadMoreDagWholesalers;
  globalWindow.cleanupDagSomostiDomListeners = cleanupDagSomostiDomListeners;
  globalWindow.printDagCustomerCashMemo = printDagCustomerCashMemo;
  globalWindow.setDagDateFilter = setDagDateFilter;
  globalWindow.setDagDateFilterMode = setDagDateFilterMode;
  globalWindow.setDagDateRange = setDagDateRange;
  globalWindow.applyDagDateRange = applyDagDateRange;
  globalWindow.resetDagDateToToday = resetDagDateToToday;
  globalWindow.getDagSelectedDateKey = getDagSelectedDateKey;
  globalWindow.getDagDateFilterState = getDagDateFilterState;

  // Kotiyan batch transfer & date correction & entry editing
  globalWindow.handleTransferAllKotiyanToDue = handleTransferAllKotiyanToDue;
  globalWindow.handleReopenKotiyanPosting = handleReopenKotiyanPosting;
  globalWindow.openCorrectKotiyanDateModal = openCorrectKotiyanDateModal;
  globalWindow.closeCorrectKotiyanDateModal = closeCorrectKotiyanDateModal;
  globalWindow.confirmCorrectKotiyanDate = confirmCorrectKotiyanDate;
  globalWindow.openEditKotiyanRowModal = openEditKotiyanRowModal;
  globalWindow.closeEditKotiyanRowModal = closeEditKotiyanRowModal;
  globalWindow.handleKotiyanEditCalc = handleKotiyanEditCalc;
  globalWindow.confirmEditKotiyanRow = confirmEditKotiyanRow;

  // Cash Khata (ক্যাশ খাতা) Management
  globalWindow.renderCashKhataView = renderCashKhataView;
  globalWindow.handleTransferAllCashReceiptsToDue = handleTransferAllCashReceiptsToDue;
  globalWindow.setCashDateFilterMode = setCashDateFilterMode;
  globalWindow.handleCashCustomDateChange = handleCashCustomDateChange;
  globalWindow.applyCashCustomDate = applyCashCustomDate;
  globalWindow.setExpenseTab = setExpenseTab;
  globalWindow.handleExpenseTypeSelectChange = handleExpenseTypeSelectChange;
  globalWindow.toggleCashReceiptStatus = toggleCashReceiptStatus;
  globalWindow.openAddCashReceiptModal = openAddCashReceiptModal;
  globalWindow.openEditCashReceiptModal = openEditCashReceiptModal;
  globalWindow.closeCashReceiptModal = closeCashReceiptModal;
  globalWindow.confirmSaveCashReceipt = confirmSaveCashReceipt;
  globalWindow.openDeleteCashReceiptModal = openDeleteCashReceiptModal;
  globalWindow.confirmDeleteCashItem = confirmDeleteCashItem;
  globalWindow.closeCashDeleteModal = closeCashDeleteModal;
  globalWindow.openAddCashExpenseModal = openAddCashExpenseModal;
  globalWindow.openEditCashExpenseModal = openEditCashExpenseModal;
  globalWindow.closeCashExpenseModal = closeCashExpenseModal;
  globalWindow.confirmSaveCashExpense = confirmSaveCashExpense;
  globalWindow.openDeleteCashExpenseModal = openDeleteCashExpenseModal;
  globalWindow.handleCashReceiptCustSearch = handleCashReceiptCustSearch;
  globalWindow.selectCashReceiptCustomer = selectCashReceiptCustomer;
  globalWindow.clearCashReceiptSelectedCust = clearCashReceiptSelectedCust;
  globalWindow.handleCashReceiptSelectChange = handleCashReceiptSelectChange;
  globalWindow.loadMoreCashReceipts = loadMoreCashReceipts;
  globalWindow.loadMoreCashExpenses = loadMoreCashExpenses;

  // Restore / মুছে ফেলা হিসাব ও ডেটা ব্যাকআপ Management
  globalWindow.renderRestoreView = renderRestoreView;
  globalWindow.setRestoreCategoryFilter = setRestoreCategoryFilter;
  globalWindow.handleRestoreSearch = handleRestoreSearch;
  globalWindow.openRestoreConfirmModal = openRestoreConfirmModal;
  globalWindow.closeRestoreConfirmModal = closeRestoreConfirmModal;
  globalWindow.confirmRestoreItem = confirmRestoreItem;
  globalWindow.openPermanentDeleteConfirmModal = openPermanentDeleteConfirmModal;
  globalWindow.closePermanentDeleteConfirmModal = closePermanentDeleteConfirmModal;
  globalWindow.confirmPermanentDeleteItem = confirmPermanentDeleteItem;
  globalWindow.exportFullBackupJson = exportFullBackupJson;
  globalWindow.createLocalSnapshotBackup = createLocalSnapshotBackup;
  globalWindow.restoreLocalSnapshotBackup = restoreLocalSnapshotBackup;
  globalWindow.handleBackupFileImport = handleBackupFileImport;
  globalWindow.loadMoreRestoreItems = loadMoreRestoreItems;

  // Legacy Due/Payment Import (amararot.com Copy-Paste)
  globalWindow.openLegacyImportModal = openLegacyImportModal;
  globalWindow.closeLegacyImportModal = closeLegacyImportModal;
  globalWindow.setLegacyImportType = setLegacyImportType;
  globalWindow.handleImportCustomerChange = handleImportCustomerChange;
  globalWindow.handleLegacyImportCustSearch = handleLegacyImportCustSearch;
  globalWindow.parseAndValidatePastedText = parseAndValidatePastedText;
  globalWindow.updateImportRowField = updateImportRowField;
  globalWindow.deleteImportRow = deleteImportRow;
  globalWindow.addEmptyImportRow = addEmptyImportRow;
  globalWindow.confirmSaveLegacyImport = confirmSaveLegacyImport;
  globalWindow.closeImportResultModal = closeImportResultModal;

  // Baki (বাকি হিসাব) Management
  globalWindow.renderBakiView = renderBakiView;
  globalWindow.selectBakiWholesaler = selectBakiWholesaler;
  globalWindow.handleBakiSearch = handleBakiSearch;
  globalWindow.clearBakiSearch = clearBakiSearch;
  globalWindow.handleBakiStatusFilter = handleBakiStatusFilter;
  globalWindow.handleBakiDateOption = handleBakiDateOption;
  globalWindow.handleBakiCustomDateChange = handleBakiCustomDateChange;
  globalWindow.handleBakiCellKeyDown = handleBakiCellKeyDown;
  globalWindow.openBakiDetailModal = openBakiDetailModal;
  globalWindow.closeBakiDetailModal = closeBakiDetailModal;
  globalWindow.addWorkingDueRow = addWorkingDueRow;
  globalWindow.addWorkingPayRow = addWorkingPayRow;
  globalWindow.removeWorkingDueRow = removeWorkingDueRow;
  globalWindow.requestDeleteWorkingDueRow = requestDeleteWorkingDueRow;
  globalWindow.removeWorkingPayRow = removeWorkingPayRow;
  globalWindow.requestDeleteWorkingPayRow = requestDeleteWorkingPayRow;
  globalWindow.closeBakiDeleteModal = closeBakiDeleteModal;
  globalWindow.confirmBakiDeleteAction = confirmBakiDeleteAction;
  globalWindow.updateWorkingDueField = updateWorkingDueField;
  globalWindow.updateWorkingPayField = updateWorkingPayField;
  globalWindow.saveWorkingLedger = saveWorkingLedger;
  globalWindow.loadMoreBakiCards = loadMoreBakiCards;
  globalWindow.toggleShowAllBakiPanelEntries = toggleShowAllBakiPanelEntries;
  globalWindow.scrollNavTabs = scrollNavTabs;
  globalWindow.updateNavScrollButtonsVisibility = updateNavScrollButtonsVisibility;
  globalWindow.openManualDueModal = openManualDueModal;
  globalWindow.closeManualDueModal = closeManualDueModal;
  globalWindow.confirmAddManualDue = confirmAddManualDue;
  globalWindow.openAddPaymentModal = openAddPaymentModal;
  globalWindow.closeAddPaymentModal = closeAddPaymentModal;
  globalWindow.confirmAddPayment = confirmAddPayment;
  globalWindow.handleTransferKotiyanToDue = handleTransferKotiyanToDue;
  globalWindow.openWholesalerStatementModal = openWholesalerStatementModal;
  globalWindow.closeWholesalerStatementModal = closeWholesalerStatementModal;
  globalWindow.handleStatementOptionChange = handleStatementOptionChange;
  globalWindow.handlePrintWholesalerStatement = handlePrintWholesalerStatement;
  globalWindow.showToast = showToast;

  // Live Save Status Modal Controls
  globalWindow.openSaveStatusModal = openSaveStatusModal;
  globalWindow.closeSaveStatusModal = closeSaveStatusModal;
  globalWindow.retryCloudSync = retryCloudSync;

  // Admin Dashboard & Staff Allocation
  globalWindow.renderToka = renderToka;
  globalWindow.renderAdminDashboard = renderAdminDashboard;
  globalWindow.openAssignStaffModal = openAssignStaffModal;
  globalWindow.closeAssignStaffModal = closeAssignStaffModal;
  globalWindow.confirmAssignStaff = confirmAssignStaff;
  globalWindow.quickSwitchStaffView = quickSwitchStaffView;
  globalWindow.handleTriggerSyncQueue = handleTriggerSyncQueue;
  globalWindow.filterAdminDashboardKachis = filterAdminDashboardKachis;
  globalWindow.loadMoreDashboardKachis = loadMoreDashboardKachis;
  globalWindow.toggleSelectKachiForKotiyan = toggleSelectKachiForKotiyan;
  globalWindow.selectAllKachisForKotiyan = selectAllKachisForKotiyan;
  globalWindow.clearSelectedKachisForKotiyan = clearSelectedKachisForKotiyan;
  globalWindow.openSingleKachiKotiyan = openSingleKachiKotiyan;
  globalWindow.openMultiKachiKotiyanModal = openMultiKachiKotiyanModal;
  globalWindow.closeMultiKachiKotiyanModal = closeMultiKachiKotiyanModal;
  globalWindow.confirmGenerateMultiKachiKotiyan = confirmGenerateMultiKachiKotiyan;
  globalWindow.setKotiyanKachiFilter = setKotiyanKachiFilter;
  globalWindow.getKotiyanKachiFilter = getKotiyanKachiFilter;
  globalWindow.clearKotiyanKachiFilter = clearKotiyanKachiFilter;
  globalWindow.clearKotiyanKachiFilterAndRender = clearKotiyanKachiFilterAndRender;

  // Multi-Arot Authentication, Super Admin & User Permissions
  globalWindow.authService = authService;
  globalWindow.handleAuthLoginSubmit = handleAuthLoginSubmit;
  globalWindow.handleAuthBootstrapSubmit = handleAuthBootstrapSubmit;
  globalWindow.toggleBootstrapPrimaryAdminFields = toggleBootstrapPrimaryAdminFields;
  globalWindow.toggleAuthPasswordVisibility = toggleAuthPasswordVisibility;
  globalWindow.handleLogoutClick = handleLogoutClick;
  globalWindow.openChangePasswordModal = openChangePasswordModal;
  globalWindow.closeChangePasswordModal = closeChangePasswordModal;
  globalWindow.confirmChangeOwnPassword = confirmChangeOwnPassword;

  globalWindow.renderSuperAdminView = renderSuperAdminView;
  globalWindow.setSuperAdminSubTab = setSuperAdminSubTab;
  globalWindow.handleSuperAdminArotSearch = handleSuperAdminArotSearch;
  globalWindow.setSuperAdminStatusFilter = setSuperAdminStatusFilter;
  globalWindow.openCreateArotModal = openCreateArotModal;
  globalWindow.closeCreateArotModal = closeCreateArotModal;
  globalWindow.confirmCreateArot = confirmCreateArot;
  globalWindow.openEditArotModal = openEditArotModal;
  globalWindow.closeEditArotModal = closeEditArotModal;
  globalWindow.confirmEditArot = confirmEditArot;
  globalWindow.toggleArotStatusConfirm = toggleArotStatusConfirm;
  globalWindow.enterArotInspectionView = enterArotInspectionView;
  globalWindow.toggleSuperAdminEditMode = toggleSuperAdminEditMode;
  globalWindow.exitArotInspectionToConsole = exitArotInspectionToConsole;

  globalWindow.renderUsersView = renderUsersView;
  globalWindow.selectManagedUser = selectManagedUser;
  globalWindow.setUsersRightTab = setUsersRightTab;
  globalWindow.toggleMatrixCell = toggleMatrixCell;
  globalWindow.applyPermissionPreset = applyPermissionPreset;
  globalWindow.setWorkingStaffScopeAll = setWorkingStaffScopeAll;
  globalWindow.toggleAllowedStaffScopeName = toggleAllowedStaffScopeName;
  globalWindow.saveSelectedUserPermissions = saveSelectedUserPermissions;
  globalWindow.toggleUserStatus = toggleUserStatus;
  globalWindow.openCreateUserModal = openCreateUserModal;
  globalWindow.openEditUserModal = openEditUserModal;
  globalWindow.closeArotUserModal = closeArotUserModal;
  globalWindow.confirmSaveArotUserModal = confirmSaveArotUserModal;

  // Register circular view callbacks
  registerViewRenderers({
    renderToka,
    renderCustomerTable,
    renderKotiyanView,
    renderChalanView,
    renderDagSomosti: renderDagSomostiView,
    renderBakiView,
    renderCashView: renderCashKhataView,
    renderRestoreView,
    renderDashboard: renderAdminDashboard,
    renderSuperAdminView,
    renderUsersView,
  });

  // Multi-Arot workspace isolation & session wiring
  authService.setWorkspaceSwitchHandler(async (arotId, arotProfile) => {
    await storageService.switchArotWorkspace(
      arotId,
      arotProfile
        ? {
            bismillahText: arotProfile.bismillahText,
            aratName: arotProfile.name,
            ownerName: arotProfile.ownerName,
            phone: arotProfile.phone,
            address: arotProfile.address,
            founder: arotProfile.founder,
            marka: arotProfile.marka,
          }
        : undefined
    );
    try {
      await storageService.restoreFromIndexedDbIfEmpty();
    } catch (e) {
      console.warn('[Workspace] restoreFromIndexedDb error:', e);
    }
    updateCustomerCountBadge();
    syncStaffSelectorUI();
    // Upload local data / download other devices' data for this arot (does not block the UI)
    cloudStateSync.start(arotId).catch((e) => console.warn('[CloudSync] start error:', e));
  });

  // Re-render the open screen when data from other devices arrives (never while the user is typing)
  let cloudRefreshTimer: ReturnType<typeof setTimeout> | null = null;
  const refreshAfterCloudChange = () => {
    cloudRefreshTimer = null;
    const ae = document.activeElement as HTMLElement | null;
    const editing =
      !!ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable);
    if (editing) {
      cloudRefreshTimer = setTimeout(refreshAfterCloudChange, 1500);
      return;
    }
    const view = storageService.getCurrentView();
    if (!view || !authService.isAuthenticated()) return;
    const scrollY = window.scrollY;
    invalidateViewRenderCache();
    switchView(view);
    updateCustomerCountBadge();
    window.scrollTo(0, scrollY);
  };
  window.addEventListener('toka:cloud-applied', () => {
    if (!cloudRefreshTimer) cloudRefreshTimer = setTimeout(refreshAfterCloudChange, 300);
  });

  authService.setSessionExpiredHandler((reason) => {
    setAuthBannerMessage(reason || 'আপনার সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।', 'error');
    showAuthScreen();
    renderLoginScreen();
  });

  registerSuperAdminNavSync((targetView) => {
    applyAuthUIState();
    renderInspectionBanner();
    const desired = targetView || storageService.getCurrentView() || getFirstPermittedView();
    switchView(desired);
  });

  registerAuthReadyCallback(async () => {
    applyAuthUIState();
    renderInspectionBanner();

    let targetView = getFirstPermittedView();
    let hasExplicitHash = false;
    const pathView = typeof window !== 'undefined' ? viewFromPath(window.location.pathname) : null;
    if (pathView) {
      // URL path (/toka, /dashboard …) wins; switchView still enforces permissions.
      targetView = pathView;
      hasExplicitHash = true;
    } else if (typeof window !== 'undefined' && window.location && window.location.hash) {
      const hash = window.location.hash.replace('#', '');
      if (
        [
          'super_admin',
          'dashboard',
          'toka',
          'customer',
          'kotiyan',
          'chalan',
          'dag_somosti',
          'baki',
          'cash',
          'restore',
          'users',
        ].includes(hash)
      ) {
        targetView = hash as any;
        hasExplicitHash = true;
      }
    }
    const queued = (globalWindow.__queuedSwitchView as { viewName?: any; optKachiId?: string } | null) || null;
    globalWindow.__queuedSwitchView = null;
    if (queued && queued.viewName) {
      targetView = queued.viewName;
      switchView(targetView, queued.optKachiId);
    } else {
      if (!hasExplicitHash && typeof sessionStorage !== 'undefined') {
        try {
          const raw = sessionStorage.getItem('amararot_active_view_v1');
          if (raw) {
            const parsed = JSON.parse(raw) as { scopeKey?: string; viewName?: string };
            const currentSessScope = `${authService.getActiveArotId() || 'default'}|${authService.getCurrentUser()?.userId || 'anon'}`;
            const validViews = ['dashboard', 'toka', 'customer', 'kotiyan', 'chalan', 'dag_somosti', 'baki', 'cash', 'restore', 'users'];
            if (parsed && parsed.scopeKey === currentSessScope && parsed.viewName && validViews.includes(parsed.viewName)) {
              const v = parsed.viewName as any;
              if (v === 'users') {
                if (authService.canManageUsers()) targetView = v;
              } else if (!authService.isAuthenticated() || authService.canViewModule(v)) {
                targetView = v;
              }
            }
          }
        } catch {
          // ignore parse errors
        }
      }
      switchView(targetView);
    }
    saveStatusService.render();
  });

  // App Bootstrap
  async function initApp(): Promise<void> {
    try {
      initDate();
    } catch (e) {
      console.warn('[Init] initDate error:', e);
    }
    initViewRouting();
    try {
      initGlobalListeners();
    } catch (e) {
      console.warn('[Init] initGlobalListeners error:', e);
    }
    try {
      initTokaModalKeyListeners();
    } catch (e) {
      console.warn('[Init] initTokaModalKeyListeners error:', e);
    }
    try {
      initNavScrollListeners();
    } catch (e) {
      console.warn('[Init] initNavScrollListeners error:', e);
    }
    try {
      updateCustomerCountBadge();
    } catch (e) {
      console.warn('[Init] updateCustomerCountBadge error:', e);
    }
    try {
      syncStaffSelectorUI();
    } catch (e) {
      console.warn('[Init] syncStaffSelectorUI error:', e);
    }

    try {
      await initAuthGate();
    } catch (e) {
      console.error('[Init] initAuthGate error:', e);
      showAuthScreen();
      renderLoginScreen();
    }
  }

  await initApp();
  })();

  return __tokaHisabBootPromise;
}

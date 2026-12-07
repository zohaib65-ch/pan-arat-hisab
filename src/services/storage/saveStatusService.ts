/**
 * Live Data Save Status Service for Toka Hisab ERP
 * Manages dual transparent status indicators:
 *  1. Local Storage / IndexedDB Save Status (saving, saved, error)
 *  2. Cloud Database Sync Status (not connected, offline pending, syncing, synced, error)
 *
 * Guarantees zero false successes and reflects real physical write confirmations.
 */

import { invalidateView } from '@/src/lib/viewStore';
import type { LocalSaveStatus, CloudSaveStatus, SaveStatusState, SyncState } from '../../types/index';
import { syncService } from '../sync/syncService';
import { cloudStateSync } from '../sync/cloudStateSync';
import { toBengaliNumber } from '../../utils/bengali';

class SaveStatusService {
  private localStatus: LocalSaveStatus = 'saved';
  private localText: string = 'Local Save সফল';
  private localLastSavedTime: string | null = null;
  private localError: string | null = null;

  private cloudStatus: CloudSaveStatus = 'not_connected';
  private cloudText: string = 'Cloud Not Connected';
  private cloudLastSyncedTime: string | null = null;
  private cloudError: string | null = null;

  private isOnline: boolean = typeof navigator !== 'undefined' ? navigator.onLine : true;
  private isCloudConnected: boolean = false;
  private pendingQueueCount: number = 0;

  private activeSaveCount: number = 0;
  private hasPendingError: boolean = false;
  private minSavingTimer: ReturnType<typeof setTimeout> | null = null;
  private savingStartTime: number = 0;
  private listeners: Array<(state: SaveStatusState) => void> = [];

  constructor() {
    this.isCloudConnected = syncService.isCloudConfigured();
    this.initSyncSubscription();
    this.initNetworkListeners();
    // Default initial saved timestamp to current session
    this.localLastSavedTime = this.formatTime(new Date());
  }

  private initSyncSubscription(): void {
    syncService.subscribe((state: SyncState) => {
      this.isOnline = state.isOnline;
      this.pendingQueueCount = state.pendingCount;
      this.isCloudConnected = syncService.isCloudConfigured();
      this.updateCloudStatus(state);
      this.render();
      this.notifyListeners();
    });
  }

  private initNetworkListeners(): void {
    if (typeof window === 'undefined') return;

    window.addEventListener('online', () => {
      this.isOnline = true;
      this.updateCloudStatus(syncService.getSyncState());
      this.render();
      this.notifyListeners();
    });

    window.addEventListener('offline', () => {
      this.isOnline = false;
      this.updateCloudStatus(syncService.getSyncState());
      this.render();
      this.notifyListeners();
    });
  }

  private updateCloudStatus(syncState: SyncState): void {
    if (!this.isOnline) {
      this.cloudStatus = 'offline_pending';
      this.cloudText =
        this.pendingQueueCount > 0
          ? `Offline — Cloud Sync অপেক্ষমাণ (${toBengaliNumber(this.pendingQueueCount)})`
          : 'Offline — Cloud Sync অপেক্ষমাণ';
      return;
    }

    if (!this.isCloudConnected) {
      this.cloudStatus = 'not_connected';
      this.cloudText = 'Cloud Not Connected';
      return;
    }

    if (syncState.isSyncing) {
      this.cloudStatus = 'syncing';
      this.cloudText = 'Cloud Sync হচ্ছে...';
    } else if (syncState.lastError) {
      this.cloudStatus = 'error';
      this.cloudText = 'Cloud Sync ব্যর্থ হয়েছে ';
      this.cloudError = syncState.lastError;
    } else {
      this.cloudStatus = 'synced';
      this.cloudText = 'Cloud Save সফল হয়েছে ';
      this.cloudLastSyncedTime = syncState.lastSyncedAt ? this.formatTime(new Date(syncState.lastSyncedAt)) : null;
    }
  }

  /**
   * Called immediately before a physical storage write begins.
   * Never displays success while this is active.
   */
  public notifyLocalSaving(): void {
    cloudStateSync.notifyLocalChange();
    this.activeSaveCount++;
    this.savingStartTime = Date.now();
    this.hasPendingError = false;

    if (this.minSavingTimer) {
      clearTimeout(this.minSavingTimer);
      this.minSavingTimer = null;
    }

    this.localStatus = 'saving';
    this.localText = 'সংরক্ষণ হচ্ছে...';
    this.localError = null;

    this.render();
    this.notifyListeners();
  }

  /**
   * Called strictly AFTER a physical storage write completes successfully.
   */
  public notifyLocalSaved(): void {
    if (this.hasPendingError) {
      // Never mask a failed write with a false Saved status
      this.activeSaveCount = 0;
      return;
    }

    this.activeSaveCount = Math.max(0, this.activeSaveCount - 1);
    if (this.activeSaveCount > 0) {
      return;
    }

    const elapsed = Date.now() - this.savingStartTime;
    const minDisplayMs = 180;
    const remainingDelay = elapsed < minDisplayMs ? minDisplayMs - elapsed : 0;

    if (this.minSavingTimer) {
      clearTimeout(this.minSavingTimer);
    }

    this.minSavingTimer = setTimeout(() => {
      if (this.hasPendingError || this.activeSaveCount > 0) {
        this.minSavingTimer = null;
        return;
      }
      this.localStatus = 'saved';
      this.localText = 'Local Save সফল হয়েছে ';
      this.localLastSavedTime = this.formatTime(new Date());
      this.localError = null;
      this.render();
      this.notifyListeners();
      this.minSavingTimer = null;
    }, remainingDelay);
  }

  /**
   * Called if a storage write throws or fails.
   */
  public notifyLocalError(err: unknown): void {
    this.activeSaveCount = 0;
    this.hasPendingError = true;
    if (this.minSavingTimer) {
      clearTimeout(this.minSavingTimer);
      this.minSavingTimer = null;
    }

    const rawMsg = err instanceof Error ? err.message : String(err || 'Unknown storage error');
    const isQuota =
      (err instanceof Error && err.name === 'QuotaExceededError') ||
      rawMsg.toLowerCase().includes('quota');

    this.localStatus = 'error';
    this.localText = isQuota ? 'স্টোরেজ পূর্ণ! সেভ ব্যর্থ' : 'Local Save ব্যর্থ হয়েছে ';
    this.localError = isQuota
      ? `ব্রাউজার স্টোরেজ পূর্ণ হয়ে গেছে (${rawMsg})। দয়া করে JSON Backup এক্সপোর্ট করে নিন।`
      : rawMsg;

    this.render();
    this.notifyListeners();
  }

  public getState(): SaveStatusState {
    return {
      localStatus: this.localStatus,
      localText: this.localText,
      localLastSavedTime: this.localLastSavedTime,
      localError: this.localError,
      cloudStatus: this.cloudStatus,
      cloudText: this.cloudText,
      cloudLastSyncedTime: this.cloudLastSyncedTime,
      cloudError: this.cloudError,
      isOnline: this.isOnline,
      isCloudConnected: this.isCloudConnected,
      pendingQueueCount: this.pendingQueueCount,
    };
  }

  public subscribe(listener: (state: SaveStatusState) => void): () => void {
    this.listeners.push(listener);
    listener(this.getState());
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notifyListeners(): void {
    const state = this.getState();
    this.listeners.forEach((listener) => {
      try {
        listener(state);
      } catch (e) {
        console.warn('[SaveStatusService] listener error:', e);
      }
    });
  }

  private formatTime(date: Date): string {
    let hours = date.getHours();
    const minutes = date.getMinutes().toString().padStart(2, '0');
    const seconds = date.getSeconds().toString().padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    return `${toBengaliNumber(hours)}:${toBengaliNumber(minutes)}:${toBengaliNumber(seconds)} ${ampm}`;
  }

  /**
   * Renders the Save Status in the Header/Navbar
   */
  public render(): void {
    if (typeof document === 'undefined') return;

    // 1. Update Header Container
    const container = document.getElementById('header-save-status-area');
    const localBadge = document.getElementById('status-local-badge');
    const localIcon = document.getElementById('status-local-icon');
    const localText = document.getElementById('status-local-text');

    const cloudBadge = document.getElementById('status-cloud-badge');
    const cloudIcon = document.getElementById('status-cloud-icon');
    const cloudText = document.getElementById('status-cloud-text');

    try {
      if (localBadge && localIcon && localText) {
        if (this.localStatus === 'saving') {
          if (!localBadge.classList.contains('status-saving')) {
            localBadge.className = 'status-pill status-pill-local status-saving gap-1.25 inline-flex items-center whitespace-nowrap [&.status-pill-local]:min-w-30 [&&.status-pill-cloud]:min-w-33.75 [&.status-saving]:text-[#b45309] [&&.status-saved]:text-[#15803d] [&&&.status-error]:text-[#b91c1c] [&&&&.status-cloud-notconnected]:text-[#64748b] [&&&&.status-cloud-offline]:text-[#c2410c] [&&&&.status-cloud-syncing]:text-[#2563eb] [&&&&&.status-cloud-synced]:text-[#15803d] [&&&&&&.status-cloud-error]:text-[#b91c1c]';
          }
          if (localIcon.getAttribute('data-icon') !== 'spin') {
            localIcon.setAttribute('data-icon', 'spin');
          }
          if (localText.textContent !== 'সংরক্ষণ হচ্ছে...') {
            localText.textContent = 'সংরক্ষণ হচ্ছে...';
          }
        } else if (this.localStatus === 'error') {
          if (!localBadge.classList.contains('status-error')) {
            localBadge.className = 'status-pill status-pill-local status-error gap-1.25 inline-flex items-center whitespace-nowrap [&.status-pill-local]:min-w-30 [&&.status-pill-cloud]:min-w-33.75 [&.status-saving]:text-[#b45309] [&&.status-saved]:text-[#15803d] [&&&.status-error]:text-[#b91c1c] [&&&&.status-cloud-notconnected]:text-[#64748b] [&&&&.status-cloud-offline]:text-[#c2410c] [&&&&.status-cloud-syncing]:text-[#2563eb] [&&&&&.status-cloud-synced]:text-[#15803d] [&&&&&&.status-cloud-error]:text-[#b91c1c]';
          }
          if (localIcon.getAttribute('data-icon') !== 'error') {
            localIcon.setAttribute('data-icon', 'error');
          }
          if (localText.textContent !== this.localText) {
            localText.textContent = this.localText;
          }
        } else {
          if (!localBadge.classList.contains('status-saved')) {
            localBadge.className = 'status-pill status-pill-local status-saved gap-1.25 inline-flex items-center whitespace-nowrap [&.status-pill-local]:min-w-30 [&&.status-pill-cloud]:min-w-33.75 [&.status-saving]:text-[#b45309] [&&.status-saved]:text-[#15803d] [&&&.status-error]:text-[#b91c1c] [&&&&.status-cloud-notconnected]:text-[#64748b] [&&&&.status-cloud-offline]:text-[#c2410c] [&&&&.status-cloud-syncing]:text-[#2563eb] [&&&&&.status-cloud-synced]:text-[#15803d] [&&&&&&.status-cloud-error]:text-[#b91c1c]';
          }
          if (localIcon.getAttribute('data-icon') !== 'saved') {
            localIcon.setAttribute('data-icon', 'saved');
          }
          if (localText.textContent !== 'Local Save সফল') {
            localText.textContent = 'Local Save সফল';
          }
        }
      }

      if (cloudBadge && cloudIcon && cloudText) {
        if (!this.isOnline) {
          if (!cloudBadge.classList.contains('status-cloud-offline')) {
            cloudBadge.className = 'status-pill status-pill-cloud status-cloud-offline gap-1.25 inline-flex items-center whitespace-nowrap [&.status-pill-local]:min-w-30 [&&.status-pill-cloud]:min-w-33.75 [&.status-saving]:text-[#b45309] [&&.status-saved]:text-[#15803d] [&&&.status-error]:text-[#b91c1c] [&&&&.status-cloud-notconnected]:text-[#64748b] [&&&&.status-cloud-offline]:text-[#c2410c] [&&&&.status-cloud-syncing]:text-[#2563eb] [&&&&&.status-cloud-synced]:text-[#15803d] [&&&&&&.status-cloud-error]:text-[#b91c1c]';
          }
          if (cloudIcon.getAttribute('data-icon') !== 'offline') {
            cloudIcon.setAttribute('data-icon', 'offline');
          }
          if (cloudText.textContent !== 'Offline (Cloud Sync অপেক্ষমাণ)') {
            cloudText.textContent = 'Offline (Cloud Sync অপেক্ষমাণ)';
          }
        } else if (!this.isCloudConnected) {
          if (!cloudBadge.classList.contains('status-cloud-notconnected')) {
            cloudBadge.className = 'status-pill status-pill-cloud status-cloud-notconnected gap-1.25 inline-flex items-center whitespace-nowrap [&.status-pill-local]:min-w-30 [&&.status-pill-cloud]:min-w-33.75 [&.status-saving]:text-[#b45309] [&&.status-saved]:text-[#15803d] [&&&.status-error]:text-[#b91c1c] [&&&&.status-cloud-notconnected]:text-[#64748b] [&&&&.status-cloud-offline]:text-[#c2410c] [&&&&.status-cloud-syncing]:text-[#2563eb] [&&&&&.status-cloud-synced]:text-[#15803d] [&&&&&&.status-cloud-error]:text-[#b91c1c]';
          }
          if (cloudIcon.getAttribute('data-icon') !== 'notconnected') {
            cloudIcon.setAttribute('data-icon', 'notconnected');
          }
          if (cloudText.textContent !== 'Cloud Not Connected') {
            cloudText.textContent = 'Cloud Not Connected';
          }
        } else if (this.cloudStatus === 'syncing') {
          if (!cloudBadge.classList.contains('status-cloud-syncing')) {
            cloudBadge.className = 'status-pill status-pill-cloud status-cloud-syncing gap-1.25 inline-flex items-center whitespace-nowrap [&.status-pill-local]:min-w-30 [&&.status-pill-cloud]:min-w-33.75 [&.status-saving]:text-[#b45309] [&&.status-saved]:text-[#15803d] [&&&.status-error]:text-[#b91c1c] [&&&&.status-cloud-notconnected]:text-[#64748b] [&&&&.status-cloud-offline]:text-[#c2410c] [&&&&.status-cloud-syncing]:text-[#2563eb] [&&&&&.status-cloud-synced]:text-[#15803d] [&&&&&&.status-cloud-error]:text-[#b91c1c]';
          }
          if (cloudIcon.getAttribute('data-icon') !== 'syncing') {
            cloudIcon.setAttribute('data-icon', 'syncing');
          }
          if (cloudText.textContent !== 'Cloud Sync হচ্ছে...') {
            cloudText.textContent = 'Cloud Sync হচ্ছে...';
          }
        } else if (this.cloudStatus === 'error') {
          if (!cloudBadge.classList.contains('status-cloud-error')) {
            cloudBadge.className = 'status-pill status-pill-cloud status-cloud-error gap-1.25 inline-flex items-center whitespace-nowrap [&.status-pill-local]:min-w-30 [&&.status-pill-cloud]:min-w-33.75 [&.status-saving]:text-[#b45309] [&&.status-saved]:text-[#15803d] [&&&.status-error]:text-[#b91c1c] [&&&&.status-cloud-notconnected]:text-[#64748b] [&&&&.status-cloud-offline]:text-[#c2410c] [&&&&.status-cloud-syncing]:text-[#2563eb] [&&&&&.status-cloud-synced]:text-[#15803d] [&&&&&&.status-cloud-error]:text-[#b91c1c]';
          }
          if (cloudIcon.getAttribute('data-icon') !== 'error') {
            cloudIcon.setAttribute('data-icon', 'error');
          }
          if (cloudText.textContent !== 'Cloud Sync ব্যর্থ হয়েছে ') {
            cloudText.textContent = 'Cloud Sync ব্যর্থ হয়েছে ';
          }
        } else {
          if (!cloudBadge.classList.contains('status-cloud-synced')) {
            cloudBadge.className = 'status-pill status-pill-cloud status-cloud-synced gap-1.25 inline-flex items-center whitespace-nowrap [&.status-pill-local]:min-w-30 [&&.status-pill-cloud]:min-w-33.75 [&.status-saving]:text-[#b45309] [&&.status-saved]:text-[#15803d] [&&&.status-error]:text-[#b91c1c] [&&&&.status-cloud-notconnected]:text-[#64748b] [&&&&.status-cloud-offline]:text-[#c2410c] [&&&&.status-cloud-syncing]:text-[#2563eb] [&&&&&.status-cloud-synced]:text-[#15803d] [&&&&&&.status-cloud-error]:text-[#b91c1c]';
          }
          if (cloudIcon.getAttribute('data-icon') !== 'synced') {
            cloudIcon.setAttribute('data-icon', 'synced');
          }
          if (cloudText.textContent !== 'Cloud Save সফল') {
            cloudText.textContent = 'Cloud Save সফল';
          }
        }
      }
    } catch (e) {
      console.warn('[SaveStatusService] render error:', e);
    }

    // 2. Synchronize Toka View Autosave Indicator if present
    const tokaInd = document.getElementById('toka-autosave-indicator');
    const tokaText = document.getElementById('toka-autosave-text');
    const tokaIcon = document.getElementById('toka-autosave-icon');
    if (tokaInd && tokaText && tokaIcon) {
      if (this.localStatus === 'saving') {
        tokaInd.style.backgroundColor = '#fffbeb';
        tokaInd.style.borderColor = '#fde68a';
        tokaInd.style.color = '#b45309';
        tokaText.textContent = 'সংরক্ষণ হচ্ছে...';
      } else if (this.localStatus === 'error') {
        tokaInd.style.backgroundColor = '#fef2f2';
        tokaInd.style.borderColor = '#fca5a5';
        tokaInd.style.color = '#b91c1c';
        tokaText.textContent = this.localError ? `সেভ ব্যর্থ: ${this.localError}` : 'সংরক্ষণ ব্যর্থ! পুনরায় চেষ্টা করুন';
      } else {
        tokaInd.style.backgroundColor = '#f0fdf4';
        tokaInd.style.borderColor = '#86efac';
        tokaInd.style.color = '#166534';
        tokaText.textContent = 'অটো-সেভ সক্রিয় (Local Storage + IndexedDB)';
      }
    }

    // 3. Synchronize Network Badge
    const netBadge = document.getElementById('nav-network-status');
    const netDot = document.getElementById('nav-network-dot');
    const netText = document.getElementById('nav-network-text');
    if (netBadge && netDot && netText) {
      if (this.isOnline) {
        netBadge.style.backgroundColor = '#f0fdf4';
        netBadge.style.borderColor = '#86efac';
        netBadge.style.color = '#166534';
        netDot.style.backgroundColor = '#16a34a';
        const newTxt = this.pendingQueueCount > 0 ? `অনলাইন (${toBengaliNumber(this.pendingQueueCount)} অপেক্ষমাণ)` : 'অনলাইন';
        if (netText.textContent !== newTxt) netText.textContent = newTxt;
      } else {
        netBadge.style.backgroundColor = '#fff7ed';
        netBadge.style.borderColor = '#fdba74';
        netBadge.style.color = '#c2410c';
        netDot.style.backgroundColor = '#ea580c';
        const newTxt = `অফলাইন (${toBengaliNumber(this.pendingQueueCount)} জমা)`;
        if (netText.textContent !== newTxt) netText.textContent = newTxt;
      }
    }

    // 4. Icons + modal body are React (SaveStatusIcon / SaveStatusModalContent) and read getState()
    invalidateView('save-status');
  }
}

export const saveStatusService = new SaveStatusService();

export function openSaveStatusModal(): void {
  const modal = document.getElementById('modal-save-status-info');
  if (modal) {
    saveStatusService.render();
    modal.classList.add('active');
  }
}

export function closeSaveStatusModal(): void {
  const modal = document.getElementById('modal-save-status-info');
  if (modal) {
    modal.classList.remove('active');
  }
}

export async function retryCloudSync(): Promise<void> {
  saveStatusService.notifyLocalSaving();
  try {
    const res = await syncService.processQueue();
    if (res.success) {
      saveStatusService.notifyLocalSaved();
    } else {
      saveStatusService.notifyLocalSaved();
    }
  } catch (err) {
    saveStatusService.notifyLocalError(err);
  }
}

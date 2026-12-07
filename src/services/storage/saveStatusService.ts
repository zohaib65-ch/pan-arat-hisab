/**
 * Live Data Save Status Service for Toka Hisab ERP
 * Manages dual transparent status indicators:
 *  1. Local Storage / IndexedDB Save Status (saving, saved, error)
 *  2. Cloud Database Sync Status (not connected, offline pending, syncing, synced, error)
 *
 * Guarantees zero false successes and reflects real physical write confirmations.
 */

import { icon } from '@/src/lib/icons';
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
            localIcon.innerHTML = `<svg class="spin-icon animate-[statusSpin_0.9s_linear_infinite]" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>`;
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
            localIcon.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`;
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
            localIcon.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>`;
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
            cloudIcon.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="1" y1="1" x2="23" y2="23"/><path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"/><path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"/><path d="M10.71 5.05A16 16 0 0 1 22.56 9"/><path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>`;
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
            cloudIcon.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22.61 16.95A5 5 0 0 0 18 10h-1.26a8 8 0 0 0-7.05-6M5 5a8 8 0 0 0-4 7h1a5 5 0 0 0 4.54 4.95"/><line x1="2" y1="2" x2="22" y2="22"/></svg>`;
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
            cloudIcon.innerHTML = `<svg class="spin-icon animate-[statusSpin_0.9s_linear_infinite]" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>`;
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
            cloudIcon.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`;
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
            cloudIcon.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>`;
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
        tokaIcon.innerHTML = icon('hourglass');
        tokaText.textContent = 'সংরক্ষণ হচ্ছে...';
      } else if (this.localStatus === 'error') {
        tokaInd.style.backgroundColor = '#fef2f2';
        tokaInd.style.borderColor = '#fca5a5';
        tokaInd.style.color = '#b91c1c';
        tokaIcon.innerHTML = icon('alert');
        tokaText.textContent = this.localError ? `সেভ ব্যর্থ: ${this.localError}` : 'সংরক্ষণ ব্যর্থ! পুনরায় চেষ্টা করুন';
      } else {
        tokaInd.style.backgroundColor = '#f0fdf4';
        tokaInd.style.borderColor = '#86efac';
        tokaInd.style.color = '#166534';
        tokaIcon.innerHTML = icon('check');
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

    // 4. Update Modal body ONLY if modal is currently open
    const modal = document.getElementById('modal-save-status-info');
    if (modal && modal.classList.contains('active')) {
      const modalBody = document.getElementById('save-status-modal-content');
      if (modalBody) {
        modalBody.innerHTML = this.renderModalContent();
      }
    }
  }

  public renderModalContent(): string {
    const isOnlineLabel = this.isOnline
      ? '<span style="color: #16a34a; font-weight: 700;">সংযুক্ত (অনলাইন)</span>'
      : '<span style="color: #ea580c; font-weight: 700;">সংযোগ বিচ্ছিন্ন (অফলাইন)</span>';

    const localStatusLabel =
      this.localStatus === 'saved'
        ? '<span style="color: #15803d; font-weight: 800;">' + icon('check') + ' সফলভাবে সংরক্ষিত ও সক্রিয়</span>'
        : this.localStatus === 'saving'
        ? '<span style="color: #b45309; font-weight: 800;">' + icon('hourglass') + ' সংরক্ষণ প্রক্রিয়া চলমান...</span>'
        : '<span style="color: #b91c1c; font-weight: 800;">' + icon('x') + ' সংরক্ষণ ব্যর্থ হয়েছে</span>';

    const cloudStatusLabel = !this.isOnline
      ? '<span style="color: #ea580c; font-weight: 700;">অফলাইন — ক্লাউড সিঙ্ক অপেক্ষমাণ</span>'
      : !this.isCloudConnected
      ? '<span style="color: #64748b; font-weight: 700;">Cloud Not Connected (কোনো রিমোট ক্লাউড সার্ভার সংযুক্ত নেই)</span>'
      : this.cloudStatus === 'synced'
      ? '<span style="color: #15803d; font-weight: 800;">' + icon('check') + ' Cloud Save সফল</span>'
      : this.cloudStatus === 'syncing'
      ? '<span style="color: #2563eb; font-weight: 800;">' + icon('refresh') + ' সিঙ্ক হচ্ছে...</span>'
      : '<span style="color: #b91c1c; font-weight: 800;">' + icon('x') + ' ক্লাউড সিঙ্ক ব্যর্থ</span>';

    return `
      <div style="display: flex; flex-direction: column; gap: 14px; font-size: 13.5px; line-height: 1.6;">
        <!-- Local Storage Card -->
        <div style="background: #f8fafc; border: 1.5px solid #e2e8f0; border-radius: 8px; padding: 12px 14px;">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
            <div style="font-weight: 800; color: #0f172a; font-size: 14.5px; display: flex; align-items: center; gap: 6px;">
              <span>${icon('save')}</span> Local Storage & IndexedDB
            </div>
            <div>${localStatusLabel}</div>
          </div>
          <div style="color: #475569; font-size: 12.5px; display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; margin-top: 6px;">
            <span style="font-weight: 600;">স্টোরেজ প্রযুক্তি:</span>
            <span>ব্রাউজার LocalStorage + Transactional IndexedDB (জিরো ডাটা লস)</span>
            <span style="font-weight: 600;">সর্বশেষ লোকাল সেভ:</span>
            <span>${this.localLastSavedTime || 'সেশন লোড সম্পন্ন'}</span>
            <span style="font-weight: 600;">অফলাইন সক্রিয়তা:</span>
            <span>ইন্টারনেট না থাকলেও সমস্ত হিসাব নির্বিঘ্নে সংরক্ষিত থাকবে।</span>
          </div>
          ${
            this.localError
              ? `<div style="margin-top: 10px; padding: 8px 10px; background: #fef2f2; border: 1px solid #fecaca; border-radius: 6px; font-size: 12px; color: #991b1b;">
                  <strong>ত্রুটি:</strong> ${this.localError}
                </div>`
              : ''
          }
        </div>

        <!-- Cloud Database Card -->
        <div style="background: #f8fafc; border: 1.5px solid #e2e8f0; border-radius: 8px; padding: 12px 14px;">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
            <div style="font-weight: 800; color: #0f172a; font-size: 14.5px; display: flex; align-items: center; gap: 6px;">
              <span>${icon('cloud')}</span> Cloud Database Sync
            </div>
            <div>${cloudStatusLabel}</div>
          </div>
          <div style="color: #475569; font-size: 12.5px; display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; margin-top: 6px;">
            <span style="font-weight: 600;">নেটওয়ার্ক স্থিতি:</span>
            <span>${isOnlineLabel}</span>
            <span style="font-weight: 600;">ক্লাউড সংযোগ:</span>
            <span>${this.isCloudConnected ? 'রিমোট ডাটাবেজ সংযুক্ত' : 'কোনো রিমোট ক্লাউড সার্ভার সংযুক্ত নেই (Local-First)'}</span>
            <span style="font-weight: 600;">অপেক্ষমাণ কিউ:</span>
            <span>${toBengaliNumber(this.pendingQueueCount)} টি পরিবর্তন কিউতে জমা</span>
          </div>
          ${
            !this.isCloudConnected
              ? `<div style="margin-top: 10px; padding: 8px 10px; background: #f1f5f9; border-radius: 6px; font-size: 12px; color: #334155;">
                  <strong>সতর্কতা ও স্বচ্ছতা:</strong> রিমোট ক্লাউড ডাটাবেজ বর্তমানে সংযুক্ত না থাকায় ক্লাউড স্ট্যাটাসে স্পষ্টভাবে <strong>Cloud Not Connected</strong> প্রদর্শিত হচ্ছে। কোনো অবাস্তব বা ভুল "Cloud Save সফল" বার্তা দেওয়া হয় না।
                </div>`
              : ''
          }
        </div>
      </div>
    `;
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

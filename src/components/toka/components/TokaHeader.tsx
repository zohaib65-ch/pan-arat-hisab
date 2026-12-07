'use client';

import { callGlobal } from '../../../lib/globalActions';
import { TokaAutosaveIcon } from '@/src/services/storage/saveStatusIcons';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { openCustomerCashMemoModal } from '../customerCashMemoManager';
import { useTokaHeaderPermissions } from '../data/useTokaData';
import { openAddKachiModal } from '../tokaManager';

const ROLE_OPTIONS = [
  { value: 'super_admin', label: 'সুপার অ্যাডমিন' },
  { value: 'moderator', label: 'মডারেটর' },
  { value: 'employee', label: 'স্টাফ / কর্মচারী' },
];

const STAFF_OPTIONS = [
  { value: 'মননা', label: 'মননা' },
  { value: 'হাসান', label: 'হাসান' },
  { value: 'সুমন', label: 'সুমন' },
  { value: 'আরিফ', label: 'আরিফ' },
  { value: 'কবির', label: 'কবির' },
  { value: 'ফারুক', label: 'ফারুক' },
  { value: 'আলমগীর', label: 'আলমগীর' },
  { value: 'সোহেল', label: 'সোহেল' },
  { value: 'রাজু', label: 'রাজু' },
  { value: 'খোকন', label: 'খোকন' },
  { value: 'বাবুল', label: 'বাবুল' },
  { value: 'সাইফুল', label: 'সাইফুল' },
  { value: 'জসিম', label: 'জসিম' },
  { value: 'শাহীন', label: 'শাহীন' },
  { value: 'কামাল', label: 'কামাল' },
  { value: 'রশিদ', label: 'রশিদ' },
  { value: 'তারেক', label: 'তারেক' },
  { value: 'মিলন', label: 'মিলন' },
  { value: 'ইকবাল', label: 'ইকবাল' },
  { value: 'বশির', label: 'বশির' },
  { value: 'অন্যান্য', label: 'অন্যান্য...' },
];

/** Toka page header: title, role/staff selectors (handled by other modules), date, memo + new-kachi buttons. */
export function TokaHeader() {
  const perms = useTokaHeaderPermissions();
  return (
    <header className="section-header py-3 px-4 gap-3 flex flex-col mb-3.5 bg-[#ffffff] [border:1px_solid_#e2e8f0] [&&]:rounded-lg [box-shadow:0_1px_3px_rgba(0,0,0,0.03)] sm:flex-row sm:justify-between sm:items-center" id="toka-header">
      <div className="section-title-wrap">
        <h2
          className="section-title m-0 text-[18px] sm:text-[24px] font-bold sm:font-extrabold text-[#0f172a] text-[20px] font-extrabold text-[#0f172a] not-print:[#view-toka_&]:text-[24px]! not-print:[#view-toka_&]:font-extrabold! not-print:[#view-toka_&]:leading-tight not-print:max-md:[#view-toka_&]:text-[22px]!"
          id="toka-title"
        >
          দৈনিক টোকা এন্ট্রি
        </h2>
        <div className="toka-header-meta flex items-center gap-2 mt-1.5 flex-wrap">
          <div className="role-selector-wrap py-1 px-2 gap-1.5 inline-flex items-center bg-[#ffffff] [border:1px_solid_#cbd5e1] [&&]:rounded-lg text-[13px] text-[#475569] print:hidden! not-print:[#view-toka_&]:py-1.5! not-print:[#view-toka_&]:px-3! not-print:[#view-toka_&]:gap-1.75! not-print:[#view-toka_&]:text-[15px]!" title="ব্যবহারকারীর ভূমিকা নির্বাচন">
            <span>ইউজার:</span>
            <select
              id="user-role-select"
              className="role-select py-0.5 px-1 [font-family:inherit] text-[13px] font-semibold text-[#0f172a] bg-transparent [border:none] [outline:none] cursor-pointer not-print:[#view-toka_&]:py-0.75! not-print:[#view-toka_&]:px-1.5! not-print:[#view-toka_&]:text-[15.5px]! not-print:[#view-toka_&]:font-bold! not-print:[#view-toka_&_option]:py-1.5! not-print:[#view-toka_&_option]:px-2.5! not-print:[#view-toka_&_option]:text-[15.5px]! not-print:[#view-toka_&_option]:font-semibold!"
              onChange={(e) => callGlobal('handleRoleChange', e.currentTarget.value)}
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          <div className="staff-account-selector-wrap py-1 px-2 gap-1.5 inline-flex items-center bg-[#f0fdf4] [border:1.5px_solid_#86efac] [&&]:rounded-lg text-[13px] text-[#166534] not-print:[#view-toka_&]:py-1.5! not-print:[#view-toka_&]:px-3! not-print:[#view-toka_&]:gap-1.75! not-print:[#view-toka_&]:text-[15px]!" id="staff-account-selector-wrap" title="টোকা লেখক / স্টাফ আইডি">
            <span className="font-bold text-[#166534]">লেখক:</span>
            <select
              id="staff-account-select"
              className="role-select py-0.5 px-1 [font-family:inherit] text-[13px] font-semibold text-[#0f172a] bg-transparent [border:none] [outline:none] cursor-pointer not-print:[#view-toka_&]:py-0.75! not-print:[#view-toka_&]:px-1.5! not-print:[#view-toka_&]:text-[15.5px]! not-print:[#view-toka_&]:font-bold! not-print:[#view-toka_&_option]:py-1.5! not-print:[#view-toka_&_option]:px-2.5! not-print:[#view-toka_&_option]:text-[15.5px]! not-print:[#view-toka_&_option]:font-semibold!"
              onChange={(e) => callGlobal('handleStaffNameChange', e.currentTarget.value)}
            >
              {STAFF_OPTIONS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <Input
              unstyled
              type="text"
              id="custom-staff-name-input"
              className="input-text hidden w-[132px] h-[34px] text-[14.5px] px-2 py-0.5 py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10! not-print:[#view-toka_&&&]:py-0.75! not-print:[#view-toka_&&&]:px-2! not-print:[#view-toka_&]:w-33! not-print:[#view-toka_&&&]:h-8.5! not-print:[#view-toka_&&&]:min-h-8.5! not-print:[#view-toka_&&&]:max-h-8.5! not-print:[#view-toka_&&&]:text-[14.5px]!"
              placeholder="স্টাফের নাম লিখুন"
              onInput={(e) => callGlobal('handleCustomStaffNameChange', e.currentTarget.value)}
            />
          </div>

          <div
            id="nav-network-status" suppressHydrationWarning
            className="network-badge inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold sm:font-bold px-2.5 sm:px-3 py-1 rounded-md bg-[#f0fdf4] border-[1.5px] border-[#86efac] text-[#166534] not-print:[#view-toka_&]:py-1.5! not-print:[#view-toka_&]:px-3! not-print:[#view-toka_&]:text-[14px]!"
            title="ডিভাইস সংযোগ স্থিতি"
          >
            <span id="nav-network-dot" suppressHydrationWarning className="w-2 h-2 rounded-full bg-[#16a34a] inline-block" />
            <span id="nav-network-text" suppressHydrationWarning>অনলাইন</span>
          </div>
        </div>
      </div>

      <div className="section-actions gap-2.5 flex flex-wrap items-center">
        <div id="toka-autosave-indicator" suppressHydrationWarning style={{ display: 'none' }} title="প্রতিটি পরিবর্তন সঙ্গে সঙ্গে লোকাল IndexedDB-তে সংরক্ষিত হচ্ছে">
          <span id="toka-autosave-icon" className="text-[#15803d] shrink-0">
            <TokaAutosaveIcon />
          </span>
          <span id="toka-autosave-text" suppressHydrationWarning>অটো-সেভ সক্রিয় (IndexedDB)</span>
        </div>
        <div className="date-badge py-1.75 px-3 gap-1.5 inline-flex items-center bg-[#f0fdf4] [border:1px_solid_#bbf7d0] [&&]:rounded-md text-[13.5px] font-semibold text-[#166534] not-print:[#view-toka_&]:py-2! not-print:[#view-toka_&]:px-3.5! not-print:[#view-toka_&]:text-[15px]! not-print:[#view-toka_&]:font-bold!" id="current-date-badge">
          <span id="date-text" suppressHydrationWarning>তারিখ লোড হচ্ছে...</span>
        </div>
        <Button
          variant="unstyled"
          size="none"
          className="btn btn-secondary inline-flex items-center gap-1.5 font-semibold sm:font-bold bg-[#f0fdf4] border-[1.5px] border-[#86efac] text-[#166534] text-xs sm:text-sm py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8] not-print:[#view-toka_&]:py-2! not-print:[#view-toka_&]:px-4! not-print:[#view-toka_&]:text-[15px]! not-print:[#view-toka_&]:font-bold! not-print:[#view-toka_&]:min-h-10!"
          id="btn-customer-cash-memo"
          onClick={openCustomerCashMemoModal}
          style={perms && !perms.canPrintDag ? { display: 'none' } : undefined}
          title="পার্টি ভিত্তিক আজকের পানের দাগ সমষ্টি ক্যাশ মেমো প্রিন্ট করুন"
        >
          পানের দাগ সমষ্টি
        </Button>
        <Button
          variant="unstyled"
          size="none"
          className="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d] not-print:[#view-toka_&]:py-2! not-print:[#view-toka_&]:px-4! not-print:[#view-toka_&]:text-[15px]! not-print:[#view-toka_&]:font-bold! not-print:[#view-toka_&]:min-h-10! leading-[calc(1/0.75)] sm:leading-[calc(1.25/0.875)]"
          id="btn-add-kachi"
          onClick={openAddKachiModal}
          style={perms && !perms.canCreateKachi ? { display: 'none' } : undefined}
        >
          + নতুন কাঁচি
        </Button>
      </div>
    </header>
  );
}

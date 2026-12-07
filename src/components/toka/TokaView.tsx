'use client';

import { Calendar, ChartColumn, ClipboardList, FileText, Ruler, Save } from 'lucide-react';
import { callGlobal } from '../../lib/globalActions';
import { Button } from '../ui/button';
import { Input } from '../ui/input';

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

const TOKA_DATE_FILTERS = [
  { id: 'toka-filter-btn-all', label: 'সব কাঁচি', action: 'setTokaDateFilterMode', arg: 'all', defaultActive: true },
  { id: 'toka-filter-btn-today', label: 'আজকের কাঁচি', action: 'setTokaDateFilterMode', arg: 'today' },
  { id: 'toka-filter-btn-mystaff', label: 'আমার কাঁচি', action: 'toggleTokaMyStaffFilter' },
  { id: 'toka-filter-btn-custom', label: 'নির্দিষ্ট তারিখ', action: 'setTokaDateFilterMode', arg: 'custom' },
];

const TOKA_LAYOUT_MODES = [
  { id: 'toka-layout-btn-default', mode: 'default', label: 'ডিফল্ট', defaultActive: true },
  { id: 'toka-layout-btn-vertical', mode: 'vertical', label: 'Vertically Full' },
  { id: 'toka-layout-btn-horizontal', mode: 'horizontal', label: 'Horizontally Full' },
];

const TOKA_SUMMARY_ITEMS = [
  { itemId: 'summary-item-kachis', label: 'মোট কাঁচি', valueId: 'total-kachi-count', defaultVal: '০' },
  { itemId: 'summary-item-rows', label: 'মোট টোকা এন্ট্রি', valueId: 'total-row-count', defaultVal: '০' },
  { itemId: 'summary-item-qty', label: 'মোট বিরা', valueId: 'total-qty-count', defaultVal: '০' },
  { itemId: 'summary-item-grand-total', label: 'সর্বমোট টাকা', valueId: 'grand-total-amount', defaultVal: '৳ ০.০০', isGrandTotal: true },
];

export function TokaView() {
  return (
    <div className="toka-view active hidden! [&.active]:block! print:[&&&]:hidden! print:[body.is-printing-kotiyan_&&&]:hidden! print:[body.is-printing-kotiyan-summary_&&&]:hidden! print:[body.is-printing-chalan_&&&&]:hidden! print:[body.is-printing-pos-memo_&&&&&]:hidden!" id="view-toka">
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
              id="nav-network-status"
              className="network-badge inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold sm:font-bold px-2.5 sm:px-3 py-1 rounded-md bg-[#f0fdf4] border-[1.5px] border-[#86efac] text-[#166534] not-print:[#view-toka_&]:py-1.5! not-print:[#view-toka_&]:px-3! not-print:[#view-toka_&]:text-[14px]!"
              title="ডিভাইস সংযোগ স্থিতি"
            >
              <span id="nav-network-dot" className="w-2 h-2 rounded-full bg-[#16a34a] inline-block" />
              <span id="nav-network-text">অনলাইন</span>
            </div>
          </div>
        </div>

        <div className="section-actions gap-2.5 flex flex-wrap items-center">
          <div id="toka-autosave-indicator" style={{ display: 'none' }} title="প্রতিটি পরিবর্তন সঙ্গে সঙ্গে লোকাল IndexedDB-তে সংরক্ষিত হচ্ছে">
            <span id="toka-autosave-icon" className="text-[#15803d] shrink-0"><Save size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /></span>
            <span id="toka-autosave-text">অটো-সেভ সক্রিয় (IndexedDB)</span>
          </div>
          <div className="date-badge py-1.75 px-3 gap-1.5 inline-flex items-center bg-[#f0fdf4] [border:1px_solid_#bbf7d0] [&&]:rounded-md text-[13.5px] font-semibold text-[#166534] not-print:[#view-toka_&]:py-2! not-print:[#view-toka_&]:px-3.5! not-print:[#view-toka_&]:text-[15px]! not-print:[#view-toka_&]:font-bold!" id="current-date-badge">
            <span id="date-text">তারিখ লোড হচ্ছে...</span>
          </div>
          <Button
            variant="unstyled"
            size="none"
            className="btn btn-secondary inline-flex items-center gap-1.5 font-semibold sm:font-bold bg-[#f0fdf4] border-[1.5px] border-[#86efac] text-[#166534] text-xs sm:text-sm py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8] not-print:[#view-toka_&]:py-2! not-print:[#view-toka_&]:px-4! not-print:[#view-toka_&]:text-[15px]! not-print:[#view-toka_&]:font-bold! not-print:[#view-toka_&]:min-h-10!"
            id="btn-customer-cash-memo"
            onClick={() => callGlobal('openCustomerCashMemoModal')}
            title="পার্টি ভিত্তিক আজকের পানের দাগ সমষ্টি ক্যাশ মেমো প্রিন্ট করুন"
          >
            পানের দাগ সমষ্টি
          </Button>
          <Button
            variant="unstyled"
            size="none"
            className="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d] not-print:[#view-toka_&]:py-2! not-print:[#view-toka_&]:px-4! not-print:[#view-toka_&]:text-[15px]! not-print:[#view-toka_&]:font-bold! not-print:[#view-toka_&]:min-h-10! leading-[calc(1/0.75)] sm:leading-[calc(1.25/0.875)]"
            id="btn-add-kachi"
            onClick={() => callGlobal('openAddKachiModal')}
          >
            + নতুন কাঁচি
          </Button>
        </div>
      </header>

      <div className="toka-filter-bar no-print flex items-center justify-between gap-2.5 bg-white border-[1.5px] border-[#dcfce7] rounded-lg px-3 sm:px-4 py-2.5 mb-3.5 flex-wrap not-print:[#view-toka_&]:py-2.5! not-print:[#view-toka_&]:px-4! print:hidden!">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="toka-filter-label text-[13.5px] sm:text-[15px] font-bold sm:font-extrabold text-[#166534] not-print:[#view-toka_&]:text-[15px]! not-print:[#view-toka_&]:font-extrabold! not-print:[#view-toka_&]:text-[#166534]">
            <Calendar size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /> কাঁচি ফিল্টার:
          </span>
          <div className="inline-flex border-[1.5px] border-[#16a34a] rounded-md overflow-hidden bg-white flex-wrap">
            {TOKA_DATE_FILTERS.map((f) => (
              <Button
                key={f.id}
                variant="unstyled"
                size="none"
                id={f.id}
                className="btn-date-filter border-none px-2.5 sm:px-3.5 py-1.5 text-xs sm:text-[14.5px] font-semibold sm:font-bold cursor-pointer not-print:[#view-toka_&]:py-1.5! not-print:[#view-toka_&]:px-3.5! not-print:[#view-toka_&]:text-[14.5px]! not-print:[#view-toka_&]:font-bold!"
                style={
                  f.defaultActive
                    ? { background: '#15803d', color: '#ffffff' }
                    : { background: 'transparent', color: '#166534' }
                }
                onClick={() => (f.arg ? callGlobal(f.action, f.arg) : callGlobal(f.action))}
              >
                {f.label}
              </Button>
            ))}
          </div>

          <div id="toka-custom-date-wrap" className="hidden items-center gap-1.5">
            <Input
              unstyled
              type="text"
              id="toka-custom-date-input"
              className="input-text w-[145px] px-2.5 py-1 text-[14px] sm:text-[15px] font-bold py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10! not-print:[#view-toka_&&&]:py-1! not-print:[#view-toka_&&&]:px-2.5! not-print:[#view-toka_&]:w-36.25! not-print:[#view-toka_&&&]:h-9! not-print:[#view-toka_&&&]:min-h-9! not-print:[#view-toka_&&&]:max-h-9! not-print:[#view-toka_&&&]:text-[15px]! not-print:[#view-toka_&]:font-bold!"
              placeholder="DD/MM/YYYY"
              onChange={(e) => callGlobal('applyTokaCustomDateFilter', e.currentTarget.value)}
            />
            <Button
              variant="unstyled"
              size="none"
              className="btn btn-secondary btn-sm toka-custom-filter-apply-btn px-3 py-1.5 text-xs sm:text-sm font-bold py-1 px-2 gap-1.5 inline-flex items-center justify-center text-[12px] font-semibold [&&]:rounded-sm cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-7 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8] not-print:[#view-toka_&]:py-1.5! not-print:[#view-toka_&]:px-3! not-print:[#view-toka_&]:text-[14px]! not-print:[#view-toka_&]:font-bold! not-print:[#view-toka_&]:min-h-9!"
              onClick={() => callGlobal('applyTokaCustomDateFilter')}
            >
              ফিল্টার
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="toka-layout-bar flex items-center gap-1.5 flex-wrap">
            <span className="toka-filter-label text-xs sm:text-sm font-bold sm:font-extrabold text-[#166534] not-print:[#view-toka_&]:text-[15px]! not-print:[#view-toka_&]:font-extrabold! not-print:[#view-toka_&]:text-[#166534]">
              <Ruler size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /> কাঁচি ভিউ:
            </span>
            <div className="toka-layout-segmented inline-flex items-center [border:1.5px_solid_#cbd5e1] [&&]:rounded-[7px] overflow-hidden bg-[#ffffff] not-print:max-md:[#view-toka_&]:w-full not-print:max-md:[#view-toka_&]:flex" role="group" aria-label="কাঁচি লেআউট নির্বাচন">
              {TOKA_LAYOUT_MODES.map((m) => (
                <Button
                  key={m.id}
                  variant="unstyled"
                  size="none"
                  id={m.id}
                  className={`btn-toka-layout ${m.defaultActive ? 'active' : ''} py-1.5 px-3 [border:none] bg-transparent text-[#334155] text-[13.5px] font-bold [font-family:inherit] cursor-pointer whitespace-nowrap [transition:background-color_0.15s_ease,color_0.15s_ease] hover:bg-[#f0fdf4] hover:text-[#14532d] [&.active]:bg-[#15803d] [&.active]:text-[#ffffff] [&.active]:font-extrabold not-print:max-md:[#view-toka_&]:py-1.75 not-print:max-md:[#view-toka_&]:px-1.5 not-print:max-md:[#view-toka_&]:flex-[1_1_0] not-print:max-md:[#view-toka_&]:text-[12.5px] not-print:max-md:[#view-toka_&]:text-center`}
                  onClick={() => callGlobal('setGlobalTokaLayoutMode', m.mode)}
                >
                  {m.label}
                </Button>
              ))}
            </div>
          </div>
          <div
            id="toka-filter-indicator"
            className="text-xs sm:text-sm font-semibold sm:font-bold text-[#15803d] bg-[#f0fdf4] border border-[#86efac] px-3 py-1 rounded not-print:[#view-toka_&]:py-1.25! not-print:[#view-toka_&]:px-3! not-print:[#view-toka_&]:text-[14px]! not-print:[#view-toka_&]:font-bold!"
          >
            প্রদর্শন: সব কাঁচি
          </div>
        </div>
      </div>

      <main className="kachi-list gap-4 grid grid-cols-[1fr] mb-6 [align-items:start] md:gap-4 md:grid-cols-2" id="kachi-list" />

      <section className="summary-card py-4 px-5 bg-[#f0fdf4] [border:1.5px_solid_#bbf7d0] [&&]:rounded-lg mb-6 [box-shadow:0_1px_3px_rgba(20,83,45,0.04)] print:hidden! not-print:[#view-toka_&]:py-4.5 not-print:[#view-toka_&]:px-5.5" id="grand-summary-card">
        <div className="summary-grid gap-4 grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))]">
          {TOKA_SUMMARY_ITEMS.map((item) => (
            <div key={item.itemId} className="summary-item [.kachi-total-summary-line_&]:gap-1.25 [.kachi-total-summary-line_&]:inline-flex [.kachi-total-summary-line_&]:items-center gap-1 flex flex-col" id={item.itemId}>
              <span className="summary-label text-[13px] text-[#166534] font-semibold not-print:[#view-toka_#grand-summary-card_&]:text-[15.5px] not-print:[#view-toka_#grand-summary-card_&]:font-bold">{item.label}</span>
              <span
                className={`summary-value ${item.isGrandTotal ? 'grand-total text-xl sm:text-[26px]' : 'text-lg sm:text-[22px]'} text-[20px] font-bold text-[#0f172a] [&.grand-total]:text-[#14532d] [&.grand-total]:text-[24px] [&.grand-total]:font-extrabold not-print:[#view-toka_#grand-summary-card_&]:text-[24px] not-print:[#view-toka_#grand-summary-card_&]:font-extrabold not-print:[#view-toka_#grand-summary-card_&.grand-total]:text-[29px] not-print:[#view-toka_#grand-summary-card_&.grand-total]:font-black not-print:max-md:[#view-toka_#grand-summary-card_&]:text-[22px] not-print:max-md:[#view-toka_#grand-summary-card_&.grand-total]:text-[26px]`}
                id={item.valueId}
              >
                {item.defaultVal}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="end-of-day-section py-5 px-5.5 bg-[#ffffff] [border:1px_solid_#cbd5e1] [&&]:rounded-lg mb-7 [box-shadow:0_1px_3px_rgba(0,0,0,0.04)] print:hidden!" id="end-of-day-actions">
        <div className="eod-header mb-4">
          <span className="eod-badge py-0.5 px-2 inline-block text-[11.5px] font-bold text-[#0369a1] bg-[#f0f9ff] [border:1px_solid_#bae6fd] [&&]:rounded-sm mb-1.5 print:hidden! not-print:[#view-toka_#end-of-day-actions_&]:py-0.75 not-print:[#view-toka_#end-of-day-actions_&]:px-2.5 not-print:[#view-toka_#end-of-day-actions_&]:text-[13px]">দিনের সমাপ্তি</span>
          <h3 className="eod-title text-[18px] font-bold text-[#0f172a] mb-1 not-print:[#view-toka_#end-of-day-actions_&]:text-[20px] not-print:[#view-toka_#end-of-day-actions_&]:font-extrabold">হিসাব ক্লোজিং ও খতিয়ান প্রস্তুত</h3>
          <p className="eod-subtitle text-[13.5px] text-[#64748b] not-print:[#view-toka_#end-of-day-actions_&]:text-[15px]">সকল কাঁচির টোকা এন্ট্রি সম্পন্ন হলে খতিয়ান ও চালান প্রস্তুত করুন</p>
        </div>
        <div className="eod-actions-grid gap-3.5 grid grid-cols-[1fr] md:gap-4 md:grid-cols-[repeat(auto-fit,minmax(260px,1fr))]">
          <div className="eod-action-card py-4 px-4.5 gap-3.5 bg-[#f8fafc] [border:1px_solid_#e2e8f0] [&&]:rounded-lg flex flex-col justify-between [transition:background-color_0.15s_ease,border-color_0.15s_ease,box-shadow_0.15s_ease] hover:border-[#cbd5e1] hover:bg-[#ffffff] hover:[box-shadow:0_4px_10px_rgba(0,0,0,0.05)]" id="eod-kotiyan-card">
            <div className="eod-card-info gap-3 flex items-start">
              <div className="eod-card-icon text-[24px] leading-none bg-[#ffffff] [border:1px_solid_#e2e8f0] [&&]:rounded-lg w-11 h-11 flex items-center justify-center shrink-0"><ClipboardList size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /></div>
              <div>
                <div className="eod-card-name text-[15px] font-bold text-[#0f172a] mb-0.75 not-print:[#view-toka_#end-of-day-actions_&]:text-[17px] not-print:[#view-toka_#end-of-day-actions_&]:font-extrabold">দৈনিক খতিয়ান (একত্রিত লেজার)</div>
                <div className="eod-card-desc text-[12.5px] text-[#64748b] leading-[1.4] not-print:[#view-toka_#end-of-day-actions_&]:text-[14px]">সব কাঁচি একত্র করে পার্টি ভিত্তিক সমন্বিত বিক্রয় লেজার</div>
              </div>
            </div>
            <div className="eod-btn-wrap" id="kotiyan-btn-wrap" />
          </div>

          <div className="eod-action-card py-4 px-4.5 gap-3.5 bg-[#f8fafc] [border:1px_solid_#e2e8f0] [&&]:rounded-lg flex flex-col justify-between [transition:background-color_0.15s_ease,border-color_0.15s_ease,box-shadow_0.15s_ease] hover:border-[#cbd5e1] hover:bg-[#ffffff] hover:[box-shadow:0_4px_10px_rgba(0,0,0,0.05)]" id="eod-paikar-summary-card">
            <div className="eod-card-info gap-3 flex items-start">
              <div className="eod-card-icon text-[24px] leading-none bg-[#ffffff] [border:1px_solid_#e2e8f0] [&&]:rounded-lg w-11 h-11 flex items-center justify-center shrink-0"><ChartColumn size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /></div>
              <div>
                <div className="eod-card-name text-[15px] font-bold text-[#0f172a] mb-0.75 not-print:[#view-toka_#end-of-day-actions_&]:text-[17px] not-print:[#view-toka_#end-of-day-actions_&]:font-extrabold">পাইকারভিত্তিক মোট টাকার হিসাব</div>
                <div className="eod-card-desc text-[12.5px] text-[#64748b] leading-[1.4] not-print:[#view-toka_#end-of-day-actions_&]:text-[14px]">মূল পাইকার লিস্টের Serial অনুযায়ী প্রতিটি পাইকারের মোট টাকার তালিকা প্রিন্ট</div>
              </div>
            </div>
            <div className="eod-btn-wrap flex gap-2 flex-wrap" id="toka-paikar-summary-btn-wrap">
              <Button
                variant="unstyled"
                size="none"
                id="btn-toka-summary-a3"
                className="btn btn-primary eod-btn flex-1 min-w-[120px] bg-[#15803d] border-[#14532d] py-2.5 px-4 gap-1.5 inline-flex items-center justify-center text-[14px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-10.5 bg-[#166534] text-[#ffffff] w-full [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d] not-print:[#view-toka_#end-of-day-actions_&]:text-[15.5px] not-print:[#view-toka_#end-of-day-actions_&]:font-bold not-print:[#view-toka_#end-of-day-actions_&]:min-h-11.5"
                onClick={(e) => callGlobal('handlePaikarTotalSummaryPrint', e.nativeEvent, 'A3', 'toka')}
              >
                A3 প্রিন্ট (৩ কলাম)
              </Button>
              <Button
                variant="unstyled"
                size="none"
                id="btn-toka-summary-a4"
                className="btn btn-secondary eod-btn flex-1 min-w-[120px] bg-[#f0fdf4] text-[#14532d] border-[#16a34a] py-2.5 px-4 gap-1.5 inline-flex items-center justify-center text-[14px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-10.5 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] w-full [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8] not-print:[#view-toka_#end-of-day-actions_&]:text-[15.5px] not-print:[#view-toka_#end-of-day-actions_&]:font-bold not-print:[#view-toka_#end-of-day-actions_&]:min-h-11.5"
                onClick={(e) => callGlobal('handlePaikarTotalSummaryPrint', e.nativeEvent, 'A4', 'toka')}
              >
                A4 প্রিন্ট (২ কলাম)
              </Button>
            </div>
          </div>

          <div className="eod-action-card py-4 px-4.5 gap-3.5 bg-[#f8fafc] [border:1px_solid_#e2e8f0] [&&]:rounded-lg flex flex-col justify-between [transition:background-color_0.15s_ease,border-color_0.15s_ease,box-shadow_0.15s_ease] hover:border-[#cbd5e1] hover:bg-[#ffffff] hover:[box-shadow:0_4px_10px_rgba(0,0,0,0.05)]" id="eod-chalan-card">
            <div className="eod-card-info gap-3 flex items-start">
              <div className="eod-card-icon text-[24px] leading-none bg-[#ffffff] [border:1px_solid_#e2e8f0] [&&]:rounded-lg w-11 h-11 flex items-center justify-center shrink-0"><FileText size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /></div>
              <div>
                <div className="eod-card-name text-[15px] font-bold text-[#0f172a] mb-0.75 not-print:[#view-toka_#end-of-day-actions_&]:text-[17px] not-print:[#view-toka_#end-of-day-actions_&]:font-extrabold">কাঁচি চালান (বিক্রয় চালান)</div>
                <div className="eod-card-desc text-[12.5px] text-[#64748b] leading-[1.4] not-print:[#view-toka_#end-of-day-actions_&]:text-[14px]">নির্দিষ্ট কাঁচি নির্বাচন করে ১২% কমিশন সহ পূর্ণাঙ্গ বিক্রয় চালান</div>
              </div>
            </div>
            <div className="eod-btn-wrap">
              <Button
                variant="unstyled"
                size="none"
                className="btn btn-secondary eod-btn py-2.5 px-4 gap-1.5 inline-flex items-center justify-center text-[14px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-10.5 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] w-full [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8] not-print:[#view-toka_#end-of-day-actions_&]:text-[15.5px] not-print:[#view-toka_#end-of-day-actions_&]:font-bold not-print:[#view-toka_#end-of-day-actions_&]:min-h-11.5"
                onClick={() => callGlobal('openChalanSelectorModal')}
              >
                চালান প্রস্তুত করুন
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className="notes-card py-4.5 px-5 bg-[#ffffff] [border:1px_solid_#e2e8f0] [&&]:rounded-lg mb-7.5 [&_h3]:text-[16px] [&_h3]:font-semibold [&_h3]:text-[#0f172a] [&_h3]:mb-2.5 print:hidden! not-print:[#view-toka_&_h3]:text-[18px] not-print:[#view-toka_&_h3]:font-bold" id="notes-card">
        <h3 id="notes-heading">আজকের জরুরি নোট ও মন্তব্য</h3>
        <textarea
          id="daily-notes-textarea"
          className="notes-textarea py-2.5 px-3 w-full min-h-20 text-[14px] [font-family:inherit] text-[#1e293b] bg-[#ffffff] [border:1px_solid_#cbd5e1] [&&]:rounded-md [outline:none] resize-y [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] focus:border-[#0284c7] focus:[box-shadow:0_0_0_2px_rgba(2,132,199,0.15)] not-print:[#view-toka_#notes-card_&]:text-[16px]"
          placeholder="এখানে আজকের দিনের বিশেষ বিবরণ বা নোট লিখুন..."
        />
      </section>
    </div>
  );
}

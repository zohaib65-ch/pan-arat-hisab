'use client';

import { Calendar, Check } from 'lucide-react';
import { callGlobal } from '../../lib/globalActions';
import { Button } from '../ui/button';
import { Input } from '../ui/input';

const KOTIYAN_PAPER_SIZES: Array<{ id: string; size: 'A4' | 'A3'; label: string; defaultActive?: boolean }> = [
  { id: 'kotiyan-paper-btn-a4', size: 'A4', label: 'সাইজ: A4' },
  { id: 'kotiyan-paper-btn-a3', size: 'A3', label: 'সাইজ: A3', defaultActive: true },
];

const KOTIYAN_SUMMARY_BUTTONS = [
  {
    id: 'btn-print-kotiyan-summary-a3',
    size: 'A3',
    label: 'A3 প্রিন্ট (৩ কলাম)',
    title: 'পাইকারভিত্তিক মোট টাকার হিসাব — A3 পেপারে ৩ কলামে প্রিন্ট করুন',
    primary: true,
  },
  {
    id: 'btn-print-kotiyan-summary',
    size: 'A4',
    label: 'A4 প্রিন্ট (২ কলাম)',
    title: 'পাইকারভিত্তিক মোট টাকার হিসাব — A4 পেপারে ২ কলামে প্রিন্ট করুন',
    primary: false,
  },
];

export function KotiyanView() {
  return (
    <div className="kotiyan-view hidden! [&.active]:block! print:[&:not(.active)]:hidden! print:[body.is-printing-kotiyan_&]:p-0! print:[body.is-printing-kotiyan_&]:m-0! print:[body.is-printing-kotiyan_&&&]:block! print:[body.is-printing-kotiyan_&]:w-full! print:[&.active]:p-0! print:[&.active]:m-0! print:[&&.active]:block! print:[&.active]:w-full! print:[body.is-printing-kotiyan-summary_&]:p-0! print:[body.is-printing-kotiyan-summary_&]:m-0! print:[body.is-printing-kotiyan-summary_&&&]:block! print:[body.is-printing-kotiyan-summary_&]:w-full! print:[body.is-printing-chalan_&&&&]:hidden! print:[body.is-printing-pos-memo_&&&&&]:hidden!" id="view-kotiyan">
      <div className="kotiyan-screen-content print:hidden! print:[body.is-printing-kotiyan_&]:hidden! print:[#view-kotiyan.active_&]:hidden! print:[body.is-printing-kotiyan-summary_&]:hidden!">
        <div className="no-print flex justify-between items-center mb-4 flex-wrap gap-2.5 print:hidden!">
          <Button
            variant="unstyled"
            size="none"
            className="page-back-btn no-print mb-0 py-1.5 px-3 gap-1.5 inline-flex items-center bg-[#f8fafc] [border:1px_solid_#cbd5e1] text-[#334155] text-[13.5px] font-semibold [&&]:rounded-md cursor-pointer [transition:background-color_0.12s_ease,border-color_0.12s_ease,color_0.12s_ease] mb-4 [font-family:inherit] hover:bg-[#ffffff] hover:border-[#0f172a] hover:text-[#0f172a] print:hidden!"
            onClick={() => callGlobal('switchView', 'toka')}
          >
            ← ফিরে যান (টোকা)
          </Button>

          <div className="no-print flex gap-2.5 items-center flex-wrap print:hidden!">
            <div
              id="kotiyan-status-badge-top"
              className="role-badge no-print leading-[calc(1/0.75)] border border-[#fde68a] py-0.5 px-1.5 text-[11px] font-bold rounded-sm bg-[#f1f5f9] text-[#334155] [&.badge-admin]:bg-[#fef3c7] [&.badge-admin]:text-[#92400e] [&.badge-admin]:[border:1px_solid_#fde68a] [&.badge-employee]:bg-[#e0f2fe] [&.badge-employee]:text-[#0369a1] [&.badge-employee]:[border:1px_solid_#bae6fd] print:hidden!"
            >
              চলতি খতিয়ান
            </div>

            <div className="kotiyan-date-filter-bar no-print inline-flex items-center gap-1.5 flex-wrap print:hidden!">
              <Button
                variant="unstyled"
                size="none"
                id="kotiyan-filter-btn-today"
                className="kotiyan-date-btn active border-[1.5px] border-[#16a34a] rounded-md bg-[#15803d] text-white px-2.5 py-1 text-xs font-bold cursor-pointer"
                onClick={() => callGlobal('setKotiyanDateFilter', 'today')}
              >
                আজকের তারিখ
              </Button>
              <div
                id="kotiyan-date-range-wrap"
                className="inline-flex items-center gap-1.5 flex-wrap bg-white border-[1.5px] border-[#16a34a] rounded-md px-2 py-0.5"
              >
                <label
                  htmlFor="kotiyan-from-date-input"
                  className="text-[11.5px] font-bold text-[#166534] whitespace-nowrap"
                >
                  <Calendar size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /> শুরু তারিখ:
                </label>
                <Input
                  unstyled
                  type="date"
                  id="kotiyan-from-date-input"
                  className="input-text w-[134px] px-1 py-0.5 text-[12.5px] font-bold border-none bg-transparent text-[#0f172a] cursor-pointer py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
                  onChange={() => callGlobal('applyKotiyanDateRange')}
                  title="খতিয়ানের শুরু তারিখ নির্বাচন করুন"
                />
                <span className="text-[11.5px] font-bold text-slate-500">–</span>
                <label
                  htmlFor="kotiyan-to-date-input"
                  className="text-[11.5px] font-bold text-[#166534] whitespace-nowrap"
                >
                  শেষ তারিখ:
                </label>
                <Input
                  unstyled
                  type="date"
                  id="kotiyan-to-date-input"
                  className="input-text w-[134px] px-1 py-0.5 text-[12.5px] font-bold border-none bg-transparent text-[#0f172a] cursor-pointer py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!"
                  onChange={() => callGlobal('applyKotiyanDateRange')}
                  title="খতিয়ানের শেষ তারিখ নির্বাচন করুন"
                />
              </div>
            </div>

            <div className="kotiyan-paper-toggle no-print inline-flex items-center bg-white border-[1.5px] border-[#16a34a] rounded-md p-0.5 print:hidden!">
              {KOTIYAN_PAPER_SIZES.map((p) => (
                <Button
                  key={p.id}
                  variant="unstyled"
                  size="none"
                  id={p.id}
                  className={`kotiyan-paper-btn border-none px-3 py-1 rounded text-[12.5px] font-bold cursor-pointer ${p.defaultActive ? 'active' : ''}`}
                  style={
                    p.defaultActive
                      ? { background: '#15803d', color: '#ffffff' }
                      : { background: 'transparent', color: '#166534' }
                  }
                  onClick={() => callGlobal('selectKotiyanPaperSize', p.size)}
                >
                  <span>{p.label}</span>
                </Button>
              ))}
            </div>

            <Button
              variant="unstyled"
              size="none"
              className="btn btn-primary no-print px-4 py-1.5 text-[13px] sm:text-[13.5px] font-bold bg-[#15803d] border-[#14532d] py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]"
              id="btn-print-kotiyan"
              onClick={(e) => callGlobal('handleKotiyanPrint', e.nativeEvent)}
            >
              <span>প্রিন্ট করুন</span>
              <span
                id="kotiyan-print-btn-badge"
                className="bg-white/25 text-white px-1.5 py-0.5 rounded text-xs font-extrabold"
              >
                A3
              </span>
            </Button>

            <div className="kotiyan-summary-print-group no-print inline-flex items-center gap-1 bg-[#f0fdf4] border-[1.5px] border-[#15803d] rounded-md px-1 py-0.5 flex-wrap print:hidden!">
              <span className="text-xs font-bold sm:font-extrabold text-[#14532d] px-1.5 whitespace-nowrap">
                পাইকারভিত্তিক মোট:
              </span>
              {KOTIYAN_SUMMARY_BUTTONS.map((btn) => (
                <Button
                  key={btn.id}
                  variant="unstyled"
                  size="none"
                  className="btn btn-secondary no-print px-2.5 py-1 text-xs rounded py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8] leading-[calc(1/0.75)]"
                  id={btn.id}
                  style={
                    btn.primary
                      ? { backgroundColor: '#15803d', color: '#ffffff', border: '1px solid #14532d' }
                      : { backgroundColor: '#ffffff', color: '#14532d', border: '1px solid #16a34a' }
                  }
                  onClick={(e) => callGlobal('handlePaikarTotalSummaryPrint', e.nativeEvent, btn.size, 'kotiyan')}
                  title={btn.title}
                >
                  <span>{btn.label}</span>
                </Button>
              ))}
            </div>
          </div>
        </div>

        <div className="ledger-paper-card p-6 bg-[#ffffff] [border:1px_solid_#cbd5e1] [&&]:rounded-lg mb-6 [box-shadow:0_1px_4px_rgba(0,0,0,0.05)]">
          <div className="ledger-paper-header items-center mb-4 pb-3.5 gap-3 flex flex-col pb-4 [border-bottom:1px_solid_#e2e8f0] mb-4.5 sm:flex-row sm:justify-between sm:items-center">
            <div>
              <div className="no-print flex items-center gap-2 mb-1 flex-wrap print:hidden!">
                <span className="role-badge badge-admin no-print py-0.5 px-1.5 text-[11px] font-bold rounded-sm bg-[#f1f5f9] text-[#334155] [&.badge-admin]:bg-[#fef3c7] [&.badge-admin]:text-[#92400e] [&.badge-admin]:[border:1px_solid_#fde68a] [&.badge-employee]:bg-[#e0f2fe] [&.badge-employee]:text-[#0369a1] [&.badge-employee]:[border:1px_solid_#bae6fd] print:hidden!" id="kotiyan-role-indicator">
                  সুপার অ্যাডমিন
                </span>
                <span className="eod-badge no-print py-0.5 px-2 inline-block text-[11.5px] font-bold text-[#0369a1] bg-[#f0f9ff] [border:1px_solid_#bae6fd] [&&]:rounded-sm mb-1.5 print:hidden! not-print:[#view-toka_#end-of-day-actions_&]:py-0.75 not-print:[#view-toka_#end-of-day-actions_&]:px-2.5 not-print:[#view-toka_#end-of-day-actions_&]:text-[13px]">একত্রিত লেজার</span>
                <span
                  id="kotiyan-status-tag"
                  className="role-badge no-print border border-[#fde68a] py-0.5 px-1.5 text-[11px] font-bold rounded-sm bg-[#f1f5f9] text-[#334155] [&.badge-admin]:bg-[#fef3c7] [&.badge-admin]:text-[#92400e] [&.badge-admin]:[border:1px_solid_#fde68a] [&.badge-employee]:bg-[#e0f2fe] [&.badge-employee]:text-[#0369a1] [&.badge-employee]:[border:1px_solid_#bae6fd] print:hidden!"
                >
                  চলতি খতিয়ান
                </span>
              </div>
              <div id="kotiyan-arot-banner" className="no-print text-xs sm:text-[13.5px] font-semibold sm:font-bold text-[#15803d] mt-1 print:hidden!">
                বিসমিল্লাহ ও খাজা আজমির পান আড়ত • প্রোঃ হাজী মোহাম্মদ হারুন সওদাগর • প্রতিষ্ঠাতা: আলহাজ্ব নুরুল ইসলাম সওদাগর
              </div>
              <h2 className="ledger-paper-title mt-0.5 leading-[calc(1.75/1.125)] text-[22px] font-bold text-[#0f172a]">
                দৈনিক খতিয়ান (একত্রিত লেজার)
              </h2>
              <div className="text-xs sm:text-[14.5px] text-slate-600 mt-1 font-semibold" id="kotiyan-date-header">
                তারিখ: [Today&apos;s Date]
              </div>
            </div>
            <div id="kotiyan-header-action-wrap" className="no-print text-right print:hidden!" />
          </div>

          <div id="kotiyan-filter-banner" className="no-print print:hidden!" />
          <div id="kotiyan-date-kachis-bar" className="no-print print:hidden!" />
          <div id="kotiyan-customer-grid" className="kotiyan-customer-grid gap-4 grid grid-cols-[1fr] mt-3.5 mb-6 [align-items:start] md:gap-4 md:grid-cols-3" />

          <div className="kotiyan-bottom-summary py-3.5 px-5 gap-4 bg-[#f8fafc] [border:1px_solid_#e2e8f0] [&&]:rounded-lg flex flex-wrap justify-between items-center">
            <div className="flex items-center gap-2.5">
              <span className="text-sm sm:text-base font-bold text-[#0f172a]">সর্বমোট আদায়যোগ্য:</span>
              <strong id="kotiyan-grand-total-display" className="text-[#059669] text-lg sm:text-[22px] font-bold sm:font-extrabold">
                ৳ ০.০০
              </strong>
            </div>
          </div>

          <div
            id="kotiyan-finalized-banner"
            className="no-print hidden mt-5 bg-[#f0fdf4] border border-[#86efac] rounded-lg px-4 py-4 text-[#166534] print:hidden!"
          >
            <div className="flex items-center gap-2.5">
              <span className="text-xl sm:text-[22px]"><Check size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /></span>
              <div>
                <strong className="text-sm sm:text-[15px]">দৈনিক খতিয়ান চূড়ান্ত হয়েছে!</strong>
                <p className="text-xs sm:text-[13px] mt-0.5 text-[#15803d]">
                  আজকের হিসাব ক্লোজিং সম্পন্ন হয়েছে।
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="kotiyan-print-container print-only hidden! print:[body.is-printing-kotiyan_&]:my-0! print:[body.is-printing-kotiyan_&]:mx-auto! print:[body.is-printing-kotiyan_&]:block! print:[body.is-printing-kotiyan_&]:w-full! print:[body.is-printing-kotiyan_&]:max-w-[287mm]! print:[#view-kotiyan.active:not(.printing-summary-mode)_&]:my-0! print:[#view-kotiyan.active:not(.printing-summary-mode)_&]:mx-auto! print:[#view-kotiyan.active:not(.printing-summary-mode)_&]:block! print:[#view-kotiyan.active:not(.printing-summary-mode)_&]:w-full! print:[#view-kotiyan.active:not(.printing-summary-mode)_&]:max-w-[287mm]! print:[body.is-printing-kotiyan_&.paper-a4]:max-w-[200mm]! print:[#view-kotiyan.active_&&.paper-a4]:max-w-[200mm]! print:[body.is-printing-pos-memo_&]:hidden! print:block! print:[body.is-printing-kotiyan-summary_&&]:hidden! print:[#view-kotiyan.active.printing-summary-mode_&&]:hidden!" id="kotiyan-print-container" />
      <div className="kotiyan-summary-print-container print-only hidden! print:block! print:[body.is-printing-kotiyan_&]:hidden! print:[body.is-printing-kotiyan-summary_&]:my-0! print:[body.is-printing-kotiyan-summary_&]:mx-auto! print:[body.is-printing-kotiyan-summary_&]:block! print:[body.is-printing-kotiyan-summary_&]:w-full! print:[body.is-printing-kotiyan-summary_&]:max-w-[194mm]! print:[body.is-printing-kotiyan-summary_&.paper-a3]:max-w-[281mm]! print:[body.is-printing-kotiyan-summary_&.paper-a4]:max-w-[194mm]!" id="kotiyan-summary-print-container" />
    </div>
  );
}

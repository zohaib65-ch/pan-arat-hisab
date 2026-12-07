'use client';

import { ChartColumn, ClipboardList, FileText } from 'lucide-react';
import { callGlobal } from '../../../lib/globalActions';
import { Button } from '../../ui/button';
import { KotiyanEodActions } from '../../common/KotiyanEodActions';

const TOKA_SUMMARY_ITEMS = [
  { itemId: 'summary-item-kachis', label: 'মোট কাঁচি', valueId: 'total-kachi-count', defaultVal: '০' },
  { itemId: 'summary-item-rows', label: 'মোট টোকা এন্ট্রি', valueId: 'total-row-count', defaultVal: '০' },
  { itemId: 'summary-item-qty', label: 'মোট বিরা', valueId: 'total-qty-count', defaultVal: '০' },
  { itemId: 'summary-item-grand-total', label: 'সর্বমোট টাকা', valueId: 'grand-total-amount', defaultVal: '৳ ০.০০', isGrandTotal: true },
];

/** Grand summary (values filled by navigation.updateTotals), end-of-day actions and daily notes. */
export function TokaDaySections() {
  return (
    <>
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
          <div className="eod-btn-wrap" id="kotiyan-btn-wrap">
              <KotiyanEodActions />
            </div>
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
    </>
  );
}

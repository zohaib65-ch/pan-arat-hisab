'use client';

import { Printer, X } from 'lucide-react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { closeWholesalerStatementModal, handlePrintWholesalerStatement, handleStatementOptionChange } from './wholesalerStatementPrint';
import { BakiDetailModal } from './components/BakiDetailModal';
import { BakiDeleteConfirmModal } from './components/BakiDeleteConfirmModal';
import { QuickEntryModal } from './components/QuickEntryModal';
import { LegacyImportModal, LegacyImportResultModal } from './components/LegacyImportModal';
import { DateInput } from '@/src/components/ui/date-picker';

export function BakiModals() {
  return (
    <>
      <BakiDetailModal />
      <BakiDeleteConfirmModal />
      <QuickEntryModal kind="due" />
      <QuickEntryModal kind="payment" />
      <WholesalerStatementModal />
      <LegacyImportModal />
      <LegacyImportResultModal />
    </>
  );
}

/** Statement print options; contents are driven by wholesalerStatementPrint.ts (print template). */
function WholesalerStatementModal() {
  return (
    <div className={'modal-overlay p-4 inset-0 fixed bg-[rgba(15,23,42,0.45)] hidden items-center justify-center z-999 [&.active]:flex print:hidden!'} id={'modal-wholesaler-statement'}>
      <div className={'modal-box max-sm:max-h-[92vh] max-sm:overflow-y-auto p-5.5 bg-[#ffffff] rounded-lg [border:1px_solid_#e2e8f0] [box-shadow:0_10px_25px_-5px_rgba(0,0,0,0.15)] w-full max-w-115 [#customer-cash-memo-modal_&]:m-auto [#customer-cash-memo-modal_&]:w-full [#customer-cash-memo-modal_&]:max-w-145 [#customer-cash-memo-modal_&]:max-h-[85vh] [#customer-cash-memo-modal_&]:flex [#customer-cash-memo-modal_&]:flex-col [#customer-cash-memo-modal_&]:rounded-[10px] [#customer-cash-memo-modal_&]:bg-[#ffffff] [#customer-cash-memo-modal_&]:p-0!'} style={{maxWidth: "480px"}}>
        <div className={'modal-header text-[18px] font-bold text-[#0f172a] mb-3.5 flex justify-between items-center [#customer-cash-memo-modal_&]:py-3.5 [#customer-cash-memo-modal_&]:px-4.5 [#customer-cash-memo-modal_&]:bg-[#f8fafc] [#customer-cash-memo-modal_&]:[border-bottom:1px_solid_#e2e8f0] not-print:[#add-kachi-modal_&]:text-[20px] not-print:[#edit-kachi-modal_&]:text-[20px] not-print:[#select-chalan-modal_&]:text-[20px] not-print:[#customer-cash-memo-modal_&&]:text-[20px]'} style={{background: "#f0fdf4", borderBottom: "1.5px solid #86efac"}}>
          <div style={{display: "flex", alignItems: "center", gap: "8px"}}>
            <span style={{fontSize: "20px"}}><Printer size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /></span>
            <span style={{fontWeight: "800", color: "#14532d", fontSize: "16px"}}>পাইকার স্টেটমেন্ট প্রিন্ট</span>
          </div>
          <Button variant="unstyled" size="none" className={'modal-close-x bg-transparent [border:none] text-[20px] text-[#94a3b8] cursor-pointer hover:text-[#0f172a]'} onClick={() => closeWholesalerStatementModal()}><X size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /></Button>
        </div>
        <div className={'modal-body gap-3 mb-4.5 flex flex-col [#customer-cash-memo-modal_&]:py-3.5 [#customer-cash-memo-modal_&]:px-4.5 [#customer-cash-memo-modal_&]:overflow-y-auto not-print:[#select-chalan-modal_&_p]:text-[15.5px]! not-print:[#select-chalan-modal_&_p]:font-bold'} style={{padding: "16px"}}>
          {/*  Customer info chip  */}
          <div id={'statement-customer-info-box'} style={{background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: "6px", padding: "10px 12px", marginBottom: "14px"}}>
            <div style={{fontWeight: "800", color: "#0f172a", fontSize: "14.5px"}} id={'statement-modal-cust-name'}>পাইকারের নাম</div>
            <div style={{fontSize: "12px", color: "#64748b", fontWeight: "600", marginTop: "2px"}} id={'statement-modal-cust-info'}>কোড: ০০১ • ঠিকানা • মোবাইল</div>
          </div>

          <div style={{fontSize: "13.5px", fontWeight: "700", color: "#0f172a", marginBottom: "8px"}}>
            স্টেটমেন্টের ধরন নির্বাচন করুন:
          </div>

          {/*  Radio Options  */}
          <div style={{display: "flex", flexDirection: "column", gap: "10px", marginBottom: "14px"}}>
            <label style={{display: "flex", alignItems: "flex-start", gap: "10px", padding: "10px 12px", border: "1.5px solid #86efac", background: "#f0fdf4", borderRadius: "6px", cursor: "pointer"}}>
              <Input unstyled type={'radio'} name={'statement-option'} defaultValue={'all'} id={'statement-radio-full'} defaultChecked onChange={() => handleStatementOptionChange('full')} style={{marginTop: "3px"}} />
              <div>
                <strong style={{fontSize: "13.5px", color: "#14532d"}}>অপশন A: সম্পূর্ণ স্টেটমেন্ট</strong>
                <div style={{fontSize: "11.5px", color: "#475569", marginTop: "2px"}}>
                  শুরু থেকে আজ পর্যন্ত সকল বাকি ও জমা লেনদেনের ক্রমানুসারে পূর্ণাঙ্গ খতিয়ান ও রানিং ব্যালেন্স।
                </div>
              </div>
            </label>

            <label style={{display: "flex", alignItems: "flex-start", gap: "10px", padding: "10px 12px", border: "1.5px solid #cbd5e1", background: "#ffffff", borderRadius: "6px", cursor: "pointer"}}>
              <Input unstyled type={'radio'} name={'statement-option'} defaultValue={'single_day'} id={'statement-radio-day'} onChange={() => handleStatementOptionChange('single_day')} style={{marginTop: "3px"}} />
              <div>
                <strong style={{fontSize: "13.5px", color: "#0f172a"}}>অপশন B: নির্দিষ্ট দিনের স্টেটমেন্ট</strong>
                <div style={{fontSize: "11.5px", color: "#475569", marginTop: "2px"}}>
                  নির্বাচিত নির্দিষ্ট দিনের লেনদেন, পূর্বের জের, দিনের মোট বাকি, দিনের মোট জমা ও দিনের শেষে অবশিষ্ট পাওনা।
                </div>
              </div>
            </label>
          </div>

          {/*  Single Day Picker Container (hidden by default)  */}
          <div id={'statement-modal-date-row'} style={{display: "none", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "6px", padding: "12px", marginBottom: "10px"}}>
            <label className={'modal-label text-[13.5px] font-semibold text-[#334155] not-print:[#add-kachi-modal_&]:text-[15.5px]! not-print:[#add-kachi-modal_&]:font-bold not-print:[#edit-kachi-modal_&]:text-[15.5px]! not-print:[#edit-kachi-modal_&]:font-bold not-print:[#customer-cash-memo-modal_&&]:text-[15.5px]! not-print:[#customer-cash-memo-modal_&&]:font-bold'} htmlFor={'statement-modal-date-input'} style={{fontSize: "12.5px", fontWeight: "700", color: "#92400e", marginBottom: "4px"}}>
              স্টেটমেন্টের তারিখ (DD/MM/YYYY):
            </label>
            <DateInput unstyled wrapperClassName="w-full" id={'statement-modal-date-input'} className={'input-text py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10!'} placeholder={'যেমন: ২৩/০৩/২০২৬'} style={{fontWeight: "700", fontSize: "13.5px"}} />
          </div>
        </div>
        <div className={'modal-footer gap-2.5 flex justify-end [#customer-cash-memo-modal_&]:py-3 [#customer-cash-memo-modal_&]:px-4.5 [#customer-cash-memo-modal_&]:bg-[#f8fafc] [#customer-cash-memo-modal_&]:[border-top:1px_solid_#e2e8f0]'} style={{display: "flex", justifyContent: "flex-end", gap: "10px"}}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]'} onClick={() => closeWholesalerStatementModal()}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]'} onClick={() => handlePrintWholesalerStatement()} style={{background: "#15803d", borderColor: "#14532d", fontWeight: "800", display: "inline-flex", alignItems: "center", gap: "6px"}}>
            <Printer size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /> প্রিন্ট করুন
          </Button>
        </div>
      </div>
    </div>

  );
}

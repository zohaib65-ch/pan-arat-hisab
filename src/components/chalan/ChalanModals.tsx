'use client';

import { X } from 'lucide-react';
import { callGlobal } from '../../lib/globalActions';
import { Button } from '../ui/button';

export function ChalanModals() {
  return (
    <>
      {/*  Modal: Select Kachi for Chalan  */}
    <div className={'modal-overlay p-4 inset-0 fixed bg-[rgba(15,23,42,0.45)] hidden items-center justify-center z-999 [&.active]:flex print:hidden!'} id={'select-chalan-modal'}>
      <div className={'modal-box max-sm:max-h-[92vh] max-sm:overflow-y-auto p-5.5 bg-[#ffffff] rounded-lg [border:1px_solid_#e2e8f0] [box-shadow:0_10px_25px_-5px_rgba(0,0,0,0.15)] w-full max-w-115 [#customer-cash-memo-modal_&]:m-auto [#customer-cash-memo-modal_&]:w-full [#customer-cash-memo-modal_&]:max-w-145 [#customer-cash-memo-modal_&]:max-h-[85vh] [#customer-cash-memo-modal_&]:flex [#customer-cash-memo-modal_&]:flex-col [#customer-cash-memo-modal_&]:rounded-[10px] [#customer-cash-memo-modal_&]:bg-[#ffffff] [#customer-cash-memo-modal_&]:p-0!'} style={{maxWidth: "440px"}}>
        <div className={'modal-header text-[18px] font-bold text-[#0f172a] mb-3.5 flex justify-between items-center [#customer-cash-memo-modal_&]:py-3.5 [#customer-cash-memo-modal_&]:px-4.5 [#customer-cash-memo-modal_&]:bg-[#f8fafc] [#customer-cash-memo-modal_&]:[border-bottom:1px_solid_#e2e8f0] not-print:[#add-kachi-modal_&]:text-[20px] not-print:[#edit-kachi-modal_&]:text-[20px] not-print:[#select-chalan-modal_&]:text-[20px] not-print:[#customer-cash-memo-modal_&&]:text-[20px]'}>
          <span>চালানের জন্য কাঁচি নির্বাচন</span>
          <Button variant="unstyled" size="none" className={'modal-close-x bg-transparent [border:none] text-[20px] text-[#94a3b8] cursor-pointer hover:text-[#0f172a]'} onClick={() => callGlobal("closeChalanSelectorModal")}><X size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /></Button>
        </div>
        <div className={'modal-body gap-3 mb-4.5 flex flex-col [#customer-cash-memo-modal_&]:py-3.5 [#customer-cash-memo-modal_&]:px-4.5 [#customer-cash-memo-modal_&]:overflow-y-auto not-print:[#select-chalan-modal_&_p]:text-[15.5px]! not-print:[#select-chalan-modal_&_p]:font-bold'}>
          <p style={{fontSize: "13.5px", color: "#475569", marginBottom: "6px"}}>
            যে কাঁচির বিক্রয় চালান প্রস্তুত করতে চান তা নির্বাচন করুন:
          </p>
          <div id={'chalan-modal-kachi-list'} style={{display: "flex", flexDirection: "column", gap: "8px", maxHeight: "260px", overflowY: "auto"}}></div>
        </div>
        <div className={'modal-footer gap-2.5 flex justify-end [#customer-cash-memo-modal_&]:py-3 [#customer-cash-memo-modal_&]:px-4.5 [#customer-cash-memo-modal_&]:bg-[#f8fafc] [#customer-cash-memo-modal_&]:[border-top:1px_solid_#e2e8f0]'}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]'} onClick={() => callGlobal("closeChalanSelectorModal")}>বন্ধ করুন</Button>
        </div>
      </div>
    </div>
    </>
  );
}

'use client';

import { RefreshCw, RotateCcw, Trash2, TriangleAlert, X } from 'lucide-react';
import { callGlobal } from '../../lib/globalActions';
import { Button } from '../ui/button';

export function RestoreModals() {
  return (
    <>
      <div className={'modal-overlay p-4 inset-0 fixed bg-[rgba(15,23,42,0.45)] hidden items-center justify-center z-999 [&.active]:flex print:hidden!'} id={'modal-restore-confirm'}>
      <div className={'modal-box max-sm:max-h-[92vh] max-sm:overflow-y-auto p-5.5 bg-[#ffffff] rounded-lg [border:1px_solid_#e2e8f0] [box-shadow:0_10px_25px_-5px_rgba(0,0,0,0.15)] w-full max-w-115 [#customer-cash-memo-modal_&]:m-auto [#customer-cash-memo-modal_&]:w-full [#customer-cash-memo-modal_&]:max-w-145 [#customer-cash-memo-modal_&]:max-h-[85vh] [#customer-cash-memo-modal_&]:flex [#customer-cash-memo-modal_&]:flex-col [#customer-cash-memo-modal_&]:rounded-[10px] [#customer-cash-memo-modal_&]:bg-[#ffffff] [#customer-cash-memo-modal_&]:p-0!'} style={{maxWidth: "440px"}}>
        <div className={'modal-header text-[18px] font-bold text-[#0f172a] mb-3.5 flex justify-between items-center [#customer-cash-memo-modal_&]:py-3.5 [#customer-cash-memo-modal_&]:px-4.5 [#customer-cash-memo-modal_&]:bg-[#f8fafc] [#customer-cash-memo-modal_&]:[border-bottom:1px_solid_#e2e8f0] not-print:[#add-kachi-modal_&]:text-[20px] not-print:[#edit-kachi-modal_&]:text-[20px] not-print:[#select-chalan-modal_&]:text-[20px] not-print:[#customer-cash-memo-modal_&&]:text-[20px]'} style={{background: "#f0fdf4", borderBottom: "1.5px solid #86efac"}}>
          <div style={{display: "flex", alignItems: "center", gap: "8px"}}>
            <span style={{fontSize: "20px"}}><RotateCcw size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /></span>
            <span style={{fontSize: "16px", fontWeight: "800", color: "#14532d"}}>হিসাব রিস্টোর নিশ্চিতকরণ</span>
          </div>
          <Button variant="unstyled" size="none" className={'modal-close-x bg-transparent [border:none] text-[20px] text-[#94a3b8] cursor-pointer hover:text-[#0f172a]'} onClick={() => callGlobal("closeRestoreConfirmModal")}><X size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /></Button>
        </div>
        <div className={'modal-body gap-3 mb-4.5 flex flex-col [#customer-cash-memo-modal_&]:py-3.5 [#customer-cash-memo-modal_&]:px-4.5 [#customer-cash-memo-modal_&]:overflow-y-auto not-print:[#select-chalan-modal_&_p]:text-[15.5px]! not-print:[#select-chalan-modal_&_p]:font-bold'} style={{padding: "16px"}}>
          <div style={{fontSize: "32px", textAlign: "center", marginBottom: "8px"}}><RefreshCw size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /></div>
          <p id={'restore-confirm-text'} style={{fontSize: "14.5px", color: "#0f172a", fontWeight: "600", textAlign: "center", lineHeight: "1.5"}}>
            আপনি কি নিশ্চিত যে এই মুছে ফেলা এন্ট্রিটি পুনরুজ্জীবিত (Restore) করতে চান?
          </p>
          <p style={{fontSize: "12px", color: "#64748b", textAlign: "center", marginTop: "6px"}}>
            রিস্টোর করার পর এটি পুনরায় সক্রিয় তালিকায় অন্তর্ভুক্ত হবে এবং সংশ্লিষ্ট আর্থিক হিসাবে যোগ হবে।
          </p>
        </div>
        <div className={'modal-footer gap-2.5 flex justify-end [#customer-cash-memo-modal_&]:py-3 [#customer-cash-memo-modal_&]:px-4.5 [#customer-cash-memo-modal_&]:bg-[#f8fafc] [#customer-cash-memo-modal_&]:[border-top:1px_solid_#e2e8f0]'} style={{gap: "10px"}}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]'} style={{flex: "1"}} onClick={() => callGlobal("closeRestoreConfirmModal")}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]'} style={{flex: "1", backgroundColor: "#15803d", fontWeight: "700"}} onClick={() => callGlobal("confirmRestoreItem")}>হ্যাঁ, রিস্টোর করুন</Button>
        </div>
      </div>
    </div>

    {/*  ==============================================  */}
    {/*  MODAL: Permanent Delete Confirm Modal           */}
    {/*  ==============================================  */}
    <div className={'modal-overlay p-4 inset-0 fixed bg-[rgba(15,23,42,0.45)] hidden items-center justify-center z-999 [&.active]:flex print:hidden!'} id={'modal-permanent-delete-confirm'}>
      <div className={'modal-box max-sm:max-h-[92vh] max-sm:overflow-y-auto p-5.5 bg-[#ffffff] rounded-lg [border:1px_solid_#e2e8f0] [box-shadow:0_10px_25px_-5px_rgba(0,0,0,0.15)] w-full max-w-115 [#customer-cash-memo-modal_&]:m-auto [#customer-cash-memo-modal_&]:w-full [#customer-cash-memo-modal_&]:max-w-145 [#customer-cash-memo-modal_&]:max-h-[85vh] [#customer-cash-memo-modal_&]:flex [#customer-cash-memo-modal_&]:flex-col [#customer-cash-memo-modal_&]:rounded-[10px] [#customer-cash-memo-modal_&]:bg-[#ffffff] [#customer-cash-memo-modal_&]:p-0!'} style={{maxWidth: "460px"}}>
        <div className={'modal-header text-[18px] font-bold text-[#0f172a] mb-3.5 flex justify-between items-center [#customer-cash-memo-modal_&]:py-3.5 [#customer-cash-memo-modal_&]:px-4.5 [#customer-cash-memo-modal_&]:bg-[#f8fafc] [#customer-cash-memo-modal_&]:[border-bottom:1px_solid_#e2e8f0] not-print:[#add-kachi-modal_&]:text-[20px] not-print:[#edit-kachi-modal_&]:text-[20px] not-print:[#select-chalan-modal_&]:text-[20px] not-print:[#customer-cash-memo-modal_&&]:text-[20px]'} style={{background: "#fef2f2", borderBottom: "1.5px solid #fca5a5"}}>
          <div style={{display: "flex", alignItems: "center", gap: "8px"}}>
            <span style={{fontSize: "20px"}}><TriangleAlert size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /></span>
            <span style={{fontSize: "16px", fontWeight: "800", color: "#991b1b"}}>স্থায়ীভাবে মুছে ফেলা নিশ্চিতকরণ</span>
          </div>
          <Button variant="unstyled" size="none" className={'modal-close-x bg-transparent [border:none] text-[20px] text-[#94a3b8] cursor-pointer hover:text-[#0f172a]'} onClick={() => callGlobal("closePermanentDeleteConfirmModal")}><X size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /></Button>
        </div>
        <div className={'modal-body gap-3 mb-4.5 flex flex-col [#customer-cash-memo-modal_&]:py-3.5 [#customer-cash-memo-modal_&]:px-4.5 [#customer-cash-memo-modal_&]:overflow-y-auto not-print:[#select-chalan-modal_&_p]:text-[15.5px]! not-print:[#select-chalan-modal_&_p]:font-bold'} style={{padding: "16px"}}>
          <div style={{fontSize: "32px", textAlign: "center", marginBottom: "8px"}}><Trash2 size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /></div>
          <p id={'permanent-delete-confirm-text'} style={{fontSize: "14.5px", color: "#991b1b", fontWeight: "700", textAlign: "center", lineHeight: "1.55"}}>
            আপনি কি নিশ্চিত? এই হিসাব স্থায়ীভাবে মুছে যাবে এবং আর ফিরিয়ে আনা যাবে না।
          </p>
          <p style={{fontSize: "12px", color: "#64748b", textAlign: "center", marginTop: "6px"}}>
            স্থায়ীভাবে মুছে ফেললে এটি Restore তালিকা থেকেও সম্পূর্ণভাবে মুছে যাবে। সক্রিয় কোনো হিসাবে এর প্রভাব পড়বে না।
          </p>
          <div id={'permanent-delete-confirm-detail'}></div>
        </div>
        <div className={'modal-footer gap-2.5 flex justify-end [#customer-cash-memo-modal_&]:py-3 [#customer-cash-memo-modal_&]:px-4.5 [#customer-cash-memo-modal_&]:bg-[#f8fafc] [#customer-cash-memo-modal_&]:[border-top:1px_solid_#e2e8f0]'} style={{gap: "10px"}}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]'} style={{flex: "1", fontWeight: "700"}} onClick={() => callGlobal("closePermanentDeleteConfirmModal")}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]'} id={'btn-confirm-permanent-delete'} style={{flex: "1", backgroundColor: "#dc2626", borderColor: "#b91c1c", color: "#ffffff", fontWeight: "700"}} onClick={() => callGlobal("confirmPermanentDeleteItem")}>হ্যাঁ, স্থায়ীভাবে মুছে ফেলুন</Button>
        </div>
      </div>
    </div>

    {/*  ==============================================  */}
    {/*  MODAL: Legacy Due/Payment Import (amararot.com)  */}
    {/*  ==============================================  */}
    </>
  );
}

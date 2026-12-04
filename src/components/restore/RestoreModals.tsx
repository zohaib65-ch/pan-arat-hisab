'use client';

import { callGlobal } from '../../lib/globalActions';
import { Button } from '../ui/button';

export function RestoreModals() {
  return (
    <>
      <div className={'modal-overlay'} id={'modal-restore-confirm'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "440px"}}>
        <div className={'modal-header'} style={{background: "#f0fdf4", borderBottom: "1.5px solid #86efac"}}>
          <div style={{display: "flex", alignItems: "center", gap: "8px"}}>
            <span style={{fontSize: "20px"}}>♻️</span>
            <span style={{fontSize: "16px", fontWeight: "800", color: "#14532d"}}>হিসাব রিস্টোর নিশ্চিতকরণ</span>
          </div>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeRestoreConfirmModal")}>✕</Button>
        </div>
        <div className={'modal-body'} style={{padding: "16px"}}>
          <div style={{fontSize: "32px", textAlign: "center", marginBottom: "8px"}}>🔄</div>
          <p id={'restore-confirm-text'} style={{fontSize: "14.5px", color: "#0f172a", fontWeight: "600", textAlign: "center", lineHeight: "1.5"}}>
            আপনি কি নিশ্চিত যে এই মুছে ফেলা এন্ট্রিটি পুনরুজ্জীবিত (Restore) করতে চান?
          </p>
          <p style={{fontSize: "12px", color: "#64748b", textAlign: "center", marginTop: "6px"}}>
            রিস্টোর করার পর এটি পুনরায় সক্রিয় তালিকায় অন্তর্ভুক্ত হবে এবং সংশ্লিষ্ট আর্থিক হিসাবে যোগ হবে।
          </p>
        </div>
        <div className={'modal-footer'} style={{gap: "10px"}}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} style={{flex: "1"}} onClick={() => callGlobal("closeRestoreConfirmModal")}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} style={{flex: "1", backgroundColor: "#15803d", fontWeight: "700"}} onClick={() => callGlobal("confirmRestoreItem")}>হ্যাঁ, রিস্টোর করুন</Button>
        </div>
      </div>
    </div>

    {/*  ==============================================  */}
    {/*  MODAL: Permanent Delete Confirm Modal           */}
    {/*  ==============================================  */}
    <div className={'modal-overlay'} id={'modal-permanent-delete-confirm'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "460px"}}>
        <div className={'modal-header'} style={{background: "#fef2f2", borderBottom: "1.5px solid #fca5a5"}}>
          <div style={{display: "flex", alignItems: "center", gap: "8px"}}>
            <span style={{fontSize: "20px"}}>⚠️</span>
            <span style={{fontSize: "16px", fontWeight: "800", color: "#991b1b"}}>স্থায়ীভাবে মুছে ফেলা নিশ্চিতকরণ</span>
          </div>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closePermanentDeleteConfirmModal")}>✕</Button>
        </div>
        <div className={'modal-body'} style={{padding: "16px"}}>
          <div style={{fontSize: "32px", textAlign: "center", marginBottom: "8px"}}>🗑️</div>
          <p id={'permanent-delete-confirm-text'} style={{fontSize: "14.5px", color: "#991b1b", fontWeight: "700", textAlign: "center", lineHeight: "1.55"}}>
            আপনি কি নিশ্চিত? এই হিসাব স্থায়ীভাবে মুছে যাবে এবং আর ফিরিয়ে আনা যাবে না।
          </p>
          <p style={{fontSize: "12px", color: "#64748b", textAlign: "center", marginTop: "6px"}}>
            স্থায়ীভাবে মুছে ফেললে এটি Restore তালিকা থেকেও সম্পূর্ণভাবে মুছে যাবে। সক্রিয় কোনো হিসাবে এর প্রভাব পড়বে না।
          </p>
          <div id={'permanent-delete-confirm-detail'}></div>
        </div>
        <div className={'modal-footer'} style={{gap: "10px"}}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} style={{flex: "1", fontWeight: "700"}} onClick={() => callGlobal("closePermanentDeleteConfirmModal")}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} id={'btn-confirm-permanent-delete'} style={{flex: "1", backgroundColor: "#dc2626", borderColor: "#b91c1c", color: "#ffffff", fontWeight: "700"}} onClick={() => callGlobal("confirmPermanentDeleteItem")}>হ্যাঁ, স্থায়ীভাবে মুছে ফেলুন</Button>
        </div>
      </div>
    </div>

    {/*  ==============================================  */}
    {/*  MODAL: Legacy Due/Payment Import (amararot.com)  */}
    {/*  ==============================================  */}
    </>
  );
}

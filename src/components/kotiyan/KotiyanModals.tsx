'use client';

import { callGlobal } from '../../lib/globalActions';
import { Button } from '../ui/button';
import { Input } from '../ui/input';

export function KotiyanModals() {
  return (
    <>
      {/*  Modal: Confirm Kotiyan Finalization  */}
    <div className={'modal-overlay'} id={'confirm-kotiyan-modal'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "420px"}}>
        <div className={'modal-header'}>
          <span>দৈনিক খতিয়ান চূড়ান্তকরণ</span>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeConfirmKotiyanModal")}>✕</Button>
        </div>
        <div className={'modal-body'}>
          <div style={{fontSize: "34px", textAlign: "center", marginBottom: "12px"}}>🔒</div>
          <p id={'confirm-kotiyan-modal-msg'} style={{fontSize: "15.5px", color: "#0f172a", fontWeight: "700", textAlign: "center", lineHeight: "1.5", marginBottom: "8px"}}>
            আপনি কি নির্বাচিত তারিখের খতিয়ান চূড়ান্ত করতে চান?
          </p>
          <p id={'confirm-kotiyan-modal-sub'} style={{fontSize: "13px", color: "#64748b", textAlign: "center", lineHeight: "1.4"}}>
            চূড়ান্ত করার পর নির্বাচিত তারিখের সব পার্টির লেনদেন Official খতিয়ান হিসেবে সংরক্ষিত হবে। পূর্বের কোনো খতিয়ান পরিবর্তন বা ওভাররাইট হবে না।
          </p>
        </div>
        <div className={'modal-footer'} style={{gap: "10px"}}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} style={{flex: "1", padding: "10px 16px", fontSize: "14px"}} onClick={() => callGlobal("closeConfirmKotiyanModal")}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} style={{flex: "1", padding: "10px 16px", fontSize: "14px", backgroundColor: "#0f172a"}} onClick={() => callGlobal("finalizeKotiyan")}>হ্যাঁ, চূড়ান্ত করুন</Button>
        </div>
      </div>
    </div>

    {/*  Modal: Confirm Multi-Kachi Kotiyan Generation  */}
    <div className={'modal-overlay'} id={'modal-confirm-multi-kachi-kotiyan'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "620px", width: "95%"}}>
        <div className={'modal-header'}>
          <div style={{display: "flex", alignItems: "center", gap: "8px"}}>
            <span style={{fontSize: "20px"}}>📑</span>
            <span style={{fontSize: "16.5px", fontWeight: "800", color: "#14532d"}} id={'multi-kachi-modal-title'}>কাঁচি খতিয়ান নিশ্চিতকরণ</span>
          </div>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeMultiKachiKotiyanModal")}>✕</Button>
        </div>
        <div className={'modal-body'} style={{padding: "16px 20px"}}>
          <div id={'multi-kachi-modal-summary-banner'} style={{background: "#f0fdf4", border: "1.5px solid #86efac", borderRadius: "8px", padding: "12px 16px", marginBottom: "14px"}}>
            {/*  Populated dynamically  */}
          </div>

          <div style={{fontSize: "13px", fontWeight: "700", color: "#0f172a", marginBottom: "6px"}}>
            নির্বাচিত কাঁচিসমূহের তালিকা:
          </div>
          <div id={'multi-kachi-modal-kachi-list'} style={{maxHeight: "220px", overflowY: "auto", border: "1.5px solid #e2e8f0", borderRadius: "6px", background: "#ffffff", marginBottom: "14px"}}>
            {/*  Populated dynamically  */}
          </div>

          <div id={'multi-kachi-modal-calc-box'} style={{background: "#f8fafc", border: "1.5px solid #cbd5e1", borderRadius: "8px", padding: "12px 16px", marginBottom: "12px"}}>
            {/*  Populated dynamically  */}
          </div>

          <div style={{fontSize: "12px", color: "#166534", background: "#ecfdf5", border: "1px dashed #6ee7b7", borderRadius: "6px", padding: "8px 12px", display: "flex", alignItems: "flex-start", gap: "6px"}}>
            <span style={{fontWeight: "800", color: "#15803d"}}>✓</span>
            <span>
              <strong>নিরাপত্তা নিশ্চয়তা:</strong> শুধুমাত্র নির্বাচিত কাঁচিগুলোর টোকা হিসাব একত্র করে খতিয়ান তৈরি হবে। অফিশিয়াল খতিয়ান বা মূল ডাটাবেসের কোনো রেকর্ডে পরিবর্তন হবে না।
            </span>
          </div>
        </div>
        <div className={'modal-footer'} style={{gap: "10px", display: "flex", justifyContent: "flex-end"}}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} style={{padding: "8px 16px", fontSize: "13.5px"}} onClick={() => callGlobal("closeMultiKachiKotiyanModal")}>বাতিল করুন</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} id={'btn-confirm-multi-kachi-generate'} style={{padding: "8px 20px", fontSize: "13.5px", background: "#15803d", borderColor: "#14532d", fontWeight: "800"}} onClick={() => callGlobal("confirmGenerateMultiKachiKotiyan")}>সম্মিলিত খতিয়ান প্রস্তুত করুন ➔</Button>
        </div>
      </div>
    </div>

    <div className={'modal-overlay'} id={'modal-correct-kotiyan-date'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "440px"}}>
        <div className={'modal-header'}>
          <span style={{color: "#14532d", fontWeight: "700"}}>খতিয়ান বাকি এন্ট্রির তারিখ সংশোধন</span>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeCorrectKotiyanDateModal")}>✕</Button>
        </div>
        <div className={'modal-body'}>
          <p style={{fontSize: "13px", color: "#475569", marginBottom: "12px", lineHeight: "1.4"}}>
            খতিয়ান থেকে বাকি লেজারে ট্রান্সফার করা এন্ট্রিগুলোর হিসাবের তারিখ পরিবর্তন করতে পুরাতন ও নতুন তারিখ দিন:
          </p>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'correct-kotiyan-old-date'}>বর্তমান/পুরাতন তারিখ <span className={'req'}>*</span></label>
            <Input unstyled type={'text'} id={'correct-kotiyan-old-date'} className={'input-text'} placeholder={'যেমন: ০১ জানুয়ারি ২০২৬'} />
          </div>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'correct-kotiyan-new-date'}>সংশোধিত নতুন তারিখ <span className={'req'}>*</span></label>
            <Input unstyled type={'text'} id={'correct-kotiyan-new-date'} className={'input-text'} placeholder={'যেমন: ০২ জানুয়ারি ২০২৬'} />
          </div>
        </div>
        <div className={'modal-footer'}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} onClick={() => callGlobal("closeCorrectKotiyanDateModal")}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} onClick={() => callGlobal("confirmCorrectKotiyanDate")} style={{background: "#15803d", fontWeight: "700"}}>
            তারিখ সংশোধন সংরক্ষণ করুন
          </Button>
        </div>
      </div>
    </div>

    {/*  ==============================================  */}
    {/*  MODAL: Edit Kotiyan Row (Super Admin)           */}
    {/*  ==============================================  */}
    <div className={'modal-overlay'} id={'modal-edit-kotiyan-row'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "480px"}}>
        <div className={'modal-header'} style={{background: "#f0fdf4", borderBottom: "1.5px solid #86efac"}}>
          <div style={{display: "flex", alignItems: "center", gap: "8px"}}>
            <span style={{fontSize: "18px"}}>✏️</span>
            <span style={{fontSize: "16px", fontWeight: "800", color: "#14532d"}}>খতিয়ান এন্ট্রি সম্পাদনা</span>
          </div>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeEditKotiyanRowModal")}>✕</Button>
        </div>
        <div className={'modal-body'} style={{padding: "16px"}}>
          <div id={'edit-kotiyan-info-chip'} style={{background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: "6px", padding: "8px 12px", marginBottom: "12px", fontSize: "13px"}}>
            <div>পাইকার: <strong id={'edit-kotiyan-cust-name'} style={{color: "#0f172a"}}>-</strong></div>
            <div style={{color: "#64748b", fontSize: "12px", marginTop: "2px"}}>কাঁচি: <span id={'edit-kotiyan-kachi-name'}>-</span> • তারিখ: <span id={'edit-kotiyan-date'}>-</span></div>
          </div>
          <div className="max-sm:!grid-cols-1" style={{display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px"}}>
            <div className={'form-group'}>
              <label className={'modal-label'} htmlFor={'edit-kotiyan-bira'}>বিরা সংখ্যা <span className={'req'}>*</span></label>
              <Input unstyled type={'text'} id={'edit-kotiyan-bira'} className={'input-text'} onInput={() => callGlobal("handleKotiyanEditCalc")} style={{fontWeight: "700", fontSize: "15px"}} placeholder={'যেমন: ১০'} />
            </div>
            <div className={'form-group'}>
              <label className={'modal-label'} htmlFor={'edit-kotiyan-rate'}>দর / রেট (৳) <span className={'req'}>*</span></label>
              <Input unstyled type={'text'} id={'edit-kotiyan-rate'} className={'input-text'} onInput={() => callGlobal("handleKotiyanEditCalc")} style={{fontWeight: "700", fontSize: "15px"}} placeholder={'যেমন: ৩০০'} />
            </div>
          </div>
          <div className={'form-group'} style={{marginTop: "10px"}}>
            <label className={'modal-label'} htmlFor={'edit-kotiyan-total'}>মোট টাকা (৳) [স্বয়ংক্রিয় হিসাব = বীরা × দর]</label>
            <Input unstyled type={'text'} id={'edit-kotiyan-total'} className={'input-text'} readOnly style={{fontWeight: "800", fontSize: "16px", background: "#f0fdf4", color: "#15803d", borderColor: "#86efac"}} />
          </div>
          <div className={'form-group'} style={{marginTop: "10px"}}>
            <label className={'modal-label'} htmlFor={'edit-kotiyan-reason'}>সম্পাদনার কারণ / অডিট নোট <span className={'opt'}>(ঐচ্ছিক)</span></label>
            <Input unstyled type={'text'} id={'edit-kotiyan-reason'} className={'input-text'} placeholder={'যেমন: দর সংশোধন / ভুল বিরা এন্ট্রি সংশোধন'} />
          </div>
        </div>
        <div className={'modal-footer'} style={{gap: "10px"}}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} onClick={() => callGlobal("closeEditKotiyanRowModal")}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} onClick={() => callGlobal("confirmEditKotiyanRow")} style={{backgroundColor: "#15803d", fontWeight: "700"}}>সংরক্ষণ করুন</Button>
        </div>
      </div>
    </div>

    {/*  ==============================================  */}
    {/*  MODAL: Restore Confirm Modal                    */}
    {/*  ==============================================  */}
    </>
  );
}

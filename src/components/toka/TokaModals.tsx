'use client';

import { callGlobal } from '../../lib/globalActions';
import { Button } from '../ui/button';
import { Input } from '../ui/input';

export function TokaModals() {
  return (
    <>
      {/*  Modal: Add New Kachi  */}
    <div className={'modal-overlay'} id={'add-kachi-modal'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'}>
        <div className={'modal-header'}>
          <span>নতুন কাঁচি তৈরি করুন</span>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeAddKachiModal")}>✕</Button>
        </div>
        <div className={'modal-body'}>
          <label className={'modal-label'} htmlFor={'kachi-name-input'}>কাঁচির নাম / মহাজন <span className={'req'}>*</span></label>
          <Input unstyled type={'text'} id={'kachi-name-input'} className={'input-text'} placeholder={'যেমন: কাঁচি-৩ (মেসার্স সততা এন্টারপ্রাইজ)'} autoComplete={'off'} />
          <div className={'modal-example-chips'}>
            <span style={{fontSize: "12px", color: "#64748b", alignSelf: "center"}}>নমুনা:</span>
            <Button variant="unstyled" size="none" className={'chip-btn'} onClick={() => callGlobal("selectSampleName", 'মেসার্স করিম ব্রাদার্স')}>করিম ব্রাদার্স</Button>
            <Button variant="unstyled" size="none" className={'chip-btn'} onClick={() => callGlobal("selectSampleName", 'মেসার্স রহমান ট্রেডার্স')}>রহমান ট্রেডার্স</Button>
            <Button variant="unstyled" size="none" className={'chip-btn'} onClick={() => callGlobal("selectSampleName", 'মেসার্স সততা এন্টারপ্রাইজ')}>সততা এন্টারপ্রাইজ</Button>
          </div>
          <div className={'form-group'} style={{marginTop: "10px"}}>
            <label className={'modal-label'} htmlFor={'kachi-date-input'}>কাঁচির তারিখ <span className={'req'}>*</span></label>
            <Input unstyled type={'text'} id={'kachi-date-input'} className={'input-text'} placeholder={'DD/MM/YYYY'} autoComplete={'off'} />
          </div>
        </div>
        <div className={'modal-footer'}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} onClick={() => callGlobal("closeAddKachiModal")}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} onClick={() => callGlobal("confirmAddKachi")}>তৈরি করুন</Button>
        </div>
      </div>
    </div>

    {/*  Modal: Delete Row Confirmation  */}
    <div className={'modal-overlay'} id={'delete-row-modal'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "380px"}}>
        <div className={'modal-header'}>
          <span>এন্ট্রি বাতিল নিশ্চিতকরণ</span>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeDeleteRowModal")}>✕</Button>
        </div>
        <div className={'modal-body'}>
          <p id={'delete-row-modal-msg'} style={{fontSize: "15px", color: "#1e293b", fontWeight: "600", lineHeight: "1.5"}}>
            আপনি কি এই এন্ট্রিটি বাতিল করতে চান?
          </p>
        </div>
        <div className={'modal-footer'} style={{gap: "10px"}}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} style={{flex: "1", padding: "10px 16px", fontSize: "14px"}} onClick={() => callGlobal("closeDeleteRowModal")}>না</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} style={{flex: "1", padding: "10px 16px", fontSize: "14px", backgroundColor: "#ef4444"}} id={'delete-row-confirm-btn'} onClick={() => callGlobal("confirmDeleteRow")}>হ্যাঁ, বাতিল করুন</Button>
        </div>
      </div>
    </div>

    {/*  Modal: Delete Kachi Confirmation  */}
    <div className={'modal-overlay'} id={'delete-confirm-modal'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'}>
        <div className={'modal-header'}>
          <span>কাঁচি বাতিল নিশ্চিতকরণ</span>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeDeleteModal")}>✕</Button>
        </div>
        <div className={'modal-body'}>
          <p id={'delete-modal-msg'} style={{fontSize: "14px", color: "#475569"}}>
            আপনি কি এই কাঁচিটি বাতিল করতে চান?
          </p>
        </div>
        <div className={'modal-footer'}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} onClick={() => callGlobal("closeDeleteModal")}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} style={{backgroundColor: "#ef4444"}} id={'delete-confirm-btn'} onClick={() => callGlobal("confirmDeleteKachi")}>হ্যাঁ, কাঁচি বাতিল করুন</Button>
        </div>
      </div>
    </div>

    {/*  Modal: Edit Kachi Name  */}
    <div className={'modal-overlay'} id={'edit-kachi-modal'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'}>
        <div className={'modal-header'}>
          <span>কাঁচির তথ্য পরিবর্তন</span>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeEditKachiModal")}>✕</Button>
        </div>
        <div className={'modal-body'}>
          <Input unstyled type={'hidden'} id={'edit-kachi-id'} />
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'edit-kachi-name-input'}>কাঁচির নতুন নাম <span className={'req'}>*</span></label>
            <Input unstyled type={'text'} id={'edit-kachi-name-input'} className={'input-text'} placeholder={'কাঁচির নাম লিখুন'} autoComplete={'off'} />
          </div>
        </div>
        <div className={'modal-footer'}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} onClick={() => callGlobal("closeEditKachiModal")}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} onClick={() => callGlobal("confirmEditKachiName")}>সংরক্ষণ করুন</Button>
        </div>
      </div>
    </div>

    {/*  Modal: Assign Staff to Kachi  */}
    <div className={'modal-overlay'} id={'modal-assign-staff'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "440px"}}>
        <div className={'modal-header'}>
          <span style={{color: "#14532d", fontWeight: "800"}}>👤 কাঁচিতে স্টাফ বরাদ্দ</span>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeAssignStaffModal")}>✕</Button>
        </div>
        <div className={'modal-body'}>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'assign-kachi-select'}>কাঁচি নির্বাচন করুন <span className={'req'}>*</span></label>
            <select id={'assign-kachi-select'} className={'input-text'} style={{fontWeight: "700", cursor: "pointer"}}></select>
          </div>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'assign-staff-select'}>দায়িত্বপ্রাপ্ত স্টাফ নির্বাচন করুন <span className={'req'}>*</span></label>
            <select id={'assign-staff-select'} className={'input-text'} style={{fontWeight: "700", cursor: "pointer"}}></select>
          </div>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'assign-custom-staff-input'}>নতুন স্টাফ যোগ করুন <span className={'opt'}>(যদি তালিকায় না থাকে)</span></label>
            <Input unstyled type={'text'} id={'assign-custom-staff-input'} className={'input-text'} placeholder={'নতুন স্টাফের নাম লিখুন'} />
          </div>
        </div>
        <div className={'modal-footer'}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} onClick={() => callGlobal("closeAssignStaffModal")}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} onClick={() => callGlobal("confirmAssignStaff")} style={{background: "#15803d", fontWeight: "700"}}>বরাদ্দ নিশ্চিত করুন</Button>
        </div>
      </div>
    </div>

    {/*  Modal: Wholesale Customer Cash Memo Selection  */}
    <div className={'modal-overlay'} id={'customer-cash-memo-modal'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'}>
        <div className={'modal-header'}>
          <div style={{display: "flex", alignItems: "center", gap: "8px"}}>
            <span style={{fontSize: "20px"}}>🧾</span>
            <span style={{fontSize: "16.5px", fontWeight: "800", color: "#14532d"}}>পানের দাগ সমষ্টি</span>
          </div>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeCustomerCashMemoModal")} title={'বন্ধ করুন'}>✕</Button>
        </div>
        <div className={'modal-body'}>
          {/*  Date Filter Controls (Today default + Single Date + From-To Range)  */}
          <div id={'memo-date-filter-bar'} style={{flexShrink: "0", background: "#f0fdf4", border: "1.5px solid #86efac", borderRadius: "7px", padding: "8px 10px", marginBottom: "8px", display: "flex", flexDirection: "column", gap: "6px"}}>
            <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px", flexWrap: "wrap"}}>
              <div style={{display: "inline-flex", alignItems: "center", gap: "4px", flexWrap: "wrap"}}>
                <Button variant="unstyled" size="none" id={'memo-date-mode-today'} className={'btn btn-primary btn-sm'} onClick={() => callGlobal("setMemoDateFilterMode", 'today')} style={{fontSize: "12px", fontWeight: "700", padding: "4px 10px", borderRadius: "5px"}}>
                  আজকের হিসাব
                </Button>
                <Button variant="unstyled" size="none" id={'memo-date-mode-single'} className={'btn btn-secondary btn-sm'} onClick={() => callGlobal("setMemoDateFilterMode", 'single')} style={{fontSize: "12px", fontWeight: "700", padding: "4px 10px", borderRadius: "5px"}}>
                  নির্দিষ্ট তারিখ
                </Button>
                <Button variant="unstyled" size="none" id={'memo-date-mode-range'} className={'btn btn-secondary btn-sm'} onClick={() => callGlobal("setMemoDateFilterMode", 'range')} style={{fontSize: "12px", fontWeight: "700", padding: "4px 10px", borderRadius: "5px"}}>
                  তারিখ সীমা (শুরু–শেষ)
                </Button>
              </div>
              <span id={'memo-active-date-badge'} style={{fontSize: "11.5px", fontWeight: "800", color: "#14532d", background: "#dcfce7", border: "1px solid #86efac", padding: "2px 8px", borderRadius: "9999px"}}>
                আজকের হিসাব
              </span>
            </div>
            <div id={'memo-single-date-wrap'} style={{display: "none", alignItems: "center", gap: "8px", flexWrap: "wrap"}}>
              <label htmlFor={'memo-single-date-input'} style={{fontSize: "12px", fontWeight: "700", color: "#166534", margin: "0"}}>তারিখ:</label>
              <Input unstyled type={'date'} id={'memo-single-date-input'} className={'input-text'} onChange={(e) => callGlobal("applyMemoSingleDate", e.currentTarget.value)} style={{padding: "4px 8px", fontSize: "12.5px", fontWeight: "700", border: "1px solid #86efac", borderRadius: "5px", background: "#ffffff", height: "32px"}} />
            </div>
            <div id={'memo-range-date-wrap'} style={{display: "none", alignItems: "center", gap: "6px", flexWrap: "wrap"}}>
              <label htmlFor={'memo-from-date-input'} style={{fontSize: "12px", fontWeight: "700", color: "#166534", margin: "0"}}>শুরু:</label>
              <Input unstyled type={'date'} id={'memo-from-date-input'} className={'input-text'} onChange={() => callGlobal("applyMemoDateRange")} style={{padding: "4px 8px", fontSize: "12.5px", fontWeight: "700", border: "1px solid #86efac", borderRadius: "5px", background: "#ffffff", height: "32px"}} />
              <label htmlFor={'memo-to-date-input'} style={{fontSize: "12px", fontWeight: "700", color: "#166534", margin: "0"}}>শেষ:</label>
              <Input unstyled type={'date'} id={'memo-to-date-input'} className={'input-text'} onChange={() => callGlobal("applyMemoDateRange")} style={{padding: "4px 8px", fontSize: "12.5px", fontWeight: "700", border: "1px solid #86efac", borderRadius: "5px", background: "#ffffff", height: "32px"}} />
            </div>
          </div>
          <div style={{flexShrink: "0"}}>
            <label className={'modal-label'} htmlFor={'memo-customer-search-input'} style={{marginBottom: "5px", fontWeight: "700", color: "#0f172a", fontSize: "13px"}}>
              পাইকারের নাম বা Customer Code দিয়ে খুঁজুন:
            </label>
            <Input unstyled type={'text'} id={'memo-customer-search-input'} className={'input-text'} placeholder={'পাইকারের নাম বা কোড (যেমন: 001)...'} autoComplete={'off'} onInput={(e) => callGlobal("handleMemoCustomerSearch", e.currentTarget.value)} style={{padding: "8px 12px", fontSize: "13.5px", width: "100%", boxSizing: "border-box"}} />
          </div>
          <div style={{display: "flex", flexDirection: "column", flexShrink: "0"}}>
            <div style={{fontSize: "12.5px", fontWeight: "700", color: "#166534", marginBottom: "5px", display: "flex", justifyContent: "space-between", alignItems: "center"}}>
              <span>পাইকার নির্বাচন করুন (ক্লিক করুন):</span>
              <span id={'memo-customer-count-badge'} style={{color: "#64748b", fontSize: "11.5px", fontWeight: "600"}}>লোড হচ্ছে...</span>
            </div>
            <div id={'memo-customer-results-list'} style={{maxHeight: "160px", overflowY: "auto", border: "1.5px solid #cbd5e1", borderRadius: "6px", background: "#f8fafc", padding: "6px", display: "flex", flexDirection: "column", gap: "5px"}}></div>
          </div>
          <div id={'memo-selected-customer-panel'} style={{flexShrink: "0", background: "#f0fdf4", border: "1.5px solid #86efac", borderRadius: "8px", padding: "10px 12px"}}>
            <div style={{fontSize: "13px", color: "#64748b", textAlign: "center", padding: "12px 10px"}}>
              তালিকা থেকে পাইকার নির্বাচন করুন
            </div>
          </div>
          {/*  POS Thermal Paper Size Selector  */}
          <div style={{marginTop: "6px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap", background: "#ffffff", border: "1.2px solid #86efac", borderRadius: "6px", padding: "6px 10px"}}>
            <div style={{fontSize: "12.5px", fontWeight: "700", color: "#166534"}}>
              <span>🖨️ পেপার সাইজ (POS থার্মাল):</span>
            </div>
            <div className={'memo-paper-toggle'} style={{display: "inline-flex", alignItems: "center", border: "1.5px solid #16a34a", borderRadius: "6px", overflow: "hidden", background: "#ffffff"}}>
              <Button variant="unstyled" size="none" id={'memo-paper-btn-58mm'} className={'memo-paper-btn'} onClick={() => callGlobal("setPosReceiptPaperSize", '58mm')} style={{border: "none", background: "transparent", color: "#166534", padding: "5px 12px", fontSize: "12px", fontWeight: "700", cursor: "pointer"}}>
                ৫৮ মিমি (58mm)
              </Button>
              <Button variant="unstyled" size="none" id={'memo-paper-btn-80mm'} className={'memo-paper-btn active'} onClick={() => callGlobal("setPosReceiptPaperSize", '80mm')} style={{border: "none", background: "#15803d", color: "#ffffff", padding: "5px 12px", fontSize: "12px", fontWeight: "700", cursor: "pointer"}}>
                ৮০ মিমি (80mm)
              </Button>
            </div>
          </div>
        </div>
        <div className={'modal-footer'} style={{display: "flex", justifyContent: "space-between", alignItems: "center"}}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} onClick={() => callGlobal("closeCustomerCashMemoModal")}>বন্ধ করুন</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} id={'btn-print-cash-memo'} onClick={() => callGlobal("confirmPrintCustomerCashMemo")} disabled style={{display: "inline-flex", alignItems: "center", gap: "6px", backgroundColor: "#15803d", fontWeight: "700"}}>
            <span id={'btn-print-cash-memo-icon'}>🖨️</span>
            <span id={'btn-print-cash-memo-text'}>প্রিন্ট ক্যাশ মেমো</span>
            <span id={'memo-paper-badge'} style={{background: "rgba(255,255,255,0.25)", color: "#ffffff", padding: "1px 6px", borderRadius: "4px", fontSize: "11px"}}>80mm</span>
          </Button>
        </div>
      </div>
    </div>
    </>
  );
}

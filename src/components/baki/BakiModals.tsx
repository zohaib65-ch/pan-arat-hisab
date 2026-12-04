'use client';

import { callGlobal } from '../../lib/globalActions';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Table, TableBody, TableHead, TableHeader, TableRow } from '../ui/table';

export function BakiModals() {
  return (
    <>
      {/*  ==============================================  */}
    {/*  MODAL: Detailed Due & Payment Form (বাকি ও জমা ছক - Reference 1)  */}
    {/*  ==============================================  */}
    <div className={'modal-overlay'} id={'baki-detail-modal'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "960px", width: "95%", maxHeight: "90vh", display: "flex", flexDirection: "column", padding: "0", overflow: "hidden", borderRadius: "8px"}}>
        {/*  Modal Header  */}
        <div className={'modal-header'} style={{background: "#f0fdf4", borderBottom: "1.5px solid #86efac", padding: "14px 20px", marginBottom: "0"}}>
          <div style={{display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap"}}>
            <div style={{fontSize: "19px", fontWeight: "800", color: "#14532d"}} id={'baki-modal-customer-name'}>
              পাইকারের নাম
            </div>
            <div style={{display: "flex", gap: "8px", flexWrap: "wrap", fontSize: "12.5px", fontWeight: "800"}}>
              <span id={'baki-modal-badge-due'} style={{background: "#fee2e2", color: "#b91c1c", border: "1px solid #fca5a5", padding: "2px 8px", borderRadius: "5px"}}>
                মোট বাকি: ৳ ০
              </span>
              <span id={'baki-modal-badge-paid'} style={{background: "#dcfce7", color: "#15803d", border: "1px solid #86efac", padding: "2px 8px", borderRadius: "5px"}}>
                মোট জমা: ৳ ০
              </span>
              <span id={'baki-modal-badge-balance'} style={{background: "#14532d", color: "#ffffff", padding: "2px 8px", borderRadius: "5px"}}>
                অবশিষ্ট বাকি: ৳ ০
              </span>
            </div>
          </div>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeBakiDetailModal")} title={'বন্ধ করুন'}>✕</Button>
        </div>

        {/*  Modal Body (Two Partitioned / Side-by-Side Tables)  */}
        <div className={'modal-body'} style={{padding: "16px 20px", overflowY: "auto", marginBottom: "0", display: "flex", flexDirection: "column", gap: "14px"}}>
          <div style={{display: "grid", gridTemplateColumns: "minmax(0, 1.15fr) minmax(0, 1fr)", gap: "16px", alignItems: "start"}}>
            {/*  Left Group: বাকি (Due Entries)  */}
            <div style={{background: "#ffffff", border: "1.5px solid #fca5a5", borderRadius: "8px", padding: "12px 14px", boxShadow: "0 1px 3px rgba(0,0,0,0.02)"}}>
              <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px", borderBottom: "1.5px solid #fee2e2", paddingBottom: "8px"}}>
                <div style={{display: "flex", alignItems: "center", gap: "6px"}}>
                  <span style={{fontSize: "15px"}}>🔴</span>
                  <strong style={{fontSize: "15.5px", color: "#991b1b"}}>বাকি বিবরণী (Due) (দাম)</strong>
                </div>
                <Button variant="unstyled" size="none" className={'btn btn-secondary btn-sm'} onClick={() => callGlobal("addWorkingDueRow")} style={{background: "#fef2f2", border: "1px solid #fca5a5", color: "#b91c1c", fontWeight: "700", fontSize: "12px"}}>
                  + রো যোগ করুন
                </Button>
              </div>
              <Table wrapperClassName="max-h-[340px] overflow-y-auto" className="cust-table w-full border-collapse">
                <TableHeader>
                  <TableRow style={{background: "#fef2f2", color: "#991b1b"}}>
                    <TableHead style={{width: "45px", textAlign: "center"}}>ক্রঃ</TableHead>
                    <TableHead style={{width: "120px", textAlign: "left"}}>তারিখ</TableHead>
                    <TableHead style={{width: "105px", textAlign: "right"}}>টাকা</TableHead>
                    <TableHead style={{textAlign: "left"}}>বিবরণ / নোট</TableHead>
                    <TableHead style={{width: "40px", textAlign: "center"}}>অ্যাকশন</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody id={'baki-modal-due-tbody'} />
              </Table>
            </div>

            {/*  Right Group: জমা (Payment / Collection Entries)  */}
            <div style={{background: "#ffffff", border: "1.5px solid #86efac", borderRadius: "8px", padding: "12px 14px", boxShadow: "0 1px 3px rgba(0,0,0,0.02)"}}>
              <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px", borderBottom: "1.5px solid #dcfce7", paddingBottom: "8px"}}>
                <div style={{display: "flex", alignItems: "center", gap: "6px"}}>
                  <span style={{fontSize: "15px"}}>🟢</span>
                  <strong style={{fontSize: "15.5px", color: "#166534"}}>জমা / আদায় বিবরণী (Payment)</strong>
                </div>
                <Button variant="unstyled" size="none" className={'btn btn-secondary btn-sm'} onClick={() => callGlobal("addWorkingPayRow")} style={{background: "#f0fdf4", border: "1px solid #86efac", color: "#166534", fontWeight: "700", fontSize: "12px"}}>
                  + রো যোগ করুন
                </Button>
              </div>
              <Table wrapperClassName="max-h-[340px] overflow-y-auto" className="cust-table w-full border-collapse">
                <TableHeader>
                  <TableRow style={{background: "#f0fdf4", color: "#166534"}}>
                    <TableHead style={{width: "120px", textAlign: "left"}}>তারিখ</TableHead>
                    <TableHead style={{width: "105px", textAlign: "right"}}>টাকা</TableHead>
                    <TableHead style={{textAlign: "left"}}>বিবরণ / নোট</TableHead>
                    <TableHead style={{width: "40px", textAlign: "center"}}>অ্যাকশন</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody id={'baki-modal-payment-tbody'} />
              </Table>
            </div>
          </div>
        </div>

        {/*  Modal Footer  */}
        <div className={'modal-footer'} style={{background: "#f8fafc", borderTop: "1.5px solid #cbd5e1", padding: "12px 20px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px"}}>
          <div style={{display: "flex", gap: "14px", alignItems: "center", fontSize: "13.5px", fontWeight: "700"}}>
            <span style={{color: "#64748b"}}>
              মোট বাকি: <strong id={'baki-modal-foot-due'} style={{color: "#dc2626"}}>৳ ০.০০</strong>
            </span>
            <span style={{color: "#64748b"}}>
              মোট জমা: <strong id={'baki-modal-foot-paid'} style={{color: "#059669"}}>৳ ০.০০</strong>
            </span>
            <span style={{color: "#14532d", fontSize: "14.5px", background: "#eefdf2", padding: "3px 8px", borderRadius: "4px", border: "1px solid #86efac"}}>
              অবশিষ্ট বাকি: <strong id={'baki-modal-foot-balance'} style={{color: "#15803d"}}>৳ ০.০০</strong>
            </span>
          </div>
          <div style={{display: "flex", gap: "10px", alignItems: "center"}}>
            <Button variant="unstyled" size="none" className={'btn btn-secondary'} onClick={() => callGlobal("closeBakiDetailModal")} style={{fontWeight: "600", padding: "8px 16px"}}>
              বাতিল
            </Button>
            <Button variant="unstyled" size="none" className={'btn btn-primary'} onClick={() => callGlobal("saveWorkingLedger")} style={{padding: "8px 20px", fontSize: "14px", fontWeight: "800", backgroundColor: "#15803d", borderColor: "#14532d"}}>
              হিসাব সংরক্ষণ করুন
            </Button>
          </div>
        </div>
      </div>
    </div>

    {/*  ==============================================  */}
    {/*  MODAL: Baki Delete Confirmation                 */}
    {/*  ==============================================  */}
    <div className={'modal-overlay'} id={'modal-baki-delete-confirm'} onClick={(e) => { if (e.target === e.currentTarget) callGlobal("closeBakiDeleteModal"); }} style={{zIndex: "1050"}}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "420px", textAlign: "center", borderRadius: "8px"}}>
        <div className={'modal-header'} style={{background: "#fef2f2", borderBottom: "1.5px solid #fecaca", padding: "12px 16px"}}>
          <span style={{color: "#dc2626", fontWeight: "800", fontSize: "16px", display: "flex", alignItems: "center", gap: "6px"}}>
            <span>⚠️</span>
            <span>ডিলিট নিশ্চিতকরণ</span>
          </span>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeBakiDeleteModal")}>✕</Button>
        </div>
        <div className={'modal-body'} style={{padding: "20px 16px"}}>
          <div style={{fontSize: "38px", marginBottom: "10px"}}>🗑️</div>
          <p id={'baki-delete-confirm-text'} style={{fontSize: "15px", color: "#1e293b", fontWeight: "700", lineHeight: "1.5", margin: "0"}}>
            আপনি কি নিশ্চিত যে এই বাকি হিসাবটি ডিলিট করতে চান?
          </p>
          <div id={'baki-delete-item-preview'} style={{marginTop: "10px", fontSize: "13px", color: "#64748b", fontWeight: "600"}}></div>
        </div>
        <div className={'modal-footer'} style={{padding: "12px 16px", background: "#f8fafc", borderTop: "1px solid #e2e8f0", display: "flex", gap: "10px"}}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} style={{flex: "1", padding: "9px 16px", fontWeight: "700", fontSize: "13.5px"}} onClick={() => callGlobal("closeBakiDeleteModal")}>
            বাতিল করুন
          </Button>
          <Button variant="unstyled" size="none" className={'btn'} id={'btn-confirm-baki-delete'} style={{flex: "1", padding: "9px 16px", background: "#dc2626", color: "#ffffff", fontWeight: "700", fontSize: "13.5px", border: "none", borderRadius: "4px", cursor: "pointer"}} onClick={() => callGlobal("confirmBakiDeleteAction")}>
            হ্যাঁ, ডিলিট করুন
          </Button>
        </div>
      </div>
    </div>

    {/*  ==============================================  */}
    {/*  MODAL: Add Manual Due (নতুন ম্যানুয়াল বাকি)     */}
    {/*  ==============================================  */}
    <div className={'modal-overlay'} id={'add-manual-due-modal'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "440px"}}>
        <div className={'modal-header'}>
          <span>নতুন ম্যানুয়াল বাকি এন্ট্রি</span>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeManualDueModal")}>✕</Button>
        </div>
        <div className={'modal-body'}>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'manual-due-cust-select'}>পাইকার নির্বাচন করুন <span className={'req'}>*</span></label>
            <select id={'manual-due-cust-select'} className={'input-text'} style={{fontWeight: "600", cursor: "pointer"}}></select>
          </div>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'manual-due-date-input'}>তারিখ <span className={'req'}>*</span></label>
            <Input unstyled type={'text'} id={'manual-due-date-input'} className={'input-text'} placeholder={'তারিখ'} />
          </div>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'manual-due-amount-input'}>টাকার পরিমাণ (৳) <span className={'req'}>*</span></label>
            <Input unstyled type={'text'} inputMode={'decimal'} id={'manual-due-amount-input'} className={'input-text'} placeholder={'যেমন: ৫০০০'} style={{fontSize: "16px", fontWeight: "800", color: "#b91c1c"}} />
          </div>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'manual-due-desc-input'}>বিবরণ / কারণ</label>
            <Input unstyled type={'text'} id={'manual-due-desc-input'} className={'input-text'} placeholder={'যেমন: পূর্বের বকেয়া জের / বিশেষ ধারের বাকি'} />
          </div>
        </div>
        <div className={'modal-footer'}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} onClick={() => callGlobal("closeManualDueModal")}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} onClick={() => callGlobal("confirmAddManualDue")} style={{background: "#15803d", fontWeight: "700"}}>
            বাকি যোগ করুন
          </Button>
        </div>
      </div>
    </div>

    {/*  ==============================================  */}
    {/*  MODAL: Add Payment / Collection (টাকা জমা / আদায়)  */}
    {/*  ==============================================  */}
    <div className={'modal-overlay'} id={'add-payment-modal'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "440px"}}>
        <div className={'modal-header'}>
          <span style={{color: "#14532d"}}>টাকা জমা / আদায় গ্রহণ</span>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeAddPaymentModal")}>✕</Button>
        </div>
        <div className={'modal-body'}>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'payment-cust-select'}>পাইকার নির্বাচন করুন <span className={'req'}>*</span></label>
            <select id={'payment-cust-select'} className={'input-text'} style={{fontWeight: "600", cursor: "pointer"}}></select>
          </div>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'payment-date-input'}>তারিখ <span className={'req'}>*</span></label>
            <Input unstyled type={'text'} id={'payment-date-input'} className={'input-text'} placeholder={'তারিখ'} />
          </div>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'payment-amount-input'}>জমার পরিমাণ (৳) <span className={'req'}>*</span></label>
            <Input unstyled type={'text'} inputMode={'decimal'} id={'payment-amount-input'} className={'input-text'} placeholder={'যেমন: ৩০০০'} style={{fontSize: "16px", fontWeight: "800", color: "#15803d"}} />
          </div>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'payment-desc-input'}>জমার মাধ্যম / বিবরণ</label>
            <Input unstyled type={'text'} id={'payment-desc-input'} className={'input-text'} placeholder={'যেমন: নগদ ক্যাশ জমা / বিকাশ / ব্যাংক'} />
          </div>
        </div>
        <div className={'modal-footer'}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} onClick={() => callGlobal("closeAddPaymentModal")}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} onClick={() => callGlobal("confirmAddPayment")} style={{background: "#15803d", fontWeight: "700"}}>
            জমা সম্পন্ন করুন
          </Button>
        </div>
      </div>
    </div>

    {/*  ==============================================  */}
    {/*  MODAL: Cash Receipt (পাইকারের নগদ জমা)           */}
    {/*  ==============================================  */}
    <div className={'modal-overlay'} id={'modal-wholesaler-statement'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "480px"}}>
        <div className={'modal-header'} style={{background: "#f0fdf4", borderBottom: "1.5px solid #86efac"}}>
          <div style={{display: "flex", alignItems: "center", gap: "8px"}}>
            <span style={{fontSize: "20px"}}>🖨️</span>
            <span style={{fontWeight: "800", color: "#14532d", fontSize: "16px"}}>পাইকার স্টেটমেন্ট প্রিন্ট</span>
          </div>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeWholesalerStatementModal")}>✕</Button>
        </div>
        <div className={'modal-body'} style={{padding: "16px"}}>
          {/*  Customer info chip  */}
          <div id={'statement-customer-info-box'} style={{background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: "6px", padding: "10px 12px", marginBottom: "14px"}}>
            <div style={{fontWeight: "800", color: "#0f172a", fontSize: "14.5px"}} id={'statement-customer-name'}>পাইকারের নাম</div>
            <div style={{fontSize: "12px", color: "#64748b", fontWeight: "600", marginTop: "2px"}} id={'statement-customer-details'}>কোড: ০০১ • ঠিকানা • মোবাইল</div>
          </div>

          <div style={{fontSize: "13.5px", fontWeight: "700", color: "#0f172a", marginBottom: "8px"}}>
            স্টেটমেন্টের ধরন নির্বাচন করুন:
          </div>

          {/*  Radio Options  */}
          <div style={{display: "flex", flexDirection: "column", gap: "10px", marginBottom: "14px"}}>
            <label style={{display: "flex", alignItems: "flex-start", gap: "10px", padding: "10px 12px", border: "1.5px solid #86efac", background: "#f0fdf4", borderRadius: "6px", cursor: "pointer"}}>
              <Input unstyled type={'radio'} name={'statement-option'} defaultValue={'all'} id={'statement-opt-all'} defaultChecked onChange={() => callGlobal("handleStatementOptionChange", 'all')} style={{marginTop: "3px"}} />
              <div>
                <strong style={{fontSize: "13.5px", color: "#14532d"}}>অপশন A: সম্পূর্ণ স্টেটমেন্ট</strong>
                <div style={{fontSize: "11.5px", color: "#475569", marginTop: "2px"}}>
                  শুরু থেকে আজ পর্যন্ত সকল বাকি ও জমা লেনদেনের ক্রমানুসারে পূর্ণাঙ্গ খতিয়ান ও রানিং ব্যালেন্স।
                </div>
              </div>
            </label>

            <label style={{display: "flex", alignItems: "flex-start", gap: "10px", padding: "10px 12px", border: "1.5px solid #cbd5e1", background: "#ffffff", borderRadius: "6px", cursor: "pointer"}}>
              <Input unstyled type={'radio'} name={'statement-option'} defaultValue={'single_day'} id={'statement-opt-single'} onChange={() => callGlobal("handleStatementOptionChange", 'single_day')} style={{marginTop: "3px"}} />
              <div>
                <strong style={{fontSize: "13.5px", color: "#0f172a"}}>অপশন B: নির্দিষ্ট দিনের স্টেটমেন্ট</strong>
                <div style={{fontSize: "11.5px", color: "#475569", marginTop: "2px"}}>
                  নির্বাচিত নির্দিষ্ট দিনের লেনদেন, পূর্বের জের, দিনের মোট বাকি, দিনের মোট জমা ও দিনের শেষে অবশিষ্ট পাওনা।
                </div>
              </div>
            </label>
          </div>

          {/*  Single Day Picker Container (hidden by default)  */}
          <div id={'statement-single-day-box'} style={{display: "none", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "6px", padding: "12px", marginBottom: "10px"}}>
            <label className={'modal-label'} htmlFor={'statement-date-input'} style={{fontSize: "12.5px", fontWeight: "700", color: "#92400e", marginBottom: "4px"}}>
              স্টেটমেন্টের তারিখ (DD/MM/YYYY):
            </label>
            <Input unstyled type={'text'} id={'statement-date-input'} className={'input-text'} placeholder={'যেমন: ২৩/০৩/২০২৬'} style={{fontWeight: "700", fontSize: "13.5px"}} />
          </div>
        </div>
        <div className={'modal-footer'} style={{display: "flex", justifyContent: "flex-end", gap: "10px"}}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} onClick={() => callGlobal("closeWholesalerStatementModal")}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} onClick={() => callGlobal("handlePrintWholesalerStatement")} style={{background: "#15803d", borderColor: "#14532d", fontWeight: "800", display: "inline-flex", alignItems: "center", gap: "6px"}}>
            🖨️ প্রিন্ট করুন
          </Button>
        </div>
      </div>
    </div>

    {/*  ==============================================  */}
    {/*  MODAL: Cash Delete Confirmation                  */}
    {/*  ==============================================  */}
    <div className={'modal-overlay'} id={'modal-legacy-import'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "900px", width: "95%", maxHeight: "90vh", display: "flex", flexDirection: "column", padding: "0", overflow: "hidden", borderRadius: "8px"}}>
        <div className={'modal-header'} style={{background: "#f0fdf4", borderBottom: "1.5px solid #86efac", padding: "14px 20px"}}>
          <div style={{display: "flex", alignItems: "center", gap: "8px"}}>
            <span style={{fontSize: "20px"}}>📥</span>
            <span style={{fontSize: "17px", fontWeight: "800", color: "#14532d"}}>amararot.com থেকে কপি-পেস্ট ইমপোর্ট (বাকি ও জমা)</span>
          </div>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeLegacyImportModal")}>✕</Button>
        </div>
        <div className={'modal-body'} style={{padding: "16px 20px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "14px"}}>
          {/*  Controls row  */}
          <div style={{display: "grid", gridTemplateColumns: "minmax(0, 1.2fr) minmax(0, 1fr)", gap: "12px"}}>
            <div className={'form-group'}>
              <label className={'modal-label'} htmlFor={'import-customer-select'}>১. পাইকার নির্বাচন বা অনুসন্ধান <span className={'req'}>*</span></label>
              <Input unstyled type={'text'} id={'import-customer-search-input'} className={'input-text'} placeholder={'পাইকারের নাম বা কোড (যেমন: ১ বা 1) লিখে খুঁজুন...'} onInput={(e) => callGlobal("handleLegacyImportCustSearch", e.currentTarget.value)} style={{marginBottom: "6px", fontSize: "12.5px", padding: "6px 10px", borderColor: "#86efac"}} />
              <select id={'import-customer-select'} className={'input-text'} style={{fontWeight: "700", cursor: "pointer"}} onChange={(e) => callGlobal("handleImportCustomerChange", e.currentTarget.value)}></select>
            </div>
            <div className={'form-group'}>
              <label className={'modal-label'}>২. হিসাবের ধরন নির্ধারণ করুন <span className={'req'}>*</span></label>
              <div style={{display: "flex", gap: "8px", marginTop: "2px"}}>
                <Button variant="unstyled" size="none" id={'import-type-btn-due'} onClick={() => callGlobal("setLegacyImportType", 'due')} style={{flex: "1", padding: "8px 10px", borderRadius: "6px", fontWeight: "800", fontSize: "13.5px", cursor: "pointer", border: "2px solid #ef4444", background: "#fee2e2", color: "#b91c1c"}}>
                  🔴 বাকি (Due)
                </Button>
                <Button variant="unstyled" size="none" id={'import-type-btn-payment'} onClick={() => callGlobal("setLegacyImportType", 'payment')} style={{flex: "1", padding: "8px 10px", borderRadius: "6px", fontWeight: "700", fontSize: "13.5px", cursor: "pointer", border: "1.5px solid #cbd5e1", background: "#ffffff", color: "#475569"}}>
                  🟢 জমা (Payment)
                </Button>
              </div>
            </div>
          </div>

          {/*  Paste Box  */}
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'import-paste-textarea'} style={{display: "flex", justifyContent: "space-between", alignItems: "center"}}>
              <span>৩. amararot.com থেকে কপি করা টেক্সট এখানে পেস্ট করুন:</span>
              <span style={{fontSize: "11.5px", color: "#64748b", fontWeight: "500"}}>(ব্লক বা টেবিল উভয় ফরম্যাট সমর্থিত)</span>
            </label>
            <textarea id={'import-paste-textarea'} rows={5} className={'input-text'} style={{fontFamily: "monospace", fontSize: "12.5px", lineHeight: "1.45", resize: "vertical"}} placeholder={'তারিখ: 15/01/2026\nটাকা: 5000\nবিবরণ: পূর্বের বকেয়া\n\nবা টেবিল সারি পেস্ট করুন...'}></textarea>
            <div style={{display: "flex", justifyContent: "flex-end", marginTop: "6px"}}>
              <Button variant="unstyled" size="none" className={'btn btn-secondary'} onClick={() => callGlobal("parseAndValidatePastedText")} style={{background: "#ffffff", border: "1.5px solid #0f172a", color: "#0f172a", fontWeight: "700", fontSize: "13px", padding: "6px 14px"}}>
                🔍 পার্স ও যাচাই করুন
              </Button>
            </div>
          </div>

          {/*  Preview & Edit Table Section  */}
          <div id={'import-preview-section'} style={{display: "none", borderTop: "1.5px solid #e2e8f0", paddingTop: "12px"}}></div>
        </div>
        <div className={'modal-footer'} style={{padding: "12px 20px", background: "#f8fafc", borderTop: "1.5px solid #cbd5e1", display: "flex", justifyContent: "flex-end", gap: "10px"}}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} onClick={() => callGlobal("closeLegacyImportModal")}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} id={'btn-confirm-legacy-import'} onClick={() => callGlobal("confirmSaveLegacyImport")} disabled style={{background: "#15803d", borderColor: "#14532d", fontWeight: "800", padding: "8px 18px"}}>
            সংরক্ষণ ও নিশ্চিত করুন
          </Button>
        </div>
      </div>
    </div>

    {/*  Modal: Legacy Import Result Modal  */}
    <div className={'modal-overlay'} id={'modal-legacy-import-result'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "500px"}}>
        <div className={'modal-header'} style={{background: "#f0fdf4", borderBottom: "1.5px solid #86efac"}}>
          <span style={{fontWeight: "800", color: "#14532d", fontSize: "16px"}}>ইমপোর্ট সম্পন্ন বিবরণী</span>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeImportResultModal")}>✕</Button>
        </div>
        <div className={'modal-body'} id={'import-result-modal-body'} style={{padding: "16px"}}></div>
        <div className={'modal-footer'}>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} onClick={() => callGlobal("closeImportResultModal")} style={{background: "#15803d", fontWeight: "700"}}>ঠিক আছে</Button>
        </div>
      </div>
    </div>

    {/*  ==============================================  */}
    {/*  MODAL: Bulk Customer Import (Excel / CSV / Paste)  */}
    {/*  ==============================================  */}
    </>
  );
}

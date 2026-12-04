'use client';

import { callGlobal } from '../../lib/globalActions';
import { Button } from '../ui/button';
import { Input } from '../ui/input';

export function CashModals() {
  return (
    <>
      <div className={'modal-overlay'} id={'modal-cash-receipt'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "460px"}}>
        <div className={'modal-header'}>
          <span id={'modal-cash-receipt-title'} style={{color: "#14532d", fontWeight: "700"}}>পাইকারের নতুন জমা এন্ট্রি</span>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeCashReceiptModal")}>✕</Button>
        </div>
        <div className={'modal-body'}>
          <div className={'form-group'} style={{position: "relative"}}>
            <label className={'modal-label'} htmlFor={'cash-receipt-cust-search'}>পাইকার খুঁজুন বা নির্বাচন করুন <span className={'req'}>*</span></label>
            <Input unstyled type={'text'} id={'cash-receipt-cust-search'} className={'input-text'} placeholder={'পাইকারের নাম, কোড (১ বা 1) বা ঠিকানা লিখে খুঁজুন...'} autoComplete={'off'} onInput={(e) => callGlobal("handleCashReceiptCustSearch", e.currentTarget.value)} style={{fontSize: "13.5px", padding: "8px 12px", border: "1.5px solid #86efac"}} />
            {/*  Search Results Autocomplete Dropdown  */}
            <div id={'cash-receipt-cust-results'} style={{display: "none", position: "absolute", top: "100%", left: "0", right: "0", zIndex: "100", maxHeight: "180px", overflowY: "auto", border: "1.5px solid #86efac", borderRadius: "6px", background: "#ffffff", padding: "4px", boxShadow: "0 4px 14px rgba(0,0,0,0.12)"}}></div>
            {/*  Selected Customer Display Card  */}
            <div id={'cash-receipt-selected-cust-display'} style={{display: "none", marginTop: "6px", background: "#f0fdf4", border: "1.5px solid #86efac", borderRadius: "6px", padding: "8px 12px", justifyContent: "space-between", alignItems: "center"}}></div>
            {/*  Accessible / Alternative Select Dropdown  */}
            <div style={{marginTop: "6px"}}>
              <select id={'cash-receipt-cust-select'} className={'input-text'} style={{fontWeight: "600", cursor: "pointer", fontSize: "12.5px", color: "#475569"}} onChange={(e) => callGlobal("handleCashReceiptSelectChange", e.currentTarget.value)}></select>
            </div>
          </div>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'cash-receipt-date-input'}>তারিখ <span className={'req'}>*</span></label>
            <Input unstyled type={'text'} id={'cash-receipt-date-input'} className={'input-text'} placeholder={'তারিখ'} />
          </div>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'cash-receipt-amount-input'}>জমার পরিমাণ (৳) <span className={'req'}>*</span></label>
            <Input unstyled type={'text'} inputMode={'decimal'} id={'cash-receipt-amount-input'} className={'input-text'} placeholder={'যেমন: ১৫০০০'} style={{fontSize: "16px", fontWeight: "800", color: "#15803d"}} />
          </div>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'cash-receipt-desc-input'}>বিবরণ / নোট</label>
            <Input unstyled type={'text'} id={'cash-receipt-desc-input'} className={'input-text'} placeholder={'যেমন: নগদ আদায় / ব্যাংক জমা / চেক'} />
          </div>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'cash-receipt-status-select'}>স্ট্যাটাস</label>
            <select id={'cash-receipt-status-select'} className={'input-text'} style={{fontWeight: "600", cursor: "pointer"}}>
              <option value={'received'}>আদায়কৃত (নগদ টাকা হাতে পাওয়া গেছে)</option>
              <option value={'pending'}>অপেক্ষমাণ (চেক বা বাকি আদায় প্রক্রিয়াধীন)</option>
            </select>
          </div>
        </div>
        <div className={'modal-footer'}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} onClick={() => callGlobal("closeCashReceiptModal")}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} onClick={() => callGlobal("confirmSaveCashReceipt")} style={{background: "#15803d", fontWeight: "700"}}>
            জমা সংরক্ষণ করুন
          </Button>
        </div>
      </div>
    </div>

    {/*  ==============================================  */}
    {/*  MODAL: Cash Expense (দৈনিক আড়ত খরচ - ৩টি বিভাগ)   */}
    {/*  ==============================================  */}
    <div className={'modal-overlay'} id={'modal-cash-expense'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "480px"}}>
        <div className={'modal-header'}>
          <span id={'modal-cash-expense-title'} style={{color: "#9f1239", fontWeight: "700"}}>নতুন খরচ / লেনদেন যোগ করুন</span>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeCashExpenseModal")}>✕</Button>
        </div>
        <div className={'modal-body'}>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'cash-expense-type-select'}>খরচের বিভাগ <span className={'req'}>*</span></label>
            <select id={'cash-expense-type-select'} className={'input-text'} style={{fontWeight: "700", cursor: "pointer"}} onChange={(e) => callGlobal("handleExpenseTypeSelectChange", e.currentTarget.value)}>
              <option value={'daily'}>বিভাগ ১: দৈনিক খরচ (চা, নাস্তা, কুলি, বিল ইত্যাদি)</option>
              <option value={'howlad'}>বিভাগ ২: হাওলাত (পাইকার/স্টাফ/অন্যান্য ধার)</option>
              <option value={'chalan_payment'}>বিভাগ ৩: চালান পেমেন্ট (বেপারি/চালান নগদ পরিশোধ)</option>
            </select>
          </div>
          <div className={'form-group'} id={'cash-expense-cat-group'}>
            <label className={'modal-label'} htmlFor={'cash-expense-cat-select'}>খরচের খাত <span className={'req'}>*</span></label>
            <select id={'cash-expense-cat-select'} className={'input-text'} style={{fontWeight: "600", cursor: "pointer"}}>
              <option value={'নাস্তা ও চা'}>নাস্তা ও চা</option>
              <option value={'কুলি ও লেবার'}>কুলি ও লেবার</option>
              <option value={'পরিবহন ও ভাড়া'}>পরিবহন ও গাড়ি ভাড়া</option>
              <option value={'দোকান ভাড়া'}>দোকান ভাড়া</option>
              <option value={'বিদ্যুৎ ও বিল'}>বিদ্যুৎ ও অন্যান্য বিল</option>
              <option value={'স্টেশনারি ও খাতা'}>স্টেশনারি ও খাতা</option>
              <option value={'মেরামত ও রক্ষণাবেক্ষণ'}>মেরামত ও রক্ষণাবেক্ষণ</option>
              <option value={'বিবিধ খরচ'}>বিবিধ খরচ</option>
            </select>
          </div>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'cash-expense-date-input'}>তারিখ <span className={'req'}>*</span></label>
            <Input unstyled type={'text'} id={'cash-expense-date-input'} className={'input-text'} placeholder={'DD/MM/YYYY'} />
          </div>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'cash-expense-amount-input'}>টাকার পরিমাণ (৳) <span className={'req'}>*</span></label>
            <Input unstyled type={'text'} inputMode={'decimal'} id={'cash-expense-amount-input'} className={'input-text'} placeholder={'যেমন: ৩৫০'} style={{fontSize: "16px", fontWeight: "800", color: "#be123c"}} />
          </div>
          <div className={'form-group'}>
            <label className={'modal-label'} id={'cash-expense-desc-label'} htmlFor={'cash-expense-desc-input'}>বিস্তারিত বিবরণ</label>
            <Input unstyled type={'text'} id={'cash-expense-desc-input'} className={'input-text'} placeholder={'যেমন: সকালের চা ও বিস্কুট'} />
          </div>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'cash-expense-note-input'}>মন্তব্য / অতিরিক্ত নোট <span className={'opt'}>(ঐচ্ছিক)</span></label>
            <Input unstyled type={'text'} id={'cash-expense-note-input'} className={'input-text'} placeholder={'প্রয়োজনীয় অতিরিক্ত মন্তব্য...'} />
          </div>
        </div>
        <div className={'modal-footer'}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} onClick={() => callGlobal("closeCashExpenseModal")}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} onClick={() => callGlobal("confirmSaveCashExpense")} style={{background: "#be123c", borderColor: "#9f1239", fontWeight: "700"}}>
            সংরক্ষণ করুন
          </Button>
        </div>
      </div>
    </div>

    {/*  ==============================================  */}
    {/*  MODAL: Wholesaler Statement Print Options      */}
    {/*  ==============================================  */}
    <div className={'modal-overlay'} id={'modal-cash-delete-confirm'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "400px"}}>
        <div className={'modal-header'}>
          <span style={{color: "#dc2626", fontWeight: "700"}}>মুছে ফেলা নিশ্চিতকরণ</span>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeCashDeleteModal")}>✕</Button>
        </div>
        <div className={'modal-body'}>
          <div style={{fontSize: "32px", textAlign: "center", marginBottom: "8px"}}>🗑️</div>
          <p id={'cash-delete-confirm-text'} style={{fontSize: "14.5px", color: "#0f172a", fontWeight: "600", textAlign: "center", lineHeight: "1.5"}}>
            আপনি কি নিশ্চিত যে এই এন্ট্রিটি মুছে ফেলতে চান?
          </p>
        </div>
        <div className={'modal-footer'} style={{gap: "10px"}}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} style={{flex: "1"}} onClick={() => callGlobal("closeCashDeleteModal")}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn'} style={{flex: "1", background: "#dc2626", color: "#ffffff", fontWeight: "700", border: "none", borderRadius: "4px", cursor: "pointer"}} onClick={() => callGlobal("confirmDeleteCashItem")}>ডিলিট</Button>
        </div>
      </div>
    </div>

    {/*  ==============================================  */}
    {/*  MODAL: Correct Kotiyan Transfer Date            */}
    {/*  ==============================================  */}
    </>
  );
}

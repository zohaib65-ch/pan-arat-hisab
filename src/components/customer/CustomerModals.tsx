'use client';

import { callGlobal } from '../../lib/globalActions';
import { Button } from '../ui/button';
import { Input } from '../ui/input';

export function CustomerModals() {
  return (
    <>
      {/*  Modal: Add New Customer  */}
    <div className={'modal-overlay'} id={'add-customer-modal'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'}>
        <div className={'modal-header'}>
          <span>নতুন পার্টি যোগ করুন</span>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeAddCustomerModal")}>✕</Button>
        </div>
        <div className={'modal-body'}>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'cust-new-name'}>পার্টির নাম <span className={'req'}>*</span></label>
            <Input unstyled type={'text'} id={'cust-new-name'} className={'input-text'} placeholder={'পার্টির পূর্ণ নাম লিখুন'} />
          </div>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'cust-new-address'}>ঠিকানা <span className={'opt'}>(ঐচ্ছিক)</span></label>
            <Input unstyled type={'text'} id={'cust-new-address'} className={'input-text'} placeholder={'দোকান বা বাজারের ঠিকানা'} />
          </div>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'cust-new-mobile'}>মোবাইল নম্বর <span className={'opt'}>(ঐচ্ছিক)</span></label>
            <Input unstyled type={'text'} id={'cust-new-mobile'} className={'input-text'} placeholder={'যেমন: 017XXXXXXXX'} />
          </div>
        </div>
        <div className={'modal-footer'}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} onClick={() => callGlobal("closeAddCustomerModal")}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} onClick={() => callGlobal("confirmAddCustomer")}>যোগ করুন</Button>
        </div>
      </div>
    </div>

    {/*  Modal: Edit Customer  */}
    <div className={'modal-overlay'} id={'edit-customer-modal'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'}>
        <div className={'modal-header'}>
          <span>পার্টির তথ্য সম্পাদনা</span>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeEditCustomerModal")}>✕</Button>
        </div>
        <div className={'modal-body'}>
          <Input unstyled type={'hidden'} id={'cust-edit-id'} />
          <div className={'form-group'}>
            <label className={'modal-label'}>পার্টি কোড</label>
            <Input unstyled type={'text'} id={'cust-edit-code'} className={'input-text'} disabled style={{backgroundColor: "#f1f5f9", color: "#475569", fontWeight: "600"}} />
          </div>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'cust-edit-name'}>পার্টির নাম <span className={'req'}>*</span></label>
            <Input unstyled type={'text'} id={'cust-edit-name'} className={'input-text'} placeholder={'পার্টির নাম'} />
          </div>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'cust-edit-address'}>ঠিকানা</label>
            <Input unstyled type={'text'} id={'cust-edit-address'} className={'input-text'} placeholder={'ঠিকানা'} />
          </div>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'cust-edit-mobile'}>মোবাইল</label>
            <Input unstyled type={'text'} id={'cust-edit-mobile'} className={'input-text'} placeholder={'মোবাইল'} />
          </div>
          <div className={'form-group'}>
            <label className={'modal-label'} htmlFor={'cust-edit-status'}>অবস্থা</label>
            <select id={'cust-edit-status'} className={'input-text'} style={{cursor: "pointer"}}>
              <option value={'active'}>সক্রিয়</option>
              <option value={'inactive'}>নিষ্ক্রিয়</option>
            </select>
          </div>
        </div>
        <div className={'modal-footer'}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} onClick={() => callGlobal("closeEditCustomerModal")}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} onClick={() => callGlobal("confirmEditCustomer")}>সংরক্ষণ করুন</Button>
        </div>
      </div>
    </div>

    {/*  Modal: View Customer Details  */}
    <div className={'modal-overlay'} id={'view-customer-modal'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'}>
        <div className={'modal-header'}>
          <span>পার্টির বিস্তারিত তথ্য</span>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeViewCustomerModal")}>✕</Button>
        </div>
        <div className={'modal-body'}>
          <div className={'detail-grid'}>
            <div className={'detail-item'}>
              <span className={'detail-lbl'}>কোড</span>
              <span className={'detail-val'} id={'view-cust-code'}>-</span>
            </div>
            <div className={'detail-item'}>
              <span className={'detail-lbl'}>অবস্থা</span>
              <span className={'detail-val'} id={'view-cust-status'}>-</span>
            </div>
            <div className={'detail-item'} style={{gridColumn: "span 2"}}>
              <span className={'detail-lbl'}>নাম</span>
              <span className={'detail-val'} id={'view-cust-name'} style={{fontSize: "16px", color: "#0284c7"}}>-</span>
            </div>
            <div className={'detail-item'}>
              <span className={'detail-lbl'}>মোবাইল</span>
              <span className={'detail-val'} id={'view-cust-mobile'}>-</span>
            </div>
            <div className={'detail-item'}>
              <span className={'detail-lbl'}>ঠিকানা</span>
              <span className={'detail-val'} id={'view-cust-address'}>-</span>
            </div>
            <div className={'detail-item'} style={{gridColumn: "span 2"}}>
              <span className={'detail-lbl'}>নিবন্ধন তারিখ</span>
              <span className={'detail-val'} id={'view-cust-created'}>-</span>
            </div>
          </div>
          <div style={{marginTop: "6px", padding: "12px", backgroundColor: "#f0f9ff", border: "1px solid #bae6fd", borderRadius: "6px"}}>
            <div style={{fontSize: "12px", color: "#0369a1", fontWeight: "600", marginBottom: "4px"}}>আজকের লেনদেন পরিসংখ্যান:</div>
            <div style={{display: "flex", justifyContent: "space-between", fontSize: "13.5px", color: "#0f172a"}}>
              <span>মোট এন্ট্রি: <strong id={'view-cust-trx-count'}>০</strong> টি</span>
              <span>মোট টাকা: <strong id={'view-cust-trx-total'} style={{color: "#0284c7"}}>৳ ০.০০</strong></span>
            </div>
          </div>
        </div>
        <div className={'modal-footer'}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} onClick={() => callGlobal("closeViewCustomerModal")}>বন্ধ করুন</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} id={'view-cust-edit-btn'} onClick={() => callGlobal("openEditCustomerModalFromView")}>সম্পাদনা</Button>
        </div>
      </div>
    </div>

    {/*  Modal: Delete Wholesaler Confirmation  */}
    <div className={'modal-overlay'} id={'delete-customer-modal'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "400px"}}>
        <div className={'modal-header'}>
          <span style={{color: "#dc2626", fontWeight: "700"}}>পাইকার মুছে ফেলা নিশ্চিতকরণ</span>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeDeleteCustomerModal")}>✕</Button>
        </div>
        <div className={'modal-body'}>
          <div style={{fontSize: "32px", textAlign: "center", marginBottom: "8px"}}>⚠️</div>
          <p style={{fontSize: "15px", color: "#0f172a", fontWeight: "700", textAlign: "center", lineHeight: "1.5", marginBottom: "8px"}}>
            আপনি কি নিশ্চিত যে এই পাইকারকে মুছে ফেলতে চান?
          </p>
          <div id={'delete-customer-info'} style={{fontSize: "13.5px", color: "#475569", textAlign: "center", marginBottom: "8px", background: "#f8fafc", padding: "10px", borderRadius: "6px", border: "1px solid #e2e8f0"}}>
          </div>
          <p style={{fontSize: "12px", color: "#64748b", textAlign: "center", lineHeight: "1.4"}}>
            (পূর্ববর্তী সকল হিসাব, ক্যাশ মেমো ও লেনদেনের ইতিহাস সম্পূর্ণ অক্ষুণ্ণ ও সংরক্ষিত থাকবে)
          </p>
          <Input unstyled type={'hidden'} id={'cust-delete-id'} />
        </div>
        <div className={'modal-footer'} style={{gap: "10px"}}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} style={{flex: "1", padding: "9px 16px", fontSize: "14px"}} onClick={() => callGlobal("closeDeleteCustomerModal")}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn'} id={'btn-confirm-delete-cust'} style={{flex: "1", padding: "9px 16px", fontSize: "14px", background: "#dc2626", color: "#ffffff", fontWeight: "700", border: "none", borderRadius: "4px", cursor: "pointer"}} onClick={() => callGlobal("confirmDeleteCustomer")}>ডিলিট</Button>
        </div>
      </div>
    </div>

    <div className={'modal-overlay'} id={'modal-customer-import'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "960px", width: "95%", maxHeight: "90vh", display: "flex", flexDirection: "column", padding: "0", overflow: "hidden", borderRadius: "8px"}}>
        <div className={'modal-header'} style={{background: "#f0fdf4", borderBottom: "1.5px solid #86efac", padding: "14px 20px"}}>
          <div style={{display: "flex", alignItems: "center", gap: "8px"}}>
            <span style={{fontSize: "20px"}}>📥</span>
            <div>
              <span style={{fontSize: "17px", fontWeight: "800", color: "#14532d"}}>পাইকার বাল্ক ইমপোর্ট (Bulk Customer Import)</span>
              <div style={{fontSize: "12px", color: "#166534", fontWeight: "600", marginTop: "1px"}}>amararot.com, Excel (.xlsx) অথবা CSV ফাইল থেকে এক ক্লিকে পাইকার তালিকা যুক্ত করুন</div>
            </div>
          </div>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeCustomerImportModal")}>✕</Button>
        </div>
        <div className={'modal-body'} style={{padding: "16px 20px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "14px"}}>
          {/*  Mode Tabs  */}
          <div style={{display: "flex", gap: "10px", borderBottom: "1px solid #e2e8f0", paddingBottom: "10px"}}>
            <Button variant="unstyled" size="none" className={'btn'} id={'tab-cust-import-paste'} onClick={() => callGlobal("setCustomerImportTab", 'paste')} style={{padding: "7px 16px", fontSize: "13.5px", borderRadius: "6px"}}>
              📋 কপি-পেস্ট (amararot.com / টেক্সট)
            </Button>
            <Button variant="unstyled" size="none" className={'btn'} id={'tab-cust-import-file'} onClick={() => callGlobal("setCustomerImportTab", 'file')} style={{padding: "7px 16px", fontSize: "13.5px", borderRadius: "6px"}}>
              📁 এক্সেল (.xlsx) / CSV ফাইল আপলোড
            </Button>
          </div>

          {/*  Section: Paste Text  */}
          <div id={'section-cust-import-paste'}>
            <label className={'modal-label'} htmlFor={'cust-import-textarea'} style={{marginBottom: "6px", display: "block", fontWeight: "700", color: "#334155"}}>
              কপি করা পাইকার তথ্য পেস্ট করুন (কলাম: কোড, নাম, ঠিকানা, মোবাইল):
            </label>
            <textarea id={'cust-import-textarea'} style={{width: "100%", minHeight: "120px", fontFamily: "monospace", fontSize: "12.5px", padding: "10px 12px", border: "1.5px solid #cbd5e1", borderRadius: "6px", resize: "vertical"}} placeholder={'amararot.com বা এক্সেল থেকে কপি করে পেস্ট করুন। যেমন:\n001\tআব্দুল জলিল\tকাওরান বাজার\t01711234567\n002\tহাজী রফিক\tযাত্রাবাড়ী\t01819876543'}></textarea>
            <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "8px"}}>
              <span style={{fontSize: "12px", color: "#64748b"}}>টিপস: ট্যাব (\t), কমা (,), বা পাইপ (|) দিয়ে আলাদা করা তথ্য স্বয়ংক্রিয়ভাবে শনাক্ত হবে। কোডের শূন্য (001) অক্ষত থাকবে।</span>
              <Button variant="unstyled" size="none" className={'btn btn-secondary'} onClick={() => callGlobal("parseAndValidatePastedCustomerText")} style={{background: "#15803d", color: "#ffffff", borderColor: "#14532d", fontWeight: "700", padding: "7px 16px"}}>
                🔍 যাচাই ও প্রিভিউ দেখুন
              </Button>
            </div>
          </div>

          {/*  Section: File Upload  */}
          <div id={'section-cust-import-file'} style={{display: "none"}}>
            <div id={'cust-import-dropzone'} onDragOver={(e) => callGlobal("handleCustomerImportDragOver", e.nativeEvent)} onDragLeave={(e) => callGlobal("handleCustomerImportDragLeave", e.nativeEvent)} onDrop={(e) => callGlobal("handleCustomerImportDrop", e.nativeEvent)} onClick={() => document.getElementById("cust-import-file-input")?.click()} style={{border: "2px dashed #94a3b8", borderRadius: "8px", background: "#f8fafc", padding: "28px 20px", textAlign: "center", cursor: "pointer", transition: "all 0.2s"}}>
              <div style={{fontSize: "36px", marginBottom: "8px"}}>📊</div>
              <div style={{fontSize: "14.5px", fontWeight: "700", color: "#1e293b"}}>
                এক্সেল (.xlsx, .xls) বা CSV ফাইল এখানে টেনে এনে ছাড়ুন অথবা ক্লিক করুন
              </div>
              <div style={{fontSize: "12px", color: "#64748b", marginTop: "4px"}}>
                কলাম শিরোনাম: কোড, নাম, ঠিকানা, মোবাইল নম্বর (৭০০+ পাইকার একত্রে মুহূর্তেই ইমপোর্ট করা যাবে)
              </div>
              <Input unstyled type={'file'} id={'cust-import-file-input'} accept={'.xlsx, .xls, .csv'} style={{display: "none"}} onChange={(e) => callGlobal("handleCustomerImportFileSelect", e.nativeEvent)} />
              <div id={'cust-import-file-name'} style={{marginTop: "10px", fontSize: "12.5px", fontWeight: "700", color: "#15803d"}}>
                কোনো ফাইল নির্বাচন করা হয়নি
              </div>
            </div>
          </div>

          {/*  Section: Preview Table & Metrics  */}
          <div id={'cust-import-preview-section'} style={{display: "none", borderTop: "1.5px solid #e2e8f0", paddingTop: "14px"}}>
            <div id={'cust-import-stats'}></div>

            {/*  Existing Customer Policy Controls  */}
            <div style={{background: "#f1f5f9", border: "1px solid #cbd5e1", borderRadius: "6px", padding: "10px 14px", marginBottom: "12px", display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "10px"}}>
              <div style={{display: "flex", alignItems: "center", gap: "14px", fontSize: "13px", fontWeight: "600"}}>
                <span style={{color: "#334155"}}>বিদ্যমান পাইকার মিললে করণীয়:</span>
                <label style={{display: "flex", alignItems: "center", gap: "5px", cursor: "pointer"}}>
                  <Input unstyled type={'radio'} name={'cust_existing_policy'} defaultValue={'skip'} defaultChecked onChange={() => callGlobal("setExistingCustomerHandlingMode", 'skip')} />
                  <span>অপরিবর্তিত রাখুন (স্কিপ)</span>
                </label>
                <label style={{display: "flex", alignItems: "center", gap: "5px", cursor: "pointer"}}>
                  <Input unstyled type={'radio'} name={'cust_existing_policy'} defaultValue={'update'} onChange={() => callGlobal("setExistingCustomerHandlingMode", 'update')} />
                  <span>ঠিকানা ও মোবাইল আপডেট করুন</span>
                </label>
              </div>
              <div style={{flex: "1", maxWidth: "240px", minWidth: "160px"}}>
                <Input unstyled type={'text'} placeholder={'প্রিভিউতে খুঁজুন...'} style={{width: "100%", padding: "4px 8px", fontSize: "12px", border: "1px solid #cbd5e1", borderRadius: "4px"}} onInput={(e) => callGlobal("handleCustomerImportPreviewSearch", e.currentTarget.value)} />
              </div>
            </div>

            {/*  Preview Table  */}
            <div style={{maxHeight: "320px", overflowY: "auto", border: "1.5px solid #cbd5e1", borderRadius: "6px"}}>
              <table style={{width: "100%", borderCollapse: "collapse", fontSize: "13px"}}>
                <thead style={{position: "sticky", top: "0", background: "#f8fafc", borderBottom: "1.5px solid #cbd5e1", zIndex: "2"}}>
                  <tr>
                    <th style={{padding: "8px 10px", width: "45px", textAlign: "center", color: "#475569"}}>ক্রমিক</th>
                    <th style={{padding: "8px 10px", width: "100px", textAlign: "left", color: "#475569"}}>কোড</th>
                    <th style={{padding: "8px 10px", textAlign: "left", color: "#475569"}}>পাইকারের নাম</th>
                    <th style={{padding: "8px 10px", textAlign: "left", color: "#475569"}}>ঠিকানা</th>
                    <th style={{padding: "8px 10px", width: "130px", textAlign: "left", color: "#475569"}}>মোবাইল</th>
                    <th style={{padding: "8px 10px", width: "150px", textAlign: "center", color: "#475569"}}>স্থিতি</th>
                    <th style={{padding: "8px 10px", width: "45px", textAlign: "center", color: "#475569"}}>বাদ</th>
                  </tr>
                </thead>
                <tbody id={'cust-import-preview-tbody'}></tbody>
              </table>
            </div>
          </div>
        </div>
        <div className={'modal-footer'} style={{padding: "12px 20px", background: "#f8fafc", borderTop: "1.5px solid #cbd5e1", display: "flex", justifyContent: "flex-end", gap: "10px"}}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} onClick={() => callGlobal("closeCustomerImportModal")}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} id={'btn-confirm-cust-import'} onClick={() => callGlobal("confirmSaveCustomerImport")} disabled style={{background: "#15803d", borderColor: "#14532d", fontWeight: "800", padding: "8px 18px"}}>
            সংরক্ষণ ও নিশ্চিত করুন
          </Button>
        </div>
      </div>
    </div>

    {/*  Modal: Customer Import Result Modal  */}
    <div className={'modal-overlay'} id={'modal-customer-import-result'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "520px", borderRadius: "8px", overflow: "hidden", padding: "0"}}>
        <div className={'modal-header'} style={{background: "#f0fdf4", borderBottom: "1.5px solid #86efac", padding: "14px 20px"}}>
          <span style={{fontWeight: "800", color: "#14532d", fontSize: "16px"}}>পাইকার ইমপোর্ট সারসংক্ষেপ</span>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeCustomerImportResultModal")}>✕</Button>
        </div>
        <div className={'modal-body'} id={'cust-import-result-modal-body'} style={{padding: "20px"}}></div>
        <div className={'modal-footer'} style={{padding: "12px 20px", background: "#f8fafc", borderTop: "1px solid #e2e8f0"}}>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} onClick={() => callGlobal("closeCustomerImportResultModal")} style={{background: "#15803d", fontWeight: "700", width: "100%"}}>
            ঠিক আছে
          </Button>
        </div>
      </div>
    </div>
    </>
  );
}

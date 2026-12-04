'use client';

import { callGlobal } from '../../lib/globalActions';
import { Button } from '../ui/button';
import { Input } from '../ui/input';

export function AuthAndAdminModals() {
  return (
    <>
      {/*  Modal: Live Save Status & Sync Information  */}
    <div className={'modal-overlay'} id={'modal-save-status-info'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "540px"}}>
        <div className={'modal-header'} style={{background: "#f0fdf4", borderBottom: "1.5px solid #86efac"}}>
          <div style={{display: "flex", alignItems: "center", gap: "8px"}}>
            <span style={{fontSize: "18px"}}>⚡</span>
            <span style={{fontWeight: "800", color: "#14532d", fontSize: "16px"}}>লাইভ ডাটা সেভ ও সিঙ্ক স্থিতি</span>
          </div>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeSaveStatusModal")}>✕</Button>
        </div>
        <div className={'modal-body'} id={'save-status-modal-content'} style={{padding: "16px"}}>
          {/*  Dynamically populated by saveStatusService.renderModalContent()  */}
        </div>
        <div className={'modal-footer'} style={{display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 16px"}}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} onClick={() => callGlobal("retryCloudSync")} style={{fontSize: "13px", fontWeight: "700"}}>
            🔄 পুনরায় যাচাই করুন
          </Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} onClick={() => callGlobal("closeSaveStatusModal")} style={{background: "#15803d", fontWeight: "700"}}>
            ঠিক আছে
          </Button>
        </div>
      </div>
    </div>

    {/*  Modal: Change Own Password  */}
    <div className={'modal-overlay no-print'} id={'auth-change-password-modal'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "420px"}}>
        <div className={'modal-header'}>
          <span>নিজের পাসওয়ার্ড পরিবর্তন</span>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeChangePasswordModal")}>✕</Button>
        </div>
        <div className={'modal-body'}>
          <div style={{marginBottom: "10px"}}>
            <label className={'modal-label'} htmlFor={'cp-current-password'}>বর্তমান পাসওয়ার্ড <span className={'req'}>*</span></label>
            <Input unstyled type={'password'} id={'cp-current-password'} className={'input-text'} autoComplete={'current-password'} />
          </div>
          <div style={{marginBottom: "10px"}}>
            <label className={'modal-label'} htmlFor={'cp-new-password'}>নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর) <span className={'req'}>*</span></label>
            <Input unstyled type={'password'} id={'cp-new-password'} className={'input-text'} autoComplete={'new-password'} />
          </div>
          <div style={{marginBottom: "10px"}}>
            <label className={'modal-label'} htmlFor={'cp-confirm-password'}>নতুন পাসওয়ার্ড নিশ্চিত করুন <span className={'req'}>*</span></label>
            <Input unstyled type={'password'} id={'cp-confirm-password'} className={'input-text'} autoComplete={'new-password'} />
          </div>
          <div id={'cp-error-msg'} style={{display: "none", background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", padding: "8px 10px", borderRadius: "6px", fontSize: "13px", fontWeight: "600"}}></div>
        </div>
        <div className={'modal-footer'}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} onClick={() => callGlobal("closeChangePasswordModal")}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} onClick={() => callGlobal("confirmChangeOwnPassword")}>পাসওয়ার্ড পরিবর্তন করুন</Button>
        </div>
      </div>
    </div>

    {/*  Modal: Create New Arot (Super Admin)  */}
    <div className={'modal-overlay no-print'} id={'modal-create-arot'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "580px"}}>
        <div className={'modal-header'}>
          <span>নতুন পান আড়ত ও আড়ত অ্যাডমিন তৈরি করুন</span>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeCreateArotModal")}>✕</Button>
        </div>
        <div className={'modal-body'}>
          <div className="max-sm:!grid-cols-1" style={{display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px"}}>
            <div style={{gridColumn: "1 / -1"}}>
              <label className={'modal-label'} htmlFor={'ca-bismillah'}>উপরের শিরোনাম (বিসমিল্লাহ লেখা)</label>
              <Input unstyled type={'text'} id={'ca-bismillah'} className={'input-text'} placeholder={'যেমন: বিসমিল্লাহির রাহমানির রাহিম'} />
            </div>
            <div>
              <label className={'modal-label'} htmlFor={'ca-arot-name'}>আড়তের নাম <span className={'req'}>*</span></label>
              <Input unstyled type={'text'} id={'ca-arot-name'} className={'input-text'} placeholder={'যেমন: মেসার্স মদিনা পান আড়ত'} />
            </div>
            <div>
              <label className={'modal-label'} htmlFor={'ca-owner-name'}>মালিক / প্রোপ্রাইটর নাম <span className={'req'}>*</span></label>
              <Input unstyled type={'text'} id={'ca-owner-name'} className={'input-text'} placeholder={'যেমন: হাজী আবুল কালাম'} />
            </div>
            <div>
              <label className={'modal-label'} htmlFor={'ca-marka'}>মার্কা (ঐচ্ছিক)</label>
              <Input unstyled type={'text'} id={'ca-marka'} className={'input-text'} placeholder={'যেমন: H+N মার্কায় পান বিক্রয় করা হয়'} />
            </div>
            <div>
              <label className={'modal-label'} htmlFor={'ca-founder'}>প্রতিষ্ঠাতা (ঐচ্ছিক)</label>
              <Input unstyled type={'text'} id={'ca-founder'} className={'input-text'} placeholder={'প্রতিষ্ঠাতার নাম'} />
            </div>
            <div>
              <label className={'modal-label'} htmlFor={'ca-phone'}>মোবাইল নম্বর</label>
              <Input unstyled type={'text'} id={'ca-phone'} className={'input-text'} placeholder={'01XXXXXXXXX'} />
            </div>
            <div>
              <label className={'modal-label'} htmlFor={'ca-address'}>ঠিকানা</label>
              <Input unstyled type={'text'} id={'ca-address'} className={'input-text'} placeholder={'বাজার / জেলা'} />
            </div>
          </div>
          <div style={{marginTop: "14px", paddingTop: "12px", borderTop: "1px solid #e2e8f0", fontSize: "13.5px", fontWeight: "800", color: "#14532d", marginBottom: "8px"}}>
            প্রাথমিক আড়ত অ্যাডমিন অ্যাকাউন্ট
          </div>
          <div className="max-sm:!grid-cols-1" style={{display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px"}}>
            <div>
              <label className={'modal-label'} htmlFor={'ca-admin-name'}>অ্যাডমিনের নাম <span className={'req'}>*</span></label>
              <Input unstyled type={'text'} id={'ca-admin-name'} className={'input-text'} />
            </div>
            <div>
              <label className={'modal-label'} htmlFor={'ca-admin-mobile'}>অ্যাডমিন মোবাইল</label>
              <Input unstyled type={'text'} id={'ca-admin-mobile'} className={'input-text'} />
            </div>
            <div>
              <label className={'modal-label'} htmlFor={'ca-admin-username'}>অ্যাডমিন ইউজারনেম <span className={'req'}>*</span></label>
              <Input unstyled type={'text'} id={'ca-admin-username'} className={'input-text'} placeholder={'যেমন: madina_admin'} />
            </div>
            <div>
              <label className={'modal-label'} htmlFor={'ca-admin-password'}>পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর) <span className={'req'}>*</span></label>
              <Input unstyled type={'password'} id={'ca-admin-password'} className={'input-text'} />
            </div>
          </div>
          <div id={'ca-error-msg'} style={{display: "none", marginTop: "10px", background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", padding: "8px 10px", borderRadius: "6px", fontSize: "13px", fontWeight: "600"}}></div>
        </div>
        <div className={'modal-footer'}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} onClick={() => callGlobal("closeCreateArotModal")}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} onClick={() => callGlobal("confirmCreateArot")}>আড়ত তৈরি করুন</Button>
        </div>
      </div>
    </div>

    {/*  Modal: Edit Arot & Admin (Super Admin)  */}
    <div className={'modal-overlay no-print'} id={'modal-edit-arot'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "580px"}}>
        <div className={'modal-header'}>
          <span>আড়ত ও আড়ত অ্যাডমিন তথ্য সম্পাদনা</span>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeEditArotModal")}>✕</Button>
        </div>
        <div className={'modal-body'}>
          <div className="max-sm:!grid-cols-1" style={{display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px"}}>
            <div style={{gridColumn: "1 / -1"}}>
              <label className={'modal-label'} htmlFor={'ea-bismillah'}>উপরের শিরোনাম (বিসমিল্লাহ লেখা)</label>
              <Input unstyled type={'text'} id={'ea-bismillah'} className={'input-text'} placeholder={'যেমন: বিসমিল্লাহির রাহমানির রাহিম'} />
            </div>
            <div>
              <label className={'modal-label'} htmlFor={'ea-arot-name'}>আড়তের নাম <span className={'req'}>*</span></label>
              <Input unstyled type={'text'} id={'ea-arot-name'} className={'input-text'} />
            </div>
            <div>
              <label className={'modal-label'} htmlFor={'ea-owner-name'}>মালিক নাম <span className={'req'}>*</span></label>
              <Input unstyled type={'text'} id={'ea-owner-name'} className={'input-text'} />
            </div>
            <div>
              <label className={'modal-label'} htmlFor={'ea-marka'}>মার্কা (ঐচ্ছিক)</label>
              <Input unstyled type={'text'} id={'ea-marka'} className={'input-text'} placeholder={'মার্কা বিবরণ'} />
            </div>
            <div>
              <label className={'modal-label'} htmlFor={'ea-founder'}>প্রতিষ্ঠাতা (ঐচ্ছিক)</label>
              <Input unstyled type={'text'} id={'ea-founder'} className={'input-text'} placeholder={'প্রতিষ্ঠাতার নাম'} />
            </div>
            <div>
              <label className={'modal-label'} htmlFor={'ea-phone'}>মোবাইল</label>
              <Input unstyled type={'text'} id={'ea-phone'} className={'input-text'} />
            </div>
            <div>
              <label className={'modal-label'} htmlFor={'ea-address'}>ঠিকানা</label>
              <Input unstyled type={'text'} id={'ea-address'} className={'input-text'} />
            </div>
          </div>
          <div style={{marginTop: "14px", paddingTop: "12px", borderTop: "1px solid #e2e8f0", fontSize: "13.5px", fontWeight: "800", color: "#14532d", marginBottom: "8px"}}>
            আড়ত অ্যাডমিন অ্যাকাউন্ট ও পাসওয়ার্ড রিসেট
          </div>
          <div className="max-sm:!grid-cols-1" style={{display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px"}}>
            <div>
              <label className={'modal-label'} htmlFor={'ea-admin-name'}>অ্যাডমিন নাম</label>
              <Input unstyled type={'text'} id={'ea-admin-name'} className={'input-text'} />
            </div>
            <div>
              <label className={'modal-label'} htmlFor={'ea-admin-username'}>অ্যাডমিন ইউজারনেম</label>
              <Input unstyled type={'text'} id={'ea-admin-username'} className={'input-text'} />
            </div>
            <div>
              <label className={'modal-label'} htmlFor={'ea-admin-mobile'}>অ্যাডমিন মোবাইল</label>
              <Input unstyled type={'text'} id={'ea-admin-mobile'} className={'input-text'} />
            </div>
            <div>
              <label className={'modal-label'} htmlFor={'ea-admin-status'}>অ্যাডমিন অবস্থা</label>
              <select id={'ea-admin-status'} className={'input-text'}>
                <option value={'active'}>সক্রিয় (Active)</option>
                <option value={'inactive'}>নিষ্ক্রিয় (Inactive)</option>
              </select>
            </div>
          </div>
          <div style={{marginTop: "10px"}}>
            <label className={'modal-label'} htmlFor={'ea-admin-password'}>নতুন পাসওয়ার্ড রিসেট (পরিবর্তন না করলে ফাঁকা রাখুন)</label>
            <Input unstyled type={'password'} id={'ea-admin-password'} className={'input-text'} placeholder={'কমপক্ষে ৬ অক্ষর'} />
          </div>
          <div id={'ea-error-msg'} style={{display: "none", marginTop: "10px", background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", padding: "8px 10px", borderRadius: "6px", fontSize: "13px", fontWeight: "600"}}></div>
        </div>
        <div className={'modal-footer'}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} onClick={() => callGlobal("closeEditArotModal")}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} onClick={() => callGlobal("confirmEditArot")}>সংরক্ষণ করুন</Button>
        </div>
      </div>
    </div>

    {/*  Modal: Create / Edit Moderator or Staff (Arot Admin)  */}
    <div className={'modal-overlay no-print'} id={'modal-arot-user'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "500px"}}>
        <div className={'modal-header'}>
          <span id={'au-modal-title'}>নতুন মডারেটর / স্টাফ তৈরি</span>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeArotUserModal")}>✕</Button>
        </div>
        <div className={'modal-body'}>
          <div className="max-sm:!grid-cols-1" style={{display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px"}}>
            <div>
              <label className={'modal-label'} htmlFor={'au-display-name'}>পূর্ণ নাম <span className={'req'}>*</span></label>
              <Input unstyled type={'text'} id={'au-display-name'} className={'input-text'} placeholder={'যেমন: মননা'} />
            </div>
            <div>
              <label className={'modal-label'} htmlFor={'au-mobile'}>মোবাইল নম্বর</label>
              <Input unstyled type={'text'} id={'au-mobile'} className={'input-text'} placeholder={'01XXXXXXXXX'} />
            </div>
            <div>
              <label className={'modal-label'} htmlFor={'au-username'}>লগইন ইউজারনেম <span className={'req'}>*</span></label>
              <Input unstyled type={'text'} id={'au-username'} className={'input-text'} placeholder={'যেমন: manna_staff'} />
            </div>
            <div>
              <label className={'modal-label'} htmlFor={'au-role'}>ভূমিকা (Role) <span className={'req'}>*</span></label>
              <select id={'au-role'} className={'input-text'}>
                <option value={'staff'}>স্টাফ / কর্মচারী (Staff)</option>
                <option value={'moderator'}>মডারেটর (Moderator)</option>
              </select>
            </div>
          </div>
          <div className="max-sm:!grid-cols-1" style={{display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginTop: "10px"}}>
            <div>
              <label className={'modal-label'} htmlFor={'au-password'}>পাসওয়ার্ড</label>
              <Input unstyled type={'password'} id={'au-password'} className={'input-text'} placeholder={'কমপক্ষে ৬ অক্ষর'} />
              <div id={'au-password-hint'} style={{fontSize: "11.5px", color: "#64748b", marginTop: "2px"}}></div>
            </div>
            <div>
              <label className={'modal-label'} htmlFor={'au-status'}>অবস্থা</label>
              <select id={'au-status'} className={'input-text'}>
                <option value={'active'}>সক্রিয় (Active)</option>
                <option value={'inactive'}>নিষ্ক্রিয় (Inactive)</option>
              </select>
            </div>
          </div>
          <div id={'au-error-msg'} style={{display: "none", marginTop: "10px", background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", padding: "8px 10px", borderRadius: "6px", fontSize: "13px", fontWeight: "600"}}></div>
        </div>
        <div className={'modal-footer'}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} onClick={() => callGlobal("closeArotUserModal")}>বাতিল</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary'} onClick={() => callGlobal("confirmSaveArotUserModal")}>সংরক্ষণ করুন</Button>
        </div>
      </div>
    </div>
    </>
  );
}

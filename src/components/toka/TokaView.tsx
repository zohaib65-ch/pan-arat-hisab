'use client';

import { callGlobal } from '../../lib/globalActions';
import { Button } from '../ui/button';
import { Input } from '../ui/input';

const ROLE_OPTIONS = [
  { value: 'super_admin', label: 'সুপার অ্যাডমিন' },
  { value: 'moderator', label: 'মডারেটর' },
  { value: 'employee', label: 'স্টাফ / কর্মচারী' },
];

const STAFF_OPTIONS = [
  { value: 'মননা', label: 'মননা' },
  { value: 'হাসান', label: 'হাসান' },
  { value: 'সুমন', label: 'সুমন' },
  { value: 'আরিফ', label: 'আরিফ' },
  { value: 'কবির', label: 'কবির' },
  { value: 'ফারুক', label: 'ফারুক' },
  { value: 'আলমগীর', label: 'আলমগীর' },
  { value: 'সোহেল', label: 'সোহেল' },
  { value: 'রাজু', label: 'রাজু' },
  { value: 'খোকন', label: 'খোকন' },
  { value: 'বাবুল', label: 'বাবুল' },
  { value: 'সাইফুল', label: 'সাইফুল' },
  { value: 'জসিম', label: 'জসিম' },
  { value: 'শাহীন', label: 'শাহীন' },
  { value: 'কামাল', label: 'কামাল' },
  { value: 'রশিদ', label: 'রশিদ' },
  { value: 'তারেক', label: 'তারেক' },
  { value: 'মিলন', label: 'মিলন' },
  { value: 'ইকবাল', label: 'ইকবাল' },
  { value: 'বশির', label: 'বশির' },
  { value: 'অন্যান্য', label: 'অন্যান্য...' },
];

const TOKA_DATE_FILTERS = [
  { id: 'toka-filter-btn-all', label: 'সব কাঁচি', action: 'setTokaDateFilterMode', arg: 'all', defaultActive: true },
  { id: 'toka-filter-btn-today', label: 'আজকের কাঁচি', action: 'setTokaDateFilterMode', arg: 'today' },
  { id: 'toka-filter-btn-mystaff', label: 'আমার কাঁচি', action: 'toggleTokaMyStaffFilter' },
  { id: 'toka-filter-btn-custom', label: 'নির্দিষ্ট তারিখ', action: 'setTokaDateFilterMode', arg: 'custom' },
];

const TOKA_LAYOUT_MODES = [
  { id: 'toka-layout-btn-default', mode: 'default', label: 'ডিফল্ট', defaultActive: true },
  { id: 'toka-layout-btn-vertical', mode: 'vertical', label: '↕️ Vertically Full' },
  { id: 'toka-layout-btn-horizontal', mode: 'horizontal', label: '↔️ Horizontally Full' },
];

const TOKA_SUMMARY_ITEMS = [
  { itemId: 'summary-item-kachis', label: 'মোট কাঁচি', valueId: 'total-kachi-count', defaultVal: '০' },
  { itemId: 'summary-item-rows', label: 'মোট টোকা এন্ট্রি', valueId: 'total-row-count', defaultVal: '০' },
  { itemId: 'summary-item-qty', label: 'মোট বিরা', valueId: 'total-qty-count', defaultVal: '০' },
  { itemId: 'summary-item-grand-total', label: 'সর্বমোট টাকা', valueId: 'grand-total-amount', defaultVal: '৳ ০.০০', isGrandTotal: true },
];

export function TokaView() {
  return (
    <div className="toka-view active" id="view-toka">
      <header className="section-header" id="toka-header">
        <div className="section-title-wrap">
          <h2
            className="section-title m-0 text-[18px] sm:text-[24px] font-bold sm:font-extrabold text-[#0f172a]"
            id="toka-title"
          >
            দৈনিক টোকা এন্ট্রি
          </h2>
          <div className="toka-header-meta flex items-center gap-2 mt-1.5 flex-wrap">
            <div className="role-selector-wrap" title="ব্যবহারকারীর ভূমিকা নির্বাচন">
              <span>ইউজার:</span>
              <select
                id="user-role-select"
                className="role-select"
                onChange={(e) => callGlobal('handleRoleChange', e.currentTarget.value)}
              >
                {ROLE_OPTIONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="staff-account-selector-wrap" id="staff-account-selector-wrap" title="টোকা লেখক / স্টাফ আইডি">
              <span className="font-bold text-[#166534]">লেখক:</span>
              <select
                id="staff-account-select"
                className="role-select"
                onChange={(e) => callGlobal('handleStaffNameChange', e.currentTarget.value)}
              >
                {STAFF_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
              <Input
                unstyled
                type="text"
                id="custom-staff-name-input"
                className="input-text hidden w-[132px] h-[34px] text-[14.5px] px-2 py-0.5"
                placeholder="স্টাফের নাম লিখুন"
                onInput={(e) => callGlobal('handleCustomStaffNameChange', e.currentTarget.value)}
              />
            </div>

            <div
              id="nav-network-status"
              className="network-badge inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold sm:font-bold px-2.5 sm:px-3 py-1 rounded-md bg-[#f0fdf4] border-[1.5px] border-[#86efac] text-[#166534]"
              title="ডিভাইস সংযোগ স্থিতি"
            >
              <span id="nav-network-dot" className="w-2 h-2 rounded-full bg-[#16a34a] inline-block" />
              <span id="nav-network-text">অনলাইন</span>
            </div>
          </div>
        </div>

        <div className="section-actions">
          <div id="toka-autosave-indicator" style={{ display: 'none' }} title="প্রতিটি পরিবর্তন সঙ্গে সঙ্গে লোকাল IndexedDB-তে সংরক্ষিত হচ্ছে">
            <span id="toka-autosave-icon" className="text-[#15803d] shrink-0">💾</span>
            <span id="toka-autosave-text">অটো-সেভ সক্রিয় (IndexedDB)</span>
          </div>
          <div className="date-badge" id="current-date-badge">
            <span id="date-text">তারিখ লোড হচ্ছে...</span>
          </div>
          <Button
            variant="unstyled"
            size="none"
            className="btn btn-secondary inline-flex items-center gap-1.5 font-semibold sm:font-bold bg-[#f0fdf4] border-[1.5px] border-[#86efac] text-[#166534] text-xs sm:text-sm"
            id="btn-customer-cash-memo"
            onClick={() => callGlobal('openCustomerCashMemoModal')}
            title="পার্টি ভিত্তিক আজকের পানের দাগ সমষ্টি ক্যাশ মেমো প্রিন্ট করুন"
          >
            পানের দাগ সমষ্টি
          </Button>
          <Button
            variant="unstyled"
            size="none"
            className="btn btn-primary text-xs sm:text-sm font-semibold sm:font-bold"
            id="btn-add-kachi"
            onClick={() => callGlobal('openAddKachiModal')}
          >
            + নতুন কাঁচি
          </Button>
        </div>
      </header>

      <div className="toka-filter-bar no-print flex items-center justify-between gap-2.5 bg-white border-[1.5px] border-[#dcfce7] rounded-lg px-3 sm:px-4 py-2.5 mb-3.5 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="toka-filter-label text-[13.5px] sm:text-[15px] font-bold sm:font-extrabold text-[#166534]">
            📅 কাঁচি ফিল্টার:
          </span>
          <div className="inline-flex border-[1.5px] border-[#16a34a] rounded-md overflow-hidden bg-white flex-wrap">
            {TOKA_DATE_FILTERS.map((f) => (
              <Button
                key={f.id}
                variant="unstyled"
                size="none"
                id={f.id}
                className="btn-date-filter border-none px-2.5 sm:px-3.5 py-1.5 text-xs sm:text-[14.5px] font-semibold sm:font-bold cursor-pointer"
                style={
                  f.defaultActive
                    ? { background: '#15803d', color: '#ffffff' }
                    : { background: 'transparent', color: '#166534' }
                }
                onClick={() => (f.arg ? callGlobal(f.action, f.arg) : callGlobal(f.action))}
              >
                {f.label}
              </Button>
            ))}
          </div>

          <div id="toka-custom-date-wrap" className="hidden items-center gap-1.5">
            <Input
              unstyled
              type="text"
              id="toka-custom-date-input"
              className="input-text w-[145px] px-2.5 py-1 text-[14px] sm:text-[15px] font-bold"
              placeholder="DD/MM/YYYY"
              onChange={(e) => callGlobal('applyTokaCustomDateFilter', e.currentTarget.value)}
            />
            <Button
              variant="unstyled"
              size="none"
              className="btn btn-secondary btn-sm toka-custom-filter-apply-btn px-3 py-1.5 text-xs sm:text-sm font-bold"
              onClick={() => callGlobal('applyTokaCustomDateFilter')}
            >
              ফিল্টার
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="toka-layout-bar flex items-center gap-1.5 flex-wrap">
            <span className="toka-filter-label text-xs sm:text-sm font-bold sm:font-extrabold text-[#166534]">
              📐 কাঁচি ভিউ:
            </span>
            <div className="toka-layout-segmented" role="group" aria-label="কাঁচি লেআউট নির্বাচন">
              {TOKA_LAYOUT_MODES.map((m) => (
                <Button
                  key={m.id}
                  variant="unstyled"
                  size="none"
                  id={m.id}
                  className={`btn-toka-layout ${m.defaultActive ? 'active' : ''}`}
                  onClick={() => callGlobal('setGlobalTokaLayoutMode', m.mode)}
                >
                  {m.label}
                </Button>
              ))}
            </div>
          </div>
          <div
            id="toka-filter-indicator"
            className="text-xs sm:text-sm font-semibold sm:font-bold text-[#15803d] bg-[#f0fdf4] border border-[#86efac] px-3 py-1 rounded"
          >
            প্রদর্শন: সব কাঁচি
          </div>
        </div>
      </div>

      <main className="kachi-list" id="kachi-list" />

      <section className="summary-card" id="grand-summary-card">
        <div className="summary-grid">
          {TOKA_SUMMARY_ITEMS.map((item) => (
            <div key={item.itemId} className="summary-item" id={item.itemId}>
              <span className="summary-label">{item.label}</span>
              <span
                className={`summary-value ${item.isGrandTotal ? 'grand-total text-xl sm:text-[26px]' : 'text-lg sm:text-[22px]'}`}
                id={item.valueId}
              >
                {item.defaultVal}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="end-of-day-section" id="end-of-day-actions">
        <div className="eod-header">
          <span className="eod-badge">দিনের সমাপ্তি</span>
          <h3 className="eod-title">হিসাব ক্লোজিং ও খতিয়ান প্রস্তুত</h3>
          <p className="eod-subtitle">সকল কাঁচির টোকা এন্ট্রি সম্পন্ন হলে খতিয়ান ও চালান প্রস্তুত করুন</p>
        </div>
        <div className="eod-actions-grid">
          <div className="eod-action-card" id="eod-kotiyan-card">
            <div className="eod-card-info">
              <div className="eod-card-icon">📋</div>
              <div>
                <div className="eod-card-name">দৈনিক খতিয়ান (একত্রিত লেজার)</div>
                <div className="eod-card-desc">সব কাঁচি একত্র করে পার্টি ভিত্তিক সমন্বিত বিক্রয় লেজার</div>
              </div>
            </div>
            <div className="eod-btn-wrap" id="kotiyan-btn-wrap" />
          </div>

          <div className="eod-action-card" id="eod-paikar-summary-card">
            <div className="eod-card-info">
              <div className="eod-card-icon">📊</div>
              <div>
                <div className="eod-card-name">পাইকারভিত্তিক মোট টাকার হিসাব</div>
                <div className="eod-card-desc">মূল পাইকার লিস্টের Serial অনুযায়ী প্রতিটি পাইকারের মোট টাকার তালিকা প্রিন্ট</div>
              </div>
            </div>
            <div className="eod-btn-wrap flex gap-2 flex-wrap" id="toka-paikar-summary-btn-wrap">
              <Button
                variant="unstyled"
                size="none"
                id="btn-toka-summary-a3"
                className="btn btn-primary eod-btn flex-1 min-w-[120px] bg-[#15803d] border-[#14532d]"
                onClick={(e) => callGlobal('handlePaikarTotalSummaryPrint', e.nativeEvent, 'A3', 'toka')}
              >
                A3 প্রিন্ট (৩ কলাম)
              </Button>
              <Button
                variant="unstyled"
                size="none"
                id="btn-toka-summary-a4"
                className="btn btn-secondary eod-btn flex-1 min-w-[120px] bg-[#f0fdf4] text-[#14532d] border-[#16a34a]"
                onClick={(e) => callGlobal('handlePaikarTotalSummaryPrint', e.nativeEvent, 'A4', 'toka')}
              >
                A4 প্রিন্ট (২ কলাম)
              </Button>
            </div>
          </div>

          <div className="eod-action-card" id="eod-chalan-card">
            <div className="eod-card-info">
              <div className="eod-card-icon">📑</div>
              <div>
                <div className="eod-card-name">কাঁচি চালান (বিক্রয় চালান)</div>
                <div className="eod-card-desc">নির্দিষ্ট কাঁচি নির্বাচন করে ১২% কমিশন সহ পূর্ণাঙ্গ বিক্রয় চালান</div>
              </div>
            </div>
            <div className="eod-btn-wrap">
              <Button
                variant="unstyled"
                size="none"
                className="btn btn-secondary eod-btn"
                onClick={() => callGlobal('openChalanSelectorModal')}
              >
                চালান প্রস্তুত করুন
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className="notes-card" id="notes-card">
        <h3 id="notes-heading">আজকের জরুরি নোট ও মন্তব্য</h3>
        <textarea
          id="daily-notes-textarea"
          className="notes-textarea"
          placeholder="এখানে আজকের দিনের বিশেষ বিবরণ বা নোট লিখুন..."
        />
      </section>
    </div>
  );
}

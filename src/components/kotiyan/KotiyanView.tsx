'use client';

import { callGlobal } from '../../lib/globalActions';
import { Button } from '../ui/button';
import { Input } from '../ui/input';

const KOTIYAN_PAPER_SIZES: Array<{ id: string; size: 'A4' | 'A3'; label: string; defaultActive?: boolean }> = [
  { id: 'kotiyan-paper-btn-a4', size: 'A4', label: 'সাইজ: A4' },
  { id: 'kotiyan-paper-btn-a3', size: 'A3', label: 'সাইজ: A3', defaultActive: true },
];

const KOTIYAN_SUMMARY_BUTTONS = [
  {
    id: 'btn-print-kotiyan-summary-a3',
    size: 'A3',
    label: 'A3 প্রিন্ট (৩ কলাম)',
    title: 'পাইকারভিত্তিক মোট টাকার হিসাব — A3 পেপারে ৩ কলামে প্রিন্ট করুন',
    primary: true,
  },
  {
    id: 'btn-print-kotiyan-summary',
    size: 'A4',
    label: 'A4 প্রিন্ট (২ কলাম)',
    title: 'পাইকারভিত্তিক মোট টাকার হিসাব — A4 পেপারে ২ কলামে প্রিন্ট করুন',
    primary: false,
  },
];

export function KotiyanView() {
  return (
    <div className="kotiyan-view" id="view-kotiyan">
      <div className="kotiyan-screen-content">
        <div className="no-print flex justify-between items-center mb-4 flex-wrap gap-2.5">
          <Button
            variant="unstyled"
            size="none"
            className="page-back-btn no-print mb-0"
            onClick={() => callGlobal('switchView', 'toka')}
          >
            ← ফিরে যান (টোকা)
          </Button>

          <div className="no-print flex gap-2.5 items-center flex-wrap">
            <div
              id="kotiyan-status-badge-top"
              className="role-badge no-print px-3 py-1.5 text-xs sm:text-[13px] rounded-md bg-[#fef3c7] text-[#92400e] border border-[#fde68a]"
            >
              চলতি খতিয়ান
            </div>

            <div className="kotiyan-date-filter-bar no-print inline-flex items-center gap-1.5 flex-wrap">
              <Button
                variant="unstyled"
                size="none"
                id="kotiyan-filter-btn-today"
                className="kotiyan-date-btn active border-[1.5px] border-[#16a34a] rounded-md bg-[#15803d] text-white px-2.5 py-1 text-xs font-bold cursor-pointer"
                onClick={() => callGlobal('setKotiyanDateFilter', 'today')}
              >
                আজকের তারিখ
              </Button>
              <div
                id="kotiyan-date-range-wrap"
                className="inline-flex items-center gap-1.5 flex-wrap bg-white border-[1.5px] border-[#16a34a] rounded-md px-2 py-0.5"
              >
                <label
                  htmlFor="kotiyan-from-date-input"
                  className="text-[11.5px] font-bold text-[#166534] whitespace-nowrap"
                >
                  📅 শুরু তারিখ:
                </label>
                <Input
                  unstyled
                  type="date"
                  id="kotiyan-from-date-input"
                  className="input-text w-[134px] px-1 py-0.5 text-[12.5px] font-bold border-none bg-transparent text-[#0f172a] cursor-pointer"
                  onChange={() => callGlobal('applyKotiyanDateRange')}
                  title="খতিয়ানের শুরু তারিখ নির্বাচন করুন"
                />
                <span className="text-[11.5px] font-bold text-slate-500">–</span>
                <label
                  htmlFor="kotiyan-to-date-input"
                  className="text-[11.5px] font-bold text-[#166534] whitespace-nowrap"
                >
                  শেষ তারিখ:
                </label>
                <Input
                  unstyled
                  type="date"
                  id="kotiyan-to-date-input"
                  className="input-text w-[134px] px-1 py-0.5 text-[12.5px] font-bold border-none bg-transparent text-[#0f172a] cursor-pointer"
                  onChange={() => callGlobal('applyKotiyanDateRange')}
                  title="খতিয়ানের শেষ তারিখ নির্বাচন করুন"
                />
              </div>
            </div>

            <div className="kotiyan-paper-toggle no-print inline-flex items-center bg-white border-[1.5px] border-[#16a34a] rounded-md p-0.5">
              {KOTIYAN_PAPER_SIZES.map((p) => (
                <Button
                  key={p.id}
                  variant="unstyled"
                  size="none"
                  id={p.id}
                  className={`kotiyan-paper-btn border-none px-3 py-1 rounded text-[12.5px] font-bold cursor-pointer ${p.defaultActive ? 'active' : ''}`}
                  style={
                    p.defaultActive
                      ? { background: '#15803d', color: '#ffffff' }
                      : { background: 'transparent', color: '#166534' }
                  }
                  onClick={() => callGlobal('selectKotiyanPaperSize', p.size)}
                >
                  <span>{p.label}</span>
                </Button>
              ))}
            </div>

            <Button
              variant="unstyled"
              size="none"
              className="btn btn-primary no-print px-4 py-1.5 text-[13px] sm:text-[13.5px] font-bold bg-[#15803d] border-[#14532d]"
              id="btn-print-kotiyan"
              onClick={(e) => callGlobal('handleKotiyanPrint', e.nativeEvent)}
            >
              <span>প্রিন্ট করুন</span>
              <span
                id="kotiyan-print-btn-badge"
                className="bg-white/25 text-white px-1.5 py-0.5 rounded text-xs font-extrabold"
              >
                A3
              </span>
            </Button>

            <div className="kotiyan-summary-print-group no-print inline-flex items-center gap-1 bg-[#f0fdf4] border-[1.5px] border-[#15803d] rounded-md px-1 py-0.5 flex-wrap">
              <span className="text-xs font-bold sm:font-extrabold text-[#14532d] px-1.5 whitespace-nowrap">
                পাইকারভিত্তিক মোট:
              </span>
              {KOTIYAN_SUMMARY_BUTTONS.map((btn) => (
                <Button
                  key={btn.id}
                  variant="unstyled"
                  size="none"
                  className="btn btn-secondary no-print px-2.5 py-1 text-xs font-bold sm:font-extrabold rounded"
                  id={btn.id}
                  style={
                    btn.primary
                      ? { backgroundColor: '#15803d', color: '#ffffff', border: '1px solid #14532d' }
                      : { backgroundColor: '#ffffff', color: '#14532d', border: '1px solid #16a34a' }
                  }
                  onClick={(e) => callGlobal('handlePaikarTotalSummaryPrint', e.nativeEvent, btn.size, 'kotiyan')}
                  title={btn.title}
                >
                  <span>{btn.label}</span>
                </Button>
              ))}
            </div>
          </div>
        </div>

        <div className="ledger-paper-card p-3.5 sm:px-6 sm:py-5">
          <div className="ledger-paper-header items-center mb-4 pb-3.5">
            <div>
              <div className="no-print flex items-center gap-2 mb-1 flex-wrap">
                <span className="role-badge badge-admin no-print" id="kotiyan-role-indicator">
                  সুপার অ্যাডমিন
                </span>
                <span className="eod-badge no-print">একত্রিত লেজার</span>
                <span
                  id="kotiyan-status-tag"
                  className="role-badge no-print bg-[#fef3c7] text-[#92400e] border border-[#fde68a]"
                >
                  চলতি খতিয়ান
                </span>
              </div>
              <div id="kotiyan-arot-banner" className="no-print text-xs sm:text-[13.5px] font-semibold sm:font-bold text-[#15803d] mt-1">
                বিসমিল্লাহ ও খাজা আজমির পান আড়ত • প্রোঃ হাজী মোহাম্মদ হারুন সওদাগর • প্রতিষ্ঠাতা: আলহাজ্ব নুরুল ইসলাম সওদাগর
              </div>
              <h2 className="ledger-paper-title text-lg sm:text-[24px] font-bold sm:font-extrabold text-[#0f172a] mt-0.5">
                দৈনিক খতিয়ান (একত্রিত লেজার)
              </h2>
              <div className="text-xs sm:text-[14.5px] text-slate-600 mt-1 font-semibold" id="kotiyan-date-header">
                তারিখ: [Today&apos;s Date]
              </div>
            </div>
            <div id="kotiyan-header-action-wrap" className="no-print text-right" />
          </div>

          <div id="kotiyan-filter-banner" className="no-print" />
          <div id="kotiyan-date-kachis-bar" className="no-print" />
          <div id="kotiyan-customer-grid" className="kotiyan-customer-grid" />

          <div className="kotiyan-bottom-summary flex justify-end items-center bg-slate-50 border border-slate-300 rounded-lg px-4 py-3 sm:px-5 sm:py-3.5">
            <div className="flex items-center gap-2.5">
              <span className="text-sm sm:text-base font-bold text-[#0f172a]">সর্বমোট আদায়যোগ্য:</span>
              <strong id="kotiyan-grand-total-display" className="text-[#059669] text-lg sm:text-[22px] font-bold sm:font-extrabold">
                ৳ ০.০০
              </strong>
            </div>
          </div>

          <div
            id="kotiyan-finalized-banner"
            className="no-print hidden mt-5 bg-[#f0fdf4] border border-[#86efac] rounded-lg px-4 py-4 text-[#166534]"
          >
            <div className="flex items-center gap-2.5">
              <span className="text-xl sm:text-[22px]">✓</span>
              <div>
                <strong className="text-sm sm:text-[15px]">দৈনিক খতিয়ান চূড়ান্ত হয়েছে!</strong>
                <p className="text-xs sm:text-[13px] mt-0.5 text-[#15803d]">
                  আজকের হিসাব ক্লোজিং সম্পন্ন হয়েছে।
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="kotiyan-print-container print-only" id="kotiyan-print-container" />
      <div className="kotiyan-summary-print-container print-only" id="kotiyan-summary-print-container" />
    </div>
  );
}

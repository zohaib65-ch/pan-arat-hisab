'use client';

import { callGlobal } from '../../lib/globalActions';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Table, TableBody, TableHead, TableHeader, TableRow } from '../ui/table';

const CHALAN_STATS = [
  { label: 'কাঁচির নাম', id: 'chalan-stat-name', defaultVal: '-' },
  { label: 'মোট বিক্রয় রো', id: 'chalan-stat-rows', defaultVal: '০ টি' },
  { label: 'মোট বিরা', id: 'chalan-stat-qty', defaultVal: '০', style: { color: '#0284c7' } },
  { label: 'পণ্যমূল্য', id: 'chalan-stat-total', defaultVal: '৳ ০.০০', style: { color: '#059669', fontSize: '19px' } },
];

const CHALAN_SUPPLIER_FIELDS = [
  { id: 'chalan-meta-name-input', field: 'name', label: 'পার্টির নাম' },
  { id: 'chalan-meta-phone-input', field: 'phone', label: 'মোবাইল নম্বর' },
  { id: 'chalan-meta-address-input', field: 'address', label: 'ঠিকানা' },
];

const SOURCE_TOKA_COLUMNS: Array<{ label: string; style: React.CSSProperties }> = [
  { label: 'নং/দাগ', style: { width: '82px', textAlign: 'center' } },
  { label: 'পাইকারের নাম', style: { minWidth: '155px', textAlign: 'left' } },
  { label: 'বিরা', style: { width: '96px', textAlign: 'right' } },
  { label: 'দর', style: { width: '96px', textAlign: 'right' } },
  { label: 'মোট টাকা', style: { width: '120px', textAlign: 'right' } },
];

const CHALAN_WORKING_COLUMNS: Array<{ label: string; className?: string; style: React.CSSProperties }> = [
  { label: 'বীরা', className: 'col-qty', style: { width: '140px', textAlign: 'right' } },
  { label: 'দর', className: 'col-rate', style: { width: '130px', textAlign: 'right' } },
  { label: 'টাকা', style: { width: '150px', textAlign: 'right' } },
  { label: 'অ্যাকশন', style: { width: '52px', textAlign: 'center' } },
];

const CHALAN_DEDUCTION_FIELDS = [
  { id: 'deduct-pani-input', field: 'pani', label: 'পানি', placeholder: '০' },
  { id: 'deduct-hasil-input', field: 'hasil', label: 'হাসিল', placeholder: '০' },
  { id: 'deduct-bhara-input', field: 'bhara', label: 'ভাড়া', placeholder: '০' },
  { id: 'deduct-bechal-input', field: 'bechal', label: 'বেচাল', placeholder: '' },
  { id: 'deduct-onnano-input', field: 'onnano', label: 'কুলি', placeholder: '০' },
];

const CHALAN_ADJUSTMENT_FIELDS = [
  { id: 'deduct-briddhi-input', field: 'briddhi', label: 'বৃদ্ধি (+)', color: '#6b21a8' },
  { id: 'deduct-howlad-input', field: 'howlad', label: 'হাওলাদ (-)', color: '#991b1b' },
];

export function ChalanView() {
  return (
    <div className="chalan-view" id="view-chalan">
      <div id="chalan-hub-container" className="no-print" />

      <div id="chalan-sheet-container" style={{ display: 'none' }}>
        <div className="no-print flex gap-2 mb-4 flex-wrap">
          <Button
            variant="unstyled"
            size="none"
            className="page-back-btn font-bold"
            onClick={() => callGlobal('openChalanHub')}
          >
            ← সকল চালানের তালিকা (আর্কাইভ)
          </Button>
          <Button
            variant="unstyled"
            size="none"
            className="page-back-btn font-semibold"
            onClick={() => callGlobal('switchView', 'toka')}
          >
            ← ফিরে যান (টোকা)
          </Button>
        </div>

        <div className="ledger-paper-card chalan-screen-content no-print">
          <div className="ledger-paper-header">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="eod-badge" id="chalan-kachi-tag">কাঁচি</span>
                <span className="role-badge badge-employee" id="chalan-role-tag">স্টাফ</span>
              </div>
              <div id="chalan-arot-banner" className="text-xs sm:text-[13.5px] font-bold text-[#15803d] mb-0.5">
                বিসমিল্লাহ ও খাজা আজমির পান আড়ত • প্রোঃ হাজী মোহাম্মদ হারুন সওদাগর • প্রতিষ্ঠাতা: আলহাজ্ব নুরুল ইসলাম সওদাগর
              </div>
              <h2 className="ledger-paper-title text-lg sm:text-2xl font-bold sm:font-extrabold" id="chalan-title-display">
                কাঁচি বিক্রয় চালান
              </h2>
              <p className="ledger-paper-subtitle" id="chalan-date-subtitle">তারিখ ও সময়</p>
            </div>

            <div className="flex gap-2 items-center flex-wrap">
              <select
                id="chalan-kachi-switcher"
                className="input-text no-print px-2.5 py-1.5 text-[13.5px] font-semibold min-h-[36px] cursor-pointer"
                onChange={(e) => callGlobal('openChalanView', e.currentTarget.value)}
              />
              <Button
                variant="unstyled"
                size="none"
                className="btn btn-secondary no-print font-bold cursor-pointer"
                id="btn-print-chalan"
                onClick={(e) => callGlobal('handleChalanPrint', e.nativeEvent)}
              >
                🖨️ চালান প্রিন্ট করুন (A4 পেজে ২ কপি)
              </Button>
            </div>
          </div>

          <div className="ledger-stats-bar">
            {CHALAN_STATS.map((s) => (
              <div key={s.id} className="ledger-stat-box">
                <span className="ledger-stat-label">{s.label}</span>
                <span className="ledger-stat-val" id={s.id} style={s.style}>
                  {s.defaultVal}
                </span>
              </div>
            ))}
          </div>

          <div className="chalan-meta-card mb-5 bg-white border-[1.5px] border-[#86efac] rounded-lg px-3.5 py-3 sm:px-4.5 sm:py-3.5 shadow-xs">
            <div className="flex justify-between items-center mb-2.5 flex-wrap gap-2">
              <h3 className="text-sm sm:text-[15px] font-bold sm:font-extrabold text-[#14532d] m-0 flex items-center gap-1.5">
                <span>পার্টির তথ্য (চালানের জন্য বিবরণ)</span>
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {CHALAN_SUPPLIER_FIELDS.map((f) => (
                <div key={f.id} className="deduction-field-group">
                  <label className="deduction-label" htmlFor={f.id}>
                    <span>{f.label}</span>
                  </label>
                  <div className="input-with-symbol">
                    <Input
                      unstyled
                      type="text"
                      id={f.id}
                      className="deduction-input pl-3 font-bold text-[#0f172a]"
                      placeholder={f.label}
                      onInput={(e) => callGlobal('handleChalanSupplierInfoChange', f.field, e.currentTarget.value)}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="chalan-tables-dual-view">
            <div className="chalan-source-toka-card">
              <div className="chalan-source-header">
                <div className="chalan-source-title-wrap">
                  <span className="text-lg">📌</span>
                  <h3 className="chalan-source-title">
                    মূল টোকা রেফারেন্স (<span id="source-toka-kachi-name">কাঁচি</span>)
                  </h3>
                </div>
                <div className="chalan-source-summary">
                  মোট বিরা: <strong id="source-toka-total-bira" className="text-[#0369a1]">০</strong> | পণ্যমূল্য:{' '}
                  <strong id="source-toka-total-amount" className="text-[#15803d]">৳ ০.০০</strong>
                </div>
              </div>
              <Table
                wrapperClassName="chalan-source-table-wrapper"
                className="cust-table"
                id="source-toka-table"
              >
                <TableHeader>
                  <TableRow>
                    {SOURCE_TOKA_COLUMNS.map((col) => (
                      <TableHead key={col.label} style={col.style}>
                        {col.label}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody id="source-toka-tbody" />
              </Table>
            </div>

            <div className="chalan-editable-working-card">
              <div className="chalan-prep-header">
                <div>
                  <h3 className="chalan-prep-title">
                    <span>চালান প্রস্তুতকরণ (প্রিন্টের জন্য)</span>
                  </h3>
                </div>
                <div className="chalan-prep-actions">
                  <Button
                    variant="unstyled"
                    size="none"
                    className="btn btn-secondary"
                    onClick={() => callGlobal('handleChalanResetFromToka')}
                  >
                    টোকা থেকে রিসেট
                  </Button>
                  <Button
                    variant="unstyled"
                    size="none"
                    className="btn btn-primary"
                    onClick={() => callGlobal('handleChalanAddRow')}
                  >
                    + নতুন রো
                  </Button>
                </div>
              </div>

              <Table
                wrapperClassName="chalan-working-table-wrapper"
                className="cust-table"
                id="chalan-items-table"
              >
                <TableHeader>
                  <TableRow>
                    {CHALAN_WORKING_COLUMNS.map((col) => (
                      <TableHead key={col.label} className={col.className} style={col.style}>
                        {col.label}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody id="chalan-tbody" />
                <tfoot>
                  <tr className="chalan-screen-ponno-row bg-[#f0fdf4] border-t-2 border-[#86efac]">
                    <td id="chalan-total-bira-display" className="text-right font-extrabold text-[#0f172a]">
                      ০
                    </td>
                    <td className="chalan-total-lbl-cell text-right font-bold text-slate-600">মোট:</td>
                    <td id="chalan-ponno-mulya-display" className="text-right font-extrabold text-[#0369a1]">
                      ৳ ০.০০
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </Table>
            </div>
          </div>

          <div className="chalan-deductions-card">
            <div className="chalan-section-header">
              <div>
                <h3 className="text-sm sm:text-base font-bold sm:font-extrabold text-[#14532d] m-0">
                  খরচ ও কর্তন বিবরণী (পণ্যমূল্য থেকে বিয়োগ)
                </h3>
              </div>
              <div className="commission-badge">
                <span>কমিশন:</span>
                <span id="chalan-commission-badge-text">১২%</span>
              </div>
            </div>

            <div className="chalan-deductions-grid">
              <div className="deduction-field-group">
                <label className="deduction-label" htmlFor="deduct-commission-percent-input">
                  <span>কমিশন</span>
                  <span className="rate-tag" id="deduct-commission-rate-tag">হার: ১২%</span>
                </label>
                <div className="flex gap-2 items-center">
                  <div className="input-with-symbol w-[86px] shrink-0 relative">
                    <Input
                      unstyled
                      type="text"
                      id="deduct-commission-percent-input"
                      className="deduction-input py-2 pr-6 pl-2.5 text-center font-extrabold text-[#166534]"
                      defaultValue="১২"
                      placeholder="১২"
                      onInput={(e) => callGlobal('handleDeductionChange', 'commissionPercent', e.currentTarget.value)}
                    />
                    <span className="absolute right-2 font-extrabold text-[#166534] text-[13px] pointer-events-none">
                      %
                    </span>
                  </div>
                  <div className="input-with-symbol flex-1 relative">
                    <span className="currency-symbol">৳</span>
                    <Input
                      unstyled
                      type="text"
                      id="deduct-commission-display"
                      className="deduction-input input-readonly font-extrabold text-[#14532d]"
                      readOnly
                      defaultValue="০.০০"
                      tabIndex={-1}
                    />
                  </div>
                </div>
                <span className="deduct-hint" id="deduct-commission-hint">মোট পণ্যমূল্যের ১২% কমিশন</span>
              </div>

              {CHALAN_DEDUCTION_FIELDS.map((d) => (
                <div key={d.id} className="deduction-field-group">
                  <label className="deduction-label" htmlFor={d.id}>
                    <span>{d.label}</span>
                  </label>
                  <div className="input-with-symbol">
                    <span className="currency-symbol">৳</span>
                    <Input
                      unstyled
                      type="text"
                      inputMode="decimal"
                      id={d.id}
                      className="deduction-input"
                      placeholder={d.placeholder}
                      onInput={(e) => callGlobal('handleDeductionChange', d.field, e.currentTarget.value)}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-3.5 pt-3 border-t border-dashed border-slate-300 flex justify-between items-center flex-wrap gap-2">
              <span className="text-[13px] sm:text-[13.5px] font-bold text-slate-600">
                পণ্যমূল্য থেকে সকল কর্তন বাদে অবশিষ্ট টাকা:
              </span>
              <div className="text-sm sm:text-[15px] font-extrabold text-[#0f172a] bg-white px-3 py-1 rounded-md border border-slate-300">
                কর্তন বাদে: <span id="chalan-after-korton-inline" className="text-[#0369a1]">৳ ০.০০</span>
              </div>
            </div>
          </div>

          <div className="chalan-adjustment-card mt-4.5 mb-6 bg-[#faf5ff] border-[1.5px] border-[#d8b4fe] rounded-lg px-3.5 py-3 sm:px-4.5 sm:py-3.5">
            <div className="flex justify-between items-center mb-3 flex-wrap gap-2">
              <h4 className="text-sm sm:text-[15px] font-bold sm:font-extrabold text-[#581c87] m-0 flex items-center gap-1.5">
                <span>বৃদ্ধি (+) ও হাওলাদ (-) সমন্বয়</span>
              </h4>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {CHALAN_ADJUSTMENT_FIELDS.map((adj) => (
                <div key={adj.id} className="deduction-field-group">
                  <label className="deduction-label font-bold" htmlFor={adj.id} style={{ color: adj.color }}>
                    <span>{adj.label}</span>
                  </label>
                  <div className="input-with-symbol">
                    <span className="currency-symbol">৳</span>
                    <Input
                      unstyled
                      type="text"
                      id={adj.id}
                      className="deduction-input font-bold"
                      placeholder="০"
                      style={{ color: adj.color }}
                      onInput={(e) => callGlobal('handleDeductionChange', adj.field, e.currentTarget.value)}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="chalan-summary-card">
            <div className="summary-card-inner flex items-center justify-around flex-wrap gap-2">
              <div className="summary-metric-box">
                <span className="summary-metric-label">পণ্যমূল্য</span>
                <span className="summary-metric-val val-ponno" id="chalan-summary-ponno">৳ ০.০০</span>
                <span className="summary-metric-note" id="chalan-summary-bira-note">মোট বিরা: ০</span>
              </div>
              <div className="summary-math-symbol">−</div>
              <div className="summary-metric-box">
                <span className="summary-metric-label">মোট কর্তন</span>
                <span className="summary-metric-val val-korton" id="chalan-summary-korton">৳ ০.০০</span>
                <span className="summary-metric-note" id="chalan-summary-korton-note">কমিশন + খরচ</span>
              </div>
              <div className="summary-math-symbol">=</div>
              <div className="summary-metric-box bg-slate-50 border border-slate-300 rounded-md px-2.5 py-1.5">
                <span className="summary-metric-label">কর্তন বাদে</span>
                <span className="summary-metric-val text-[#0f172a] text-base font-extrabold" id="chalan-summary-after-korton">
                  ৳ ০.০০
                </span>
              </div>
              <div className="summary-math-symbol">−</div>
              <div className="summary-metric-box">
                <span className="summary-metric-label">(-) হাওলাদ</span>
                <span className="summary-metric-val text-[#b91c1c] text-base font-extrabold" id="chalan-summary-howlad">
                  ৳ ০.০০
                </span>
              </div>
              <div className="summary-math-symbol">=</div>
              <div className="summary-metric-box bg-[#fef2f2] border border-[#fca5a5] rounded-md px-2.5 py-1.5">
                <span className="summary-metric-label">হাওলাদ বাদে মোট</span>
                <span className="summary-metric-val text-[#991b1b] text-base font-extrabold" id="chalan-summary-after-howlad">
                  ৳ ০.০০
                </span>
              </div>
              <div className="summary-math-symbol">+</div>
              <div className="summary-metric-box">
                <span className="summary-metric-label">(+) বৃদ্ধি</span>
                <span className="summary-metric-val text-[#6b21a8] text-base font-extrabold" id="chalan-summary-briddhi">
                  ৳ ০.০০
                </span>
              </div>
              <div className="summary-math-symbol">=</div>
              <div className="summary-metric-box highlight-box">
                <span className="summary-metric-label">সর্বমোট টাকা</span>
                <span className="summary-metric-val val-sorbomot" id="chalan-summary-sorbomot">৳ ০.০০</span>
                <span className="summary-metric-note text-[#166534]">মহাজনকে প্রদেয়</span>
              </div>
            </div>

            <div
              id="chalan-print-error-banner"
              className="hidden bg-[#fef2f2] border-[1.5px] border-[#f87171] text-[#b91c1c] px-3.5 py-2.5 rounded-md font-bold text-[13.5px] mb-3 text-center"
            />
            <div className="chalan-actions-bar">
              <Button
                variant="unstyled"
                size="none"
                className="btn btn-secondary font-semibold"
                onClick={() => callGlobal('switchView', 'toka')}
              >
                ← টোকাতে ফিরুন
              </Button>
              <Button
                variant="unstyled"
                size="none"
                className="btn btn-primary btn-print-cta cursor-pointer"
                id="btn-print-chalan-cta"
                onClick={(e) => callGlobal('handleChalanPrint', e.nativeEvent)}
              >
                🖨️ চালান প্রিন্ট করুন (A4 পেজে ২ কপি)
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="chalan-print-container print-only" id="chalan-print-container">
        <div className="chalan-print-copy" id="chalan-copy-1" />
        <div className="chalan-print-divider">
          <span className="chalan-print-scissors">✂</span>
        </div>
        <div className="chalan-print-copy" id="chalan-copy-2" />
      </div>
    </div>
  );
}

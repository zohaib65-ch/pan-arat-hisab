'use client';

import { Pin, Printer, Scissors } from 'lucide-react';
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
  { label: 'বীরা', className: 'col-qty w-19.5 min-w-19.5 max-w-19.5 box-border align-top! [table.kachi-table_&:is(th)]:text-[14.5px]! [table.kachi-table_&:is(th)]:font-extrabold! [table.kachi-table_&:is(th)]:text-[#14532d]! [table.kachi-table_&:is(th)]:pr-1.5! [table.kachi-table_&:is(th)]:text-right [table.cust-table_&&:is(th)]:text-[14.5px]! [table.cust-table_&&:is(th)]:font-extrabold! [table.cust-table_&&:is(th)]:text-[#14532d]! [table.cust-table_&&:is(th)]:pr-1.5! [table.cust-table_&&:is(th)]:text-right not-print:[#view-toka_&]:w-22.5 not-print:[#view-toka_&]:min-w-22.5 not-print:[#view-toka_&]:max-w-22.5 not-print:[#view-toka_table.kachi-table_&:is(th)]:text-[16px]! not-print:[#view-toka_table.kachi-table_&:is(th)]:pr-1.75! not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:w-26 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:min-w-24 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:max-w-30 not-print:lg:[#view-toka_.kachi-card.is-horizontally-full_&]:w-30', style: { width: '140px', textAlign: 'right' } },
  { label: 'দর', className: 'col-rate w-20.5 min-w-20.5 max-w-20.5 box-border align-top! [table.kachi-table_&:is(th)]:text-[14.5px]! [table.kachi-table_&:is(th)]:font-extrabold! [table.kachi-table_&:is(th)]:text-[#14532d]! [table.kachi-table_&:is(th)]:pr-1.5! [table.kachi-table_&:is(th)]:text-right [table.cust-table_&&:is(th)]:text-[14.5px]! [table.cust-table_&&:is(th)]:font-extrabold! [table.cust-table_&&:is(th)]:text-[#14532d]! [table.cust-table_&&:is(th)]:pr-1.5! [table.cust-table_&&:is(th)]:text-right not-print:[#view-toka_&]:w-23.5 not-print:[#view-toka_&]:min-w-23.5 not-print:[#view-toka_&]:max-w-23.5 not-print:[#view-toka_table.kachi-table_&:is(th)]:text-[16px]! not-print:[#view-toka_table.kachi-table_&:is(th)]:pr-1.75! not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:w-27 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:min-w-24.5 not-print:md:[#view-toka_.kachi-card.is-horizontally-full_&]:max-w-31 not-print:lg:[#view-toka_.kachi-card.is-horizontally-full_&]:w-31', style: { width: '130px', textAlign: 'right' } },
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
    <div className="chalan-view hidden! [&.active]:block! print:[&:not(.active)]:hidden! print:[body.is-printing-kotiyan_&&&]:hidden! print:[body.is-printing-kotiyan-summary_&&&]:hidden! print:[body.is-printing-chalan_&]:p-0! print:[body.is-printing-chalan_&]:m-0! print:[body.is-printing-chalan_&&&&]:block! print:[body.is-printing-chalan_&]:w-full! print:[&.active]:p-0! print:[&.active]:m-0! print:[&&.active]:block! print:[&.active]:w-full! print:[body.is-printing-pos-memo_&&&&&]:hidden!" id="view-chalan">
      <div id="chalan-hub-container" className="no-print print:hidden!" />

      <div id="chalan-sheet-container" style={{ display: 'none' }}>
        <div className="no-print flex gap-2 mb-4 flex-wrap print:hidden!">
          <Button
            variant="unstyled"
            size="none"
            className="page-back-btn font-bold py-1.5 px-3 gap-1.5 inline-flex items-center bg-[#f8fafc] [border:1px_solid_#cbd5e1] text-[#334155] text-[13.5px] font-semibold [&&]:rounded-md cursor-pointer [transition:background-color_0.12s_ease,border-color_0.12s_ease,color_0.12s_ease] mb-4 [font-family:inherit] hover:bg-[#ffffff] hover:border-[#0f172a] hover:text-[#0f172a] print:hidden!"
            onClick={() => callGlobal('openChalanHub')}
          >
            ← সকল চালানের তালিকা (আর্কাইভ)
          </Button>
          <Button
            variant="unstyled"
            size="none"
            className="page-back-btn font-semibold py-1.5 px-3 gap-1.5 inline-flex items-center bg-[#f8fafc] [border:1px_solid_#cbd5e1] text-[#334155] text-[13.5px] font-semibold [&&]:rounded-md cursor-pointer [transition:background-color_0.12s_ease,border-color_0.12s_ease,color_0.12s_ease] mb-4 [font-family:inherit] hover:bg-[#ffffff] hover:border-[#0f172a] hover:text-[#0f172a] print:hidden!"
            onClick={() => callGlobal('switchView', 'toka')}
          >
            ← ফিরে যান (টোকা)
          </Button>
        </div>

        <div className="ledger-paper-card chalan-screen-content no-print p-6 bg-[#ffffff] [border:1px_solid_#cbd5e1] [&&]:rounded-lg mb-6 [box-shadow:0_1px_4px_rgba(0,0,0,0.05)] print:hidden! print:[body.is-printing-chalan_&]:hidden! print:[#view-chalan.active_&]:hidden!">
          <div className="ledger-paper-header gap-3 flex flex-col pb-4 [border-bottom:1px_solid_#e2e8f0] mb-4.5 sm:flex-row sm:justify-between sm:items-center">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="eod-badge py-0.5 px-2 inline-block text-[11.5px] font-bold text-[#0369a1] bg-[#f0f9ff] [border:1px_solid_#bae6fd] [&&]:rounded-sm mb-1.5 print:hidden! not-print:[#view-toka_#end-of-day-actions_&]:py-0.75 not-print:[#view-toka_#end-of-day-actions_&]:px-2.5 not-print:[#view-toka_#end-of-day-actions_&]:text-[13px]" id="chalan-kachi-tag">কাঁচি</span>
                <span className="role-badge badge-employee py-0.5 px-1.5 text-[11px] font-bold rounded-sm bg-[#f1f5f9] text-[#334155] [&.badge-admin]:bg-[#fef3c7] [&.badge-admin]:text-[#92400e] [&.badge-admin]:[border:1px_solid_#fde68a] [&.badge-employee]:bg-[#e0f2fe] [&.badge-employee]:text-[#0369a1] [&.badge-employee]:[border:1px_solid_#bae6fd] print:hidden!" id="chalan-role-tag">স্টাফ</span>
              </div>
              <div id="chalan-arot-banner" className="text-xs sm:text-[13.5px] font-bold text-[#15803d] mb-0.5">
                বিসমিল্লাহ ও খাজা আজমির পান আড়ত • প্রোঃ হাজী মোহাম্মদ হারুন সওদাগর • প্রতিষ্ঠাতা: আলহাজ্ব নুরুল ইসলাম সওদাগর
              </div>
              <h2 className="ledger-paper-title leading-[calc(1.75/1.125)] sm:leading-[calc(2/1.5)] text-[22px] font-bold text-[#0f172a]" id="chalan-title-display">
                কাঁচি বিক্রয় চালান
              </h2>
              <p className="ledger-paper-subtitle text-[13.5px] text-[#64748b]" id="chalan-date-subtitle">তারিখ ও সময়</p>
            </div>

            <div className="flex gap-2 items-center flex-wrap">
              <select
                id="chalan-kachi-switcher"
                className="input-text no-print font-semibold cursor-pointer py-1 px-1.5 w-full text-[13.5px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-sm text-[#1e293b] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] m-0! h-8.5! min-h-8.5! max-h-8.5! box-border! not-print:[#add-kachi-modal_&]:py-1.5! not-print:[#add-kachi-modal_&]:px-3! not-print:[#add-kachi-modal_&]:text-[16px]! not-print:[#add-kachi-modal_&]:h-10! not-print:[#add-kachi-modal_&]:min-h-10! not-print:[#add-kachi-modal_&]:max-h-10! not-print:[#edit-kachi-modal_&]:py-1.5! not-print:[#edit-kachi-modal_&]:px-3! not-print:[#edit-kachi-modal_&]:text-[16px]! not-print:[#edit-kachi-modal_&]:h-10! not-print:[#edit-kachi-modal_&]:min-h-10! not-print:[#edit-kachi-modal_&]:max-h-10! not-print:[#customer-cash-memo-modal_&&]:py-1.5! not-print:[#customer-cash-memo-modal_&&]:px-3! not-print:[#customer-cash-memo-modal_&&]:text-[16px]! not-print:[#customer-cash-memo-modal_&&]:h-10! not-print:[#customer-cash-memo-modal_&&]:min-h-10! not-print:[#customer-cash-memo-modal_&&]:max-h-10! print:hidden!"
                onChange={(e) => callGlobal('openChalanView', e.currentTarget.value)}
              />
              <Button
                variant="unstyled"
                size="none"
                className="btn btn-secondary no-print font-bold cursor-pointer py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
                id="btn-print-chalan"
                onClick={(e) => callGlobal('handleChalanPrint', e.nativeEvent)}
              >
                <Printer size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /> চালান প্রিন্ট করুন (A4 পেজে ২ কপি)
              </Button>
            </div>
          </div>

          <div className="ledger-stats-bar py-3.5 px-4 gap-3 grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] bg-[#f8fafc] [border:1px_solid_#e2e8f0] [&&]:rounded-md mb-5 print:hidden!">
            {CHALAN_STATS.map((s) => (
              <div key={s.id} className="ledger-stat-box gap-0.5 flex flex-col">
                <span className="ledger-stat-label text-[12px] text-[#64748b] font-medium">{s.label}</span>
                <span className="ledger-stat-val text-[17px] font-bold text-[#0f172a]" id={s.id} style={s.style}>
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
                <div key={f.id} className="deduction-field-group gap-1.5 flex flex-col">
                  <label className="deduction-label text-[13.5px] font-bold text-[#1e293b] flex justify-between items-center" htmlFor={f.id}>
                    <span>{f.label}</span>
                  </label>
                  <div className="input-with-symbol relative flex items-center">
                    <Input
                      unstyled
                      type="text"
                      id={f.id}
                      className="deduction-input pl-3 font-bold text-[#0f172a] py-2 w-full pr-3 pl-7 [border:1.5px_solid_#cbd5e1] [&&]:rounded-md text-[15px] font-bold text-[#0f172a] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] [font-family:inherit] box-border focus:border-[#0284c7] focus:[box-shadow:0_0_0_3px_rgba(2,132,199,0.15)] [&.input-readonly]:bg-[#f8fafc] [&.input-readonly]:border-[#e2e8f0] [&.input-readonly]:text-[#15803d] [&.input-readonly]:cursor-not-allowed"
                      placeholder={f.label}
                      onInput={(e) => callGlobal('handleChalanSupplierInfoChange', f.field, e.currentTarget.value)}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="chalan-tables-dual-view gap-5 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] [align-items:start] mb-6 max-lg:gap-5 max-lg:grid-cols-[1fr]">
            <div className="chalan-source-toka-card py-4.5 px-5 min-w-0 box-border bg-[#f8fafc] [border:1.5px_solid_#cbd5e1] [&&]:rounded-[10px] min-h-107.5 flex flex-col [box-shadow:0_2px_8px_rgba(15,23,42,0.04)] max-lg:p-5 max-lg:min-h-117.5 max-[641px]:[&&]:py-3.5 max-[641px]:[&&]:px-3 max-[641px]:[&&]:min-h-90">
              <div className="chalan-source-header gap-2.5 flex justify-between items-center mb-3.5 pb-2.5 [border-bottom:1.5px_solid_#e2e8f0] flex-wrap">
                <div className="chalan-source-title-wrap gap-2 flex items-center">
                  <span className="text-lg"><Pin size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /></span>
                  <h3 className="chalan-source-title m-0 text-[18.5px] font-extrabold text-[#1e293b] leading-[1.3] tracking-[-0.01em] max-lg:text-[20px] max-[641px]:[&&]:text-[17px]">
                    মূল টোকা রেফারেন্স (<span id="source-toka-kachi-name">কাঁচি</span>)
                  </h3>
                </div>
                <div className="chalan-source-summary py-1.25 px-2.5 text-[14px] text-[#475569] font-bold bg-[#ffffff] [border:1px_solid_#cbd5e1] [&&]:rounded-md whitespace-nowrap max-lg:py-1.5 max-lg:px-3 max-lg:text-[15px] max-[641px]:[&&]:text-[13px] max-[641px]:whitespace-normal">
                  মোট বিরা: <strong id="source-toka-total-bira" className="text-[#0369a1]">০</strong> | পণ্যমূল্য:{' '}
                  <strong id="source-toka-total-amount" className="text-[#15803d]">৳ ০.০০</strong>
                </div>
              </div>
              <Table
                wrapperClassName="chalan-source-table-wrapper flex-[1_1_auto] min-h-77.5 max-h-105 overflow-y-auto overflow-x-auto bg-[#ffffff] [border:1px_solid_#cbd5e1] [&&]:rounded-lg [-webkit-overflow-scrolling:touch] max-lg:min-h-83.75 max-lg:max-h-115 max-[641px]:[&&]:min-h-62.5 max-[641px]:[&&]:max-h-90"
                className="cust-table [&:is(table)]:w-full [&:is(table)]:border-collapse [&:is(table)]:text-left [&:is(table)]:text-[13px] [&:is(table)_th]:py-1.75 [&:is(table)_th]:px-1.25 [&:is(table)_th]:bg-[#f8fafc] [&:is(table)_th]:text-[#14532d] [&:is(table)_th]:font-extrabold [&:is(table)_th]:text-[13.5px] [&:is(table)_th]:[border-bottom:1.5px_solid_#cbd5e1] [&:is(table)_th]:whitespace-nowrap [&:is(table)_th]:leading-[1.35] [&:is(table)_th]:align-middle! [&&:is(table)_td]:p-1 [&&:is(table)_td]:[border-bottom:1px_solid_#f1f5f9] [&:is(table)_td]:align-middle [&:is(table)_tr:hover_td]:bg-[#fafbfc] mb-0 [&&]:w-full [&_th]:py-2.5! [&_th]:px-2.75! [&_th]:text-[15px]! [&_th]:font-extrabold! [&_th]:text-[#14532d]! [&&&_th]:bg-[#f1f5f9] [&_th]:sticky [&_th]:top-0 [&_th]:z-2 [&&_td]:py-2.5! [&&_td]:px-2.75! [&&_td]:text-[15px]! [&_td]:leading-[1.35]! [&&_td]:align-middle! [&&&_td]:[border-bottom:1px_solid_#e2e8f0] max-lg:[&&&_th]:p-3! max-lg:[&&&_th]:text-[16px]! max-lg:[&&&&_td]:p-3! max-lg:[&&&&_td]:text-[16px]! max-[641px]:[&&&&_th]:py-2.25! max-[641px]:[&&&&_th]:px-2! max-[641px]:[&&&&_th]:text-[14px]! max-[641px]:[&&&&&_td]:py-2.25! max-[641px]:[&&&&&_td]:px-2! max-[641px]:[&&&&&_td]:text-[14px]!"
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

            <div className="chalan-editable-working-card py-4.5 px-5 min-w-0 box-border bg-[#ffffff] [border:1.5px_solid_#94a3b8] [&&]:rounded-[10px] min-h-107.5 flex flex-col [box-shadow:0_2px_8px_rgba(15,23,42,0.04)] max-lg:p-5 max-lg:min-h-117.5">
              <div className="chalan-prep-header gap-2.5 flex justify-between items-center mb-3.5 pb-2.5 [border-bottom:1.5px_solid_#e2e8f0] flex-wrap">
                <div>
                  <h3 className="chalan-prep-title m-0 gap-1.5 text-[18.5px] font-extrabold text-[#0f172a] flex items-center leading-[1.3] tracking-[-0.01em] max-lg:text-[20px]">
                    <span>চালান প্রস্তুতকরণ (প্রিন্টের জন্য)</span>
                  </h3>
                </div>
                <div className="chalan-prep-actions gap-2 flex items-center flex-wrap">
                  <Button
                    variant="unstyled"
                    size="none"
                    className="btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
                    onClick={() => callGlobal('handleChalanResetFromToka')}
                  >
                    টোকা থেকে রিসেট
                  </Button>
                  <Button
                    variant="unstyled"
                    size="none"
                    className="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]"
                    onClick={() => callGlobal('handleChalanAddRow')}
                  >
                    + নতুন রো
                  </Button>
                </div>
              </div>

              <Table
                wrapperClassName="chalan-working-table-wrapper [.chalan-editable-working-card_&]:flex-[1_1_auto] [.chalan-editable-working-card_&]:min-h-77.5 [.chalan-editable-working-card_&]:max-h-105 [.chalan-editable-working-card_&]:overflow-y-auto [.chalan-editable-working-card_&]:overflow-x-auto [.chalan-editable-working-card_&]:[border:1px_solid_#e2e8f0] [.chalan-editable-working-card_&&]:rounded-lg [.chalan-editable-working-card_&]:[-webkit-overflow-scrolling:touch] max-lg:[.chalan-editable-working-card_&]:min-h-83.75 max-lg:[.chalan-editable-working-card_&]:max-h-115"
                className="cust-table [&:is(table)]:w-full [&:is(table)]:border-collapse [&:is(table)]:text-left [&:is(table)]:text-[13px] [&:is(table)_th]:py-1.75 [&:is(table)_th]:px-1.25 [&:is(table)_th]:bg-[#f8fafc] [&:is(table)_th]:text-[#14532d] [&:is(table)_th]:font-extrabold [&:is(table)_th]:text-[13.5px] [&:is(table)_th]:[border-bottom:1.5px_solid_#cbd5e1] [&:is(table)_th]:whitespace-nowrap [&:is(table)_th]:leading-[1.35] [&:is(table)_th]:align-middle! [&&:is(table)_td]:p-1 [&&:is(table)_td]:[border-bottom:1px_solid_#f1f5f9] [&:is(table)_td]:align-middle [&:is(table)_tr:hover_td]:bg-[#fafbfc] [&&&&&_th]:p-2.5! [&&&&&_th]:text-[15.5px]! [&_th]:font-extrabold! [&_th]:text-[#14532d]! [&&&_th]:bg-[#f8fafc] [&_th]:sticky [&_th]:top-0 [&_th]:z-2 [&&_td]:py-1.75! [&&_td]:px-2! [&&_td]:align-middle! [&_td[id^=chalan-row-total-]]:text-[16.5px]! [&_td[id^=chalan-row-total-]]:font-extrabold! max-lg:[&&&&&&_th]:py-3! max-lg:[&&&&&&_th]:px-2.5! max-lg:[&&&&&&_th]:text-[16px]! max-lg:[&&&&_td]:p-2! max-lg:[&_td[id^=chalan-row-total-]]:text-[17.5px]!"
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
                  <tr className="chalan-screen-ponno-row bg-[#f0fdf4] border-t-2 border-[#86efac] [#chalan-items-table_tfoot_&_td]:p-2.5!">
                    <td id="chalan-total-bira-display" className="text-right font-extrabold text-[#0f172a] [#chalan-items-table_&]:text-[17px]! [#chalan-items-table_&]:font-extrabold! [#chalan-items-table_&]:text-[#0f172a] max-lg:[#chalan-items-table_&]:text-[18px]!">
                      ০
                    </td>
                    <td className="chalan-total-lbl-cell text-right font-bold text-slate-600 [#chalan-items-table_&]:text-[14.5px]! [#chalan-items-table_&]:font-bold! [#chalan-items-table_&]:text-[#334155]! max-lg:[#chalan-items-table_&]:text-[15.5px]!">মোট:</td>
                    <td id="chalan-ponno-mulya-display" className="text-right font-extrabold text-[#0369a1] [#chalan-items-table_&]:text-[18px]! [#chalan-items-table_&]:font-extrabold! [#chalan-items-table_&]:text-[#0369a1] max-lg:[#chalan-items-table_&]:text-[19px]!">
                      ৳ ০.০০
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </Table>
            </div>
          </div>

          <div className="chalan-deductions-card p-5 bg-[#ffffff] [border:1px_solid_#cbd5e1] [&&]:rounded-lg mb-5">
            <div className="chalan-section-header gap-3 flex justify-between items-start flex-wrap [border-bottom:1px_solid_#e2e8f0] pb-3.5 mb-4.5">
              <div>
                <h3 className="text-sm sm:text-base font-bold sm:font-extrabold text-[#14532d] m-0">
                  খরচ ও কর্তন বিবরণী (পণ্যমূল্য থেকে বিয়োগ)
                </h3>
              </div>
              <div className="commission-badge py-1 px-2.5 gap-1.5 inline-flex items-center bg-[#f0fdf4] text-[#166534] [border:1px_solid_#bbf7d0] text-[12.5px] font-bold [&&]:rounded-md">
                <span>কমিশন:</span>
                <span id="chalan-commission-badge-text">১২%</span>
              </div>
            </div>

            <div className="chalan-deductions-grid gap-4 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))]">
              <div className="deduction-field-group gap-1.5 flex flex-col">
                <label className="deduction-label text-[13.5px] font-bold text-[#1e293b] flex justify-between items-center" htmlFor="deduct-commission-percent-input">
                  <span>কমিশন</span>
                  <span className="rate-tag text-[11.5px] text-[#15803d] font-semibold" id="deduct-commission-rate-tag">হার: ১২%</span>
                </label>
                <div className="flex gap-2 items-center">
                  <div className="input-with-symbol w-[86px] shrink-0 relative relative flex items-center">
                    <Input
                      unstyled
                      type="text"
                      id="deduct-commission-percent-input"
                      className="deduction-input py-2 pr-6 pl-2.5 text-center font-extrabold text-[#166534] py-2 w-full pr-3 pl-7 [border:1.5px_solid_#cbd5e1] [&&]:rounded-md text-[15px] font-bold text-[#0f172a] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] [font-family:inherit] box-border focus:border-[#0284c7] focus:[box-shadow:0_0_0_3px_rgba(2,132,199,0.15)] [&.input-readonly]:bg-[#f8fafc] [&.input-readonly]:border-[#e2e8f0] [&.input-readonly]:text-[#15803d] [&.input-readonly]:cursor-not-allowed"
                      defaultValue="১২"
                      placeholder="১২"
                      onInput={(e) => callGlobal('handleDeductionChange', 'commissionPercent', e.currentTarget.value)}
                    />
                    <span className="absolute right-2 font-extrabold text-[#166534] text-[13px] pointer-events-none">
                      %
                    </span>
                  </div>
                  <div className="input-with-symbol flex-1 relative relative flex items-center">
                    <span className="currency-symbol absolute left-2.5 text-[14px] font-bold text-[#64748b] pointer-events-none">৳</span>
                    <Input
                      unstyled
                      type="text"
                      id="deduct-commission-display"
                      className="deduction-input input-readonly font-extrabold text-[#14532d] py-2 w-full pr-3 pl-7 [border:1.5px_solid_#cbd5e1] [&&]:rounded-md text-[15px] font-bold text-[#0f172a] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] [font-family:inherit] box-border focus:border-[#0284c7] focus:[box-shadow:0_0_0_3px_rgba(2,132,199,0.15)] [&.input-readonly]:bg-[#f8fafc] [&.input-readonly]:border-[#e2e8f0] [&.input-readonly]:text-[#15803d] [&.input-readonly]:cursor-not-allowed"
                      readOnly
                      defaultValue="০.০০"
                      tabIndex={-1}
                    />
                  </div>
                </div>
                <span className="deduct-hint text-[11.5px] text-[#64748b]" id="deduct-commission-hint">মোট পণ্যমূল্যের ১২% কমিশন</span>
              </div>

              {CHALAN_DEDUCTION_FIELDS.map((d) => (
                <div key={d.id} className="deduction-field-group gap-1.5 flex flex-col">
                  <label className="deduction-label text-[13.5px] font-bold text-[#1e293b] flex justify-between items-center" htmlFor={d.id}>
                    <span>{d.label}</span>
                  </label>
                  <div className="input-with-symbol relative flex items-center">
                    <span className="currency-symbol absolute left-2.5 text-[14px] font-bold text-[#64748b] pointer-events-none">৳</span>
                    <Input
                      unstyled
                      type="text"
                      inputMode="decimal"
                      id={d.id}
                      className="deduction-input py-2 w-full pr-3 pl-7 [border:1.5px_solid_#cbd5e1] [&&]:rounded-md text-[15px] font-bold text-[#0f172a] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] [font-family:inherit] box-border focus:border-[#0284c7] focus:[box-shadow:0_0_0_3px_rgba(2,132,199,0.15)] [&.input-readonly]:bg-[#f8fafc] [&.input-readonly]:border-[#e2e8f0] [&.input-readonly]:text-[#15803d] [&.input-readonly]:cursor-not-allowed"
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
                <div key={adj.id} className="deduction-field-group gap-1.5 flex flex-col">
                  <label className="deduction-label font-bold text-[13.5px] font-bold text-[#1e293b] flex justify-between items-center" htmlFor={adj.id} style={{ color: adj.color }}>
                    <span>{adj.label}</span>
                  </label>
                  <div className="input-with-symbol relative flex items-center">
                    <span className="currency-symbol absolute left-2.5 text-[14px] font-bold text-[#64748b] pointer-events-none">৳</span>
                    <Input
                      unstyled
                      type="text"
                      id={adj.id}
                      className="deduction-input font-bold py-2 w-full pr-3 pl-7 [border:1.5px_solid_#cbd5e1] [&&]:rounded-md text-[15px] font-bold text-[#0f172a] bg-[#ffffff] [outline:none] [transition:border-color_0.15s_ease,box-shadow_0.15s_ease] [font-family:inherit] box-border focus:border-[#0284c7] focus:[box-shadow:0_0_0_3px_rgba(2,132,199,0.15)] [&.input-readonly]:bg-[#f8fafc] [&.input-readonly]:border-[#e2e8f0] [&.input-readonly]:text-[#15803d] [&.input-readonly]:cursor-not-allowed"
                      placeholder="০"
                      style={{ color: adj.color }}
                      onInput={(e) => callGlobal('handleDeductionChange', adj.field, e.currentTarget.value)}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="chalan-summary-card py-5 px-6 [background:linear-gradient(to_right,#f8fafc,#ffffff)] [border:2px_solid_#0f172a] [&&]:rounded-lg mb-6">
            <div className="summary-card-inner flex items-center justify-around flex-wrap gap-2 gap-4 flex items-center justify-between flex-wrap">
              <div className="summary-metric-box gap-0.75 flex flex-col [&&]:flex-1 min-w-40 [&.highlight-box]:py-2.5 [&.highlight-box]:px-3.5 [&.highlight-box]:bg-[#f0fdf4] [&.highlight-box]:[border:1.5px_solid_#86efac] [&&.highlight-box]:rounded-md">
                <span className="summary-metric-label text-[13px] font-bold text-[#64748b] [.summary-metric-box.highlight-box_&]:text-[#166534]">পণ্যমূল্য</span>
                <span className="summary-metric-val val-ponno text-[22px] font-extrabold text-[#0f172a] [&.val-ponno]:text-[#0369a1] [&&.val-korton]:text-[#dc2626] [&&&.val-sorbomot]:text-[#15803d] [&.val-sorbomot]:text-[24px]" id="chalan-summary-ponno">৳ ০.০০</span>
                <span className="summary-metric-note text-[11.5px] text-[#64748b]" id="chalan-summary-bira-note">মোট বিরা: ০</span>
              </div>
              <div className="summary-math-symbol text-[24px] font-extrabold text-[#94a3b8]">−</div>
              <div className="summary-metric-box gap-0.75 flex flex-col [&&]:flex-1 min-w-40 [&.highlight-box]:py-2.5 [&.highlight-box]:px-3.5 [&.highlight-box]:bg-[#f0fdf4] [&.highlight-box]:[border:1.5px_solid_#86efac] [&&.highlight-box]:rounded-md">
                <span className="summary-metric-label text-[13px] font-bold text-[#64748b] [.summary-metric-box.highlight-box_&]:text-[#166534]">মোট কর্তন</span>
                <span className="summary-metric-val val-korton text-[22px] font-extrabold text-[#0f172a] [&.val-ponno]:text-[#0369a1] [&&.val-korton]:text-[#dc2626] [&&&.val-sorbomot]:text-[#15803d] [&.val-sorbomot]:text-[24px]" id="chalan-summary-korton">৳ ০.০০</span>
                <span className="summary-metric-note text-[11.5px] text-[#64748b]" id="chalan-summary-korton-note">কমিশন + খরচ</span>
              </div>
              <div className="summary-math-symbol text-[24px] font-extrabold text-[#94a3b8]">=</div>
              <div className="summary-metric-box bg-slate-50 border border-slate-300 rounded-md px-2.5 py-1.5 gap-0.75 flex flex-col [&&]:flex-1 min-w-40 [&.highlight-box]:py-2.5 [&.highlight-box]:px-3.5 [&.highlight-box]:bg-[#f0fdf4] [&.highlight-box]:[border:1.5px_solid_#86efac] [&&.highlight-box]:rounded-md">
                <span className="summary-metric-label text-[13px] font-bold text-[#64748b] [.summary-metric-box.highlight-box_&]:text-[#166534]">কর্তন বাদে</span>
                <span className="summary-metric-val leading-[1.5] text-[22px] font-extrabold text-[#0f172a] [&.val-ponno]:text-[#0369a1] [&&.val-korton]:text-[#dc2626] [&&&.val-sorbomot]:text-[#15803d] [&.val-sorbomot]:text-[24px]" id="chalan-summary-after-korton">
                  ৳ ০.০০
                </span>
              </div>
              <div className="summary-math-symbol text-[24px] font-extrabold text-[#94a3b8]">−</div>
              <div className="summary-metric-box gap-0.75 flex flex-col [&&]:flex-1 min-w-40 [&.highlight-box]:py-2.5 [&.highlight-box]:px-3.5 [&.highlight-box]:bg-[#f0fdf4] [&.highlight-box]:[border:1.5px_solid_#86efac] [&&.highlight-box]:rounded-md">
                <span className="summary-metric-label text-[13px] font-bold text-[#64748b] [.summary-metric-box.highlight-box_&]:text-[#166534]">(-) হাওলাদ</span>
                <span className="summary-metric-val leading-[1.5] text-[22px] font-extrabold text-[#0f172a] [&.val-ponno]:text-[#0369a1] [&&.val-korton]:text-[#dc2626] [&&&.val-sorbomot]:text-[#15803d] [&.val-sorbomot]:text-[24px]" id="chalan-summary-howlad">
                  ৳ ০.০০
                </span>
              </div>
              <div className="summary-math-symbol text-[24px] font-extrabold text-[#94a3b8]">=</div>
              <div className="summary-metric-box bg-[#fef2f2] border border-[#fca5a5] rounded-md px-2.5 py-1.5 gap-0.75 flex flex-col [&&]:flex-1 min-w-40 [&.highlight-box]:py-2.5 [&.highlight-box]:px-3.5 [&.highlight-box]:bg-[#f0fdf4] [&.highlight-box]:[border:1.5px_solid_#86efac] [&&.highlight-box]:rounded-md">
                <span className="summary-metric-label text-[13px] font-bold text-[#64748b] [.summary-metric-box.highlight-box_&]:text-[#166534]">হাওলাদ বাদে মোট</span>
                <span className="summary-metric-val leading-[1.5] text-[22px] font-extrabold text-[#0f172a] [&.val-ponno]:text-[#0369a1] [&&.val-korton]:text-[#dc2626] [&&&.val-sorbomot]:text-[#15803d] [&.val-sorbomot]:text-[24px]" id="chalan-summary-after-howlad">
                  ৳ ০.০০
                </span>
              </div>
              <div className="summary-math-symbol text-[24px] font-extrabold text-[#94a3b8]">+</div>
              <div className="summary-metric-box gap-0.75 flex flex-col [&&]:flex-1 min-w-40 [&.highlight-box]:py-2.5 [&.highlight-box]:px-3.5 [&.highlight-box]:bg-[#f0fdf4] [&.highlight-box]:[border:1.5px_solid_#86efac] [&&.highlight-box]:rounded-md">
                <span className="summary-metric-label text-[13px] font-bold text-[#64748b] [.summary-metric-box.highlight-box_&]:text-[#166534]">(+) বৃদ্ধি</span>
                <span className="summary-metric-val leading-[1.5] text-[22px] font-extrabold text-[#0f172a] [&.val-ponno]:text-[#0369a1] [&&.val-korton]:text-[#dc2626] [&&&.val-sorbomot]:text-[#15803d] [&.val-sorbomot]:text-[24px]" id="chalan-summary-briddhi">
                  ৳ ০.০০
                </span>
              </div>
              <div className="summary-math-symbol text-[24px] font-extrabold text-[#94a3b8]">=</div>
              <div className="summary-metric-box highlight-box gap-0.75 flex flex-col [&&]:flex-1 min-w-40 [&.highlight-box]:py-2.5 [&.highlight-box]:px-3.5 [&.highlight-box]:bg-[#f0fdf4] [&.highlight-box]:[border:1.5px_solid_#86efac] [&&.highlight-box]:rounded-md">
                <span className="summary-metric-label text-[13px] font-bold text-[#64748b] [.summary-metric-box.highlight-box_&]:text-[#166534]">সর্বমোট টাকা</span>
                <span className="summary-metric-val val-sorbomot text-[22px] font-extrabold text-[#0f172a] [&.val-ponno]:text-[#0369a1] [&&.val-korton]:text-[#dc2626] [&&&.val-sorbomot]:text-[#15803d] [&.val-sorbomot]:text-[24px]" id="chalan-summary-sorbomot">৳ ০.০০</span>
                <span className="summary-metric-note text-[11.5px] text-[#64748b]">মহাজনকে প্রদেয়</span>
              </div>
            </div>

            <div
              id="chalan-print-error-banner"
              className="hidden bg-[#fef2f2] border-[1.5px] border-[#f87171] text-[#b91c1c] px-3.5 py-2.5 rounded-md font-bold text-[13.5px] mb-3 text-center"
            />
            <div className="chalan-actions-bar gap-3 flex justify-between items-center flex-wrap mt-5 pt-4 [border-top:1px_solid_#e2e8f0]">
              <Button
                variant="unstyled"
                size="none"
                className="btn btn-secondary font-semibold py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]"
                onClick={() => callGlobal('switchView', 'toka')}
              >
                ← টোকাতে ফিরুন
              </Button>
              <Button
                variant="unstyled"
                size="none"
                className="btn btn-primary btn-print-cta cursor-pointer py-2.5 px-5 gap-1.5 inline-flex items-center justify-center text-[15px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]"
                id="btn-print-chalan-cta"
                onClick={(e) => callGlobal('handleChalanPrint', e.nativeEvent)}
              >
                <Printer size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /> চালান প্রিন্ট করুন (A4 পেজে ২ কপি)
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="chalan-print-container print-only hidden! print:[body.is-printing-chalan_&]:mx-auto! print:[body.is-printing-chalan_&]:grid! print:[body.is-printing-chalan_&]:grid-cols-[minmax(0,60fr)_auto_minmax(0,40fr)]! print:[body.is-printing-chalan_&]:gap-x-[1.2mm]! print:[body.is-printing-chalan_&]:w-full! print:[body.is-printing-chalan_&]:max-w-[207mm]! print:[body.is-printing-chalan_&]:h-[294.5mm]! print:[body.is-printing-chalan_&]:max-h-[294.5mm]! print:[body.is-printing-chalan_&]:mt-[1mm]! print:[body.is-printing-chalan_&]:mb-0! print:[body.is-printing-chalan_&]:box-border! print:[#view-chalan.active_&]:mx-auto! print:[#view-chalan.active_&]:grid! print:[#view-chalan.active_&]:grid-cols-[minmax(0,60fr)_auto_minmax(0,40fr)]! print:[#view-chalan.active_&]:gap-x-[1.2mm]! print:[#view-chalan.active_&]:w-full! print:[#view-chalan.active_&]:max-w-[207mm]! print:[#view-chalan.active_&]:h-[294.5mm]! print:[#view-chalan.active_&]:max-h-[294.5mm]! print:[#view-chalan.active_&]:mt-[1mm]! print:[#view-chalan.active_&]:mb-0! print:[#view-chalan.active_&]:box-border! print:[body.is-printing-chalan_&.multi-page-mode]:block! print:[body.is-printing-chalan_&.multi-page-mode]:h-auto! print:[body.is-printing-chalan_&.multi-page-mode]:max-h-none! print:[#view-chalan.active_&.multi-page-mode]:block! print:[#view-chalan.active_&.multi-page-mode]:h-auto! print:[#view-chalan.active_&.multi-page-mode]:max-h-none! print:[body.is-printing-pos-memo_&]:hidden! print:block!" id="chalan-print-container">
        <div className="chalan-print-copy print:[body.is-printing-chalan_&]:w-full! print:[body.is-printing-chalan_&]:h-full! print:[body.is-printing-chalan_&]:min-w-0! print:[body.is-printing-chalan_&]:flex! print:[body.is-printing-chalan_&]:flex-col! print:[#view-chalan.active_&]:w-full! print:[#view-chalan.active_&]:h-full! print:[#view-chalan.active_&]:min-w-0! print:[#view-chalan.active_&]:flex! print:[#view-chalan.active_&]:flex-col!" id="chalan-copy-1" />
        <div className="chalan-print-divider">
          <span className="chalan-print-scissors"><Scissors size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /></span>
        </div>
        <div className="chalan-print-copy print:[body.is-printing-chalan_&]:w-full! print:[body.is-printing-chalan_&]:h-full! print:[body.is-printing-chalan_&]:min-w-0! print:[body.is-printing-chalan_&]:flex! print:[body.is-printing-chalan_&]:flex-col! print:[#view-chalan.active_&]:w-full! print:[#view-chalan.active_&]:h-full! print:[#view-chalan.active_&]:min-w-0! print:[#view-chalan.active_&]:flex! print:[#view-chalan.active_&]:flex-col!" id="chalan-copy-2" />
      </div>
    </div>
  );
}

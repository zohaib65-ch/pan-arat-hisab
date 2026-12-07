'use client';

import { Inbox } from 'lucide-react';
import { callGlobal } from '../../lib/globalActions';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Table, TableBody, TableHead, TableHeader, TableRow } from '../ui/table';

interface CustomerFilterItem {
  id: string;
  status: 'all' | 'active' | 'inactive';
  label: string;
  defaultActive?: boolean;
}

const CUSTOMER_FILTERS: CustomerFilterItem[] = [
  { id: 'filter-all', status: 'all', label: 'সকল পাইকার', defaultActive: true },
  { id: 'filter-active', status: 'active', label: 'সক্রিয়' },
  { id: 'filter-inactive', status: 'inactive', label: 'নিষ্ক্রিয়' },
];

const CUSTOMER_COLUMNS: Array<{ label: string; style?: React.CSSProperties }> = [
  { label: 'কোড', style: { width: '90px' } },
  { label: 'পাইকারের নাম' },
  { label: 'ঠিকানা' },
  { label: 'মোবাইল নম্বর' },
  { label: 'অবস্থা', style: { width: '90px' } },
  { label: 'অ্যাকশন', style: { width: '195px', textAlign: 'right' } },
];

export function CustomerView() {
  return (
    <div className="customer-view hidden! [&.active]:block! print:[&&&]:hidden! print:[body.is-printing-kotiyan_&&&]:hidden! print:[body.is-printing-kotiyan-summary_&&&]:hidden! print:[body.is-printing-chalan_&&&&]:hidden! print:[body.is-printing-pos-memo_&&&&&]:hidden!" id="view-customer">
      <header className="section-header gap-3 flex flex-col mb-4 sm:flex-row sm:justify-between sm:items-center print:hidden!" id="cust-header">
        <div>
          <h2 className="section-title text-[17px] sm:text-[20px] font-bold sm:font-extrabold text-[20px] font-extrabold text-[#0f172a]" id="cust-page-title">
            পাইকারের লিস্ট
          </h2>
          <div id="cust-arot-banner" className="text-xs sm:text-[13px] font-semibold sm:font-bold text-[#15803d] mt-1">
            বিসমিল্লাহ ও খাজা আজমির পান আড়ত • প্রোঃ হাজী মোহাম্মদ হারুন সওদাগর • প্রতিষ্ঠাতা: আলহাজ্ব নুরুল ইসলাম সওদাগর
          </div>
          <p className="text-xs sm:text-[13px] text-slate-500 mt-0.5">
            পাইকারদের কোড, নাম, মোবাইল ও লেনদেন বিবরণী
          </p>
        </div>

        <div className="section-actions flex flex-wrap gap-2 items-center gap-2.5 flex flex-wrap items-center">
          <Button
            variant="unstyled"
            size="none"
            className="btn btn-secondary inline-flex items-center gap-1.5 bg-[#f0fdf4] text-[#166534] border-[1.5px] border-[#86efac] py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8] leading-[calc(1/0.75)] sm:leading-[calc(1.25/0.875)]"
            id="btn-import-customer"
            onClick={() => callGlobal('openCustomerImportModal')}
          >
            <Inbox size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /> পাইকার Import
          </Button>
          <Button
            variant="unstyled"
            size="none"
            className="btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d] leading-[calc(1/0.75)] sm:leading-[calc(1.25/0.875)]"
            id="btn-add-customer"
            onClick={() => callGlobal('openAddCustomerModal')}
          >
            + নতুন পাইকার যোগ
          </Button>
        </div>
      </header>

      <div className="cust-filter-bar py-3.5 px-4 gap-3 flex flex-col bg-[#f8fafc] [border:1px_solid_#e2e8f0] [&&]:rounded-lg mb-5 sm:flex-row sm:justify-between sm:items-center print:hidden!">
        <div className="cust-search-wrap relative flex-1 max-w-105 print:hidden!">
          <Input
            unstyled
            type="text"
            id="customer-search-input"
            className="cust-search-input py-2 w-full pr-3 pl-8.5 text-[14px] [font-family:inherit] [border:1px_solid_#cbd5e1] [&&]:rounded-md [outline:none] bg-[#ffffff]"
            placeholder="পাইকারের নাম বা কোড খুঁজুন..."
            onInput={(e) => callGlobal('handleCustomerSearch', e.currentTarget.value)}
          />
        </div>
        <div className="cust-filter-tabs gap-1.5 inline-flex">
          {CUSTOMER_FILTERS.map((f) => (
            <Button
              key={f.id}
              variant="unstyled"
              size="none"
              className={`filter-chip text-xs sm:text-[13px] font-semibold ${f.defaultActive ? 'active' : ''} py-1.5 px-3 text-[13px] font-medium [font-family:inherit] bg-[#ffffff] [border:1px_solid_#cbd5e1] [&&]:rounded-md text-[#475569] cursor-pointer [&.active]:bg-[#0f172a] [&.active]:text-[#ffffff] [&.active]:border-[#0f172a] leading-[calc(1/0.75)]`}
              id={f.id}
              onClick={() => callGlobal('setCustomerStatusFilter', f.status)}
            >
              {f.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="kachi-card mb-7 bg-[#ffffff] [border:1.5px_solid_#cbd5e1] [&&]:rounded-lg [box-shadow:0_1px_3px_rgba(0,0,0,0.04)] flex flex-col [transition:box-shadow_0.15s_ease,border-color_0.15s_ease] overflow-visible relative min-w-0 max-w-full w-full box-border hover:border-[#166534] hover:[box-shadow:0_4px_12px_-2px_rgba(20,83,45,0.08)] [&.is-horizontally-full]:col-span-full! [&.is-horizontally-full]:w-full [&.is-horizontally-full]:border-[#86efac] [&.is-horizontally-full]:[box-shadow:0_3px_12px_-2px_rgba(20,83,45,0.1)] not-print:max-md:[#view-toka_&.is-horizontally-full]:-mx-1.5 not-print:max-md:[#view-toka_&.is-horizontally-full]:w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:max-w-[calc(100%+12px)] not-print:max-md:[#view-toka_&.is-horizontally-full]:rounded-md print:hidden!" id="customer-table-card">
        <Table className="cust-table [&:is(table)]:w-full [&:is(table)]:border-collapse [&:is(table)]:text-left [&:is(table)]:text-[13px] [&:is(table)_th]:py-1.75 [&:is(table)_th]:px-1.25 [&:is(table)_th]:bg-[#f8fafc] [&:is(table)_th]:text-[#14532d] [&:is(table)_th]:font-extrabold [&:is(table)_th]:text-[13.5px] [&:is(table)_th]:[border-bottom:1.5px_solid_#cbd5e1] [&:is(table)_th]:whitespace-nowrap [&:is(table)_th]:leading-[1.35] [&:is(table)_th]:align-middle! [&&:is(table)_td]:p-1 [&&:is(table)_td]:[border-bottom:1px_solid_#f1f5f9] [&:is(table)_td]:align-middle [&:is(table)_tr:hover_td]:bg-[#fafbfc]" id="customers-table">
          <TableHeader>
            <TableRow>
              {CUSTOMER_COLUMNS.map((col) => (
                <TableHead key={col.label} style={col.style} className="text-xs sm:text-[13px] font-semibold sm:font-bold">
                  {col.label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody id="customers-tbody" />
        </Table>
      </div>
    </div>
  );
}

'use client';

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
    <div className="customer-view" id="view-customer">
      <header className="section-header" id="cust-header">
        <div>
          <h2 className="section-title text-[17px] sm:text-[20px] font-bold sm:font-extrabold" id="cust-page-title">
            পাইকারের লিস্ট
          </h2>
          <div id="cust-arot-banner" className="text-xs sm:text-[13px] font-semibold sm:font-bold text-[#15803d] mt-1">
            বিসমিল্লাহ ও খাজা আজমির পান আড়ত • প্রোঃ হাজী মোহাম্মদ হারুন সওদাগর • প্রতিষ্ঠাতা: আলহাজ্ব নুরুল ইসলাম সওদাগর
          </div>
          <p className="text-xs sm:text-[13px] text-slate-500 mt-0.5">
            পাইকারদের কোড, নাম, মোবাইল ও লেনদেন বিবরণী
          </p>
        </div>

        <div className="section-actions flex flex-wrap gap-2 items-center">
          <Button
            variant="unstyled"
            size="none"
            className="btn btn-secondary text-xs sm:text-sm font-semibold sm:font-bold inline-flex items-center gap-1.5 bg-[#f0fdf4] text-[#166534] border-[1.5px] border-[#86efac]"
            id="btn-import-customer"
            onClick={() => callGlobal('openCustomerImportModal')}
          >
            📥 পাইকার Import
          </Button>
          <Button
            variant="unstyled"
            size="none"
            className="btn btn-primary text-xs sm:text-sm font-semibold sm:font-bold"
            id="btn-add-customer"
            onClick={() => callGlobal('openAddCustomerModal')}
          >
            + নতুন পাইকার যোগ
          </Button>
        </div>
      </header>

      <div className="cust-filter-bar">
        <div className="cust-search-wrap">
          <Input
            unstyled
            type="text"
            id="customer-search-input"
            className="cust-search-input"
            placeholder="পাইকারের নাম বা কোড খুঁজুন..."
            onInput={(e) => callGlobal('handleCustomerSearch', e.currentTarget.value)}
          />
        </div>
        <div className="cust-filter-tabs">
          {CUSTOMER_FILTERS.map((f) => (
            <Button
              key={f.id}
              variant="unstyled"
              size="none"
              className={`filter-chip text-xs sm:text-[13px] font-semibold ${f.defaultActive ? 'active' : ''}`}
              id={f.id}
              onClick={() => callGlobal('setCustomerStatusFilter', f.status)}
            >
              {f.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="kachi-card mb-7" id="customer-table-card">
        <Table className="cust-table" id="customers-table">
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

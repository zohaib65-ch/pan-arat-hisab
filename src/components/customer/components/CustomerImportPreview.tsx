'use client';

import { X } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { useViewVersion } from '@/src/lib/viewStore';
import { Button } from '../../ui/button';
import { DataTable, type DataTableColumn } from '../../ui/data-table';
import { toBengaliNumber } from '../../../utils/bengali';
import {
  getCustomerImportPreviewModel,
  removeCustomerImportRow,
  updateCustomerImportField,
  type ParsedCustomerImportRow,
} from '../customerImportManager';

function usePreview() {
  useViewVersion('customer-import-preview');
  return getCustomerImportPreviewModel();
}

export function CustomerImportStats() {
  const { counts } = usePreview();
  const cards = [
    { label: 'মোট রেকর্ড', value: counts.total, className: 'border-slate-300 bg-slate-50 text-slate-800' },
    { label: 'নতুন পাইকার', value: counts.new, className: 'border-green-300 bg-green-50 text-green-700' },
    { label: 'পূর্বে বিদ্যমান', value: counts.existing, className: 'border-blue-200 bg-blue-50 text-blue-600' },
    { label: 'ফাইলে ডুপ্লিকেট', value: counts.duplicate, className: 'border-amber-200 bg-amber-50 text-amber-600' },
    { label: 'ত্রুটিপূর্ণ / নামহীন', value: counts.invalid, className: 'border-red-200 bg-red-50 text-red-600' },
  ];
  return (
    <div id="cust-import-stats" className="mb-3 grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-2">
      {cards.map((c) => (
        <div key={c.label} className={cn('rounded-md border-[1.5px] px-3 py-2 text-center', c.className)}>
          <div className="text-[11px] font-bold opacity-80">{c.label}</div>
          <div className="text-lg font-extrabold">{toBengaliNumber(c.value)}</div>
        </div>
      ))}
    </div>
  );
}

type Field = 'code' | 'name' | 'address' | 'mobile';

/** Uncontrolled cell editor; commits on change (blur/enter), like the old `onchange`. Keyed by value so external updates re-seed it. */
function CellInput({ row, field, placeholder, className }: { row: ParsedCustomerImportRow; field: Field; placeholder: string; className: string }) {
  return (
    <input
      key={row[field]}
      type="text"
      defaultValue={row[field]}
      placeholder={placeholder}
      className={cn('w-full rounded border border-slate-300 px-1.5 py-1 text-xs', className)}
      onBlur={(e) => {
        if (e.target.value !== row[field]) updateCustomerImportField(row.id, field, e.target.value);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  );
}

function StatusBadge({ row, mode }: { row: ParsedCustomerImportRow; mode: 'skip' | 'update' }) {
  const [label, className] =
    row.status === 'new'
      ? ['নতুন যোগ হবে', 'bg-green-100 text-green-800']
      : row.status === 'existing_match'
        ? [`বিদ্যমান (${mode === 'update' ? 'আপডেট হবে' : 'অপরিবর্তিত থাকবে'})`, 'bg-sky-100 text-sky-700']
        : row.status === 'duplicate_in_file'
          ? ['ডুপ্লিকেট (বাদ পড়বে)', 'bg-amber-100 text-amber-800']
          : [`ত্রুটি: ${row.errorMessage || 'অসম্পূর্ণ'}`, 'bg-red-100 text-red-800'];
  return <span className={cn('rounded px-1.5 py-0.5 text-[11px] font-bold', className)}>{label}</span>;
}

function getColumns(mode: 'skip' | 'update'): DataTableColumn<ParsedCustomerImportRow>[] {
  return [
    { id: 'serial', header: 'ক্রমিক', width: 'w-[45px]', align: 'center', cellClassName: 'text-xs font-bold text-slate-500', cell: (r) => toBengaliNumber(r.serial) },
    { id: 'code', header: 'কোড', width: 'w-[100px]', cell: (r) => <CellInput row={r} field="code" placeholder="অটো কোড" className="max-w-[90px] font-mono font-bold" /> },
    { id: 'name', header: 'পাইকারের নাম', cell: (r) => <CellInput row={r} field="name" placeholder="পাইকারের নাম লিখুন" className="min-w-[140px] text-[13px] font-semibold" /> },
    { id: 'address', header: 'ঠিকানা', cell: (r) => <CellInput row={r} field="address" placeholder="ঠিকানা (ঐচ্ছিক)" className="min-w-[120px]" /> },
    { id: 'mobile', header: 'মোবাইল', width: 'w-[130px]', cell: (r) => <CellInput row={r} field="mobile" placeholder="মোবাইল নম্বর" className="max-w-[120px] font-mono" /> },
    { id: 'status', header: 'স্থিতি', width: 'w-[150px]', align: 'center', cell: (r) => <StatusBadge row={r} mode={mode} /> },
    {
      id: 'remove',
      header: 'বাদ',
      width: 'w-[45px]',
      align: 'center',
      cell: (r) => (
        <Button variant="ghost" size="icon" className="size-7 text-red-600 hover:bg-red-50" title="এই রেকর্ডটি বাদ দিন" aria-label="বাদ দিন" onClick={() => removeCustomerImportRow(r.id)}>
          <X className="size-4" aria-hidden />
        </Button>
      ),
    },
  ];
}

export function CustomerImportPreviewTable() {
  const { rows, existingHandlingMode } = usePreview();
  return (
    <div className="max-h-80 overflow-y-auto rounded-md border-[1.5px] border-slate-300 text-[13px]">
      <DataTable columns={getColumns(existingHandlingMode)} data={rows} getRowKey={(r) => r.id} emptyText="" headerClassName="sticky top-0 z-2 bg-slate-50" />
    </div>
  );
}

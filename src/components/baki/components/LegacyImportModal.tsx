'use client';

import { Circle, Inbox, PartyPopper, Plus, Search, TriangleAlert } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { toBengaliNumber } from '../../../utils/bengali';
import { formatCustomerCode } from '../../../utils/calculations';
import { Button } from '../../ui/button';
import { DataTable } from '../../ui/data-table';
import { Input } from '../../ui/input';
import { Label } from '../../ui/label';
import { NativeSelect } from '../../ui/native-select';
import {
  addEmptyImportRow,
  closeImportResultModal,
  closeLegacyImportModal,
  confirmSaveLegacyImport,
  handleImportCustomerChange,
  handleLegacyImportCustSearch,
  parseAndValidatePastedText,
  setLegacyImportPasteText,
  setLegacyImportType,
  type ImportResultData,
} from '../legacyImportManager';
import { useLegacyImportData } from '../data/useBakiData';
import { IMPORT_PREVIEW_COLUMNS } from '../data/bakiColumns';
import { taka } from '../data/format';
import { ModalShell } from './ModalShell';

const PASTE_PLACEHOLDER = {
  due: `amararot.com থেকে টেবিল বা টেক্সট পেস্ট করুন। যেমন:\n1\t15/09/2026\t5000\tবাকি\t18/09/2026\t2000\tজমা\n\nঅথবা ব্লক:\n15/09/2026\n5000\nপূর্বের বাকি`,
  payment: `amararot.com থেকে টেবিল বা টেক্সট পেস্ট করুন। যেমন:\n1\t24/09/2026\t200000\tনগদ জমা\n2\t26/09/2026\t142000\tব্যাংক জমা`,
};

const IMPORT_TYPES = [
  { type: 'due' as const, label: 'বাকি (Due)', dot: '#dc2626', active: 'border-2 border-red-500 bg-red-100 text-red-700' },
  { type: 'payment' as const, label: 'জমা (Payment)', dot: '#16a34a', active: 'border-2 border-green-700 bg-green-100 text-green-700' },
];

const Required = () => <span className="text-red-500">*</span>;

export function LegacyImportModal() {
  const vm = useLegacyImportData();

  return (
    <ModalShell
      id="modal-legacy-import"
      onClose={() => closeLegacyImportModal()}
      className="w-[95%] max-w-[900px]"
      headerClassName="border-b-[1.5px] border-green-300 bg-green-50"
      title={
        <span className="flex items-center gap-2 text-green-900">
          <Inbox className="size-5" aria-hidden /> amararot.com থেকে কপি-পেস্ট ইমপোর্ট (বাকি ও জমা)
        </span>
      }
      footer={
        <>
          <Button variant="outline" onClick={() => closeLegacyImportModal()}>বাতিল</Button>
          <Button id="btn-confirm-legacy-import" className="font-bold" disabled={!vm.previewVisible || vm.validCount === 0} onClick={() => confirmSaveLegacyImport()}>
            সংরক্ষণ ও নিশ্চিত করুন
          </Button>
        </>
      }
    >
      <div className="mb-3.5 grid grid-cols-1 gap-3.5 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="import-customer-select">১. পাইকার নির্বাচন বা অনুসন্ধান <Required /></Label>
          <Input
            id="import-customer-search-input"
            placeholder="পাইকারের নাম বা কোড (যেমন: ১ বা 1) লিখে খুঁজুন..."
            value={vm.searchQuery}
            onChange={(e) => handleLegacyImportCustSearch(e.target.value)}
          />
          <NativeSelect id="import-customer-select" value={vm.targetCustomerId} onChange={(e) => handleImportCustomerChange(e.target.value)}>
            {vm.customerOptions.map((c) => (
              <option key={c.customerId} value={c.customerId}>
                {c.name} (কোড: {toBengaliNumber(formatCustomerCode(c.customerCode))}) {c.address ? `• ${c.address}` : ''}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label>২. হিসাবের ধরন নির্ধারণ করুন <Required /></Label>
          <div className="flex gap-2">
            {IMPORT_TYPES.map((t) => (
              <Button
                key={t.type}
                variant="outline"
                className={cn('flex-1 font-bold', vm.importType === t.type ? t.active : 'border-[1.5px] text-slate-600')}
                onClick={() => setLegacyImportType(t.type)}
              >
                <Circle className="size-2.5" fill={t.dot} stroke="none" aria-hidden /> {t.label}
              </Button>
            ))}
          </div>
        </div>
      </div>

      <div className="mb-3 space-y-1.5">
        <Label htmlFor="import-paste-textarea" className="flex flex-wrap justify-between gap-2">
          <span>৩. amararot.com থেকে কপি করা টেক্সট এখানে পেস্ট করুন:</span>
          <span className="text-xs font-normal text-slate-500">(ব্লক বা টেবিল উভয় ফরম্যাট সমর্থিত)</span>
        </Label>
        <textarea
          id="import-paste-textarea"
          rows={5}
          className="w-full rounded-md border border-slate-300 bg-white p-2.5 font-mono text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-green-700"
          placeholder={PASTE_PLACEHOLDER[vm.importType]}
          value={vm.pasteText}
          onChange={(e) => setLegacyImportPasteText(e.target.value)}
        />
        <div className="text-right">
          <Button variant="outline" className="border-sky-300 bg-sky-50 font-bold text-sky-700 hover:bg-sky-100" onClick={() => parseAndValidatePastedText()}>
            <Search className="size-4" aria-hidden /> পার্স ও যাচাই করুন
          </Button>
        </div>
      </div>

      {vm.previewVisible && <ImportPreview />}
    </ModalShell>
  );
}

function ImportPreview() {
  const vm = useLegacyImportData();
  const chips = [
    { key: 'total', show: true, className: 'border-[1.5px] border-green-300 bg-green-50 font-extrabold text-green-800', content: <>মোট শনাক্ত: {toBengaliNumber(vm.rows.length)} টি</> },
    {
      key: 'due',
      show: true,
      className: 'border-red-300 bg-red-100 text-red-700',
      content: <><Circle className="size-2.5" fill="#dc2626" stroke="none" aria-hidden /> বাকি: {toBengaliNumber(vm.dueCount)} টি ({taka(vm.dueSum)})</>,
    },
    {
      key: 'pay',
      show: true,
      className: 'border-green-300 bg-green-100 text-green-700',
      content: <><Circle className="size-2.5" fill="#16a34a" stroke="none" aria-hidden /> জমা: {toBengaliNumber(vm.payCount)} টি ({taka(vm.paySum)})</>,
    },
    {
      key: 'warn',
      show: vm.warnCount > 0,
      className: 'border-amber-200 bg-amber-100 text-amber-800',
      content: <><TriangleAlert className="size-3.5" aria-hidden /> সতর্কতা: {toBengaliNumber(vm.warnCount)} টি</>,
    },
  ];

  return (
    <div id="import-preview-section" className="mb-2.5 rounded-lg border-[1.5px] border-slate-300 bg-white p-3">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {chips
            .filter((c) => c.show)
            .map((c) => (
              <span key={c.key} className={cn('inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[12.5px] font-bold', c.className)}>
                {c.content}
              </span>
            ))}
        </div>
        <Button size="sm" variant="outline" className="font-bold" onClick={() => addEmptyImportRow()}>
          <Plus className="size-3.5" aria-hidden /> নতুন সারি যোগ করুন
        </Button>
      </div>
      <DataTable
        columns={IMPORT_PREVIEW_COLUMNS}
        data={vm.rows}
        getRowKey={(r) => r.id}
        emptyText="কোনো সারি নেই"
        headerClassName="sticky top-0 z-10 bg-slate-100"
        wrapperClassName="max-h-[280px] overflow-y-auto rounded-md border border-slate-200 text-[12.5px]"
      />
    </div>
  );
}

export function LegacyImportResultModal() {
  const { result } = useLegacyImportData();
  return (
    <ModalShell
      id="modal-legacy-import-result"
      onClose={() => closeImportResultModal()}
      className="max-w-[480px]"
      headerClassName="border-b-[1.5px] border-green-300 bg-green-50"
      title={<span className="text-green-900">ইমপোর্ট সম্পন্ন বিবরণী</span>}
      footer={<Button className="font-bold" onClick={() => closeImportResultModal()}>ঠিক আছে</Button>}
    >
      {result && <ImportResultBody data={result} />}
    </ModalShell>
  );
}

function ImportResultBody({ data }: { data: ImportResultData }) {
  return (
    <>
      <div className="mb-3.5 text-center">
        <PartyPopper className="mx-auto size-10 text-green-700" aria-hidden />
        <h3 className="my-1.5 text-lg font-extrabold text-green-700">আমদানি সফলভাবে সম্পন্ন হয়েছে!</h3>
        <p className="text-[13px] text-slate-600">
          পাইকার <strong>{data.customerName}</strong> (কোড: {toBengaliNumber(formatCustomerCode(data.customerCode))})-এর লেনদেন ইতিহাসে তথ্য সংরক্ষিত হয়েছে।
        </p>
      </div>
      <div className="mb-3.5 rounded-lg border border-slate-300 bg-slate-50 p-3 text-[13px] leading-relaxed">
        <div className="flex justify-between">
          <span>মোট আমদানি করা বাকি এন্ট্রি:</span>
          <strong>{toBengaliNumber(data.dueCount)} টি ({taka(data.dueTotal)})</strong>
        </div>
        <div className="flex justify-between">
          <span>মোট আমদানি করা জমা এন্ট্রি:</span>
          <strong>{toBengaliNumber(data.paymentCount)} টি ({taka(data.paymentTotal)})</strong>
        </div>
        <div className="my-2 border-t border-dashed border-slate-300" />
        <div className="flex justify-between">
          <span>পূর্বের নিট বাকি:</span>
          <span className="font-bold">{taka(data.beforeNet)}</span>
        </div>
        <div className="flex justify-between text-[14.5px] font-extrabold text-green-700">
          <span>নতুন চূড়ান্ত নিট বাকি:</span>
          <span>{taka(data.afterNet)}</span>
        </div>
        <div className="mt-1.5 text-[11px] text-slate-400">ব্যাচ আইডি: {data.batchId}</div>
      </div>
    </>
  );
}

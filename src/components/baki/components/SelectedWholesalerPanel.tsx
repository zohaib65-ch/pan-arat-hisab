'use client';

import { CalendarDays, ClipboardList, Eye, Inbox, MapPin, Phone, Plus, Printer } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { toBengaliNumber } from '../../../utils/bengali';
import { Button } from '../../ui/button';
import { DataTable } from '../../ui/data-table';
import {
  handleBakiCustomDateChange,
  handleBakiDateOption,
  openAddPaymentModal,
  openBakiDetailModal,
  openManualDueModal,
  openWholesalerStatementModal,
  toggleShowAllBakiPanelEntries,
  type BakiPanelViewModel,
} from '../bakiManager';
import { openLegacyImportModal } from '../legacyImportManager';
import { useBakiData } from '../data/useBakiData';
import { BAKI_DATE_OPTIONS } from '../data/filters';
import { previewColumns } from '../data/bakiColumns';
import { taka } from '../data/format';
import { DatePicker } from '@/src/components/ui/date-picker';

const DUE_PREVIEW_COLUMNS = previewColumns('text-red-600');
const PAYMENT_PREVIEW_COLUMNS = previewColumns('text-emerald-600');

export function SelectedWholesalerPanel() {
  const { panel } = useBakiData();

  if (!panel) {
    return (
      <div className="rounded-lg border border-slate-300 bg-white px-5 py-10 text-center text-slate-500">
        <ClipboardList className="mx-auto mb-2 size-8" aria-hidden />
        <div className="text-base font-bold">পাইকার নির্বাচন করুন</div>
        <div className="mt-1 text-[13px] text-slate-400">বিস্তারিত হিসাব দেখতে বামের তালিকা থেকে যেকোনো পাইকার নির্বাচন করুন</div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border-[1.5px] border-green-300 bg-white shadow-md">
      <PanelHeader panel={panel} />
      <div className="px-5 py-4">
        <LifetimeTotals panel={panel} />
        <PeriodToolbar panel={panel} />
        <QuickActions customerId={panel.customer.customerId} />
        <PeriodEntries panel={panel} />
      </div>
    </div>
  );
}

function PanelHeader({ panel }: { panel: BakiPanelViewModel }) {
  const { customer } = panel;
  return (
    <div className="border-b-[1.5px] border-green-300 bg-linear-to-r from-green-50 to-[#e8f5e9] px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="m-0 text-[22px] font-extrabold text-green-900">{customer.name}</h3>
            <span className="rounded-sm bg-green-900 px-1.5 py-0.5 font-mono text-xs font-extrabold text-white">কোড: {panel.code}</span>
          </div>
          <div className="mt-1 flex flex-wrap gap-3 text-[13px] text-slate-600">
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3.5" aria-hidden /> ঠিকানা: <strong>{customer.address || 'উল্লেখ নেই'}</strong>
            </span>
            <span className="inline-flex items-center gap-1">
              <Phone className="size-3.5" aria-hidden /> মোবাইল: <strong>{customer.mobile ? toBengaliNumber(customer.mobile) : 'উল্লেখ নেই'}</strong>
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Button
            variant="outline"
            className="border-[1.5px] border-emerald-300 bg-emerald-50 font-bold text-emerald-700 hover:bg-emerald-100"
            onClick={() => openLegacyImportModal(customer.customerId)}
            title="এই পাইকারের জন্য amararot.com থেকে কপি করা বাকি বা জমা হিসাব ইমপোর্ট করুন"
          >
            <Inbox className="size-4" aria-hidden /> ইমপোর্ট
          </Button>
          <Button
            variant="outline"
            className="border-[1.5px] border-green-700 font-bold text-green-700"
            onClick={() => openWholesalerStatementModal(customer.customerId)}
            title="পাইকারের পূর্ণাঙ্গ লেজার বা নির্দিষ্ট দিনের হিসাব স্টেটমেন্ট প্রিন্ট করুন"
          >
            <Printer className="size-4" aria-hidden /> স্টেটমেন্ট প্রিন্ট
          </Button>
          <Button className="font-extrabold" onClick={() => openBakiDetailModal(customer.customerId)} title="সম্পূর্ণ বাকি ও জমা ছক দেখুন ও সম্পাদনা করুন">
            <Eye className="size-4" aria-hidden /> হিসাব দেখুন
          </Button>
        </div>
      </div>
    </div>
  );
}

function LifetimeTotals({ panel }: { panel: BakiPanelViewModel }) {
  const cards = [
    { label: 'মোট বাকি (সারাজীবন)', value: taka(panel.totalDue), note: `সর্বমোট ${toBengaliNumber(panel.allDueCount)} টি এন্ট্রি`, box: 'border-red-300 bg-red-50', labelCls: 'text-red-800', valueCls: 'text-[22px] text-red-600', noteCls: 'text-red-700' },
    { label: 'মোট জমা (সারাজীবন)', value: taka(panel.totalPaid), note: `সর্বমোট ${toBengaliNumber(panel.allPaymentCount)} টি এন্ট্রি`, box: 'border-green-300 bg-green-50', labelCls: 'text-green-800', valueCls: 'text-[22px] text-green-700', noteCls: 'text-green-800' },
    { label: 'অবশিষ্ট বাকি (স্থায়ী জের)', value: taka(panel.balance), note: 'আদায়যোগ্য নেট জের (অপরিবর্তনীয়)', box: 'border-2 border-green-600 bg-emerald-50', labelCls: 'font-extrabold text-green-900', valueCls: 'text-2xl font-black text-green-900', noteCls: 'font-bold text-green-700' },
  ];
  return (
    <div className="mb-3.5 grid grid-cols-3 gap-3">
      {cards.map((c) => (
        <div key={c.label} className={cn('rounded-lg border-[1.5px] px-3.5 py-3 text-center', c.box)}>
          <div className={cn('text-xs font-bold', c.labelCls)}>{c.label}</div>
          <div className={cn('mt-0.5 font-extrabold', c.valueCls)}>{c.value}</div>
          <div className={cn('mt-0.5 text-[11px]', c.noteCls)}>{c.note}</div>
        </div>
      ))}
    </div>
  );
}

function PeriodToolbar({ panel }: { panel: BakiPanelViewModel }) {
  const isCustom = panel.dateOption === 'custom';
  return (
    <div className="mb-4 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5">
      <div className={cn('flex flex-wrap items-center justify-between gap-2', isCustom && 'mb-2.5')}>
        <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-slate-700">
          <CalendarDays className="size-4" aria-hidden /> লেজার সময়কাল নির্বাচন:
          <span className="font-extrabold text-green-800">{panel.dateOptionLabel}</span>
        </div>
        <div className="inline-flex gap-1.5 rounded-md bg-slate-200 p-0.5">
          {BAKI_DATE_OPTIONS.map((o) => (
            <Button
              key={o.option}
              size="sm"
              variant={panel.dateOption === o.option ? 'default' : 'outline'}
              className={cn('h-7 px-2.5 text-xs', panel.dateOption === o.option && 'bg-slate-900 hover:bg-slate-800')}
              onClick={() => handleBakiDateOption(o.option)}
            >
              {o.label}
            </Button>
          ))}
        </div>
      </div>

      {isCustom && (
        <div className="flex flex-wrap items-center gap-2.5 rounded-md border border-slate-200 bg-white px-3 py-2">
          <label className="flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-600">
            শুরু তারিখ:
            <DatePicker className="h-8 px-2 text-xs" value={panel.customStartDate} onChange={(v) => handleBakiCustomDateChange(v, panel.customEndDate)} />
          </label>
          <label className="flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-600">
            শেষ তারিখ:
            <DatePicker className="h-8 px-2 text-xs" value={panel.customEndDate} onChange={(v) => handleBakiCustomDateChange(panel.customStartDate, v)} />
          </label>
          <Button size="sm" variant="outline" className="h-7 text-[11.5px]" onClick={() => handleBakiCustomDateChange('', '')}>
            ক্লিয়ার
          </Button>
        </div>
      )}

      <div className="mt-2 flex flex-wrap justify-between gap-1.5 border-t border-dashed border-slate-300 pt-1.5 text-xs text-slate-600">
        <div>
          সময়কালের বাকি: <strong className="text-red-700">{taka(panel.periodDueTotal)}</strong> ({toBengaliNumber(panel.periodDueCount)} টি) | জমা:{' '}
          <strong className="text-green-700">{taka(panel.periodPaidTotal)}</strong> ({toBengaliNumber(panel.periodPaymentCount)} টি)
        </div>
        <div>
          সময়কালীন পরিবর্তন: <strong className="text-slate-900">{taka(panel.periodDiff)}</strong>
        </div>
      </div>
    </div>
  );
}

function QuickActions({ customerId }: { customerId: string }) {
  return (
    <div className="mb-4.5 flex flex-wrap gap-2.5 print:hidden">
      <Button variant="outline" className="flex-1 font-bold" onClick={() => openManualDueModal(customerId)}>
        <Plus className="size-4" aria-hidden /> নতুন বাকি যোগ করুন
      </Button>
      <Button variant="outline" className="flex-1 border-green-300 bg-green-50 font-bold text-green-800 hover:bg-green-100" onClick={() => openAddPaymentModal(customerId)}>
        <Plus className="size-4" aria-hidden /> টাকা জমা / আদায় নিন
      </Button>
      <Button className="flex-[1.2] font-extrabold" onClick={() => openBakiDetailModal(customerId)}>
        সম্পূর্ণ ছক এডিট করুন
      </Button>
    </div>
  );
}

function PeriodEntries({ panel }: { panel: BakiPanelViewModel }) {
  const groups = [
    {
      title: `বাকি এন্ট্রি সমূহ (${toBengaliNumber(panel.periodDueCount)} টি)`,
      titleCls: 'text-red-700',
      total: panel.periodDueTotal,
      rows: panel.visibleDues,
      columns: DUE_PREVIEW_COLUMNS,
      empty: 'এই সময়কালে কোনো বাকি এন্ট্রি নেই',
    },
    {
      title: `জমা / আদায় সমূহ (${toBengaliNumber(panel.periodPaymentCount)} টি)`,
      titleCls: 'text-green-800',
      total: panel.periodPaidTotal,
      rows: panel.visiblePayments,
      columns: PAYMENT_PREVIEW_COLUMNS,
      empty: 'এই সময়কালে কোনো জমা এন্ট্রি নেই',
    },
  ];

  return (
    <>
      <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2">
        {groups.map((g) => (
          <div key={g.title} className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5">
            <div className={cn('mb-1.5 flex justify-between text-[13px] font-extrabold', g.titleCls)}>
              <span>{g.title}</span>
              <span className="text-[11px] font-semibold text-slate-500">মোট: {taka(g.total)}</span>
            </div>
            <DataTable
              columns={g.columns}
              data={g.rows}
              getRowKey={(e) => e.id}
              emptyText={g.empty}
              wrapperClassName="max-h-[220px] overflow-y-auto text-xs"
            />
          </div>
        ))}
      </div>
      {panel.hasTruncated && (
        <div className="mt-2.5 text-center print:hidden">
          <Button size="sm" variant="outline" className="border-green-300 bg-green-50 font-bold text-green-800 hover:bg-green-100" onClick={() => toggleShowAllBakiPanelEntries()}>
            {panel.showAll ? 'সংক্ষিপ্ত তালিকা দেখুন (প্রথম ৫০টি)' : `আরও ${toBengaliNumber(panel.totalHiddenCount)}টি এন্ট্রি দেখুন`}
          </Button>
        </div>
      )}
    </>
  );
}

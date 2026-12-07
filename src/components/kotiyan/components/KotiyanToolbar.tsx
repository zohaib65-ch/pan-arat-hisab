'use client';

import { ArrowLeft, Calendar, Printer } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { Button } from '../../ui/button';
import { switchView } from '../../common/navigation';
import {
  applyKotiyanDateRange,
  handleKotiyanPrint,
  handlePaikarTotalSummaryPrint,
  selectKotiyanPaperSize,
  setKotiyanDateFilter,
} from '../kotiyanManager';
import { KOTIYAN_PAPER_SIZES, KOTIYAN_SUMMARY_BUTTONS, STATUS_BADGE_STYLES } from '../data/config';
import { useKotiyanData } from '../data/useKotiyanData';
import { DatePicker } from '@/src/components/ui/date-picker';

export function KotiyanToolbar() {
  const vm = useKotiyanData();
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 print:hidden">
      <Button variant="outline" size="sm" className="gap-1.5 text-[13.5px]" onClick={() => switchView('toka')}>
        <ArrowLeft className="size-4" aria-hidden /> ফিরে যান (টোকা)
      </Button>

      <div className="flex flex-wrap items-center gap-2.5">
        <span
          id="kotiyan-status-badge-top"
          className={cn('rounded-sm border px-1.5 py-0.5 text-[11px] font-bold', STATUS_BADGE_STYLES[vm.statusKind])}
        >
          {vm.statusTopText}
        </span>

        <div className="inline-flex flex-wrap items-center gap-1.5">
          <Button
            id="kotiyan-filter-btn-today"
            size="sm"
            variant={vm.isToday ? 'default' : 'outline'}
            className={cn('h-7 border-[1.5px] border-green-600 px-2.5 text-xs font-bold', !vm.isToday && 'text-green-800')}
            onClick={() => setKotiyanDateFilter('today')}
          >
            আজকের তারিখ
          </Button>
          <div
            id="kotiyan-date-range-wrap"
            className={cn(
              'inline-flex flex-wrap items-center gap-1.5 rounded-md border-[1.5px] px-2 py-0.5',
              vm.isToday ? 'border-green-300 bg-white' : 'border-green-700 bg-green-50'
            )}
          >
            <label htmlFor="kotiyan-from-date-input" className="whitespace-nowrap text-[11.5px] font-bold text-green-800">
              <Calendar className="inline size-3.5 align-[-0.125em]" aria-hidden /> শুরু তারিখ:
            </label>
            <DatePicker id="kotiyan-from-date-input" className="h-7 px-2 text-xs" value={vm.fromDateValue} onChange={(v) => applyKotiyanDateRange(v, vm.toDateValue)} title="খতিয়ানের শুরু তারিখ নির্বাচন করুন" />
            <span className="text-[11.5px] font-bold text-slate-500">–</span>
            <label htmlFor="kotiyan-to-date-input" className="whitespace-nowrap text-[11.5px] font-bold text-green-800">
              শেষ তারিখ:
            </label>
            <DatePicker id="kotiyan-to-date-input" className="h-7 px-2 text-xs" value={vm.toDateValue} onChange={(v) => applyKotiyanDateRange(vm.fromDateValue, v)} title="খতিয়ানের শেষ তারিখ নির্বাচন করুন" />
          </div>
        </div>

        <div className="inline-flex items-center rounded-md border-[1.5px] border-green-600 bg-white p-0.5">
          {KOTIYAN_PAPER_SIZES.map((p) => (
            <Button
              key={p.id}
              id={p.id}
              size="sm"
              variant={vm.paperSize === p.size ? 'default' : 'ghost'}
              className={cn('h-7 rounded px-3 text-[12.5px] font-bold', vm.paperSize !== p.size && 'text-green-800')}
              onClick={() => selectKotiyanPaperSize(p.size)}
            >
              {p.label}
            </Button>
          ))}
        </div>

        <Button
          id="btn-print-kotiyan"
          className="gap-1.5 font-bold"
          disabled={vm.isPrintBusy}
          onClick={(e) => handleKotiyanPrint(e.nativeEvent)}
        >
          {vm.isPrintBusy ? (
            <span className="inline-flex items-center gap-1">
              <Printer className="size-4" aria-hidden /> প্রস্তুত হচ্ছে...
            </span>
          ) : (
            <>
              <span>প্রিন্ট করুন</span>
              <span id="kotiyan-print-btn-badge" className="rounded bg-white/25 px-1.5 py-0.5 text-xs font-extrabold">
                {vm.paperSize}
              </span>
            </>
          )}
        </Button>

        <div className="inline-flex flex-wrap items-center gap-1 rounded-md border-[1.5px] border-green-700 bg-green-50 px-1 py-0.5">
          <span className="whitespace-nowrap px-1.5 text-xs font-extrabold text-green-900">পাইকারভিত্তিক মোট:</span>
          {KOTIYAN_SUMMARY_BUTTONS.map((btn) => (
            <Button
              key={btn.id}
              id={btn.id}
              size="sm"
              variant={btn.primary ? 'default' : 'outline'}
              className={cn('h-7 px-2.5 text-xs', !btn.primary && 'border-green-600 text-green-900')}
              disabled={vm.isSummaryPrintBusy}
              onClick={(e) => handlePaikarTotalSummaryPrint(e.nativeEvent, btn.size, 'kotiyan')}
              title={btn.title}
            >
              {btn.label}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}

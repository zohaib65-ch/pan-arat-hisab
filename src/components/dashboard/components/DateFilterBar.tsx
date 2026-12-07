import { Calendar } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { Button } from '../../ui/button';
import { applyDashboardDateRange, setDashboardDateFilter } from '../adminDashboardManager';
import { useDashboardData } from '../data/useDashboardData';
import { DatePicker } from '@/src/components/ui/date-picker';

export function DateFilterBar() {
  const vm = useDashboardData();
  if (vm.kind === 'denied') return null;
  const { mode, fromDate, toDate, indicatorText } = vm.dateFilter;
  const isToday = mode === 'today';
  return (
    <div className="dashboard-date-filter-bar no-print mb-[18px] flex flex-wrap items-center justify-between gap-2.5 rounded-lg border-[1.5px] border-green-100 bg-white px-4 py-2.5 shadow-sm print:hidden!">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 text-sm font-extrabold text-green-800">
          <Calendar className="size-4" aria-hidden="true" /> তারিখ ফিল্টার:
        </span>
        <Button id="dash-filter-btn-today" size="sm" variant={isToday ? 'default' : 'outline'} className="border-green-600 font-bold" onClick={() => setDashboardDateFilter('today')}>
          আজকের কাঁচি
        </Button>
        <div
          id="dash-date-range-wrap"
          className={cn(
            'inline-flex flex-wrap items-center gap-1.5 rounded-md border-[1.5px] px-2.5 py-0.5',
            isToday ? 'border-slate-300 bg-white' : 'border-green-700 bg-green-50'
          )}
        >
          <label htmlFor="dash-from-date-input" className="whitespace-nowrap text-[12.5px] font-bold text-green-800">
            শুরু তারিখ:
          </label>
          <DatePicker id="dash-from-date-input" className="h-8 border-none bg-transparent px-1.5 shadow-none" value={fromDate} max={toDate} onChange={(v) => applyDashboardDateRange('from', v, toDate)} title="শুরু তারিখ নির্বাচন করুন" />
          <span className="text-[13px] font-bold text-slate-500">–</span>
          <label htmlFor="dash-to-date-input" className="whitespace-nowrap text-[12.5px] font-bold text-green-800">
            শেষ তারিখ:
          </label>
          <DatePicker id="dash-to-date-input" className="h-8 border-none bg-transparent px-1.5 shadow-none" value={toDate} onChange={(v) => applyDashboardDateRange('to', fromDate, v)} title="শেষ তারিখ নির্বাচন করুন" />
        </div>
      </div>
      <div id="dash-filter-indicator" className="rounded border border-green-300 bg-green-50 px-3 py-1 text-[13px] font-bold text-green-700">
        {indicatorText}
      </div>
    </div>
  );
}

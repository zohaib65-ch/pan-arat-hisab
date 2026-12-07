import { cn } from '@/src/lib/utils';
import { Button } from '../../ui/button';
import { applyDagDateRange, resetDagDateToToday, setDagDateFilter } from '../dagSomostiManager';
import { useDagSomostiData } from '../data/useDagSomostiData';
import { DatePicker } from '@/src/components/ui/date-picker';

/** Today button + single date picker + from–to range. */
export function DagDateFilter() {
  const { dateState } = useDagSomostiData();
  return (
    <div className="mb-[18px] flex flex-wrap items-center justify-between gap-3 rounded-lg border-[1.5px] border-green-200 bg-slate-50 px-4 py-2.5">
      <div className="flex flex-wrap items-center gap-2.5">
        <Button id="dag-today-reset-btn" variant={dateState.isToday ? 'default' : 'outline'} className="text-[13px] font-bold" onClick={resetDagDateToToday}>
          আজকের হিসাব
        </Button>
        <div className="inline-flex items-center gap-1.5">
          <label htmlFor="dag-date-picker" className="m-0 text-[13px] font-extrabold text-green-900">
            নির্দিষ্ট তারিখ:
          </label>
          <DatePicker id="dag-date-picker" className={cn('h-9 w-auto border-[1.5px] text-[13px] font-bold', dateState.mode === 'single' ? 'border-green-700' : 'border-green-300')} value={dateState.selectedDateKey} onChange={setDagDateFilter} />
        </div>
        <div className={cn('inline-flex flex-wrap items-center gap-1.5 rounded-md border-[1.5px] bg-white px-2 py-0.5', dateState.isRange ? 'border-green-700' : 'border-slate-300')}>
          <span className="text-[12.5px] font-extrabold text-green-900">শুরু:</span>
          <DatePicker id="dag-from-date-picker" className="h-[30px] px-2 text-[12.5px]" value={dateState.fromDateKey} onChange={(v) => applyDagDateRange(v, dateState.toDateKey)} />
          <span className="text-[12.5px] font-extrabold text-green-900">শেষ:</span>
          <DatePicker id="dag-to-date-picker" className="h-[30px] px-2 text-[12.5px]" value={dateState.toDateKey} onChange={(v) => applyDagDateRange(dateState.fromDateKey, v)} />
        </div>
      </div>
      <div className="text-[13px] font-bold text-green-800">
        প্রদর্শিত: <strong className="text-slate-900">{dateState.displayDateText}</strong>
        {dateState.weekdayText && <span className="text-green-700"> ({dateState.weekdayText})</span>}
      </div>
    </div>
  );
}

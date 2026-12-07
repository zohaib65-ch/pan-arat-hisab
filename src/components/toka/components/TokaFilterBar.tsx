'use client';
import { DateInput } from '@/src/components/ui/date-picker';

import { Calendar, Ruler } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { getFormattedToday } from '../../../utils/bengali';
import { Button } from '../../ui/button';
import { useTokaFilterState } from '../data/useTokaData';
import {
  applyTokaCustomDateFilter,
  setGlobalTokaLayoutMode,
  setTokaDateFilterMode,
  toggleTokaMyStaffFilter,
  type TokaFilterUiState,
} from '../tokaManager';

const TOKA_DATE_FILTERS: Array<{ id: string; label: string; isActive: (s: TokaFilterUiState) => boolean; run: () => void }> = [
  { id: 'toka-filter-btn-all', label: 'সব কাঁচি', isActive: (s) => s.mode === 'all', run: () => setTokaDateFilterMode('all') },
  { id: 'toka-filter-btn-today', label: 'আজকের কাঁচি', isActive: (s) => s.mode === 'today', run: () => setTokaDateFilterMode('today') },
  { id: 'toka-filter-btn-mystaff', label: 'আমার কাঁচি', isActive: (s) => s.staffMode === 'mystaff', run: toggleTokaMyStaffFilter },
  { id: 'toka-filter-btn-custom', label: 'নির্দিষ্ট তারিখ', isActive: (s) => s.mode === 'custom', run: () => setTokaDateFilterMode('custom') },
];

const TOKA_LAYOUT_MODES = [
  { id: 'toka-layout-btn-default', mode: 'default', label: 'ডিফল্ট' },
  { id: 'toka-layout-btn-vertical', mode: 'vertical', label: 'Vertically Full' },
  { id: 'toka-layout-btn-horizontal', mode: 'horizontal', label: 'Horizontally Full' },
] as const;

const LABEL_CLASS = 'inline-flex items-center gap-1 text-[13.5px] font-extrabold text-green-800 sm:text-[15px]';

/** Date / staff filter and global layout segmented controls above the kachi list. */
export function TokaFilterBar() {
  const state = useTokaFilterState();

  return (
    <div className="toka-filter-bar no-print mb-3.5 flex flex-wrap items-center justify-between gap-2.5 rounded-lg border-[1.5px] border-green-100 bg-white px-3 py-2.5 sm:px-4 print:hidden!">
      <div className="flex flex-wrap items-center gap-2">
        <span className={LABEL_CLASS}>
          <Calendar className="size-[1em]" aria-hidden /> কাঁচি ফিল্টার:
        </span>
        <div className="inline-flex flex-wrap overflow-hidden rounded-md border-[1.5px] border-green-600 bg-white">
          {TOKA_DATE_FILTERS.map((f) => (
            <Button
              key={f.id}
              variant="unstyled"
              size="none"
              id={f.id}
              className={cn(
                'btn-date-filter cursor-pointer border-none px-2.5 py-1.5 text-xs font-bold sm:px-3.5 sm:text-[14.5px]',
                f.isActive(state) ? 'bg-green-700 text-white' : 'bg-transparent text-green-800 hover:bg-green-50'
              )}
              onClick={f.run}
            >
              {f.label}
            </Button>
          ))}
        </div>

        {state.mode === 'custom' && (
          <div id="toka-custom-date-wrap" className="inline-flex items-center gap-1.5">
            <DateInput
              id="toka-custom-date-input"
              className="h-9 w-36 text-[15px] font-bold"
              placeholder="DD/MM/YYYY"
              defaultValue={state.customDate || getFormattedToday()}
              onChange={(e) => applyTokaCustomDateFilter(e.currentTarget.value)}
            />
            <Button variant="outline" size="sm" className="toka-custom-filter-apply-btn font-bold" onClick={() => applyTokaCustomDateFilter()}>
              ফিল্টার
            </Button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="toka-layout-bar flex flex-wrap items-center gap-1.5">
          <span className={LABEL_CLASS}>
            <Ruler className="size-[1em]" aria-hidden /> কাঁচি ভিউ:
          </span>
          <div
            className="toka-layout-segmented inline-flex items-center overflow-hidden rounded-[7px] border-[1.5px] border-slate-300 bg-white max-md:flex max-md:w-full"
            role="group"
            aria-label="কাঁচি লেআউট নির্বাচন"
          >
            {TOKA_LAYOUT_MODES.map((m) => (
              <Button
                key={m.id}
                variant="unstyled"
                size="none"
                id={m.id}
                className={cn(
                  'btn-toka-layout cursor-pointer whitespace-nowrap border-none px-3 py-1.5 text-[13.5px] font-bold transition-colors max-md:flex-1 max-md:px-1.5 max-md:text-center max-md:text-[12.5px]',
                  state.layoutMode === m.mode
                    ? 'active bg-green-700 font-extrabold text-white'
                    : 'bg-transparent text-slate-700 hover:bg-green-50 hover:text-green-900'
                )}
                onClick={() => setGlobalTokaLayoutMode(m.mode)}
              >
                {m.label}
              </Button>
            ))}
          </div>
        </div>
        <div
          id="toka-filter-indicator"
          className="rounded border border-green-300 bg-green-50 px-3 py-1 text-xs font-bold text-green-700 sm:text-sm"
        >
          {state.indicatorText}
        </div>
      </div>
    </div>
  );
}

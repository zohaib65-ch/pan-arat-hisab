'use client';

import { useState } from 'react';
import { Calendar } from 'lucide-react';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { NativeSelect } from '../../ui/native-select';
import {
  applyChalanCustomDate,
  applyChalanDateRange,
  setChalanDateFilterMode,
  setChalanSearchQuery,
  setChalanStaffFilter,
  type ChalanDateFilterMode,
} from '../chalanManager';
import { useChalanHubData } from '../data/useChalanData';
import { cn } from '@/src/lib/utils';
import { DateInput } from '@/src/components/ui/date-picker';

const DATE_MODES: Array<{ mode: ChalanDateFilterMode; label: string }> = [
  { mode: 'today', label: 'আজকের চালান' },
  { mode: 'all', label: 'সব চালান' },
  { mode: 'custom', label: 'নির্দিষ্ট তারিখ' },
  { mode: 'range', label: 'তারিখের পরিসীমা (Range)' },
];

export function HubFilters() {
  const vm = useChalanHubData();
  const [range, setRange] = useState(vm.dateRange);
  return (
    <div className="mb-5 rounded-lg border-[1.5px] border-slate-300 bg-white px-4 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1 text-[13px] font-bold text-green-800">
            <Calendar className="size-4" aria-hidden /> তারিখ ফিল্টার:
          </span>
          <div className="inline-flex overflow-hidden rounded-md border-[1.5px] border-green-600 bg-white">
            {DATE_MODES.map((d) => (
              <button
                key={d.mode}
                type="button"
                className={cn(
                  'px-3 py-1 text-[12.5px] font-bold',
                  vm.dateFilterMode === d.mode ? 'bg-green-700 text-white' : 'text-green-800 hover:bg-green-50'
                )}
                onClick={() => setChalanDateFilterMode(d.mode)}
              >
                {d.label}
              </button>
            ))}
          </div>

          {vm.dateFilterMode === 'custom' && (
            <DateInput
              id="chalan-custom-date-input"
              onDateSelect={applyChalanCustomDate}
              className="h-8 w-[125px] text-[12.5px] font-bold"
              placeholder="DD/MM/YYYY"
              defaultValue={vm.customDate}
              onBlur={(e) => applyChalanCustomDate(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') applyChalanCustomDate(e.currentTarget.value);
              }}
            />
          )}

          {vm.dateFilterMode === 'range' && (
            <div className="inline-flex flex-wrap items-center gap-1.5">
              <DateInput
                id="chalan-range-from-input"
                className="h-8 w-[135px] text-xs font-bold"
                placeholder="শুরু: DD/MM/YYYY"
                value={range.from}
                onChange={(e) => setRange({ ...range, from: e.currentTarget.value })}
              />
              <span className="text-xs font-bold">থেকে</span>
              <DateInput
                id="chalan-range-to-input"
                className="h-8 w-[135px] text-xs font-bold"
                placeholder="শেষ: DD/MM/YYYY"
                value={range.to}
                onChange={(e) => setRange({ ...range, to: e.currentTarget.value })}
              />
              <Button size="sm" onClick={() => applyChalanDateRange(range.from, range.to)}>
                ফিল্টার
              </Button>
            </div>
          )}
        </div>

        {vm.canViewAll && (
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-bold text-green-800">লেখক/স্টাফ:</span>
            <NativeSelect
              id="chalan-staff-filter-select"
              className="min-w-[130px] font-bold"
              value={vm.staffFilter}
              onChange={(e) => setChalanStaffFilter(e.currentTarget.value)}
            >
              <option value="all">সব স্টাফ (আড়ত)</option>
              {vm.staffList.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </NativeSelect>
          </div>
        )}
      </div>

      <div className="mt-3 flex items-center gap-2.5">
        <Input
          id="chalan-search-input"
          className="flex-1 text-[13.5px] font-semibold"
          placeholder="চালান নং, কাঁচির নাম, মহাজন, ঠিকানা, মোবাইল বা স্টাফের নাম দিয়ে খুঁজুন..."
          defaultValue={vm.searchQuery}
          onInput={(e) => setChalanSearchQuery(e.currentTarget.value)}
        />
        {vm.searchQuery && (
          <Button size="sm" variant="outline" id="chalan-search-reset-btn" onClick={() => setChalanSearchQuery('')}>
            রিসেট
          </Button>
        )}
      </div>
    </div>
  );
}

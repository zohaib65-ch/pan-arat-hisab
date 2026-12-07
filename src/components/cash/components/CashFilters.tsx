'use client';

import { useState } from 'react';
import { Button } from '../../ui/button';
import { applyCashCustomDate, handleCashCustomDateChange, setCashDateFilterMode } from '../cashKhataManager';
import { useCashData } from '../data/useCashData';
import { DATE_MODES } from '../data/filters';
import { DateInput } from '@/src/components/ui/date-picker';

export function CashFilters() {
  const { dateMode, customDate } = useCashData();
  const [dateInput, setDateInput] = useState(customDate);
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border-[1.5px] border-slate-300 bg-white px-[18px] py-3 print:hidden">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[13.5px] font-bold text-slate-700">ফিল্টার:</span>
        {DATE_MODES.map(({ mode, label }) => (
          <Button key={mode} size="sm" variant={dateMode === mode ? 'default' : 'outline'} onClick={() => setCashDateFilterMode(mode)}>
            {label}
          </Button>
        ))}
      </div>
      <form
        className="flex items-center gap-2"
        onSubmit={(ev) => {
          ev.preventDefault();
          handleCashCustomDateChange(dateInput);
          applyCashCustomDate();
        }}
      >
        <label htmlFor="cash-custom-date-input" className="text-[13px] font-bold text-slate-600">
          নির্দিষ্ট তারিখ:
        </label>
        <DateInput
          id="cash-custom-date-input"
          onDateSelect={(v) => { handleCashCustomDateChange(v); applyCashCustomDate(); }}
          className="h-8 w-[170px] text-[13px] font-bold"
          value={dateInput}
          placeholder="যেমন: ০১ জানুয়ারি ২০২৬"
          onChange={(ev) => setDateInput(ev.target.value)}
        />
        <Button type="submit" size="sm" variant="outline" className="border-green-300 font-bold text-green-800">
          খুঁজুন
        </Button>
      </form>
    </div>
  );
}

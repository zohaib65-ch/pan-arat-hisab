'use client';

import { Input } from '../../ui/input';
import { Label } from '../../ui/label';
import { toBengaliNumber } from '../../../utils/bengali';
import type { ChalanDeductions } from '../../../types/index';
import { CHALAN_EXPENSE_FIELDS, handleDeductionChange } from '../chalanManager';
import { useChalanSheetData } from '../data/useChalanData';
import { taka } from '../data/format';
import { cn } from '@/src/lib/utils';

const ADJUSTMENTS: Array<{ field: keyof ChalanDeductions; label: string; className: string }> = [
  { field: 'briddhi', label: 'বৃদ্ধি (+)', className: 'text-purple-800' },
  { field: 'howlad', label: 'হাওলাদ (-)', className: 'text-red-800' },
];

function MoneyInput({ field, value, className }: { field: keyof ChalanDeductions; value: string; className?: string }) {
  const id = `deduct-${field}-input`;
  return (
    <div className="relative flex items-center">
      <span className="pointer-events-none absolute left-2.5 text-sm font-bold text-slate-500">৳</span>
      <Input
        id={id}
        inputMode="decimal"
        className={cn('pl-6 font-bold', className)}
        placeholder={field === 'bechal' ? '' : '০'}
        defaultValue={value}
        onInput={(e) => handleDeductionChange(field, e.currentTarget.value)}
      />
    </div>
  );
}

export function DeductionsCard() {
  const vm = useChalanSheetData();
  if (!vm) return null;
  const pct = toBengaliNumber(vm.commissionPct);
  return (
    <>
      <div className="mb-5 rounded-lg border border-slate-300 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
          <h3 className="m-0 text-sm font-bold text-green-950 sm:text-base sm:font-extrabold">খরচ ও কর্তন বিবরণী (পণ্যমূল্য থেকে বিয়োগ)</h3>
          <span className="rounded-full border border-green-300 bg-green-50 px-2.5 py-0.5 text-xs font-bold text-green-800">কমিশন: {pct}%</span>
        </div>

        <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="deduct-commission-percent-input" className="flex items-center justify-between text-[13.5px] font-bold text-slate-800">
              <span>কমিশন</span>
              <span className="text-[11.5px] font-semibold text-green-700">হার: {pct}%</span>
            </Label>
            <div className="flex items-center gap-2">
              <div className="relative flex w-[86px] shrink-0 items-center">
                <Input
                  id="deduct-commission-percent-input"
                  className="pr-6 font-bold"
                  placeholder="১২"
                  defaultValue={vm.deductionInputs.commissionPercent}
                  onInput={(e) => handleDeductionChange('commissionPercent', e.currentTarget.value)}
                />
                <span className="pointer-events-none absolute right-2 text-[13px] font-extrabold text-green-800">%</span>
              </div>
              <div className="flex h-9 flex-1 items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 font-bold text-slate-700">
                {taka(vm.commission)}
              </div>
            </div>
            <span className="text-[11.5px] text-slate-500">মোট পণ্যমূল্যের {pct}% কমিশন</span>
          </div>

          {CHALAN_EXPENSE_FIELDS.map((d) => (
            <div key={d.key} className="flex flex-col gap-1.5">
              <Label htmlFor={`deduct-${d.key}-input`} className="text-[13.5px] font-bold text-slate-800">
                {d.label}
              </Label>
              <MoneyInput field={d.key} value={vm.deductionInputs[d.key] ?? ''} />
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-sky-200 bg-sky-50 px-3.5 py-2.5">
          <span className="text-[13px] font-bold text-slate-600 sm:text-[13.5px]">পণ্যমূল্য থেকে সকল কর্তন বাদে অবশিষ্ট টাকা:</span>
          <div className="text-[15px] font-extrabold text-slate-800">
            কর্তন বাদে: <span className="text-sky-700">{taka(vm.afterKorton)}</span>
          </div>
        </div>
      </div>

      <div className="mb-5 rounded-lg border border-purple-200 bg-purple-50/60 p-4">
        <h4 className="m-0 mb-3 text-sm font-bold text-purple-900 sm:text-[15px] sm:font-extrabold">বৃদ্ধি (+) ও হাওলাদ (-) সমন্বয়</h4>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {ADJUSTMENTS.map((adj) => (
            <div key={adj.field} className="flex flex-col gap-1.5">
              <Label htmlFor={`deduct-${adj.field}-input`} className={cn('text-[13.5px] font-bold', adj.className)}>
                {adj.label}
              </Label>
              <MoneyInput field={adj.field} value={vm.deductionInputs[adj.field] ?? ''} className={adj.className} />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

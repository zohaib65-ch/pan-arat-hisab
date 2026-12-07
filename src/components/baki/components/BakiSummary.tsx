'use client';

import { cn } from '@/src/lib/utils';
import { toBengaliNumber } from '../../../utils/bengali';
import { useBakiData } from '../data/useBakiData';
import { taka } from '../data/format';

interface Metric {
  label: string;
  value: string;
  note: string;
  accent: string;
  valueClass: string;
  highlight?: boolean;
}

export function BakiSummary() {
  const { summary, customerCount } = useBakiData();
  const metrics: Metric[] = [
    { label: 'মোট বাকি', value: taka(summary.totalDue), note: 'খতিয়ান ও ম্যানুয়াল বাকি', accent: 'border-t-red-600', valueClass: 'text-red-700' },
    { label: 'মোট জমা / আদায়', value: taka(summary.totalPaid), note: 'ক্যাশ ও ব্যাংক আদায়', accent: 'border-t-emerald-600', valueClass: 'text-emerald-600' },
    { label: 'আদায় বাকি (অবশিষ্ট)', value: taka(summary.totalBalance), note: 'বর্তমানে অপরিশোধিত জের', accent: 'border-t-green-700', valueClass: 'text-[22px] text-green-900', highlight: true },
    { label: 'হিসাবের পাইকার', value: `${toBengaliNumber(customerCount)} জন`, note: `বাকি সহ: ${toBengaliNumber(summary.totalWholesalersWithDue)} জন`, accent: 'border-t-sky-600', valueClass: 'text-sky-600' },
    { label: 'আনপেইড', value: `${toBengaliNumber(summary.unpaidCount)} জন`, note: 'কোনো জমা নেই', accent: 'border-t-red-500', valueClass: 'text-red-600' },
    { label: 'আংশিক পেইড', value: `${toBengaliNumber(summary.partialCount)} জন`, note: 'কিছু বাকি অবশিষ্ট', accent: 'border-t-amber-500', valueClass: 'text-amber-600' },
    { label: 'ক্লিয়ার করা হিসাব', value: `${toBengaliNumber(summary.clearedCount)} জন`, note: 'বাকি শূন্য / পরিশোধিত', accent: 'border-t-emerald-500', valueClass: 'text-emerald-600' },
  ];

  return (
    <section className="mb-5 grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3">
      {metrics.map((m) => (
        <div
          key={m.label}
          className={cn(
            'rounded-lg border-[1.5px] border-t-[3.5px] px-3.5 py-3 shadow-sm',
            m.accent,
            m.highlight ? 'border-green-300 bg-green-50' : 'border-slate-300 bg-white'
          )}
        >
          <div className={cn('mb-1 text-xs font-bold', m.highlight ? 'text-green-800' : 'text-slate-500')}>{m.label}</div>
          <div className={cn('text-xl font-extrabold', m.valueClass)}>{m.value}</div>
          <div className={cn('mt-0.5 text-[11px]', m.highlight ? 'text-green-800' : 'text-slate-400')}>{m.note}</div>
        </div>
      ))}
    </section>
  );
}

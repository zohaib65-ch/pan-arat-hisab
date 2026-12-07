import { cn } from '@/src/lib/utils';
import { toBengaliNumber } from '../../../utils/bengali';
import { taka } from '../data/format';
import type { ReactNode } from 'react';
import { useCashData } from '../data/useCashData';

export function CashSummary() {
  const data = useCashData();
  const surplus = data.netCash >= 0;
  return (
    <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-4">
      <SummaryCard
        className="border-green-300"
        title="মোট টাকা পাওয়া গেছে"
        titleClass="text-green-800"
        badge={`${toBengaliNumber(data.receivedCount)} টি জমা`}
        badgeClass="bg-green-100 text-green-700"
        value={taka(data.totalReceived)}
        valueClass="text-green-700"
        footer={
          data.totalPending > 0 ? (
            <span className="text-amber-600">
              অপেক্ষমাণ জমা: {taka(data.totalPending)} ({toBengaliNumber(data.pendingCount)} টি)
            </span>
          ) : (
            'সকল জমা সফলভাবে আদায়কৃত'
          )
        }
      />
      <SummaryCard
        className="border-rose-200"
        title="মোট খরচ হয়েছে"
        titleClass="text-rose-800"
        badge={`${toBengaliNumber(data.filteredExpenseCount)} টি খাত`}
        badgeClass="bg-rose-100 text-rose-700"
        value={taka(data.totalExpense)}
        valueClass="text-rose-700"
        footer="আড়তের অভ্যন্তরীণ দৈনিক পরিচালনা ব্যয়"
      />
      <SummaryCard
        className={surplus ? 'border-green-500 bg-green-50' : 'border-red-500 bg-red-50'}
        title="অবশিষ্ট ক্যাশ (= পাওয়া গেছে − খরচ)"
        titleClass={surplus ? 'text-green-900' : 'text-red-800'}
        badge={surplus ? 'ক্যাশ উদ্বৃত্ত' : 'ক্যাশ ঘাটতি'}
        badgeClass={cn('text-white', surplus ? 'bg-green-700' : 'bg-red-700')}
        value={`${taka(Math.abs(data.netCash))}${surplus ? '' : ' (ঘাটতি)'}`}
        valueClass={cn('text-[28px]', surplus ? 'text-green-900' : 'text-red-700')}
        footer={
          <span className="font-bold text-green-800">
            সার্বক্ষণিক মোট অবশিষ্ট ক্যাশ: <strong>{taka(data.cumulativeBalance)}</strong>
          </span>
        }
      />
    </div>
  );
}

function SummaryCard(props: {
  className: string;
  title: string;
  titleClass: string;
  badge: string;
  badgeClass: string;
  value: string;
  valueClass: string;
  footer: ReactNode;
}) {
  return (
    <div className={cn('rounded-lg border-2 bg-white px-5 py-4 shadow-sm', props.className)}>
      <div className="mb-1.5 flex items-center justify-between">
        <span className={cn('text-sm font-bold', props.titleClass)}>{props.title}</span>
        <span className={cn('rounded-full px-2 py-0.5 text-xs font-extrabold', props.badgeClass)}>{props.badge}</span>
      </div>
      <div className={cn('text-[26px] font-extrabold leading-tight', props.valueClass)}>{props.value}</div>
      <div className="mt-1.5 text-xs font-semibold text-slate-500">{props.footer}</div>
    </div>
  );
}

'use client';

import { toBengaliNumber } from '../../../utils/bengali';
import { useChalanHubData } from '../data/useChalanData';
import { taka } from '../data/format';

export function HubSummary() {
  const vm = useChalanHubData();
  const stats = [
    { label: 'মোট চালান সংখ্যা', value: `${toBengaliNumber(vm.totalChalans)} টি`, className: 'text-slate-900' },
    { label: 'মোট বিক্রিত বিরা', value: `${toBengaliNumber(vm.totalBira)} বীরা`, className: 'text-sky-600' },
    { label: 'সর্বমোট পণ্যমূল্য', value: taka(vm.totalPonno), className: 'text-emerald-600' },
    { label: 'সর্বমোট চালানের টাকা', value: taka(vm.totalGrand), className: 'text-green-700 text-2xl' },
  ];
  return (
    <div className="mb-5 grid grid-cols-2 gap-4 rounded-lg border-[1.5px] border-green-300 bg-green-50 px-5 py-4 md:grid-cols-4">
      {stats.map((s) => (
        <div key={s.label} className="flex flex-col gap-0.5">
          <span className="text-xs font-bold text-green-800">{s.label}</span>
          <span className={`text-[22px] font-extrabold ${s.className}`}>{s.value}</span>
        </div>
      ))}
    </div>
  );
}

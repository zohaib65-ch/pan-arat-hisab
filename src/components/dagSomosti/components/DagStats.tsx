import { cn } from '@/src/lib/utils';
import { toBengaliNumber } from '../../../utils/bengali';
import { useDagSomostiData } from '../data/useDagSomostiData';
import { taka } from '../data/format';

export function DagStats() {
  const vm = useDagSomostiData();
  const stats = [
    { label: 'মোট সক্রিয় পাইকার', value: `${toBengaliNumber(vm.totalWholesalers)} জন`, className: 'text-[22px] font-bold text-slate-900' },
    { label: 'সক্রিয় কাঁচি সংখ্যা', value: `${toBengaliNumber(vm.activeKachiCount)} টি`, className: 'text-[22px] font-bold text-slate-900' },
    { label: 'সর্বমোট বিক্রিত বিরা', value: `${toBengaliNumber(vm.totalArotBira)} বীরা`, className: 'text-2xl font-extrabold text-sky-600' },
    { label: 'সর্বমোট বিক্রয় মূল্য', value: taka(vm.totalArotAmount), className: 'text-2xl font-extrabold text-green-700' },
  ];
  return (
    <div className="mb-[22px] grid grid-cols-2 gap-4 rounded-lg border-[1.5px] border-green-300 bg-green-50 px-5 py-4 md:grid-cols-4">
      {stats.map((s) => (
        <div key={s.label} className="flex flex-col gap-0.5">
          <span className="text-xs font-bold text-green-800">{s.label}</span>
          <span className={cn(s.className)}>{s.value}</span>
        </div>
      ))}
    </div>
  );
}

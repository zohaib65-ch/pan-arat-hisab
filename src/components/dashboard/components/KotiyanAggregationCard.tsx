import { ArrowRight, Check, FileText } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { toBengaliNumber } from '../../../utils/bengali';
import { Button } from '../../ui/button';
import { switchView } from '../../common/navigation';
import { clearKotiyanKachiFilter } from '../../kotiyan/kotiyanManager';
import { useAdminDashboardData } from '../data/useDashboardData';
import { taka } from '../data/format';

/** Multi-staff kachi aggregation & central final kotiyan card. */
export function KotiyanAggregationCard() {
  const vm = useAdminDashboardData();
  const finalized = vm.isKotiyanFinalized;
  const metrics = [
    { label: 'একত্রিত পাইকার সংখ্যা:', value: `${toBengaliNumber(vm.kotiyanCustomerCount)} জন`, valueClass: 'text-green-900' },
    { label: 'চূড়ান্ত খতিয়ান মোট:', value: taka(vm.kotiyanGrandTotal), valueClass: 'text-green-700' },
  ];
  return (
    <section className="mb-6 rounded-lg border-2 border-green-300 bg-linear-to-br from-green-50 to-emerald-50 px-5 py-[18px] shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3.5">
        <div className="flex-[1_1_320px]">
          <div className="flex flex-wrap items-center gap-2">
            <FileText className="size-6 text-green-800" aria-hidden="true" />
            <h3 className="m-0 text-lg font-extrabold text-green-900">সকল স্টাফের কাঁচি একত্রীকরণ ও কেন্দ্রীয় চূড়ান্ত কোটিয়ান</h3>
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11.5px] font-extrabold',
                finalized ? 'border-green-300 bg-green-100 text-green-700' : 'border-amber-200 bg-amber-100 text-amber-800'
              )}
            >
              {finalized && <Check className="size-3" aria-hidden="true" />}
              {finalized ? 'চূড়ান্ত খতিয়ান অনুমোদিত' : 'চলতি ড্রাফট খতিয়ান'}
            </span>
          </div>
          <p className="mt-1 text-[13px] leading-snug text-green-800">
            ৭–৮ জন স্টাফের আলাদা ডিভাইসের কাঁচি স্বয়ংক্রিয়ভাবে পাইকারভিত্তিক একত্র হয়ে <strong>১টি মাত্র চূড়ান্ত কোটিয়ান</strong> প্রস্তুত হয়েছে।
            ইউনিক পাইকার আইডি অনুযায়ী হিসাব সম্পূর্ণ সুরক্ষিত এবং প্রতি লাইনে লেখক ও কাঁচির উৎস সংরক্ষিত।
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {metrics.map((m) => (
            <div key={m.label} className="rounded-md border-[1.5px] border-green-300 bg-white px-3.5 py-1.5 text-right">
              <div className="text-[11.5px] font-bold text-slate-500">{m.label}</div>
              <div className={cn('text-[17px] font-extrabold', m.valueClass)}>{m.value}</div>
            </div>
          ))}
          <Button
            className="gap-1.5 font-extrabold shadow print:hidden"
            onClick={() => {
              clearKotiyanKachiFilter();
              switchView('kotiyan');
            }}
            title="সকল স্টাফের কাঁচি সমন্বিত চূড়ান্ত কোটিয়ান দেখুন ও অনুমোদন করুন"
          >
            চূড়ান্ত কোটিয়ান খুলুন <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </section>
  );
}

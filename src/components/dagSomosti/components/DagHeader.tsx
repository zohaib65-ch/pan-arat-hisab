import { Calendar } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { Button } from '../../ui/button';
import { switchView } from '../../common/navigation';
import { expandAllDagCustomers } from '../dagSomostiManager';
import { useDagSomostiData } from '../data/useDagSomostiData';

const PILL = 'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold';

export function DagHeader() {
  const vm = useDagSomostiData();
  const { isToday, displayDateText, weekdayText } = vm.dateState;
  return (
    <div className="mb-5 flex flex-col gap-3 border-b-2 border-green-300 pb-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <span className={cn(PILL, 'bg-green-700 text-white')}>আড়ত কেন্দ্রীয় সমন্বিত হিসাব</span>
          <span className={cn(PILL, 'border border-green-300 bg-green-50 text-green-800')}>সকল স্টাফের কাঁচি একত্রীকরণ</span>
          <span
            id="dag-selected-date-badge"
            className={cn(PILL, 'border font-extrabold', isToday ? 'border-green-300 bg-green-100 text-green-900' : 'border-sky-300 bg-sky-100 text-sky-700')}
          >
            <Calendar className="size-3.5" aria-hidden="true" />
            {vm.dateStatusBadgeText}: {displayDateText}
            {weekdayText && ` (${weekdayText})`}
          </span>
        </div>
        {vm.arotBannerLine && <div className="mb-0.5 text-[13.5px] font-bold text-green-700">{vm.arotBannerLine}</div>}
        <h2 className="text-2xl font-bold text-green-900">পানের দাগ সমষ্টি (পাইকার ভিত্তিক সমন্বিত বিক্রয়)</h2>
        <p className="text-[13.5px] text-slate-600">
          নির্বাচিত দিন বা তারিখ সীমার সকল স্টাফ/লেখকের পৃথক কাঁচি থেকে একই পাইকারের সকল ক্রয় স্বয়ংক্রিয়ভাবে একটি চূড়ান্ত হিসাবে সমন্বিত
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <Button variant="outline" className="text-[13px] font-bold" onClick={() => switchView('toka')}>
          ← দৈনিক টোকায় ফিরুন
        </Button>
        <Button variant="outline" className="text-[13px] font-bold" onClick={() => expandAllDagCustomers(true)}>
          সব বিস্তারিত খুলুন
        </Button>
        <Button variant="ghost" className="text-[13px]" onClick={() => expandAllDagCustomers(false)}>
          সংক্ষেপ করুন
        </Button>
      </div>
    </div>
  );
}

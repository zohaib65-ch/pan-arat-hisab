'use client';

import { Calendar, Check, FileText, X } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { toBengaliNumber } from '../../../utils/bengali';
import { Button } from '../../ui/button';
import {
  clearKotiyanKachiFilterAndRender,
  selectAllDateWiseKachis,
  toggleDateWiseKachiSelection,
  type KotiyanDateChip,
} from '../kotiyanManager';
import { useKotiyanData } from '../data/useKotiyanData';

/** Dashboard kachi-filter banner + the date-wise kachi include/exclude chips. */
export function KotiyanKachiSelection() {
  return (
    <>
      <div id="kotiyan-filter-banner" className="print:hidden">
        <FilterBanner />
      </div>
      <div id="kotiyan-date-kachis-bar" className="print:hidden">
        <DateKachisBar />
      </div>
    </>
  );
}

function FilterBanner() {
  const { filterBanner } = useKotiyanData();
  if (!filterBanner) return null;
  return (
    <div className="mb-[18px] flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-green-300 bg-gradient-to-br from-emerald-50 to-green-50 px-[18px] py-3 shadow-sm">
      <div className="flex items-center gap-2.5">
        <FileText className="size-6 text-green-800" aria-hidden />
        <div>
          <div className="text-[15px] font-extrabold text-green-900">
            নির্বাচিত কাঁচি সমন্বিত খতিয়ান: <span className="text-emerald-700">{filterBanner.kachiListText}</span>
          </div>
          <div className="mt-0.5 text-[12.5px] text-green-800">
            শুধুমাত্র নির্বাচিত {toBengaliNumber(filterBanner.count)}টি কাঁচির টোকা হিসাব একত্র করে দেখানো হচ্ছে। মূল ডেটাবেস অপরিবর্তিত রয়েছে।
          </div>
        </div>
      </div>
      <Button
        variant="outline"
        className="gap-1.5 border-[1.5px] border-green-300 text-[12.5px] font-bold text-green-900"
        onClick={() => clearKotiyanKachiFilterAndRender()}
        title="ফিল্টার মুছে সকল কাঁচির মূল কেন্দ্রীয় খতিয়ান দেখুন"
      >
        <X className="size-4" aria-hidden /> সকল কাঁচির মূল খতিয়ান দেখুন
      </Button>
    </div>
  );
}

function DateKachisBar() {
  const { dateBar } = useKotiyanData();
  if (!dateBar) return null;

  const title = (
    <>
      <Calendar className="inline size-4 align-[-0.125em]" aria-hidden /> {dateBar.titleText}
    </>
  );

  if (dateBar.chips.length === 0) {
    return (
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2.5">
        <div className="text-[13px] font-bold text-slate-600">
          {title}: <span className="text-red-600">কোনো কাঁচি এন্ট্রি পাওয়া যায়নি</span>
        </div>
        <div className="text-xs text-slate-500">
          উপরে শুরু তারিখ ও শেষ তারিখ পরিবর্তন করুন অথবা &quot;আজকের তারিখ&quot; বাটনে ক্লিক করুন
        </div>
      </div>
    );
  }

  return (
    <div className="mb-4 rounded-lg border-[1.5px] border-green-200 bg-slate-50 px-3.5 py-2.5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="text-[13px] font-extrabold text-green-900">
          {title} — মোট {toBengaliNumber(dateBar.totalCount)}টি কাঁচি (খতিয়ানে অন্তর্ভুক্ত: {toBengaliNumber(dateBar.includedCount)}টি)
        </div>
        {dateBar.hasExcluded ? (
          <Button
            variant="outline"
            size="sm"
            className="h-6 border-green-300 px-2.5 text-[11.5px] font-bold text-green-700"
            onClick={() => selectAllDateWiseKachis()}
          >
            সবগুলো নির্বাচন করুন
          </Button>
        ) : (
          <span className="text-[11.5px] font-semibold text-green-700">
            {dateBar.isMultiDay
              ? 'শুধুমাত্র নির্বাচিত তারিখের সীমার কাঁচিগুলোই এখানে দেখানো হচ্ছে'
              : 'শুধুমাত্র এই তারিখের কাঁচিগুলোই এখানে দেখানো হচ্ছে'}
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-[7px]">
        {dateBar.chips.map((chip) => (
          <KachiChip key={chip.id} chip={chip} />
        ))}
      </div>
    </div>
  );
}

const TAG = 'rounded border px-[5px] text-[10.5px] font-bold';

function KachiChip({ chip }: { chip: KotiyanDateChip }) {
  return (
    <label
      className={cn(
        'inline-flex cursor-pointer items-center gap-1.5 rounded-md border-[1.5px] px-2.5 py-[5px] text-xs transition-colors',
        chip.isChecked ? 'border-green-600 bg-green-50' : 'border-slate-300 bg-white'
      )}
      title={`কাঁচি: ${chip.name} | স্টাফ: ${chip.staffName}`}
    >
      <input
        type="checkbox"
        checked={chip.isChecked}
        onChange={(e) => toggleDateWiseKachiSelection(chip.id, e.currentTarget.checked)}
        className="size-3.5 cursor-pointer accent-green-700"
      />
      <span className="font-extrabold text-slate-900">{chip.name}</span>
      <span className="font-semibold text-slate-600">
        ({toBengaliNumber(chip.entryCount)} এন্ট্রি • ৳{chip.totalText}
        {chip.dateBadge})
      </span>
      {chip.isIncomplete && <span className={cn(TAG, 'border-amber-200 bg-amber-100 text-amber-800')}>চলমান/খালি</span>}
      {chip.isOfficial && (
        <span className={cn(TAG, 'inline-flex items-center gap-0.5 border-green-300 bg-green-100 text-green-800')}>
          <Check className="size-3" aria-hidden /> Official
        </span>
      )}
    </label>
  );
}

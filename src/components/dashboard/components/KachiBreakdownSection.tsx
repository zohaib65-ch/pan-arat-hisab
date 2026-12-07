import { Check, ClipboardList, FileText } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { toBengaliNumber } from '../../../utils/bengali';
import { Button } from '../../ui/button';
import { openAddKachiModal } from '../../toka/tokaManager';
import {
  clearSelectedKachisForKotiyan,
  filterAdminDashboardKachis,
  loadMoreDashboardKachis,
  openMultiKachiKotiyanModal,
  selectAllKachisForKotiyan,
} from '../adminDashboardManager';
import { useAdminDashboardData } from '../data/useDashboardData';
import { KachiCard } from './KachiCard';
import { SectionTitle } from './SectionTitle';

/** Live breakdown of every kachi: staff filter, multi-select toolbar, cards and load-more. */
export function KachiBreakdownSection() {
  const vm = useAdminDashboardData();
  return (
    <section className="mb-6 rounded-lg border-[1.5px] border-slate-300 bg-white px-5 py-[18px] shadow-sm">
      <SectionTitle icon={ClipboardList} title="প্রতিটি কাঁচির লাইভ স্থিতি ও ইউনিক এন্ট্রি ট্র্যাকিং" description="প্রতিটি কাচির স্বতন্ত্র ইউনিক আইডি এবং এন্ট্রি আইডি স্থায়ীভাবে সংরক্ষিত রয়েছে।">
        <Button size="sm" className="font-bold print:hidden" onClick={openAddKachiModal}>
          + নতুন কাঁচি যোগ করুন
        </Button>
      </SectionTitle>

      <StaffFilterToolbar />
      <SelectionToolbar />

      <div className="grid grid-cols-[repeat(auto-fit,minmax(350px,1fr))] gap-4">
        {vm.displayedKachiCount === 0 ? (
          <div className="col-span-full rounded-md border border-dashed border-slate-300 bg-slate-50 p-[30px] text-center text-[13.5px] text-slate-400">
            নির্বাচিত ফিল্টারে কোনো কাঁচি পাওয়া যায়নি।
          </div>
        ) : (
          vm.kachiCards.map((k) => <KachiCard key={k.id} kachi={k} />)
        )}
        {vm.remainingKachis > 0 && (
          <div className="col-span-full py-2.5 text-center print:hidden">
            <Button variant="outline" className="border-green-300 bg-green-50 px-5 font-bold text-green-800" onClick={loadMoreDashboardKachis}>
              আরও {toBengaliNumber(vm.remainingKachis)}টি কাঁচি দেখুন ({toBengaliNumber(vm.kachiCards.length)}/{toBengaliNumber(vm.displayedKachiCount)})
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}

function StaffFilterToolbar() {
  const vm = useAdminDashboardData();
  return (
    <div className="mb-3.5 flex flex-wrap items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 print:hidden">
      <span className="text-[12.5px] font-bold text-green-800">স্টাফ ফিল্টার:</span>
      {vm.staffFilterButtons.map((b) => (
        <Button
          key={b.value}
          size="sm"
          variant={b.isSelected ? 'default' : 'outline'}
          className={cn('h-7 rounded px-2.5 text-xs font-bold', !b.isSelected && 'text-green-800')}
          onClick={() => filterAdminDashboardKachis(b.value)}
        >
          {b.label} ({toBengaliNumber(b.count)})
        </Button>
      ))}
    </div>
  );
}

function SelectionToolbar() {
  const vm = useAdminDashboardData();
  const count = vm.selectedCount;
  return (
    <div
      className={cn(
        'mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 bg-white px-4 py-3 shadow-sm print:hidden',
        count > 0 ? 'border-green-700' : 'border-slate-200'
      )}
    >
      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex cursor-pointer select-none items-center gap-2 text-[13px] font-bold text-slate-900">
          <input
            type="checkbox"
            id="chk-select-all-kachis"
            className="size-[17px] cursor-pointer accent-green-700"
            checked={vm.allDisplayedSelected}
            onChange={(e) => selectAllKachisForKotiyan(e.target.checked)}
          />
          <span>সব নির্বাচন ({toBengaliNumber(vm.displayedKachiCount)}টি কাঁচি)</span>
        </label>
        <div id="selected-kachi-count-container" className="inline-flex items-center gap-2">
          {count > 0 ? (
            <>
              <span className="inline-flex items-center gap-1 rounded-full border-[1.5px] border-green-300 bg-green-100 px-2.5 py-0.5 text-[12.5px] font-extrabold text-green-900">
                <Check className="size-3.5" aria-hidden="true" /> {toBengaliNumber(count)}টি কাঁচি নির্বাচিত
              </span>
              <Button variant="unstyled" className="cursor-pointer text-xs text-red-600 underline" onClick={clearSelectedKachisForKotiyan}>
                বাছাই মুছুন
              </Button>
            </>
          ) : (
            <span className="text-[12.5px] text-slate-500">(একাধিক কাঁচি নির্বাচন করে একসাথে সম্মিলিত খতিয়ান তৈরি করুন)</span>
          )}
        </div>
      </div>
      <Button
        id="btn-multi-kachi-kotiyan"
        disabled={count === 0}
        className={cn('gap-2 font-extrabold', count > 0 ? 'shadow-[0_2px_6px_rgba(21,128,61,0.25)]' : 'bg-slate-400 opacity-100')}
        onClick={() => openMultiKachiKotiyanModal()}
        title={count > 0 ? 'নির্বাচিত কাঁচিগুলোর সম্মিলিত খতিয়ান প্রস্তুত করুন' : 'কাঁচি নির্বাচন করুন'}
      >
        <FileText className="size-4" aria-hidden="true" /> নির্বাচিত কাঁচিগুলোর খতিয়ান তৈরি করুন
        {count > 0 && <span className="rounded-full bg-white/30 px-1.5 py-px text-xs">{toBengaliNumber(count)}</span>}
      </Button>
    </div>
  );
}

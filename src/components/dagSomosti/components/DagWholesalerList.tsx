'use client';

import { useEffect, useRef } from 'react';
import { ArrowDown, Leaf, Search } from 'lucide-react';
import { toBengaliNumber } from '../../../utils/bengali';
import { Button } from '../../ui/button';
import { loadMoreDagWholesalers, setDagSearchQuery } from '../dagSomostiManager';
import { useDagSomostiData } from '../data/useDagSomostiData';
import { DagWholesalerCard } from './DagWholesalerCard';

export function DagWholesalerList() {
  const vm = useDagSomostiData();
  return (
    <div id="dag-wholesalers-container" className="flex flex-col gap-4">
      {vm.filteredCount === 0 ? (
        <EmptyState />
      ) : (
        <>
          {vm.visibleItems.map((item) => (
            <DagWholesalerCard key={item.customer.customerId} item={item} expanded={vm.expandedIds.has(item.customer.customerId)} />
          ))}
          {vm.remainingCount > 0 && <LoadMoreFooter remaining={vm.remainingCount} />}
        </>
      )}
    </div>
  );
}

/** Load-more button plus an IntersectionObserver sentinel for progressive batch rendering. */
function LoadMoreFooter({ remaining }: { remaining: number }) {
  const sentinelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) loadMoreDagWholesalers();
      },
      { root: null, rootMargin: '260px 0px', threshold: 0.01 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [remaining]);

  return (
    <div id="dag-load-more-wrap" className="px-1 py-2.5 text-center">
      <div id="dag-scroll-sentinel" ref={sentinelRef} className="h-0.5 w-full" />
      <Button variant="outline" className="w-full gap-1.5 border-green-300 bg-green-50 text-sm font-bold text-green-800" onClick={loadMoreDagWholesalers}>
        <ArrowDown className="size-4" aria-hidden="true" /> আরও {toBengaliNumber(remaining)} জন পাইকার লোড করুন
      </Button>
    </div>
  );
}

function EmptyState() {
  const vm = useDagSomostiData();
  const { isToday, isRange, displayDateText } = vm.dateState;
  if (vm.hasActiveSearch) {
    return (
      <div className="rounded-lg border-[1.5px] border-dashed border-slate-300 bg-slate-50 px-5 py-9 text-center text-slate-500">
        <Search className="mx-auto mb-2 size-[30px]" aria-hidden="true" />
        <div className="text-base font-bold text-slate-800">“{vm.searchQuery.trim()}” অনুযায়ী কোনো পাইকার পাওয়া যায়নি</div>
        <div className="mt-1.5 text-[13.5px]">পাইকারের সঠিক নাম, কোড বা মোবাইল নম্বর দিয়ে পুনরায় খুঁজুন।</div>
        <Button size="sm" variant="outline" className="mt-3 font-bold" onClick={() => setDagSearchQuery('')}>
          সকল পাইকার দেখুন
        </Button>
      </div>
    );
  }
  return (
    <div className="rounded-lg border-[1.5px] border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center text-slate-500">
      <Leaf className="mx-auto mb-2 size-8 text-green-600" aria-hidden="true" />
      <div className="text-base font-bold text-slate-800">
        {isToday ? 'আজকের দিনে কোনো পাইকারের বিক্রয় তথ্য পাওয়া যায়নি' : `${displayDateText} ${isRange ? 'তারিখ সীমায়' : 'তারিখে'} কোনো পাইকারের বিক্রয় তথ্য পাওয়া যায়নি`}
      </div>
      <div className="mt-1 text-[13.5px]">
        দৈনিক টোকায় কাঁচি এন্ট্রি যুক্ত হলে এখানে স্বয়ংক্রিয়ভাবে সমন্বিত দাগ সমষ্টি দেখতে পাবেন, অথবা উপরের তারিখ ফিল্টার থেকে অন্য দিন/সময়সীমা নির্বাচন করুন।
      </div>
    </div>
  );
}

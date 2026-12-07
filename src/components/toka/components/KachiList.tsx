'use client';

import { ArrowDown } from 'lucide-react';
import { toBengaliNumber } from '../../../utils/bengali';
import { Button } from '../../ui/button';
import { K } from '../data/kachiClasses';
import { useTokaData } from '../data/useTokaData';
import { loadMoreTokaKachis, openAddKachiModal } from '../tokaManager';
import { KachiCard } from './KachiCard';

/** Contents of `#kachi-list` (navigation.ts checks that this element has children). */
export function KachiList() {
  const { kachis, perms, epoch, remainingKachis, totalKachiCount } = useTokaData();


  if (kachis.length === 0) {
    return (
      <div className={`${K.emptyState} col-span-full`} id="empty-state-notice">
        <p>এখনও কোনো কাঁচি যোগ করা হয়নি</p>
        {perms.canCreateKachi && (
          <button type="button" className={K.emptyCreateBtn} onClick={openAddKachiModal}>
            + নতুন কাঁচি তৈরি করুন
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      {kachis.map((vm) => (
        <KachiCard key={vm.kachi.id} vm={vm} perms={perms} epoch={epoch} />
      ))}
      {remainingKachis > 0 && (
        <div className="col-span-full rounded-lg border-[1.5px] border-dashed border-green-300 bg-slate-50 p-3.5 text-center">
          <Button
            variant="outline"
            className="border-[1.5px] border-green-600 bg-green-50 px-5.5 font-extrabold text-green-800 hover:bg-green-100"
            onClick={loadMoreTokaKachis}
          >
            <ArrowDown className="size-4" aria-hidden /> আরও {toBengaliNumber(remainingKachis)} টি কাঁচি দেখুন (মোট{' '}
            {toBengaliNumber(totalKachiCount)} টি)
          </Button>
        </div>
      )}
    </>
  );
}

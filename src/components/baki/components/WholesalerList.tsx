'use client';

import { ArrowDown, Search } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { toBengaliNumber } from '../../../utils/bengali';
import { Button } from '../../ui/button';
import { loadMoreBakiCards, selectBakiWholesaler, type BakiCardViewModel, type BakiDueStatus } from '../bakiManager';
import { useBakiData } from '../data/useBakiData';
import { taka } from '../data/format';

const STATUS_BADGE: Record<BakiDueStatus, { label: string; className: string }> = {
  unpaid: { label: 'আনপেইড', className: 'border-red-300 bg-red-100 text-red-600' },
  partial: { label: 'আংশিক পেইড', className: 'border-amber-200 bg-amber-100 text-amber-700' },
  cleared: { label: 'ক্লিয়ার', className: 'border-green-200 bg-green-100 text-green-700' },
};

export function WholesalerList() {
  const { cards, remainingCards } = useBakiData();

  return (
    <div className="flex max-h-[720px] flex-col gap-2.5 overflow-y-auto pr-1">
      {cards.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white px-4 py-9 text-center text-slate-500">
          <Search className="mx-auto mb-2 size-8" aria-hidden />
          <div className="text-[15px] font-extrabold text-slate-900">কোনো পাইকার পাওয়া যায়নি</div>
          <div className="mt-1 text-[12.5px]">ভিন্ন নাম, কোড বা মোবাইল নম্বর দিয়ে খুঁজুন</div>
        </div>
      ) : (
        cards.map((card) => <WholesalerCard key={card.customer.customerId} card={card} />)
      )}
      {remainingCards > 0 && (
        <div className="px-1 py-2.5 text-center">
          <Button
            variant="outline"
            className="w-full border-[1.5px] border-green-300 bg-green-50 font-bold text-green-800 hover:bg-green-100"
            onClick={() => loadMoreBakiCards()}
          >
            <ArrowDown className="size-4" aria-hidden /> আরও {toBengaliNumber(remainingCards)} জন পাইকার দেখুন
          </Button>
        </div>
      )}
    </div>
  );
}

function WholesalerCard({ card }: { card: BakiCardViewModel }) {
  const { customer, isSelected } = card;
  const badge = STATUS_BADGE[card.status];
  const amounts = [
    { label: 'বাকি', value: card.totalDue, className: 'text-[13.5px] text-red-700' },
    { label: 'জমা', value: card.totalPaid, className: 'text-[13.5px] text-emerald-600' },
    { label: 'অবশিষ্ট বাকি', value: card.balance, className: 'text-[14.5px] text-green-900' },
  ];

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => selectBakiWholesaler(customer.customerId)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectBakiWholesaler(customer.customerId);
        }
      }}
      className={cn(
        'cursor-pointer rounded-lg border-2 px-3.5 py-3 transition-all not-print:[content-visibility:auto] not-print:[contain-intrinsic-size:260px]',
        isSelected ? 'border-green-700 bg-green-50 shadow-md' : 'border-slate-300 bg-white shadow-sm'
      )}
    >
      <div className="mb-1.5 flex items-start justify-between gap-2">
        <div>
          <div className="text-base font-extrabold leading-tight text-slate-900">{customer.name}</div>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
            <span className="rounded-sm border border-sky-200 bg-sky-50 px-1.5 py-0.5 font-mono text-[11px] font-bold text-sky-600">কোড: {card.code}</span>
            {customer.address && <span>• {customer.address}</span>}
          </div>
        </div>
        <span className={cn('whitespace-nowrap rounded-[10px] border px-1.5 py-0.5 text-[11px] font-extrabold', badge.className)}>{badge.label}</span>
      </div>

      <div
        className={cn(
          'mt-2 grid grid-cols-[1fr_1fr_1.2fr] gap-1.5 rounded-md border px-2 py-1.5',
          isSelected ? 'border-green-200 bg-white' : 'border-slate-200 bg-slate-50'
        )}
      >
        {amounts.map((a) => (
          <div key={a.label}>
            <div className="text-[10.5px] font-semibold text-slate-500">{a.label}</div>
            <div className={cn('font-extrabold', a.className)}>{taka(a.value)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

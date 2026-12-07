'use client';

import { Pencil } from 'lucide-react';
import type { KotiyanTransaction } from '../../../types/index';
import { formatPrintNumberBengali, toBengaliNumber } from '../../../utils/bengali';
import { Button } from '../../ui/button';
import { loadMoreKotiyanCards, openEditKotiyanRowModal, type KotiyanCardModel } from '../kotiyanManager';
import { useKotiyanData } from '../data/useKotiyanData';

/**
 * Customer (paikar) cards. Keeps id="kotiyan-customer-grid": navigation.ts checks that it has children.
 */
export function KotiyanCustomerGrid() {
  const vm = useKotiyanData();
  return (
    <div id="kotiyan-customer-grid" className="mb-6 mt-3.5 grid grid-cols-1 items-start gap-4 md:grid-cols-3">
      {vm.emptyMessage ? (
        <div className="col-span-full rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center text-[15px] text-slate-400">
          {vm.emptyMessage}
        </div>
      ) : (
        vm.cards.map((card) => <CustomerCard key={card.key} card={card} canEdit={vm.canEditRows} />)
      )}
      {vm.remainingCount > 0 && (
        <div className="col-span-full py-3.5 text-center">
          <Button
            variant="outline"
            className="border-[1.5px] border-green-300 bg-green-50 px-[22px] font-bold text-green-800 hover:bg-green-100"
            onClick={() => loadMoreKotiyanCards()}
          >
            আরও {toBengaliNumber(vm.remainingCount)} জন পাইকার দেখুন ({toBengaliNumber(vm.visibleCount)}/
            {toBengaliNumber(vm.totalGroupCount)})
          </Button>
        </div>
      )}
    </div>
  );
}

function CustomerCard({ card, canEdit }: { card: KotiyanCardModel; canEdit: boolean }) {
  return (
    <div className="kotiyan-card flex flex-col rounded-lg border border-slate-300 bg-white px-4 pb-3.5 pt-4 shadow-sm transition-shadow [contain-intrinsic-size:260px] [content-visibility:auto] hover:border-slate-400 hover:shadow-md">
      <div className="mb-2.5 border-b border-slate-200 pb-2 text-center text-base font-bold text-slate-900">
        {card.customerName}
        {card.customerCodeLabel && (
          <span className="ml-1.5 rounded bg-sky-100 px-1.5 py-px text-[11.5px] font-bold text-sky-600">
            {card.customerCodeLabel}
          </span>
        )}
        {card.isContinuation && ' (চলমান)'}
      </div>
      <TransactionList transactions={card.transactions} startSerial={card.startSerial} canEdit={canEdit} />
      <div className="mb-2.5 h-px bg-slate-300" />
      {card.continuesNext ? (
        <div className="flex justify-center bg-slate-50 pt-0.5 text-[11.5px] font-semibold text-green-800">
          (চলমান... পরবর্তী কলামে সমাপ্ত)
        </div>
      ) : (
        <div className="flex items-baseline gap-1.5 pt-0.5">
          <span className="text-[14.5px] font-bold text-slate-600">মোট টাকা:</span>
          <span className="text-[17.5px] font-extrabold text-slate-900">{card.totalText}</span>
        </div>
      )}
    </div>
  );
}

function TransactionList({
  transactions,
  startSerial,
  canEdit,
}: {
  transactions: KotiyanTransaction[];
  startSerial: number;
  canEdit: boolean;
}) {
  return (
    <div className="mb-3.5 flex flex-col gap-1.25">
      <div className="mb-0.5 flex items-center border-b-[1.5px] border-slate-300 px-1.5 pb-1.5 pt-1">
        <div className="min-w-[95px] flex-[0_0_68px] pl-0.5 text-left text-[13px] font-bold text-slate-500">কাঁচি ও লেখক</div>
        <div className="flex-1 text-center text-[14.5px] font-extrabold text-slate-900">বিরা</div>
        <div className="flex-1 text-center text-[14.5px] font-extrabold text-slate-900">দর</div>
        <div className="flex-[1.2] pr-1 text-right text-[14.5px] font-extrabold text-slate-900">মোট</div>
      </div>
      {transactions.map((tx, idx) => {
        const writer = tx.recordedBy && tx.recordedBy.trim() ? tx.recordedBy.trim() : 'স্টাফ';
        const kachiName = tx.kachiName || '';
        return (
          <div
            key={tx.rowId || `${tx.kachiId}-${idx}`}
            className="flex items-center gap-1 rounded-sm border border-slate-100 bg-slate-50 px-1.5 py-1.25 tabular-nums"
            title={`ক্রমিক: ${toBengaliNumber(startSerial + idx)} | কাঁচি: ${kachiName} | লেখক: ${writer} | রেকর্ড ID: ${tx.rowId || ''}`}
          >
            <div className="min-w-[95px] flex-[0_0_68px] overflow-hidden rounded-sm border border-green-200 bg-green-50 px-1.5 py-0.5 leading-tight">
              <div className="truncate text-xs font-bold text-green-800">{kachiName}</div>
              <div className="truncate text-[10.5px] font-semibold text-slate-500">লেখক: {writer}</div>
            </div>
            <div className="flex-1 text-center text-[16.5px] font-extrabold text-slate-900">{formatPrintNumberBengali(tx.quantity)}</div>
            <div className="flex-1 text-center text-[16.5px] font-extrabold text-slate-900">{formatPrintNumberBengali(tx.rate)}</div>
            <div className="flex flex-[1.2] items-center justify-end gap-1 pr-1 text-base font-extrabold text-emerald-600">
              <span>{formatPrintNumberBengali(tx.total)}</span>
              {canEdit && tx.rowId && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-6 text-green-700 opacity-75 hover:opacity-100"
                  title="খতিয়ান এন্ট্রি সম্পাদনা করুন"
                  onClick={() => openEditKotiyanRowModal(tx.kachiId, tx.rowId!)}
                >
                  <Pencil className="size-3" aria-hidden />
                </Button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

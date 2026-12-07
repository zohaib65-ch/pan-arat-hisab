'use client';

import { FileText, X } from 'lucide-react';
import { useViewVersion } from '@/src/lib/viewStore';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { toBengaliNumber } from '../../utils/bengali';
import {
  closeChalanSelectorModal,
  getChalanSelectorKachis,
  isChalanSelectorModalOpen,
  selectChalanKachiFromModal,
} from './chalanManager';

/** Kachi picker shown before opening a chalan sheet. */
export function ChalanModals() {
  useViewVersion('chalan-modal');
  const open = isChalanSelectorModalOpen();
  if (!open) return null;
  const kachis = getChalanSelectorKachis();
  return (
    <Dialog open onOpenChange={(o) => !o && closeChalanSelectorModal()}>
      <DialogContent id="select-chalan-modal" className="max-w-[440px] print:hidden">
        <DialogHeader className="flex-row items-center justify-between space-y-0">
          <DialogTitle className="text-xl">চালানের জন্য কাঁচি নির্বাচন</DialogTitle>
          <Button variant="ghost" size="icon" className="text-slate-400" onClick={() => closeChalanSelectorModal()}>
            <X className="size-5" aria-hidden />
          </Button>
        </DialogHeader>
        <p className="mb-1.5 text-[15.5px] font-bold text-slate-600">যে কাঁচির বিক্রয় চালান প্রস্তুত করতে চান তা নির্বাচন করুন:</p>
        <div className="flex max-h-[260px] flex-col gap-2 overflow-y-auto">
          {kachis.length === 0 ? (
            <div className="p-4 text-center text-slate-400">কোনো কাঁচি নেই</div>
          ) : (
            kachis.map((k) => (
              <button
                key={k.id}
                type="button"
                className="flex w-full items-center justify-between rounded-md border border-slate-200 bg-white px-3.5 py-3 text-left hover:border-green-400 hover:bg-green-50"
                onClick={() => selectChalanKachiFromModal(k.id)}
              >
                <div className="flex items-center gap-2">
                  <FileText className="size-[18px] text-slate-500" aria-hidden />
                  <div>
                    <div className="text-[16.5px] font-bold text-slate-900">কাঁচি: {k.name}</div>
                    <div className="text-[13.5px] text-slate-500">{toBengaliNumber(k.entryCount)} টি এন্ট্রি</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-bold text-sky-700">{k.ponnoMulya}</div>
                  <div className="text-[11px] text-slate-500">পণ্যমূল্য</div>
                </div>
              </button>
            ))
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => closeChalanSelectorModal()}>
            বন্ধ করুন
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

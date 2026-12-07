'use client';

import { Printer } from 'lucide-react';
import { Button } from '../../ui/button';
import { NativeSelect } from '../../ui/native-select';
import { switchView } from '../../common/navigation';
import { toBengaliNumber } from '../../../utils/bengali';
import { handleChalanPrint, openChalanHub, openChalanView } from '../chalanManager';
import { useChalanSheetData } from '../data/useChalanData';
import { taka } from '../data/format';
import { cn } from '@/src/lib/utils';

export function SheetNav() {
  return (
    <div className="mb-4 flex flex-wrap gap-2 print:hidden">
      <Button variant="outline" className="border-green-300 font-bold text-green-800" onClick={() => openChalanHub()}>
        ← সকল চালানের তালিকা (আর্কাইভ)
      </Button>
      <Button variant="secondary" className="font-bold" onClick={() => switchView('toka')}>
        ← ফিরে যান (টোকা)
      </Button>
    </div>
  );
}

export function PrintChalanButton({ id, className }: { id: string; className?: string }) {
  const vm = useChalanSheetData();
  return (
    <Button id={id} className={cn('gap-1.5 font-bold', className)} disabled={vm?.printBusy} onClick={(e) => handleChalanPrint(e.nativeEvent)}>
      {vm?.printBusy ? (
        'প্রস্তুত হচ্ছে...'
      ) : (
        <>
          <Printer className="size-4" aria-hidden /> চালান প্রিন্ট করুন (A4 পেজে ২ কপি)
        </>
      )}
    </Button>
  );
}

export function SheetHeader() {
  const vm = useChalanSheetData();
  if (!vm) return null;
  const stats = [
    { label: 'কাঁচির নাম', value: vm.kachi.name, className: 'text-slate-900' },
    { label: 'মোট বিক্রয় রো', value: `${toBengaliNumber(vm.workingRows.length)} টি`, className: 'text-slate-900' },
    { label: 'মোট বিরা', value: toBengaliNumber(vm.totalBira), className: 'text-sky-600' },
    { label: 'পণ্যমূল্য', value: taka(vm.ponnoMulya), className: 'text-emerald-600 text-[19px]' },
  ];
  return (
    <>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b-2 border-green-300 pb-4">
        <div>
          <div className="mb-1 flex items-center gap-2">
            <span className="rounded bg-green-100 px-2 py-0.5 text-xs font-bold text-green-800">কাঁচি: {vm.kachi.name}</span>
            <span
              className={cn(
                'rounded-sm border px-1.5 py-0.5 text-[11px] font-bold print:hidden',
                vm.roleTag.isAdmin ? 'border-amber-200 bg-amber-100 text-amber-800' : 'border-sky-200 bg-sky-100 text-sky-700'
              )}
            >
              {vm.roleTag.label}
            </span>
          </div>
          <div id="chalan-arot-banner" className="mb-0.5 text-xs font-bold text-green-700 sm:text-[13.5px]" style={vm.arotBannerLine ? undefined : { display: 'none' }}>
            {vm.arotBannerLine}
          </div>
          <h2 className="text-xl font-bold text-green-950 sm:text-2xl">কাঁচি চালান: {vm.kachi.name}</h2>
          <p className="text-[13.5px] text-slate-500">{vm.dateSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <NativeSelect className="font-bold" value={vm.kachi.id} onChange={(e) => openChalanView(e.currentTarget.value)}>
            {vm.kachis.map((k) => (
              <option key={k.id} value={k.id}>
                কাঁচি: {k.name}
              </option>
            ))}
          </NativeSelect>
          <PrintChalanButton id="btn-print-chalan" />
        </div>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 md:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="flex flex-col gap-0.5">
            <span className="text-xs font-medium text-slate-500">{s.label}</span>
            <span className={cn('text-[17px] font-bold', s.className)}>{s.value}</span>
          </div>
        ))}
      </div>
    </>
  );
}

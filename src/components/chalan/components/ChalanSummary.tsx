'use client';

import { Fragment } from 'react';
import { Button } from '../../ui/button';
import { switchView } from '../../common/navigation';
import { toBengaliNumber } from '../../../utils/bengali';
import { useChalanSheetData } from '../data/useChalanData';
import { taka } from '../data/format';
import { PrintChalanButton } from './SheetHeader';
import { cn } from '@/src/lib/utils';

export function ChalanSummary() {
  const vm = useChalanSheetData();
  if (!vm) return null;
  const pct = toBengaliNumber(vm.commissionPct);
  const metrics: Array<{ label: string; value: number; note?: string; op?: string; className?: string }> = [
    { label: 'পণ্যমূল্য', value: vm.ponnoMulya, note: `মোট বিরা: ${toBengaliNumber(vm.totalBira)}` },
    { op: '−', label: 'মোট কর্তন', value: vm.totalDeductions, note: `কমিশন (${pct}%) + খরচ`, className: 'text-red-700' },
    { op: '=', label: 'কর্তন বাদে', value: vm.afterKorton, className: 'text-sky-700' },
    { op: '−', label: '(-) হাওলাদ', value: vm.howlad, className: 'text-red-800' },
    { op: '=', label: 'হাওলাদ বাদে মোট', value: vm.afterHowlad, className: 'text-sky-700' },
    { op: '+', label: '(+) বৃদ্ধি', value: vm.briddhi, className: 'text-purple-800' },
    { op: '=', label: 'সর্বমোট টাকা', value: vm.sorbomot, note: 'মহাজনকে প্রদেয়', className: 'text-green-700 text-xl' },
  ];
  return (
    <div className="rounded-lg border-[1.5px] border-green-300 bg-green-50/50 p-4">
      <div className="flex flex-wrap items-center gap-2.5">
        {metrics.map((m) => (
          <Fragment key={m.label}>
            {m.op && <div className="text-2xl font-extrabold text-slate-400">{m.op}</div>}
            <div className="flex min-w-[120px] flex-col gap-0.5 rounded-md border border-slate-200 bg-white px-3 py-2">
              <span className="text-xs font-bold text-slate-500">{m.label}</span>
              <span className={cn('text-[17px] font-extrabold text-slate-900', m.className)}>{taka(m.value)}</span>
              {m.note && <span className="text-[11.5px] text-slate-500">{m.note}</span>}
            </div>
          </Fragment>
        ))}
      </div>

      {vm.printError && (
        <div id="chalan-print-error-banner" className="mt-3 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm font-bold text-red-700 print:hidden">
          {vm.printError}
        </div>
      )}
      <div className="mt-4 flex flex-wrap justify-end gap-2 print:hidden">
        <Button variant="secondary" className="font-bold" onClick={() => switchView('toka')}>
          ← টোকাতে ফিরুন
        </Button>
        <PrintChalanButton id="btn-print-chalan-cta" />
      </div>
    </div>
  );
}

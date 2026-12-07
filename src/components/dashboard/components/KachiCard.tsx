import { FileText } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { toBengaliNumber } from '../../../utils/bengali';
import { formatCurrency } from '../../../utils/calculations';
import { DataTable } from '../../ui/data-table';
import { Button } from '../../ui/button';
import { switchView } from '../../common/navigation';
import { scrollToKachiCard } from '../../toka/tokaManager';
import { openSingleKachiKotiyan, toggleSelectKachiForKotiyan, type DashboardKachiCard } from '../adminDashboardManager';
import { KACHI_ROW_COLUMNS } from '../data/kachiRowColumns';

export function KachiCard({ kachi }: { kachi: DashboardKachiCard }) {
  const selected = kachi.isSelected;
  return (
    <div
      id={`admin-kachi-card-${kachi.id}`}
      className={cn(
        'admin-kachi-card rounded-lg px-4 py-3.5 not-print:contain-[layout_style] not-print:[content-visibility:auto] not-print:[contain-intrinsic-size:260px]',
        selected ? 'border-2 border-green-700 bg-[#fcfdfc] shadow-[0_0_0_2px_#15803d,0_4px_10px_rgba(21,128,61,0.12)]' : 'border-[1.5px] border-green-300 bg-white shadow-sm'
      )}
    >
      <div className="mb-2.5 flex items-start justify-between gap-2 border-b border-green-100 pb-2">
        <div className="flex items-start gap-2">
          <label
            className={cn(
              'mt-px inline-flex cursor-pointer select-none items-center gap-1 rounded-md border-[1.5px] px-2 py-0.5',
              selected ? 'border-green-700 bg-green-100' : 'border-slate-300 bg-slate-50'
            )}
          >
            <input
              type="checkbox"
              className="kachi-kotiyan-checkbox size-[15px] cursor-pointer accent-green-700"
              id={`chk-kachi-${kachi.id}`}
              data-kachi-id={kachi.id}
              checked={selected}
              onChange={(e) => toggleSelectKachiForKotiyan(kachi.id, e.target.checked)}
            />
            <span id={`chk-lbl-kachi-${kachi.id}`} className={cn('text-[11px] font-bold', selected ? 'text-green-900' : 'text-slate-600')}>
              {selected ? 'নির্বাচিত' : 'নির্বাচন'}
            </span>
          </label>
          <div>
            <h4 className="m-0 text-base font-extrabold text-green-900">{kachi.name}</h4>
            <div className="mt-0.5 font-mono text-[11px] font-bold text-slate-500">
              তারিখ: <span className="text-green-700">{kachi.displayDate}</span> • ID: <span className="text-sky-700">{kachi.id}</span>
            </div>
          </div>
        </div>
        <span className="whitespace-nowrap rounded border border-green-300 bg-green-100 px-2 py-0.5 text-xs font-extrabold text-green-700">স্টাফ: {kachi.staffName}</span>
      </div>

      <div className="mb-2.5 grid grid-cols-2 gap-2 rounded-md bg-slate-50 px-2.5 py-2 text-[12.5px]">
        <div>
          <span className="text-slate-500">মোট সারি / এন্ট্রি:</span>
          <strong className="ml-1 text-slate-900">{toBengaliNumber(kachi.entryCount)} টি</strong>
        </div>
        <div>
          <span className="text-slate-500">মোট বীড়া:</span>
          <strong className="ml-1 text-amber-700">{toBengaliNumber(kachi.bira)}</strong>
        </div>
        <div className="col-span-2 mt-0.5 flex justify-between border-t border-dashed border-slate-300 pt-1">
          <span className="font-bold text-green-800">মোট টাকার হিসাব:</span>
          <strong className="text-sm font-extrabold text-green-900">{formatCurrency(kachi.taka)}</strong>
        </div>
      </div>

      <div className="mb-2.5 max-h-[140px] overflow-y-auto rounded border border-slate-200 bg-white text-[11.5px] [&_td]:px-1.5 [&_td]:py-0.5 [&_th]:h-auto [&_th]:px-1.5 [&_th]:py-0.5">
        {kachi.entryCount === 0 ? (
          <div className="p-4 text-center text-xs text-slate-400">এখনো কোনো এন্ট্রি করা হয়নি</div>
        ) : (
          <DataTable columns={KACHI_ROW_COLUMNS} data={kachi.quickRows} getRowKey={(r) => r.id} emptyText="" headerClassName="bg-slate-100" />
        )}
      </div>

      <div className="flex flex-wrap justify-end gap-1.5 print:hidden">
        <Button size="sm" variant="outline" className="h-7 gap-1 border-green-300 bg-green-50 px-2 text-[11.5px] font-bold text-green-800" onClick={() => openSingleKachiKotiyan(kachi.id)} title="শুধুমাত্র এই কাঁচির খতিয়ান তৈরি করুন">
          <FileText className="size-3.5" aria-hidden="true" /> কাঁচির খতিয়ান
        </Button>
        <Button size="sm" variant="outline" className="h-7 px-2 text-[11.5px]" onClick={() => switchView('chalan', kachi.id)}>
          চালান দেখুন
        </Button>
        <Button
          size="sm"
          className="h-7 px-2 text-[11.5px]"
          onClick={() => {
            switchView('toka');
            scrollToKachiCard(kachi.id);
          }}
        >
          টোকায় খুলুন
        </Button>
      </div>
    </div>
  );
}

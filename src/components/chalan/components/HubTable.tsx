'use client';

import { FileText } from 'lucide-react';
import { DataTable } from '../../ui/data-table';
import { LoadMore } from '../../common/table/LoadMore';
import { toBengaliNumber } from '../../../utils/bengali';
import { loadMoreChalanHubRows } from '../chalanManager';
import { HUB_COLUMNS } from '../data/hubColumns';
import { useChalanHubData } from '../data/useChalanData';
import { taka } from '../data/format';

export function HubTable() {
  const vm = useChalanHubData();
  return (
    <div className="overflow-hidden rounded-lg border-[1.5px] border-slate-300 bg-white">
      <DataTable
        columns={HUB_COLUMNS}
        data={vm.visibleRecords}
        getRowKey={(r) => `${r.kachiId}-${r.chalanNo}`}
        headerClassName="bg-slate-100"
        wrapperClassName="overflow-x-auto"
        emptyText={
          <div className="py-6">
            <FileText className="mx-auto mb-1.5 size-7 text-slate-400" aria-hidden />
            <div className="text-[15px] font-bold text-slate-700">কোনো চালান পাওয়া যায়নি</div>
            <div className="mt-1 text-[13px] font-normal text-slate-400">নির্বাচিত ফিল্টার বা সার্চ দিয়ে কোনো চালান মিলেনি।</div>
          </div>
        }
      />
      <div className="flex flex-wrap items-center justify-end gap-x-6 gap-y-1 border-t-2 border-green-300 bg-green-50 px-3.5 py-3 font-extrabold">
        <span className="text-sm text-green-800">সর্বমোট ({toBengaliNumber(vm.records.length)}টি চালান):</span>
        <span className="text-[15px] text-sky-600">বিরা: {toBengaliNumber(vm.totalBira)}</span>
        <span className="text-sm text-slate-600">পণ্যমূল্য: {taka(vm.totalPonno)}</span>
        <span className="text-base text-green-700">সর্বমোট: {taka(vm.totalGrand)}</span>
      </div>
      {vm.remaining > 0 && (
        <LoadMore className="border-green-300 bg-green-50 text-green-800" onClick={() => loadMoreChalanHubRows()}>
          আরও {toBengaliNumber(vm.remaining)}টি চালান দেখুন ({toBengaliNumber(vm.visibleRecords.length)}/{toBengaliNumber(vm.records.length)})
        </LoadMore>
      )}
    </div>
  );
}

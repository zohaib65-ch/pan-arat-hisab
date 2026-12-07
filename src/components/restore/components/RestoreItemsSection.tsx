'use client';

import { ArrowDown } from 'lucide-react';
import { DataTable } from '../../ui/data-table';
import { LoadMore } from '../../common/table/LoadMore';
import { toBengaliNumber } from '../../../utils/bengali';
import { loadMoreRestoreItems } from '../restoreManager';
import { restoreColumns } from '../data/restoreColumns';
import { useRestoreData } from '../data/useRestoreData';

export function RestoreItemsSection() {
  const { visibleItems, remaining, filteredCount } = useRestoreData();
  return (
    <div className="mb-5 overflow-hidden rounded-lg border-[1.5px] border-slate-200 bg-white text-[13px] shadow-sm">
      <DataTable
        columns={restoreColumns}
        data={visibleItems}
        getRowKey={(item) => `${item.type}:${item.parentId ?? ''}:${item.id}`}
        emptyText="কোনো মুছে ফেলা এন্ট্রি পাওয়া যায়নি"
        headerClassName="bg-slate-100"
      />
      {remaining > 0 && (
        <LoadMore className="text-green-800" onClick={loadMoreRestoreItems}>
          <ArrowDown className="mr-1 size-4" aria-hidden /> আরও {toBengaliNumber(remaining)} টি এন্ট্রি দেখুন (মোট {toBengaliNumber(filteredCount)} টি)
        </LoadMore>
      )}
    </div>
  );
}

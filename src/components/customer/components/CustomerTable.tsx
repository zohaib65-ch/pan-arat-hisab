'use client';

import { ArrowDown } from 'lucide-react';
import { DataTable } from '../../ui/data-table';
import { LoadMore } from '../../common/table/LoadMore';
import { toBengaliNumber } from '../../../utils/bengali';
import { loadMoreCustomers } from '../customerManager';
import { CUSTOMER_COLUMNS } from '../data/customerColumns';
import { useCustomerData } from '../data/useCustomerData';

export function CustomerTable() {
  const data = useCustomerData();
  return (
    <section className="mb-7 rounded-lg border-[1.5px] border-slate-300 bg-white shadow-sm print:hidden">
      <DataTable
        columns={CUSTOMER_COLUMNS}
        data={data.visibleCustomers}
        getRowKey={(c) => c.customerId}
        emptyText="কোনো পার্টি বা খরিদ্দার পাওয়া যায়নি"
        headerClassName="bg-slate-50"
      />
      {data.remaining > 0 && (
        <LoadMore className="border-green-300 bg-green-50 text-green-800" onClick={() => loadMoreCustomers()}>
          <ArrowDown className="size-4" aria-hidden /> আরও {toBengaliNumber(data.remaining)} জন পাইকার দেখুন (মোট {toBengaliNumber(data.filteredCount)} জন)
        </LoadMore>
      )}
    </section>
  );
}

import { memo } from 'react';
import { ChevronDown, ChevronUp, MapPin, Phone, Printer, User } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { toBengaliNumber } from '../../../utils/bengali';
import { formatCustomerCode } from '../../../utils/calculations';
import { DataTable } from '../../ui/data-table';
import { Button } from '../../ui/button';
import { printDagCustomerCashMemo, toggleDagCustomerExpand, type ConsolidatedWholesalerDag } from '../dagSomostiManager';
import { TRANSACTION_COLUMNS } from '../data/transactionColumns';
import { taka } from '../data/format';

/** One wholesaler: header with grand totals, staff breakdown pills and (lazily) the detailed entries table. */
export const DagWholesalerCard = memo(function DagWholesalerCard({ item, expanded }: { item: ConsolidatedWholesalerDag; expanded: boolean }) {
  const { customer, memoData, staffBreakdown, grandTotalBira, grandTotalAmount } = item;
  const pureCode = formatCustomerCode(customer.customerCode);
  const phone = customer.mobile || (customer as unknown as { phone?: string }).phone || '';
  const toggle = () => toggleDagCustomerExpand(customer.customerId);

  return (
    <div
      className="dag-wholesaler-card overflow-hidden rounded-lg border-[1.5px] border-slate-300 bg-white shadow-sm transition-colors hover:border-green-400"
      data-customer-id={customer.customerId}
    >
      <div
        className={cn('flex cursor-pointer flex-wrap items-center justify-between gap-3 border-b-[1.5px] bg-neutral-50 px-[18px] py-3.5', expanded ? 'border-green-300' : 'border-slate-200')}
        onClick={toggle}
      >
        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-md bg-green-800 px-2.5 py-0.5 text-sm font-extrabold text-white">কোড: {pureCode ? toBengaliNumber(pureCode) : ''}</span>
          <h3 className="m-0 text-lg font-extrabold text-green-900">{customer.name}</h3>
          {phone && (
            <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-slate-600">
              <Phone className="size-3.5" aria-hidden="true" /> {toBengaliNumber(phone)}
            </span>
          )}
          {customer.address && (
            <span className="inline-flex items-center gap-1 text-[12.5px] text-slate-500">
              <MapPin className="size-3.5" aria-hidden="true" /> {customer.address}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <Metric label="একত্রিত মোট বিরা" value={`${toBengaliNumber(grandTotalBira)} বীরা`} className="text-[19px] text-sky-600" />
          <Metric label="সর্বমোট টাকা" value={taka(grandTotalAmount)} className="text-xl text-green-700" />
          <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
            <Button size="sm" variant="outline" className="gap-1.5 font-bold" onClick={() => printDagCustomerCashMemo(customer.customerId)} title="এই পাইকারের দাগ সমষ্টি ক্যাশ মেমো প্রিন্ট করুন">
              <Printer className="size-4" aria-hidden="true" /> ক্যাশ মেমো প্রিন্ট
            </Button>
            <Button size="sm" variant="ghost" className="gap-1 font-bold" onClick={toggle}>
              {expanded ? <ChevronUp className="size-4" aria-hidden="true" /> : <ChevronDown className="size-4" aria-hidden="true" />}
              {expanded ? 'বন্ধ করুন' : 'বিস্তারিত'}
            </Button>
          </div>
        </div>
      </div>

      <div className={cn('flex flex-wrap items-center gap-2 bg-white px-[18px] py-2.5', expanded && 'border-b border-slate-100')}>
        <span className="text-xs font-extrabold text-green-800">স্টাফ ব্রেকডাউন:</span>
        {staffBreakdown.map((sb) => (
          <span key={sb.staffName} className="inline-flex items-center gap-1 rounded-md border border-green-300 bg-green-50 px-2 py-0.5 text-xs font-bold text-green-900">
            <span className="inline-flex items-center gap-1 text-green-800">
              <User className="size-3" aria-hidden="true" /> {sb.staffName}:
            </span>
            <strong className="text-slate-900">{toBengaliNumber(sb.totalQuantity)} বীরা</strong>
            <span className="text-emerald-600">({taka(sb.totalAmount)})</span>
          </span>
        ))}
      </div>

      {/* Lazy-render detailed transaction rows ONLY when this card is expanded */}
      {expanded && (
        <div className="bg-white px-[18px] py-3.5">
          <div className="overflow-x-auto rounded-md border border-slate-200">
            <DataTable
              columns={TRANSACTION_COLUMNS}
              data={memoData.transactions}
              getRowKey={(tx) => `${tx.kachiId}:${tx.rowId}`}
              emptyText=""
              headerClassName="bg-slate-100 [&_th]:font-extrabold"
              wrapperClassName="[&_tbody_tr:nth-child(even)]:bg-stone-50"
            />
            <div className="flex items-center justify-end gap-6 border-t-2 border-green-300 bg-green-50 px-3.5 py-2.5 font-extrabold">
              <span className="text-sm text-green-800">মোট সমন্বিত যোগফল ({toBengaliNumber(memoData.transactions.length)}টি এন্ট্রি):</span>
              <span className="text-base text-sky-600">{toBengaliNumber(grandTotalBira)} বীরা</span>
              <span className="text-[16.5px] text-green-700">{taka(grandTotalAmount)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

function Metric({ label, value, className }: { label: string; value: string; className: string }) {
  return (
    <div className="text-right">
      <div className="text-[11.5px] font-bold uppercase text-green-800">{label}</div>
      <div className={cn('font-extrabold', className)}>{value}</div>
    </div>
  );
}

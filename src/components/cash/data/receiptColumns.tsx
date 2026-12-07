import type { DataTableColumn } from '../../ui/data-table';
import { actionsColumn, serialColumn } from '../../common/table/columns';
import { toBengaliNumber } from '../../../utils/bengali';
import { toggleCashReceiptStatus, openDeleteCashReceiptModal, openEditCashReceiptModal, type CashViewModel } from '../cashKhataManager';
import { taka } from './format';
import { Check, Hourglass } from 'lucide-react';
import { cn } from '@/src/lib/utils';

export type CashReceiptRow = CashViewModel['visibleReceipts'][number];

export const RECEIPT_COLUMNS: DataTableColumn<CashReceiptRow>[] = [
  serialColumn('w-[38px]'),
  { id: 'date', header: 'তারিখ', width: 'w-[100px]', cellClassName: 'whitespace-nowrap text-[12.5px] font-semibold', cell: (r) => toBengaliNumber(r.date) },
  {
    id: 'customer',
    header: 'পাইকার (কোড)',
    cell: (r) => (
      <>
        <div className="text-[13.5px] font-extrabold text-slate-900">{r.customerName}</div>
        <div className="text-[11px] font-bold text-slate-500">
          কোড: {toBengaliNumber(r.customerCode)} • {r.description || 'নগদ আদায়'}
        </div>
      </>
    ),
  },
  { id: 'amount', header: 'টাকা (৳)', width: 'w-[95px]', align: 'right', cellClassName: 'whitespace-nowrap text-[14.5px] font-extrabold text-green-700', cell: (r) => taka(r.amount) },
  { id: 'status', header: 'স্ট্যাটাস', width: 'w-[80px]', align: 'center', cell: (r) => <ReceiptStatusToggle id={r.id} received={r.status === 'received'} /> },
  { id: 'ledger', header: 'বাকি লেজার', width: 'w-[90px]', align: 'center', cell: (r) => <TransferBadge transferred={!!r.isTransferredToDue} /> },
  actionsColumn<CashReceiptRow>(openEditCashReceiptModal, openDeleteCashReceiptModal),
];

function ReceiptStatusToggle({ id, received }: { id: string; received: boolean }) {
  const Icon = received ? Check : Hourglass;
  return (
    <button
      type="button"
      onClick={() => toggleCashReceiptStatus(id)}
      title="ক্লিক করে স্ট্যাটাস পরিবর্তন করুন"
      className={cn('inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-bold', received ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700')}
    >
      <Icon className="size-3" aria-hidden />
      {received ? 'আদায়কৃত' : 'অপেক্ষমাণ'}
    </button>
  );
}

function TransferBadge({ transferred }: { transferred: boolean }) {
  return transferred ? (
    <span className="inline-flex items-center gap-1 rounded border border-green-300 bg-green-50 px-1.5 py-0.5 text-[11px] font-bold text-green-800" title="বাকি লেজারে যোগ হয়েছে">
      <Check className="size-3" aria-hidden /> পাঠানো হয়েছে
    </span>
  ) : (
    <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[11px] font-bold text-amber-600" title="বাকি লেজারে এখনো পাঠানো হয়নি">
      অপেক্ষমাণ
    </span>
  );
}

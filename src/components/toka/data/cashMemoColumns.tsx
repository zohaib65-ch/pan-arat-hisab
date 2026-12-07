import type { DataTableColumn } from '../../ui/data-table';
import { formatPrintNumberBengali, toBengaliNumber } from '../../../utils/bengali';
import type { CustomerCashMemoTransaction } from '../customerCashMemoManager';
import { memoWriter } from '../components/CashMemoPrint';

/** Columns of the selected party's transaction preview in the cash-memo modal. */
export const cashMemoPreviewColumns: DataTableColumn<CustomerCashMemoTransaction>[] = [
  { id: 'writer', header: 'কাঁচি / লেখক', cellClassName: 'font-bold text-green-800', cell: (tx) => memoWriter(tx) },
  { id: 'qty', header: 'বিরা', align: 'right', cellClassName: 'font-bold', cell: (tx) => toBengaliNumber(tx.quantity) },
  { id: 'rate', header: 'দর', align: 'right', cellClassName: 'font-bold', cell: (tx) => `৳ ${toBengaliNumber(tx.rate)}` },
  {
    id: 'total',
    header: 'মোট টাকা',
    align: 'right',
    cellClassName: 'font-extrabold text-green-900',
    cell: (tx) => `৳ ${formatPrintNumberBengali(tx.total)}`,
  },
];

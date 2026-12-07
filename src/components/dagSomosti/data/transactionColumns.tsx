import type { DataTableColumn } from '../../ui/data-table';
import { serialColumn } from '../../common/table/columns';
import { toBengaliNumber } from '../../../utils/bengali';
import type { CustomerCashMemoTransaction } from '../../toka/customerCashMemoManager';
import { taka } from './format';

export const TRANSACTION_COLUMNS: DataTableColumn<CustomerCashMemoTransaction>[] = [
  serialColumn('w-[45px]'),
  { id: 'staff', header: 'স্টাফ / লেখক', width: 'w-[140px]', cellClassName: 'text-[13.5px] font-bold text-green-800', cell: (tx) => tx.staffName || tx.recordedBy || 'অনির্ধারিত' },
  { id: 'kachi', header: 'কাঁচির নাম', cellClassName: 'text-[13.5px] font-semibold text-slate-800', cell: (tx) => tx.kachiName },
  { id: 'dag', header: 'দাগ নং', width: 'w-[85px]', align: 'center', cellClassName: 'text-[13px] font-bold text-sky-600', cell: (tx) => (tx.biraToka ? toBengaliNumber(tx.biraToka) : '-') },
  { id: 'qty', header: 'বিরা (পরিমাণ)', width: 'w-[110px]', align: 'right', cellClassName: 'text-sm font-extrabold text-slate-900', cell: (tx) => toBengaliNumber(tx.quantity) },
  { id: 'rate', header: 'দর', width: 'w-[100px]', align: 'right', cellClassName: 'text-sm font-bold text-slate-900', cell: (tx) => `৳ ${toBengaliNumber(tx.rate)}` },
  { id: 'total', header: 'মোট টাকা', width: 'w-[130px]', align: 'right', cellClassName: 'text-[15px] font-extrabold text-green-700', cell: (tx) => taka(tx.total) },
];

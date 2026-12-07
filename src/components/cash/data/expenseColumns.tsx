import type { DataTableColumn } from '../../ui/data-table';
import { actionsColumn, serialColumn } from '../../common/table/columns';
import { toDisplayDate } from '../../../utils/bengali';
import type { CashKhataExpense } from '../../../types/index';
import { getExpenseCategoryType, openDeleteCashExpenseModal, openEditCashExpenseModal } from '../cashKhataManager';
import { taka } from './format';
import { cn } from '@/src/lib/utils';

export const EXPENSE_COLUMNS: DataTableColumn<CashKhataExpense>[] = [
  serialColumn('w-9'),
  { id: 'date', header: 'তারিখ', width: 'w-[85px]', cellClassName: 'whitespace-nowrap text-xs font-semibold', cell: (e) => toDisplayDate(e.date, true) },
  { id: 'type', header: 'বিভাগ ও খাত', width: 'w-[110px]', cell: (e) => <ExpenseTypeBadge expense={e} /> },
  {
    id: 'description',
    header: 'বিবরণ / নোট',
    cellClassName: 'text-[12.5px] font-semibold',
    cell: (e) => (
      <>
        {e.description || e.category}
        {e.note && <div className="text-[11px] italic text-slate-500">নোট: {e.note}</div>}
        <div className="text-[10.5px] text-slate-400">দ্বারা: {e.recordedBy || 'মননা'}</div>
      </>
    ),
  },
  { id: 'amount', header: 'টাকা (৳)', width: 'w-[85px]', align: 'right', cellClassName: 'whitespace-nowrap text-[14.5px] font-extrabold text-rose-700', cell: (e) => taka(e.amount) },
  actionsColumn<CashKhataExpense>(openEditCashExpenseModal, openDeleteCashExpenseModal),
];

function ExpenseTypeBadge({ expense }: { expense: CashKhataExpense }) {
  const type = getExpenseCategoryType(expense);
  const styles = {
    howlad: 'border-amber-200 bg-amber-100 text-amber-800',
    chalan_payment: 'border-purple-300 bg-purple-100 text-purple-800',
    daily: 'border-rose-200 bg-rose-100 text-rose-800',
  }[type];
  const label = type === 'howlad' ? 'হাওলাত' : type === 'chalan_payment' ? 'চালান পেমেন্ট' : expense.category;
  return <span className={cn('rounded border px-1.5 py-0.5 text-[11px] font-extrabold', styles)}>{label}</span>;
}

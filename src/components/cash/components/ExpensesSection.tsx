'use client';

import { Upload } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { Button } from '../../ui/button';
import { DataTable } from '../../ui/data-table';
import { LoadMore } from '../../common/table/LoadMore';
import { toBengaliNumber } from '../../../utils/bengali';
import type { CashViewModel } from '../cashKhataManager';
import { loadMoreCashExpenses, openAddCashExpenseModal, setExpenseTab, type ExpenseTab } from '../cashKhataManager';
import { EXPENSE_COLUMNS } from '../data/expenseColumns';
import { EXPENSE_TAB_STYLES } from '../data/filters';
import { taka } from '../data/format';
import { SectionTitle } from './ReceiptsSection';
import { useCashData } from '../data/useCashData';

function tabLabel(tab: ExpenseTab, data: CashViewModel): string {
  switch (tab) {
    case 'all': return `সকল খরচ (${toBengaliNumber(data.filteredExpenseCount)})`;
    case 'daily': return `১. দৈনিক খরচ (${taka(data.dailyTotal)})`;
    case 'howlad': return `২. হাওলাত (${taka(data.howladTotal)})`;
    default: return `৩. চালান পেমেন্ট (${taka(data.chalanTotal)})`;
  }
}

export function ExpensesSection() {
  const data = useCashData();
  return (
  <section className="rounded-lg border-[1.5px] border-rose-200 bg-white px-[18px] py-4 shadow-sm">
    <div className="mb-2 flex flex-wrap items-start justify-between gap-2 border-b-[1.5px] border-rose-100 pb-2">
      <SectionTitle icon={<Upload className="size-[18px] text-rose-800" aria-hidden />} title="পার্ট খ: দৈনিক আড়ত খরচ (৩টি বিভাগ)" titleClass="text-rose-800" subtitle="১. দৈনিক খরচ • ২. হাওলাত • ৩. চালান পেমেন্ট" />
      <div className="flex flex-wrap items-center gap-1.5 print:hidden">
        <Button size="sm" variant="outline" className="border-rose-200 bg-rose-50 text-rose-700" onClick={() => openAddCashExpenseModal('daily')}>
          + দৈনিক খরচ
        </Button>
        <Button size="sm" variant="outline" className="border-amber-200 bg-amber-50 text-amber-700" onClick={() => openAddCashExpenseModal('howlad')}>
          + হাওলাত
        </Button>
        <Button size="sm" variant="outline" className="border-purple-200 bg-purple-50 text-purple-800" onClick={() => openAddCashExpenseModal('chalan_payment')}>
          + চালান পেমেন্ট
        </Button>
      </div>
    </div>

    <div className="mb-2.5 flex flex-wrap gap-1.5 print:hidden">
      {EXPENSE_TAB_STYLES.map((t) => (
        <button
          key={t.tab}
          type="button"
          onClick={() => setExpenseTab(t.tab)}
          className={cn('rounded border px-2.5 py-1 text-xs font-bold', data.expenseTab === t.tab ? t.active : cn('bg-white', t.idle))}
        >
          {tabLabel(t.tab, data)}
        </button>
      ))}
    </div>

    <DataTable
      columns={EXPENSE_COLUMNS}
      data={data.visibleExpenses}
      getRowKey={(e) => e.id}
      emptyText="কোনো খরচের এন্ট্রি পাওয়া যায়নি"
      headerClassName="bg-rose-50"
      wrapperClassName="max-h-[480px] overflow-y-auto"
    />
    {data.remainingExpenses > 0 && (
      <LoadMore className="border-rose-200 bg-rose-50 text-rose-800" onClick={() => loadMoreCashExpenses()}>
        আরও {toBengaliNumber(data.remainingExpenses)}টি খরচ দেখুন ({toBengaliNumber(data.visibleExpenses.length)}/{toBengaliNumber(data.displayedExpenses.length)})
      </LoadMore>
    )}

    <div className="mt-2.5 grid grid-cols-3 gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs font-bold">
      <div>
        ১. দৈনিক খরচ: <strong className="text-rose-800">{taka(data.dailyTotal)}</strong>
      </div>
      <div>
        ২. হাওলাত: <strong className="text-amber-700">{taka(data.howladTotal)}</strong>
      </div>
      <div>
        ৩. চালান পেমেন্ট: <strong className="text-purple-800">{taka(data.chalanTotal)}</strong>
      </div>
    </div>
    <div className="mt-2 flex items-center justify-end border-t-[1.5px] border-rose-100 pt-2">
      <span className="text-[13.5px] font-extrabold text-rose-800">
        সর্বমোট খরচ (= ১ + ২ + ৩): <strong>{taka(data.totalExpense)}</strong>
      </span>
    </div>
  </section>
  );
}

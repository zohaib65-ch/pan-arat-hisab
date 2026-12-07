'use client';

import { useViewVersion } from '@/src/lib/viewStore';
import { CashHeader } from './components/CashHeader';
import { CashSummary } from './components/CashSummary';
import { CashFilters } from './components/CashFilters';
import { ReceiptsSection } from './components/ReceiptsSection';
import { ExpensesSection } from './components/ExpensesSection';

const VIEW_CLASS =
  'cash-view hidden! [&.active]:block! print:[&&&]:hidden! print:[body.is-printing-kotiyan_&&&]:hidden! print:[body.is-printing-kotiyan-summary_&&&]:hidden! print:[body.is-printing-chalan_&&&&]:hidden! print:[body.is-printing-pos-memo_&&&&&]:hidden!';

export function CashView() {
  // The view stays empty until the app shell renders it for the first time (client only).
  const version = useViewVersion('cash');
  return (
    <div className={VIEW_CLASS} id="view-cash">
      {version > 0 && <CashScreen />}
    </div>
  );
}

function CashScreen() {
  return (
    <div className="mx-auto max-w-[1400px] pb-10">
      <CashHeader />
      <CashSummary />
      <CashFilters />
      <div className="grid items-start gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <ReceiptsSection />
        <ExpensesSection />
      </div>
    </div>
  );
}

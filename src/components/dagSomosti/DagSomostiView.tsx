'use client';

import { useViewVersion } from '@/src/lib/viewStore';
import { DagHeader } from './components/DagHeader';
import { DagDateFilter } from './components/DagDateFilter';
import { DagStats } from './components/DagStats';
import { DagSearchFilters } from './components/DagSearchFilters';
import { DagWholesalerList } from './components/DagWholesalerList';

const VIEW_CLASS =
  'dag-somosti-view hidden! [&.active]:block! print:[&&&]:hidden! print:[body.is-printing-kotiyan_&&&]:hidden! print:[body.is-printing-kotiyan-summary_&&&]:hidden! print:[body.is-printing-chalan_&&&&]:hidden! print:[body.is-printing-pos-memo_&&&&&]:hidden!';

export function DagSomostiView() {
  // The view stays empty until the app shell renders it for the first time (client only).
  const version = useViewVersion('dag_somosti');
  return (
    <div className={VIEW_CLASS} id="view-dag-somosti">
      {version > 0 && (
        <div className="no-print mb-6 rounded-lg border border-slate-300 bg-white p-[22px] shadow-sm print:hidden!">
          <DagHeader />
          <DagDateFilter />
          <DagStats />
          <DagSearchFilters />
          <DagWholesalerList />
        </div>
      )}
    </div>
  );
}

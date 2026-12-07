'use client';

import { useViewVersion } from '@/src/lib/viewStore';
import { BakiHeader } from './components/BakiHeader';
import { BakiSummary } from './components/BakiSummary';
import { BakiFilters } from './components/BakiFilters';
import { WholesalerList } from './components/WholesalerList';
import { SelectedWholesalerPanel } from './components/SelectedWholesalerPanel';

const VIEW_CLASS =
  'baki-view hidden! [&.active]:block! print:[&&&]:hidden! print:[body.is-printing-kotiyan_&&&]:hidden! print:[body.is-printing-kotiyan-summary_&&&]:hidden! print:[body.is-printing-chalan_&&&&]:hidden! print:[body.is-printing-pos-memo_&&&&&]:hidden!';

export function BakiView() {
  // The view stays empty until the app shell renders it for the first time (client only).
  const version = useViewVersion('baki');
  return (
    <div className={VIEW_CLASS} id="view-baki">
      {version > 0 && (
        <>
          <BakiHeader />
          <BakiSummary />
          <BakiFilters />
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(320px,1fr)_minmax(380px,1.45fr)]">
            <WholesalerList />
            <SelectedWholesalerPanel />
          </div>
        </>
      )}
    </div>
  );
}

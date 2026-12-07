'use client';

import { useViewVersion } from '@/src/lib/viewStore';
import { KachiList } from './components/KachiList';
import { TokaDaySections } from './components/TokaDaySections';
import { TokaFilterBar } from './components/TokaFilterBar';
import { TokaHeader } from './components/TokaHeader';

const VIEW_CLASS =
  'toka-view active hidden! [&.active]:block! print:[&&&]:hidden! print:[body.is-printing-kotiyan_&&&]:hidden! print:[body.is-printing-kotiyan-summary_&&&]:hidden! print:[body.is-printing-chalan_&&&&]:hidden! print:[body.is-printing-pos-memo_&&&&&]:hidden!';

export function TokaView() {
  // The kachi list stays empty until the app shell renders it for the first time (client only).
  const version = useViewVersion('toka');
  return (
    <div className={VIEW_CLASS} id="view-toka">
      <TokaHeader />
      <TokaFilterBar />
      <main className="kachi-list mb-6 grid grid-cols-1 items-start gap-4 md:grid-cols-2" id="kachi-list">
        {version > 0 && <KachiList />}
      </main>
      <TokaDaySections />
    </div>
  );
}

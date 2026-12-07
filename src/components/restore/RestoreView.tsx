'use client';

import { Lock } from 'lucide-react';
import { useViewVersion } from '@/src/lib/viewStore';
import { useRestoreData } from './data/useRestoreData';
import { RestoreHeader } from './components/RestoreHeader';
import { RestoreFilters } from './components/RestoreFilters';
import { RestoreItemsSection } from './components/RestoreItemsSection';
import { BackupPanel } from './components/BackupPanel';

const VIEW_CLASS =
  'restore-view hidden! [&.active]:block! print:[&&&]:hidden! print:[body.is-printing-kotiyan_&&&]:hidden! print:[body.is-printing-kotiyan-summary_&&&]:hidden! print:[body.is-printing-chalan_&&&&]:hidden! print:[body.is-printing-pos-memo_&&&&&]:hidden!';

export function RestoreView() {
  // Stays empty until the app shell renders it for the first time (client only).
  const version = useViewVersion('restore');
  return (
    <div className={VIEW_CLASS} id="view-restore">
      {version > 0 && <RestoreScreen />}
    </div>
  );
}

function RestoreScreen() {
  const { isAdmin } = useRestoreData();
  if (!isAdmin) {
    return (
      <div className="my-5 rounded-lg border-[1.5px] border-red-200 bg-white px-5 py-8 text-center">
        <Lock className="mx-auto mb-2.5 size-9 text-red-800" aria-hidden />
        <div className="mb-1.5 text-lg font-extrabold text-red-800">অননুমোদিত অ্যাক্সেস</div>
        <div className="text-sm text-slate-500">
          &quot;Restore / মুছে ফেলা হিসাব&quot; অংশটি শুধুমাত্র সুপার অ্যাডমিন অ্যাক্সেস এবং পরিচালনা করতে পারেন।
        </div>
      </div>
    );
  }
  return (
    <>
      <RestoreHeader />
      <RestoreFilters />
      <RestoreItemsSection />
      <BackupPanel />
    </>
  );
}

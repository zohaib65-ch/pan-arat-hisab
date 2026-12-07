'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/src/lib/utils';
import { Button } from '../../ui/button';
import { exitArotInspectionToConsole, toggleSuperAdminEditMode } from '../superAdminManager';
import { useInspectionBanner } from '../data/useSuperAdminData';

/** Renders into the #super-admin-inspection-banner host in AppHeader (visibility/colors set by renderInspectionBanner). */
export function InspectionBanner() {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- host element only exists after mount
    setHost(document.getElementById('super-admin-inspection-banner'));
  }, []);
  const { visible, arotLabel, readOnly } = useInspectionBanner();
  if (!host || !visible) return null;
  return createPortal(
    <>
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <strong className="text-sm text-green-900">সুপার অ্যাডমিন নিরীক্ষণ:</strong>
        <span className="min-w-0 break-words text-sm font-bold">{arotLabel}</span>
        <span className="text-slate-500 max-sm:hidden">·</span>
        <span className={cn('text-[13.5px] font-extrabold', readOnly ? 'text-slate-800' : 'text-amber-700')}>
          {readOnly ? 'শুধুমাত্র দেখার অনুমতি (Read-Only)' : 'অনুমোদিত সম্পাদনা মোড (Authorized Edit)'}
        </span>
      </div>
      <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
        <Button
          size="sm"
          variant="outline"
          className={cn('h-auto min-h-8 whitespace-normal py-1.5 font-bold', readOnly ? 'border-amber-600 text-amber-700' : 'border-green-600 text-green-800')}
          onClick={() => void toggleSuperAdminEditMode(!readOnly)}
        >
          {readOnly ? 'অনুমোদিত সম্পাদনা চালু করুন' : 'রিড-অনলি মোডে ফিরুন'}
        </Button>
        <Button size="sm" className="h-auto min-h-8 whitespace-normal bg-slate-900 py-1.5 font-bold hover:bg-slate-800" onClick={() => void exitArotInspectionToConsole()}>
          সুপার অ্যাডমিন কনসোলে ফিরুন
        </Button>
      </div>
    </>,
    host
  );
}

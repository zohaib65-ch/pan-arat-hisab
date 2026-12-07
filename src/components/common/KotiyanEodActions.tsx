'use client';

import { BookOpen, CircleCheck, Lock } from 'lucide-react';
import { useViewVersion } from '@/src/lib/viewStore';
import { callGlobal } from '../../lib/globalActions';
import { Button } from '../ui/button';
import { getKotiyanEodState } from './navigation';

const LABELS = { view: 'নিজস্ব খতিয়ান দেখুন ও প্রিন্ট', finalized: 'খতিয়ান দেখুন ও প্রিন্ট', prepare: 'খতিয়ান প্রস্তুত ও ফাইনাল করুন' } as const;

/** End-of-day kotiyan button on the toka screen (content depends on permissions + finalized state). */
export function KotiyanEodActions() {
  useViewVersion('kotiyan-eod');
  const state = getKotiyanEodState();
  if (!state) return null;
  if (state === 'restricted') {
    return (
      <div className="flex min-h-10.5 items-center justify-center gap-1.5 rounded-md border border-dashed border-slate-300 bg-slate-100 px-3 py-2 text-center text-[12.5px] text-slate-400">
        <Lock className="size-4" aria-hidden /> খতিয়ান শুধুমাত্র অনুমোদিত অ্যাডমিন / অনুমতিপ্রাপ্ত ব্যবহারকারী অ্যাক্সেস করতে পারবেন
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {state === 'finalized' && (
        <span className="inline-flex items-center gap-1 rounded-sm bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold text-slate-700">
          <CircleCheck className="size-3.5" aria-hidden /> চূড়ান্ত খতিয়ান সম্পন্ন
        </span>
      )}
      <Button className="min-h-11 w-full bg-slate-900 text-[15px] font-bold hover:bg-slate-700" onClick={() => callGlobal('openKotiyanView')}>
        <BookOpen className="size-4" aria-hidden /> {LABELS[state]}
      </Button>
    </div>
  );
}

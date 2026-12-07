import { Info, ShieldCheck } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { toBengaliNumber } from '../../../utils/bengali';
import { useAdminDashboardData } from '../data/useDashboardData';

/** Storage / sync architecture status bar. */
export function SystemHealthPanel() {
  const vm = useAdminDashboardData();
  const pending = vm.pendingSyncCount > 0;
  const cards = [
    {
      title: '১. লোকাল ডেটাবেস',
      badge: 'শতভাগ সক্রিয়',
      heading: 'IndexedDB + LocalStorage',
      body: 'প্রতিটি ক্লিকে Instant Auto-Save ও পেজ রিলোডে ডেটা অক্ষত।',
      box: 'border-green-300 bg-green-50',
      titleClass: 'text-green-800',
      badgeClass: 'bg-green-100 text-green-700',
      headingClass: 'text-green-900',
      bodyClass: 'text-slate-600',
    },
    {
      title: '২. সিঙ্ক কিউ (Sync Queue)',
      badge: `${toBengaliNumber(vm.pendingSyncCount)} অপেক্ষমাণ`,
      heading: 'Idempotent Queue সক্রিয়',
      body: 'ডুপ্লিকেট প্রতিরোধে প্রতিটি এন্ট্রির আলাদা Idempotency Key আছে।',
      box: 'border-slate-300 bg-slate-50',
      titleClass: 'text-slate-600',
      badgeClass: pending ? 'bg-amber-100 text-amber-800' : 'bg-sky-100 text-sky-700',
      headingClass: 'text-slate-900',
      bodyClass: 'text-slate-500',
    },
    {
      title: '৩. ক্লাউড ব্যাকএন্ড',
      badge: 'API অপেক্ষমাণ',
      heading: 'অফলাইন-ফার্স্ট প্রস্তুত',
      body: 'একাধিক ডিভাইসে লাইভ ক্লাউড সিঙ্কের জন্য সেন্ট্রাল সার্ভার API প্রয়োজন।',
      box: 'border-amber-200 bg-amber-50',
      titleClass: 'text-amber-800',
      badgeClass: 'bg-amber-100 text-amber-700',
      headingClass: 'text-amber-800',
      bodyClass: 'text-amber-900',
    },
  ];
  return (
    <div className="mb-5 rounded-lg border-[1.5px] border-slate-300 bg-white px-[18px] py-3.5 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 pb-2.5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-[18px] text-green-700" aria-hidden="true" />
          <strong className="text-[14.5px] text-slate-900">সিস্টেম স্টোরেজ ও সিঙ্ক আর্কিটেকচার স্থিতি</strong>
        </div>
        <div className="text-xs text-slate-500">
          আজকের তারিখ: <strong>{vm.todayDate}</strong> | বর্তমান সময়: <strong>{vm.nowTime}</strong>
        </div>
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-3">
        {cards.map((c) => (
          <div key={c.title} className={cn('rounded-md border-[1.5px] px-3.5 py-2.5', c.box)}>
            <div className="flex items-center justify-between">
              <span className={cn('text-xs font-bold', c.titleClass)}>{c.title}</span>
              <span className={cn('rounded-full px-2 py-px text-[11px] font-extrabold', c.badgeClass)}>{c.badge}</span>
            </div>
            <div className={cn('mt-1 text-[13.5px] font-extrabold', c.headingClass)}>{c.heading}</div>
            <div className={cn('mt-0.5 text-[11.5px]', c.bodyClass)}>{c.body}</div>
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center gap-2 rounded-md border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-800">
        <Info className="size-4 shrink-0" aria-hidden="true" />
        <span>
          <strong>স্বচ্ছ তথ্য:</strong> বর্তমান ডিভাইসে সমস্ত কাচি ও টোকা ডেটা IndexedDB-তে নিরাপদে সংরক্ষিত হচ্ছে। সেন্ট্রাল ক্লাউড সার্ভার ব্যাকএন্ড ছাড়া কোনো মিথ্যা লাইভ সিঙ্ক প্রদর্শন করা হয় না; সিঙ্ক কিউ সব এন্ট্রি সংগ্রহ করে রাখছে।
        </span>
      </div>
    </div>
  );
}

'use client';

import { cn } from '@/src/lib/utils';
import { Card } from '../../ui/card';
import { toBengaliNumber } from '../../../utils/bengali';
import { useSuperAdminData } from '../data/useSuperAdminData';

export function PlatformStats() {
  const { stats } = useSuperAdminData();
  const cards = [
    { label: 'মোট নিবন্ধিত আড়ত', value: stats.totalArots, labelClass: 'text-slate-500', valueClass: 'text-slate-900' },
    { label: 'সক্রিয় (Active) আড়ত', value: stats.activeArots, labelClass: 'text-green-800', valueClass: 'text-green-600' },
    { label: 'নিষ্ক্রিয় (Inactive) আড়ত', value: stats.inactiveArots, labelClass: 'text-red-800', valueClass: 'text-red-600' },
    { label: 'সর্বমোট ব্যবহারকারী', value: stats.totalUsers, labelClass: 'text-slate-600', valueClass: 'text-slate-900' },
  ];
  return (
    <div className="mb-4.5 grid grid-cols-[repeat(auto-fit,minmax(210px,1fr))] gap-3">
      {cards.map((c) => (
        <Card key={c.label} className="px-4.5 py-4">
          <div className={cn('text-[12.5px] font-bold', c.labelClass)}>{c.label}</div>
          <div className={cn('mt-1 text-[26px] font-extrabold tabular-nums', c.valueClass)}>{toBengaliNumber(c.value)}</div>
        </Card>
      ))}
    </div>
  );
}

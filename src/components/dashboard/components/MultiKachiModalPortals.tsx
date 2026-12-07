'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ClipboardList } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { toBengaliNumber } from '../../../utils/bengali';
import { DataTable } from '../../ui/data-table';
import { useMultiKachiModalData } from '../data/useDashboardData';
import { MULTI_KACHI_COLUMNS } from '../data/multiKachiColumns';
import { taka } from '../data/format';

type Slots = { banner: HTMLElement; list: HTMLElement; calc: HTMLElement };

/**
 * The confirm-multi-kachi-kotiyan modal shell lives in KotiyanModals (another module); its three dynamic
 * areas are filled from here via portals instead of innerHTML.
 */
export function MultiKachiModalPortals() {
  const data = useMultiKachiModalData();
  const [slots, setSlots] = useState<Slots | null>(null);

  useEffect(() => {
    if (!data || slots) return;
    const banner = document.getElementById('multi-kachi-modal-summary-banner');
    const list = document.getElementById('multi-kachi-modal-kachi-list');
    const calc = document.getElementById('multi-kachi-modal-calc-box');
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time lookup of externally rendered containers
    if (banner && list && calc) setSlots({ banner, list, calc });
  }, [data, slots]);

  if (!data || !slots) return null;
  const stats = [
    { label: 'নির্বাচিত কাঁচি', value: `${toBengaliNumber(data.count)} টি`, className: 'text-slate-900' },
    { label: 'মোট এন্ট্রি', value: `${toBengaliNumber(data.totalRows)} টি`, className: 'text-slate-900' },
    { label: 'সম্মিলিত বীড়া', value: toBengaliNumber(data.totalBira), className: 'text-amber-700' },
    { label: 'মোট বিক্রয় টাকা', value: taka(data.totalTaka), className: 'text-green-700' },
  ];

  return (
    <>
      {createPortal(
        <div className="flex items-center gap-2.5">
          <ClipboardList className="size-[26px] shrink-0 text-green-800" aria-hidden="true" />
          <div>
            <div className="text-[15px] font-extrabold text-green-900">
              {data.isSingle ? `কাঁচি "${data.firstKachiName}"-এর খতিয়ান তৈরি করা হবে` : `${toBengaliNumber(data.count)}টি নির্দিষ্ট কাঁচির হিসাব একত্র করে সম্মিলিত খতিয়ান প্রস্তুত হবে`}
            </div>
            <div className="mt-0.5 text-[12.5px] text-green-800">
              {data.isSingle ? 'শুধুমাত্র এই কাঁচির টোকা হিসাব খতিয়ানে প্রস্তুত হবে।' : 'শুধুমাত্র নির্বাচিত এই কাঁচিগুলোর টোকা হিসাব যুক্ত হবে, অনির্বাচিত কোনো কাঁচির হিসাব আসবে না।'}
            </div>
          </div>
        </div>,
        slots.banner
      )}
      {createPortal(
        <div className="text-[12.5px]">
          <DataTable columns={MULTI_KACHI_COLUMNS} data={data.rows} getRowKey={(k) => k.id} emptyText="" headerClassName="bg-slate-50" />
        </div>,
        slots.list
      )}
      {createPortal(
        <div className="grid grid-cols-4 gap-2.5 text-center">
          {stats.map((s) => (
            <div key={s.label} className="rounded-md border border-slate-200 bg-white px-2 py-1.5">
              <div className="text-[11px] font-bold text-slate-500">{s.label}</div>
              <div className={cn('mt-0.5 text-base font-extrabold', s.className)}>{s.value}</div>
            </div>
          ))}
        </div>,
        slots.calc
      )}
    </>
  );
}

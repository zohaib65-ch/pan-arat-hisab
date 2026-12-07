'use client';

import { CalendarDays, Inbox, Plus } from 'lucide-react';
import { Button } from '../../ui/button';
import { openManualDueModal } from '../bakiManager';
import { openLegacyImportModal } from '../legacyImportManager';
import { useBakiData } from '../data/useBakiData';

export function BakiHeader() {
  const { arotBannerLine, formattedToday } = useBakiData();
  return (
    <header className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-extrabold text-slate-900">
          <span>বাকি হিসাব</span>
          <span className="rounded-md border border-green-300 bg-green-50 px-2 py-0.5 text-[13px] font-bold text-green-800">খতিয়ান ও বাকি সমন্বয়</span>
        </h2>
        <div className="mt-0.5 text-[13px] font-bold text-green-700">{arotBannerLine}</div>
        <p className="mt-0.5 text-[13px] text-slate-500">পাইকারদের দৈনিক খতিয়ানের বাকি, নগদ আদায় ও চলতি জের বিবরণী</p>
      </div>
      <div className="flex flex-wrap items-center gap-2.5 print:hidden">
        <div className="inline-flex items-center gap-1.5 rounded-md border-[1.5px] border-green-300 bg-green-50 px-3 py-1.5 text-[13.5px] font-bold text-green-900">
          <CalendarDays className="size-4" aria-hidden /> {formattedToday}
        </div>
        <Button
          variant="outline"
          className="border-[1.5px] border-emerald-300 bg-emerald-50 font-bold text-emerald-700 hover:bg-emerald-100"
          onClick={() => openLegacyImportModal()}
          title="amararot.com থেকে কপি করা বাকি বা জমা হিসাব পেস্ট করে এক ক্লিকে ইমপোর্ট করুন"
        >
          <Inbox className="size-4" aria-hidden /> পুরোনো বাকি/জমা ইমপোর্ট (Copy-Paste)
        </Button>
        <Button className="font-bold" onClick={() => openManualDueModal()}>
          <Plus className="size-4" aria-hidden /> নতুন ম্যানুয়াল বাকি
        </Button>
      </div>
    </header>
  );
}

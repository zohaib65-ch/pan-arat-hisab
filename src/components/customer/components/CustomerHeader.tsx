'use client';

import { Inbox, Plus } from 'lucide-react';
import { callGlobal } from '../../../lib/globalActions';
import { storageService } from '../../../services/storage/storageService';
import { Button } from '../../ui/button';
import { openAddCustomerModal } from '../customerManager';

export function CustomerHeader() {
  const bannerLine = storageService.getFormattedArotBannerLine();
  return (
    <header className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
      <div>
        <h2 className="m-0 text-[20px] font-extrabold text-slate-900">পাইকারের লিস্ট</h2>
        {bannerLine && <div className="mt-1 text-[13px] font-bold text-green-700">{bannerLine}</div>}
        <p className="m-0 mt-0.5 text-[13px] text-slate-500">পাইকারদের কোড, নাম, মোবাইল ও লেনদেন বিবরণী</p>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <Button variant="outline" className="border-green-300 bg-green-50 text-green-800 hover:bg-green-100" onClick={() => callGlobal('openCustomerImportModal')}>
          <Inbox className="size-4" aria-hidden /> পাইকার Import
        </Button>
        <Button onClick={() => openAddCustomerModal()}>
          <Plus className="size-4" aria-hidden /> নতুন পাইকার যোগ
        </Button>
      </div>
    </header>
  );
}

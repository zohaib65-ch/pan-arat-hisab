'use client';

import { RotateCcw } from 'lucide-react';
import { toBengaliNumber } from '../../../utils/bengali';
import { useRestoreData } from '../data/useRestoreData';

export function RestoreHeader() {
  const { total } = useRestoreData();
  return (
    <header className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-extrabold text-green-900">
          <RotateCcw className="size-5" aria-hidden /> Restore / মুছে ফেলা হিসাব
        </h2>
        <p className="mt-0.5 text-[13px] text-slate-500">
          মুছে ফেলা টোকা সারি, কাঁচি, ক্যাশ জমা, ক্যাশ খরচ এবং বাকি রেকর্ডসমূহ নিরাপদে পুনরুদ্ধার বা স্থায়ীভাবে মুছে ফেলুন
        </p>
      </div>
      <span className="rounded-md border border-red-300 bg-red-100 px-3 py-1 text-[12.5px] font-bold text-red-800">
        মোট মুছে ফেলা এন্ট্রি: {toBengaliNumber(total)} টি
      </span>
    </header>
  );
}

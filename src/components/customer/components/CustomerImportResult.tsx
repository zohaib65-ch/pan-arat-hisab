'use client';

import { CircleCheck, CircleX, PartyPopper, RefreshCw, TriangleAlert, type LucideIcon } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { useViewVersion } from '@/src/lib/viewStore';
import { toBengaliNumber } from '../../../utils/bengali';
import { getCustomerImportResultStats } from '../customerImportManager';

export function CustomerImportResult() {
  useViewVersion('customer-import-result');
  const stats = getCustomerImportResultStats();
  if (!stats) return <div id="cust-import-result-modal-body" className="p-5" />;
  const lines: { show: boolean; label: string; value: string; className: string; Icon?: LucideIcon; strong?: string }[] = [
    { show: true, label: 'মোট প্রক্রিয়াকৃত রেকর্ড:', value: `${toBengaliNumber(stats.total)} টি`, className: 'text-slate-600', strong: 'text-slate-900' },
    { show: true, label: 'সফলভাবে নতুন সংযোজিত:', value: `${toBengaliNumber(stats.imported)} জন`, className: 'font-bold text-green-800', Icon: CircleCheck, strong: 'text-[15px] font-extrabold text-green-700' },
    { show: stats.updated > 0, label: 'তথ্য আপডেট করা হয়েছে:', value: `${toBengaliNumber(stats.updated)} জন`, className: 'text-blue-700', Icon: RefreshCw },
    { show: true, label: 'পূর্বেই বিদ্যমান (অপরিবর্তিত রাখা):', value: `${toBengaliNumber(stats.skippedExisting)} জন`, className: 'text-slate-600' },
    { show: stats.duplicatesInFile > 0, label: 'ফাইলে ডুপ্লিকেট বাদ:', value: `${toBengaliNumber(stats.duplicatesInFile)} টি`, className: 'text-amber-700', Icon: TriangleAlert },
    { show: stats.invalid > 0, label: 'ত্রুটিপূর্ণ / নামহীন বাদ:', value: `${toBengaliNumber(stats.invalid)} টি`, className: 'text-red-700', Icon: CircleX },
  ];
  return (
    <div id="cust-import-result-modal-body" className="p-5">
      <div className="mb-4 text-center">
        <PartyPopper className="mx-auto mb-1.5 size-9 text-green-700" aria-hidden />
        <h3 className="mb-1 text-lg font-extrabold text-green-700">পাইকার ইমপোর্ট সফল হয়েছে!</h3>
        <p className="text-[13px] text-slate-500">সকল নতুন পাইকার অবিলম্বে দৈনিক টোকা কোড সার্চ ও তালিকায় অন্তর্ভুক্ত হয়েছে।</p>
      </div>
      <div className="flex flex-col gap-2 rounded-lg border-[1.5px] border-slate-200 bg-slate-50 px-4 py-3.5">
        {lines
          .filter((l) => l.show)
          .map(({ label, value, className, Icon, strong }) => (
            <div key={label} className="flex justify-between border-b border-slate-200 pb-1.5 text-[13.5px] last:border-b-0 last:pb-0">
              <span className={cn('inline-flex items-center gap-1', className)}>
                {Icon && <Icon className="size-4" aria-hidden />} {label}
              </span>
              <strong className={strong ?? className}>{value}</strong>
            </div>
          ))}
      </div>
    </div>
  );
}

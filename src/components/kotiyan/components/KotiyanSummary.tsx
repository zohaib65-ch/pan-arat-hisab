'use client';

import { Check } from 'lucide-react';
import { useKotiyanData } from '../data/useKotiyanData';

/** Grand total bar + "finalized" banner at the bottom of the ledger card. */
export function KotiyanSummary() {
  const { grandTotalText, finalizedBannerText } = useKotiyanData();
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="text-sm font-bold text-slate-900 sm:text-base">সর্বমোট আদায়যোগ্য:</span>
          <strong id="kotiyan-grand-total-display" className="text-lg font-bold text-emerald-600 sm:text-[22px] sm:font-extrabold">
            {grandTotalText}
          </strong>
        </div>
      </div>

      {finalizedBannerText && (
        <div id="kotiyan-finalized-banner" className="mt-5 rounded-lg border border-green-300 bg-green-50 p-4 text-green-800 print:hidden">
          <div className="flex items-center gap-2.5">
            <Check className="size-6" aria-hidden />
            <div>
              <strong className="text-sm sm:text-[15px]">দৈনিক খতিয়ান চূড়ান্ত হয়েছে!</strong>
              <p className="mt-0.5 text-xs text-green-700 sm:text-[13px]">{finalizedBannerText}</p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

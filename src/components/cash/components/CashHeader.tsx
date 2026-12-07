'use client';

import { Banknote } from 'lucide-react';
import { Button } from '../../ui/button';
import { handleTransferAllCashReceiptsToDue, openAddCashExpenseModal, openAddCashReceiptModal } from '../cashKhataManager';
import { useCashData } from '../data/useCashData';

export function CashHeader() {
  const { bannerLine } = useCashData();
  return (
    <header className="mb-4 flex flex-col gap-3 rounded-lg border-[1.5px] border-green-300 bg-white px-5 py-3.5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-2">
        <Banknote className="size-6 text-green-800" aria-hidden />
        <div>
          <h2 className="m-0 text-[22px] font-extrabold text-green-900">ক্যাশ খাতা (দৈনিক নগদ লেনদেন)</h2>
          <div className="mt-0.5 text-[13px] font-bold text-green-700">{bannerLine}</div>
          <p className="m-0 mt-0.5 text-[13px] font-semibold text-slate-600">
            পাইকারের নগদ জমা আদায় ও আড়তের অভ্যন্তরীণ খরচের সম্পূর্ণ হিসাব খাতা
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2.5 print:hidden">
        <Button variant="outline" className="border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100" onClick={() => openAddCashExpenseModal()}>
          - নতুন খরচ যোগ করুন
        </Button>
        <Button variant="outline" className="border-green-300 bg-green-50 text-green-800 hover:bg-green-100" onClick={() => openAddCashReceiptModal()}>
          + নতুন জমা এন্ট্রি
        </Button>
        <Button
          id="btn-transfer-cash-to-due"
          className="px-[18px] font-extrabold shadow-md"
          onClick={() => handleTransferAllCashReceiptsToDue()}
          title="নির্বাচিত তারিখের সকল আদায়কৃত নগদ জমা পাইকারদের বাকি লেজারে পাঠান"
        >
          সব জমা বাকি হিসাবে পাঠান
        </Button>
      </div>
    </header>
  );
}

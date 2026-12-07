'use client';

import { useState } from 'react';
import { Check, Hourglass } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import {
  handleReopenKotiyanPosting,
  handleTransferAllKotiyanToDue,
  openConfirmKotiyanModal,
  openCorrectKotiyanDateModal,
  type KotiyanTransferModel,
} from '../kotiyanManager';
import { STATUS_BADGE_STYLES } from '../data/config';
import { useKotiyanData } from '../data/useKotiyanData';

const SUCCESS_PILL = 'inline-flex items-center gap-1 rounded-md border border-green-300 bg-green-50 px-3 py-1.5 text-[13px] font-bold text-green-800';
const NOTICE = 'flex min-h-10 items-center justify-center rounded-md border border-dashed border-slate-300 bg-slate-100 px-3 py-2 text-center text-[12.5px] text-slate-400';

export function KotiyanLedgerHeader() {
  const vm = useKotiyanData();
  return (
    <div className="mb-4 flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <div className="mb-1 flex flex-wrap items-center gap-2 print:hidden">
          <span
            id="kotiyan-role-indicator"
            className={cn(
              'rounded-sm border px-1.5 py-0.5 text-[11px] font-bold',
              vm.roleIsAdmin ? 'border-amber-200 bg-amber-100 text-amber-800' : 'border-sky-200 bg-sky-100 text-sky-700'
            )}
          >
            {vm.roleLabel}
          </span>
          <span className="rounded-sm border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11.5px] font-bold text-sky-700">
            একত্রিত লেজার
          </span>
          <span
            id="kotiyan-status-tag"
            className={cn('rounded-sm border px-1.5 py-0.5 text-[11px] font-bold', STATUS_BADGE_STYLES[vm.statusKind])}
          >
            {vm.statusTagText}
          </span>
        </div>
        <div
          id="kotiyan-arot-banner"
          className={cn('mt-1 text-xs font-semibold text-green-700 sm:text-[13.5px] sm:font-bold print:hidden', !vm.bannerLine && 'hidden')}
        >
          {vm.bannerLine}
        </div>
        <h2 className="mt-0.5 text-[22px] font-bold text-slate-900">দৈনিক খতিয়ান (একত্রিত লেজার)</h2>
        <div id="kotiyan-date-header" className="mt-1 text-xs font-semibold text-slate-600 sm:text-[14.5px]">
          তারিখ: {vm.formattedDate} • <span className="font-bold text-green-700">{vm.dateHeaderHighlight}</span>
        </div>
      </div>
      <div id="kotiyan-header-action-wrap" className="text-right print:hidden">
        <HeaderActions />
      </div>
    </div>
  );
}

function HeaderActions() {
  const { headerActionMode: mode, transfer } = useKotiyanData();
  const showTransfer = mode !== 'staff';
  return (
    <div className="flex flex-wrap items-center justify-end gap-2.5">
      {showTransfer && transfer && <TransferControls transfer={transfer} />}
      {mode === 'finalized' && (
        <span className={SUCCESS_PILL}>
          <Check className="size-4" aria-hidden /> Official খতিয়ান চূড়ান্ত করা হয়েছে
        </span>
      )}
      {mode === 'partial' && (
        <>
          <span className={SUCCESS_PILL}>
            <Check className="size-4" aria-hidden /> আংশিক চূড়ান্ত
          </span>
          <Button className="bg-slate-900 font-bold shadow-md hover:bg-slate-800" onClick={() => openConfirmKotiyanModal()}>
            নতুন কাঁচি Official খতিয়ানে যোগ করুন
          </Button>
        </>
      )}
      {mode === 'draft' && (
        <Button size="lg" className="bg-slate-900 text-[14.5px] font-bold shadow-md hover:bg-slate-800" onClick={() => openConfirmKotiyanModal()}>
          খতিয়ান ফাইনাল করুন
        </Button>
      )}
      {mode === 'staff' && <div className={NOTICE}>নিজস্ব টোকা খতিয়ান (শুধুমাত্র দেখুন ও প্রিন্ট)</div>}
      {mode === 'restricted' && <div className={NOTICE}>শুধুমাত্র অনুমোদিত অ্যাডমিন খতিয়ান ফাইনাল করতে পারবেন</div>}
    </div>
  );
}

function TransferControls({ transfer }: { transfer: KotiyanTransferModel }) {
  if (transfer.kind === 'posted') {
    return (
      <div className="inline-flex flex-wrap items-center gap-2">
        <Button
          id="btn-transfer-kotiyan-all"
          variant="outline"
          disabled
          aria-disabled="true"
          data-posting-status="posted"
          className="gap-1.5 border-[1.5px] border-green-300 bg-green-50 text-[13px] font-extrabold text-green-800 disabled:opacity-90"
          title={transfer.title}
        >
          <Check className="size-4" aria-hidden /> বাকি এন্ট্রি সম্পন্ন (পুনরায় পাঠানো যাবে না)
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="border-green-300 font-bold text-green-800"
          onClick={() => openCorrectKotiyanDateModal()}
          title="খতিয়ান থেকে বাকি এন্ট্রির হিসাবের তারিখ পরিবর্তন করুন"
        >
          তারিখ সংশোধন
        </Button>
        {transfer.reopenPostingId && (
          <Button
            id="btn-reopen-kotiyan-posting"
            variant="outline"
            size="sm"
            className="border-red-300 bg-red-50 font-bold text-red-800 hover:bg-red-100"
            onClick={() => handleReopenKotiyanPosting(transfer.reopenPostingId!)}
            title="ভুল হিসাব হলে অ্যাডমিন অনুমোদনে পূর্বের এন্ট্রি বাতিল করে পুনরায় সংশোধন করুন"
          >
            সংশোধন / পুনঃপাঠান
          </Button>
        )}
      </div>
    );
  }
  // Remount when the scope date changes so the date field resets to the new default.
  return <PendingTransfer key={transfer.defaultDate} defaultDate={transfer.defaultDate} busy={transfer.busy} />;
}

function PendingTransfer({ defaultDate, busy }: { defaultDate: string; busy: boolean }) {
  const [date, setDate] = useState(defaultDate);
  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      <div className="inline-flex items-center gap-1.5 rounded-md border-[1.5px] border-green-300 bg-white px-2 py-0.5">
        <label htmlFor="kotiyan-transfer-date-input" className="text-xs font-bold text-green-800">
          হিসাবের তারিখ:
        </label>
        <Input
          id="kotiyan-transfer-date-input"
          className="h-7 w-[140px] px-1.5 text-[13px] font-bold"
          value={date}
          onChange={(e) => setDate(e.currentTarget.value)}
          placeholder="তারিখ"
          title="বাকি হিসাবে যে তারিখ সংরক্ষণ করা হবে"
        />
      </div>
      <Button
        id="btn-transfer-kotiyan-all"
        className="gap-1.5 font-extrabold shadow-md"
        disabled={busy}
        aria-disabled={busy || undefined}
        onClick={() => handleTransferAllKotiyanToDue(date)}
        title="সকল পাইকারের খতিয়ান মোট টাকা এক ক্লিকে বাকি হিসাবে এন্ট্রি করুন"
      >
        {busy ? (
          <>
            <Hourglass className="size-4" aria-hidden /> বাকি হিসাবে পাঠানো হচ্ছে...
          </>
        ) : (
          'বাকি হিসাবে এন্ট্রি করুন'
        )}
      </Button>
    </div>
  );
}

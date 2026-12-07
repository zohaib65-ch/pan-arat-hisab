'use client';

import { Inbox } from 'lucide-react';
import { Button } from '../../ui/button';
import { DataTable } from '../../ui/data-table';
import { LoadMore } from '../../common/table/LoadMore';
import { toBengaliNumber } from '../../../utils/bengali';
import { loadMoreCashReceipts, openAddCashReceiptModal } from '../cashKhataManager';
import { RECEIPT_COLUMNS } from '../data/receiptColumns';
import { taka } from '../data/format';
import type { ReactNode } from 'react';
import { cn } from '@/src/lib/utils';
import { useCashData } from '../data/useCashData';

export function ReceiptsSection() {
  const data = useCashData();
  return (
  <section className="rounded-lg border-[1.5px] border-green-300 bg-white px-[18px] py-4 shadow-sm">
    <div className="mb-3 flex items-center justify-between border-b-[1.5px] border-green-100 pb-2">
      <SectionTitle icon={<Inbox className="size-[18px] text-green-800" aria-hidden />} title="পার্ট ক: পাইকারের জমা (নগদ আদায়)" titleClass="text-green-900" subtitle="পাইকারদের থেকে নগদ গ্রহণকৃত টাকার হিসাব" />
      <Button size="sm" variant="outline" className="border-green-300 bg-green-50 text-green-800 print:hidden" onClick={() => openAddCashReceiptModal()}>
        + নতুন জমা
      </Button>
    </div>

    <DataTable
      columns={RECEIPT_COLUMNS}
      data={data.visibleReceipts}
      getRowKey={(r) => r.id}
      emptyText="এই তারিখে কোনো পাইকারের জমা এন্ট্রি পাওয়া যায়নি"
      headerClassName="bg-green-50"
      wrapperClassName="max-h-[520px] overflow-y-auto"
    />
    {data.remainingReceipts > 0 && (
      <LoadMore className="border-green-300 bg-green-50 text-green-800" onClick={() => loadMoreCashReceipts()}>
        আরও {toBengaliNumber(data.remainingReceipts)}টি জমা দেখুন ({toBengaliNumber(data.visibleReceipts.length)}/{toBengaliNumber(data.filteredReceipts.length)})
      </LoadMore>
    )}

    <div className="mt-2.5 flex items-center justify-between border-t-[1.5px] border-green-100 pt-2">
      <span className="text-[13px] font-bold text-green-800">
        মোট আদায়: <strong>{taka(data.totalReceived)}</strong>
      </span>
      {data.eligibleTransferCount > 0 ? (
        <span className="rounded bg-green-100 px-2 py-0.5 text-xs font-bold text-green-700">
          {toBengaliNumber(data.eligibleTransferCount)} টি জমা বাকি লেজারে পাঠানোর জন্য প্রস্তুত
        </span>
      ) : (
        <span className="text-xs font-semibold text-slate-500">সব আদায়কৃত জমা ইতিমধ্যে বাকি লেজারে হালনাগাদ রয়েছে</span>
      )}
    </div>
  </section>
  );
}

export function SectionTitle({ icon, title, titleClass, subtitle }: { icon: ReactNode; title: string; titleClass: string; subtitle: string }) {
  return (
    <div className="flex items-center gap-2">
      {icon}
      <div>
        <h3 className={cn('m-0 text-[16.5px] font-extrabold', titleClass)}>{title}</h3>
        <span className="text-xs font-semibold text-slate-500">{subtitle}</span>
      </div>
    </div>
  );
}

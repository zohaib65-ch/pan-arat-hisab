'use client';

import type { ReactNode } from 'react';
import { Circle, Plus } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { Button } from '../../ui/button';
import { DataTable } from '../../ui/data-table';
import { addWorkingDueRow, addWorkingPayRow, closeBakiDetailModal, saveWorkingLedger } from '../bakiManager';
import { useBakiModalData } from '../data/useBakiData';
import { DUE_EDIT_COLUMNS, PAYMENT_EDIT_COLUMNS } from '../data/bakiColumns';
import { taka } from '../data/format';
import { ModalShell } from './ModalShell';

/** "বাকি ও জমা ছক" — editable due & payment ledger of one wholesaler. */
export function BakiDetailModal() {
  const { ledger, customer, customerCode, totals } = useBakiModalData();

  const badges = [
    { label: 'মোট বাকি', value: totals.totalDue, className: 'border-red-300 bg-red-50 text-red-700' },
    { label: 'মোট জমা', value: totals.totalPaid, className: 'border-green-300 bg-green-50 text-green-700' },
    { label: 'অবশিষ্ট বাকি', value: totals.balance, className: 'border-green-700 bg-green-900 text-white' },
  ];

  return (
    <ModalShell
      id="baki-detail-modal"
      onClose={() => closeBakiDetailModal()}
      className="w-[95%] max-w-[960px]"
      headerClassName="border-b-[1.5px] border-green-300 bg-green-50"
      title={
        <div>
          <div className="text-xl font-extrabold text-green-900">
            {customer ? `${customer.name} (কোড: ${customerCode})` : 'পাইকারের নাম'}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {badges.map((b) => (
              <span key={b.label} className={cn('rounded-md border px-2.5 py-0.5 text-[13px] font-extrabold', b.className)}>
                {b.label}: {taka(b.value)}
              </span>
            ))}
          </div>
        </div>
      }
      footer={
        <>
          <div className="mr-auto flex flex-wrap gap-4 text-[13.5px] font-bold text-slate-600">
            <span>মোট বাকি: <strong className="text-red-700">{taka(totals.totalDue)}</strong></span>
            <span>মোট জমা: <strong className="text-green-700">{taka(totals.totalPaid)}</strong></span>
            <span>অবশিষ্ট বাকি: <strong className="text-green-900">{taka(totals.balance)}</strong></span>
          </div>
          <Button variant="outline" onClick={() => closeBakiDetailModal()}>বাতিল</Button>
          <Button className="font-extrabold" onClick={() => saveWorkingLedger()}>হিসাব সংরক্ষণ করুন</Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <LedgerSection
          title="বাকি বিবরণী (Due) (দাম)"
          dotColor="#dc2626"
          onAdd={() => addWorkingDueRow()}
        >
          <DataTable
            columns={DUE_EDIT_COLUMNS}
            data={ledger?.dueEntries ?? []}
            getRowKey={(e) => e.id}
            emptyText="কোনো বাকি এন্ট্রি নেই। নিচের 'রো যোগ করুন' বাটনে ক্লিক করুন।"
            headerClassName="bg-slate-50"
            wrapperClassName="max-h-[340px] overflow-y-auto"
          />
        </LedgerSection>
        <LedgerSection
          title="জমা / আদায় বিবরণী (Payment)"
          dotColor="#16a34a"
          onAdd={() => addWorkingPayRow()}
        >
          <DataTable
            columns={PAYMENT_EDIT_COLUMNS}
            data={ledger?.paymentEntries ?? []}
            getRowKey={(e) => e.id}
            emptyText="কোনো জমা এন্ট্রি নেই। নিচের 'রো যোগ করুন' বাটনে ক্লিক করুন।"
            headerClassName="bg-slate-50"
            wrapperClassName="max-h-[340px] overflow-y-auto"
          />
        </LedgerSection>
      </div>
    </ModalShell>
  );
}

function LedgerSection({ title, dotColor, onAdd, children }: { title: string; dotColor: string; onAdd: () => void; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-2.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Circle className="size-2.5" fill={dotColor} stroke="none" aria-hidden />
          <strong className="text-[14.5px] text-slate-900">{title}</strong>
        </div>
        <Button size="sm" variant="outline" className="font-bold" onClick={onAdd}>
          <Plus className="size-3.5" aria-hidden /> রো যোগ করুন
        </Button>
      </div>
      {children}
    </div>
  );
}

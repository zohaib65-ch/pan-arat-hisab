'use client';

import { Trash2, TriangleAlert } from 'lucide-react';
import { toBengaliNumber, toDisplayDate } from '../../../utils/bengali';
import { Button } from '../../ui/button';
import { closeBakiDeleteModal, confirmBakiDeleteAction } from '../bakiManager';
import { useBakiModalData } from '../data/useBakiData';
import { ModalShell } from './ModalShell';

export function BakiDeleteConfirmModal() {
  const { pendingDelete } = useBakiModalData();
  const entry = pendingDelete?.entry;
  const isDue = pendingDelete?.type === 'due';

  return (
    <ModalShell
      id="modal-baki-delete-confirm"
      closeOnBackdrop
      onClose={() => closeBakiDeleteModal()}
      className="max-w-[420px]"
      headerClassName="border-b-red-200 bg-red-50"
      title={
        <span className="flex items-center gap-2 text-red-700">
          <TriangleAlert className="size-5" aria-hidden /> ডিলিট নিশ্চিতকরণ
        </span>
      }
      footer={
        <>
          <Button variant="outline" onClick={() => closeBakiDeleteModal()}>বাতিল করুন</Button>
          <Button variant="destructive" id="btn-confirm-baki-delete" onClick={() => confirmBakiDeleteAction()}>হ্যাঁ, ডিলিট করুন</Button>
        </>
      }
    >
      <div className="text-center">
        <Trash2 className="mx-auto mb-2 size-9 text-red-500" aria-hidden />
        <p className="text-[15px] font-bold text-slate-800">আপনি কি নিশ্চিত যে এই বাকি হিসাবটি ডিলিট করতে চান?</p>
        {entry && (
          <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-[13px] text-slate-600">
            বিবরণ: <strong>{entry.description || (isDue ? 'বাকি এন্ট্রি' : 'জমা এন্ট্রি')}</strong> • তারিখ:{' '}
            <strong>{entry.date ? toDisplayDate(entry.date, true) : 'তারিখ নেই'}</strong> • পরিমাণ:{' '}
            <strong className={isDue ? 'text-red-700' : 'text-green-700'}>
              {entry.amount ? `৳ ${toBengaliNumber(entry.amount.toLocaleString('en-US'))}` : '৳ ০'}
            </strong>
          </div>
        )}
      </div>
    </ModalShell>
  );
}

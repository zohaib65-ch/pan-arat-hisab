'use client';

import type { ReactNode } from 'react';
import { RefreshCw, RotateCcw, Trash2, TriangleAlert, X } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import type { DeletedItem } from '../../services/storage/storageService';
import { toBengaliNumber } from '../../utils/bengali';
import { Button } from '../ui/button';
import {
  closePermanentDeleteConfirmModal,
  closeRestoreConfirmModal,
  confirmPermanentDeleteItem,
  confirmRestoreItem,
} from './restoreManager';
import { usePendingRestoreItems } from './data/useRestoreData';
import { formatDeletedAt } from './data/format';

/** Open/close is still toggled by restoreManager via the `active` class; the content is React. */
const OVERLAY_CLASS = 'modal-overlay fixed inset-0 z-999 hidden items-center justify-center bg-slate-900/45 p-4 [&.active]:flex print:hidden!';

export function RestoreModals() {
  const { restore, permanentDelete } = usePendingRestoreItems();
  return (
    <>
      <ConfirmModal
        id="modal-restore-confirm"
        icon={<RotateCcw className="size-5" aria-hidden />}
        title="হিসাব রিস্টোর নিশ্চিতকরণ"
        tone="green"
        bigIcon={<RefreshCw className="mx-auto size-8 text-green-700" aria-hidden />}
        textId="restore-confirm-text"
        text="আপনি কি নিশ্চিত যে এই মুছে ফেলা এন্ট্রিটি পুনরুজ্জীবিত (Restore) করতে চান?"
        note="রিস্টোর করার পর এটি পুনরায় সক্রিয় তালিকায় অন্তর্ভুক্ত হবে এবং সংশ্লিষ্ট আর্থিক হিসাবে যোগ হবে।"
        item={restore}
        detailId="restore-confirm-detail"
        onClose={closeRestoreConfirmModal}
        confirm={
          <Button className="flex-1 font-bold" onClick={confirmRestoreItem}>
            হ্যাঁ, রিস্টোর করুন
          </Button>
        }
      />
      <ConfirmModal
        id="modal-permanent-delete-confirm"
        icon={<TriangleAlert className="size-5" aria-hidden />}
        title="স্থায়ীভাবে মুছে ফেলা নিশ্চিতকরণ"
        tone="red"
        bigIcon={<Trash2 className="mx-auto size-8 text-red-600" aria-hidden />}
        textId="permanent-delete-confirm-text"
        text="আপনি কি নিশ্চিত? এই হিসাব স্থায়ীভাবে মুছে যাবে এবং আর ফিরিয়ে আনা যাবে না।"
        note="স্থায়ীভাবে মুছে ফেললে এটি Restore তালিকা থেকেও সম্পূর্ণভাবে মুছে যাবে। সক্রিয় কোনো হিসাবে এর প্রভাব পড়বে না।"
        item={permanentDelete}
        detailId="permanent-delete-confirm-detail"
        onClose={closePermanentDeleteConfirmModal}
        confirm={
          <Button id="btn-confirm-permanent-delete" variant="destructive" className="flex-1 font-bold" onClick={confirmPermanentDeleteItem}>
            হ্যাঁ, স্থায়ীভাবে মুছে ফেলুন
          </Button>
        }
      />
    </>
  );
}

interface ConfirmModalProps {
  id: string;
  icon: ReactNode;
  bigIcon: ReactNode;
  title: string;
  tone: 'green' | 'red';
  textId: string;
  text: string;
  note: string;
  item: DeletedItem | null;
  detailId: string;
  onClose: () => void;
  confirm: ReactNode;
}

function ConfirmModal({ id, icon, bigIcon, title, tone, textId, text, note, item, detailId, onClose, confirm }: ConfirmModalProps) {
  const red = tone === 'red';
  return (
    <div className={OVERLAY_CLASS} id={id}>
      <div className="modal-box w-full max-w-110 rounded-lg border border-slate-200 bg-white shadow-xl max-sm:max-h-[92vh] max-sm:overflow-y-auto">
        <div className={cn('flex items-center justify-between rounded-t-lg border-b-[1.5px] px-4 py-3', red ? 'border-red-300 bg-red-50' : 'border-green-300 bg-green-50')}>
          <div className={cn('flex items-center gap-2 text-base font-extrabold', red ? 'text-red-800' : 'text-green-900')}>
            {icon}
            <span>{title}</span>
          </div>
          <Button variant="ghost" size="icon" className="size-8 text-slate-400 hover:text-slate-900" onClick={onClose} aria-label="বন্ধ করুন">
            <X className="size-5" aria-hidden />
          </Button>
        </div>
        <div className="flex flex-col gap-1.5 p-4">
          {bigIcon}
          <p id={textId} className={cn('text-center text-[14.5px] leading-normal', red ? 'font-bold text-red-800' : 'font-semibold text-slate-900')}>
            {text}
          </p>
          <p className="text-center text-xs text-slate-500">{note}</p>
          <div id={detailId}>{item && <ItemDetail item={item} red={red} />}</div>
        </div>
        <div className="flex justify-end gap-2.5 px-4 pb-4">
          <Button variant="outline" className="flex-1 font-bold" onClick={onClose}>
            বাতিল
          </Button>
          {confirm}
        </div>
      </div>
    </div>
  );
}

function ItemDetail({ item, red }: { item: DeletedItem; red: boolean }) {
  const lines: [string, string][] = [
    ['ধরন', item.typeName],
    ['শিরোনাম', item.title],
    ['বিবরণ', item.detail],
    ['তারিখ', red ? item.date || '—' : item.date],
  ];
  if (item.amount !== undefined) lines.push(['টাকার পরিমাণ', `৳ ${toBengaliNumber(item.amount.toLocaleString('en-US'))}`]);
  if (item.quantity !== undefined) lines.push(['বিরা', String(toBengaliNumber(item.quantity))]);
  return (
    <div className={cn('mt-3 rounded-md border p-3 text-left text-[13.5px] leading-normal text-slate-800', red ? 'border-red-200 bg-red-50' : 'border-slate-300 bg-slate-50')}>
      {lines.map(([label, value]) => (
        <div key={label}>
          <strong>{label}:</strong> {value}
        </div>
      ))}
      <div className="mt-1.5 text-xs text-slate-500">
        মুছেছেন: {item.deletedBy} • {formatDeletedAt(item.deletedAt, red ? '—' : '')}
      </div>
    </div>
  );
}

import { RotateCcw, Trash2 } from 'lucide-react';
import type { DataTableColumn } from '../../ui/data-table';
import { Button } from '../../ui/button';
import type { DeletedItem } from '../../../services/storage/storageService';
import { cn } from '@/src/lib/utils';
import { openPermanentDeleteConfirmModal, openRestoreConfirmModal } from '../restoreManager';
import { getTypeBadge } from './categories';
import { formatAmountOrQty, formatDeletedAt } from './format';

export const restoreColumns: DataTableColumn<DeletedItem>[] = [
  {
    id: 'type',
    header: 'ধরন',
    width: 'w-[110px]',
    cell: (item) => {
      const badge = getTypeBadge(item.type);
      return <span className={cn('rounded border px-1.5 py-0.5 text-[11px] font-bold', badge.className)}>{badge.label}</span>;
    },
  },
  {
    id: 'title',
    header: 'বিবরণ / শিরোনাম',
    cell: (item) => (
      <>
        <div className="font-bold text-slate-900">{item.title}</div>
        <div className="mt-0.5 text-[11.5px] text-slate-500">{item.detail}</div>
      </>
    ),
  },
  { id: 'date', header: 'তারিখ', width: 'w-[130px]', cellClassName: 'font-semibold text-slate-600', cell: (item) => item.date || '—' },
  {
    id: 'amount',
    header: 'পরিমাণ / টাকা',
    width: 'w-[130px]',
    align: 'right',
    cellClassName: 'font-extrabold text-slate-900',
    cell: (item) => formatAmountOrQty(item),
  },
  {
    id: 'deletedBy',
    header: 'কে ও কখন মুছেছেন',
    width: 'w-[180px]',
    cell: (item) => (
      <>
        <div className="text-xs font-semibold text-slate-700">{item.deletedBy || 'অ্যাডমিন'}</div>
        <div className="text-[11px] text-slate-400">{formatDeletedAt(item.deletedAt)}</div>
      </>
    ),
  },
  {
    id: 'actions',
    header: 'অ্যাকশন',
    width: 'w-[120px]',
    align: 'center',
    cell: (item) => (
      <div className="inline-flex items-center gap-1 print:hidden">
        <Button
          variant="ghost"
          size="icon"
          className="size-8 text-green-700 hover:bg-green-50"
          data-action="restore-item"
          title="রেকর্ডটি পুনরুদ্ধার করুন"
          aria-label="রিস্টোর"
          onClick={() => openRestoreConfirmModal(item.type, item.id, item.parentId || '')}
        >
          <RotateCcw className="size-4" aria-hidden />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-8 text-red-600 hover:bg-red-50"
          data-action="permanent-delete-item"
          title="রেকর্ডটি স্থায়ীভাবে মুছে ফেলুন"
          aria-label="স্থায়ী ডিলিট"
          onClick={() => openPermanentDeleteConfirmModal(item.type, item.id, item.parentId || '')}
        >
          <Trash2 className="size-4" aria-hidden />
        </Button>
      </div>
    ),
  },
];

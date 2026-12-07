import { LogIn, Pencil, Power } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import type { DataTableColumn } from '../../ui/data-table';
import { Button } from '../../ui/button';
import { toBengaliNumber } from '../../../utils/bengali';
import { enterArotInspectionView, openEditArotModal, toggleArotStatusConfirm, type ArotSummaryItem } from '../superAdminManager';

export const arotColumns: DataTableColumn<ArotSummaryItem>[] = [
  {
    id: 'code',
    header: 'আড়ত আইডি ও কোড',
    cellClassName: 'tabular-nums',
    cell: (a) => (
      <>
        <div className="font-extrabold text-slate-900">{a.code}</div>
        <div className="text-xs text-slate-500">ID: {a.arotId}</div>
      </>
    ),
  },
  {
    id: 'name',
    header: 'আড়তের নাম ও মালিক',
    cell: (a) => (
      <>
        <div className="text-[14.5px] font-extrabold text-green-900">{a.name}</div>
        <div className="text-[12.5px] text-slate-600">
          প্রোঃ {a.ownerName} · {a.phone || 'ফোন নেই'}
        </div>
        <div className="text-xs text-slate-500">{a.address || ''}</div>
      </>
    ),
  },
  {
    id: 'admin',
    header: 'আড়ত অ্যাডমিন',
    cell: (a) =>
      a.adminUser ? (
        <>
          <div className="font-bold text-slate-900">{a.adminUser.displayName}</div>
          <div className="text-xs text-slate-600">
            ইউজার: <strong>{a.adminUser.username}</strong> · {a.adminUser.status === 'active' ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
          </div>
        </>
      ) : (
        <span className="text-[12.5px] font-bold text-amber-700">এখনও নির্ধারিত নয়</span>
      ),
  },
  {
    id: 'staff',
    header: 'স্টাফ / মডারেটর',
    align: 'right',
    cellClassName: 'font-bold tabular-nums text-slate-900',
    cell: (a) => `${toBengaliNumber(a.staffCount)} জন`,
  },
  {
    id: 'status',
    header: 'অবস্থা',
    cell: (a) => (
      <span className={cn('text-[13px] font-extrabold', a.status === 'active' ? 'text-green-600' : 'text-red-600')}>
        {a.status === 'active' ? 'সক্রিয় (Active)' : 'নিষ্ক্রিয় (Inactive)'}
      </span>
    ),
  },
  {
    id: 'actions',
    header: 'ব্যবস্থাপনা',
    align: 'right',
    cell: (a) => {
      const isActive = a.status === 'active';
      return (
        <div className="inline-flex items-center gap-1 whitespace-nowrap">
          <Button size="sm" className="gap-1 bg-slate-800 hover:bg-slate-900" onClick={() => void enterArotInspectionView(a.arotId)}>
            <LogIn className="size-3.5" aria-hidden /> প্রবেশ (রিড-অনলি)
          </Button>
          <Button variant="ghost" size="icon" className="size-8 text-green-800" title="সম্পাদনা" aria-label="সম্পাদনা" onClick={() => openEditArotModal(a.arotId)}>
            <Pencil className="size-4" aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className={cn('size-8', isActive ? 'text-red-600 hover:bg-red-50' : 'text-green-600 hover:bg-green-50')}
            title={isActive ? 'নিষ্ক্রিয় করুন' : 'সক্রিয় করুন'}
            aria-label={isActive ? 'নিষ্ক্রিয় করুন' : 'সক্রিয় করুন'}
            onClick={() => void toggleArotStatusConfirm(a.arotId, isActive ? 'inactive' : 'active')}
          >
            <Power className="size-4" aria-hidden />
          </Button>
        </div>
      );
    },
  },
];

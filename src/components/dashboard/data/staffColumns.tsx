import { Circle } from 'lucide-react';
import type { DataTableColumn } from '../../ui/data-table';
import { Button } from '../../ui/button';
import { serialColumn } from '../../common/table/columns';
import { toBengaliNumber } from '../../../utils/bengali';
import { formatCurrency } from '../../../utils/calculations';
import { filterAdminDashboardKachis, type DashboardStaffStat } from '../adminDashboardManager';

export const STAFF_COLUMNS: DataTableColumn<DashboardStaffStat>[] = [
  serialColumn('w-[45px]'),
  {
    id: 'name',
    header: 'স্টাফের নাম',
    width: 'min-w-[140px]',
    cell: (s) => (
      <>
        <strong className="text-sm text-slate-900">{s.staffName}</strong>
        {s.isCurrentLogin && <span className="ml-1 rounded bg-green-100 px-1.5 py-px text-[10.5px] font-bold text-green-700">বর্তমান লগইন</span>}
      </>
    ),
  },
  {
    id: 'kachis',
    header: 'বরাদ্দকৃত কাঁচি ও আইডি',
    width: 'min-w-[190px]',
    cell: (s) =>
      s.assignedKachis.length > 0 ? (
        s.assignedKachis.map((k) => (
          <div key={k.id} className="text-[13px] font-bold text-green-800">
            {k.name} <span className="font-mono text-[10.5px] font-semibold text-slate-500">({k.id})</span>
          </div>
        ))
      ) : (
        <span className="italic text-slate-400">কাঁচি বরাদ্দ নেই</span>
      ),
  },
  {
    id: 'status',
    header: 'কাজের অবস্থা',
    width: 'w-[110px]',
    align: 'center',
    cell: (s) =>
      s.isActive ? (
        <span className="inline-flex items-center gap-1 rounded-full border border-green-300 bg-green-100 px-2 py-0.5 text-[11px] font-extrabold text-green-700">
          <Circle className="size-2 fill-green-600 text-green-600" aria-hidden="true" /> কাজ চলছে
        </span>
      ) : (
        <span className="rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">অপেক্ষমাণ</span>
      ),
  },
  { id: 'rows', header: 'এন্ট্রি সংখ্যা', width: 'w-[90px]', align: 'right', cellClassName: 'font-bold text-slate-900', cell: (s) => `${toBengaliNumber(s.sRows)} টি` },
  { id: 'bira', header: 'মোট বীড়া', width: 'w-[110px]', align: 'right', cellClassName: 'font-bold text-amber-700', cell: (s) => toBengaliNumber(s.sBira) },
  { id: 'taka', header: 'মোট টাকা', width: 'w-[130px]', align: 'right', cellClassName: 'font-extrabold text-green-700', cell: (s) => formatCurrency(s.sTaka) },
  {
    id: 'actions',
    header: 'অ্যাকশন',
    width: 'w-[100px]',
    align: 'center',
    cell: (s) => (
      <Button size="sm" variant="outline" className="h-7 px-2 text-[11.5px] print:hidden" onClick={() => filterAdminDashboardKachis(s.staffName)} title="এই স্টাফের কাঁচি ফিল্টার করুন">
        কাঁচি দেখুন
      </Button>
    ),
  },
];

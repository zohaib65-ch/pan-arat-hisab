import type { DataTableColumn } from '../../ui/data-table';
import { toBengaliNumber } from '../../../utils/bengali';
import type { MultiKachiModalRow } from '../adminDashboardManager';
import { taka } from './format';

export const MULTI_KACHI_COLUMNS: DataTableColumn<MultiKachiModalRow>[] = [
  { id: 'name', header: 'কাঁচির নাম', cellClassName: 'font-bold text-slate-900', cell: (k) => k.name },
  { id: 'staff', header: 'স্টাফ', cellClassName: 'text-xs text-slate-500', cell: (k) => k.staffName },
  { id: 'entries', header: 'এন্ট্রি', align: 'center', cellClassName: 'font-semibold text-slate-900', cell: (k) => `${toBengaliNumber(k.entryCount)} টি` },
  { id: 'bira', header: 'মোট বীড়া', align: 'right', cellClassName: 'font-bold text-amber-700', cell: (k) => toBengaliNumber(k.bira) },
  { id: 'taka', header: 'মোট বিক্রয়', align: 'right', cellClassName: 'font-extrabold text-green-700', cell: (k) => taka(k.taka) },
];

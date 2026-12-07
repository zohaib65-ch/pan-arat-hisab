import type { DataTableColumn } from '../../ui/data-table';
import { formatPrintNumberBengali, toBengaliNumber } from '../../../utils/bengali';
import type { DashboardKachiQuickRow } from '../adminDashboardManager';

/** Compact quick-view of the first rows of a kachi card. */
export const KACHI_ROW_COLUMNS: DataTableColumn<DashboardKachiQuickRow>[] = [
  {
    id: 'customer',
    header: 'পাইকার',
    cellClassName: 'font-semibold text-slate-900',
    cell: (r) => (
      <>
        {r.customer}
        {r.codeBn && <span className="font-bold text-green-700">, {r.codeBn}</span>}
      </>
    ),
  },
  { id: 'qty', header: 'বীড়া', align: 'right', cell: (r) => toBengaliNumber(r.quantity) },
  { id: 'rate', header: 'দর', align: 'right', cell: (r) => toBengaliNumber(r.rate) },
  { id: 'total', header: 'মোট', align: 'right', cellClassName: 'font-bold text-green-700', cell: (r) => formatPrintNumberBengali(r.total) },
];

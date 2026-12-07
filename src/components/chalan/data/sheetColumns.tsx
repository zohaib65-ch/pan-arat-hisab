import { X } from 'lucide-react';
import type { DataTableColumn } from '../../ui/data-table';
import { Button } from '../../ui/button';
import { toBengaliNumber } from '../../../utils/bengali';
import {
  handleChalanCellKeyDown,
  handleChalanDeleteRow,
  handleChalanRowQtyChange,
  handleChalanRowRateChange,
  handleChalanSameDagDblClick,
  handleToggleChalanSameDagMark,
  type ChalanSourceRowVM,
  type ChalanWorkingRowVM,
} from '../chalanManager';
import { taka } from './format';
import { cn } from '@/src/lib/utils';

export const SOURCE_COLUMNS: DataTableColumn<ChalanSourceRowVM>[] = [
  { id: 'dag', header: 'নং/দাগ', width: 'w-[82px]', align: 'center', cellClassName: 'font-bold text-green-800', cell: (r) => r.dag },
  { id: 'customer', header: 'পাইকারের নাম', width: 'min-w-[155px]', cellClassName: 'font-bold text-slate-900', cell: (r) => r.customer },
  { id: 'qty', header: 'বিরা', width: 'w-[96px]', align: 'right', cellClassName: 'font-extrabold text-slate-900', cell: (r) => toBengaliNumber(r.quantity) },
  { id: 'rate', header: 'দর', width: 'w-[96px]', align: 'right', cellClassName: 'font-bold text-slate-900', cell: (r) => `৳ ${toBengaliNumber(r.rate)}` },
  { id: 'total', header: 'মোট টাকা', width: 'w-[120px]', align: 'right', cellClassName: 'font-extrabold text-green-800', cell: (r) => taka(r.total) },
];

const CELL_INPUT =
  'h-10 w-full min-w-0 rounded-md border-[1.5px] border-slate-300 bg-white px-2.5 text-right text-[17.5px] font-extrabold tabular-nums text-slate-900 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-600/20';

export const WORKING_COLUMNS: DataTableColumn<ChalanWorkingRowVM>[] = [
  {
    id: 'qty',
    header: 'বীরা',
    width: 'w-[140px]',
    align: 'right',
    cell: (r) => (
      <div className="flex items-center justify-end gap-1">
        <input
          type="text"
          inputMode="decimal"
          id={`chalan-row-qty-${r.id}`}
          className={CELL_INPUT}
          defaultValue={r.qtyDisplay}
          placeholder="০০"
          onInput={(e) => handleChalanRowQtyChange(r.id, e.currentTarget.value)}
          onKeyDown={(e) => handleChalanCellKeyDown(e.nativeEvent, r.id, 0)}
          onDoubleClick={(e) => handleChalanSameDagDblClick(r.id, e.nativeEvent)}
        />
        <SameDagButton row={r} />
      </div>
    ),
  },
  {
    id: 'rate',
    header: 'দর',
    width: 'w-[130px]',
    align: 'right',
    cell: (r) => (
      <input
        type="text"
        inputMode="decimal"
        id={`chalan-row-rate-${r.id}`}
        className={CELL_INPUT}
        defaultValue={r.rateDisplay}
        placeholder="দর"
        onInput={(e) => handleChalanRowRateChange(r.id, e.currentTarget.value)}
        onKeyDown={(e) => handleChalanCellKeyDown(e.nativeEvent, r.id, 1)}
      />
    ),
  },
  { id: 'total', header: 'টাকা', width: 'w-[150px]', align: 'right', cellClassName: 'text-[15px] font-extrabold text-sky-700', cell: (r) => taka(r.total) },
  {
    id: 'actions',
    header: 'অ্যাকশন',
    width: 'w-[52px]',
    align: 'center',
    cell: (r) => (
      <Button variant="ghost" size="icon" className="size-8 text-slate-400 hover:bg-red-100 hover:text-red-500 print:hidden" title="রো মুছুন" onClick={() => handleChalanDeleteRow(r.id)}>
        <X className="size-4" aria-hidden />
      </Button>
    ),
  },
];

/** Vertical "same dag" marker: a line that joins neighbouring marked rows. */
function SameDagButton({ row }: { row: ChalanWorkingRowVM }) {
  const { isMarked, isGroupStart, connectUp, connectDown } = row;
  return (
    <button
      type="button"
      tabIndex={-1}
      id={`chalan-same-dag-btn-${row.id}`}
      title={isMarked ? (isGroupStart ? 'গ্রুপ শুরু (একই দাগ)' : 'একই দাগে যুক্ত') : 'একই দাগ চিহ্নিত করতে ক্লিক করুন'}
      className="relative flex h-10 w-4 shrink-0 cursor-pointer items-stretch justify-center rounded-[3px] hover:bg-green-600/10"
      onMouseDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onClick={(e) => handleToggleChalanSameDagMark(row.id, e.nativeEvent)}
      onDoubleClick={(e) => handleChalanSameDagDblClick(row.id, e.nativeEvent)}
    >
      <span
        className={cn(
          'block w-0.75 rounded-xs bg-slate-300 transition-all',
          !isMarked && 'm-auto h-4.5',
          isMarked && 'w-1 bg-green-600 shadow-[0_0_2px_rgba(22,163,74,0.5)]',
          isMarked && !connectUp && !connectDown && 'my-auto h-5 rounded-[3px]',
          isMarked && !connectUp && connectDown && 'mt-auto -mb-1.25 h-[calc(50%+8px)] rounded-t-[3px]',
          isMarked && connectUp && !connectDown && '-mt-1.25 mb-auto h-[calc(50%+8px)] rounded-b-[3px]',
          isMarked && connectUp && connectDown && '-my-1.25 h-[calc(100%+10px)] rounded-none'
        )}
      />
    </button>
  );
}

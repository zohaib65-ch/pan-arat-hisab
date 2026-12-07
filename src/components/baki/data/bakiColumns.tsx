import { Check, CircleX, TriangleAlert, X } from 'lucide-react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import { cn } from '@/src/lib/utils';
import { toBengaliNumber, toDisplayDate } from '../../../utils/bengali';
import { Button } from '../../ui/button';
import type { DataTableColumn } from '../../ui/data-table';
import type { DueEntry, PaymentEntry } from '../../../types/index';
import {
  handleBakiCellKeyDown,
  requestDeleteWorkingDueRow,
  requestDeleteWorkingPayRow,
  updateWorkingDueField,
  updateWorkingPayField,
} from '../bakiManager';
import { deleteImportRow, updateImportRowField, type ParsedImportRow } from '../legacyImportManager';
import { taka } from './format';

// ---------------------------------------------------------------------------
// Selected wholesaler panel: read-only preview tables
// ---------------------------------------------------------------------------

type LedgerEntry = DueEntry | PaymentEntry;

export function previewColumns(amountClass: string): DataTableColumn<LedgerEntry>[] {
  return [
    { id: 'date', header: 'তারিখ', cellClassName: 'p-1 text-slate-600', cell: (e) => e.date },
    { id: 'description', header: 'বিবরণ', cellClassName: 'p-1 font-semibold text-slate-900', cell: (e) => e.description },
    { id: 'amount', header: 'টাকা', align: 'right', cellClassName: cn('p-1 font-extrabold', amountClass), cell: (e) => taka(e.amount) },
  ];
}

// ---------------------------------------------------------------------------
// "বাকি ও জমা ছক" modal: editable rows
// Inputs are uncontrolled (keyed by entry id) so typing is never interrupted;
// `input-text` is the marker class used by handleBakiCellKeyDown for arrow navigation.
// ---------------------------------------------------------------------------

const CELL_INPUT = 'input-text h-8 w-full rounded-sm border border-slate-300 bg-white px-1.5 text-[13px] outline-none focus:border-green-600 focus:ring-1 focus:ring-green-600';
const onCellKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => handleBakiCellKeyDown(e.nativeEvent);
const displayDate = (date: string) => toDisplayDate(date, true) || date || '';
const displayAmount = (amount: number | undefined | null) => (amount !== undefined && amount !== null ? toBengaliNumber(amount) : '');

function DeleteRowButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="ghost" size="icon" className="size-7 text-red-500 hover:bg-red-50" onClick={onClick} title="মুছে ফেলুন" aria-label="মুছে ফেলুন">
      <X className="size-4" aria-hidden />
    </Button>
  );
}

type Updater = (idx: number, field: 'date' | 'amount' | 'description', val: string) => void;

function editableColumns<T extends LedgerEntry>(opts: {
  kind: 'due' | 'pay';
  update: Updater;
  remove: (idx: number) => void;
  amountClass: string;
  descPlaceholder: string;
}): DataTableColumn<T>[] {
  const { kind, update, remove, amountClass, descPlaceholder } = opts;
  const amountAttr = { due: 'data-due-amount-idx', pay: 'data-pay-amount-idx' }[kind];
  return [
    {
      id: 'date',
      header: 'তারিখ',
      width: 'w-[125px]',
      cell: (e, idx) => (
        <input
          type="text"
          className={CELL_INPUT}
          defaultValue={displayDate(e.date)}
          placeholder="তারিখ"
          onBlur={(ev) => update(idx, 'date', ev.target.value)}
          onKeyDown={onCellKeyDown}
        />
      ),
    },
    {
      id: 'amount',
      header: 'টাকা',
      width: 'w-[110px]',
      cell: (e, idx) => (
        <input
          type="text"
          inputMode="decimal"
          className={cn(CELL_INPUT, 'text-right text-[14.5px] font-extrabold', amountClass)}
          defaultValue={displayAmount(e.amount)}
          placeholder="টাকা"
          {...{ [amountAttr]: idx }}
          onChange={(ev) => update(idx, 'amount', ev.target.value)}
          onKeyDown={onCellKeyDown}
        />
      ),
    },
    {
      id: 'description',
      header: 'বিবরণ / নোট',
      cell: (e, idx) => (
        <input
          type="text"
          className={CELL_INPUT}
          defaultValue={e.description || ''}
          placeholder={descPlaceholder}
          onBlur={(ev) => update(idx, 'description', ev.target.value)}
          onKeyDown={onCellKeyDown}
        />
      ),
    },
    { id: 'actions', header: 'অ্যাকশন', width: 'w-[60px]', align: 'center', cell: (_e, idx) => <DeleteRowButton onClick={() => remove(idx)} /> },
  ];
}

export const DUE_EDIT_COLUMNS: DataTableColumn<DueEntry>[] = [
  {
    id: 'serial',
    header: 'ক্রঃ',
    width: 'w-[45px]',
    align: 'center',
    cellClassName: 'font-bold text-slate-600',
    cell: (_e, idx) => toBengaliNumber(idx + 1),
  },
  ...editableColumns<DueEntry>({
    kind: 'due',
    update: updateWorkingDueField,
    remove: requestDeleteWorkingDueRow,
    amountClass: 'text-red-700',
    descPlaceholder: 'বিবরণ / নোট',
  }),
];

export const PAYMENT_EDIT_COLUMNS: DataTableColumn<PaymentEntry>[] = editableColumns<PaymentEntry>({
  kind: 'pay',
  update: updateWorkingPayField,
  remove: requestDeleteWorkingPayRow,
  amountClass: 'text-green-700',
  descPlaceholder: 'বিবরণ (যেমন: নগদ জমা)',
});

// ---------------------------------------------------------------------------
// Legacy import preview table
// Inputs are keyed by their committed value so a normalized value (e.g. invalid amount -> 0)
// is shown again after the manager re-validates the row.
// ---------------------------------------------------------------------------

const IMPORT_INPUT = 'h-8 w-full rounded-sm border border-slate-300 bg-white px-1 text-xs outline-none focus:border-green-600';
const typeColor = (row: ParsedImportRow) => (row.type === 'due' ? 'text-red-700' : 'text-green-700');

function ImportStatus({ row }: { row: ParsedImportRow }) {
  let content: ReactNode;
  let className: string;
  let title: string | undefined;
  if (!row.isValid) {
    content = <><CircleX className="size-3" aria-hidden /> ত্রুটি</>;
    className = 'border-red-300 bg-red-100 font-extrabold text-red-600';
  } else if (row.hasDuplicateWarning) {
    content = <><TriangleAlert className="size-3" aria-hidden /> ডুপ্লিকেট?</>;
    className = 'border-amber-200 bg-amber-100 text-amber-700';
    title = 'একই তারিখ ও টাকার অঙ্ক বিদ্যমান';
  } else if (row.isMissingDescription) {
    content = <><TriangleAlert className="size-3" aria-hidden /> নোট নেই</>;
    className = 'border-orange-200 bg-orange-100 text-amber-800';
  } else {
    content = <><Check className="size-3" aria-hidden /> সঠিক</>;
    className = 'border-green-200 bg-green-100 text-green-700';
  }
  return (
    <span className={cn('inline-flex items-center gap-1 rounded border px-1 py-0.5 text-[11px] font-bold', className)} title={title}>
      {content}
    </span>
  );
}

export const IMPORT_PREVIEW_COLUMNS: DataTableColumn<ParsedImportRow>[] = [
  { id: 'serial', header: 'ক্র', width: 'w-[45px]', align: 'center', cellClassName: 'font-bold text-slate-500', cell: (_r, idx) => toBengaliNumber(idx + 1) },
  {
    id: 'date',
    header: 'তারিখ',
    width: 'w-[120px]',
    cell: (r) => (
      <input key={r.date} type="text" className={cn(IMPORT_INPUT, 'font-semibold')} defaultValue={r.date} onBlur={(e) => updateImportRowField(r.id, 'date', e.target.value)} />
    ),
  },
  {
    id: 'amount',
    header: 'টাকার পরিমাণ (৳)',
    width: 'w-[110px]',
    align: 'right',
    cell: (r) => (
      <input
        key={String(r.amount)}
        type="text"
        className={cn(IMPORT_INPUT, 'text-right text-[13px] font-extrabold', typeColor(r))}
        defaultValue={String(r.amount)}
        onBlur={(e) => updateImportRowField(r.id, 'amount', e.target.value)}
      />
    ),
  },
  {
    id: 'type',
    header: 'ধরন',
    width: 'w-[100px]',
    cell: (r) => (
      <select className={cn(IMPORT_INPUT, 'font-bold', typeColor(r))} value={r.type} onChange={(e) => updateImportRowField(r.id, 'type', e.target.value)}>
        <option value="due">বাকি</option>
        <option value="payment">জমা</option>
      </select>
    ),
  },
  {
    id: 'description',
    header: 'বিবরণ',
    cell: (r) => (
      <input
        key={r.description}
        type="text"
        className={IMPORT_INPUT}
        defaultValue={r.description}
        placeholder="বিবরণ..."
        onBlur={(e) => updateImportRowField(r.id, 'description', e.target.value)}
      />
    ),
  },
  { id: 'status', header: 'অবস্থা', width: 'w-[115px]', align: 'center', cell: (r) => <ImportStatus row={r} /> },
  {
    id: 'remove',
    header: 'বাদ',
    width: 'w-[40px]',
    align: 'center',
    cell: (r) => (
      <Button variant="ghost" size="icon" className="size-7 text-red-500 hover:bg-red-50" onClick={() => deleteImportRow(r.id)} title="এই সারিটি বাদ দিন" aria-label="এই সারিটি বাদ দিন">
        <X className="size-4" aria-hidden />
      </Button>
    ),
  },
];

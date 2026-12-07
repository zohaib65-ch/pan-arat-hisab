import type { DataTableColumn } from '../../ui/data-table';
import { toBengaliNumber } from '../../../utils/bengali';
import { RowActions } from './RowActions';

export function serialColumn<T>(width: string): DataTableColumn<T> {
  return {
    id: 'serial',
    header: 'ক্রঃ',
    width,
    align: 'center',
    cellClassName: 'font-bold text-slate-600',
    cell: (_row, idx) => toBengaliNumber(idx + 1),
  };
}

export function actionsColumn<T extends { id: string }>(onEdit: (id: string) => void, onDelete: (id: string) => void): DataTableColumn<T> {
  return {
    id: 'actions',
    header: 'অ্যাকশন',
    width: 'w-[70px]',
    align: 'center',
    cell: (row) => <RowActions onEdit={() => onEdit(row.id)} onDelete={() => onDelete(row.id)} />,
  };
}

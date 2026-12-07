'use client';

import type { ReactNode } from 'react';
import { cn } from '@/src/lib/utils';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './table';

type Align = 'left' | 'center' | 'right';

export interface DataTableColumn<T> {
  id: string;
  header: ReactNode;
  cell: (row: T, index: number) => ReactNode;
  align?: Align;
  /** Tailwind width class, e.g. "w-[100px]". */
  width?: string;
  cellClassName?: string;
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  getRowKey: (row: T) => string;
  emptyText: ReactNode;
  headerClassName?: string;
  wrapperClassName?: string;
}

const ALIGN: Record<Align, string> = { left: 'text-left', center: 'text-center', right: 'text-right' };

export function DataTable<T>({ columns, data, getRowKey, emptyText, headerClassName, wrapperClassName }: DataTableProps<T>) {
  return (
    <Table wrapperClassName={wrapperClassName}>
      <TableHeader className={headerClassName}>
        <TableRow>
          {columns.map((col) => (
            <TableHead key={col.id} className={cn(col.width, ALIGN[col.align ?? 'left'])}>
              {col.header}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {data.length === 0 ? (
          <TableRow>
            <TableCell colSpan={columns.length} className="py-6 text-center font-semibold text-slate-400">
              {emptyText}
            </TableCell>
          </TableRow>
        ) : (
          data.map((row, idx) => (
            <TableRow key={getRowKey(row)}>
              {columns.map((col) => (
                <TableCell key={col.id} className={cn(ALIGN[col.align ?? 'left'], col.cellClassName)}>
                  {col.cell(row, idx)}
                </TableCell>
              ))}
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  );
}

import { Eye, Pencil, Trash2 } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { Button } from '../../ui/button';
import type { DataTableColumn } from '../../ui/data-table';
import type { Customer } from '../../../types/index';
import { getCustomerDisplay, openDeleteCustomerModal, openEditCustomerModal, viewCustomerDetails } from '../customerManager';

const Dash = () => <span className="text-slate-300">-</span>;

export const CUSTOMER_COLUMNS: DataTableColumn<Customer>[] = [
  {
    id: 'code',
    header: 'কোড',
    width: 'w-[90px]',
    cell: (c) => (
      <span className="rounded-sm border border-sky-200 bg-sky-50 px-1.5 py-0.5 font-mono text-[12.5px] font-bold text-sky-600">
        {getCustomerDisplay(c).code}
      </span>
    ),
  },
  { id: 'name', header: 'পাইকারের নাম', cellClassName: 'font-semibold text-slate-900', cell: (c) => c.name },
  { id: 'address', header: 'ঠিকানা', cellClassName: 'text-slate-600', cell: (c) => c.address || <Dash /> },
  { id: 'mobile', header: 'মোবাইল নম্বর', cellClassName: 'font-mono text-slate-600', cell: (c) => getCustomerDisplay(c).mobile || <Dash /> },
  { id: 'status', header: 'অবস্থা', width: 'w-[90px]', cell: (c) => <StatusBadge active={c.status === 'active'} /> },
  {
    id: 'actions',
    header: 'অ্যাকশন',
    width: 'w-[120px]',
    align: 'right',
    cell: (c) => (
      <div className="inline-flex items-center gap-1 print:hidden">
        <Button variant="ghost" size="icon" className="size-7 text-slate-600 hover:bg-slate-100" title="বিবরণ দেখুন" aria-label="বিবরণ দেখুন" onClick={() => viewCustomerDetails(c.customerId)}>
          <Eye className="size-4" aria-hidden />
        </Button>
        <Button variant="ghost" size="icon" className="size-7 text-green-800 hover:bg-green-50" title="সম্পাদনা" aria-label="সম্পাদনা" onClick={() => openEditCustomerModal(c.customerId)}>
          <Pencil className="size-4" aria-hidden />
        </Button>
        <Button variant="ghost" size="icon" className="size-7 text-red-500 hover:bg-red-50" title="মুছে ফেলুন" aria-label="মুছে ফেলুন" onClick={() => openDeleteCustomerModal(c.customerId)}>
          <Trash2 className="size-4" aria-hidden />
        </Button>
      </div>
    ),
  },
];

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-xl border px-2 py-0.5 text-xs font-semibold',
        active ? 'border-emerald-200 bg-emerald-50 text-emerald-600' : 'border-slate-300 bg-slate-100 text-slate-500'
      )}
    >
      {active ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
    </span>
  );
}

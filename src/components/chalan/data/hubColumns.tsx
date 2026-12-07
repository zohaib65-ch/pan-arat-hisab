import { MapPin, Phone, Printer, User } from 'lucide-react';
import type { DataTableColumn } from '../../ui/data-table';
import { Button } from '../../ui/button';
import { toBengaliNumber } from '../../../utils/bengali';
import type { ChalanRecord } from '../../../types/index';
import { openChalanSheet, printChalanDirect } from '../chalanManager';
import { taka } from './format';

export const HUB_COLUMNS: DataTableColumn<ChalanRecord>[] = [
  {
    id: 'no',
    header: 'চালান নং',
    width: 'w-[110px]',
    align: 'center',
    cell: (r) => (
      <span className="rounded border border-green-300 bg-green-50 px-2 py-0.5 text-[12.5px] font-extrabold text-green-800">{r.chalanNo}</span>
    ),
  },
  { id: 'date', header: 'তারিখ', width: 'w-[120px]', align: 'center', cellClassName: 'text-[12.5px] font-semibold text-slate-600', cell: (r) => r.date },
  { id: 'kachi', header: 'কাঁচির নাম', width: 'w-[130px]', cellClassName: 'font-bold text-slate-900', cell: (r) => r.kachiName },
  {
    id: 'staff',
    header: 'লেখক / স্টাফ',
    width: 'w-[110px]',
    cellClassName: 'font-bold text-sky-700',
    cell: (r) => (
      <span className="inline-flex items-center gap-1">
        <User className="size-3.5" aria-hidden /> {r.assignedStaffName}
      </span>
    ),
  },
  {
    id: 'supplier',
    header: 'মহাজন / পার্টি',
    cell: (r) => (
      <>
        <div className="font-bold text-slate-900">{r.supplierInfo.name || r.kachiName}</div>
        {r.supplierInfo.address && (
          <div className="flex items-center gap-1 text-[11.5px] text-slate-500">
            <MapPin className="size-3" aria-hidden /> {r.supplierInfo.address}
          </div>
        )}
        {r.supplierInfo.phone && (
          <div className="flex items-center gap-1 text-[11.5px] text-slate-500">
            <Phone className="size-3" aria-hidden /> {toBengaliNumber(r.supplierInfo.phone)}
          </div>
        )}
      </>
    ),
  },
  { id: 'bira', header: 'মোট বিরা', width: 'w-[85px]', align: 'right', cellClassName: 'font-extrabold text-slate-900', cell: (r) => toBengaliNumber(r.totalBira) },
  { id: 'ponno', header: 'পণ্যমূল্য', width: 'w-[110px]', align: 'right', cellClassName: 'font-bold text-slate-600', cell: (r) => taka(r.ponnoMulya) },
  { id: 'korton', header: 'কর্তন', width: 'w-[110px]', align: 'right', cellClassName: 'font-bold text-red-700', cell: (r) => taka(r.totalDeductions) },
  {
    id: 'grand',
    header: <span className="text-green-700">সর্বমোট টাকা</span>,
    width: 'w-[130px]',
    align: 'right',
    cellClassName: 'text-[15px] font-extrabold text-green-700',
    cell: (r) => taka(r.grandTotal),
  },
  {
    id: 'actions',
    header: 'অ্যাকশন',
    width: 'w-[160px]',
    align: 'center',
    cell: (r) => (
      <div className="inline-flex items-center gap-1.5">
        <Button size="sm" variant="outline" className="border-green-300 text-green-800" title="এই চালানটি খুলুন ও বিস্তারিত দেখুন" onClick={() => openChalanSheet(r.kachiId)}>
          খুলুন
        </Button>
        <Button size="sm" variant="ghost" className="gap-1" title="এই চালানটি সরাসরি প্রিন্ট করুন" onClick={() => printChalanDirect(r.kachiId)}>
          <Printer className="size-3.5" aria-hidden /> প্রিন্ট
        </Button>
      </div>
    ),
  },
];

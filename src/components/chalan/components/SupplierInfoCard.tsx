'use client';

import { Input } from '../../ui/input';
import { Label } from '../../ui/label';
import type { ChalanSupplierInfo } from '../../../types/index';
import { handleChalanSupplierInfoChange } from '../chalanManager';
import { useChalanSheetData } from '../data/useChalanData';

const FIELDS: Array<{ id: string; field: keyof ChalanSupplierInfo; label: string }> = [
  { id: 'chalan-meta-name-input', field: 'name', label: 'পার্টির নাম' },
  { id: 'chalan-meta-phone-input', field: 'phone', label: 'মোবাইল নম্বর' },
  { id: 'chalan-meta-address-input', field: 'address', label: 'ঠিকানা' },
];

export function SupplierInfoCard() {
  const vm = useChalanSheetData();
  if (!vm) return null;
  return (
    <div className="mb-5 rounded-lg border border-green-200 bg-green-50/50 p-4">
      <h3 className="m-0 mb-2.5 text-sm font-bold text-green-950 sm:text-[15px] sm:font-extrabold">পার্টির তথ্য (চালানের জন্য বিবরণ)</h3>
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        {FIELDS.map((f) => (
          <div key={f.id} className="flex flex-col gap-1.5">
            <Label htmlFor={f.id} className="text-[13.5px] font-bold text-slate-800">
              {f.label}
            </Label>
            <Input
              id={f.id}
              className="font-semibold"
              placeholder={f.label}
              defaultValue={vm.supplier[f.field]}
              onInput={(e) => handleChalanSupplierInfoChange(f.field, e.currentTarget.value)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

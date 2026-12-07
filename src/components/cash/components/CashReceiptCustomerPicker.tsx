'use client';

import { MapPin, Phone, User } from 'lucide-react';
import { useViewVersion } from '@/src/lib/viewStore';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { NativeSelect } from '../../ui/native-select';
import { toBengaliNumber } from '../../../utils/bengali';
import {
  clearCashReceiptSelectedCust,
  getCashReceiptPickerModel,
  handleCashReceiptCustSearch,
  handleCashReceiptSelectChange,
  selectCashReceiptCustomer,
} from '../cashKhataManager';

/** Customer search + selection inside the cash receipt modal. */
export function CashReceiptCustomerPicker() {
  useViewVersion('cash-receipt-picker');
  const { search, customers, matches, selected, selectedId } = getCashReceiptPickerModel();
  return (
    <div className="relative flex flex-col gap-1.5">
      <label className="text-[13.5px] font-semibold text-slate-700" htmlFor="cash-receipt-cust-search">
        পাইকার খুঁজুন বা নির্বাচন করুন <span className="text-red-500">*</span>
      </label>
      <Input
        type="text"
        id="cash-receipt-cust-search"
        className="border-[1.5px] border-green-300"
        placeholder="পাইকারের নাম, কোড (১ বা 1) বা ঠিকানা লিখে খুঁজুন..."
        autoComplete="off"
        value={search}
        onChange={(e) => handleCashReceiptCustSearch(e.target.value)}
      />

      {matches && (
        <div
          id="cash-receipt-cust-results"
          className="absolute inset-x-0 top-[68px] z-100 max-h-45 overflow-y-auto rounded-md border-[1.5px] border-green-300 bg-white p-1 shadow-lg"
        >
          {matches.length === 0 ? (
            <div className="p-2.5 text-center text-[13px] text-slate-400">কোনো পাইকার পাওয়া যায়নি (&quot;{search}&quot;)</div>
          ) : (
            matches.map((c) => (
              <div
                key={c.customerId}
                onClick={() => selectCashReceiptCustomer(c.customerId)}
                className="flex cursor-pointer items-center justify-between border-b border-slate-100 px-2.5 py-2 hover:bg-green-50"
              >
                <div>
                  <div className="text-[13.5px] font-bold text-slate-900">{c.name}</div>
                  <div className="mt-0.5 flex gap-1.5 text-[11.5px] text-slate-500">
                    {c.address && (
                      <span className="inline-flex items-center gap-0.5">
                        <MapPin className="size-3" aria-hidden /> {c.address}
                      </span>
                    )}
                    {c.mobile && (
                      <span className="inline-flex items-center gap-0.5">
                        <Phone className="size-3" aria-hidden /> {toBengaliNumber(c.mobile)}
                      </span>
                    )}
                  </div>
                </div>
                <span className="rounded border border-sky-200 bg-sky-100 px-1.5 py-0.5 text-[11.5px] font-extrabold text-sky-700">
                  কোড: {toBengaliNumber(c.customerCode)}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {selected && (
        <div
          id="cash-receipt-selected-cust-display"
          className="mt-1.5 flex items-center justify-between rounded-md border-[1.5px] border-green-300 bg-green-50 px-3 py-2"
        >
          <div className="flex items-center gap-2">
            <User className="size-4.5 text-green-800" aria-hidden />
            <div>
              <div className="text-sm font-extrabold text-green-900">{selected.name}</div>
              <div className="text-xs text-slate-600">
                কোড: <strong>{toBengaliNumber(selected.customerCode)}</strong>
                {selected.address && (
                  <>
                    {' '}• ঠিকানা: <strong>{selected.address}</strong>
                  </>
                )}
              </div>
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="h-7 border-red-400 px-2 font-bold text-red-600"
            title="পাইকার পরিবর্তন করুন"
            onClick={clearCashReceiptSelectedCust}
          >
            পরিবর্তন
          </Button>
        </div>
      )}

      <div className="mt-1.5">
        <NativeSelect
          id="cash-receipt-cust-select"
          className="h-9 text-[12.5px] font-semibold text-slate-600"
          value={selectedId}
          onChange={(e) => handleCashReceiptSelectChange(e.target.value)}
        >
          <option value="">-- পাইকার নির্বাচন করুন --</option>
          {customers.map((c) => (
            <option key={c.customerId} value={c.customerId}>
              {c.name} (কোড: {toBengaliNumber(c.customerCode)})
            </option>
          ))}
        </NativeSelect>
      </div>
    </div>
  );
}

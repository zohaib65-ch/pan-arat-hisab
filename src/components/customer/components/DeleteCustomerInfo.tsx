'use client';

import { useViewVersion } from '@/src/lib/viewStore';
import { toBengaliNumber } from '../../../utils/bengali';
import { formatCustomerCode } from '../../../utils/calculations';
import { getPendingDeleteCustomer } from '../customerManager';

/** Name / code / mobile of the customer about to be deleted. */
export function DeleteCustomerInfo() {
  useViewVersion('customer-delete-modal');
  const cust = getPendingDeleteCustomer();
  return (
    <div id="delete-customer-info" className="mb-2 rounded-md border border-slate-200 bg-slate-50 p-2.5 text-center text-[13.5px] text-slate-600">
      {cust && (
        <>
          <div className="text-[15px] font-extrabold text-slate-900">{cust.name}</div>
          <div className="mt-0.5 text-[12.5px] text-slate-500">
            কোড: <strong className="text-green-800">{toBengaliNumber(formatCustomerCode(cust.customerCode))}</strong>
            {cust.mobile && (
              <>
                {' '}| মোবাইল: <strong>{toBengaliNumber(cust.mobile)}</strong>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}

'use client';

import { useViewVersion } from '@/src/lib/viewStore';
import { CustomerHeader } from './components/CustomerHeader';
import { CustomerFilters } from './components/CustomerFilters';
import { CustomerTable } from './components/CustomerTable';

const VIEW_CLASS =
  'customer-view hidden! [&.active]:block! print:[&&&]:hidden! print:[body.is-printing-kotiyan_&&&]:hidden! print:[body.is-printing-kotiyan-summary_&&&]:hidden! print:[body.is-printing-chalan_&&&&]:hidden! print:[body.is-printing-pos-memo_&&&&&]:hidden!';

export function CustomerView() {
  // The view stays empty until the app shell renders it for the first time (client only).
  const version = useViewVersion('customer');
  return (
    <div className={VIEW_CLASS} id="view-customer">
      {version > 0 && (
        <>
          <CustomerHeader />
          <CustomerFilters />
          <CustomerTable />
        </>
      )}
    </div>
  );
}

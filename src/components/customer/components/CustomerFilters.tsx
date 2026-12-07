'use client';

import { Search } from 'lucide-react';
import { storageService } from '../../../services/storage/storageService';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { handleCustomerSearch, setCustomerStatusFilter } from '../customerManager';
import { CUSTOMER_FILTERS } from '../data/filters';
import { useCustomerData } from '../data/useCustomerData';

export function CustomerFilters() {
  const { statusFilter } = useCustomerData();
  return (
    <div className="mb-5 flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between print:hidden">
      <div className="relative max-w-[420px] flex-1">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
        <Input
          id="customer-search-input"
          className="bg-white pl-8.5"
          placeholder="পাইকারের নাম বা কোড খুঁজুন..."
          defaultValue={storageService.getCustomerSearchQuery()}
          onChange={(e) => handleCustomerSearch(e.target.value)}
        />
      </div>
      <div className="inline-flex gap-1.5">
        {CUSTOMER_FILTERS.map((f) => (
          <Button key={f.status} size="sm" variant={statusFilter === f.status ? 'default' : 'outline'} onClick={() => setCustomerStatusFilter(f.status)}>
            {f.label}
          </Button>
        ))}
      </div>
    </div>
  );
}

'use client';

import { Search, X } from 'lucide-react';
import { toBengaliNumber } from '../../../utils/bengali';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { clearBakiSearch, handleBakiSearch, handleBakiStatusFilter } from '../bakiManager';
import { useBakiData, useBakiSearchText } from '../data/useBakiData';
import { BAKI_STATUS_FILTERS } from '../data/filters';

export function BakiFilters() {
  const { summary, customerCount, statusFilter } = useBakiData();
  const searchText = useBakiSearchText();

  return (
    <div className="mb-4 flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between print:hidden">
      <div className="relative max-w-[440px] flex-1">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
        <Input
          id="baki-search-input"
          className="pl-8.5 pr-9"
          placeholder="পাইকারের নাম, কোড, মোবাইল বা ঠিকানা খুঁজুন..."
          value={searchText}
          onChange={(e) => handleBakiSearch(e.target.value)}
          autoComplete="off"
        />
        {searchText && (
          <Button
            variant="ghost"
            size="icon"
            className="absolute right-1 top-1/2 size-8 -translate-y-1/2 text-slate-400"
            onClick={() => clearBakiSearch()}
            title="সার্চ মুছুন"
            aria-label="সার্চ মুছুন"
          >
            <X className="size-4" aria-hidden />
          </Button>
        )}
      </div>
      <div className="inline-flex flex-wrap gap-1.5">
        {BAKI_STATUS_FILTERS.map((f) => (
          <Button
            key={f.status}
            size="sm"
            variant={statusFilter === f.status ? 'default' : 'outline'}
            className={statusFilter === f.status ? 'bg-slate-900 hover:bg-slate-800' : ''}
            onClick={() => handleBakiStatusFilter(f.status)}
          >
            {f.label} ({toBengaliNumber(f.count(summary, customerCount))})
          </Button>
        ))}
      </div>
    </div>
  );
}

'use client';

import { Input } from '../../ui/input';
import { Button } from '../../ui/button';
import { toBengaliNumber } from '../../../utils/bengali';
import { handleRestoreSearch, setRestoreCategoryFilter } from '../restoreManager';
import { CATEGORY_FILTERS, isCategoryActive } from '../data/categories';
import { useRestoreData } from '../data/useRestoreData';

export function RestoreFilters() {
  const { counts, activeCategory, searchQuery } = useRestoreData();
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
      <div className="flex flex-wrap gap-1.5">
        {CATEGORY_FILTERS.map((f) => (
          <Button
            key={f.value}
            size="sm"
            variant={isCategoryActive(activeCategory, f.value) ? 'default' : 'outline'}
            className="font-bold"
            onClick={() => setRestoreCategoryFilter(f.value)}
          >
            {f.label} ({toBengaliNumber(counts[f.countKey])})
          </Button>
        ))}
      </div>
      <div className="min-w-[220px] max-w-[320px] flex-1">
        <Input
          type="text"
          id="restore-search-input"
          className="h-8.5"
          placeholder="নাম, বিবরণ বা তারিখ দিয়ে খুঁজুন..."
          defaultValue={searchQuery}
          onChange={(e) => handleRestoreSearch(e.target.value)}
        />
      </div>
    </div>
  );
}

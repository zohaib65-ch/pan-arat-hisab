'use client';

import { cn } from '@/src/lib/utils';
import { Card } from '../../ui/card';
import { Input } from '../../ui/input';
import { DataTable } from '../../ui/data-table';
import { toBengaliNumber } from '../../../utils/bengali';
import { handleSuperAdminArotSearch, setSuperAdminStatusFilter } from '../superAdminManager';
import { useSuperAdminData } from '../data/useSuperAdminData';
import { arotColumns } from '../data/arotColumns';

const STATUS_FILTERS = [
  { value: 'all', label: 'সকল', activeClass: 'text-slate-900' },
  { value: 'active', label: 'সক্রিয়', activeClass: 'text-green-800' },
  { value: 'inactive', label: 'নিষ্ক্রিয়', activeClass: 'text-red-600' },
] as const;

export function ArotListSection() {
  const { activeTab, totalArotCount, searchQuery, statusFilter, filteredArots } = useSuperAdminData();
  return (
    <>
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
          আড়ত তালিকা
          <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-[13px] font-bold text-green-800">{toBengaliNumber(totalArotCount)}</span>
        </h2>
        {activeTab === 'arots' && (
          <div className="flex flex-wrap items-center gap-2.5">
            <Input
              type="text"
              id="sa-arot-search-input"
              className="h-9.5 w-65"
              placeholder="আড়ত নাম, কোড, মালিক বা অ্যাডমিন খুঁজুন..."
              value={searchQuery}
              onChange={(e) => handleSuperAdminArotSearch(e.target.value)}
            />
            <div className="inline-flex gap-1 rounded-md border border-slate-200 bg-slate-100 p-0.5">
              {STATUS_FILTERS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setSuperAdminStatusFilter(f.value)}
                  className={cn('rounded px-2.5 py-1 text-[12.5px] font-bold', statusFilter === f.value ? cn('bg-white', f.activeClass) : 'text-slate-600')}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {filteredArots.length === 0 ? (
        <Card className="px-5 py-9 text-center text-slate-500">
          <div className="text-base font-bold text-slate-700">কোনো আড়ত পাওয়া যায়নি</div>
          <div className="mt-1 text-[13px]">নতুন আড়ত যুক্ত করতে &quot;+ নতুন আড়ত তৈরি করুন&quot; বাটনে ক্লিক করুন।</div>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <DataTable columns={arotColumns} data={filteredArots} getRowKey={(a) => a.arotId} emptyText="" headerClassName="bg-slate-50" />
        </Card>
      )}
    </>
  );
}

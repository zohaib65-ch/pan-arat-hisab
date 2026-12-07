'use client';

import { useRef, useState } from 'react';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { NativeSelect } from '../../ui/native-select';
import { handleDagSearchInput, handleDagSearchKeyDown, setDagSearchQuery, setDagStaffFilter } from '../dagSomostiManager';
import { useDagSomostiData } from '../data/useDagSomostiData';

/** Search box (React-owned so typing never loses focus) + staff filter. */
export function DagSearchFilters() {
  const vm = useDagSomostiData();
  const [text, setText] = useState(vm.searchQuery);
  const inputRef = useRef<HTMLInputElement>(null);

  // A reset coming from elsewhere (e.g. the empty-state button) clears the box too.
  const [lastQuery, setLastQuery] = useState(vm.searchQuery);
  if (vm.searchQuery !== lastQuery) {
    setLastQuery(vm.searchQuery);
    if (vm.searchQuery === '') setText('');
  }

  const reset = () => {
    setText('');
    setDagSearchQuery('');
    inputRef.current?.focus();
  };

  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border-[1.5px] border-slate-300 bg-white px-4 py-3">
      <div className="flex min-w-[260px] flex-1 flex-wrap items-center gap-2.5">
        <div className="min-w-[200px] flex-1">
          <Input
            ref={inputRef}
            type="text"
            id="dag-search-input"
            className="text-[13.5px] font-semibold"
            placeholder="পাইকারের নাম, কোড বা মোবাইল দিয়ে খুঁজুন..."
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              handleDagSearchInput(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && text) {
                reset();
                return;
              }
              handleDagSearchKeyDown(e);
            }}
          />
        </div>
        <span id="dag-search-count-badge" className="whitespace-nowrap rounded-md border border-green-200 bg-green-50 px-2.5 py-1 text-[12.5px] font-bold text-green-800">
          {vm.searchCountText}
        </span>
        {text && (
          <Button size="sm" variant="outline" className="font-bold" onClick={reset}>
            রিসেট
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[13px] font-bold text-green-800">লেখক/স্টাফ ফিল্টার:</span>
        <div className="min-w-[160px]">
          <NativeSelect id="dag-staff-filter" className="h-9 text-[13px] font-bold" value={vm.staffFilter} onChange={(e) => setDagStaffFilter(e.target.value)}>
            <option value="all">সব স্টাফ (একত্রিত)</option>
            {vm.staffList.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>
    </div>
  );
}

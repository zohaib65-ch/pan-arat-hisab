'use client';

import { cn } from '@/src/lib/utils';
import { Button } from '../../ui/button';
import { Card } from '../../ui/card';
import { DataTable } from '../../ui/data-table';
import { MODULE_DEFINITIONS } from '../../../types/auth';
import {
  applyPermissionPreset,
  saveSelectedUserPermissions,
  setUsersRightTab,
  setWorkingStaffScopeAll,
  toggleAllowedStaffScopeName,
} from '../userPermissionManager';
import { useUsersData } from '../data/useUsersData';
import { PERMISSION_PRESETS, roleLabel } from '../data/presets';
import { getMatrixColumns } from '../data/matrixColumns';

export function PermissionPanel() {
  const { rightTab, selectedUser, permissions, staffScope } = useUsersData();
  return (
    <Card className="p-4">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-2.5">
        <div className="inline-flex gap-1 rounded-md border border-slate-200 bg-slate-100 p-0.5">
          <button
            type="button"
            onClick={() => setUsersRightTab('permissions')}
            className={cn('rounded px-3 py-1.5 text-[13px] font-bold', rightTab === 'permissions' ? 'bg-white text-slate-900' : 'text-slate-600')}
          >
            মডিউল অনুমতি ম্যাট্রিক্স
          </button>
        </div>
        {rightTab === 'permissions' && selectedUser && (
          <Button onClick={() => void saveSelectedUserPermissions()}>অনুমতি ও স্কোপ সংরক্ষণ করুন</Button>
        )}
      </div>
      {selectedUser && permissions && staffScope ? (
        <PermissionEditor />
      ) : (
        <div className="px-5 py-10 text-center text-sm text-slate-500">
          বাম পাশ থেকে একজন মডারেটর বা স্টাফ নির্বাচন করুন অথবা নতুন অ্যাকাউন্ট তৈরি করুন।
        </div>
      )}
    </Card>
  );
}

function PermissionEditor() {
  const { selectedUser, permissions, staffScope, staffNameCandidates } = useUsersData();
  if (!selectedUser || !permissions || !staffScope) return null;
  return (
    <>
      <div className="mb-3.5">
        <div className="text-base font-extrabold text-slate-900">
          {selectedUser.displayName}{' '}
          <span className="text-[13px] font-semibold text-slate-600">
            · {roleLabel(selectedUser.role, true)} · @{selectedUser.username}
          </span>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="text-[12.5px] font-bold text-slate-600">দ্রুত প্রিসেট:</span>
          {PERMISSION_PRESETS.map((p) => (
            <Button key={p.id} size="sm" variant="outline" className="h-7 px-2 font-bold" onClick={() => applyPermissionPreset(p.id)}>
              {p.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 text-[13px]">
        <DataTable
          columns={getMatrixColumns(selectedUser.role, permissions)}
          data={MODULE_DEFINITIONS}
          getRowKey={(mod) => mod.id}
          emptyText=""
          headerClassName="bg-slate-50"
        />
      </div>

      <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
        <div className="mb-2 text-sm font-extrabold text-slate-900">স্টাফ তথ্য দেখার পরিধি (Supervision Scope)</div>
        <div className="mb-2.5 flex flex-wrap gap-4.5">
          {[
            { value: true, label: 'সকল স্টাফের হিসাব দেখতে পারবে' },
            { value: false, label: 'নিজ এবং শুধুমাত্র নির্বাচিত স্টাফদের হিসাব দেখবে' },
          ].map((opt) => (
            <label key={String(opt.value)} className="flex cursor-pointer items-center gap-1.5 text-[13.5px] font-bold">
              <input
                type="radio"
                name="staff-scope-mode"
                checked={staffScope.canViewAllStaff === opt.value}
                onChange={() => setWorkingStaffScopeAll(opt.value)}
              />
              <span>{opt.label}</span>
            </label>
          ))}
        </div>
        {!staffScope.canViewAllStaff ? (
          <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-2">
            {staffNameCandidates.map((name) => (
              <label key={name} className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[12.5px] font-semibold">
                <input
                  type="checkbox"
                  checked={staffScope.allowedStaffNames.includes(name)}
                  onChange={(e) => toggleAllowedStaffScopeName(name, e.target.checked)}
                />
                <span>{name}</span>
              </label>
            ))}
          </div>
        ) : (
          <div className="text-[12.5px] text-slate-600">
            এই ব্যবহারকারী আড়তের সকল স্টাফের এন্ট্রি দেখতে ও তদারকি করতে পারবেন (অনুমোদিত মডিউল অনুযায়ী)।
          </div>
        )}
      </div>
    </>
  );
}

'use client';

import { cn } from '@/src/lib/utils';
import { Button } from '../../ui/button';
import { Card } from '../../ui/card';
import { toBengaliNumber } from '../../../utils/bengali';
import { openEditUserModal, selectManagedUser, toggleUserStatus } from '../userPermissionManager';
import { useUsersData } from '../data/useUsersData';
import { roleLabel } from '../data/presets';

export function UserRoster() {
  const { arotAdmins, teamUsers, selectedUserId } = useUsersData();
  return (
    <Card className="p-3.5">
      <div className="mb-2.5 text-[13px] font-extrabold text-slate-500">আড়ত অ্যাডমিন (সর্বোচ্চ নিয়ন্ত্রণ)</div>
      {arotAdmins.map((adm) => (
        <div key={adm.userId} className="mb-3 rounded-md border border-green-100 bg-green-50 px-3 py-2.5">
          <div className="text-sm font-extrabold text-green-900">{adm.displayName}</div>
          <div className="mt-0.5 text-xs text-green-800">
            ইউজার: <strong>{adm.username}</strong> · পূর্ণ ক্ষমতা (সকল মডিউল)
          </div>
        </div>
      ))}

      <div className="mb-2 border-t border-slate-200 pt-1.5 text-[13px] font-extrabold text-slate-900">
        মডারেটর ও স্টাফ ({toBengaliNumber(teamUsers.length)})
      </div>

      {teamUsers.length === 0 ? (
        <div className="px-3 py-5 text-center text-[13px] text-slate-500">এখনও কোনো মডারেটর বা স্টাফ তৈরি করা হয়নি।</div>
      ) : (
        <div className="flex flex-col gap-2">
          {teamUsers.map((u) => {
            const isActive = u.status === 'active';
            return (
              <div
                key={u.userId}
                onClick={() => selectManagedUser(u.userId)}
                className={cn(
                  'cursor-pointer rounded-md border-[1.5px] px-3 py-2.5',
                  u.userId === selectedUserId ? 'border-green-700 bg-green-50' : 'border-slate-200 bg-white'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-sm text-slate-900">{u.displayName}</strong>
                  <span className={cn('text-xs font-extrabold', isActive ? 'text-green-600' : 'text-red-600')}>{isActive ? 'সক্রিয়' : 'নিষ্ক্রিয়'}</span>
                </div>
                <div className="mt-0.5 text-xs text-slate-600">
                  {roleLabel(u.role)} · @{u.username} · {u.mobile || 'মোবাইল নেই'}
                </div>
                <div className="mt-2 flex gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-[11.5px]"
                    onClick={(e) => {
                      e.stopPropagation();
                      openEditUserModal(u.userId);
                    }}
                  >
                    তথ্য / পাসওয়ার্ড
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className={cn('h-7 px-2 text-[11.5px]', isActive ? 'text-red-600' : 'text-green-600')}
                    onClick={(e) => {
                      e.stopPropagation();
                      void toggleUserStatus(u.userId, isActive ? 'inactive' : 'active');
                    }}
                  >
                    {isActive ? 'নিষ্ক্রিয় করুন' : 'সক্রিয় করুন'}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

'use client';

import { KeyRound, LogOut, UserRound } from 'lucide-react';
import { useViewVersion } from '@/src/lib/viewStore';
import { callGlobal } from '../../lib/globalActions';
import { Button } from '../ui/button';
import { getHeaderAuthModel } from './navigation';

/** Logged-in user chip + account actions in the app header. */
export function HeaderAuthArea() {
  useViewVersion('header-auth');
  const user = getHeaderAuthModel();
  if (!user) return null;
  return (
    <div id="header-auth-user-area" className="flex min-w-0 items-center gap-1.5 print:hidden max-sm:w-full">
      <div className="flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-3">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-green-100 text-green-800">
          <UserRound className="size-4" aria-hidden />
        </span>
        <div className="flex min-w-0 flex-col leading-tight">
          <span className="truncate text-[12.5px] sm:max-w-[180px] font-bold text-slate-900">{user.displayName}</span>
          <span className="truncate text-[11px] font-bold text-green-700 sm:max-w-[220px]" title={user.roleLabel}>{user.roleLabel}</span>
        </div>
      </div>
      <Button
        size="icon"
        variant="outline"
        className="shrink-0 rounded-full"
        title="পাসওয়ার্ড পরিবর্তন"
        aria-label="পাসওয়ার্ড পরিবর্তন"
        onClick={() => callGlobal('openChangePasswordModal')}
      >
        <KeyRound className="size-4" aria-hidden />
      </Button>
      <Button
        size="icon"
        variant="outline"
        className="shrink-0 rounded-full border-red-200 text-red-700 hover:bg-red-50"
        title="লগআউট"
        aria-label="লগআউট"
        onClick={() => callGlobal('handleLogoutClick')}
      >
        <LogOut className="size-4" aria-hidden />
      </Button>
    </div>
  );
}

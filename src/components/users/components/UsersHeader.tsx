'use client';

import { Plus, RefreshCw } from 'lucide-react';
import { Button } from '../../ui/button';
import { openCreateUserModal, renderUsersView } from '../userPermissionManager';
import { useUsersData } from '../data/useUsersData';

export function UsersHeader() {
  const { arotName } = useUsersData();
  return (
    <header className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="m-0 text-[22px] font-extrabold text-slate-900">ব্যবহারকারী ও অনুমতি ব্যবস্থাপনা</h2>
        <div className="mt-0.5 text-[13.5px] text-slate-600">
          আড়ত: <strong>{arotName}</strong> · মডারেটর এবং স্টাফ অ্যাকাউন্ট তৈরি ও মডিউলভিত্তিক পূর্ণ নিয়ন্ত্রণ
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2.5 print:hidden">
        <Button variant="outline" className="gap-1.5" onClick={() => void renderUsersView()}>
          <RefreshCw className="size-4" aria-hidden /> রিফ্রেশ
        </Button>
        <Button className="gap-1.5" onClick={openCreateUserModal}>
          <Plus className="size-4" aria-hidden /> নতুন মডারেটর / স্টাফ
        </Button>
      </div>
    </header>
  );
}

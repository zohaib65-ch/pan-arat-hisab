'use client';

import { Plus, RefreshCw } from 'lucide-react';
import { Button } from '../../ui/button';
import { openCreateArotModal, renderSuperAdminView } from '../superAdminManager';

export function SuperAdminHeader() {
  return (
    <header className="mb-4.5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="m-0 text-[23px] font-extrabold text-slate-900">প্ল্যাটফর্ম সুপার অ্যাডমিন কনসোল</h2>
        <div className="mt-0.5 text-[13.5px] text-slate-600">
          সকল পান আড়ত অ্যাকাউন্ট নিয়ন্ত্রণ, অনুমোদন ও সিকিউরিটি তদারকি · কোনো আড়তের ব্যক্তিগত হিসাব এখানে প্রদর্শিত হয় না
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <Button variant="outline" className="gap-1.5" onClick={() => void renderSuperAdminView()}>
          <RefreshCw className="size-4" aria-hidden /> তথ্য রিফ্রেশ
        </Button>
        <Button className="gap-1.5" onClick={openCreateArotModal}>
          <Plus className="size-4" aria-hidden /> নতুন আড়ত তৈরি করুন
        </Button>
      </div>
    </header>
  );
}

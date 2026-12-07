'use client';

import { Settings, Shield } from 'lucide-react';
import { Badge } from '../../ui/badge';
import { Button } from '../../ui/button';
import { switchView } from '../../common/navigation';
import type { ChalanPermissionConfig } from '../../../types/index';
import { handleToggleModeratorPerm, toggleModeratorPermsPanel, type ChalanRoleBanner } from '../chalanManager';
import { useChalanHubData } from '../data/useChalanData';
import { cn } from '@/src/lib/utils';

const MOD_PERMISSIONS: Array<{ key: keyof ChalanPermissionConfig; label: string }> = [
  { key: 'canViewAllStaffChalan', label: 'সকল স্টাফের চালান দেখতে পারবে (View All Staff Chalan)' },
  { key: 'canCreateChalan', label: 'নতুন চালান তৈরি করতে পারবে (Create Chalan)' },
  { key: 'canEditChalan', label: 'চালান এডিট করতে পারবে (Edit Chalan)' },
  { key: 'canDeleteChalan', label: 'চালান বাতিল / মুছতে পারবে (Delete Chalan)' },
  { key: 'canPrintChalan', label: 'চালান প্রিন্ট করতে পারবে (Print Chalan)' },
];

export function HubHeader() {
  const vm = useChalanHubData();
  return (
    <>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4 border-b-2 border-green-300 pb-4">
        <div>
          <div className="mb-1.5">
            <RoleBanner banner={vm.roleBanner} />
          </div>
          <div className="mb-0.5 text-[13.5px] font-bold text-green-700">{vm.arotBannerLine}</div>
          <h2 className="text-2xl font-bold text-green-950">কেন্দ্রীয় আড়ত চালান ব্যবস্থাপনা ও আর্কাইভ</h2>
          <p className="text-[13.5px] text-slate-600">আড়তের সকল স্টাফের তৈরি করা বিক্রয় চালানের কেন্দ্রীয় ডিজিটাল সংরক্ষণ ও পুনঃমুদ্রণ</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {vm.isSuperAdmin && (
            <Button variant="outline" className="gap-1.5 font-bold" onClick={() => toggleModeratorPermsPanel()}>
              <Settings className="size-4" aria-hidden /> মডারেটর পারমিশন সেটিংস {vm.isModeratorPermsOpen ? '▲' : '▼'}
            </Button>
          )}
          <Button variant="secondary" className="font-bold" onClick={() => switchView('toka')}>
            ← দৈনিক টোকায় ফিরুন
          </Button>
        </div>
      </div>

      {vm.isSuperAdmin && vm.isModeratorPermsOpen && (
        <div className="mb-5 rounded-lg border-[1.5px] border-purple-300 bg-purple-50 px-5 py-4">
          <div className="mb-3 flex items-center justify-between border-b border-dashed border-purple-300 pb-2">
            <h4 className="m-0 flex items-center gap-1.5 text-[15px] font-extrabold text-purple-900">
              <Shield className="size-4" aria-hidden /> মডারেটর (Moderator) ভূমিকা পারমিশন নিয়ন্ত্রণ
            </h4>
            <span className="text-xs font-semibold text-purple-800">সুপার অ্যাডমিন দ্বারা সংরক্ষিত</span>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3.5">
            {MOD_PERMISSIONS.map((p) => (
              <label key={p.key} className="flex cursor-pointer items-center gap-2 text-[13px] font-bold text-purple-950">
                <input
                  type="checkbox"
                  className="size-[17px] cursor-pointer"
                  checked={Boolean(vm.modPerms[p.key])}
                  onChange={(e) => handleToggleModeratorPerm(p.key, e.currentTarget.checked)}
                />
                <span>{p.label}</span>
              </label>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

function RoleBanner({ banner }: { banner: ChalanRoleBanner }) {
  let badge: string;
  let badgeClass = 'bg-amber-100 text-amber-800 border border-amber-200';
  let note: string;
  let ok = true;
  if (banner.kind === 'admin') {
    badge = banner.label;
    note = 'আড়তের সকল স্টাফের কেন্দ্রীয় চালান সংরক্ষণাগার (View All Staff Chalan)';
  } else if (banner.kind === 'moderator') {
    badge = 'মডারেটর';
    badgeClass = 'bg-sky-600 text-white';
    ok = banner.canViewAll;
    note = banner.canViewAll
      ? 'অনুমতিপ্রাপ্ত: সকল স্টাফের চালান দর্শন সক্রিয় (View All Staff Chalan)'
      : 'অনুমতি নেই: শুধুমাত্র নিজস্ব চালান দর্শন (View Own Chalan)';
  } else {
    badge = `স্টাফ / লেখক: ${banner.staffName}`;
    badgeClass = 'bg-sky-100 text-sky-700 border border-sky-200';
    note = 'শুধুমাত্র আপনার তৈরি করা কাঁচির চালান (View Own Chalan)';
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge className={cn('px-2.5 py-1 text-[12.5px]', badgeClass)}>{badge}</Badge>
      <span
        className={cn(
          'rounded-[5px] border px-2 py-0.5 text-[13px] font-bold',
          ok ? 'border-green-300 bg-green-50 text-green-800' : 'border-amber-200 bg-amber-50 text-amber-700'
        )}
      >
        {note}
      </span>
    </div>
  );
}

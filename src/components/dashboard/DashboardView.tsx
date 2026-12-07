'use client';

import { Lock } from 'lucide-react';
import { useViewVersion } from '@/src/lib/viewStore';
import { Button } from '../ui/button';
import { switchView } from '../common/navigation';
import { useDashboardData } from './data/useDashboardData';
import { StaffDashboard } from './components/StaffDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { MultiKachiModalPortals } from './components/MultiKachiModalPortals';

const VIEW_CLASS =
  'dashboard-view hidden! [&.active]:block! print:[&&&]:hidden! print:[body.is-printing-kotiyan_&&&]:hidden! print:[body.is-printing-kotiyan-summary_&&&]:hidden! print:[body.is-printing-chalan_&&&&]:hidden! print:[body.is-printing-pos-memo_&&&&&]:hidden!';

export function DashboardView() {
  // The view stays empty until the app shell renders it for the first time (client only).
  const version = useViewVersion('dashboard');
  return (
    <div className={VIEW_CLASS} id="view-dashboard">
      {version > 0 && <DashboardScreen />}
      <MultiKachiModalPortals />
    </div>
  );
}

function DashboardScreen() {
  const vm = useDashboardData();
  if (vm.kind === 'denied') return <AccessDenied />;
  if (vm.kind === 'staff') return <StaffDashboard />;
  return <AdminDashboard />;
}

function AccessDenied() {
  return (
    <div className="mx-auto my-10 max-w-[600px] rounded-lg border-[1.5px] border-slate-300 bg-white px-5 py-10 text-center">
      <Lock className="mx-auto mb-3 size-10 text-slate-500" aria-hidden="true" />
      <h3 className="text-lg font-extrabold text-slate-900">অনুমতি প্রয়োজন</h3>
      <p className="mt-1.5 text-sm text-slate-500">লাইভ ড্যাশবোর্ড অ্যাক্সেস করার অনুমতি আপনার অ্যাকাউন্টে নেই।</p>
      <Button className="mt-4 print:hidden" onClick={() => switchView('toka')}>
        দৈনিক টোকায় ফিরুন
      </Button>
    </div>
  );
}

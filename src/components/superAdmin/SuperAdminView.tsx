'use client';

import { useViewVersion } from '@/src/lib/viewStore';
import { Card } from '../ui/card';
import { useSuperAdminData } from './data/useSuperAdminData';
import { SuperAdminHeader } from './components/SuperAdminHeader';
import { PlatformStats } from './components/PlatformStats';
import { ArotListSection } from './components/ArotListSection';
import { InspectionBanner } from './components/InspectionBanner';

export function SuperAdminView() {
  // Stays empty until the app shell renders it for the first time (client only).
  const version = useViewVersion('super_admin');
  return (
    <>
      <div className="super-admin-view no-print print:hidden! hidden [&.active]:block" id="view-super-admin">
        {version > 0 && <SuperAdminScreen />}
      </div>
      <InspectionBanner />
    </>
  );
}

function SuperAdminScreen() {
  const { status, error } = useSuperAdminData();
  if (status === 'denied') {
    return (
      <Card className="border-red-200 bg-red-50 p-8 text-center">
        <h3 className="text-lg font-extrabold text-red-800">অনুমতি নেই</h3>
        <p className="mt-1.5 text-sm text-red-900">এই কনসোল শুধুমাত্র প্ল্যাটফর্ম সুপার অ্যাডমিনের জন্য সংরক্ষিত।</p>
      </Card>
    );
  }
  if (status === 'loading') {
    return <div className="p-7 text-center font-semibold text-slate-600">সুপার অ্যাডমিন প্ল্যাটফর্ম তথ্য লোড হচ্ছে...</div>;
  }
  if (status === 'error') {
    return (
      <Card className="border-red-200 bg-red-50 p-6 text-red-800">
        <strong>লোড করতে সমস্যা হয়েছে:</strong> {error}
      </Card>
    );
  }
  return (
    <>
      <SuperAdminHeader />
      <PlatformStats />
      <ArotListSection />
    </>
  );
}

'use client';

import { useViewVersion } from '@/src/lib/viewStore';
import { Card } from '../ui/card';
import { useUsersData } from './data/useUsersData';
import { UsersHeader } from './components/UsersHeader';
import { UserRoster } from './components/UserRoster';
import { PermissionPanel } from './components/PermissionPanel';

export function UsersView() {
  // Stays empty until the app shell renders it for the first time (client only).
  const version = useViewVersion('users');
  return (
    <div className="users-view no-print print:hidden! hidden [&.active]:block" id="view-users">
      {version > 0 && <UsersScreen />}
    </div>
  );
}

function UsersScreen() {
  const { status, error } = useUsersData();
  if (status === 'denied') {
    return (
      <Card className="border-red-200 bg-red-50 p-7 text-center">
        <h3 className="text-lg font-extrabold text-red-800">অনুমতি নেই</h3>
        <p className="mt-1.5 text-sm text-red-900">
          ব্যবহারকারী ও অনুমতি ব্যবস্থাপনা শুধুমাত্র আড়ত অ্যাডমিন (অথবা অনুমোদিত সম্পাদনা মোডে সুপার অ্যাডমিন) ব্যবহার করতে পারবেন।
        </p>
      </Card>
    );
  }
  if (status === 'loading') {
    return <div className="p-7 text-center font-semibold text-slate-600">ব্যবহারকারী ও অনুমতি তালিকা লোড হচ্ছে...</div>;
  }
  if (status === 'error') {
    return (
      <Card className="border-red-200 bg-red-50 p-6 text-red-800">
        <strong>লোড করা যায়নি:</strong> {error}
      </Card>
    );
  }
  return (
    <>
      <UsersHeader />
      <div className="grid items-start gap-4 md:grid-cols-[minmax(290px,340px)_minmax(0,1fr)]">
        <UserRoster />
        <PermissionPanel />
      </div>
    </>
  );
}

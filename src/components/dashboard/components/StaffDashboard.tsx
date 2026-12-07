import { toBengaliNumber } from '../../../utils/bengali';
import { formatCurrency } from '../../../utils/calculations';
import { Button } from '../../ui/button';
import { switchView } from '../../common/navigation';
import { useDashboardData } from '../data/useDashboardData';
import { DashboardHeader } from './DashboardHeader';
import { DateFilterBar } from './DateFilterBar';
import { StatGrid } from './StatCard';

/** Personal dashboard for a logged-in staff member (only their own 4 metrics). */
export function StaffDashboard() {
  const vm = useDashboardData();
  if (vm.kind !== 'staff') return null;
  return (
    <div className="dashboard-content mx-auto max-w-[1300px] pb-[50px]" id="staff-dashboard-content">
      <DashboardHeader title="স্টাফ ড্যাশবোর্ড" subtitle={`${vm.arotName} • ${vm.staffDisplayName}-এর ব্যক্তিগত হিসাব সারাংশ`}>
        <span className="inline-flex items-center rounded-md border-[1.5px] border-green-300 bg-green-50 px-3 py-1.5 text-[13.5px] font-extrabold text-green-800">
          আজকের তারিখ: {vm.todayDate}
        </span>
        <Button onClick={() => switchView('toka')}>দৈনিক টোকায় যান</Button>
      </DashboardHeader>

      <DateFilterBar />

      <StatGrid
        id="staff-dashboard-summary-cards"
        cards={[
          { id: 'staff-dash-total-kachi', label: 'মোট কাচি', value: `${toBengaliNumber(vm.kachiCount)} টি`, hint: 'আমার নিজস্ব কাঁচি', accent: 'border-t-green-600', valueClass: 'text-green-900' },
          { id: 'staff-dash-total-entry', label: 'মোট এন্ট্রি', value: `${toBengaliNumber(vm.entryCount)} টি`, hint: 'আমার মোট এন্ট্রি', accent: 'border-t-sky-600', valueClass: 'text-sky-600' },
          { id: 'staff-dash-total-bira', label: 'মোট বীরা', value: `${toBengaliNumber(vm.totalBira)} বীড়া`, hint: 'আমার মোট পানের পরিমাণ', accent: 'border-t-amber-600', valueClass: 'text-amber-700' },
          { id: 'staff-dash-total-taka', label: 'মোট টাকা', value: formatCurrency(vm.totalTaka), hint: 'আমার মোট বিক্রি', accent: 'border-t-green-700', valueClass: 'text-green-700', hintClass: 'text-green-800' },
        ]}
      />
    </div>
  );
}

import { Circle, RefreshCw } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { toBengaliNumber } from '../../../utils/bengali';
import { formatCurrency } from '../../../utils/calculations';
import { Button } from '../../ui/button';
import { switchView } from '../../common/navigation';
import { handleTriggerSyncQueue } from '../adminDashboardManager';
import { useAdminDashboardData } from '../data/useDashboardData';
import { DashboardHeader } from './DashboardHeader';
import { DateFilterBar } from './DateFilterBar';
import { StatGrid } from './StatCard';
import { SystemHealthPanel } from './SystemHealthPanel';
import { KotiyanAggregationCard } from './KotiyanAggregationCard';
import { StaffMatrixSection } from './StaffMatrixSection';
import { KachiBreakdownSection } from './KachiBreakdownSection';

export function AdminDashboard() {
  const vm = useAdminDashboardData();
  return (
    <div className="dashboard-content mx-auto max-w-[1400px] pb-[50px]">
      <DashboardHeader title="অ্যাডমিন লাইভ ড্যাশবোর্ড ও স্টাফ মনিটরিং" subtitle={`${vm.aratName} • রিয়েল-টাইম কাচি, স্টাফ ও ডাটাবেস নিরাপত্তা কেন্দ্র`}>
        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-md border-[1.5px] px-3 py-1.5 text-[13.5px] font-extrabold',
            vm.isOnline ? 'border-green-300 bg-green-50 text-green-800' : 'border-red-300 bg-red-50 text-red-700'
          )}
        >
          <Circle className={cn('size-2.5', vm.isOnline ? 'fill-green-600 text-green-600' : 'fill-red-600 text-red-600')} aria-hidden="true" />
          {vm.isOnline ? 'অনলাইন (Online)' : 'অফলাইন (Offline)'}
        </span>
        <Button variant="outline" className="gap-1.5 border-green-600 font-bold text-green-800" onClick={handleTriggerSyncQueue} title="সিঙ্ক কিউতে থাকা পরিবর্তনসমূহ প্রসেস করুন">
          <RefreshCw className="size-4" aria-hidden="true" /> সিঙ্ক কিউ প্রসেস ({toBengaliNumber(vm.pendingSyncCount)})
        </Button>
        <Button onClick={() => switchView('toka')}>দৈনিক টোকায় যান</Button>
      </DashboardHeader>

      <SystemHealthPanel />
      <DateFilterBar />

      <StatGrid
        cards={[
          { id: 'dash-summary-kachi-count', label: 'মোট সক্রিয় কাঁচি', value: `${toBengaliNumber(vm.kachiCount)} টি`, hint: `কার্যরত স্টাফ: ${toBengaliNumber(vm.activeStaffCount)} জন`, accent: 'border-t-green-600', valueClass: 'text-green-900' },
          { id: 'dash-summary-row-count', label: vm.dateFilter.mode === 'today' ? 'আজকের মোট এন্ট্রি / সারি' : 'মোট এন্ট্রি / সারি', value: `${toBengaliNumber(vm.totalRows)} টি`, hint: 'সব কাঁচি সমন্বিত', accent: 'border-t-sky-600', valueClass: 'text-sky-600' },
          { id: 'dash-summary-bira-count', label: 'মোট পানের পরিমাণ (বীড়া)', value: `${toBengaliNumber(vm.totalBira)} বীড়া`, hint: 'সব স্টাফের কাঁচি মিলে', accent: 'border-t-amber-600', valueClass: 'text-amber-700' },
          { id: 'dash-summary-taka-count', label: 'মোট বিক্রি (টাকা)', value: formatCurrency(vm.totalTaka), hint: 'সুপার অ্যাডমিন ফাইনাল মোট', accent: 'border-t-green-700', valueClass: 'text-green-700', hintClass: 'text-green-800' },
        ]}
      />

      <KotiyanAggregationCard />
      <StaffMatrixSection />
      <KachiBreakdownSection />
    </div>
  );
}

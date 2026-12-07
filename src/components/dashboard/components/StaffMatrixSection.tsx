import { Users } from 'lucide-react';
import { DataTable } from '../../ui/data-table';
import { Button } from '../../ui/button';
import { openAssignStaffModal } from '../adminDashboardManager';
import { useAdminDashboardData } from '../data/useDashboardData';
import { STAFF_COLUMNS } from '../data/staffColumns';
import { SectionTitle } from './SectionTitle';

/** Staff & kachi allocation matrix. */
export function StaffMatrixSection() {
  const vm = useAdminDashboardData();
  return (
    <section className="mb-6 rounded-lg border-[1.5px] border-slate-300 bg-white px-5 py-[18px] shadow-sm">
      <SectionTitle
        icon={Users}
        title="স্টাফ ও কাঁচি বণ্টন ম্যাট্রিক্স (১০–২০ জন স্টাফ সমর্থন)"
        description="প্রত্যেক স্টাফ কেবল নিজের বরাদ্দকৃত কাচিতে লিখতে পারেন; অ্যাডমিন ড্যাশবোর্ডে সবার হিসাব আলাদাভাবে মনিটর হয়।"
      >
        <Button size="sm" variant="outline" className="border-green-300 bg-green-50 font-bold text-green-800 print:hidden" onClick={() => openAssignStaffModal()}>
          + কাঁচি স্টাফ বরাদ্দ পরিবর্তন
        </Button>
      </SectionTitle>
      <DataTable
        columns={STAFF_COLUMNS}
        data={vm.staffStats}
        getRowKey={(s) => s.staffName}
        emptyText="কোনো স্টাফ নেই"
        headerClassName="bg-slate-50 [&_th]:text-green-900"
      />
    </section>
  );
}

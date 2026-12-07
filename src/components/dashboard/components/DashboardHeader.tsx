import type { ReactNode } from 'react';
import { ChartColumn } from 'lucide-react';

export function DashboardHeader({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <header className="mb-4 flex flex-col gap-3 rounded-lg border-[1.5px] border-green-300 bg-white px-5 py-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-2.5">
        <ChartColumn className="size-[26px] shrink-0 text-green-800" aria-hidden="true" />
        <div>
          <h2 className="m-0 text-[22px] font-extrabold text-green-900">{title}</h2>
          <div className="mt-0.5 text-[13px] font-bold text-green-700">{subtitle}</div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2.5 print:hidden">{children}</div>
    </header>
  );
}

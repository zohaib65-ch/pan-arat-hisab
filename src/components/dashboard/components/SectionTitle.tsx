import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

/** Section heading row: icon + title + description on the left, actions on the right. */
export function SectionTitle({ icon: Icon, title, description, children }: { icon: LucideIcon; title: string; description?: string; children?: ReactNode }) {
  return (
    <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5 border-b-[1.5px] border-slate-100 pb-2.5">
      <div>
        <h3 className="m-0 flex items-center gap-1.5 text-[17px] font-extrabold text-green-900">
          <Icon className="size-[18px]" aria-hidden="true" />
          <span>{title}</span>
        </h3>
        {description && <p className="mt-0.5 text-[12.5px] text-slate-500">{description}</p>}
      </div>
      {children}
    </div>
  );
}

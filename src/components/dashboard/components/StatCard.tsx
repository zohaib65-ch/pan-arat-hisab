import { cn } from '@/src/lib/utils';

export interface StatCardProps {
  id?: string;
  label: string;
  value: string;
  hint: string;
  accent: string;
  valueClass: string;
  hintClass?: string;
}

/** Summary tile with a coloured top border. */
export function StatCard({ id, label, value, hint, accent, valueClass, hintClass }: StatCardProps) {
  return (
    <div className={cn('rounded-lg border-[1.5px] border-t-[3.5px] border-slate-300 bg-white px-4 py-3.5 shadow-sm', accent)}>
      <div className="text-xs font-bold text-slate-500">{label}</div>
      <div id={id} className={cn('mt-0.5 text-2xl font-extrabold', valueClass)}>
        {value}
      </div>
      <div className={cn('mt-0.5 text-[11.5px] text-slate-500', hintClass)}>{hint}</div>
    </div>
  );
}

export function StatGrid({ id, cards }: { id?: string; cards: StatCardProps[] }) {
  return (
    <section id={id} className="mb-6 grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3.5">
      {cards.map((c) => (
        <StatCard key={c.label} {...c} />
      ))}
    </section>
  );
}

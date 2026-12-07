'use client';

import type { ReactNode } from 'react';
import { cn } from '@/src/lib/utils';
import { Button } from '../../ui/button';

export function LoadMore({ className, onClick, children }: { className: string; onClick: () => void; children: ReactNode }) {
  return (
    <div className="border-t border-slate-200 bg-slate-50 p-2.5 text-center print:hidden">
      <Button size="sm" variant="outline" className={cn('font-bold', className)} onClick={onClick}>
        {children}
      </Button>
    </div>
  );
}

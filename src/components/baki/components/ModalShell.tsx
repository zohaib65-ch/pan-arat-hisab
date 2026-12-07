'use client';

import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { Button } from '../../ui/button';

/**
 * Overlay used by the baki modals. Open/close is driven by the managers toggling the
 * `.active` class on the element with `id`, so the id must stay stable.
 */
export function ModalShell({
  id,
  title,
  onClose,
  closeOnBackdrop = false,
  className,
  headerClassName,
  footer,
  children,
}: {
  id: string;
  title: ReactNode;
  onClose: () => void;
  closeOnBackdrop?: boolean;
  className?: string;
  headerClassName?: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      id={id}
      className="modal-overlay fixed inset-0 z-999 hidden items-center justify-center bg-slate-900/45 p-4 [&.active]:flex print:hidden!"
      onClick={closeOnBackdrop ? (e) => e.target === e.currentTarget && onClose() : undefined}
    >
      <div className={cn('flex max-h-[90vh] w-full max-w-115 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl', className)}>
        <div className={cn('flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5', headerClassName)}>
          <div className="min-w-0 text-lg font-bold text-slate-900">{title}</div>
          <Button variant="ghost" size="icon" className="size-8 shrink-0 text-slate-500" onClick={onClose} title="বন্ধ করুন" aria-label="বন্ধ করুন">
            <X className="size-4" aria-hidden />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

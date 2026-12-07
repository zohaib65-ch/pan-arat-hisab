'use client';

import type { ReactNode } from 'react';
import { cn } from '@/src/lib/utils';
import { Input, type InputProps } from '../../ui/input';
import { Label } from '../../ui/label';

/** Shared bits of the login / first-run setup cards. */
export function AuthBrand({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-5 flex items-center gap-3 border-b border-slate-200 pb-4">
      <div
        translate="no"
        className="notranslate flex size-11 shrink-0 select-none items-center justify-center overflow-hidden whitespace-nowrap rounded-lg bg-[#14532d] text-[21px] font-extrabold text-white"
      >
        পান
      </div>
      <div>
        <h1 className="m-0 text-xl font-extrabold leading-tight text-slate-900">{title}</h1>
        <div className="mt-0.5 text-[13px] font-semibold text-slate-600">{subtitle}</div>
      </div>
    </div>
  );
}

const BANNER_TONE = {
  error: 'border-red-200 bg-red-50 text-red-800',
  success: 'border-green-200 bg-green-50 text-green-800',
  info: 'border-slate-300 bg-slate-50 text-slate-700',
};

export function AuthBanner({ text, type }: { text: string; type: keyof typeof BANNER_TONE }) {
  return <div className={cn('mb-4 rounded-lg border px-3.5 py-2.5 text-[13.5px] font-semibold', BANNER_TONE[type])}>{text}</div>;
}

export function AuthError({ id, message }: { id: string; message: string }) {
  if (!message) return <div id={id} className="hidden" />;
  return (
    <div id={id} className="mb-3.5 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-[13.5px] font-semibold text-red-700">
      {message}
    </div>
  );
}

export function AuthField({ id, label, required, children, ...input }: InputProps & { id: string; label: ReactNode; children?: ReactNode }) {
  return (
    <div>
      <Label htmlFor={id} className="mb-1 block text-[12.5px] font-bold text-slate-700">
        {label} {required && <span className="text-red-600">*</span>}
      </Label>
      {children ?? <Input id={id} required={required} className="h-9.5" {...input} />}
    </div>
  );
}

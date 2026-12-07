'use client';

import * as React from 'react';
import { CalendarDays } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { toBengaliNumber, toCanonicalDateKey } from '@/src/utils/bengali';
import type { Matcher } from 'react-day-picker';
import { Calendar } from './calendar';
import { Input, type InputProps } from './input';
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from './popover';

const pad = (n: number) => String(n).padStart(2, '0');

/** "YYYY-MM-DD" (or any format toCanonicalDateKey understands) → local Date. */
function parseDate(value: string | undefined | null): Date | undefined {
  const key = toCanonicalDateKey(value ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return undefined;
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

const toIsoKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toDmy = (d: Date, bengali: boolean) => {
  const text = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  return bengali ? toBengaliNumber(text) : text;
};

function DateCalendar({ selected, min, max, onPick }: { selected?: Date; min?: string; max?: string; onPick: (d: Date) => void }) {
  const minDate = parseDate(min);
  const maxDate = parseDate(max);
  const disabled: Matcher[] = [];
  if (minDate) disabled.push({ before: minDate });
  if (maxDate) disabled.push({ after: maxDate });
  return (
    <Calendar
      mode="single"
      required
      selected={selected}
      defaultMonth={selected}
      disabled={disabled}
      onSelect={(d) => d && onPick(d)}
      autoFocus
    />
  );
}

interface DatePickerProps {
  id?: string;
  /** "YYYY-MM-DD" */
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  placeholder?: string;
  title?: string;
  className?: string;
}

/**
 * shadcn date picker for ISO ("YYYY-MM-DD") values.
 * A hidden input keeps `id` so legacy code that reads `getElementById(id).value` keeps working.
 */
export function DatePicker({ id, value, onChange, min, max, placeholder = 'তারিখ বাছুন', title, className }: DatePickerProps) {
  const [open, setOpen] = React.useState(false);
  const selected = parseDate(value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title={title}
          className={cn(
            'inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 text-left text-[13px] font-bold text-slate-900 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803d]',
            !selected && 'text-slate-400',
            className
          )}
        >
          <CalendarDays className="size-4 shrink-0 text-green-700" aria-hidden />
          {selected ? toDmy(selected, true) : placeholder}
        </button>
      </PopoverTrigger>
      {id && <input type="hidden" id={id} value={value} readOnly />}
      <PopoverContent>
        <DateCalendar
          selected={selected}
          min={min}
          max={max}
          onPick={(d) => {
            onChange(toIsoKey(d));
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

interface DateInputProps extends Omit<InputProps, 'type'> {
  /** Called with "DD/MM/YYYY" (Bengali digits) after a day is picked from the calendar. */
  onDateSelect?: (value: string) => void;
  wrapperClassName?: string;
}

/**
 * Typeable DD/MM/YYYY text field with a shadcn calendar button.
 * Works controlled or uncontrolled: picking a day writes the real input value and fires
 * native input/change events, so React onChange handlers and legacy DOM readers both see it.
 */
export const DateInput = React.forwardRef<HTMLInputElement, DateInputProps>(
  ({ onDateSelect, wrapperClassName, className, ...props }, ref) => {
    const innerRef = React.useRef<HTMLInputElement>(null);
    React.useImperativeHandle(ref, () => innerRef.current as HTMLInputElement);
    const [open, setOpen] = React.useState(false);
    const [selected, setSelected] = React.useState<Date | undefined>();

    const pick = (d: Date) => {
      const el = innerRef.current;
      const text = toDmy(d, true);
      if (el) {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        setter?.call(el, text);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
      setOpen(false);
      onDateSelect?.(text);
    };

    return (
      <Popover
        open={open}
        onOpenChange={(next) => {
          if (next) setSelected(parseDate(innerRef.current?.value));
          setOpen(next);
        }}
      >
        <PopoverAnchor asChild>
          <div className={cn('relative inline-flex items-center', wrapperClassName)}>
            <Input ref={innerRef} type="text" autoComplete="off" className={cn('pr-9', className)} {...props} />
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label="ক্যালেন্ডার খুলুন"
                className="absolute right-1 inline-flex size-7 items-center justify-center rounded text-green-700 hover:bg-green-50"
              >
                <CalendarDays className="size-4" aria-hidden />
              </button>
            </PopoverTrigger>
          </div>
        </PopoverAnchor>
        <PopoverContent align="end">
          <DateCalendar selected={selected} min={props.min as string | undefined} max={props.max as string | undefined} onPick={pick} />
        </PopoverContent>
      </Popover>
    );
  }
);
DateInput.displayName = 'DateInput';

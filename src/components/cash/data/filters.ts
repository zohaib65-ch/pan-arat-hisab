import type { CashDateMode, ExpenseTab } from '../cashKhataManager';

export const DATE_MODES: { mode: CashDateMode; label: string }[] = [
  { mode: 'today', label: 'আজকের হিসাব' },
  { mode: 'month', label: 'চলতি মাসের হিসাব' },
  { mode: 'all', label: 'সারাজীবনের হিসাব' },
];

export const EXPENSE_TAB_STYLES: { tab: ExpenseTab; active: string; idle: string }[] = [
  { tab: 'all', active: 'bg-rose-800 text-white border-rose-800', idle: 'text-rose-800 border-rose-300' },
  { tab: 'daily', active: 'bg-rose-700 text-white border-rose-700', idle: 'text-rose-700 border-rose-300' },
  { tab: 'howlad', active: 'bg-amber-700 text-white border-amber-700', idle: 'text-amber-700 border-amber-200' },
  { tab: 'chalan_payment', active: 'bg-purple-800 text-white border-purple-800', idle: 'text-purple-800 border-purple-200' },
];

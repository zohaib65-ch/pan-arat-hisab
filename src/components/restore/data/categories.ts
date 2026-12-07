import type { DeletedItem } from '../../../services/storage/storageService';
import type { RestoreCategory, RestoreViewModel } from '../restoreManager';

export const CATEGORY_FILTERS: { value: RestoreCategory; countKey: keyof RestoreViewModel['counts']; label: string }[] = [
  { value: 'all', countKey: 'all', label: 'সকল' },
  { value: 'row', countKey: 'row', label: 'টোকা সারি' },
  { value: 'kachi', countKey: 'kachi', label: 'কাঁচি' },
  { value: 'cash_receipt', countKey: 'cash_receipt', label: 'ক্যাশ জমা' },
  { value: 'cash_expense', countKey: 'cash_expense', label: 'ক্যাশ খরচ' },
  { value: 'due', countKey: 'due', label: 'বাকি ও জমা' },
];

export function isCategoryActive(active: RestoreCategory, value: RestoreCategory): boolean {
  if (value === 'due') return active === 'due' || active === 'payment';
  return active === value;
}

const TYPE_BADGES: Partial<Record<DeletedItem['type'], { label: string; className: string }>> = {
  row: { label: 'টোকা সারি', className: 'bg-amber-100 text-amber-800 border-amber-200' },
  kachi: { label: 'কাঁচি', className: 'bg-red-100 text-red-800 border-red-300' },
  cash_receipt: { label: 'ক্যাশ জমা', className: 'bg-green-100 text-green-800 border-green-200' },
  cash_expense: { label: 'ক্যাশ খরচ', className: 'bg-slate-100 text-slate-600 border-slate-300' },
};
const DEFAULT_BADGE = { label: 'বাকি/জমা', className: 'bg-violet-100 text-violet-800 border-violet-200' };

export function getTypeBadge(type: DeletedItem['type']) {
  return TYPE_BADGES[type] ?? DEFAULT_BADGE;
}

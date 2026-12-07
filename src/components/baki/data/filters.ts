import type { DueStatusFilter } from '../../../types/index';
import type { BakiDateRangeOption, BakiViewModel } from '../bakiManager';

type Summary = BakiViewModel['summary'];

export const BAKI_STATUS_FILTERS: { status: DueStatusFilter; label: string; count: (s: Summary, total: number) => number }[] = [
  { status: 'all', label: 'সকল', count: (_s, total) => total },
  { status: 'unpaid', label: 'আনপেইড', count: (s) => s.unpaidCount },
  { status: 'partial', label: 'আংশিক পেইড', count: (s) => s.partialCount },
  { status: 'cleared', label: 'ক্লিয়ার', count: (s) => s.clearedCount },
];

export const BAKI_DATE_OPTIONS: { option: BakiDateRangeOption; label: string }[] = [
  { option: 'current_month', label: 'চলতি মাসের হিসাব' },
  { option: 'custom', label: 'কাস্টম তারিখ' },
  { option: 'lifetime', label: 'সারাজীবনের হিসাব' },
];

import type { DeletedItem } from '../../../services/storage/storageService';
import { toBengaliNumber } from '../../../utils/bengali';

export function formatDeletedAt(deletedAt: string | number | undefined, fallback = '—'): string {
  return deletedAt ? new Date(deletedAt).toLocaleString('bn-BD') : fallback;
}

export function formatAmountOrQty(item: DeletedItem): string {
  if (item.amount !== undefined) return `৳ ${toBengaliNumber(item.amount.toLocaleString('en-US'))}`;
  if (item.quantity !== undefined) return `${toBengaliNumber(item.quantity)} বিরা`;
  return '—';
}

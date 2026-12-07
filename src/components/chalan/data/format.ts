import { formatCurrencyBengali } from '../chalanManager';

export const taka = (n: number) => `৳ ${formatCurrencyBengali(n)}`;

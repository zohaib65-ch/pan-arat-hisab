import { formatPrintNumberBengali } from '../../../utils/bengali';

export const taka = (n: number) => `৳ ${formatPrintNumberBengali(n)}`;

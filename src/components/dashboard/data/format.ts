import { formatPrintNumberBengali } from '../../../utils/bengali';

export const taka = (n: number | string | undefined) => `৳ ${formatPrintNumberBengali(n)}`;

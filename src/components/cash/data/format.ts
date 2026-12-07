import { toBengaliNumber } from '../../../utils/bengali';

export const taka = (n: number) => `৳ ${toBengaliNumber(n.toLocaleString('en-US'))}`;

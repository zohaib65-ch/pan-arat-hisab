import { toBengaliNumber } from '../../../utils/bengali';

/** "৳ ১,২৩৪" style amount. */
export const taka = (n: number) => `৳ ${toBengaliNumber(n.toLocaleString('en-US'))}`;

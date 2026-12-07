import { useViewVersion } from '@/src/lib/viewStore';
import { getCashViewModel } from '../cashKhataManager';

/** Current cash-book data; re-renders the caller whenever the cash data changes. */
export function useCashData() {
  useViewVersion('cash');
  return getCashViewModel();
}

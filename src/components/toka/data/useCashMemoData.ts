import { useViewVersion } from '@/src/lib/viewStore';
import { getCashMemoModalViewModel } from '../customerCashMemoManager';

/** Cash-memo modal state; re-renders on search, selection, date filter, paper size and print state changes. */
export function useCashMemoData() {
  useViewVersion('toka-memo');
  return getCashMemoModalViewModel();
}

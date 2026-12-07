import { useViewVersion } from '@/src/lib/viewStore';
import { getCustomerViewModel } from '../customerManager';

/** Current customer-list data; re-renders the caller whenever it changes. */
export function useCustomerData() {
  useViewVersion('customer');
  return getCustomerViewModel();
}

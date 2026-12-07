import { useViewVersion } from '@/src/lib/viewStore';
import { getChalanHubViewModel, getChalanScreenState, getChalanSheetViewModel } from '../chalanManager';

/** Which sub-view (hub / sheet) is active; re-renders whenever the chalan screen changes. */
export function useChalanScreen() {
  useViewVersion('chalan');
  return getChalanScreenState();
}

/** Archive (hub) data: filters, permissions, records and totals. */
export function useChalanHubData() {
  useViewVersion('chalan');
  return getChalanHubViewModel();
}

/** Working sheet data for the selected kachi (null when none is resolved). */
export function useChalanSheetData() {
  useViewVersion('chalan');
  return getChalanSheetViewModel();
}

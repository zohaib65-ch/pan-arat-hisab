import { useViewVersion } from '@/src/lib/viewStore';
import { getInspectionBannerModel, getSuperAdminViewModel } from '../superAdminManager';

/** Super admin console data; re-renders the caller whenever the console is invalidated. */
export function useSuperAdminData() {
  useViewVersion('super_admin');
  return getSuperAdminViewModel();
}

export function useInspectionBanner() {
  useViewVersion('inspection-banner');
  return getInspectionBannerModel();
}

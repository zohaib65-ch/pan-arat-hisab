import { useViewVersion } from '@/src/lib/viewStore';
import { getDashboardViewModel, getMultiKachiModalViewModel, type DashboardViewModel } from '../adminDashboardManager';

let cache: { version: number; vm: DashboardViewModel } | null = null;

/** The view model is shared by many sections; compute it once per dashboard version. */
function getCachedDashboardViewModel(version: number): DashboardViewModel {
  if (!cache || cache.version !== version) {
    cache = { version, vm: getDashboardViewModel() };
  }
  return cache.vm;
}

/** Current dashboard data; re-renders the caller whenever the dashboard is invalidated. Computed once per version. */
export function useDashboardData(): DashboardViewModel {
  return getCachedDashboardViewModel(useViewVersion('dashboard'));
}

/** Narrowed variant for sections that only render on the admin dashboard. */
export function useAdminDashboardData() {
  const vm = useDashboardData();
  if (vm.kind !== 'admin') throw new Error('Admin dashboard data requested outside admin dashboard');
  return vm;
}

export function useMultiKachiModalData() {
  useViewVersion('dashboard-modal');
  return getMultiKachiModalViewModel();
}

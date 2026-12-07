import { useViewVersion } from '@/src/lib/viewStore';
import { getAuthScreenViewModel } from '../authViewManager';

/** Auth screen state; re-renders the caller whenever the auth view is invalidated. */
export function useAuthScreenData() {
  const version = useViewVersion('auth');
  const vm = getAuthScreenViewModel();
  // Before the first client update, always show the boot placeholder (matches SSR).
  return version === 0 ? { ...vm, mode: 'booting' as const } : vm;
}

import { useViewVersion } from '@/src/lib/viewStore';
import { getUsersViewModel } from '../userPermissionManager';

/** Users & permissions data; re-renders the caller whenever the users view is invalidated. */
export function useUsersData() {
  useViewVersion('users');
  return getUsersViewModel();
}

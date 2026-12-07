import { useViewVersion } from '@/src/lib/viewStore';
import { getBackupDiagnosticsState, getPendingRestoreItems, getRestoreViewModel } from '../restoreManager';

/** Restore screen data; re-renders the caller whenever the restore view is invalidated. */
export function useRestoreData() {
  useViewVersion('restore');
  return getRestoreViewModel();
}

export function useBackupDiagnostics() {
  useViewVersion('restore-backup');
  return getBackupDiagnosticsState();
}

export function usePendingRestoreItems() {
  useViewVersion('restore-modal');
  return getPendingRestoreItems();
}

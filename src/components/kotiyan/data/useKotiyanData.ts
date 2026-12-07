import { useViewVersion } from '@/src/lib/viewStore';
import { getKotiyanModalState, getKotiyanViewModel, KOTIYAN_MODAL_VIEW } from '../kotiyanManager';

/** Current Kotiyan screen data; re-renders the caller whenever the Kotiyan view is invalidated. */
export function useKotiyanData() {
  useViewVersion('kotiyan');
  return getKotiyanViewModel();
}

/** Current Kotiyan modal state; re-renders the caller whenever a Kotiyan modal changes. */
export function useKotiyanModalState() {
  useViewVersion(KOTIYAN_MODAL_VIEW);
  return getKotiyanModalState();
}

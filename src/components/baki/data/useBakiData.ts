import { useHydrated, useViewVersion } from '@/src/lib/viewStore';
import { getBakiModalViewModel, getBakiSearchText, getBakiViewModel } from '../bakiManager';
import { getLegacyImportViewModel } from '../legacyImportManager';

/** Current baki view data; re-renders the caller whenever it changes. */
export function useBakiData() {
  useViewVersion('baki');
  return getBakiViewModel();
}

/** Search box text (updates on every keystroke, independent of the debounced list). */
export function useBakiSearchText() {
  useViewVersion('baki-search');
  return getBakiSearchText();
}

/** Data for the baki ledger / delete / quick-entry modals. */
export function useBakiModalData() {
  useViewVersion('baki-modal');
  const hydrated = useHydrated();
  const vm = getBakiModalViewModel();
  // Modals are server-rendered; customers come from browser storage, so keep the list empty until hydrated.
  return hydrated ? vm : { ...vm, customers: [] };
}

/** Data for the legacy (copy-paste) import modal and its result modal. */
export function useLegacyImportData() {
  useViewVersion('baki-import');
  return getLegacyImportViewModel();
}

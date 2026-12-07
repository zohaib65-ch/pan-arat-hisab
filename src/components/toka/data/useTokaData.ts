import { useViewVersion } from '@/src/lib/viewStore';
import {
  getTokaAutocompleteState,
  getTokaFilterUiState,
  getTokaPermissions,
  getTokaViewModel,
} from '../tokaManager';

/** Kachi list data; re-renders whenever renderToka() / a row add / a layout toggle runs. */
export function useTokaData() {
  useViewVersion('toka');
  return getTokaViewModel();
}

/** Toka filter + layout segmented-control state. */
export function useTokaFilterState() {
  useViewVersion('toka-filters');
  return getTokaFilterUiState();
}

/** Permissions for header buttons; null before the first client render (SSR keeps the default markup). */
export function useTokaHeaderPermissions() {
  const version = useViewVersion('toka');
  return version > 0 ? getTokaPermissions() : null;
}

/** Autocomplete state, scoped to one row (null when the open dropdown belongs to another row). */
export function useTokaAutocomplete(rowId: string) {
  useViewVersion('toka-ac');
  const state = getTokaAutocompleteState();
  return state && state.rowId === rowId ? state : null;
}

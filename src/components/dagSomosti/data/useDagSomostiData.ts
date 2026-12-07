import { useViewVersion } from '@/src/lib/viewStore';
import { getDagSomostiViewModel, type DagSomostiViewModel } from '../dagSomostiManager';

let cache: { version: number; vm: DagSomostiViewModel } | null = null;

/** The view model is shared by many sections; compute it once per view version. */
function getCachedDagViewModel(version: number): DagSomostiViewModel {
  if (!cache || cache.version !== version) {
    cache = { version, vm: getDagSomostiViewModel() };
  }
  return cache.vm;
}

/** Current Dag Somosti data; re-renders the caller whenever the view is invalidated. */
export function useDagSomostiData(): DagSomostiViewModel {
  return getCachedDagViewModel(useViewVersion('dag_somosti'));
}

/**
 * Bridge between the imperative services and React views.
 * Calling `invalidateView('cash')` makes every React component that uses `useViewVersion('cash')` re-render.
 */
import { useSyncExternalStore } from 'react';

const versions = new Map<string, number>();
const listeners = new Map<string, Set<() => void>>();

export function invalidateView(view: string): void {
  versions.set(view, (versions.get(view) ?? 0) + 1);
  listeners.get(view)?.forEach((l) => l());
}

export function useViewVersion(view: string): number {
  return useSyncExternalStore(
    (cb) => {
      let set = listeners.get(view);
      if (!set) listeners.set(view, (set = new Set()));
      set.add(cb);
      return () => set!.delete(cb);
    },
    () => versions.get(view) ?? 0,
    () => 0
  );
}

const noopSubscribe = () => () => {};

/** false during SSR and the hydration render, true afterwards — gate browser-only data (localStorage etc.) with it. */
export function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import type { ViewType } from '../types';

/**
 * Screens are real Next.js routes: app/(app)/<screen>/page.tsx.
 * A route folder is the view name with "_" → "-" (super_admin → /super-admin).
 */
export const viewToPath = (view: ViewType): string => `/${view.replace(/_/g, '-')}`;

const VIEWS: ViewType[] = ['super_admin', 'dashboard', 'toka', 'customer', 'kotiyan', 'chalan', 'dag_somosti', 'baki', 'cash', 'restore', 'users'];

export function viewFromPath(pathname: string): ViewType | null {
  const seg = (pathname.split('/').filter(Boolean)[0] ?? '').replace(/-/g, '_');
  return (VIEWS as string[]).includes(seg) ? (seg as ViewType) : null;
}

// ---- bridge between Next's router and the imperative switchView() ----
type AppRouter = ReturnType<typeof useRouter>;
let appRouter: AppRouter | null = null;
let onRouteView: ((view: ViewType) => void) | null = null;

/** Called by navigation.ts: what to do when the URL's page changes (back/forward, <Link>). */
export function registerRouteViewHandler(fn: (view: ViewType) => void): void {
  onRouteView = fn;
}

/** Called by switchView(): move the URL to the screen that is now shown. */
export function navigateToView(view: ViewType, mode: 'push' | 'replace'): void {
  if (typeof window === 'undefined') return;
  const path = viewToPath(view);
  if (window.location.pathname === path) return;
  if (appRouter) appRouter[mode](path, { scroll: false });
  else window.history[mode === 'push' ? 'pushState' : 'replaceState'](null, '', path);
}

/** Mounted once in the (app) layout so navigateToView can use the Next router. */
export function useRegisterAppRouter(): void {
  const router = useRouter();
  useEffect(() => {
    appRouter = router;
    return () => {
      appRouter = null;
    };
  }, [router]);
}

/** Rendered by each route's page.tsx: tells the app which screen this URL is. */
export function RouteView({ view }: { view: ViewType }) {
  useEffect(() => {
    onRouteView?.(view);
  }, [view]);
  return null;
}

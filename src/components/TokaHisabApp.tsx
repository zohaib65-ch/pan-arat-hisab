'use client';

import { useEffect, useRef } from 'react';
import { TOKA_HISAB_SHELL_HTML } from './tokaHisabShellHtml';

const SHELL_MARKUP = { __html: TOKA_HISAB_SHELL_HTML };

export default function TokaHisabApp() {
  const initializedRef = useRef(false);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    const w = window as unknown as Record<string, unknown>;
    if (typeof w.switchView !== 'function') {
      w.__queuedSwitchView = null;
      w.switchView = (viewName: unknown, optKachiId?: unknown) => {
        w.__queuedSwitchView = { viewName, optKachiId };
      };
    }

    import('@/src/main')
      .then(({ startTokaHisabApp }) => startTokaHisabApp())
      .catch((err) => {
        console.error('[TokaHisabApp] Failed to start application:', err);
      });
  }, []);

  return (
    <div
      id="toka-hisab-next-root"
      suppressHydrationWarning
      dangerouslySetInnerHTML={SHELL_MARKUP}
    />
  );
}

export function callGlobal(fnName: string, ...args: unknown[]): unknown {
  if (typeof window === 'undefined') return undefined;
  const fn = (window as unknown as Record<string, unknown>)[fnName];
  if (typeof fn === 'function') {
    return (fn as (...a: unknown[]) => unknown)(...args);
  }
  return undefined;
}

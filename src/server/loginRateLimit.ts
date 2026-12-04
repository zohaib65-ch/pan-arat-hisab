/**
 * Brute-force protection for /api/auth/login.
 * After MAX_FAILURES wrong passwords for the same username (or from the same IP)
 * within WINDOW_MS, further attempts are refused for LOCK_MS.
 * In-memory per server process (enough for a single Hostinger Node instance).
 */
const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;
const LOCK_MS = 15 * 60 * 1000;
const IP_MAX_FAILURES = 30;

type Entry = { failures: number; firstAt: number; lockedUntil: number };

const globalForLimit = globalThis as unknown as { __tokaHisabLoginLimit?: Map<string, Entry> };
const entries: Map<string, Entry> = (globalForLimit.__tokaHisabLoginLimit ??= new Map());

function keysFor(username: string, ip: string): Array<[string, number]> {
  return [
    [`u:${username.trim().toLowerCase()}`, MAX_FAILURES],
    [`ip:${ip}`, IP_MAX_FAILURES],
  ];
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  return (fwd ? fwd.split(',')[0] : req.headers.get('x-real-ip') || 'unknown').trim();
}

/** Returns seconds until unlock if blocked, otherwise 0. */
export function loginBlockedFor(username: string, ip: string): number {
  const now = Date.now();
  let wait = 0;
  for (const [key] of keysFor(username, ip)) {
    const e = entries.get(key);
    if (e && e.lockedUntil > now) wait = Math.max(wait, Math.ceil((e.lockedUntil - now) / 1000));
  }
  return wait;
}

export function recordLoginFailure(username: string, ip: string): void {
  const now = Date.now();
  for (const [key, max] of keysFor(username, ip)) {
    let e = entries.get(key);
    if (!e || now - e.firstAt > WINDOW_MS) e = { failures: 0, firstAt: now, lockedUntil: 0 };
    e.failures += 1;
    if (e.failures >= max) e.lockedUntil = now + LOCK_MS;
    entries.set(key, e);
  }
  if (entries.size > 10000) {
    for (const [k, e] of entries) if (e.lockedUntil < now && now - e.firstAt > WINDOW_MS) entries.delete(k);
  }
}

export function recordLoginSuccess(username: string): void {
  entries.delete(`u:${username.trim().toLowerCase()}`);
}

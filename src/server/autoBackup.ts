/**
 * Automatic server backups.
 *
 * Started once per server process from instrumentation.ts. Every check (default every 30 min)
 * each active arot whose newest automatic backup is older than the interval gets a new backup,
 * unless its accounting data has not changed since that backup. Old automatic backups are pruned;
 * manual backups are never pruned here.
 *
 * Env:
 *   AUTO_BACKUP_INTERVAL_HOURS  default 24; 0 turns automatic backups off
 *   AUTO_BACKUP_KEEP            automatic backups kept per arot, default 14
 *   AUTO_BACKUP_CHECK_MINUTES   how often to check, default 30
 */
import { authStore } from './authStore';
import { createTenantBackup, listTenantBackups } from './syncStore';
import { getCloudStateRev } from './cloudStateStore';

const SYSTEM_ACTOR = { userId: 'system_auto_backup', displayName: 'সিস্টেম (অটো ব্যাকআপ)' };

const globalForBackup = globalThis as typeof globalThis & {
  __tokaHisabAutoBackupTimer?: ReturnType<typeof setInterval> | null;
  __tokaHisabAutoBackupRunning?: boolean;
};

function numEnv(name: string, fallback: number): number {
  const raw = (process.env[name] || '').trim();
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export interface AutoBackupRunResult {
  checked: number;
  created: string[];
  skippedUnchanged: string[];
  skippedRecent: string[];
  failed: Array<{ arotId: string; error: string }>;
}

/** One pass over all active arots. Exported so it can be run on demand / in tests. */
export async function runAutoBackupPass(now = Date.now()): Promise<AutoBackupRunResult> {
  const intervalMs = numEnv('AUTO_BACKUP_INTERVAL_HOURS', 24) * 3600_000;
  const keep = Math.max(1, Math.floor(numEnv('AUTO_BACKUP_KEEP', 14)));
  const result: AutoBackupRunResult = { checked: 0, created: [], skippedUnchanged: [], skippedRecent: [], failed: [] };
  if (globalForBackup.__tokaHisabAutoBackupRunning) return result;
  globalForBackup.__tokaHisabAutoBackupRunning = true;
  try {
    await authStore.ensureMongoHydrated();
    const arots = authStore.getSuperAdminOverview().arots.filter((a) => a.status === 'active');
    for (const arot of arots) {
      result.checked++;
      try {
        const lastAuto = (await listTenantBackups(arot.arotId)).find((b) => b.auto);
        if (lastAuto && now - Date.parse(lastAuto.createdAt) < intervalMs) {
          result.skippedRecent.push(arot.arotId);
          continue;
        }
        const rev = await getCloudStateRev(arot.arotId);
        if (lastAuto && typeof lastAuto.stateRev === 'number' && lastAuto.stateRev === rev) {
          result.skippedUnchanged.push(arot.arotId);
          continue;
        }
        const stamp = new Date(now).toISOString().replace('T', ' ').slice(0, 16);
        await createTenantBackup(arot.arotId, SYSTEM_ACTOR, `অটোমেটিক ব্যাকআপ (${stamp} UTC)`, {
          auto: true,
          autoKeep: keep,
        });
        result.created.push(arot.arotId);
      } catch (err) {
        result.failed.push({ arotId: arot.arotId, error: err instanceof Error ? err.message : String(err) });
      }
    }
  } finally {
    globalForBackup.__tokaHisabAutoBackupRunning = false;
  }
  if (result.created.length || result.failed.length) {
    console.log(
      `[autoBackup] checked=${result.checked} created=${result.created.length} unchanged=${result.skippedUnchanged.length} failed=${result.failed.length}`,
      result.failed.length ? result.failed : ''
    );
  }
  return result;
}

export function startAutoBackupScheduler(): void {
  if (globalForBackup.__tokaHisabAutoBackupTimer) return;
  if (numEnv('AUTO_BACKUP_INTERVAL_HOURS', 24) <= 0) {
    console.log('[autoBackup] disabled (AUTO_BACKUP_INTERVAL_HOURS=0)');
    return;
  }
  const checkMs = Math.max(0.05, numEnv('AUTO_BACKUP_CHECK_MINUTES', 30)) * 60_000;
  const tick = () => {
    runAutoBackupPass().catch((err) => console.warn('[autoBackup] pass failed', err));
  };
  globalForBackup.__tokaHisabAutoBackupTimer = setInterval(tick, checkMs);
  globalForBackup.__tokaHisabAutoBackupTimer.unref?.();
  setTimeout(tick, 15_000).unref?.(); // first pass shortly after boot
  console.log(`[autoBackup] scheduler started (check every ${checkMs / 60000} min)`);
}

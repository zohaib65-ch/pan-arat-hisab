export async function register() {
  // Background jobs only run in the long-lived Node.js server (next start), not in edge/serverless.
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { isServerlessRuntime } = await import('./src/server/dataDir');
  if (isServerlessRuntime()) return;
  const { startAutoBackupScheduler } = await import('./src/server/autoBackup');
  startAutoBackupScheduler();
}

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function isServerlessRuntime(): boolean {
  return Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.env.LAMBDA_TASK_ROOT
  );
}

function tryEnsureWritableDir(dirPath: string): boolean {
  try {
    fs.mkdirSync(dirPath, { recursive: true });
    fs.accessSync(dirPath, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolves a writable root directory for local JSON persistence.
 * On read-only serverless environments (such as Vercel's /var/task),
 * falls back to the OS temp directory (/tmp/pan-arat-hisab-data).
 */
export function resolveWritableDataRoot(customDataDir?: string): string {
  if (customDataDir) {
    const resolved = path.resolve(customDataDir);
    tryEnsureWritableDir(resolved);
    return resolved;
  }

  const envDataDir = (process.env.DATA_DIR || '').trim();
  if (envDataDir) {
    const resolved = path.resolve(envDataDir);
    if (tryEnsureWritableDir(resolved)) {
      return resolved;
    }
  }

  if (!isServerlessRuntime()) {
    const localDir = path.resolve(process.cwd(), '.data');
    if (tryEnsureWritableDir(localDir)) {
      return localDir;
    }
  }

  const tmpDir = path.join(os.tmpdir(), 'pan-arat-hisab-data');
  tryEnsureWritableDir(tmpDir);
  return tmpDir;
}

export function ensureSubdir(rootDir: string, subdirName: string): string {
  const target = path.resolve(rootDir, subdirName);
  tryEnsureWritableDir(target);
  return target;
}

export function writeJsonFileAtomic(filePath: string, content: string): boolean {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmpPath = `${filePath}.tmp`;
    fs.writeFileSync(tmpPath, content, 'utf8');
    fs.renameSync(tmpPath, filePath);
    return true;
  } catch (err) {
    console.warn(`[Storage] Failed to write local file ${filePath}:`, err);
    return false;
  }
}

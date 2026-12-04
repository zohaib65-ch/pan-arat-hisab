/**
 * Server-Side Multi-Arot Authentication, Role & Permission Store
 * Uses Node crypto.scrypt password hashing, HMAC-SHA256 session tokens,
 * strict Arot tenant isolation, and persistent audit logging.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  ensureSubdir,
  isServerlessRuntime,
  resolveWritableDataRoot,
  writeJsonFileAtomic,
} from './dataDir';
import { getMongoDb, isMongoConfigured } from './mongodb';
import {
  type ArotAccount,
  type ArotUserPublic,
  type AuthRole,
  type ModuleId,
  type PermissionAction,
  type PersonalDashboardSummary,
  type RolePermissionMatrix,
  type SecurityAuditLogEntry,
  type StaffScopeConfig,
  createDefaultModeratorPermissionMatrix,
  createDefaultStaffPermissionMatrix,
  createEmptyPermissionMatrix,
  createFullPermissionMatrix,
  normalizePermissionMatrix,
  sanitizeRolePermissionMatrix,
} from '../types/auth';

export interface StoredUserRecord extends ArotUserPublic {
  passwordHash: string;
}

export interface ServerSessionRecord {
  sessionId: string;
  userId: string;
  role: AuthRole;
  arotId: string | null;
  inspectedArotId: string | null;
  inspectionReadOnly: boolean;
  createdAt: number;
  expiresAt: number;
}

interface AuthRegistryData {
  version: number;
  arots: ArotAccount[];
  users: StoredUserRecord[];
  sessions: Record<string, ServerSessionRecord>;
  auditLogs: SecurityAuditLogEntry[];
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

// Session signing secret from env with ephemeral secure fallback (shared across Next.js route chunks)
const globalForAuth = globalThis as typeof globalThis & {
  __tokaHisabSessionSecret?: Buffer;
  __tokaHisabAuthStore?: AuthStore;
};

// In production SESSION_SECRET is mandatory: a random per-process secret would log everyone out on
// every restart. Checked lazily (first sign/verify) so `next build` works without it.
function sessionSecret(): Buffer {
  const fromEnv = process.env.SESSION_SECRET?.trim();
  if (fromEnv) {
    if (process.env.NODE_ENV === 'production' && fromEnv.length < 32) {
      throw new Error('SESSION_SECRET must be at least 32 characters in production.');
    }
    return Buffer.from(fromEnv, 'utf8');
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('SESSION_SECRET is not set. Add it to the server environment (see .env.example).');
  }
  return (globalForAuth.__tokaHisabSessionSecret ??= crypto.randomBytes(32));
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{3,48}$/;
const VALID_USERNAME_REGEX = /^[a-zA-Z0-9._@-]{3,40}$/;

function nowIso(): string {
  return new Date().toISOString();
}

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!password || !storedHash || !storedHash.includes(':')) return false;
  const [salt, originalHex] = storedHash.split(':');
  if (!salt || !originalHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const original = Buffer.from(originalHex, 'hex');
    if (derived.length !== original.length) return false;
    return crypto.timingSafeEqual(derived, original);
  } catch {
    return false;
  }
}

/** Same check as verifyPassword, but runs scrypt on the libuv thread pool so logins don't block other requests. */
export function verifyPasswordAsync(password: string, storedHash: string): Promise<boolean> {
  if (!password || !storedHash || !storedHash.includes(':')) return Promise.resolve(false);
  const [salt, originalHex] = storedHash.split(':');
  if (!salt || !originalHex) return Promise.resolve(false);
  return new Promise((resolve) => {
    crypto.scrypt(password, salt, 64, (err, derived) => {
      if (err) return resolve(false);
      const original = Buffer.from(originalHex, 'hex');
      resolve(derived.length === original.length && crypto.timingSafeEqual(derived, original));
    });
  });
}

function constantTimeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function sanitizeUser(user: StoredUserRecord): ArotUserPublic {
  const { passwordHash: _ignored, ...pub } = user;
  return {
    ...pub,
    permissions: sanitizeRolePermissionMatrix(pub.role, pub.permissions),
    staffScope: {
      canViewAllStaff: Boolean(pub.staffScope?.canViewAllStaff),
      allowedStaffNames: Array.isArray(pub.staffScope?.allowedStaffNames)
        ? [...pub.staffScope.allowedStaffNames]
        : [],
    },
    assignedKachiIds: Array.isArray(pub.assignedKachiIds) ? [...pub.assignedKachiIds] : [],
  };
}

function signTokenPayload(sessionId: string, userId: string, exp: number): string {
  const payload = Buffer.from(JSON.stringify({ sid: sessionId, uid: userId, exp }), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', sessionSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySignedToken(token: string): { sid: string; uid: string; exp: number } | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;
  const expectedSig = crypto.createHmac('sha256', sessionSecret()).update(payloadB64).digest('base64url');
  if (!constantTimeStringEqual(sigB64, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed.sid !== 'string' || typeof parsed.uid !== 'string' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export class AuthStore {
  private registry: AuthRegistryData;
  private storageFilePath: string;
  private arotDataDir: string;
  private mongoHydrated = false;
  private mongoHydrationPromise: Promise<void> | null = null;
  private hydratedArots = new Set<string>();
  private arotBundlesCache = new Map<string, Record<string, unknown>>();
  private lastMongoSyncPromise: Promise<void> = Promise.resolve();

  constructor(customDataDir?: string) {
    const baseDir = resolveWritableDataRoot(customDataDir);
    this.storageFilePath = path.resolve(baseDir, 'auth-registry.json');
    this.arotDataDir = ensureSubdir(baseDir, 'arot-data');
    this.registry = this.loadOrInitRegistry();
  }

  private loadOrInitRegistry(): AuthRegistryData {
    if (fs.existsSync(this.storageFilePath)) {
      try {
        const raw = fs.readFileSync(this.storageFilePath, 'utf8');
        const parsed = JSON.parse(raw) as AuthRegistryData;
        if (parsed && Array.isArray(parsed.arots) && Array.isArray(parsed.users)) {
          const existingPrimary = parsed.arots.find((a) => a.arotId === 'arot_1');
          let upgradedPrimary = false;
          if (existingPrimary) {
            if (!existingPrimary.bismillahText) {
              existingPrimary.bismillahText = 'বিসমিল্লাহির রাহমানির রাহিম';
              upgradedPrimary = true;
            }
            if (existingPrimary.phone === '০১৮১৯৬৪২৫২৭') {
              existingPrimary.phone = '০১৮১৯৬৪২৫২৭, ০১৭৯১৯৮০০০৯';
              upgradedPrimary = true;
            }
            if (existingPrimary.address && existingPrimary.address.includes('এক কিলমিটার')) {
              existingPrimary.address = existingPrimary.address.replace(/এক\s*কিলমিটার/g, 'এক কিলোমিটার');
              upgradedPrimary = true;
            }
          }
          const loaded: AuthRegistryData = {
            version: parsed.version || 1,
            arots: parsed.arots,
            users: parsed.users,
            sessions: parsed.sessions && typeof parsed.sessions === 'object' ? parsed.sessions : {},
            auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
          };
          if (upgradedPrimary) {
            this.persistRegistry(loaded);
          }
          return loaded;
        }
      } catch (err) {
        console.warn('[AuthStore] Failed to parse existing registry, creating fresh metadata:', err);
      }
    }

    const now = nowIso();
    // Seed primary legacy Arot metadata ONLY (no hardcoded passwords!)
    const initial: AuthRegistryData = {
      version: 1,
      arots: [
        {
          arotId: 'arot_1',
          code: 'AROT-001',
          bismillahText: 'বিসমিল্লাহির রাহমানির রাহিম',
          name: 'বিসমিল্লাহ ও খাজা আজমির পান আড়ত',
          ownerName: 'হাজী মোহাম্মদ হারুন সওদাগর',
          phone: '০১৮১৯৬৪২৫২৭, ০১৭৯১৯৮০০০৯',
          address: 'মুনিরী মার্কেট, শাহ আমানত সেতু সংযোগ, এক কিলোমিটার, রাহাত্তারপুল, চট্টগ্রাম।',
          founder: 'আলহাজ্ব নুরুল ইসলাম সওদাগর',
          marka: 'H+N মার্কায় পান বিক্রয় করা হয়',
          status: 'active',
          createdAt: now,
          updatedAt: now,
        },
      ],
      users: [],
      sessions: {},
      auditLogs: [],
    };
    this.persistRegistry(initial);
    return initial;
  }

  private persistRegistry(data: AuthRegistryData = this.registry): void {
    // Prune expired sessions before save
    const now = Date.now();
    const cleanedSessions: Record<string, ServerSessionRecord> = {};
    for (const [sid, sess] of Object.entries(data.sessions)) {
      if (sess && sess.expiresAt > now) {
        cleanedSessions[sid] = sess;
      }
    }
    data.sessions = cleanedSessions;
    // Bound audit logs in registry to last 2000 entries
    if (data.auditLogs.length > 2000) {
      data.auditLogs = data.auditLogs.slice(-2000);
    }
    if (isMongoConfigured()) {
      // MongoDB is the source of truth; the local file is only a warm cache -> write it at most every 500 ms.
      if (!this.registryFileTimer) {
        this.registryFileTimer = setTimeout(() => {
          this.registryFileTimer = null;
          writeJsonFileAtomic(this.storageFilePath, JSON.stringify(this.registry));
        }, 500);
      }
      this.scheduleRegistryMongoSync();
    } else {
      writeJsonFileAtomic(this.storageFilePath, JSON.stringify(data, null, 2));
    }
  }

  private registryFileTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * Coalesced registry sync: while one sync runs, any number of further saves share a single
   * follow-up sync that snapshots the registry when it starts (so it always includes their changes).
   */
  private registrySyncQueued = false;
  private scheduleRegistryMongoSync(): void {
    if (this.registrySyncQueued) return;
    this.registrySyncQueued = true;
    this.enqueueMongoTask(async () => {
      this.registrySyncQueued = false;
      await this.syncRegistryToMongo(structuredClone(this.registry));
    });
  }

  private enqueueMongoTask(task: () => Promise<void>): void {
    this.lastMongoSyncPromise = this.lastMongoSyncPromise
      .then(task)
      .catch((err) => {
        console.warn('[AuthStore/MongoDB] background sync warning:', err);
      });
  }

  public async flushPendingMongoSync(): Promise<void> {
    await this.lastMongoSyncPromise;
  }

  /** JSON of each arot/user/session document as last written to MongoDB (so a save only sends what changed). */
  private mongoWrittenDocs: Map<string, string> | null = null;

  private async syncRegistryToMongo(data: AuthRegistryData): Promise<void> {
    const db = await getMongoDb();
    if (!db) return;

    const firstSync = this.mongoWrittenDocs === null;
    const written = this.mongoWrittenDocs ?? new Map<string, string>();
    const next = new Map<string, string>();
    const changed = <T>(key: string, doc: T): boolean => {
      const json = JSON.stringify(doc);
      next.set(key, json);
      return written.get(key) !== json;
    };

    try {
      const arotOps = data.arots
        .filter((a) => changed(`a:${a.arotId}`, a))
        .map((a) => ({ updateOne: { filter: { arotId: a.arotId }, update: { $set: a }, upsert: true } }));
      if (arotOps.length) await db.collection('arots').bulkWrite(arotOps, { ordered: false });

      const userOps = data.users
        .filter((u) => changed(`u:${u.userId}`, u))
        .map((u) => ({ updateOne: { filter: { userId: u.userId }, update: { $set: u }, upsert: true } }));
      if (userOps.length) await db.collection('users').bulkWrite(userOps, { ordered: false });

      const sessionsCol = db.collection('sessions');
      const sessions = Object.values(data.sessions);
      const sessionOps = sessions
        .filter((sess) => changed(`s:${sess.sessionId}`, sess))
        .map((sess) => ({ updateOne: { filter: { sessionId: sess.sessionId }, update: { $set: sess }, upsert: true } }));
      if (sessionOps.length) await sessionsCol.bulkWrite(sessionOps, { ordered: false });
      const activeIds = sessions.map((sess) => sess.sessionId);
      if (firstSync) {
        // First write of this process: also drop sessions that only exist in MongoDB (expired/revoked).
        await sessionsCol.deleteMany(activeIds.length ? { sessionId: { $nin: activeIds } } : {});
      } else {
        const removed = [...written.keys()]
          .filter((k) => k.startsWith('s:') && !next.has(k))
          .map((k) => k.slice(2));
        if (removed.length) await sessionsCol.deleteMany({ sessionId: { $in: removed } });
      }

      const recentLogs = data.auditLogs.slice(-50);
      const newLogs = recentLogs.filter((log) => !written.has(`l:${log.id}`));
      for (const log of recentLogs) next.set(`l:${log.id}`, '1');
      if (newLogs.length > 0) {
        const ops = newLogs.map((log) => ({
          updateOne: {
            filter: { id: log.id },
            update: { $setOnInsert: log },
            upsert: true,
          },
        }));
        await db.collection('audit_logs').bulkWrite(ops, { ordered: false });
      }
      this.mongoWrittenDocs = next;
    } catch (err) {
      this.mongoWrittenDocs = null; // unknown state -> next save rewrites everything
      throw err;
    }
  }

  public async ensureMongoHydrated(): Promise<void> {
    if (!isMongoConfigured()) return;
    if (!isServerlessRuntime() && this.mongoHydrated) return;
    if (this.mongoHydrationPromise) return this.mongoHydrationPromise;

    this.mongoHydrationPromise = (async () => {
      try {
        await this.lastMongoSyncPromise;
        const db = await getMongoDb();
        if (!db) return;

        const [arots, users, sessionsList, auditLogs] = await Promise.all([
          db.collection<ArotAccount>('arots').find({}, { projection: { _id: 0 } }).toArray(),
          db.collection<StoredUserRecord>('users').find({}, { projection: { _id: 0 } }).toArray(),
          db.collection<ServerSessionRecord>('sessions').find({}, { projection: { _id: 0 } }).toArray(),
          db
            .collection<SecurityAuditLogEntry>('audit_logs')
            .find({}, { projection: { _id: 0 } })
            .sort({ timestamp: -1 })
            .limit(2000)
            .toArray(),
        ]);

        if (arots.length === 0 && users.length === 0) {
          // Seed MongoDB from local initial registry
          await this.syncRegistryToMongo(this.registry);
        } else {
          const now = Date.now();
          const sessionsMap: Record<string, ServerSessionRecord> = {};
          for (const s of sessionsList) {
            if (s && s.expiresAt > now) {
              sessionsMap[s.sessionId] = s;
            }
          }
          this.registry = {
            version: this.registry.version || 1,
            arots: arots.length > 0 ? arots : this.registry.arots,
            users,
            sessions: sessionsMap,
            auditLogs: auditLogs.reverse(),
          };
          writeJsonFileAtomic(this.storageFilePath, JSON.stringify(this.registry, null, 2));
        }
        this.mongoHydrated = true;
      } catch (err) {
        console.warn('[AuthStore/MongoDB] hydration warning:', err);
      } finally {
        this.mongoHydrationPromise = null;
      }
    })();

    return this.mongoHydrationPromise;
  }

  public async hydrateArotBundleFromMongo(arotId: string): Promise<void> {
    if (!isMongoConfigured()) return;
    if (!isServerlessRuntime() && this.hydratedArots.has(arotId)) return;
    const filePath = this.resolveArotDataFilePath(arotId);
    if (!filePath) return;
    try {
      await this.lastMongoSyncPromise;
      const db = await getMongoDb();
      if (!db) return;
      const doc = await db
        .collection<{ arotId: string; bundle: Record<string, unknown> }>('arot_module_data')
        .findOne({ arotId }, { projection: { _id: 0 } });
      if (doc && doc.bundle && typeof doc.bundle === 'object') {
        this.arotBundlesCache.set(arotId, doc.bundle);
        writeJsonFileAtomic(filePath, JSON.stringify(doc.bundle));
      } else if (fs.existsSync(filePath)) {
        const localBundle = this.getArotDataBundle(arotId);
        this.arotBundlesCache.set(arotId, localBundle);
        await db.collection('arot_module_data').updateOne(
          { arotId },
          { $set: { arotId, bundle: localBundle, updatedAt: nowIso() } },
          { upsert: true }
        );
      }
      this.hydratedArots.add(arotId);
    } catch (err) {
      console.warn('[AuthStore/MongoDB] bundle hydration warning:', err);
    }
  }

  private getEnvSuperAdminConfig(): { username: string; password: string } | null {
    const envPass = (process.env.SUPER_ADMIN_PASSWORD || '').trim();
    if (!envPass) return null;
    const envUser = (process.env.SUPER_ADMIN_USERNAME || 'superadmin').trim();
    return { username: envUser, password: envPass };
  }

  public needsInitialSetup(): boolean {
    if (this.getEnvSuperAdminConfig()) return false;
    return !this.registry.users.some((u) => u.role === 'platform_super_admin');
  }

  public getBootstrapStatus(): {
    needsInitialSetup: boolean;
    hasPrimaryArotAdmin: boolean;
    primaryArotName: string;
  } {
    const primaryArot = this.registry.arots.find((a) => a.arotId === 'arot_1') || this.registry.arots[0];
    const hasPrimaryArotAdmin = this.registry.users.some(
      (u) => u.arotId === 'arot_1' && u.role === 'arot_admin'
    );
    return {
      needsInitialSetup: this.needsInitialSetup(),
      hasPrimaryArotAdmin,
      primaryArotName: primaryArot ? primaryArot.name : 'বিসমিল্লাহ ও খাজা আজমির পান আড়ত',
    };
  }

  private appendAuditLog(entry: Omit<SecurityAuditLogEntry, 'id' | 'timestamp'>): SecurityAuditLogEntry {
    const record: SecurityAuditLogEntry = {
      id: generateId('sec_audit'),
      timestamp: nowIso(),
      ...entry,
    };
    this.registry.auditLogs.push(record);
    this.persistRegistry();
    return record;
  }

  public bootstrapFirstRun(params: {
    superAdminName: string;
    superAdminUsername: string;
    superAdminPassword: string;
    arotAdminName?: string;
    arotAdminUsername?: string;
    arotAdminPassword?: string;
    arotAdminMobile?: string;
  }): { ok: boolean; error?: string; user?: ArotUserPublic } {
    if (!this.needsInitialSetup()) {
      return { ok: false, error: 'সুপার অ্যাডমিন সেটআপ ইতিমধ্যেই সম্পন্ন হয়েছে।' };
    }

    const suUsername = (params.superAdminUsername || '').trim().toLowerCase();
    const suPassword = params.superAdminPassword || '';
    const suName = (params.superAdminName || 'সিস্টেম মালিক (Super Admin)').trim();

    if (!VALID_USERNAME_REGEX.test(suUsername)) {
      return { ok: false, error: 'ইউজারনেম কমপক্ষে ৩ অক্ষরের হতে হবে (ইংরেজি অক্ষর, সংখ্যা, . _ - @)।' };
    }
    if (suPassword.length < 6) {
      return { ok: false, error: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' };
    }

    const now = nowIso();
    const superAdminRecord: StoredUserRecord = {
      userId: generateId('usr_sa'),
      arotId: null,
      username: suUsername,
      displayName: suName,
      mobile: '',
      role: 'platform_super_admin',
      status: 'active',
      permissions: createFullPermissionMatrix(),
      staffScope: { canViewAllStaff: true, allowedStaffNames: [] },
      assignedKachiIds: [],
      passwordHash: hashPassword(suPassword),
      createdAt: now,
      updatedAt: now,
    };
    this.registry.users.push(superAdminRecord);

    // Optional initial Arot Admin for primary Arot (arot_1)
    const aaUser = (params.arotAdminUsername || '').trim().toLowerCase();
    const aaPass = params.arotAdminPassword || '';
    if (aaUser && aaPass) {
      if (!VALID_USERNAME_REGEX.test(aaUser)) {
        this.registry.users.pop();
        return { ok: false, error: 'আড়ত অ্যাডমিন ইউজারনেম সঠিক ফরম্যাটে দিন।' };
      }
      if (aaUser === suUsername) {
        this.registry.users.pop();
        return { ok: false, error: 'সুপার অ্যাডমিন এবং আড়ত অ্যাডমিনের ইউজারনেম আলাদা হতে হবে।' };
      }
      if (aaPass.length < 6) {
        this.registry.users.pop();
        return { ok: false, error: 'আড়ত অ্যাডমিন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' };
      }
      const primaryArot = this.registry.arots.find((a) => a.arotId === 'arot_1');
      const arotAdminRecord: StoredUserRecord = {
        userId: generateId('usr_adm'),
        arotId: 'arot_1',
        username: aaUser,
        displayName: (params.arotAdminName || primaryArot?.ownerName || 'আড়ত মালিক').trim(),
        mobile: (params.arotAdminMobile || primaryArot?.phone || '').trim(),
        role: 'arot_admin',
        status: 'active',
        permissions: createFullPermissionMatrix(),
        staffScope: { canViewAllStaff: true, allowedStaffNames: [] },
        assignedKachiIds: [],
        passwordHash: hashPassword(aaPass),
        createdAt: now,
        updatedAt: now,
      };
      this.registry.users.push(arotAdminRecord);
    }

    this.appendAuditLog({
      actorUserId: superAdminRecord.userId,
      actorUsername: superAdminRecord.username,
      actorName: superAdminRecord.displayName,
      actorRole: 'platform_super_admin',
      targetArotId: null,
      action: 'BOOTSTRAP_SETUP',
      summary: 'প্রাথমিক সুপার অ্যাডমিন অ্যাকাউন্ট সেটআপ সম্পন্ন হয়েছে।',
    });

    return { ok: true, user: sanitizeUser(superAdminRecord) };
  }

  public async login(usernameRaw: string, passwordRaw: string): Promise<{
    ok: boolean;
    error?: string;
    token?: string;
    user?: ArotUserPublic;
    arot?: ArotAccount | null;
    expiresAt?: string;
  }> {
    const username = (usernameRaw || '').trim().toLowerCase();
    const password = passwordRaw || '';

    if (!username || !password) {
      return { ok: false, error: 'ইউজারনেম ও পাসওয়ার্ড দিন।' };
    }

    // 1. Check env-configured Super Admin override first
    const envSa = this.getEnvSuperAdminConfig();
    if (envSa && constantTimeStringEqual(username, envSa.username.toLowerCase())) {
      if (!constantTimeStringEqual(password, envSa.password)) {
        this.appendAuditLog({
          actorUserId: 'env_super_admin',
          actorUsername: username,
          actorName: 'সুপার অ্যাডমিন',
          actorRole: 'platform_super_admin',
          targetArotId: null,
          action: 'LOGIN_FAILED',
          summary: `ভুল পাসওয়ার্ড দিয়ে সুপার অ্যাডমিন লগইন চেষ্টা (${username})।`,
        });
        return { ok: false, error: 'ভুল ইউজারনেম বা পাসওয়ার্ড।' };
      }

      const envUser: ArotUserPublic = {
        userId: 'env_super_admin',
        arotId: null,
        username: envSa.username,
        displayName: 'সুপার অ্যাডমিন (মালিক)',
        mobile: '',
        role: 'platform_super_admin',
        status: 'active',
        permissions: createFullPermissionMatrix(),
        staffScope: { canViewAllStaff: true, allowedStaffNames: [] },
        assignedKachiIds: [],
        createdAt: nowIso(),
        updatedAt: nowIso(),
        lastLoginAt: nowIso(),
      };
      return this.issueSession(envUser, null);
    }

    // 2. Lookup stored user
    const userRecord = this.registry.users.find((u) => u.username.toLowerCase() === username);
    if (!userRecord || !(await verifyPasswordAsync(password, userRecord.passwordHash))) {
      this.appendAuditLog({
        actorUserId: userRecord?.userId || 'unknown',
        actorUsername: username,
        actorName: userRecord?.displayName || username,
        actorRole: userRecord?.role || 'staff',
        targetArotId: userRecord?.arotId || null,
        action: 'LOGIN_FAILED',
        summary: `অবৈধ লগইন চেষ্টা: ${username}`,
      });
      return { ok: false, error: 'ভুল ইউজারনেম বা পাসওয়ার্ড।' };
    }

    if (userRecord.status !== 'active') {
      return { ok: false, error: 'আপনার অ্যাকাউন্টটি নিষ্ক্রিয় (Inactive) করা হয়েছে। আড়ত অ্যাডমিনের সাথে যোগাযোগ করুন।' };
    }

    let arot: ArotAccount | null = null;
    if (userRecord.role !== 'platform_super_admin') {
      if (!userRecord.arotId) {
        return { ok: false, error: 'এই অ্যাকাউন্টের সাথে কোনো আড়ত যুক্ত নেই।' };
      }
      arot = this.registry.arots.find((a) => a.arotId === userRecord.arotId) || null;
      if (!arot) {
        return { ok: false, error: 'সংশ্লিষ্ট আড়ত অ্যাকাউন্ট খুঁজে পাওয়া যায়নি।' };
      }
      if (arot.status !== 'active') {
        return { ok: false, error: `"${arot.name}" বর্তমানে নিষ্ক্রিয় (Inactive)। সুপার অ্যাডমিনের সাথে যোগাযোগ করুন।` };
      }
    }

    userRecord.lastLoginAt = nowIso();
    // issueSession -> appendAuditLog persists the registry (lastLoginAt included)
    return this.issueSession(sanitizeUser(userRecord), arot);
  }

  private issueSession(user: ArotUserPublic, arot: ArotAccount | null): {
    ok: true;
    token: string;
    user: ArotUserPublic;
    arot: ArotAccount | null;
    expiresAt: string;
  } {
    const sessionId = generateId('sess');
    const nowMs = Date.now();
    const expMs = nowMs + SESSION_TTL_MS;
    const sessionRec: ServerSessionRecord = {
      sessionId,
      userId: user.userId,
      role: user.role,
      arotId: user.arotId,
      inspectedArotId: null,
      inspectionReadOnly: true,
      createdAt: nowMs,
      expiresAt: expMs,
    };
    this.registry.sessions[sessionId] = sessionRec;
    this.appendAuditLog({
      actorUserId: user.userId,
      actorUsername: user.username,
      actorName: user.displayName,
      actorRole: user.role,
      targetArotId: user.arotId,
      action: 'LOGIN_SUCCESS',
      summary: `${user.displayName} (${user.username}) সফলভাবে লগইন করেছেন।`,
    });

    const token = signTokenPayload(sessionId, user.userId, expMs);
    return {
      ok: true,
      token,
      user,
      arot,
      expiresAt: new Date(expMs).toISOString(),
    };
  }

  public authenticateToken(token: string): {
    ok: boolean;
    error?: string;
    session?: ServerSessionRecord;
    user?: ArotUserPublic;
    arot?: ArotAccount | null;
    inspectedArot?: ArotAccount | null;
  } {
    const verified = verifySignedToken(token);
    if (!verified) {
      return { ok: false, error: 'সেশন মেয়াদোত্তীর্ণ বা অবৈধ।' };
    }
    const session = this.registry.sessions[verified.sid];
    if (!session || session.userId !== verified.uid || Date.now() > session.expiresAt) {
      return { ok: false, error: 'সেশন বন্ধ হয়ে গেছে। পুনরায় লগইন করুন।' };
    }

    let userPub: ArotUserPublic | null = null;
    if (session.userId === 'env_super_admin') {
      const envSa = this.getEnvSuperAdminConfig();
      if (!envSa) return { ok: false, error: 'সুপার অ্যাডমিন কনফিগারেশন পাওয়া যায়নি।' };
      userPub = {
        userId: 'env_super_admin',
        arotId: null,
        username: envSa.username,
        displayName: 'সুপার অ্যাডমিন (মালিক)',
        mobile: '',
        role: 'platform_super_admin',
        status: 'active',
        permissions: createFullPermissionMatrix(),
        staffScope: { canViewAllStaff: true, allowedStaffNames: [] },
        assignedKachiIds: [],
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
    } else {
      const rec = this.registry.users.find((u) => u.userId === session.userId);
      if (!rec || rec.status !== 'active') {
        delete this.registry.sessions[verified.sid];
        this.persistRegistry();
        return { ok: false, error: 'ব্যবহারকারী নিষ্ক্রিয় বা অনুপস্থিত।' };
      }
      userPub = sanitizeUser(rec);
    }

    let arot: ArotAccount | null = null;
    if (userPub.role !== 'platform_super_admin') {
      arot = this.registry.arots.find((a) => a.arotId === userPub!.arotId) || null;
      if (!arot || arot.status !== 'active') {
        delete this.registry.sessions[verified.sid];
        this.persistRegistry();
        return { ok: false, error: 'সংশ্লিষ্ট আড়তটি বর্তমানে নিষ্ক্রিয়।' };
      }
    }

    const inspectedArot = session.inspectedArotId
      ? this.registry.arots.find((a) => a.arotId === session.inspectedArotId) || null
      : null;

    return { ok: true, session, user: userPub, arot, inspectedArot };
  }

  public logout(sessionId: string, actor: ArotUserPublic): void {
    if (this.registry.sessions[sessionId]) {
      delete this.registry.sessions[sessionId];
    }
    this.appendAuditLog({
      actorUserId: actor.userId,
      actorUsername: actor.username,
      actorName: actor.displayName,
      actorRole: actor.role,
      targetArotId: actor.arotId,
      action: 'LOGOUT',
      summary: `${actor.displayName} (${actor.username}) লগআউট করেছেন।`,
    });
  }

  private revokeUserSessions(userId: string): void {
    for (const [sid, sess] of Object.entries(this.registry.sessions)) {
      if (sess.userId === userId) {
        delete this.registry.sessions[sid];
      }
    }
  }

  private revokeArotSessions(arotId: string): void {
    for (const [sid, sess] of Object.entries(this.registry.sessions)) {
      if (sess.arotId === arotId || sess.inspectedArotId === arotId) {
        delete this.registry.sessions[sid];
      }
    }
  }

  // ------------------------------------------------------------------
  // Super Admin Platform Operations (Zero Cross-Arot Business Data Exposure)
  // ------------------------------------------------------------------
  public getSuperAdminOverview(): {
    stats: { totalArots: number; activeArots: number; inactiveArots: number; totalUsers: number };
    arots: Array<ArotAccount & { adminUser: { userId: string; username: string; displayName: string; mobile: string; status: 'active' | 'inactive' } | null; staffCount: number }>;
    auditLogs: SecurityAuditLogEntry[];
  } {
    const activeArots = this.registry.arots.filter((a) => a.status === 'active').length;
    const inactiveArots = this.registry.arots.length - activeArots;
    const nonPlatformUsers = this.registry.users.filter((u) => u.role !== 'platform_super_admin');

    const arotsWithAdminMeta = this.registry.arots.map((a) => {
      const admin = this.registry.users.find((u) => u.arotId === a.arotId && u.role === 'arot_admin') || null;
      const staffCount = this.registry.users.filter(
        (u) => u.arotId === a.arotId && (u.role === 'staff' || u.role === 'moderator')
      ).length;
      return {
        ...a,
        adminUser: admin
          ? {
              userId: admin.userId,
              username: admin.username,
              displayName: admin.displayName,
              mobile: admin.mobile,
              status: admin.status,
            }
          : null,
        staffCount,
      };
    });

    const auditLogs = [...this.registry.auditLogs].reverse().slice(0, 200);
    return {
      stats: {
        totalArots: this.registry.arots.length,
        activeArots,
        inactiveArots,
        totalUsers: nonPlatformUsers.length,
      },
      arots: arotsWithAdminMeta,
      auditLogs,
    };
  }

  public createArot(
    actor: ArotUserPublic,
    input: {
      bismillahText?: string;
      name: string;
      ownerName: string;
      phone: string;
      address: string;
      founder?: string;
      marka?: string;
      adminDisplayName: string;
      adminUsername: string;
      adminPassword: string;
      adminMobile?: string;
    }
  ): { ok: boolean; error?: string; arot?: ArotAccount; adminUser?: ArotUserPublic } {
    const arotName = (input.name || '').trim();
    const ownerName = (input.ownerName || '').trim();
    const adminUsername = (input.adminUsername || '').trim().toLowerCase();
    const adminPassword = input.adminPassword || '';

    if (!arotName) return { ok: false, error: 'আড়তের নাম দিন।' };
    if (!VALID_USERNAME_REGEX.test(adminUsername)) {
      return { ok: false, error: 'আড়ত অ্যাডমিন ইউজারনেম কমপক্ষে ৩ অক্ষরের ইংরেজি অক্ষর/সংখ্যা হতে হবে।' };
    }
    if (adminPassword.length < 6) {
      return { ok: false, error: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' };
    }
    if (this.registry.users.some((u) => u.username.toLowerCase() === adminUsername)) {
      return { ok: false, error: 'এই ইউজারনেম ইতিমধ্যেই ব্যবহৃত হচ্ছে।' };
    }

    const nextSeq = this.registry.arots.length + 1;
    let arotId = `arot_${nextSeq}`;
    while (this.registry.arots.some((a) => a.arotId === arotId)) {
      arotId = `arot_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
    }
    const code = `AROT-${String(nextSeq).padStart(3, '0')}`;
    const now = nowIso();

    const newArot: ArotAccount = {
      arotId,
      code,
      bismillahText: (input.bismillahText || '').trim(),
      name: arotName,
      ownerName: ownerName || input.adminDisplayName.trim() || arotName,
      phone: (input.phone || input.adminMobile || '').trim(),
      address: (input.address || '').trim(),
      founder: (input.founder || '').trim(),
      marka: (input.marka || '').trim(),
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };

    const newAdmin: StoredUserRecord = {
      userId: generateId('usr_adm'),
      arotId,
      username: adminUsername,
      displayName: (input.adminDisplayName || ownerName || 'আড়ত মালিক').trim(),
      mobile: (input.adminMobile || input.phone || '').trim(),
      role: 'arot_admin',
      status: 'active',
      permissions: createFullPermissionMatrix(),
      staffScope: { canViewAllStaff: true, allowedStaffNames: [] },
      assignedKachiIds: [],
      passwordHash: hashPassword(adminPassword),
      createdAt: now,
      updatedAt: now,
    };

    this.registry.arots.push(newArot);
    this.registry.users.push(newAdmin);

    this.appendAuditLog({
      actorUserId: actor.userId,
      actorUsername: actor.username,
      actorName: actor.displayName,
      actorRole: actor.role,
      targetArotId: arotId,
      action: 'CREATE_AROT',
      summary: `নতুন আড়ত তৈরি হয়েছে: ${arotName} (${arotId}), অ্যাডমিন: ${adminUsername}`,
    });

    return { ok: true, arot: newArot, adminUser: sanitizeUser(newAdmin) };
  }

  public updateArotStatus(
    actor: ArotUserPublic,
    arotId: string,
    status: 'active' | 'inactive'
  ): { ok: boolean; error?: string; arot?: ArotAccount } {
    if (!VALID_ID_REGEX.test(arotId)) return { ok: false, error: 'অবৈধ আড়ত আইডি।' };
    const arot = this.registry.arots.find((a) => a.arotId === arotId);
    if (!arot) return { ok: false, error: 'আড়ত পাওয়া যায়নি।' };
    arot.status = status;
    arot.updatedAt = nowIso();
    if (status === 'inactive') {
      this.revokeArotSessions(arotId);
    }
    this.appendAuditLog({
      actorUserId: actor.userId,
      actorUsername: actor.username,
      actorName: actor.displayName,
      actorRole: actor.role,
      targetArotId: arotId,
      action: 'UPDATE_AROT_STATUS',
      summary: `"${arot.name}" (${arotId}) এর স্ট্যাটাস "${status === 'active' ? 'সক্রিয়' : 'নিষ্ক্রিয়'}" করা হয়েছে।`,
    });
    return { ok: true, arot };
  }

  public updateArotAndAdmin(
    actor: ArotUserPublic,
    arotId: string,
    updates: {
      bismillahText?: string;
      name?: string;
      ownerName?: string;
      phone?: string;
      address?: string;
      founder?: string;
      marka?: string;
      adminDisplayName?: string;
      adminUsername?: string;
      adminMobile?: string;
      adminPassword?: string;
      adminStatus?: 'active' | 'inactive';
    }
  ): { ok: boolean; error?: string; arot?: ArotAccount } {
    const arot = this.registry.arots.find((a) => a.arotId === arotId);
    if (!arot) return { ok: false, error: 'আড়ত পাওয়া যায়নি।' };
    const now = nowIso();

    if (updates.bismillahText !== undefined) arot.bismillahText = updates.bismillahText.trim();
    if (updates.name && updates.name.trim()) arot.name = updates.name.trim();
    if (updates.ownerName !== undefined) arot.ownerName = updates.ownerName.trim();
    if (updates.phone !== undefined) arot.phone = updates.phone.trim();
    if (updates.address !== undefined) arot.address = updates.address.trim();
    if (updates.founder !== undefined) arot.founder = updates.founder.trim();
    if (updates.marka !== undefined) arot.marka = updates.marka.trim();
    arot.updatedAt = now;

    let admin = this.registry.users.find((u) => u.arotId === arotId && u.role === 'arot_admin');
    if (updates.adminUsername && updates.adminUsername.trim()) {
      const nextUname = updates.adminUsername.trim().toLowerCase();
      if (!VALID_USERNAME_REGEX.test(nextUname)) {
        return { ok: false, error: 'অ্যাডমিন ইউজারনেম সঠিক নয়।' };
      }
      const conflict = this.registry.users.find(
        (u) => u.username.toLowerCase() === nextUname && u.userId !== admin?.userId
      );
      if (conflict) return { ok: false, error: 'এই ইউজারনেম অন্য ব্যবহারকারীর অধীনে রয়েছে।' };

      if (!admin) {
        if (!updates.adminPassword || updates.adminPassword.length < 6) {
          return { ok: false, error: 'নতুন আড়ত অ্যাডমিন তৈরিতে কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।' };
        }
        admin = {
          userId: generateId('usr_adm'),
          arotId,
          username: nextUname,
          displayName: (updates.adminDisplayName || arot.ownerName || 'আড়ত মালিক').trim(),
          mobile: (updates.adminMobile || arot.phone || '').trim(),
          role: 'arot_admin',
          status: updates.adminStatus || 'active',
          permissions: createFullPermissionMatrix(),
          staffScope: { canViewAllStaff: true, allowedStaffNames: [] },
          assignedKachiIds: [],
          passwordHash: hashPassword(updates.adminPassword),
          createdAt: now,
          updatedAt: now,
        };
        this.registry.users.push(admin);
      } else {
        admin.username = nextUname;
      }
    }

    if (admin) {
      if (updates.adminDisplayName && updates.adminDisplayName.trim()) {
        admin.displayName = updates.adminDisplayName.trim();
      }
      if (updates.adminMobile !== undefined) admin.mobile = updates.adminMobile.trim();
      if (updates.adminStatus) {
        admin.status = updates.adminStatus;
        if (updates.adminStatus === 'inactive') this.revokeUserSessions(admin.userId);
      }
      if (updates.adminPassword && updates.adminPassword.length > 0) {
        if (updates.adminPassword.length < 6) {
          return { ok: false, error: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' };
        }
        admin.passwordHash = hashPassword(updates.adminPassword);
        this.revokeUserSessions(admin.userId);
      }
      admin.updatedAt = now;
    }

    this.appendAuditLog({
      actorUserId: actor.userId,
      actorUsername: actor.username,
      actorName: actor.displayName,
      actorRole: actor.role,
      targetArotId: arotId,
      action: 'UPDATE_AROT',
      summary: `আড়ত "${arot.name}" (${arotId}) এর তথ্য আপডেট করা হয়েছে।`,
    });

    return { ok: true, arot };
  }

  public enterArotInspection(
    sessionId: string,
    actor: ArotUserPublic,
    arotId: string
  ): { ok: boolean; error?: string; inspectedArot?: ArotAccount; inspectionReadOnly?: boolean } {
    if (actor.role !== 'platform_super_admin') {
      return { ok: false, error: 'অননুমোদিত প্রবেশ চেষ্টা।' };
    }
    const arot = this.registry.arots.find((a) => a.arotId === arotId);
    if (!arot) return { ok: false, error: 'আড়ত খুঁজে পাওয়া যায়নি।' };
    const sess = this.registry.sessions[sessionId];
    if (!sess) return { ok: false, error: 'সেশন পাওয়া যায়নি।' };

    sess.inspectedArotId = arotId;
    sess.inspectionReadOnly = true; // ALWAYS start in Read-Only Inspection Mode!

    this.appendAuditLog({
      actorUserId: actor.userId,
      actorUsername: actor.username,
      actorName: actor.displayName,
      actorRole: actor.role,
      targetArotId: arotId,
      action: 'SUPER_ADMIN_ENTER_AROT',
      summary: `সুপার অ্যাডমিন "${arot.name}" (${arotId})-তে রিড-অনলি পরিদর্শন মোডে প্রবেশ করেছেন।`,
    });

    return { ok: true, inspectedArot: arot, inspectionReadOnly: true };
  }

  public setInspectionMode(
    sessionId: string,
    actor: ArotUserPublic,
    arotId: string,
    readOnly: boolean
  ): { ok: boolean; error?: string; inspectionReadOnly?: boolean } {
    const sess = this.registry.sessions[sessionId];
    if (!sess || actor.role !== 'platform_super_admin' || sess.inspectedArotId !== arotId) {
      return { ok: false, error: 'সক্রিয় আড়ত পরিদর্শন সেশন পাওয়া যায়নি।' };
    }
    sess.inspectionReadOnly = Boolean(readOnly);
    this.appendAuditLog({
      actorUserId: actor.userId,
      actorUsername: actor.username,
      actorName: actor.displayName,
      actorRole: actor.role,
      targetArotId: arotId,
      action: 'SUPER_ADMIN_CHANGE_MODE',
      summary: readOnly
        ? `সুপার অ্যাডমিন "${arotId}"-এর জন্য রিড-অনলি মোড চালু করেছেন।`
        : `সুপার অ্যাডমিন "${arotId}"-তে অনুমোদিত সম্পাদনা মোড (Authorized Edit Mode) চালু করেছেন।`,
    });
    return { ok: true, inspectionReadOnly: sess.inspectionReadOnly };
  }

  public exitArotInspection(sessionId: string, actor: ArotUserPublic): { ok: boolean } {
    const sess = this.registry.sessions[sessionId];
    const prevArotId = sess?.inspectedArotId || null;
    if (sess) {
      sess.inspectedArotId = null;
      sess.inspectionReadOnly = true;
    }
    if (prevArotId) {
      this.appendAuditLog({
        actorUserId: actor.userId,
        actorUsername: actor.username,
        actorName: actor.displayName,
        actorRole: actor.role,
        targetArotId: prevArotId,
        action: 'SUPER_ADMIN_EXIT_AROT',
        summary: `সুপার অ্যাডমিন "${prevArotId}" পরিদর্শন থেকে বের হয়ে মূল ড্যাশবোর্ডে ফিরেছেন।`,
      });
    } else {
      this.persistRegistry();
    }
    return { ok: true };
  }

  // ------------------------------------------------------------------
  // Arot-Scoped User & Permission Management (Strict Arot Isolation)
  // ------------------------------------------------------------------
  public getArotUsers(arotId: string): ArotUserPublic[] {
    return this.registry.users
      .filter((u) => u.arotId === arotId && u.role !== 'platform_super_admin')
      .map(sanitizeUser);
  }

  public getArotAuditLogs(arotId: string): SecurityAuditLogEntry[] {
    return this.registry.auditLogs
      .filter((l) => l.targetArotId === arotId)
      .reverse()
      .slice(0, 150);
  }

  public createArotUser(
    actor: ArotUserPublic,
    arotId: string,
    input: {
      displayName: string;
      mobile: string;
      username: string;
      password: string;
      role: 'moderator' | 'staff';
      permissions?: Partial<RolePermissionMatrix>;
      staffScope?: Partial<StaffScopeConfig>;
      status?: 'active' | 'inactive';
    }
  ): { ok: boolean; error?: string; user?: ArotUserPublic } {
    // Only arot_admin of this Arot (or platform_super_admin in edit mode) can create users; moderators CANNOT create admins or manage permissions
    if (actor.role !== 'arot_admin' && actor.role !== 'platform_super_admin') {
      return { ok: false, error: 'শুধুমাত্র আড়ত অ্যাডমিন নতুন ব্যবহারকারী তৈরি করতে পারবেন।' };
    }
    if (input.role !== 'moderator' && input.role !== 'staff') {
      return { ok: false, error: 'শুধুমাত্র মডারেটর বা স্টাফ অ্যাকাউন্ট তৈরি করা যাবে।' };
    }

    const displayName = (input.displayName || '').trim();
    const username = (input.username || '').trim().toLowerCase();
    const password = input.password || '';
    if (!displayName) return { ok: false, error: 'কর্মচারী বা ব্যবস্থাপকের নাম লিখুন।' };
    if (!VALID_USERNAME_REGEX.test(username)) {
      return { ok: false, error: 'লগইন আইডি কমপক্ষে ৩ অক্ষরের হতে হবে (ইংরেজি অক্ষর, সংখ্যা, . _ - @)।' };
    }
    if (password.length < 6) {
      return { ok: false, error: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' };
    }
    if (this.registry.users.some((u) => u.username.toLowerCase() === username)) {
      return { ok: false, error: 'এই লগইন আইডি ইতিমধ্যেই অন্য অ্যাকাউন্টে ব্যবহৃত হচ্ছে।' };
    }

    const now = nowIso();
    const defaultPerms = input.role === 'moderator'
      ? createDefaultModeratorPermissionMatrix()
      : createDefaultStaffPermissionMatrix();
    const finalPerms = input.permissions
      ? sanitizeRolePermissionMatrix(input.role, input.permissions)
      : defaultPerms;

    const newUser: StoredUserRecord = {
      userId: generateId(input.role === 'moderator' ? 'usr_mod' : 'usr_stf'),
      arotId,
      username,
      displayName,
      mobile: (input.mobile || '').trim(),
      role: input.role,
      status: input.status === 'inactive' ? 'inactive' : 'active',
      permissions: finalPerms,
      staffScope: {
        canViewAllStaff: input.staffScope?.canViewAllStaff ?? (input.role === 'moderator'),
        allowedStaffNames: Array.isArray(input.staffScope?.allowedStaffNames)
          ? input.staffScope!.allowedStaffNames.map((s) => s.trim()).filter(Boolean)
          : [],
      },
      assignedKachiIds: [],
      passwordHash: hashPassword(password),
      createdAt: now,
      updatedAt: now,
    };

    this.registry.users.push(newUser);
    this.appendAuditLog({
      actorUserId: actor.userId,
      actorUsername: actor.username,
      actorName: actor.displayName,
      actorRole: actor.role,
      targetArotId: arotId,
      action: 'CREATE_USER',
      summary: `নতুন ${input.role === 'moderator' ? 'মডারেটর' : 'স্টাফ'} তৈরি হয়েছে: ${displayName} (${username})`,
    });

    return { ok: true, user: sanitizeUser(newUser) };
  }

  public updateArotUser(
    actor: ArotUserPublic,
    arotId: string,
    targetUserId: string,
    updates: {
      displayName?: string;
      mobile?: string;
      role?: 'moderator' | 'staff';
      status?: 'active' | 'inactive';
      permissions?: RolePermissionMatrix;
      staffScope?: StaffScopeConfig;
      newPassword?: string;
    }
  ): { ok: boolean; error?: string; user?: ArotUserPublic } {
    if (actor.role !== 'arot_admin' && actor.role !== 'platform_super_admin') {
      return { ok: false, error: 'শুধুমাত্র আড়ত অ্যাডমিন ব্যবহারকারীর তথ্য বা অনুমতি পরিবর্তন করতে পারবেন।' };
    }
    const target = this.registry.users.find((u) => u.userId === targetUserId && u.arotId === arotId);
    if (!target) {
      return { ok: false, error: 'ব্যবহারকারী এই আড়তে পাওয়া যায়নি।' };
    }
    if (target.role === 'arot_admin' || target.role === 'platform_super_admin') {
      return { ok: false, error: 'অ্যাডমিনের অনুমতি বা ভূমিকা এখান থেকে পরিবর্তন করা যাবে না।' };
    }

    if (updates.displayName && updates.displayName.trim()) {
      target.displayName = updates.displayName.trim();
    }
    if (updates.mobile !== undefined) {
      target.mobile = updates.mobile.trim();
    }
    if (updates.role === 'moderator' || updates.role === 'staff') {
      target.role = updates.role;
    }
    if (updates.status === 'active' || updates.status === 'inactive') {
      target.status = updates.status;
      if (updates.status === 'inactive') {
        this.revokeUserSessions(target.userId);
      }
    }
    if (updates.permissions) {
      target.permissions = sanitizeRolePermissionMatrix(target.role, updates.permissions);
    } else if (target.role === 'staff') {
      target.permissions = sanitizeRolePermissionMatrix(target.role, target.permissions);
    }
    if (updates.staffScope) {
      target.staffScope = {
        canViewAllStaff: Boolean(updates.staffScope.canViewAllStaff),
        allowedStaffNames: Array.isArray(updates.staffScope.allowedStaffNames)
          ? updates.staffScope.allowedStaffNames.map((s) => s.trim()).filter(Boolean)
          : [],
      };
    }
    if (updates.newPassword && updates.newPassword.length > 0) {
      if (updates.newPassword.length < 6) {
        return { ok: false, error: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' };
      }
      target.passwordHash = hashPassword(updates.newPassword);
      this.revokeUserSessions(target.userId);
    }
    target.updatedAt = nowIso();

    this.appendAuditLog({
      actorUserId: actor.userId,
      actorUsername: actor.username,
      actorName: actor.displayName,
      actorRole: actor.role,
      targetArotId: arotId,
      action: updates.permissions ? 'UPDATE_USER_PERMISSIONS' : 'UPDATE_USER',
      summary: `"${target.displayName}" (${target.username})-এর তথ্য/অনুমতি আপডেট করা হয়েছে।`,
    });

    return { ok: true, user: sanitizeUser(target) };
  }

  public changeOwnPassword(
    actor: ArotUserPublic,
    currentPassword: string,
    newPassword: string
  ): { ok: boolean; error?: string } {
    if (actor.userId === 'env_super_admin') {
      return { ok: false, error: 'Environment Secret থেকে নির্ধারিত পাসওয়ার্ড Settings থেকে পরিবর্তন করতে হবে।' };
    }
    const target = this.registry.users.find((u) => u.userId === actor.userId);
    if (!target) return { ok: false, error: 'অ্যাকাউন্ট পাওয়া যায়নি।' };
    if (!verifyPassword(currentPassword, target.passwordHash)) {
      return { ok: false, error: 'বর্তমান পাসওয়ার্ড সঠিক নয়।' };
    }
    if (!newPassword || newPassword.length < 6) {
      return { ok: false, error: 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' };
    }
    target.passwordHash = hashPassword(newPassword);
    target.updatedAt = nowIso();
    this.appendAuditLog({
      actorUserId: actor.userId,
      actorUsername: actor.username,
      actorName: actor.displayName,
      actorRole: actor.role,
      targetArotId: actor.arotId,
      action: 'CHANGE_OWN_PASSWORD',
      summary: `${actor.displayName} নিজের পাসওয়ার্ড পরিবর্তন করেছেন।`,
    });
    return { ok: true };
  }

  public recordUnauthorizedAttempt(
    actor: ArotUserPublic,
    targetArotId: string | null,
    reason: string
  ): void {
    this.appendAuditLog({
      actorUserId: actor.userId,
      actorUsername: actor.username,
      actorName: actor.displayName,
      actorRole: actor.role,
      targetArotId,
      action: 'UNAUTHORIZED_ACCESS_ATTEMPT',
      summary: `অননুমোদিত প্রবেশ চেষ্টা প্রতিরোধ করা হয়েছে: ${reason}`,
    });
  }

  // ------------------------------------------------------------------
  // Tenant-Isolated Backend Data Store (.data/arot-data/<arotId>.json)
  // Confined strictly inside arotDataDir with path.sep verification
  // ------------------------------------------------------------------
  private resolveArotDataFilePath(arotId: string): string | null {
    if (!VALID_ID_REGEX.test(arotId)) return null;
    const candidate = path.resolve(this.arotDataDir, `${arotId}.json`);
    if (!candidate.startsWith(this.arotDataDir + path.sep)) return null;
    return candidate;
  }

  public getArotDataBundle(arotId: string): Record<string, unknown> {
    const filePath = this.resolveArotDataFilePath(arotId);
    if (!filePath) return {};
    if (fs.existsSync(filePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        const bundle = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
        this.arotBundlesCache.set(arotId, bundle);
        return bundle;
      } catch {
        return this.arotBundlesCache.get(arotId) ?? {};
      }
    }
    return this.arotBundlesCache.get(arotId) ?? {};
  }

  public saveArotModuleData(
    arotId: string,
    moduleKey: ModuleId | string,
    payload: unknown
  ): boolean {
    const filePath = this.resolveArotDataFilePath(arotId);
    if (!filePath) return false;
    const bundle = { ...this.getArotDataBundle(arotId) };
    bundle[moduleKey] = payload;
    bundle.updatedAt = nowIso();
    this.arotBundlesCache.set(arotId, bundle);
    writeJsonFileAtomic(filePath, JSON.stringify(bundle));
    if (isMongoConfigured()) {
      const bundleClone = structuredClone(bundle);
      this.enqueueMongoTask(async () => {
        const db = await getMongoDb();
        if (!db) return;
        await db.collection('arot_module_data').updateOne(
          { arotId },
          { $set: { arotId, bundle: bundleClone, updatedAt: bundleClone.updatedAt } },
          { upsert: true }
        );
      });
    }
    return true;
  }

  public restoreArotDataBundle(arotId: string, bundle: Record<string, unknown>): boolean {
    const filePath = this.resolveArotDataFilePath(arotId);
    if (!filePath || !bundle || typeof bundle !== 'object') return false;
    const sanitized = { ...bundle, updatedAt: nowIso() };
    this.arotBundlesCache.set(arotId, sanitized);
    writeJsonFileAtomic(filePath, JSON.stringify(sanitized));
    if (isMongoConfigured()) {
      const bundleClone = structuredClone(sanitized);
      this.enqueueMongoTask(async () => {
        const db = await getMongoDb();
        if (!db) return;
        await db.collection('arot_module_data').updateOne(
          { arotId },
          { $set: { arotId, bundle: bundleClone, updatedAt: bundleClone.updatedAt } },
          { upsert: true }
        );
      });
    }
    return true;
  }

  public checkUserPermission(
    user: ArotUserPublic,
    moduleId: ModuleId,
    action: PermissionAction,
    isReadOnlyInspection: boolean
  ): boolean {
    if (isReadOnlyInspection && action !== 'view' && action !== 'print') {
      return false;
    }
    if (user.role === 'staff' && moduleId === 'kotiyan' && action === 'manage') {
      return false;
    }
    if (user.role === 'staff' && moduleId === 'dashboard' && action !== 'view') {
      return false;
    }
    if (user.role === 'platform_super_admin' || user.role === 'arot_admin') {
      return true;
    }
    const mod = user.permissions?.[moduleId];
    return Boolean(mod && mod[action]);
  }

  public canUserUseKotiyanToBaki(user: ArotUserPublic, isReadOnlyInspection: boolean): boolean {
    if (isReadOnlyInspection) return false;
    if (user.role === 'staff') return false;
    if (user.role === 'platform_super_admin' || user.role === 'arot_admin') return true;
    if (user.role === 'moderator') {
      return (
        this.checkUserPermission(user, 'kotiyan', 'manage', false) &&
        this.checkUserPermission(user, 'baki', 'manage', false)
      );
    }
    return false;
  }

  public canUserAccessOwnedRecord(
    user: ArotUserPublic,
    record: Record<string, any> | null | undefined,
    parentRecord?: Record<string, any> | null
  ): boolean {
    if (user.role === 'platform_super_admin' || user.role === 'arot_admin') {
      return true;
    }
    if (user.role === 'moderator' && user.staffScope?.canViewAllStaff) {
      return true;
    }

    const userDisplay = (user.displayName || '').trim();
    const userUname = (user.username || '').trim().toLowerCase();
    const recUserId = [record?.createdByUserId, record?.assignedStaffId, record?.staffId]
      .find((v) => typeof v === 'string' && v.startsWith('usr_')) || '';
    const parentUserId = [parentRecord?.createdByUserId, parentRecord?.assignedStaffId]
      .find((v) => typeof v === 'string' && v.startsWith('usr_')) || '';
    const ownerName = String(
      record?.recordedBy ||
      record?.assignedStaffName ||
      record?.createdBy ||
      parentRecord?.assignedStaffName ||
      parentRecord?.createdBy ||
      ''
    ).trim();

    if (user.role === 'staff') {
      if (recUserId) return recUserId === user.userId;
      if (parentUserId && parentUserId.startsWith('usr_stf_') && parentUserId !== user.userId) {
        return false;
      }
      if (parentUserId && !ownerName) return parentUserId === user.userId;
      if (!ownerName) return parentUserId ? parentUserId === user.userId : false;
      return ownerName === userDisplay || (Boolean(userUname) && ownerName.toLowerCase() === userUname);
    }

    if (user.role === 'moderator') {
      if (recUserId && recUserId === user.userId) return true;
      if (parentUserId && parentUserId === user.userId) return true;
      const allowed = (user.staffScope?.allowedStaffNames || []).map((s) => s.trim()).filter(Boolean);
      if (!ownerName) return false;
      return ownerName === userDisplay || allowed.includes(ownerName);
    }

    return false;
  }

  public isOwnershipRestrictedUser(user: ArotUserPublic): boolean {
    return user.role === 'staff' || (user.role === 'moderator' && !user.staffScope?.canViewAllStaff);
  }

  private findStoredRecordById(bundle: Record<string, unknown>, kachiId: string): Record<string, any> | null {
    const searchKeys = ['chalan', 'kachi', 'toka', 'kotiyan'];
    for (const key of searchKeys) {
      const val = bundle[key];
      if (Array.isArray(val)) {
        const hit = val.find((item) => item && typeof item === 'object' && (item.kachiId === kachiId || item.id === kachiId));
        if (hit) return hit as Record<string, any>;
      } else if (val && typeof val === 'object') {
        const obj = val as Record<string, any>;
        if (Array.isArray(obj.records)) {
          const hit = obj.records.find((item: any) => item && typeof item === 'object' && (item.kachiId === kachiId || item.id === kachiId));
          if (hit) return hit;
        }
        if (obj[kachiId] && typeof obj[kachiId] === 'object') {
          return obj[kachiId];
        }
      }
    }
    return null;
  }

  private parseNumericValue(val: unknown): number {
    if (typeof val === 'number') return isNaN(val) ? 0 : val;
    if (typeof val !== 'string') return 0;
    const eng = val
      .replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
      .replace(/,/g, '')
      .trim();
    const num = Number(eng);
    return isNaN(num) ? 0 : num;
  }

  private extractKachiItemsFromBundle(bundle: Record<string, unknown>): Record<string, any>[] {
    const rawSources = [bundle.kachi, bundle.toka];
    const items: Record<string, any>[] = [];
    for (const src of rawSources) {
      if (!src) continue;
      if (Array.isArray(src)) {
        for (const item of src) {
          if (item && typeof item === 'object') items.push(item as Record<string, any>);
        }
      } else if (typeof src === 'object') {
        const obj = src as Record<string, any>;
        if (Array.isArray(obj.records)) {
          for (const item of obj.records) {
            if (item && typeof item === 'object') items.push(item);
          }
        } else if (Array.isArray(obj.kachis)) {
          for (const item of obj.kachis) {
            if (item && typeof item === 'object') items.push(item);
          }
        } else if (obj.kachiId || obj.id) {
          items.push(obj);
        } else {
          for (const v of Object.values(obj)) {
            if (v && typeof v === 'object') items.push(v as Record<string, any>);
          }
        }
      }
    }
    return items;
  }

  public getDashboardSummaryForUser(arotId: string, user: ArotUserPublic): PersonalDashboardSummary {
    const isStaff = user.role === 'staff';
    const isRestricted = this.isOwnershipRestrictedUser(user);
    if (!this.checkUserPermission(user, 'dashboard', 'view', false)) {
      return {
        scope: isStaff ? 'staff_personal' : 'arot_full',
        staffUserId: user.userId,
        staffDisplayName: user.displayName,
        kachiCount: 0,
        entryCount: 0,
        totalBira: 0,
        totalTaka: 0,
        ownedKachiIds: [],
      };
    }

    const bundle = this.getArotDataBundle(arotId);
    const allKachis = this.extractKachiItemsFromBundle(bundle);
    const seenKachiIds = new Set<string>();
    const seenRowIds = new Set<string>();
    const ownedKachiIds: string[] = [];

    let entryCount = 0;
    let totalBira = 0;
    let totalTaka = 0;

    for (const kachi of allKachis) {
      if (!kachi || kachi.isVoided) continue;
      const kId = String(kachi.id || kachi.kachiId || '').trim();
      if (!kId || seenKachiIds.has(kId)) continue;
      if (kachi.arotId && kachi.arotId !== arotId) continue;

      const rows: Record<string, any>[] = Array.isArray(kachi.rows) ? kachi.rows : [];
      const directlyOwnsKachi = !isRestricted || this.canUserAccessOwnedRecord(user, kachi);
      const hasAnyOwnedRow =
        !isRestricted || rows.some((r) => r && !r.isVoided && this.canUserAccessOwnedRecord(user, r, kachi));
      if (!directlyOwnsKachi && !hasAnyOwnedRow) {
        continue;
      }

      seenKachiIds.add(kId);
      let matchedRows = 0;

      for (const row of rows) {
        if (!row || row.isVoided) continue;
        const rId = String(row.id || row.entryId || '').trim();
        if (!rId || seenRowIds.has(rId)) continue;
        if (isRestricted && !this.canUserAccessOwnedRecord(user, row, kachi)) {
          continue;
        }
        seenRowIds.add(rId);
        matchedRows++;
        const qty = this.parseNumericValue(row.quantity);
        const rate = this.parseNumericValue(row.rate);
        const computed = Math.round(qty * rate * 100) / 100;
        const rowTotal =
          qty > 0 || rate > 0
            ? computed
            : (row.total !== undefined && row.total !== null && !isNaN(Number(row.total)) ? Number(row.total) : 0);
        totalBira += qty;
        totalTaka += rowTotal;
      }

      if (directlyOwnsKachi || matchedRows > 0) {
        ownedKachiIds.push(kId);
        entryCount += matchedRows;
      }
    }

    return {
      scope: isStaff ? 'staff_personal' : 'arot_full',
      staffUserId: user.userId,
      staffDisplayName: user.displayName,
      kachiCount: ownedKachiIds.length,
      entryCount,
      totalBira: Math.round(totalBira * 100) / 100,
      totalTaka: Math.round(totalTaka * 100) / 100,
      ownedKachiIds,
    };
  }

  public authorizeAndProcessModuleRead(
    arotId: string,
    moduleId: ModuleId,
    user: ArotUserPublic,
    requestedKachiId?: string
  ): { ok: boolean; status?: number; error?: string; data?: unknown } {
    const bundle = this.getArotDataBundle(arotId);
    const rawData = bundle[moduleId] ?? null;

    // Rule 3: Paner Dag Somosti ALWAYS returns unified Arot data across all staff
    if (moduleId === 'dag_somosti' || !this.isOwnershipRestrictedUser(user)) {
      return { ok: true, data: rawData };
    }

    if (moduleId === 'dashboard') {
      if (requestedKachiId) {
        const targetRec = this.findStoredRecordById(bundle, requestedKachiId);
        if (targetRec && !this.canUserAccessOwnedRecord(user, targetRec)) {
          return {
            ok: false,
            status: 403,
            error: 'অননুমোদিত: অন্য স্টাফের ড্যাশবোর্ড বা কাঁচি হিসাব দেখা যাবে না।',
          };
        }
      }
      return {
        ok: true,
        data: this.getDashboardSummaryForUser(arotId, user),
      };
    }

    const isOwnedModule = moduleId === 'chalan' || moduleId === 'kotiyan' || moduleId === 'kachi' || moduleId === 'toka';
    if (!isOwnedModule) {
      return { ok: true, data: rawData };
    }

    if (requestedKachiId) {
      const targetRec = this.findStoredRecordById(bundle, requestedKachiId);
      if (targetRec && !this.canUserAccessOwnedRecord(user, targetRec)) {
        return {
          ok: false,
          status: 403,
          error: 'অননুমোদিত: অন্য স্টাফের চালান বা খতিয়ান দেখা যাবে না।',
        };
      }
      if (!targetRec && rawData && typeof rawData === 'object' && !Array.isArray(rawData)) {
        const obj = rawData as Record<string, any>;
        if (obj[requestedKachiId] && !this.canUserAccessOwnedRecord(user, obj[requestedKachiId])) {
          return {
            ok: false,
            status: 403,
            error: 'অননুমোদিত: অন্য স্টাফের চালান বা খতিয়ান দেখা যাবে না।',
          };
        }
      }
    }

    if (!rawData) return { ok: true, data: null };

    const filterKachiRecordForUser = (item: Record<string, any>): Record<string, any> | null => {
      const ownsKachi = this.canUserAccessOwnedRecord(user, item);
      if (Array.isArray(item.rows)) {
        const accessibleRows = item.rows.filter(
          (r: any) => r && typeof r === 'object' && this.canUserAccessOwnedRecord(user, r, item)
        );
        if (!ownsKachi && accessibleRows.length === 0) return null;
        return { ...item, rows: accessibleRows };
      }
      return ownsKachi ? item : null;
    };

    if (Array.isArray(rawData)) {
      return {
        ok: true,
        data: rawData
          .map((item) => (item && typeof item === 'object' ? filterKachiRecordForUser(item as Record<string, any>) : null))
          .filter(Boolean),
      };
    }

    if (typeof rawData === 'object') {
      const obj = rawData as Record<string, any>;
      if (Array.isArray(obj.records)) {
        return {
          ok: true,
          data: {
            ...obj,
            records: obj.records
              .map((item: any) => (item && typeof item === 'object' ? filterKachiRecordForUser(item) : null))
              .filter(Boolean),
          },
        };
      }
      if (obj.kachiId || obj.id || obj.assignedStaffName || obj.createdByUserId || obj.recordedBy) {
        if (!this.canUserAccessOwnedRecord(user, obj)) {
          return {
            ok: false,
            status: 403,
            error: 'অননুমোদিত: অন্য স্টাফের হিসাব দেখার অনুমতি নেই।',
          };
        }
        return { ok: true, data: obj };
      }
      // Record map keyed by kachiId
      const filteredObj: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(obj)) {
        if (v && typeof v === 'object' && this.canUserAccessOwnedRecord(user, v as Record<string, any>)) {
          filteredObj[k] = v;
        }
      }
      return { ok: true, data: filteredObj };
    }

    return { ok: true, data: rawData };
  }

  public authorizeAndSaveModuleWrite(
    arotId: string,
    moduleId: ModuleId,
    user: ArotUserPublic,
    isReadOnlyInspection: boolean,
    body: Record<string, any>
  ): { ok: boolean; status?: number; error?: string } {
    const payload = body?.payload ?? null;
    const isKotiyanToBakiAttempt =
      body?.transferType === 'kotiyan_to_baki' ||
      body?.actionType === 'kotiyan_to_baki' ||
      (moduleId === 'kotiyan' && body?.action === 'manage') ||
      (moduleId === 'baki' && (body?.source === 'kotiyan' || payload?.source === 'kotiyan'));

    if (isKotiyanToBakiAttempt && !this.canUserUseKotiyanToBaki(user, isReadOnlyInspection)) {
      return {
        ok: false,
        status: 403,
        error: 'অননুমোদিত: স্টাফ অ্যাকাউন্ট থেকে খতিয়ান বাকি হিসাবে পাঠানো যাবে না।',
      };
    }

    if (user.role === 'staff' && moduleId === 'kotiyan' && body?.action === 'manage') {
      return {
        ok: false,
        status: 403,
        error: 'অননুমোদিত: স্টাফ অ্যাকাউন্টে খতিয়ান পরিচালনা অনুমোদিত নয়।',
      };
    }

    if (user.role === 'staff' && moduleId === 'dashboard') {
      return {
        ok: false,
        status: 403,
        error: 'অননুমোদিত: স্টাফ অ্যাকাউন্ট থেকে ড্যাশবোর্ড পরিবর্তন করা যাবে না।',
      };
    }

    const isOwnedModule = moduleId === 'chalan' || moduleId === 'kotiyan' || moduleId === 'kachi' || moduleId === 'toka';
    if (isOwnedModule && this.isOwnershipRestrictedUser(user)) {
      const bundle = this.getArotDataBundle(arotId);
      const targetKachiId = String(body?.kachiId || payload?.kachiId || payload?.id || '').trim();
      if (targetKachiId) {
        const existingRec = this.findStoredRecordById(bundle, targetKachiId);
        if (existingRec && !this.canUserAccessOwnedRecord(user, existingRec)) {
          return {
            ok: false,
            status: 403,
            error: 'অননুমোদিত: অন্য স্টাফের চালান, কাঁচি বা খতিয়ান পরিবর্তন করা যাবে না।',
          };
        }
      }

      const itemsToCheck: any[] = Array.isArray(payload)
        ? payload
        : payload && typeof payload === 'object' && Array.isArray(payload.records)
          ? payload.records
          : payload && typeof payload === 'object'
            ? [payload]
            : [];

      for (const item of itemsToCheck) {
        if (!item || typeof item !== 'object') continue;
        const itemId = String(item.kachiId || item.id || '').trim();
        if (itemId) {
          const existing = this.findStoredRecordById(bundle, itemId);
          if (existing && !this.canUserAccessOwnedRecord(user, existing)) {
            return {
              ok: false,
              status: 403,
              error: 'অননুমোদিত: অন্য স্টাফের চালান, কাঁচি বা খতিয়ান পরিবর্তন করা যাবে না।',
            };
          }
        }
        const hasExplicitOwner = Boolean(
          item.createdByUserId ||
          (typeof item.assignedStaffId === 'string' && item.assignedStaffId.startsWith('usr_')) ||
          item.assignedStaffName ||
          item.recordedBy ||
          item.createdBy
        );
        if (hasExplicitOwner && !this.canUserAccessOwnedRecord(user, item)) {
          return {
            ok: false,
            status: 403,
            error: 'অননুমোদিত: অন্য স্টাফের নামে ডেটা সংরক্ষণ বা সম্পাদনা করা যাবে না।',
          };
        }
        if (user.role === 'staff' && !item.createdByUserId) {
          item.createdByUserId = user.userId;
          if (!item.assignedStaffName) item.assignedStaffName = user.displayName;
        }
      }
    }

    const saved = this.saveArotModuleData(arotId, moduleId, payload);
    if (!saved) {
      return { ok: false, status: 400, error: 'আড়ত ডেটা সংরক্ষণ ব্যর্থ।' };
    }
    return { ok: true };
  }
}

export const authStore: AuthStore = (globalForAuth.__tokaHisabAuthStore ??= new AuthStore());

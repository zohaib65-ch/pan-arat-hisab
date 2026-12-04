/**
 * Cloud state sync — shared between browser (src/services/sync/cloudStateSync.ts)
 * and server (src/server/cloudStateStore.ts).
 *
 * Every piece of accounting data is stored on the server as one record per item:
 *   (arotId, section, id) -> { json, rev, deleted }
 * e.g. ('arot_x', 'kachis', 'kachi_17'), ('arot_x', 'customers', 'cust_3'),
 *      ('arot_x', 'dueLedgers', 'cust_3'), ('arot_x', 'meta', 'nextChalanSeq').
 * `rev` is a per-arot counter, so a device can ask "give me everything after rev N".
 */
import type { ModuleId } from '../types/auth';

export type CloudSectionKind = 'array' | 'map' | 'meta';

export interface CloudSectionDef {
  kind: CloudSectionKind;
  /** id field for 'array' sections */
  idField?: string;
  /** permission module checked on the server */
  module: ModuleId;
  /** records belong to a staff member (kachi ownership rules apply) */
  owned?: 'kachi' | 'byKachiKey' | 'auditActor';
  /** never delete on the server (local copy may be trimmed) */
  appendOnly?: boolean;
}

export const CLOUD_SECTIONS: Record<string, CloudSectionDef> = {
  kachis: { kind: 'array', idField: 'id', module: 'toka', owned: 'kachi' },
  customers: { kind: 'array', idField: 'customerId', module: 'customer' },
  dueLedgers: { kind: 'map', module: 'baki' },
  cashReceipts: { kind: 'array', idField: 'id', module: 'cash' },
  cashExpenses: { kind: 'array', idField: 'id', module: 'cash' },
  auditLogs: { kind: 'array', idField: 'auditId', module: 'toka', owned: 'auditActor', appendOnly: true },
  kotiyanBakiPostings: { kind: 'array', idField: 'postingId', module: 'kotiyan' },
  chalanDeductions: { kind: 'map', module: 'chalan', owned: 'byKachiKey' },
  chalanSupplierInfo: { kind: 'map', module: 'chalan', owned: 'byKachiKey' },
  chalanWorkingRows: { kind: 'map', module: 'chalan', owned: 'byKachiKey' },
  chalanNumbers: { kind: 'map', module: 'chalan', owned: 'byKachiKey' },
  meta: { kind: 'meta', module: 'dashboard' },
};

/** Permission module for each 'meta' record id. */
export const META_MODULES: Record<string, ModuleId> = {
  nextCustomerCodeSeq: 'customer',
  nextChalanSeq: 'chalan',
  isKotiyanFinalized: 'kotiyan',
  businessProfile: 'dashboard',
  moderatorChalanPermissions: 'chalan',
};

/** Only arot admins (and super admin) may change these meta records. */
export const ADMIN_ONLY_META = new Set(['businessProfile', 'moderatorChalanPermissions']);

/** Counters: on conflict the larger value always wins. */
const MAX_WINS_META = new Set(['nextCustomerCodeSeq', 'nextChalanSeq']);

/** Device-local / transient fields that must not be synced or compared. */
const TRANSIENT_FIELDS = new Set(['syncPending', 'syncedToCloud', 'isCollapsed']);

export interface CloudRecord {
  section: string;
  id: string;
  /** JSON of the value (absent when deleted) */
  json?: string;
  deleted?: boolean;
  rev: number;
}

export interface CloudPushItem {
  section: string;
  id: string;
  json?: string;
  deleted?: boolean;
  baseRev: number;
}

export type CloudPushResult =
  | { section: string; id: string; status: 'ok'; rev: number; json?: string; deleted?: boolean }
  | { section: string; id: string; status: 'conflict' | 'denied'; rev: number; json?: string; deleted?: boolean; error?: string };

export const recordKey = (section: string, id: string): string => `${section}|${id}`;

export function isValidSection(section: string): boolean {
  return Object.prototype.hasOwnProperty.call(CLOUD_SECTIONS, section);
}

export function isValidRecordId(id: unknown): id is string {
  return typeof id === 'string' && id.length > 0 && id.length <= 200;
}

/** Stable JSON without transient fields. */
export function toCloudJson(value: unknown): string {
  return JSON.stringify(value, (k, v) => (TRANSIENT_FIELDS.has(k) ? undefined : v));
}

/** cyrb53 string hash — fast, good enough to detect changes. */
export function hashString(str: string, seed = 0): string {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

// ---------------------------------------------------------------------------
// Conflict merge (two devices changed the same record since they last synced)
// ---------------------------------------------------------------------------
type Obj = Record<string, any>;
const isObj = (v: unknown): v is Obj => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const ID_FIELDS = ['id', 'auditId', 'postingId', 'customerId', 'entryId'];

function itemId(item: unknown): string | null {
  if (!isObj(item)) return null;
  for (const f of ID_FIELDS) if (typeof item[f] === 'string' && item[f]) return `${f}:${item[f]}`;
  return null;
}

function isIdArray(arr: unknown[]): boolean {
  return arr.length > 0 && arr.every((x) => itemId(x) !== null);
}

/** Newer of two versions of the same item: higher `version`, then later `updatedAt`; tie -> a (local). */
function pickNewer(a: Obj, b: Obj): Obj {
  const va = typeof a.version === 'number' ? a.version : null;
  const vb = typeof b.version === 'number' ? b.version : null;
  if (va !== null && vb !== null && va !== vb) return va > vb ? a : b;
  const ta = String(a.updatedAt || a.voidedAt || a.deletedAt || a.createdAt || '');
  const tb = String(b.updatedAt || b.voidedAt || b.deletedAt || b.createdAt || '');
  if (ta && tb && ta !== tb) return ta > tb ? a : b;
  return a;
}

/** Union by id; items in both are resolved with mergeObjects. Order: local first, then remote-only. */
function mergeIdArrays(local: unknown[], remote: unknown[]): unknown[] {
  const remoteById = new Map<string, unknown>();
  for (const r of remote) {
    const id = itemId(r);
    if (id) remoteById.set(id, r);
  }
  const seen = new Set<string>();
  const out: unknown[] = [];
  for (const l of local) {
    const id = itemId(l);
    if (!id) continue;
    seen.add(id);
    const r = remoteById.get(id);
    out.push(r === undefined ? l : mergeObjects(l as Obj, r as Obj));
  }
  for (const r of remote) {
    const id = itemId(r);
    if (id && !seen.has(id)) out.push(r);
  }
  return out;
}

/** Field values come from the newer side; lists of items with ids are unioned (rows, due entries, payments). */
function mergeObjects(local: Obj, remote: Obj): Obj {
  const newer = pickNewer(local, remote);
  const out: Obj = { ...newer };
  for (const key of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const lv = local[key];
    const rv = remote[key];
    if (Array.isArray(lv) && Array.isArray(rv) && (isIdArray(lv) || isIdArray(rv))) {
      out[key] = mergeIdArrays(lv, rv);
    }
  }
  return out;
}

/** Merge a local and a remote version of one record. `undefined` = deleted on that side. */
export function mergeCloudValues(section: string, id: string, local: unknown, remote: unknown): unknown {
  if (local === undefined) return remote;
  if (remote === undefined) return local;
  if (section === 'meta' && MAX_WINS_META.has(id) && typeof local === 'number' && typeof remote === 'number') {
    return Math.max(local, remote);
  }
  if (isObj(local) && isObj(remote)) return mergeObjects(local, remote);
  if (Array.isArray(local) && Array.isArray(remote) && (isIdArray(local) || isIdArray(remote))) {
    return mergeIdArrays(local, remote);
  }
  return local;
}

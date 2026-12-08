import { NextResponse } from 'next/server';
import { authStore, type ServerSessionRecord } from './authStore';
import type { ArotAccount, ArotUserPublic, ModuleId, PermissionAction } from '../types/auth';

export interface AuthContext {
  session: ServerSessionRecord;
  user: ArotUserPublic;
  arot: ArotAccount | null;
  inspectedArot: ArotAccount | null;
}

export const ALLOWED_MODULES: ModuleId[] = [
  'dashboard',
  'toka',
  'kachi',
  'customer',
  'chalan',
  'kotiyan',
  'dag_somosti',
  'baki',
  'cash',
  'restore',
];

export async function readJsonBody(req: Request): Promise<Record<string, any>> {
  try {
    const parsed = await req.json();
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, any>;
    }
    return {};
  } catch {
    return {};
  }
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.get('authorization');
  if (!header || typeof header !== 'string') return null;
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

export async function authenticateRequest(
  req: Request
): Promise<{ ok: true; auth: AuthContext } | { ok: false; response: NextResponse }> {
  await authStore.ensureMongoHydrated();
  const token = extractBearerToken(req);
  if (!token) {
    return {
      ok: false,
      response: NextResponse.json({ ok: false, error: 'অননুমোদিত: লগইন সেশন প্রয়োজন।' }, { status: 401 }),
    };
  }
  let result = authStore.authenticateToken(token);
  if (!result.ok && (await authStore.loadSessionFromMongo(token))) {
    result = authStore.authenticateToken(token);
  }
  if (!result.ok || !result.session || !result.user) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: result.error || 'সেশন অবৈধ বা মেয়াদোত্তীর্ণ।' },
        { status: 401 }
      ),
    };
  }
  return {
    ok: true,
    auth: {
      session: result.session,
      user: result.user,
      arot: result.arot || null,
      inspectedArot: result.inspectedArot || null,
    },
  };
}

export function requirePlatformSuperAdmin(auth: AuthContext): NextResponse | null {
  if (auth.user.role !== 'platform_super_admin') {
    authStore.recordUnauthorizedAttempt(auth.user, null, 'Super Admin endpoint access denied');
    return NextResponse.json(
      { ok: false, error: 'শুধুমাত্র সুপার অ্যাডমিন এই অংশ ব্যবহার করতে পারবেন।' },
      { status: 403 }
    );
  }
  return null;
}

export function requireArotTenantAccess(
  auth: AuthContext,
  arotId: string,
  isMutation: boolean
): NextResponse | null {
  const targetArotId = String(arotId || '').trim();
  if (!targetArotId) {
    return NextResponse.json({ ok: false, error: 'আড়ত আইডি অনুপস্থিত।' }, { status: 400 });
  }

  if (auth.user.role === 'platform_super_admin') {
    if (auth.session.inspectedArotId !== targetArotId) {
      authStore.recordUnauthorizedAttempt(
        auth.user,
        targetArotId,
        `Super Admin attempted data route for ${targetArotId} without active inspection entry`
      );
      return NextResponse.json(
        { ok: false, error: 'নির্দিষ্ট আড়তে প্রবেশ করে তারপর ডেটা দেখুন।' },
        { status: 403 }
      );
    }
    if (isMutation && auth.session.inspectionReadOnly) {
      return NextResponse.json(
        {
          ok: false,
          error: 'রিড-অনলি পরিদর্শন মোডে পরিবর্তন অনুমোদিত নয়। অনুমোদিত সম্পাদনা মোড চালু করুন।',
        },
        { status: 403 }
      );
    }
    return null;
  }

  if (auth.user.arotId !== targetArotId) {
    authStore.recordUnauthorizedAttempt(
      auth.user,
      targetArotId,
      `Cross-arot tenant access blocked (user arot=${auth.user.arotId}, target=${targetArotId})`
    );
    return NextResponse.json(
      {
        ok: false,
        error: 'অননুমোদিত: অন্য আড়তের তথ্য দেখা বা পরিবর্তন করা সম্পূর্ণ নিষিদ্ধ।',
      },
      { status: 403 }
    );
  }

  return null;
}

export function requireModulePermission(
  auth: AuthContext,
  moduleId: ModuleId,
  action: PermissionAction,
  arotIdParam?: string
): NextResponse | null {
  const readOnly = auth.user.role === 'platform_super_admin' && auth.session.inspectionReadOnly;
  if (!authStore.checkUserPermission(auth.user, moduleId, action, readOnly)) {
    authStore.recordUnauthorizedAttempt(
      auth.user,
      String(arotIdParam || auth.user.arotId || ''),
      `Missing permission ${moduleId}:${action}`
    );
    return NextResponse.json(
      {
        ok: false,
        error: `অনুমতি নেই: আপনার "${moduleId}" বিভাগে "${action}" করার অনুমতি নেই।`,
      },
      { status: 403 }
    );
  }
  return null;
}

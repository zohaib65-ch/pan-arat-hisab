import { type NextRequest, NextResponse } from 'next/server';
import { authStore } from '@/src/server/authStore';
import { getLatestArotSeq, publishArotSyncEvent } from '@/src/server/syncStore';
import {
  ALLOWED_MODULES,
  authenticateRequest,
  readJsonBody,
  requireArotTenantAccess,
  requireModulePermission,
} from '@/src/server/apiAuth';
import type { ModuleId, PermissionAction } from '@/src/types/auth';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ arotId: string; moduleId: string }> }
) {
  const authed = await authenticateRequest(req);
  if (!authed.ok) return authed.response;
  const { auth } = authed;
  const { arotId: rawArotId, moduleId: rawModuleId } = await context.params;
  const arotId = String(rawArotId || '');
  const mod = String(rawModuleId || '') as ModuleId;

  const tenantErr = requireArotTenantAccess(auth, arotId, false);
  if (tenantErr) return tenantErr;

  if (!ALLOWED_MODULES.includes(mod)) {
    return NextResponse.json({ ok: false, error: 'অবৈধ মডিউল নাম।' }, { status: 400 });
  }

  const permErr = requireModulePermission(auth, mod, 'view', arotId);
  if (permErr) return permErr;

  const requestedKachiId = req.nextUrl.searchParams.get('kachiId')?.trim() || undefined;
  if (mod === 'dashboard' && auth.user.role === 'staff') {
    const qUserId = (req.nextUrl.searchParams.get('userId') || '').trim();
    const qStaffId = (req.nextUrl.searchParams.get('staffId') || '').trim();
    const qStaffName = (req.nextUrl.searchParams.get('staffName') || '').trim();
    const invalidUserId = Boolean(qUserId && qUserId !== auth.user.userId);
    const invalidStaffId = Boolean(
      qStaffId && qStaffId !== auth.user.userId && qStaffId !== `staff_${auth.user.displayName.trim()}`
    );
    const invalidStaffName = Boolean(qStaffName && qStaffName !== auth.user.displayName.trim());
    if (invalidUserId || invalidStaffId || invalidStaffName) {
      authStore.recordUnauthorizedAttempt(
        auth.user,
        arotId,
        'Blocked cross-staff dashboard module query'
      );
      return NextResponse.json(
        {
          ok: false,
          error: 'অননুমোদিত: অন্য স্টাফের ড্যাশবোর্ড হিসাব দেখা যাবে না।',
        },
        { status: 403 }
      );
    }
  }

  await authStore.hydrateArotBundleFromMongo(arotId);
  const result = authStore.authorizeAndProcessModuleRead(arotId, mod, auth.user, requestedKachiId);
  if (!result.ok) {
    authStore.recordUnauthorizedAttempt(
      auth.user,
      arotId,
      `Blocked unauthorized read on ${mod}${requestedKachiId ? ` (kachiId=${requestedKachiId})` : ''}`
    );
    return NextResponse.json(
      { ok: false, error: result.error },
      { status: result.status || 403 }
    );
  }

  return NextResponse.json({ ok: true, arotId, moduleId: mod, data: result.data ?? null });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ arotId: string; moduleId: string }> }
) {
  const authed = await authenticateRequest(req);
  if (!authed.ok) return authed.response;
  const { auth } = authed;
  const { arotId: rawArotId, moduleId: rawModuleId } = await context.params;
  const arotId = String(rawArotId || '');
  const mod = String(rawModuleId || '') as ModuleId;

  const tenantErr = requireArotTenantAccess(auth, arotId, true);
  if (tenantErr) return tenantErr;

  if (!ALLOWED_MODULES.includes(mod)) {
    return NextResponse.json({ ok: false, error: 'অবৈধ মডিউল নাম।' }, { status: 400 });
  }

  const body = await readJsonBody(req);
  const actionRaw = String(body?.action || 'edit') as PermissionAction;

  const isKotiyanToBakiAttempt =
    body?.transferType === 'kotiyan_to_baki' ||
    body?.actionType === 'kotiyan_to_baki' ||
    (mod === 'baki' && (body?.source === 'kotiyan' || body?.payload?.source === 'kotiyan'));
  const readOnly = auth.user.role === 'platform_super_admin' && auth.session.inspectionReadOnly;
  if (isKotiyanToBakiAttempt && !authStore.canUserUseKotiyanToBaki(auth.user, readOnly)) {
    authStore.recordUnauthorizedAttempt(
      auth.user,
      arotId,
      `Blocked Kotiyan-to-Baki attempt by ${auth.user.role}`
    );
    return NextResponse.json(
      {
        ok: false,
        error: 'অননুমোদিত: স্টাফ অ্যাকাউন্ট থেকে খতিয়ান বাকি হিসাবে পাঠানো যাবে না।',
      },
      { status: 403 }
    );
  }

  const validActions: PermissionAction[] = [
    'view',
    'create',
    'edit',
    'delete',
    'print',
    'restore',
    'manage',
  ];
  const action: PermissionAction = validActions.includes(actionRaw) ? actionRaw : 'edit';

  const permErr = requireModulePermission(auth, mod, action, arotId);
  if (permErr) return permErr;

  await authStore.hydrateArotBundleFromMongo(arotId);
  const result = authStore.authorizeAndSaveModuleWrite(arotId, mod, auth.user, readOnly, body);
  if (!result.ok) {
    if (result.status === 403) {
      authStore.recordUnauthorizedAttempt(
        auth.user,
        arotId,
        `Blocked unauthorized write on ${mod}: ${result.error}`
      );
    }
    return NextResponse.json(
      { ok: false, error: result.error },
      { status: result.status || 400 }
    );
  }

  await authStore.flushPendingMongoSync();

  publishArotSyncEvent({
    arotId,
    seq: getLatestArotSeq(arotId) + 1,
    updatedAt: new Date().toISOString(),
    actorUserId: auth.user.userId,
    entityTypes: [mod],
    syncedCount: 1,
  });

  return NextResponse.json({ ok: true, arotId, moduleId: mod });
}

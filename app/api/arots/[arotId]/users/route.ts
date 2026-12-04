import { NextResponse } from 'next/server';
import { authStore } from '@/src/server/authStore';
import { authenticateRequest, readJsonBody, requireArotTenantAccess } from '@/src/server/apiAuth';

export async function GET(
  req: Request,
  context: { params: Promise<{ arotId: string }> }
) {
  const authed = await authenticateRequest(req);
  if (!authed.ok) return authed.response;
  const { auth } = authed;
  const { arotId: rawArotId } = await context.params;
  const arotId = String(rawArotId || '');

  const tenantErr = requireArotTenantAccess(auth, arotId, false);
  if (tenantErr) return tenantErr;

  if (
    auth.user.role !== 'arot_admin' &&
    auth.user.role !== 'platform_super_admin' &&
    auth.user.role !== 'moderator'
  ) {
    return NextResponse.json(
      { ok: false, error: 'ব্যবহারকারী তালিকা দেখার অনুমতি নেই।' },
      { status: 403 }
    );
  }

  const users = authStore.getArotUsers(arotId);
  const filteredUsers =
    auth.user.role === 'moderator' ? users.filter((u) => u.role !== 'arot_admin') : users;

  return NextResponse.json({
    ok: true,
    users: filteredUsers,
    auditLogs: authStore.getArotAuditLogs(arotId),
  });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ arotId: string }> }
) {
  const authed = await authenticateRequest(req);
  if (!authed.ok) return authed.response;
  const { auth } = authed;
  const { arotId: rawArotId } = await context.params;
  const arotId = String(rawArotId || '');

  const tenantErr = requireArotTenantAccess(auth, arotId, true);
  if (tenantErr) return tenantErr;

  const body = await readJsonBody(req);
  const result = authStore.createArotUser(auth.user, arotId, {
    displayName: String(body.displayName || ''),
    mobile: String(body.mobile || ''),
    username: String(body.username || ''),
    password: String(body.password || ''),
    role: body.role === 'moderator' ? 'moderator' : 'staff',
    permissions: body.permissions,
    staffScope: body.staffScope,
    status: body.status === 'inactive' ? 'inactive' : 'active',
  });
  if (!result.ok) {
    return NextResponse.json(result, {
      status: result.error?.includes('শুধুমাত্র আড়ত অ্যাডমিন') ? 403 : 400,
    });
  }
  await authStore.flushPendingMongoSync();
  return NextResponse.json(result);
}

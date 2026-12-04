import { NextResponse } from 'next/server';
import { authStore } from '@/src/server/authStore';
import { authenticateRequest, readJsonBody, requireArotTenantAccess } from '@/src/server/apiAuth';

export async function PATCH(
  req: Request,
  context: { params: Promise<{ arotId: string; userId: string }> }
) {
  const authed = await authenticateRequest(req);
  if (!authed.ok) return authed.response;
  const { auth } = authed;
  const { arotId: rawArotId, userId: rawUserId } = await context.params;
  const arotId = String(rawArotId || '');
  const userId = String(rawUserId || '');

  const tenantErr = requireArotTenantAccess(auth, arotId, true);
  if (tenantErr) return tenantErr;

  const body = await readJsonBody(req);
  const result = authStore.updateArotUser(auth.user, arotId, userId, {
    displayName: body.displayName !== undefined ? String(body.displayName) : undefined,
    mobile: body.mobile !== undefined ? String(body.mobile) : undefined,
    role: body.role === 'moderator' || body.role === 'staff' ? body.role : undefined,
    status: body.status === 'active' || body.status === 'inactive' ? body.status : undefined,
    permissions: body.permissions,
    staffScope: body.staffScope,
    newPassword: body.newPassword !== undefined ? String(body.newPassword) : undefined,
  });
  if (!result.ok) {
    return NextResponse.json(result, {
      status: result.error?.includes('শুধুমাত্র আড়ত অ্যাডমিন') ? 403 : 400,
    });
  }
  await authStore.flushPendingMongoSync();
  return NextResponse.json(result);
}

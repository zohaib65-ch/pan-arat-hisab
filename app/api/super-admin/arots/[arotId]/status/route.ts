import { NextResponse } from 'next/server';
import { authStore } from '@/src/server/authStore';
import { authenticateRequest, readJsonBody, requirePlatformSuperAdmin } from '@/src/server/apiAuth';

export async function PATCH(
  req: Request,
  context: { params: Promise<{ arotId: string }> }
) {
  const authed = await authenticateRequest(req);
  if (!authed.ok) return authed.response;
  const adminErr = requirePlatformSuperAdmin(authed.auth);
  if (adminErr) return adminErr;

  const { arotId } = await context.params;
  const body = await readJsonBody(req);
  const status = body?.status === 'inactive' ? 'inactive' : 'active';
  const result = authStore.updateArotStatus(authed.auth.user, String(arotId || ''), status);
  if (!result.ok) {
    return NextResponse.json(result, { status: 400 });
  }
  await authStore.flushPendingMongoSync();
  return NextResponse.json(result);
}

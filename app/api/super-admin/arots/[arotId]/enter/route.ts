import { NextResponse } from 'next/server';
import { authStore } from '@/src/server/authStore';
import { authenticateRequest, requirePlatformSuperAdmin } from '@/src/server/apiAuth';

export async function POST(
  req: Request,
  context: { params: Promise<{ arotId: string }> }
) {
  const authed = await authenticateRequest(req);
  if (!authed.ok) return authed.response;
  const adminErr = requirePlatformSuperAdmin(authed.auth);
  if (adminErr) return adminErr;

  const { arotId } = await context.params;
  const result = authStore.enterArotInspection(
    authed.auth.session.sessionId,
    authed.auth.user,
    String(arotId || '')
  );
  if (!result.ok) {
    return NextResponse.json(result, { status: 404 });
  }
  await authStore.flushPendingMongoSync();
  return NextResponse.json(result);
}

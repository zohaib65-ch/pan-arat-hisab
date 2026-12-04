import { NextResponse } from 'next/server';
import { authStore } from '@/src/server/authStore';
import { authenticateRequest, readJsonBody, requirePlatformSuperAdmin } from '@/src/server/apiAuth';

export async function POST(
  req: Request,
  context: { params: Promise<{ arotId: string }> }
) {
  const authed = await authenticateRequest(req);
  if (!authed.ok) return authed.response;
  const adminErr = requirePlatformSuperAdmin(authed.auth);
  if (adminErr) return adminErr;

  const { arotId } = await context.params;
  const body = await readJsonBody(req);
  const readOnly = body?.readOnly !== false;
  const result = authStore.setInspectionMode(
    authed.auth.session.sessionId,
    authed.auth.user,
    String(arotId || ''),
    readOnly
  );
  if (!result.ok) {
    return NextResponse.json(result, { status: 400 });
  }
  await authStore.flushPendingMongoSync();
  return NextResponse.json(result);
}

import { NextResponse } from 'next/server';
import { authStore } from '@/src/server/authStore';
import { authenticateRequest, requirePlatformSuperAdmin } from '@/src/server/apiAuth';

export async function POST(req: Request) {
  const authed = await authenticateRequest(req);
  if (!authed.ok) return authed.response;
  const adminErr = requirePlatformSuperAdmin(authed.auth);
  if (adminErr) return adminErr;

  const result = authStore.exitArotInspection(authed.auth.session.sessionId, authed.auth.user);
  await authStore.flushPendingMongoSync();
  return NextResponse.json(result);
}

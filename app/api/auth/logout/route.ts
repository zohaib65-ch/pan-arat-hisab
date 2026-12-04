import { NextResponse } from 'next/server';
import { authStore } from '@/src/server/authStore';
import { authenticateRequest } from '@/src/server/apiAuth';

export async function POST(req: Request) {
  const authed = await authenticateRequest(req);
  if (!authed.ok) return authed.response;
  const { auth } = authed;
  authStore.logout(auth.session.sessionId, auth.user);
  await authStore.flushPendingMongoSync();
  return NextResponse.json({ ok: true });
}

import { NextResponse } from 'next/server';
import { authStore } from '@/src/server/authStore';
import { authenticateRequest, readJsonBody } from '@/src/server/apiAuth';

export async function POST(req: Request) {
  const authed = await authenticateRequest(req);
  if (!authed.ok) return authed.response;
  const body = await readJsonBody(req);
  const resChange = authStore.changeOwnPassword(
    authed.auth.user,
    String(body.currentPassword || ''),
    String(body.newPassword || '')
  );
  if (!resChange.ok) {
    return NextResponse.json(resChange, { status: 400 });
  }
  await authStore.flushPendingMongoSync();
  return NextResponse.json(resChange);
}

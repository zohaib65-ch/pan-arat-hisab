import { NextResponse } from 'next/server';
import { authStore } from '@/src/server/authStore';
import { readJsonBody } from '@/src/server/apiAuth';
import { clientIp, loginBlockedFor, recordLoginFailure, recordLoginSuccess } from '@/src/server/loginRateLimit';

export async function POST(req: Request) {
  await authStore.ensureMongoHydrated();
  const body = await readJsonBody(req);
  const username = String(body.username || '');
  const ip = clientIp(req);
  const wait = loginBlockedFor(username, ip);
  if (wait > 0) {
    const minutes = Math.ceil(wait / 60);
    return NextResponse.json(
      { ok: false, error: `অনেকবার ভুল পাসওয়ার্ড দেওয়া হয়েছে। ${minutes} মিনিট পরে আবার চেষ্টা করুন।` },
      { status: 429, headers: { 'Retry-After': String(wait) } },
    );
  }
  const result = await authStore.login(username, String(body.password || ''));
  if (!result.ok) {
    recordLoginFailure(username, ip);
    return NextResponse.json(result, { status: 401 });
  }
  recordLoginSuccess(username);
  await authStore.flushPendingMongoSync();
  return NextResponse.json({
    ok: true,
    token: result.token,
    user: result.user,
    arot: result.arot,
    inspectedArot: null,
    inspectionReadOnly: false,
    expiresAt: result.expiresAt,
  });
}

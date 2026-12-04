import { NextResponse } from 'next/server';
import { authStore } from '@/src/server/authStore';
import { readJsonBody } from '@/src/server/apiAuth';

export async function POST(req: Request) {
  const body = await readJsonBody(req);
  const result = authStore.login(String(body.username || ''), String(body.password || ''));
  if (!result.ok) {
    return NextResponse.json(result, { status: 401 });
  }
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

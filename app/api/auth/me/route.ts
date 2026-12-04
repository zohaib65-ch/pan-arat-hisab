import { NextResponse } from 'next/server';
import { authenticateRequest } from '@/src/server/apiAuth';

export async function GET(req: Request) {
  const authed = await authenticateRequest(req);
  if (!authed.ok) return authed.response;
  const { auth } = authed;
  return NextResponse.json({
    ok: true,
    user: auth.user,
    arot: auth.arot,
    inspectedArot: auth.inspectedArot,
    inspectionReadOnly:
      auth.user.role === 'platform_super_admin' ? auth.session.inspectionReadOnly : false,
    expiresAt: new Date(auth.session.expiresAt).toISOString(),
  });
}

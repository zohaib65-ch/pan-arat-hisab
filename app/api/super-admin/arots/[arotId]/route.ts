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
  const result = authStore.updateArotAndAdmin(authed.auth.user, String(arotId || ''), {
    bismillahText: body.bismillahText !== undefined ? String(body.bismillahText) : undefined,
    name: body.name !== undefined ? String(body.name) : undefined,
    ownerName: body.ownerName !== undefined ? String(body.ownerName) : undefined,
    phone: body.phone !== undefined ? String(body.phone) : undefined,
    address: body.address !== undefined ? String(body.address) : undefined,
    founder: body.founder !== undefined ? String(body.founder) : undefined,
    marka: body.marka !== undefined ? String(body.marka) : undefined,
    adminDisplayName: body.adminDisplayName !== undefined ? String(body.adminDisplayName) : undefined,
    adminUsername: body.adminUsername !== undefined ? String(body.adminUsername) : undefined,
    adminMobile: body.adminMobile !== undefined ? String(body.adminMobile) : undefined,
    adminPassword: body.adminPassword !== undefined ? String(body.adminPassword) : undefined,
    adminStatus:
      body.adminStatus === 'inactive'
        ? 'inactive'
        : body.adminStatus === 'active'
          ? 'active'
          : undefined,
  });
  if (!result.ok) {
    return NextResponse.json(result, { status: 400 });
  }
  await authStore.flushPendingMongoSync();
  return NextResponse.json(result);
}

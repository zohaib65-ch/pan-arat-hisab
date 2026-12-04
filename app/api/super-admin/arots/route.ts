import { NextResponse } from 'next/server';
import { authStore } from '@/src/server/authStore';
import { authenticateRequest, readJsonBody, requirePlatformSuperAdmin } from '@/src/server/apiAuth';

export async function GET(req: Request) {
  const authed = await authenticateRequest(req);
  if (!authed.ok) return authed.response;
  const adminErr = requirePlatformSuperAdmin(authed.auth);
  if (adminErr) return adminErr;

  return NextResponse.json({ ok: true, ...authStore.getSuperAdminOverview() });
}

export async function POST(req: Request) {
  const authed = await authenticateRequest(req);
  if (!authed.ok) return authed.response;
  const adminErr = requirePlatformSuperAdmin(authed.auth);
  if (adminErr) return adminErr;

  const body = await readJsonBody(req);
  const result = authStore.createArot(authed.auth.user, {
    bismillahText: body.bismillahText !== undefined ? String(body.bismillahText) : undefined,
    name: String(body.name || ''),
    ownerName: String(body.ownerName || ''),
    phone: String(body.phone || ''),
    address: String(body.address || ''),
    founder: body.founder !== undefined ? String(body.founder) : undefined,
    marka: body.marka !== undefined ? String(body.marka) : undefined,
    adminDisplayName: String(body.adminDisplayName || ''),
    adminUsername: String(body.adminUsername || ''),
    adminPassword: String(body.adminPassword || ''),
    adminMobile: String(body.adminMobile || ''),
  });
  if (!result.ok) {
    return NextResponse.json(result, { status: 400 });
  }
  await authStore.flushPendingMongoSync();
  return NextResponse.json(result);
}

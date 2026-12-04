import { NextResponse } from 'next/server';
import { authStore } from '@/src/server/authStore';
import { readJsonBody } from '@/src/server/apiAuth';

export async function POST(req: Request) {
  await authStore.ensureMongoHydrated();
  const body = await readJsonBody(req);
  const result = authStore.bootstrapFirstRun({
    superAdminName: String(body.superAdminName || ''),
    superAdminUsername: String(body.superAdminUsername || ''),
    superAdminPassword: String(body.superAdminPassword || ''),
    arotAdminName: body.arotAdminName ? String(body.arotAdminName) : undefined,
    arotAdminUsername: body.arotAdminUsername ? String(body.arotAdminUsername) : undefined,
    arotAdminPassword: body.arotAdminPassword ? String(body.arotAdminPassword) : undefined,
    arotAdminMobile: body.arotAdminMobile ? String(body.arotAdminMobile) : undefined,
  });
  if (!result.ok) {
    return NextResponse.json(result, {
      status: result.error?.includes('ইতিমধ্যেই') ? 403 : 400,
    });
  }
  await authStore.flushPendingMongoSync();
  return NextResponse.json(result);
}

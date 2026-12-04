import { connection, NextResponse } from 'next/server';
import { authStore } from '@/src/server/authStore';

export async function GET() {
  await connection();
  await authStore.ensureMongoHydrated();
  return NextResponse.json({ ok: true, ...authStore.getBootstrapStatus() });
}

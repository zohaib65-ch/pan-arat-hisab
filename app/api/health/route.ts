import { connection, NextResponse } from 'next/server';
import { getMongoHealth } from '@/src/server/mongodb';

export async function GET() {
  await connection();
  const database = await getMongoHealth();
  return NextResponse.json({
    ok: true,
    service: 'toka-hisab-erp',
    database,
    timestamp: new Date().toISOString(),
  });
}

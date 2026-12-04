import { connection, NextResponse } from 'next/server';

export async function GET() {
  await connection();
  return NextResponse.json({
    ok: true,
    service: 'toka-hisab-erp',
    timestamp: new Date().toISOString(),
  });
}

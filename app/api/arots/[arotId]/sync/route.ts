import { NextResponse } from 'next/server';
import {
  authenticateRequest,
  readJsonBody,
  requireArotTenantAccess,
} from '@/src/server/apiAuth';
import { applySyncBatch } from '@/src/server/syncStore';
import type { SyncQueueItem } from '@/src/types/index';

export async function POST(
  req: Request,
  context: { params: Promise<{ arotId: string }> }
) {
  const authed = await authenticateRequest(req);
  if (!authed.ok) return authed.response;
  const { auth } = authed;
  const { arotId: rawArotId } = await context.params;
  const arotId = String(rawArotId || '').trim();

  const tenantErr = requireArotTenantAccess(auth, arotId, true);
  if (tenantErr) return tenantErr;

  const body = await readJsonBody(req);
  const items = Array.isArray(body.items) ? (body.items as SyncQueueItem[]) : [];
  if (items.length === 0) {
    return NextResponse.json({
      ok: true,
      arotId,
      syncedQueueIds: [],
      skippedDuplicateIds: [],
      latestSeq: 0,
      serverTime: new Date().toISOString(),
    });
  }

  const result = await applySyncBatch(arotId, items.slice(0, 200), auth.user);
  return NextResponse.json({ ...result, arotId });
}

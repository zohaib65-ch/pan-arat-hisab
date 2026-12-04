import { type NextRequest, NextResponse } from 'next/server';
import { authenticateRequest, requireArotTenantAccess } from '@/src/server/apiAuth';
import { pullCloudState, pushCloudState } from '@/src/server/cloudStateStore';
import type { CloudPushItem } from '@/src/lib/cloudSyncShared';

/** GET /api/arots/:arotId/state?since=<rev>  -> records changed after rev (paged, see hasMore) */
export async function GET(req: NextRequest, context: { params: Promise<{ arotId: string }> }) {
  const authed = await authenticateRequest(req);
  if (!authed.ok) return authed.response;
  const { auth } = authed;
  const arotId = String((await context.params).arotId || '').trim();
  const tenantErr = requireArotTenantAccess(auth, arotId, false);
  if (tenantErr) return tenantErr;

  const since = Math.max(0, Number(req.nextUrl.searchParams.get('since')) || 0);
  const result = await pullCloudState(arotId, auth.user, since);
  return NextResponse.json({ ok: true, arotId, ...result });
}

/** POST /api/arots/:arotId/state  { items: CloudPushItem[] } -> per-item ok / conflict / denied */
export async function POST(req: Request, context: { params: Promise<{ arotId: string }> }) {
  const authed = await authenticateRequest(req);
  if (!authed.ok) return authed.response;
  const { auth } = authed;
  const arotId = String((await context.params).arotId || '').trim();
  const tenantErr = requireArotTenantAccess(auth, arotId, true);
  if (tenantErr) return tenantErr;

  let body: { items?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'অবৈধ অনুরোধ' }, { status: 400 });
  }
  const items = Array.isArray(body?.items) ? (body.items as CloudPushItem[]).slice(0, 500) : [];
  const readOnly = auth.user.role === 'platform_super_admin' && Boolean(auth.session.inspectionReadOnly);
  const result = await pushCloudState(arotId, auth.user, readOnly, items);
  return NextResponse.json({ ok: true, arotId, ...result });
}

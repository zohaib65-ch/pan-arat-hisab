import { type NextRequest, NextResponse } from 'next/server';
import { authStore } from '@/src/server/authStore';
import { authenticateRequest, requireArotTenantAccess } from '@/src/server/apiAuth';
import { getLatestArotSeq, subscribeArotSyncEvents } from '@/src/server/syncStore';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ arotId: string }> }
) {
  // Support Bearer header or ?token= for EventSource clients
  let effectiveReq: Request = req;
  if (!req.headers.get('authorization')) {
    const tokenParam = req.nextUrl.searchParams.get('token');
    if (tokenParam) {
      const headers = new Headers(req.headers);
      headers.set('authorization', `Bearer ${tokenParam}`);
      effectiveReq = new Request(req.url, { headers });
    }
  }

  const authed = await authenticateRequest(effectiveReq);
  if (!authed.ok) return authed.response;
  const { auth } = authed;
  const { arotId: rawArotId } = await context.params;
  const arotId = String(rawArotId || '').trim();

  const tenantErr = requireArotTenantAccess(auth, arotId, false);
  if (tenantErr) return tenantErr;

  await authStore.hydrateArotBundleFromMongo(arotId);

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const sendEvent = (eventName: string, data: unknown) => {
        try {
          controller.enqueue(
            encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        } catch {
          // stream closed
        }
      };

      sendEvent('connected', {
        arotId,
        latestSeq: getLatestArotSeq(arotId),
        serverTime: new Date().toISOString(),
      });

      const unsubscribe = subscribeArotSyncEvents(arotId, (evt) => {
        sendEvent('sync_update', evt);
      });

      const heartbeat = setInterval(() => {
        sendEvent('heartbeat', { ts: Date.now() });
      }, 20000);

      cleanup = () => {
        clearInterval(heartbeat);
        unsubscribe();
      };

      req.signal.addEventListener('abort', () => {
        cleanup?.();
        try {
          controller.close();
        } catch {
          // ignore
        }
      });
    },
    cancel() {
      cleanup?.();
    },
  });

  return new NextResponse(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}

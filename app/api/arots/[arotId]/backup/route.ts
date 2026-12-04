import { NextResponse } from 'next/server';
import {
  authenticateRequest,
  readJsonBody,
  requireArotTenantAccess,
} from '@/src/server/apiAuth';
import {
  createTenantBackup,
  listTenantBackups,
  restoreTenantBackup,
} from '@/src/server/syncStore';

export async function GET(
  req: Request,
  context: { params: Promise<{ arotId: string }> }
) {
  const authed = await authenticateRequest(req);
  if (!authed.ok) return authed.response;
  const { auth } = authed;
  const { arotId: rawArotId } = await context.params;
  const arotId = String(rawArotId || '').trim();

  const tenantErr = requireArotTenantAccess(auth, arotId, false);
  if (tenantErr) return tenantErr;

  if (auth.user.role !== 'arot_admin' && auth.user.role !== 'platform_super_admin') {
    return NextResponse.json(
      { ok: false, error: 'শুধুমাত্র অ্যাডমিন ব্যাকআপ তালিকা দেখতে পারবেন।' },
      { status: 403 }
    );
  }

  const backups = await listTenantBackups(arotId);
  return NextResponse.json({ ok: true, arotId, backups });
}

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

  if (auth.user.role !== 'arot_admin' && auth.user.role !== 'platform_super_admin') {
    return NextResponse.json(
      { ok: false, error: 'শুধুমাত্র অ্যাডমিন ডাটাবেজ ব্যাকআপ বা পুনরুদ্ধার করতে পারবেন।' },
      { status: 403 }
    );
  }

  const body = await readJsonBody(req);
  const action = String(body.action || 'create');

  if (action === 'restore') {
    const backupId = String(body.backupId || '').trim();
    if (!backupId) {
      return NextResponse.json({ ok: false, error: 'ব্যাকআপ আইডি প্রয়োজন।' }, { status: 400 });
    }
    const res = await restoreTenantBackup(arotId, backupId);
    if (!res.ok) {
      return NextResponse.json(res, { status: 404 });
    }
    return NextResponse.json({ arotId, ...res });
  }

  const label = body.label ? String(body.label) : undefined;
  const snapshot = await createTenantBackup(arotId, auth.user, label);
  return NextResponse.json({ ok: true, arotId, backup: snapshot });
}

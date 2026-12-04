import { type NextRequest, NextResponse } from 'next/server';
import { authStore } from '@/src/server/authStore';
import {
  authenticateRequest,
  requireArotTenantAccess,
  requireModulePermission,
} from '@/src/server/apiAuth';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ arotId: string }> }
) {
  const authed = await authenticateRequest(req);
  if (!authed.ok) return authed.response;
  const { auth } = authed;
  const { arotId: rawArotId } = await context.params;
  const arotId = String(rawArotId || '');

  const tenantErr = requireArotTenantAccess(auth, arotId, false);
  if (tenantErr) return tenantErr;

  const permErr = requireModulePermission(auth, 'dashboard', 'view', arotId);
  if (permErr) return permErr;

  const qUserId = (req.nextUrl.searchParams.get('userId') || '').trim();
  const qStaffId = (req.nextUrl.searchParams.get('staffId') || '').trim();
  const qStaffName = (req.nextUrl.searchParams.get('staffName') || '').trim();

  if (auth.user.role === 'staff') {
    const invalidUserId = Boolean(qUserId && qUserId !== auth.user.userId);
    const invalidStaffId = Boolean(
      qStaffId && qStaffId !== auth.user.userId && qStaffId !== `staff_${auth.user.displayName.trim()}`
    );
    const invalidStaffName = Boolean(qStaffName && qStaffName !== auth.user.displayName.trim());
    if (invalidUserId || invalidStaffId || invalidStaffName) {
      authStore.recordUnauthorizedAttempt(
        auth.user,
        arotId,
        `Blocked cross-staff dashboard-summary query (userId=${qUserId}, staffId=${qStaffId}, staffName=${qStaffName})`
      );
      return NextResponse.json(
        {
          ok: false,
          error: 'অননুমোদিত: অন্য স্টাফের ড্যাশবোর্ড হিসাব দেখা যাবে না।',
        },
        { status: 403 }
      );
    }
  }

  await authStore.hydrateArotBundleFromMongo(arotId);
  const summary = authStore.getDashboardSummaryForUser(arotId, auth.user);
  return NextResponse.json({ ok: true, arotId, summary });
}

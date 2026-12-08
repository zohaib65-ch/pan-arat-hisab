/**
 * Client-Side Auth, Multi-Arot Tenant Session & Granular Permission Service
 * Holds the server-verified Bearer token in memory and mirrors it to localStorage
 * so a page refresh keeps the user signed in. On startup the stored session is
 * re-validated with /api/auth/me; an expired or revoked session is discarded.
 */

import type {
  ArotAccount,
  ArotUserPublic,
  AuthRole,
  AuthSession,
  ModuleId,
  PermissionAction,
  RolePermissionMatrix,
  StaffScopeConfig,
} from '../../types/auth';

export interface BootstrapStatusResponse {
  ok: boolean;
  needsInitialSetup: boolean;
  hasPrimaryArotAdmin: boolean;
  primaryArotName: string;
}

export interface SuperAdminOverviewResponse {
  ok: boolean;
  error?: string;
  stats?: {
    totalArots: number;
    activeArots: number;
    inactiveArots: number;
    totalUsers: number;
  };
  arots?: Array<
    ArotAccount & {
      adminUser: {
        userId: string;
        username: string;
        displayName: string;
        mobile: string;
        status: 'active' | 'inactive';
      } | null;
      staffCount: number;
    }
  >;
}

export interface ArotUsersResponse {
  ok: boolean;
  error?: string;
  users?: ArotUserPublic[];
}

const SESSION_STORAGE_KEY = 'amararot_auth_session_v1';

function readStoredSession(): AuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.token || !parsed.user) return null;
    if (parsed.expiresAt && Date.parse(parsed.expiresAt) <= Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredSession(session: AuthSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (session?.token) window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    else window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // storage unavailable (private mode / quota): session stays memory-only
  }
}

class AuthService {
  private session: AuthSession | null = null;
  private listeners: Array<(session: AuthSession | null) => void> = [];
  private workspaceSwitchHandler: ((arotId: string, arot?: ArotAccount | null, readOnly?: boolean) => Promise<void> | void) | null = null;
  private sessionExpiredHandler: ((reason?: string) => void) | null = null;

  public subscribe(listener: (session: AuthSession | null) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notifyListeners(): void {
    writeStoredSession(this.session);
    const snap = this.session ? { ...this.session } : null;
    for (const listener of this.listeners) {
      try {
        listener(snap);
      } catch (err) {
        console.warn('[AuthService] listener error:', err);
      }
    }
  }

  public setWorkspaceSwitchHandler(
    handler: (arotId: string, arot?: ArotAccount | null, readOnly?: boolean) => Promise<void> | void
  ): void {
    this.workspaceSwitchHandler = handler;
  }

  public setSessionExpiredHandler(handler: (reason?: string) => void): void {
    this.sessionExpiredHandler = handler;
  }

  public getSession(): AuthSession | null {
    return this.session;
  }

  public setSession(session: AuthSession | null): void {
    this.session = session;
    this.notifyListeners();
  }

  public isAuthenticated(): boolean {
    return Boolean(this.session && this.session.token && this.session.user);
  }

  public getCurrentUser(): ArotUserPublic | null {
    return this.session?.user || null;
  }

  public getAuthRole(): AuthRole | null {
    return this.session?.user?.role || null;
  }

  public isPlatformSuperAdmin(): boolean {
    return this.session?.user?.role === 'platform_super_admin';
  }

  public isArotAdmin(): boolean {
    return this.session?.user?.role === 'arot_admin';
  }

  public isModerator(): boolean {
    return this.session?.user?.role === 'moderator';
  }

  public isStaff(): boolean {
    return this.session?.user?.role === 'staff';
  }

  public isInspectingArot(): boolean {
    return Boolean(
      this.session &&
      this.session.user.role === 'platform_super_admin' &&
      this.session.inspectedArot
    );
  }

  public isReadOnlyInspection(): boolean {
    return Boolean(
      this.session &&
      this.session.user.role === 'platform_super_admin' &&
      this.session.inspectedArot &&
      this.session.inspectionReadOnly
    );
  }

  public getActiveArot(): ArotAccount | null {
    if (!this.session) return null;
    if (this.session.user.role === 'platform_super_admin') {
      return this.session.inspectedArot || null;
    }
    return this.session.arot || null;
  }

  public getActiveArotId(): string {
    const arot = this.getActiveArot();
    if (arot && arot.arotId) return arot.arotId;
    if (this.session?.user?.arotId) return this.session.user.arotId;
    return 'arot_1';
  }

  public canManageUsers(): boolean {
    if (!this.session) return false;
    if (this.session.user.role === 'arot_admin') return true;
    if (
      this.session.user.role === 'platform_super_admin' &&
      this.session.inspectedArot &&
      !this.session.inspectionReadOnly
    ) {
      return true;
    }
    return false;
  }

  public hasPermission(moduleId: ModuleId, action: PermissionAction): boolean {
    if (!this.session) return false;
    const user = this.session.user;

    if (user.role === 'platform_super_admin') {
      if (!this.session.inspectedArot) {
        return false; // Platform super admin dashboard never opens Arot accounting modules directly
      }
      if (this.session.inspectionReadOnly) {
        return action === 'view' || action === 'print';
      }
      return true;
    }

    if (user.role === 'arot_admin') {
      return true;
    }

    const modPerm = user.permissions?.[moduleId];
    return Boolean(modPerm && modPerm[action]);
  }

  public canViewModule(moduleId: ModuleId): boolean {
    return this.hasPermission(moduleId, 'view');
  }

  public canObserveStaff(staffName: string): boolean {
    if (!this.session) return true;
    const user = this.session.user;
    if (user.role === 'platform_super_admin' || user.role === 'arot_admin') {
      return true;
    }
    const target = (staffName || '').trim();
    if (user.role === 'staff') {
      return Boolean(target && target === user.displayName.trim());
    }
    if (user.role === 'moderator') {
      if (user.staffScope?.canViewAllStaff) return true;
      const allowed = user.staffScope?.allowedStaffNames || [];
      if (!target) return allowed.length === 0;
      return target === user.displayName.trim() || allowed.includes(target);
    }
    return false;
  }

  public canAccessOwnedRecord(
    record: {
      createdByUserId?: string;
      assignedStaffId?: string;
      staffId?: string;
      recordedBy?: string;
      assignedStaffName?: string;
      createdBy?: string;
    } | null | undefined,
    parentKachi?: {
      createdByUserId?: string;
      assignedStaffId?: string;
      assignedStaffName?: string;
      createdBy?: string;
    } | null
  ): boolean {
    if (!this.session) return true;
    const user = this.session.user;
    if (user.role === 'platform_super_admin' || user.role === 'arot_admin') {
      return true;
    }

    const userDisplay = (user.displayName || '').trim();
    const userUname = (user.username || '').trim().toLowerCase();
    const recUserId = [record?.createdByUserId, record?.assignedStaffId, record?.staffId]
      .find((v) => typeof v === 'string' && v.startsWith('usr_')) || '';
    const parentUserId = [parentKachi?.createdByUserId, parentKachi?.assignedStaffId]
      .find((v) => typeof v === 'string' && v.startsWith('usr_')) || '';
    const ownerName = (
      record?.recordedBy ||
      record?.assignedStaffName ||
      record?.createdBy ||
      parentKachi?.assignedStaffName ||
      parentKachi?.createdBy ||
      ''
    ).trim();

    if (user.role === 'staff') {
      if (recUserId) return recUserId === user.userId;
      if (parentUserId && parentUserId.startsWith('usr_stf_') && parentUserId !== user.userId) {
        return false;
      }
      if (parentUserId && !ownerName) return parentUserId === user.userId;
      if (!ownerName) {
        return parentUserId ? parentUserId === user.userId : false;
      }
      return ownerName === userDisplay || (Boolean(userUname) && ownerName.toLowerCase() === userUname);
    }

    if (user.role === 'moderator') {
      if (user.staffScope?.canViewAllStaff) return true;
      if (recUserId && recUserId === user.userId) return true;
      if (parentUserId && parentUserId === user.userId) return true;
      const allowed = (user.staffScope?.allowedStaffNames || []).map((s) => s.trim()).filter(Boolean);
      if (!ownerName) return false;
      return ownerName === userDisplay || allowed.includes(ownerName);
    }

    return false;
  }

  public canUseKotiyanToBaki(): boolean {
    if (!this.session) return false;
    const user = this.session.user;
    if (user.role === 'staff') return false;
    if (user.role === 'arot_admin') return true;
    if (user.role === 'platform_super_admin') {
      return Boolean(this.session.inspectedArot && !this.session.inspectionReadOnly);
    }
    if (user.role === 'moderator') {
      return this.hasPermission('kotiyan', 'manage') && this.hasPermission('baki', 'manage');
    }
    return false;
  }

  public async fetchWithAuth(url: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers || {});
    if (this.session?.token) {
      headers.set('Authorization', `Bearer ${this.session.token}`);
    }
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    const response = await fetch(url, { ...init, headers });
    if (response.status === 401 && this.session) {
      this.session = null;
      this.notifyListeners();
      if (this.sessionExpiredHandler) {
        this.sessionExpiredHandler('আপনার সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।');
      }
    }
    return response;
  }

  public async checkBootstrapStatus(): Promise<BootstrapStatusResponse> {
    try {
      const res = await fetch('/api/auth/bootstrap-status');
      const data = await res.json();
      return data as BootstrapStatusResponse;
    } catch {
      return {
        ok: false,
        needsInitialSetup: false,
        hasPrimaryArotAdmin: false,
        primaryArotName: 'বিসমিল্লাহ ও খাজা আজমির পান আড়ত',
      };
    }
  }

  public async bootstrapFirstRun(params: {
    superAdminName: string;
    superAdminUsername: string;
    superAdminPassword: string;
    arotAdminName?: string;
    arotAdminUsername?: string;
    arotAdminPassword?: string;
    arotAdminMobile?: string;
  }): Promise<{ ok: boolean; error?: string; user?: ArotUserPublic }> {
    const res = await fetch('/api/auth/bootstrap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    return res.json();
  }

  public async login(
    username: string,
    password: string
  ): Promise<{ ok: boolean; error?: string; session?: AuthSession }> {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.token || !data.user) {
        return { ok: false, error: data.error || 'লগইন ব্যর্থ হয়েছে।' };
      }

      const nextSession: AuthSession = {
        token: data.token,
        user: data.user,
        arot: data.arot || null,
        inspectedArot: null,
        inspectionReadOnly: false,
        expiresAt: data.expiresAt || '',
      };
      this.session = nextSession;

      if (nextSession.user.role !== 'platform_super_admin' && nextSession.arot && this.workspaceSwitchHandler) {
        await this.workspaceSwitchHandler(nextSession.arot.arotId, nextSession.arot, false);
      }

      this.notifyListeners();
      return { ok: true, session: nextSession };
    } catch {
      return { ok: false, error: 'সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি।' };
    }
  }

  /**
   * Restore a session saved before a page refresh. Validates it with the server
   * and re-opens the arot workspace. Returns true when the user is signed in again.
   */
  public async restoreSession(): Promise<boolean> {
    if (this.session) return true;
    const stored = readStoredSession();
    if (!stored) {
      writeStoredSession(null);
      return false;
    }
    try {
      // Retry transient failures (cold start, flaky mobile network) so a hiccup does not log the user out;
      // only a real 401/403 from the server ends the session.
      let res: Response | null = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          res = await fetch('/api/auth/me', { headers: { Authorization: `Bearer ${stored.token}` } });
          if (res.ok || res.status === 401 || res.status === 403) break;
        } catch {
          res = null;
        }
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }
      if (!res) return false;
      const data = res.ok ? await res.json() : null;
      if (!data?.ok || !data.user) {
        if (res.status === 401 || res.status === 403) writeStoredSession(null);
        return false;
      }
      const restored: AuthSession = {
        token: stored.token,
        user: data.user,
        arot: data.arot || null,
        inspectedArot: data.inspectedArot || null,
        inspectionReadOnly: Boolean(data.inspectionReadOnly),
        expiresAt: data.expiresAt || stored.expiresAt,
      };
      this.session = restored;
      writeStoredSession(restored); // keep the refreshed user/expiry for the next visit
      const workspace = restored.user.role === 'platform_super_admin' ? restored.inspectedArot : restored.arot;
      if (workspace && this.workspaceSwitchHandler) {
        try {
          await this.workspaceSwitchHandler(workspace.arotId, workspace, restored.user.role === 'platform_super_admin' ? restored.inspectionReadOnly : false);
        } catch (err) {
          // a workspace loading problem is not an auth failure: stay logged in
          console.warn('[Auth] workspace restore failed:', err);
        }
      }
      this.notifyListeners();
      return true;
    } catch {
      return false;
    }
  }

  public async logout(): Promise<void> {
    const token = this.session?.token;
    this.session = null;
    this.notifyListeners();
    if (token) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // ignore network error during client session termination
      }
    }
  }

  public async refreshMe(): Promise<boolean> {
    if (!this.session?.token) return false;
    try {
      const res = await this.fetchWithAuth('/api/auth/me');
      if (!res.ok) return false;
      const data = await res.json();
      if (!data.ok || !data.user) return false;
      this.session = {
        ...this.session,
        user: data.user,
        arot: data.arot || null,
        inspectedArot: data.inspectedArot || null,
        inspectionReadOnly: Boolean(data.inspectionReadOnly),
        expiresAt: data.expiresAt || this.session.expiresAt,
      };
      this.notifyListeners();
      return true;
    } catch {
      return false;
    }
  }

  public async changeOwnPassword(
    currentPassword: string,
    newPassword: string
  ): Promise<{ ok: boolean; error?: string }> {
    const res = await this.fetchWithAuth('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    return res.json();
  }

  // ------------------------------------------------------------------
  // Super Admin Platform APIs
  // ------------------------------------------------------------------
  public async fetchSuperAdminOverview(): Promise<SuperAdminOverviewResponse> {
    const res = await this.fetchWithAuth('/api/super-admin/arots');
    return res.json();
  }

  public async createArot(input: {
    bismillahText?: string;
    name: string;
    ownerName: string;
    phone: string;
    address: string;
    founder?: string;
    marka?: string;
    adminDisplayName: string;
    adminUsername: string;
    adminPassword: string;
    adminMobile?: string;
  }): Promise<{ ok: boolean; error?: string; arot?: ArotAccount; adminUser?: ArotUserPublic }> {
    const res = await this.fetchWithAuth('/api/super-admin/arots', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.json();
  }

  public async updateArotStatus(
    arotId: string,
    status: 'active' | 'inactive'
  ): Promise<{ ok: boolean; error?: string; arot?: ArotAccount }> {
    const res = await this.fetchWithAuth(`/api/super-admin/arots/${encodeURIComponent(arotId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    return res.json();
  }

  public async updateArotAndAdmin(
    arotId: string,
    updates: {
      bismillahText?: string;
      name?: string;
      ownerName?: string;
      phone?: string;
      address?: string;
      founder?: string;
      marka?: string;
      adminDisplayName?: string;
      adminUsername?: string;
      adminMobile?: string;
      adminPassword?: string;
      adminStatus?: 'active' | 'inactive';
    }
  ): Promise<{ ok: boolean; error?: string; arot?: ArotAccount }> {
    const res = await this.fetchWithAuth(`/api/super-admin/arots/${encodeURIComponent(arotId)}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (res.ok && data.ok && data.arot && this.session) {
      let updated = false;
      if (this.session.arot?.arotId === arotId) {
        this.session.arot = data.arot;
        updated = true;
      }
      if (this.session.inspectedArot?.arotId === arotId) {
        this.session.inspectedArot = data.arot;
        updated = true;
      }
      if (updated) {
        this.notifyListeners();
      }
    }
    return data;
  }

  public async enterArotInspection(
    arotId: string
  ): Promise<{ ok: boolean; error?: string; inspectedArot?: ArotAccount; inspectionReadOnly?: boolean }> {
    const res = await this.fetchWithAuth(`/api/super-admin/arots/${encodeURIComponent(arotId)}/enter`, {
      method: 'POST',
    });
    const data = await res.json();
    if (res.ok && data.ok && data.inspectedArot && this.session) {
      this.session = {
        ...this.session,
        inspectedArot: data.inspectedArot,
        inspectionReadOnly: Boolean(data.inspectionReadOnly ?? true),
      };
      if (this.workspaceSwitchHandler) {
        await this.workspaceSwitchHandler(
          data.inspectedArot.arotId,
          data.inspectedArot,
          this.session.inspectionReadOnly
        );
      }
      this.notifyListeners();
    }
    return data;
  }

  public async setInspectionMode(
    arotId: string,
    readOnly: boolean
  ): Promise<{ ok: boolean; error?: string; inspectionReadOnly?: boolean }> {
    const res = await this.fetchWithAuth(
      `/api/super-admin/arots/${encodeURIComponent(arotId)}/inspection-mode`,
      {
        method: 'POST',
        body: JSON.stringify({ readOnly }),
      }
    );
    const data = await res.json();
    if (res.ok && data.ok && this.session) {
      this.session = {
        ...this.session,
        inspectionReadOnly: Boolean(data.inspectionReadOnly),
      };
      this.notifyListeners();
    }
    return data;
  }

  public async exitArotInspection(): Promise<{ ok: boolean }> {
    const res = await this.fetchWithAuth('/api/super-admin/exit-arot', {
      method: 'POST',
    });
    const data = await res.json();
    if (this.session) {
      this.session = {
        ...this.session,
        inspectedArot: null,
        inspectionReadOnly: true,
      };
      this.notifyListeners();
    }
    return data;
  }

  // ------------------------------------------------------------------
  // Arot User & Permission Management APIs
  // ------------------------------------------------------------------
  public async fetchArotUsers(arotId: string): Promise<ArotUsersResponse> {
    const res = await this.fetchWithAuth(`/api/arots/${encodeURIComponent(arotId)}/users`);
    return res.json();
  }

  public async createArotUser(
    arotId: string,
    input: {
      displayName: string;
      mobile: string;
      username: string;
      password: string;
      role: 'moderator' | 'staff';
      permissions?: RolePermissionMatrix;
      staffScope?: StaffScopeConfig;
      status?: 'active' | 'inactive';
    }
  ): Promise<{ ok: boolean; error?: string; user?: ArotUserPublic }> {
    const res = await this.fetchWithAuth(`/api/arots/${encodeURIComponent(arotId)}/users`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.json();
  }

  public async updateArotUser(
    arotId: string,
    userId: string,
    updates: {
      displayName?: string;
      mobile?: string;
      role?: 'moderator' | 'staff';
      status?: 'active' | 'inactive';
      permissions?: RolePermissionMatrix;
      staffScope?: StaffScopeConfig;
      newPassword?: string;
    }
  ): Promise<{ ok: boolean; error?: string; user?: ArotUserPublic }> {
    const res = await this.fetchWithAuth(
      `/api/arots/${encodeURIComponent(arotId)}/users/${encodeURIComponent(userId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(updates),
      }
    );
    return res.json();
  }
}

export const authService = new AuthService();

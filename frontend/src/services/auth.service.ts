import { toast } from 'sonner';
import type {
  AccessTokenResponse,
  AuthUser,
  LoginRequest,
  LoginResponse,
  RegisterRequest,
  UpdateProfileRequest,
} from '@/types/auth';
import { ApiError, createApiClient } from './api-client';
import { createAuthSession, type AuthSession } from './auth-session';

function reportError(error: ApiError) {
  toast.error(error.message, { id: `api-${error.code}` });
}

export function createAuthService({
  session = createAuthSession(),
  fetcher,
  notify = reportError,
  apiUrl = process.env.NEXT_PUBLIC_API_URL ?? '/api/v1',
}: {
  session?: AuthSession;
  fetcher?: typeof fetch;
  notify?: (error: ApiError) => void;
  apiUrl?: string;
} = {}) {
  const auth = createApiClient({ baseUrl: '/api/auth', fetcher });
  let refreshFlight: { revision: number; promise: Promise<string> } | null = null;
  let restoreFlight: Promise<void> | null = null;
  let loginFlight: Promise<AuthUser> | null = null;
  let logoutFlight: Promise<void> | null = null;
  let latestIssuedToken: string | null = null;
  function changed() {
    return new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi.');
  }
  function refresh(): Promise<string> {
    const revision = session.getRevision();
    if (refreshFlight?.revision === revision) return refreshFlight.promise;
    const promise = auth
      .request<AccessTokenResponse>('/refresh', { method: 'POST', auth: false })
      .then((data) => {
        if (!data.accessToken || typeof data.accessToken !== 'string') {
          throw new ApiError(502, 'INVALID_RESPONSE', 'Phản hồi xác thực không hợp lệ.');
        }
        latestIssuedToken = data.accessToken;
        if (session.getRevision() !== revision) throw changed();
        session.setToken(data.accessToken, revision);
        return data.accessToken;
      })
      .catch((error: unknown) => {
        if (
          error instanceof ApiError &&
          [401, 403].includes(error.statusCode) &&
          error.code !== 'SESSION_CHANGED'
        ) {
          session.clear(revision);
        }
        throw error;
      })
      .finally(() => {
        if (refreshFlight?.promise === promise) refreshFlight = null;
      });
    refreshFlight = { revision, promise };
    return promise;
  }
  const api = createApiClient({
    baseUrl: apiUrl,
    fetcher,
    getAccessToken: () => session.getSnapshot().accessToken,
    getRevision: session.getRevision,
    refreshAccessToken: refresh,
    onUnauthorized: () => session.clear(),
    onError: notify,
  });
  async function loadUser(token: string, revision: number, freshLogin = false) {
    const user = await auth.request<AuthUser>('/me', {
      headers: { Authorization: `Bearer ${token}` },
      auth: false,
    });
    if (session.getRevision() !== revision) throw changed();
    session.authenticate(token, user, revision, freshLogin);
    return user;
  }
  function restore() {
    if (logoutFlight) return logoutFlight.catch(() => undefined);
    if (loginFlight)
      return loginFlight.then(
        () => undefined,
        () => undefined,
      );
    if (restoreFlight) return restoreFlight;
    if (session.getSnapshot().status === 'authenticated') return Promise.resolve();
    const revision = session.begin();
    const promise = refresh()
      .then((token) => loadUser(token, revision))
      .then(() => undefined)
      .catch((error: unknown) => {
        if (session.getRevision() !== revision) return;
        if (error instanceof ApiError && [401, 403].includes(error.statusCode))
          session.clear(revision);
        else
          session.fail(
            error instanceof Error ? error.message : 'Chưa thể khôi phục phiên đăng nhập.',
            revision,
          );
      })
      .finally(() => {
        if (restoreFlight === promise) restoreFlight = null;
      });
    restoreFlight = promise;
    return promise;
  }
  async function performLogin(
    values: LoginRequest | { credential: string },
    action: 'login' | 'google',
  ) {
    // Invalidate stale state now, then finish older cookie rotations before login.
    const olderRefresh = refreshFlight?.promise;
    const pendingLogout = logoutFlight;
    const revision = session.begin();
    try {
      await restoreFlight;
      await olderRefresh?.catch(() => undefined);
      await pendingLogout?.catch(() => undefined);
      if (session.getRevision() !== revision) throw changed();
      const data = await auth.request<LoginResponse>(`/${action}`, {
        method: 'POST',
        auth: false,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      latestIssuedToken = data.accessToken;
      if (session.getRevision() !== revision) throw changed();
      return await loadUser(data.accessToken, revision, true);
    } catch (error) {
      if (session.getRevision() === revision) session.clear(revision);
      if (error instanceof ApiError && error.code !== 'SESSION_CHANGED') notify(error);
      throw error;
    }
  }
  function startLogin(values: LoginRequest | { credential: string }, action: 'login' | 'google') {
    if (loginFlight) return Promise.reject(new ApiError(409, 'AUTH_BUSY', 'Đang xử lý đăng nhập.'));
    const promise = performLogin(values, action).finally(() => {
      if (loginFlight === promise) loginFlight = null;
    });
    loginFlight = promise;
    return promise;
  }
  function login(values: LoginRequest) {
    return startLogin(values, 'login');
  }
  function loginGoogle(credential: string) {
    return startLogin({ credential }, 'google');
  }
  async function performLogout(passwordChanged = false) {
    const token = session.getSnapshot().accessToken;
    const flight = refreshFlight?.promise;
    const pendingLogin = loginFlight;
    session.clear();
    // A late refresh response must not replace the cookie after logout clears it.
    await flight?.catch(() => undefined);
    await pendingLogin?.catch(() => undefined);
    try {
      await auth.request<void>('/logout', {
        method: 'POST',
        auth: false,
        headers:
          latestIssuedToken || token
            ? { Authorization: `Bearer ${latestIssuedToken ?? token}` }
            : {},
      });
    } catch (error) {
      // Password changes deliberately revoke this access token before Socket
      // invalidation arrives. The proxy still clears its HttpOnly cookie.
      if (passwordChanged && error instanceof ApiError && [401, 403].includes(error.statusCode))
        return;
      if (error instanceof ApiError)
        notify(
          new ApiError(
            error.statusCode,
            'LOGOUT_FAILED',
            'Đã xóa phiên trên thiết bị. Chưa xác nhận được đăng xuất trên máy chủ.',
          ),
        );
      throw error;
    } finally {
      latestIssuedToken = null;
    }
  }
  function logout(passwordChanged = false) {
    if (logoutFlight) return logoutFlight;
    const promise = performLogout(passwordChanged).finally(() => {
      if (logoutFlight === promise) logoutFlight = null;
    });
    logoutFlight = promise;
    return promise;
  }
  function register(values: RegisterRequest) {
    return auth.request<AuthUser>('/register', {
      method: 'POST',
      auth: false,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
    });
  }
  const profileClient = createApiClient({
    baseUrl: '/api/auth',
    fetcher,
    getAccessToken: () => session.getSnapshot().accessToken,
    getRevision: session.getRevision,
    refreshAccessToken: refresh,
    onUnauthorized: () => session.clear(),
  });
  async function getMe(signal?: AbortSignal): Promise<AuthUser> {
    const revision = session.getRevision();
    const user = await profileClient.request<AuthUser>('/me', { signal, notify: false });
    if (session.getRevision() !== revision) throw changed();
    const token = session.getSnapshot().accessToken;
    if (!token) throw changed();
    session.authenticate(token, user, revision);
    return user;
  }
  async function updateMe(values: UpdateProfileRequest): Promise<AuthUser> {
    const revision = session.getRevision();
    const user = await profileClient.request<AuthUser>('/me', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
      notify: false,
    });
    if (session.getRevision() !== revision) throw changed();
    const token = session.getSnapshot().accessToken;
    if (!token) throw changed();
    session.authenticate(token, user, revision);
    return user;
  }
  return { session, api, register, login, loginGoogle, logout, refresh, restore, getMe, updateMe };
}

// This instance is consumed by client components. No tokens are persisted in browser storage.
export const authService = createAuthService();
export const apiClient = authService.api;

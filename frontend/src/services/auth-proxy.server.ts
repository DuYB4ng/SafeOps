import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';

const cookieName = 'safeops_refresh';
const googleNonceCookie = 'safeops_google_nonce';
const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/api/auth',
};
const roles = ['REPORTER', 'OPERATOR', 'RESPONDER', 'COMMANDER', 'ADMIN'];

function error(statusCode: number, code: string, message: string) {
  return NextResponse.json(
    { statusCode, code, message, timestamp: new Date().toISOString() },
    { status: statusCode, headers: { 'Cache-Control': 'no-store' } },
  );
}

async function proxy(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params;
  if (action === 'google' && request.method === 'GET') {
    const nonce = randomBytes(32).toString('hex');
    const response = NextResponse.json({ nonce }, { headers: { 'Cache-Control': 'no-store' } });
    response.cookies.set(googleNonceCookie, nonce, { ...cookieOptions, maxAge: 600 });
    return response;
  }
  const passwordAction = ['change-password', 'forgot-password', 'reset-password'].includes(action);
  if (
    !['register', 'login', 'google', 'refresh', 'logout', 'me'].includes(action) &&
    !passwordAction
  )
    return error(404, 'NOT_FOUND', 'Không tìm thấy API.');
  if (!(action === 'me' ? ['GET', 'PATCH'] : ['POST']).includes(request.method))
    return error(405, 'METHOD_NOT_ALLOWED', 'Phương thức không hợp lệ.');
  if (request.method === 'POST' || request.method === 'PATCH') {
    // Next.js can normalize 127.0.0.1 to localhost internally. Compare with the
    // incoming Host rather than that internal URL; never trust forwarded-host.
    let sameOrigin = false;
    try {
      const origin = new URL(request.headers.get('origin') ?? '');
      const host = request.headers.get('host') ?? request.nextUrl.host;
      const protocol = (
        request.headers.get('x-forwarded-proto') ?? request.nextUrl.protocol.replace(':', '')
      )
        .split(',')[0]
        .trim();
      sameOrigin = origin.host === host && origin.protocol === `${protocol}:`;
    } catch {
      /* Missing or malformed Origin is rejected. */
    }
    if (!sameOrigin) return error(403, 'FORBIDDEN_ORIGIN', 'Nguồn yêu cầu không hợp lệ.');
  }
  const upstream = process.env.API_URL;
  const expireCookie = (response: NextResponse) => {
    response.cookies.set(cookieName, '', { ...cookieOptions, maxAge: 0 });
    return response;
  };
  if (!upstream) {
    const response = error(
      503,
      'AUTH_NOT_CONFIGURED',
      'Hệ thống xác thực chưa sẵn sàng. Vui lòng thử lại sau.',
    );
    return action === 'logout' ? expireCookie(response) : response;
  }
  let body: unknown;
  if (action === 'google') {
    const input: unknown = await request.json().catch(() => null);
    const nonce = request.cookies.get(googleNonceCookie)?.value;
    if (!nonce || !/^[a-f0-9]{64}$/.test(nonce))
      return error(
        401,
        'UNAUTHORIZED',
        'Phiên đăng nhập Google đã hết hạn. Vui lòng tải lại trang.',
      );
    if (
      !input ||
      typeof input !== 'object' ||
      !('credential' in input) ||
      typeof input.credential !== 'string' ||
      !input.credential ||
      input.credential.length > 8192
    )
      return error(400, 'VALIDATION_FAILED', 'Thông tin đăng nhập Google không hợp lệ.');
    body = { credential: input.credential, nonce };
  } else if (action === 'login' || action === 'register') {
    try {
      body = await request.json();
    } catch {
      return error(400, 'VALIDATION_FAILED', 'Dữ liệu đăng nhập không hợp lệ.');
    }
    if (
      !body ||
      typeof body !== 'object' ||
      !('email' in body) ||
      typeof body.email !== 'string' ||
      !('password' in body) ||
      typeof body.password !== 'string'
    ) {
      return error(400, 'VALIDATION_FAILED', 'Email và mật khẩu không hợp lệ.');
    }
    if (action === 'register') {
      if (
        !('fullName' in body) ||
        typeof body.fullName !== 'string' ||
        ('phone' in body && typeof body.phone !== 'string')
      ) {
        return error(400, 'VALIDATION_FAILED', 'Họ tên hoặc số điện thoại không hợp lệ.');
      }
      body = {
        email: body.email,
        password: body.password,
        fullName: body.fullName,
        ...('phone' in body ? { phone: body.phone } : {}),
      };
    } else body = { email: body.email, password: body.password };
  } else if (action === 'me' && request.method === 'PATCH') {
    try {
      body = await request.json();
    } catch {
      return error(400, 'VALIDATION_FAILED', 'Dữ liệu không hợp lệ.');
    }
    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body) ||
      Object.keys(body).length === 0 ||
      Object.keys(body).some((key) => !['fullName', 'phone'].includes(key)) ||
      ('fullName' in body && typeof body.fullName !== 'string') ||
      ('phone' in body && body.phone !== null && typeof body.phone !== 'string')
    )
      return error(400, 'VALIDATION_FAILED', 'Họ tên hoặc số điện thoại không hợp lệ.');
  } else if (passwordAction) {
    try {
      body = await request.json();
    } catch {
      return error(400, 'VALIDATION_FAILED', 'Dữ liệu không hợp lệ.');
    }
    const fields =
      action === 'forgot-password'
        ? ['email']
        : action === 'reset-password'
          ? ['token', 'newPassword']
          : ['currentPassword', 'newPassword'];
    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body) ||
      Object.keys(body).some((key) => !fields.includes(key)) ||
      fields.some((key) => typeof (body as Record<string, unknown>)[key] !== 'string')
    )
      return error(400, 'VALIDATION_FAILED', 'Dữ liệu không hợp lệ.');
  } else if (action === 'refresh' || action === 'logout') {
    const refreshToken = request.cookies.get(cookieName)?.value;
    if (!refreshToken)
      return expireCookie(
        action === 'logout'
          ? new NextResponse(null, { status: 204 })
          : error(401, 'UNAUTHORIZED', 'Phiên đăng nhập đã hết hạn.'),
      );
    body = { refreshToken };
  }
  try {
    const headers = new Headers({ Accept: 'application/json' });
    if (body) headers.set('Content-Type', 'application/json');
    const bearer = request.headers.get('authorization');
    if ((action === 'me' || action === 'logout' || action === 'change-password') && bearer)
      headers.set('Authorization', bearer);
    const response = await fetch(`${upstream.replace(/\/$/, '')}/auth/${action}`, {
      method: request.method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      // Never forward upstream text/details: errors can contain tokens or infrastructure data.
      const payload: unknown = await response.json().catch(() => null);
      const upstreamError =
        payload && typeof payload === 'object'
          ? (payload as { error?: unknown; code?: unknown })
          : null;
      const code =
        typeof upstreamError?.error === 'string'
          ? upstreamError.error
          : typeof upstreamError?.code === 'string'
            ? upstreamError.code
            : 'AUTH_FAILED';
      const passwordMessages: Record<string, string> = {
        CURRENT_PASSWORD_INVALID: 'Mật khẩu hiện tại không đúng.',
        PASSWORD_UNCHANGED: 'Mật khẩu mới phải khác mật khẩu hiện tại.',
        PASSWORD_RESET_INVALID:
          'Liên kết không hợp lệ hoặc đã hết hạn. Vui lòng yêu cầu liên kết mới.',
        PASSWORD_EMAIL_UNAVAILABLE:
          'Email khôi phục chưa sẵn sàng. Vui lòng liên hệ quản trị viên.',
      };
      const message =
        action === 'google'
          ? code === 'GOOGLE_ACCOUNT_NOT_LINKED' || code === 'EMAIL_ALREADY_EXISTS'
            ? 'Email này đã có tài khoản SafeOps. Vui lòng đăng nhập bằng mật khẩu; tài khoản chưa liên kết Google.'
            : code === 'GOOGLE_AUTH_NOT_CONFIGURED'
              ? 'Đăng nhập Google chưa được cấu hình trên máy chủ.'
              : 'Chưa thể đăng nhập Google. Vui lòng thử lại hoặc dùng email và mật khẩu.'
          : passwordAction && passwordMessages[code]
            ? passwordMessages[code]
            : response.status === 401
              ? action === 'login'
                ? 'Email hoặc mật khẩu không đúng.'
                : 'Phiên đăng nhập đã hết hạn.'
              : response.status === 409 && code === 'EMAIL_ALREADY_EXISTS'
                ? 'Email này đã được đăng ký. Vui lòng đăng nhập hoặc dùng email khác.'
                : response.status === 400
                  ? 'Thông tin không hợp lệ. Vui lòng kiểm tra email, họ tên, số điện thoại và mật khẩu.'
                  : response.status === 429
                    ? 'Bạn thao tác quá nhanh. Vui lòng thử lại sau.'
                    : 'Yêu cầu xác thực thất bại. Vui lòng thử lại.';
      const result = error(response.status, code, message);
      return action === 'logout' || (action === 'refresh' && [401, 403].includes(response.status))
        ? expireCookie(result)
        : result;
    }
    if (action === 'logout')
      return expireCookie(
        new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'no-store' } }),
      );
    if (passwordAction) {
      const expected = action === 'forgot-password' ? 'accepted' : 'changed';
      const payload: unknown = await response.json();
      if (
        !payload ||
        typeof payload !== 'object' ||
        !('data' in payload) ||
        !payload.data ||
        typeof payload.data !== 'object' ||
        (payload.data as Record<string, unknown>)[expected] !== true
      )
        return error(502, 'INVALID_RESPONSE', 'Phản hồi không hợp lệ.');
      const result = NextResponse.json(
        { data: { [expected]: true } },
        {
          status: action === 'forgot-password' ? 202 : 200,
          headers: { 'Cache-Control': 'no-store' },
        },
      );
      return action === 'forgot-password' ? result : expireCookie(result);
    }
    const payload = (await response.json()) as { data?: Record<string, unknown> };
    const data = payload?.data;
    if (!data) return error(502, 'INVALID_RESPONSE', 'Phản hồi xác thực không hợp lệ.');
    const user =
      action === 'me' || action === 'register'
        ? data
        : (data.user as Record<string, unknown> | undefined);
    if (
      (action === 'me' || action === 'login' || action === 'google' || action === 'register') &&
      (!user ||
        typeof user.id !== 'string' ||
        typeof user.email !== 'string' ||
        typeof user.fullName !== 'string' ||
        !roles.includes(String(user.role)) ||
        !(user.unitId === null || typeof user.unitId === 'string') ||
        (action === 'register' && user.role !== 'REPORTER'))
    ) {
      return error(502, 'INVALID_RESPONSE', 'Thông tin tài khoản không hợp lệ.');
    }
    const safeUser = user
      ? {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          unitId: user.unitId,
          ...(action === 'me' && (user.phone === null || typeof user.phone === 'string')
            ? { phone: user.phone }
            : {}),
          ...(action === 'me' && typeof user.isActive === 'boolean'
            ? { isActive: user.isActive }
            : {}),
        }
      : undefined;
    if (action === 'me' || action === 'register')
      return NextResponse.json(
        { statusCode: action === 'register' ? 201 : 200, data: safeUser },
        { status: action === 'register' ? 201 : 200, headers: { 'Cache-Control': 'no-store' } },
      );
    if (
      typeof data.accessToken !== 'string' ||
      !data.accessToken ||
      typeof data.refreshToken !== 'string' ||
      !data.refreshToken ||
      typeof data.expiresIn !== 'number' ||
      data.expiresIn <= 0
    ) {
      return error(502, 'INVALID_RESPONSE', 'Phản hồi token không hợp lệ.');
    }
    const result = NextResponse.json(
      {
        statusCode: 200,
        data: {
          accessToken: data.accessToken,
          expiresIn: data.expiresIn,
          ...(action === 'login' || action === 'google' ? { user: safeUser } : {}),
        },
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
    result.cookies.set(cookieName, data.refreshToken, {
      ...cookieOptions,
      maxAge: 7 * 24 * 60 * 60,
    });
    if (action === 'google')
      result.cookies.set(googleNonceCookie, '', { ...cookieOptions, maxAge: 0 });
    return result;
  } catch {
    const result = error(
      503,
      'AUTH_UNAVAILABLE',
      'Không thể kết nối máy chủ xác thực. Vui lòng thử lại.',
    );
    return action === 'logout' ? expireCookie(result) : result;
  }
}

export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;

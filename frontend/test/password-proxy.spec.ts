import { expect, test } from '@playwright/test';
import { NextRequest } from 'next/server';
import { POST } from '../src/app/api/auth/[action]/route';

const fetchBefore = globalThis.fetch;
const apiBefore = process.env.API_URL;
test.beforeEach(() => {
  process.env.API_URL = 'http://backend.test/api/v1';
});
test.afterEach(() => {
  globalThis.fetch = fetchBefore;
  if (apiBefore === undefined) delete process.env.API_URL;
  else process.env.API_URL = apiBefore;
});
function call(action: string, body: object, origin = 'http://localhost:3000') {
  return POST(
    new NextRequest(`http://localhost:3000/api/auth/${action}`, {
      method: 'POST',
      headers: {
        origin,
        authorization: 'Bearer test-access',
        cookie: 'safeops_refresh=test-refresh',
      },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ action }) },
  );
}

test('forgot proxy preserves generic 202 and strips upstream token fields', async () => {
  globalThis.fetch = async (_url, init) => {
    expect(new Headers(init?.headers).has('Authorization')).toBe(false);
    return Response.json(
      { data: { accepted: true, token: 'never-return', email: 'private' } },
      { status: 202 },
    );
  };
  const result = await call('forgot-password', { email: 'user@example.test' });
  expect(result.status).toBe(202);
  expect(await result.json()).toEqual({ data: { accepted: true } });
  expect(result.headers.get('set-cookie')).toBeNull();
});

test('successful change forwards bearer and expires the HttpOnly refresh cookie', async () => {
  globalThis.fetch = async (_url, init) => {
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer test-access');
    return Response.json({ data: { changed: true } });
  };
  const result = await call('change-password', {
    currentPassword: 'Current-123!',
    newPassword: 'Replacement-123!',
  });
  expect(result.status).toBe(200);
  expect(result.headers.get('set-cookie')).toContain('Max-Age=0');
  expect(result.headers.get('cache-control')).toBe('no-store');
});

test('password proxy rejects cross-origin and extra fields before calling backend', async () => {
  let called = false;
  globalThis.fetch = () => {
    called = true;
    throw new Error('must not forward');
  };
  expect(
    (await call('forgot-password', { email: 'user@example.test' }, 'https://foreign.example'))
      .status,
  ).toBe(403);
  expect(
    (
      await call('reset-password', {
        token: 'a'.repeat(64),
        newPassword: 'Replacement-123!',
        role: 'ADMIN',
      })
    ).status,
  ).toBe(400);
  expect(called).toBe(false);
});

test('SMTP unavailable shows a safe actionable error without upstream diagnostics', async () => {
  globalThis.fetch = () =>
    Promise.resolve(
      Response.json(
        { code: 'PASSWORD_EMAIL_UNAVAILABLE', message: 'private SMTP diagnostic' },
        { status: 503 },
      ),
    );
  const result = await call('forgot-password', { email: 'user@example.test' });
  expect(result.status).toBe(503);
  expect(await result.text()).not.toContain('private SMTP diagnostic');
});

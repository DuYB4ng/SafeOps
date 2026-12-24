import { expect, test } from '@playwright/test';
import { NextRequest } from 'next/server';
import { PATCH } from '../src/app/api/auth/[action]/route';

const originalFetch = globalThis.fetch;
const originalApi = process.env.API_URL;
test.beforeEach(() => {
  process.env.API_URL = 'http://backend.test/api/v1';
});
test.afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalApi === undefined) delete process.env.API_URL;
  else process.env.API_URL = originalApi;
});
function call(body: unknown, origin = 'http://localhost:3000') {
  return PATCH(
    new NextRequest('http://localhost:3000/api/auth/me', {
      method: 'PATCH',
      headers: { origin, authorization: 'Bearer profile-token' },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ action: 'me' }) },
  );
}

test('profile proxy forwards PATCH bearer and strips sensitive fields without expiring cookies', async () => {
  globalThis.fetch = async (url, init) => {
    expect(String(url)).toBe('http://backend.test/api/v1/auth/me');
    expect(init?.method).toBe('PATCH');
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer profile-token');
    expect(JSON.parse(String(init?.body))).toEqual({ fullName: 'Updated', phone: null });
    return Response.json({
      data: {
        id: 'own',
        email: 'own@example.test',
        fullName: 'Updated',
        phone: null,
        role: 'REPORTER',
        unitId: null,
        isActive: true,
        passwordHash: 'private',
        passwordVersion: 10,
      },
    });
  };
  const response = await call({ fullName: 'Updated', phone: null });
  expect(response.status).toBe(200);
  const payload = await response.json();
  expect(payload.data).toEqual({
    id: 'own',
    email: 'own@example.test',
    fullName: 'Updated',
    phone: null,
    role: 'REPORTER',
    unitId: null,
    isActive: true,
  });
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(response.headers.get('set-cookie')).toBeNull();
});

test('profile proxy rejects origin and every protected or malformed field before upstream', async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    throw new Error('unexpected');
  };
  expect((await call({ fullName: 'Valid' }, 'https://foreign.test')).status).toBe(403);
  for (const field of ['id', 'email', 'role', 'isActive', 'unitId', 'password'])
    expect((await call({ fullName: 'Valid', [field]: 'injected' })).status).toBe(400);
  for (const body of [{}, [], null, { fullName: null }, { phone: 123 }])
    expect((await call(body)).status).toBe(400);
  expect(calls).toBe(0);
});

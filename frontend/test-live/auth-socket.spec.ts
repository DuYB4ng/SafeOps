import { expect, test, type Page } from '@playwright/test';

const email = process.env.E2E_AUTH_EMAIL;
const password = process.env.E2E_AUTH_PASSWORD;
const apiUrl = process.env.E2E_API_URL ?? 'http://localhost:3001/api/v1';

test.skip(!email || !password, 'Provide credentials for a local REPORTER test account.');

async function login(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Địa chỉ email', { exact: true }).fill(email!);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password!);
  const response = page.waitForResponse((r) => r.url().endsWith('/api/auth/login'));
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  const result = await response;
  expect(result.status()).toBe(200);
  const payload = await result.json();
  // Assert booleans so a failed assertion never prints a token or user payload.
  expect(typeof payload.data?.accessToken === 'string').toBe(true);
  expect(payload.data?.user?.role === 'REPORTER').toBe(true);
  expect('refreshToken' in payload.data).toBe(false);
  await expect(page.getByTitle('Socket: Đã kết nối')).toBeVisible({ timeout: 30000 });
  return payload.data.accessToken as string;
}

test('real refresh rotates cookies; logout closes Socket and revokes the rotated token', async ({
  page,
  context,
  request,
}) => {
  let socketsClosed = 0;
  page.on('websocket', (socket) => {
    if (socket.url().includes('/socket.io/')) socket.on('close', () => socketsClosed++);
  });
  await login(page);
  const oldCookie = (await context.cookies()).find((c) => c.name === 'safeops_refresh');
  expect(Boolean(oldCookie?.httpOnly)).toBe(true);
  const refreshResponse = page.waitForResponse((r) => r.url().endsWith('/api/auth/refresh'));
  await page.reload();
  expect((await refreshResponse).status()).toBe(200);
  await expect(page.getByTitle('Socket: Đã kết nối')).toBeVisible({ timeout: 30000 });
  const rotatedCookie = (await context.cookies()).find((c) => c.name === 'safeops_refresh');
  expect(Boolean(rotatedCookie && rotatedCookie.value !== oldCookie?.value)).toBe(true);
  const replay = await request.post(`${apiUrl}/auth/refresh`, {
    data: { refreshToken: oldCookie!.value },
  });
  expect(replay.status()).toBe(401);
  const closedBefore = socketsClosed;
  const logoutResponse = page.waitForResponse((r) => r.url().endsWith('/api/auth/logout'));
  await page.getByRole('button', { name: 'Mở menu tài khoản', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Đăng xuất', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận đăng xuất', exact: true }).click();
  expect((await logoutResponse).status()).toBe(204);
  await expect.poll(() => socketsClosed).toBeGreaterThan(closedBefore);
  await expect(page).toHaveURL(/\/login/);
  expect((await context.cookies()).some((c) => c.name === 'safeops_refresh')).toBe(false);
  const revoked = await request.post(`${apiUrl}/auth/refresh`, {
    data: { refreshToken: rotatedCookie!.value },
  });
  expect(revoked.status()).toBe(401);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Chào mừng trở lại' })).toBeVisible();
});

test('real JWT expiry refreshes once and reconnects with a new token', async ({ page }) => {
  test.skip(process.env.E2E_WAIT_FOR_EXPIRY !== '1', 'Opt in to waiting for the real JWT TTL.');
  let expiries = 0;
  let connections = 0;
  let refreshes = 0;
  let refreshesAtExpiry = 0;
  let tokensAfterExpiry = 0;
  page.on('websocket', (socket) => {
    if (!socket.url().includes('/socket.io/')) return;
    socket.on('framereceived', ({ payload }) => {
      const frame = String(payload);
      if (frame.startsWith('40')) {
        connections++;
        if (expiries > 0) tokensAfterExpiry++;
      }
      if (frame.startsWith('42') && frame.includes('session.expired')) {
        refreshesAtExpiry = refreshes;
        expiries++;
      }
    });
  });
  page.on('response', (r) => {
    if (r.url().endsWith('/api/auth/refresh') && r.status() === 200) refreshes++;
  });
  const token = await login(page);
  const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
  const remaining = Number(claims.exp) * 1000 - Date.now();
  expect(remaining > 0 && remaining < 1100000).toBe(true);
  const initialConnections = connections;
  console.log(`Waiting ${Math.ceil(remaining / 1000)}s for real backend token expiry.`);
  await expect.poll(() => expiries, { timeout: remaining + 45000, intervals: [1000] }).toBe(1);
  await expect.poll(() => refreshes, { timeout: 30000 }).toBe(refreshesAtExpiry + 1);
  await expect.poll(() => connections, { timeout: 30000 }).toBeGreaterThan(initialConnections);
  await expect.poll(() => tokensAfterExpiry, { timeout: 30000 }).toBeGreaterThan(0);
  await expect(page.getByTitle('Socket: Đã kết nối')).toBeVisible();
  await expect(page).toHaveURL('/');
  // End this local test session through the real UI too.
  await page.getByRole('button', { name: 'Mở menu tài khoản', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Đăng xuất', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận đăng xuất', exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
});

test('a revoked real refresh token cannot restore the browser session', async ({
  page,
  context,
  request,
}) => {
  const token = await login(page);
  const cookie = (await context.cookies()).find((c) => c.name === 'safeops_refresh');
  expect(Boolean(cookie)).toBe(true);
  const revoke = await request.post(`${apiUrl}/auth/logout`, {
    headers: { Authorization: `Bearer ${token}` },
    data: { refreshToken: cookie!.value },
  });
  expect(revoke.status()).toBe(200);
  const restore = page.waitForResponse((r) => r.url().endsWith('/api/auth/refresh'));
  await page.reload();
  expect((await restore).status()).toBe(401);
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole('heading', { name: 'Chào mừng trở lại' })).toBeVisible();
  expect((await context.cookies()).some((c) => c.name === 'safeops_refresh')).toBe(false);
  await expect(page.getByTitle('Socket: Đã kết nối')).toHaveCount(0);
});

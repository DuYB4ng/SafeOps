import { expect, test, type Page, type WebSocketRoute } from '@playwright/test';

async function setup(page: Page) {
  const user = {
    id: 'socket-reporter',
    fullName: 'Socket Reporter',
    email: 'socket@example.test',
    role: 'REPORTER',
    unitId: null,
  };
  const state = {
    refreshes: 0,
    failRefresh: false,
    revoked: false,
    closed: 0,
    socket: null as WebSocketRoute | null,
    tokens: [] as string[],
  };
  await page.route('**/api/v1/**', (route) =>
    route.fulfill({
      status: 503,
      json: { code: 'UNAVAILABLE', message: 'Unmocked API' },
    }),
  );
  await page.route('**/api/v1/alerts/my-reports**', (route) =>
    route.fulfill({
      json: { data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 0 } },
    }),
  );
  await page.route('**/api/auth/**', (route) => {
    const action = new URL(route.request().url()).pathname.split('/').at(-1);
    if (action === 'me') return route.fulfill({ json: { data: user } });
    if (action === 'refresh') {
      state.refreshes++;
      return route.fulfill(
        state.failRefresh || state.revoked
          ? { status: 401, json: { code: 'UNAUTHORIZED', message: 'Phiên đã hết hạn.' } }
          : { json: { data: { accessToken: `socket-token-${state.refreshes}`, expiresIn: 900 } } },
      );
    }
    state.revoked = true;
    return route.fulfill({ status: 204 });
  });
  await page.routeWebSocket(/\/socket\.io\//, (socket) => {
    state.socket = socket;
    socket.onClose(() => state.closed++);
    socket.onMessage((message) => {
      const frame = String(message);
      if (frame.startsWith('40')) {
        state.tokens.push(JSON.parse(frame.slice(2)).token);
        socket.send('40{"sid":"auth-socket-test"}');
      }
    });
    socket.send(
      '0{"sid":"auth-engine-test","upgrades":[],"pingInterval":60000,"pingTimeout":30000}',
    );
  });
  await page.goto('/');
  await expect(page.getByTitle('Socket: Đã kết nối')).toBeVisible();
  return state;
}

test('Reporter connection follows Socket, retries the transport and hides the recovered banner', async ({
  page,
}) => {
  const state = await setup(page);
  await expect(page.getByRole('button', { name: 'Thử kết nối lại', exact: true })).toHaveCount(0);
  const before = state.tokens.length;
  state.socket!.close();
  await expect(page.getByRole('button', { name: 'Thử kết nối lại', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Thử kết nối lại', exact: true }).click();
  await expect.poll(() => state.tokens.length).toBeGreaterThan(before);
  await expect(page.getByTitle('Socket: Đã kết nối')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Thử kết nối lại', exact: true })).toHaveCount(0);
  expect(state.refreshes).toBe(1);
});

test('expiry and server disconnect share one refresh and reconnect using the rotated token', async ({
  page,
}) => {
  const state = await setup(page);
  state.socket!.send('42["session.expired",{"reason":"TOKEN_EXPIRED"}]');
  state.socket!.send('41');
  await expect.poll(() => state.tokens.at(-1)).toBe('socket-token-2');
  await expect(page.getByTitle('Socket: Đã kết nối')).toBeVisible();
  expect(state.refreshes).toBe(2);
});

test('revoked refresh redirects to login and never reconnects with the rejected token', async ({
  page,
}) => {
  const state = await setup(page);
  const before = state.tokens.length;
  state.failRefresh = true;
  state.socket!.send('42["session.expired",{"reason":"TOKEN_EXPIRED"}]');
  state.socket!.send('41');
  await expect(page).toHaveURL(/\/login/);
  expect(state.tokens.length).toBe(before);
  expect(state.refreshes).toBe(2);
});

test('server invalidation clears the session without attempting refresh', async ({ page }) => {
  const state = await setup(page);
  state.socket!.send('42["session.invalidated",{"reason":"ACCOUNT_LOCKED"}]');
  state.socket!.send('41');
  await expect(page).toHaveURL(/\/login/);
  expect(state.refreshes).toBe(1);
});

test('logout stops the Socket while its HTTP revocation is still pending', async ({ page }) => {
  const state = await setup(page);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/auth/logout', async (route) => {
    await gate;
    state.revoked = true;
    await route.fulfill({ status: 204 });
  });
  await page.getByRole('button', { name: 'Mở menu tài khoản', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Đăng xuất', exact: true }).click();
  try {
    await page.getByRole('button', { name: 'Xác nhận đăng xuất', exact: true }).click();
    await expect.poll(() => state.closed).toBeGreaterThan(0);
    expect(state.revoked).toBe(false);
  } finally {
    release();
  }
  await expect(page).toHaveURL(/\/login/);
});

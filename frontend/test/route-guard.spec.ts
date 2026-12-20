import { expect, test } from '@playwright/test';
import { mockSession } from './helpers/auth';

for (const path of ['/dashboard', '/map', '/', '/new', '/profile', '/area-map', '/my-tasks']) {
  test(`anonymous ${path} redirects to login before protected content renders`, async ({
    page,
  }) => {
    await page.route('**/api/auth/refresh', (route) =>
      route.fulfill({ status: 401, json: { code: 'UNAUTHORIZED' } }),
    );
    await page.goto(path);
    await expect(page).toHaveURL(`/login?next=${encodeURIComponent(path)}`);
    await expect(page.getByLabel('Địa chỉ email', { exact: true })).toBeVisible();
  });
}

for (const path of ['/dashboard', '/map', '/my-tasks']) {
  test(`REPORTER cannot open ${path}`, async ({ page }) => {
    await mockSession(page, 'REPORTER');
    await page.route('**/alerts/my-reports?*', (route) =>
      route.fulfill({
        json: { data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } },
      }),
    );
    await page.goto(path);
    await expect(
      page.getByRole('heading', { name: 'Bạn không có quyền truy cập trang này' }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Về khu vực của bạn' }).click();
    await expect(page).toHaveURL('/');
    await expect(page.getByText('Không tìm thấy báo cáo.')).toBeVisible();
  });
}

test('RESPONDER has a real landing route, mobile layout and logout', async ({ page }) => {
  let signedIn = true;
  await mockSession(page, 'RESPONDER');
  await page.route('**/api/auth/refresh', (route) =>
    route.fulfill(
      signedIn
        ? { json: { data: { accessToken: 'ui-test-access', expiresIn: 900 } } }
        : { status: 401, json: { code: 'UNAUTHORIZED' } },
    ),
  );
  await page.route('**/api/auth/logout', (route) => {
    signedIn = false;
    return route.fulfill({ status: 204 });
  });
  await page.route('**/dispatches/my-tasks*', (route) => route.fulfill({ status: 404, json: {} }));
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto('/my-tasks');
  await expect(page.getByRole('heading', { name: 'Nhiệm vụ của tôi' })).toBeVisible();
  await expect(page.getByText('Chức năng nhiệm vụ chưa sẵn sàng', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Mở điều hướng' }).click();
  await expect(
    page.locator('aside').getByRole('button', { name: 'Đăng xuất', exact: true }),
  ).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Mở menu tài khoản', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Đăng xuất' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Xác nhận đăng xuất', exact: true })
    .click();
  await expect(page).toHaveURL('/login?next=%2Fmy-tasks');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Mở menu tài khoản', exact: true })).toHaveCount(0);
});

for (const role of ['OPERATOR', 'COMMANDER', 'ADMIN'] as const) {
  test(`${role} can open dashboard but cannot open Reporter pages`, async ({ page }) => {
    await mockSession(page, role);
    await page.route('**/api/v1/statistics/overview', (route) =>
      route.fulfill({
        json: {
          data: {
            activeIncidentsCount: 0,
            pendingAlertsCount: 0,
            availableUnitsCount: 0,
            busyUnitsCount: 0,
            criticalIncidentsCount: 0,
            slaBreachedCount: 0,
          },
        },
      }),
    );
    await page.route('**/api/v1/incidents**', (route) =>
      route.fulfill({
        json: { data: [], meta: { page: 1, limit: 10, total: 0, totalPages: 0 } },
      }),
    );
    await page.route('**/api/v1/units**', (route) =>
      route.fulfill({
        json: { data: [], meta: { page: 1, limit: 100, total: 0, totalPages: 0 } },
      }),
    );
    await page.goto('/dashboard');
    await expect(page.getByRole('table')).toBeVisible();
    await page.goto('/new');
    await expect(
      page.getByRole('heading', { name: 'Bạn không có quyền truy cập trang này' }),
    ).toBeVisible();
  });
}

for (const [role, expectedHome] of [
  ['OPERATOR', '/dashboard'],
  ['COMMANDER', '/dashboard'],
  ['ADMIN', '/dashboard'],
  ['RESPONDER', '/my-tasks'],
] as const) {
  test(`${role} opening / redirects automatically to ${expectedHome}`, async ({ page }) => {
    await mockSession(page, role);
    if (role === 'RESPONDER') {
      await page.route('**/dispatches/my-tasks*', (route) =>
        route.fulfill({
          json: { data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } },
        }),
      );
      await page.route('**/units/ui-unit', (route) =>
        route.fulfill({
          json: {
            data: { id: 'ui-unit', name: 'Đội 1', status: 'AVAILABLE', allowedActions: [] },
          },
        }),
      );
    }
    await page.goto('/');
    await expect(page).toHaveURL(expectedHome);
    await expect(
      page.getByRole('heading', { name: 'Bạn không có quyền truy cập trang này' }),
    ).toHaveCount(0);
  });
}

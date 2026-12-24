import { expect, test } from '@playwright/test';

// Keep classic scrollbars visible so opening the menu cannot hide a layout shift.
test.use({
  launchOptions: {
    ignoreDefaultArgs: ['--hide-scrollbars'],
    args: ['--disable-overlay-scrollbar'],
  },
});

test.beforeEach(async ({ page }) => {
  let signedIn = true;
  await page.route('**/api/auth/**', (route) => {
    const action = new URL(route.request().url()).pathname.split('/').at(-1);
    if (action === 'logout') {
      signedIn = false;
      return route.fulfill({ status: 204 });
    }
    if (!signedIn) return route.fulfill({ status: 401, json: { code: 'UNAUTHORIZED' } });
    return route.fulfill({
      json: {
        data:
          action === 'me'
            ? {
                id: 'menu-reporter',
                fullName: 'Nguyễn Minh Quân',
                phone: '0901234567',
                email: 'quan@example.test',
                role: 'REPORTER',
                unitId: null,
                isActive: true,
              }
            : { accessToken: 'menu-ui-access', expiresIn: 900 },
      },
    });
  });
});

test('account menu shows identity, opens profile sections and supports keyboard dismissal', async ({
  page,
}) => {
  await page.goto('/');
  const trigger = page.getByRole('button', { name: 'Mở menu tài khoản' });
  await trigger.click();
  const menu = page.getByRole('menu');
  await expect(menu).toContainText('Nguyễn Minh Quân');
  await expect(menu).toContainText('0901234567');
  await expect(menu).toContainText('Chưa có thông tin xác thực');
  await expect(menu.getByRole('menuitem', { name: 'Căn hộ / Vị trí mặc định' })).toHaveCount(0);
  await expect(menu.getByRole('menuitem', { name: 'Bảo mật tài khoản' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
  for (const [label, hash] of [['Hồ sơ cá nhân', 'personal-info']]) {
    await trigger.click();
    await page.getByRole('menuitem', { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/profile#${hash}$`));
    await expect(page.locator(`#${hash}`)).toBeVisible();
  }
  await trigger.click();
  await page.getByRole('menuitem', { name: 'Thông báo', exact: true }).click();
  await expect(page).toHaveURL(/\/notifications$/);
  await trigger.click();
  await page.getByRole('menuitem', { name: 'Hướng dẫn & Quy trình xử lý' }).click();
  await expect(page.getByRole('dialog')).toContainText('Mức độ ưu tiên');
  await expect(page.getByRole('dialog')).toContainText('Ảnh minh chứng');
});

test('theme switches directly and persists after reload; menu fits mobile screens', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Mở menu tài khoản' }).click();
  const toggle = page.getByRole('menuitemcheckbox', { name: 'Chế độ tối' });
  await toggle.click();
  await expect(toggle).toBeChecked();
  await expect(page.locator('html')).toHaveClass('dark');
  const bounds = await page.getByRole('menu').boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(320);
  await page.reload();
  await expect(page.locator('html')).toHaveClass('dark');
  await page.getByRole('button', { name: 'Mở menu tài khoản' }).click();
  await toggle.click();
  await expect(page.locator('html')).toHaveClass('light');
  await expect(page.getByRole('menuitem', { name: /Ngôn ngữ/ })).toHaveCount(0);
});

test('logout revokes the current session and stays logged out after reload', async ({ page }) => {
  await page.goto('/');
  let logoutCalls = 0;
  page.on('request', (request) => {
    if (request.url().endsWith('/api/auth/logout')) logoutCalls++;
  });
  const trigger = page.getByRole('button', { name: 'Mở menu tài khoản' });
  await trigger.click();
  await page.getByRole('menuitem', { name: 'Đăng xuất', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Xác nhận đăng xuất' });
  await expect(dialog).toBeVisible();
  expect(logoutCalls).toBe(0);
  await dialog.getByRole('button', { name: 'Hủy', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  expect(logoutCalls).toBe(0);
  await trigger.click();
  await page.getByRole('menuitem', { name: 'Đăng xuất', exact: true }).click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  expect(logoutCalls).toBe(0);
  await trigger.click();
  const logoutRequest = page.waitForRequest(
    (request) => request.url().endsWith('/api/auth/logout') && request.method() === 'POST',
  );
  await page.getByRole('menuitem', { name: 'Đăng xuất', exact: true }).click();
  await dialog.getByRole('button', { name: 'Xác nhận đăng xuất', exact: true }).click();
  await logoutRequest;
  expect(logoutCalls).toBe(1);
  await expect(page).toHaveURL(/\/login/);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Chào mừng trở lại' })).toBeVisible();
});

test('opening and closing the menu preserves page geometry and scrollbar space', async ({
  page,
}) => {
  for (const width of [1920, 1440, 1024, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const trigger = page.getByRole('button', { name: 'Mở menu tài khoản' });
    await expect(trigger).toBeVisible();
    await page.evaluate(() => document.fonts.ready);

    const measure = () =>
      page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        overflow: getComputedStyle(document.body).overflow,
        margin: getComputedStyle(document.body).marginRight,
        scrollY,
        elements: [
          '.reporter-header',
          '.reporter-sidebar',
          '.reporter-greeting',
          '.reporter-header .header-action:last-child',
          '.reporter-stats',
          '.reporter-filters',
        ].map((selector) => {
          const rect = document.querySelector(selector)?.getBoundingClientRect();
          return rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null;
        }),
      }));

    const before = await measure();
    for (let cycle = 0; cycle < 2; cycle++) {
      await trigger.click();
      await expect(page.getByRole('menu')).toBeVisible();
      expect(await measure(), `Layout with menu open at ${width}px`).toEqual(before);
      if (cycle === 0) {
        await page.keyboard.press('Escape');
        await expect(trigger).toBeFocused();
      } else {
        await page.locator('.reporter-greeting').click();
      }
      await expect(page.getByRole('menu')).toBeHidden();
      expect(await measure(), `Layout after menu closes at ${width}px`).toEqual(before);
    }
  }
});

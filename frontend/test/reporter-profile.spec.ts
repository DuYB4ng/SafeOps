import { expect, test } from '@playwright/test';

const user = {
  id: 'reporter-profile-1',
  fullName: 'Lê Minh Anh',
  email: 'minhanh@example.com',
  phone: '0901234567',
  isActive: true,
  role: 'REPORTER',
  unitId: null,
};

test.beforeEach(async ({ page }) => {
  let signedIn = true;
  await page.route('**/api/auth/**', async (route) => {
    const action = new URL(route.request().url()).pathname.split('/').at(-1);
    if (action === 'refresh')
      return route.fulfill(
        signedIn
          ? { json: { data: { accessToken: 'profile-access', expiresIn: 900 } } }
          : { status: 401, json: { code: 'UNAUTHORIZED' } },
      );
    if (action === 'me') {
      expect(route.request().headers().authorization).toBe('Bearer profile-access');
      return route.fulfill({ json: { data: user } });
    }
    if (action === 'logout') {
      signedIn = false;
      return route.fulfill({ status: 204 });
    }
    return route.abort();
  });
});

test('profile reads own API data and keeps unsupported settings as a local preview', async ({
  page,
}) => {
  await page.goto('/profile');
  await expect(
    page.getByRole('heading', { name: 'Cá nhân & tài khoản', exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel('Họ và tên')).toHaveValue(user.fullName);
  await expect(page.getByLabel('Số điện thoại liên hệ')).toHaveValue(user.phone);
  await expect(page.getByLabel('Họ và tên')).toHaveAttribute('readonly', '');
  await expect(page.getByLabel('Số điện thoại liên hệ')).toHaveAttribute('readonly', '');
  await expect(page.locator('.profile-account-row')).toContainText(['REPORTER', 'Đang hoạt động']);
  await page.getByRole('switch', { name: 'Hoàn tất xử lý', exact: true }).uncheck();
  await page.getByRole('button', { name: 'Lưu bản xem thử' }).click();
  await expect(page.locator('.profile-saved')).toContainText('chưa được lưu vào tài khoản');
  await page.getByRole('button', { name: 'Khôi phục ban đầu' }).click();
  await expect(page.getByLabel('Họ và tên')).toHaveValue(user.fullName);
  await expect(page.getByRole('switch', { name: 'Hoàn tất xử lý', exact: true })).toBeChecked();
  await page.getByLabel('Căn hộ / Phòng').fill('Bản nháp chưa lưu');
  await page.reload();
  await expect(page.getByLabel('Họ và tên')).toHaveValue(user.fullName);
  await expect(page.getByLabel('Căn hộ / Phòng')).toHaveValue('');
});

test('profile is reachable from the header and explains unavailable password updates', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Mở menu tài khoản' }).click();
  await page.getByRole('menuitem', { name: 'Hồ sơ cá nhân', exact: true }).click();
  await expect(page).toHaveURL(/\/profile#personal-info$/);
  await page.getByRole('button', { name: /Đổi mật khẩu Bảo vệ/ }).click();
  await expect(page.getByRole('dialog')).toContainText('chưa được kết nối');
  await page.getByRole('button', { name: 'Đã hiểu', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByLabel('Email tài khoản')).toHaveAttribute('readonly', '');
});

test('profile fits desktop and mobile widths', async ({ page }) => {
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/profile');
    await page.screenshot({ path: `test-results/profile-${width}.png`, fullPage: true });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `width ${width}`,
    ).toBe(true);
  }
});

test('profile shows a retryable API failure instead of fixture identity', async ({ page }) => {
  let requests = 0;
  let fail = true;
  await page.route('**/api/auth/me', (route) => {
    requests++;
    return route.fulfill(
      requests > 1 && fail
        ? { status: 503, json: { code: 'AUTH_UNAVAILABLE', message: 'Máy chủ tạm ngừng.' } }
        : { json: { data: user } },
    );
  });
  await page.goto('/profile');
  await expect(page.getByRole('heading', { name: 'Không thể tải hồ sơ' })).toBeVisible();
  await expect(page.getByLabel('Họ và tên')).toHaveCount(0);
  fail = false;
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await expect(page.getByLabel('Họ và tên')).toHaveValue(user.fullName);
});

test('anonymous users are redirected and missing phone does not use a fake number', async ({
  page,
}) => {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ json: { data: { ...user, phone: null } } }),
  );
  await page.goto('/profile');
  await expect(page.getByLabel('Số điện thoại liên hệ')).toHaveValue('');
  await expect(page.getByLabel('Số điện thoại liên hệ')).toHaveAttribute(
    'placeholder',
    'Chưa cập nhật số điện thoại',
  );
  await page.route('**/api/auth/refresh', (route) =>
    route.fulfill({ status: 401, json: { code: 'UNAUTHORIZED' } }),
  );
  await page.reload();
  await expect(page).toHaveURL(/\/login\?next=%2Fprofile$/);
  await expect(page.locator('.profile-identity')).toHaveCount(0);
});

test('profile has no logout action; account dropdown asks for confirmation before logout', async ({
  page,
}) => {
  await page.goto('/profile');
  await expect(page.getByLabel('Họ và tên')).toHaveValue(user.fullName);
  await expect(
    page.locator('.reporter-profile').getByRole('button', { name: /Đăng xuất/ }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Mở menu tài khoản' }).click();
  await page.getByRole('menuitem', { name: 'Đăng xuất', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Xác nhận đăng xuất' })).toBeVisible();
  await page.getByRole('button', { name: 'Xác nhận đăng xuất', exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.locator('.profile-identity')).toHaveCount(0);
});

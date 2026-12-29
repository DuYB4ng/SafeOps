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

test('profile reads own API data without sample statistics or unsupported settings', async ({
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
  await expect(page.locator('.profile-account-row')).toContainText('REPORTER');
  await expect(page.locator('.profile-account-row')).toContainText('Đang hoạt động');
  await expect(page.getByRole('switch')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Lưu bản xem thử' })).toHaveCount(0);
  await expect(page.getByText('Thống kê minh họa', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Căn hộ / Phòng')).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel('Họ và tên')).toHaveValue(user.fullName);
  await expect(
    page.locator('.reporter-profile').getByRole('heading', { name: 'Truy cập nhanh' }),
  ).toHaveCount(0);
});

test('profile is reachable from the header and keeps the password form without quick access', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Mở menu tài khoản' }).click();
  await page.getByRole('menuitem', { name: 'Hồ sơ cá nhân', exact: true }).click();
  await expect(page).toHaveURL(/\/profile#personal-info$/);
  await expect(page.getByRole('form', { name: 'Đổi mật khẩu', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Truy cập nhanh' })).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByLabel('Email tài khoản')).toHaveAttribute('readonly', '');
});

test('profile validates password confirmation and byte length before making a request', async ({
  page,
}) => {
  let requests = 0;
  await page.route('**/api/auth/change-password', (route) => {
    requests++;
    return route.fulfill({ json: { data: { changed: true } } });
  });
  await page.goto('/profile');
  const form = page.getByRole('form', { name: 'Đổi mật khẩu', exact: true });
  await form.getByLabel('Mật khẩu hiện tại', { exact: true }).fill('Current-password-123!');
  await form.getByLabel('Mật khẩu mới', { exact: true }).fill('Replacement-password-123!');
  await form.getByLabel('Xác nhận mật khẩu mới', { exact: true }).fill('Different-password-123!');
  await form.getByRole('button', { name: 'Đổi mật khẩu', exact: true }).click();
  await expect(form.getByRole('alert')).toContainText('chưa khớp');
  await expect(form.getByLabel('Xác nhận mật khẩu mới', { exact: true })).toBeFocused();
  await form.getByLabel('Mật khẩu mới', { exact: true }).fill('短'.repeat(25));
  await form.getByLabel('Xác nhận mật khẩu mới', { exact: true }).fill('短'.repeat(25));
  await form.getByRole('button', { name: 'Đổi mật khẩu', exact: true }).click();
  await expect(form.getByRole('alert')).toContainText('72 byte UTF-8');
  expect(requests).toBe(0);
});

test('profile reports wrong current password, clears secrets and allows retry', async ({
  page,
}) => {
  await page.route('**/api/auth/change-password', (route) =>
    route.fulfill({
      status: 422,
      json: { code: 'CURRENT_PASSWORD_INVALID', message: 'Mật khẩu hiện tại không đúng.' },
    }),
  );
  await page.goto('/profile');
  const form = page.getByRole('form', { name: 'Đổi mật khẩu', exact: true });
  await form.getByLabel('Mật khẩu hiện tại', { exact: true }).fill('Wrong-password-123!');
  await form.getByLabel('Mật khẩu mới', { exact: true }).fill('Replacement-password-123!');
  await form.getByLabel('Xác nhận mật khẩu mới', { exact: true }).fill('Replacement-password-123!');
  await form.getByRole('button', { name: 'Đổi mật khẩu', exact: true }).click();
  await expect(form.getByRole('alert')).toContainText('Mật khẩu hiện tại không đúng');
  await expect(form.getByLabel('Mật khẩu hiện tại', { exact: true })).toHaveValue('');
  await expect(form.getByLabel('Mật khẩu mới', { exact: true })).toHaveValue('');
  await expect(form.getByRole('button', { name: 'Đổi mật khẩu', exact: true })).toBeEnabled();
});

test('profile sends only current/new passwords, blocks double submit and redirects to login', async ({
  page,
}) => {
  let resolve!: () => void;
  const gate = new Promise<void>((done) => {
    resolve = done;
  });
  let requests = 0;
  await page.route('**/api/auth/change-password', async (route) => {
    requests++;
    expect(route.request().headers().authorization).toBe('Bearer profile-access');
    expect(route.request().postDataJSON()).toEqual({
      currentPassword: 'Current-password-123!',
      newPassword: 'Replacement-password-123!',
    });
    await gate;
    await route.fulfill({ json: { data: { changed: true } } });
  });
  await page.goto('/profile');
  const form = page.getByRole('form', { name: 'Đổi mật khẩu', exact: true });
  await form.getByLabel('Mật khẩu hiện tại', { exact: true }).fill('Current-password-123!');
  await form.getByLabel('Mật khẩu mới', { exact: true }).fill('Replacement-password-123!');
  await form.getByLabel('Xác nhận mật khẩu mới', { exact: true }).fill('Replacement-password-123!');
  for (const [label, toggle] of [
    ['Mật khẩu hiện tại', 'mật khẩu hiện tại'],
    ['Mật khẩu mới', 'mật khẩu mới'],
    ['Xác nhận mật khẩu mới', 'xác nhận mật khẩu mới'],
  ]) {
    const input = form.getByLabel(label, { exact: true });
    const value = await input.inputValue();
    await form.getByRole('button', { name: `Hiện ${toggle}`, exact: true }).click();
    await expect(input).toHaveAttribute('type', 'text');
    await expect(input).toHaveValue(value);
    expect(requests).toBe(0);
    await form.getByRole('button', { name: `Ẩn ${toggle}`, exact: true }).click();
    await expect(input).toHaveAttribute('type', 'password');
  }
  await form.getByRole('button', { name: 'Đổi mật khẩu', exact: true }).click();
  await expect(form.getByRole('button', { name: 'Đang đổi mật khẩu...' })).toBeDisabled();
  await expect(
    form.getByRole('button', { name: 'Hiện mật khẩu hiện tại', exact: true }),
  ).toBeDisabled();
  await expect(form.getByLabel('Mật khẩu hiện tại', { exact: true })).toBeDisabled();
  expect(requests).toBe(1);
  resolve();
  await expect(page).toHaveURL(/\/login\?next=%2Fprofile$/);
  await expect(
    page.getByText('Đã đổi mật khẩu. Vui lòng đăng nhập lại.', { exact: true }),
  ).toBeVisible();
});

test('profile fits desktop and mobile widths', async ({ page }) => {
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/profile');
    await expect(page.getByRole('form', { name: 'Đổi mật khẩu', exact: true })).toBeVisible();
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

test('profile rejects an extra digit and oversized paste while allowing selection replacement', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/profile#personal-info');
  await page.getByRole('button', { name: 'Chỉnh sửa thông tin' }).click();
  const phone = page.locator('#profile-phone');
  const message = page.getByText('Số điện thoại không đúng định dạng', { exact: true });
  await phone.press('End');
  await phone.press('7');
  await expect(phone).toHaveValue(user.phone);
  await expect(message).toBeVisible();
  await phone.pressSequentially('777');
  await expect(phone).toHaveValue(user.phone);
  await phone.press('Backspace');
  await expect(phone).toHaveValue(user.phone.slice(0, -1));
  await phone.press('5');
  await expect(phone).toHaveValue('0901234565');
  await expect(message).toHaveCount(0);
  await phone.selectText();
  await phone.pressSequentially('0123456789');
  await expect(message).toHaveCount(0);
  await page.evaluate(() => navigator.clipboard.writeText('01234567890123'));
  await phone.selectText();
  await phone.press('Control+v');
  await expect(message).toBeVisible();
  await expect(phone).toHaveValue('0123456789');
});

test('an oversized stored phone remains visible and can be shortened one digit at a time', async ({
  page,
}) => {
  const stored = '0901234567890';
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ json: { data: { ...user, phone: stored } } }),
  );
  await page.goto('/profile#personal-info');
  await page.getByRole('button', { name: 'Chỉnh sửa thông tin' }).click();
  const phone = page.locator('#profile-phone');
  await expect(phone).toHaveValue(stored);
  await phone.press('End');
  await phone.press('1');
  await expect(phone).toHaveValue(stored);
  await phone.press('Backspace');
  await expect(phone).toHaveValue('090123456789');
  await phone.press('Home');
  await phone.press('Delete');
  await expect(phone).toHaveValue('90123456789');
  await phone.press('Delete');
  await expect(phone).toHaveValue('0123456789');
  await phone.press('7');
  await expect(phone).toHaveValue('0123456789');
  await phone.selectText();
  await phone.press('Backspace');
  await phone.pressSequentially('0987654321');
  await expect(phone).toHaveValue('0987654321');
});

test('profile editing cancels without a request and keeps email readonly', async ({ page }) => {
  let writes = 0;
  await page.route('**/api/auth/me', (route) => {
    if (route.request().method() === 'PATCH') writes++;
    return route.fulfill({ json: { data: user } });
  });
  await page.goto('/profile');
  await page.getByRole('button', { name: 'Chỉnh sửa thông tin' }).click();
  await expect(page.getByLabel('Họ và tên')).toBeEditable();
  await expect(page.getByLabel('Số điện thoại liên hệ')).toBeEditable();
  await expect(page.getByLabel('Email tài khoản')).not.toBeEditable();
  await expect(page.getByRole('button', { name: 'Lưu thay đổi' })).toBeDisabled();
  await page.getByLabel('Họ và tên').fill('Tên chưa lưu');
  await page.getByLabel('Số điện thoại liên hệ').fill('0912345678');
  await page.getByRole('button', { name: 'Hủy', exact: true }).click();
  await expect(page.getByLabel('Họ và tên')).toHaveValue(user.fullName);
  await expect(page.getByLabel('Số điện thoại liên hệ')).toHaveValue(user.phone);
  await expect(page.getByLabel('Họ và tên')).not.toBeEditable();
  expect(writes).toBe(0);
});

test('profile validates contact fields, preserves server errors and saves only allowed fields', async ({
  page,
}) => {
  let current = { ...user };
  let fail = true;
  let writes = 0;
  await page.route('**/api/auth/me', (route) => {
    if (route.request().method() !== 'PATCH') return route.fulfill({ json: { data: current } });
    writes++;
    expect(route.request().headers().authorization).toBe('Bearer profile-access');
    expect(route.request().postDataJSON()).toEqual({ fullName: 'Trần Minh', phone: '0912345678' });
    if (fail)
      return route.fulfill({
        status: 503,
        json: { code: 'AUTH_UNAVAILABLE', message: 'Chưa thể lưu hồ sơ.' },
      });
    current = { ...current, fullName: 'Trần Minh', phone: '0912345678' };
    return route.fulfill({ json: { data: current } });
  });
  await page.goto('/profile');
  await page.getByRole('button', { name: 'Chỉnh sửa thông tin' }).click();
  await page.getByLabel('Họ và tên').fill('   ');
  await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
  const form = page.getByRole('form', { name: 'Thông tin cá nhân', exact: true });
  await expect(form.getByRole('alert')).toContainText('1 đến 255');
  await page.getByLabel('Họ và tên').fill('  Trần Minh  ');
  await page.getByLabel('Số điện thoại liên hệ').fill('012345678');
  await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(form.getByRole('alert')).toContainText('Số điện thoại');
  expect(writes).toBe(0);
  await page.getByLabel('Số điện thoại liên hệ').fill('0912345678');
  await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(form.getByRole('alert')).toContainText('Chưa thể lưu');
  await expect(page.getByLabel('Họ và tên')).toHaveValue('  Trần Minh  ');
  await expect(page.getByLabel('Số điện thoại liên hệ')).toHaveValue('0912345678');
  fail = false;
  await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(page.getByRole('heading', { name: 'Trần Minh', exact: true })).toBeVisible();
  await expect(page.locator('.reporter-header')).toContainText('Trần Minh');
  await expect(page.getByLabel('Họ và tên')).not.toBeEditable();
  await page.reload();
  await expect(page.getByLabel('Họ và tên')).toHaveValue('Trần Minh');
  expect(writes).toBe(2);
});

test('profile can clear phone, prevents duplicate submission and fits while editing on mobile', async ({
  page,
}) => {
  let current: typeof user | (Omit<typeof user, 'phone'> & { phone: null }) = { ...user };
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let writes = 0;
  await page.route('**/api/auth/me', async (route) => {
    if (route.request().method() !== 'PATCH') return route.fulfill({ json: { data: current } });
    writes++;
    expect(route.request().postDataJSON()).toEqual({ fullName: user.fullName, phone: null });
    await gate;
    current = { ...user, phone: null };
    return route.fulfill({ json: { data: current } });
  });
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/profile');
  await page.getByRole('button', { name: 'Chỉnh sửa thông tin' }).click();
  await page.getByLabel('Số điện thoại liên hệ').fill('');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(page.getByRole('button', { name: 'Đang lưu...' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Hủy', exact: true })).toBeDisabled();
  await expect(page.getByLabel('Họ và tên')).toBeDisabled();
  expect(writes).toBe(1);
  release();
  await expect(page.getByRole('button', { name: 'Chỉnh sửa thông tin' })).toBeVisible();
  await expect(page.getByLabel('Số điện thoại liên hệ')).toHaveValue('');
});

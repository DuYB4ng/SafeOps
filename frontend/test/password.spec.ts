import { expect, test } from '@playwright/test';
import { mockSession } from './helpers/auth';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/auth/refresh', (route) =>
    route.fulfill({ status: 401, json: { code: 'UNAUTHORIZED' } }),
  );
});

test('forgot password reports unavailable SMTP and accepts a retry without exposing account existence', async ({
  page,
}) => {
  let calls = 0;
  await page.route('**/api/auth/forgot-password', (route) => {
    expect(route.request().postDataJSON()).toEqual({ email: 'reporter@example.test' });
    return route.fulfill(
      ++calls === 1
        ? {
            status: 503,
            json: { code: 'PASSWORD_EMAIL_UNAVAILABLE', message: 'Email khôi phục chưa sẵn sàng.' },
          }
        : { status: 202, json: { data: { accepted: true } } },
    );
  });
  await page.goto('/forgot-password');
  await page.getByLabel('Email tài khoản').fill('reporter@example.test');
  await page.getByRole('button', { name: 'Gửi liên kết khôi phục' }).click();
  await expect(page.locator('form [role="alert"]')).toContainText('Email khôi phục chưa sẵn sàng');
  await page.getByRole('button', { name: 'Gửi liên kết khôi phục' }).click();
  await expect(page.getByRole('status')).toContainText('Nếu email khớp tài khoản');
});

test('reset removes token from URL, validates confirmation and sends it only in POST body', async ({
  page,
}) => {
  const token = 'a'.repeat(64);
  let calls = 0;
  await page.route('**/api/auth/reset-password', (route) => {
    calls++;
    expect(route.request().postDataJSON()).toEqual({ token, newPassword: 'Replacement-123!' });
    return route.fulfill({ json: { data: { changed: true } } });
  });
  await page.goto(`/reset-password#token=${token}`);
  await expect(page).toHaveURL(/\/reset-password$/);
  await page.getByLabel('Mật khẩu mới', { exact: true }).fill('Replacement-123!');
  await page.getByLabel('Xác nhận mật khẩu mới', { exact: true }).fill('Mismatch-123!');
  await page.getByRole('button', { name: 'Lưu mật khẩu mới' }).click();
  await expect(page.locator('form [role="alert"]')).toContainText('chưa khớp');
  expect(calls).toBe(0);
  await page.getByLabel('Xác nhận mật khẩu mới', { exact: true }).fill('Replacement-123!');
  await page.getByRole('button', { name: 'Lưu mật khẩu mới' }).click();
  await expect(page.getByRole('status')).toContainText('Mật khẩu đã được cập nhật');
  expect(calls).toBe(1);
  expect(
    await page.evaluate(() =>
      JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }),
    ),
  ).not.toContain(token);
});

test('reset shows expired-link recovery and handles missing tokens', async ({ page }) => {
  await page.goto('/reset-password');
  await expect(page.getByRole('link', { name: 'Yêu cầu liên kết mới' })).toBeVisible();
  await page.route('**/api/auth/reset-password', (route) =>
    route.fulfill({
      status: 422,
      json: { code: 'PASSWORD_RESET_INVALID', message: 'Liên kết không hợp lệ hoặc đã hết hạn.' },
    }),
  );
  await page.goto(`/reset-password#token=${'b'.repeat(64)}`);
  await page.getByLabel('Mật khẩu mới', { exact: true }).fill('Replacement-123!');
  await page.getByLabel('Xác nhận mật khẩu mới', { exact: true }).fill('Replacement-123!');
  await page.getByRole('button', { name: 'Lưu mật khẩu mới' }).click();
  await expect(page.locator('form [role="alert"]')).toContainText('đã hết hạn');
});

test('change requires a session and clears password fields after wrong current password', async ({
  page,
}) => {
  await page.goto('/change-password');
  await expect(page.getByRole('link', { name: 'Đăng nhập để đổi mật khẩu' })).toBeVisible();
  await mockSession(page, 'OPERATOR');
  await page.route('**/api/auth/change-password', (route) =>
    route.fulfill({
      status: 422,
      json: { code: 'CURRENT_PASSWORD_INVALID', message: 'Mật khẩu hiện tại không đúng.' },
    }),
  );
  await page.reload();
  await page.getByLabel('Mật khẩu hiện tại', { exact: true }).fill('Wrong-123!');
  await page.getByLabel('Mật khẩu mới', { exact: true }).fill('Replacement-123!');
  await page.getByLabel('Xác nhận mật khẩu mới', { exact: true }).fill('Replacement-123!');
  await page.getByRole('button', { name: 'Lưu mật khẩu mới' }).click();
  await expect(page.locator('form [role="alert"]')).toContainText('Mật khẩu hiện tại không đúng');
  await expect(page.getByLabel('Mật khẩu hiện tại', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('Mật khẩu mới', { exact: true })).toHaveValue('');
  await expect(page).toHaveURL(/\/change-password$/);
  await expect(page.locator('[data-sonner-toast][data-type="success"]')).toHaveCount(0);
});

test('successful change automatically opens login and keeps its Sonner success notification', async ({
  page,
}) => {
  await mockSession(page, 'RESPONDER');
  await page.route('**/api/auth/change-password', (route) => {
    expect(route.request().headers().authorization).toBe('Bearer ui-test-access');
    return route.fulfill({ json: { data: { changed: true } } });
  });
  await page.goto('/change-password');
  await page.getByLabel('Mật khẩu hiện tại', { exact: true }).fill('Current-123!');
  await page.getByLabel('Mật khẩu mới', { exact: true }).fill('Replacement-123!');
  await page.getByLabel('Xác nhận mật khẩu mới', { exact: true }).fill('Replacement-123!');
  for (const [label, toggle] of [
    ['Mật khẩu hiện tại', 'mật khẩu hiện tại'],
    ['Mật khẩu mới', 'mật khẩu mới'],
    ['Xác nhận mật khẩu mới', 'xác nhận mật khẩu mới'],
  ]) {
    const input = page.getByLabel(label, { exact: true });
    const value = await input.inputValue();
    await expect(input).toHaveAttribute('type', 'password');
    await page.getByRole('button', { name: `Hiện ${toggle}`, exact: true }).click();
    await expect(input).toHaveAttribute('type', 'text');
    await expect(input).toHaveValue(value);
    await expect(page).toHaveURL(/\/change-password$/);
    await page.getByRole('button', { name: `Ẩn ${toggle}`, exact: true }).press('Space');
    await expect(input).toHaveAttribute('type', 'password');
  }
  await page.getByRole('button', { name: 'Lưu mật khẩu mới' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: 'Chào mừng trở lại' })).toBeVisible();
  await expect(page.locator('[data-sonner-toast][data-type="success"]')).toContainText(
    'Đã đổi mật khẩu. Vui lòng đăng nhập lại.',
  );
  await expect(page.getByRole('link', { name: 'Về đăng nhập', exact: true })).toHaveCount(0);
});

test('Admin reset explicitly confirms the target and requires the Admin password', async ({
  page,
}) => {
  await mockSession(page, 'ADMIN');
  const id = '018f0000-0000-7000-8000-000000000001';
  await page.route('**/api/v1/users?**', (route) =>
    route.fulfill({
      json: {
        data: [
          {
            id,
            email: 'user@example.test',
            fullName: 'Người dùng thử',
            role: 'REPORTER',
            unitId: null,
            phone: null,
            isActive: true,
            createdAt: '2026-12-22T00:00:00Z',
          },
        ],
        meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
      },
    }),
  );
  await page.route('**/api/v1/users/unit-options', (route) =>
    route.fulfill({ json: { data: [] } }),
  );
  let sent = false;
  await page.route(`**/api/v1/users/${id}/reset-password`, (route) => {
    expect(route.request().postDataJSON()).toEqual({
      currentPassword: 'Admin-current-123!',
      newPassword: 'Replacement-123!',
    });
    sent = true;
    return route.fulfill({ json: { data: { changed: true } } });
  });
  await page.goto('/admin/users');
  await page.getByRole('button', { name: 'Đặt lại mật khẩu Người dùng thử' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('user@example.test');
  await dialog.getByLabel('Mật khẩu Admin hiện tại').fill('Admin-current-123!');
  await dialog.getByLabel('Mật khẩu mới của người dùng').fill('Replacement-123!');
  await dialog.getByLabel('Xác nhận mật khẩu mới', { exact: true }).fill('Replacement-123!');
  await dialog.getByRole('button', { name: 'Xác nhận đặt lại' }).click();
  await expect(dialog).toHaveCount(0);
  expect(sent).toBe(true);
});

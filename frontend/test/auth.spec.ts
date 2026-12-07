import { expect, test } from '@playwright/test';

test('register validates required fields, email, password, phone and agreement', async ({
  page,
}) => {
  await page.goto('/register');
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
  await expect(page.getByLabel('Họ và tên', { exact: true })).toBeFocused();
  await expect(page.getByText('Vui lòng nhập họ và tên.', { exact: true })).toBeVisible();
  await page.getByLabel('Họ và tên', { exact: true }).fill('Nguyễn Văn An');
  await page.getByLabel('Địa chỉ email', { exact: true }).fill('email-sai');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('1234567');
  await page.getByLabel('Số điện thoại', { exact: false }).fill('abc');
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
  await expect(page.getByText('Địa chỉ email không hợp lệ.', { exact: true })).toBeVisible();
  await expect(
    page.getByText('Mật khẩu cần ít nhất 8 ký tự và không quá 72 byte UTF-8.', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Số điện thoại cần từ 3 đến 20 ký tự, gồm số và dấu +, khoảng trắng, (), -.', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByText('Vui lòng đồng ý với điều khoản và chính sách bảo mật.', { exact: true }),
  ).toBeVisible();
});

test('register sends the backend DTO and invites login without creating a session', async ({
  page,
}) => {
  await page.route('**/api/auth/register', async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      email: 'an@example.com',
      fullName: 'Nguyễn Văn An',
      password: 'SafeOps@2026!',
    });
    await route.fulfill({
      status: 201,
      json: {
        data: {
          id: 'reporter-1',
          email: 'an@example.com',
          fullName: 'Nguyễn Văn An',
          role: 'REPORTER',
          unitId: null,
        },
      },
    });
  });
  await page.goto('/register');
  await page.getByLabel('Họ và tên', { exact: true }).fill('Nguyễn Văn An');
  await page.getByLabel('Địa chỉ email', { exact: true }).fill('an@example.com');
  const password = page.getByLabel('Mật khẩu', { exact: true });
  await password.fill('SafeOps@2026!');
  await expect(page.getByRole('meter', { name: 'Độ mạnh mật khẩu' })).toHaveAttribute(
    'aria-valuenow',
    '4',
  );
  await page.getByRole('button', { name: 'Hiện mật khẩu', exact: true }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Ẩn mật khẩu', exact: true }).click();
  await expect(password).toHaveAttribute('type', 'password');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Tạo tài khoản thành công');
  await expect(password).toHaveValue('');
  await expect(page).toHaveURL(/\/register$/);
  expect(
    await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length })),
  ).toEqual({ local: 0, session: 0 });
});

test('login does not apply registration password policy and switching modes clears credentials', async ({
  page,
}) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByText('Vui lòng nhập địa chỉ email.', { exact: true })).toBeVisible();
  await page.getByLabel('Địa chỉ email', { exact: true }).fill('operator@example.com');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('x');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Chưa đăng nhập');
  await page
    .getByRole('navigation', { name: 'Đăng nhập hoặc đăng ký' })
    .getByRole('link', { name: 'Đăng ký', exact: true })
    .click();
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByLabel('Mật khẩu', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('Địa chỉ email', { exact: true })).toHaveValue('');
  await expect(page.getByRole('status')).toHaveCount(0);
});

test('registration shows duplicate email and permits retry with a corrected address', async ({
  page,
}) => {
  let requests = 0;
  await page.route('**/api/auth/register', async (route) => {
    requests += 1;
    await route.fulfill(
      requests === 1
        ? {
            status: 409,
            json: { code: 'EMAIL_ALREADY_EXISTS', message: 'Email này đã được đăng ký.' },
          }
        : { status: 201, json: { data: { role: 'REPORTER' } } },
    );
  });
  await page.goto('/register');
  await page.getByLabel('Họ và tên', { exact: true }).fill('Nguyễn An');
  await page.getByLabel('Địa chỉ email', { exact: true }).fill('an@example.com');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('abcdefgh');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
  await expect(page.getByLabel('Địa chỉ email', { exact: true })).toBeFocused();
  await expect(page.getByRole('status')).toContainText('Email này đã được đăng ký.');
  await page.getByLabel('Địa chỉ email', { exact: true }).fill('an2@example.com');
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Tạo tài khoản thành công');
  expect(requests).toBe(2);
});

test('SSO and password recovery give honest feedback and restore keyboard focus', async ({
  page,
}) => {
  await page.goto('/login');
  const sso = page.getByRole('button', { name: 'Tiếp tục với Google Workspace' });
  await sso.click();
  await expect(page.getByRole('dialog')).toContainText(
    'Đăng nhập Google Workspace chưa được kết nối.',
  );
  await page.keyboard.press('Escape');
  await expect(sso).toBeFocused();
  await page.getByRole('button', { name: 'Quên mật khẩu?', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText(
    'Không có email đặt lại mật khẩu nào được gửi',
  );
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Đăng ký ngay', exact: true }).click();
  await page.getByRole('button', { name: 'Điều khoản sử dụng', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Nội dung điều khoản chính thức');
});

test('both auth pages fit mobile widths and keep the form before feature descriptions', async ({
  page,
}) => {
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    for (const route of ['/login', '/register']) {
      await page.goto(route);
      await expect(page.getByLabel('Địa chỉ email', { exact: true })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      const form = await page.locator('.auth-card').boundingBox();
      const intro = await page.locator('.auth-introduction').boundingBox();
      expect(form!.y).toBeLessThan(intro!.y);
      expect(form!.x).toBeGreaterThanOrEqual(0);
      expect(form!.x + form!.width).toBeLessThanOrEqual(width);
    }
  }
});

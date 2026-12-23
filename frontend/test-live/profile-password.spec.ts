import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';

// Explicit opt-in: uses a dedicated temporary account on the verified local dev DB.
// No existing account is touched; cleanup only soft-deletes this exact account.
test.skip(
  process.env.E2E_PROFILE_PASSWORD_LIVE !== '1',
  'Opt in to local profile/password acceptance.',
);

test('profile updates own contact through the real API and password change invalidates old sessions', async ({
  page,
  request,
  context,
}) => {
  test.setTimeout(90000);
  const uiOrigin = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
  const apiOrigin = process.env.E2E_API_URL ?? 'http://localhost:3001/api/v1';
  for (const origin of [uiOrigin, apiOrigin]) {
    if (!['localhost', '127.0.0.1'].includes(new URL(origin).hostname))
      throw new Error('This test only accepts local development URLs');
  }
  const backendDir = resolve(process.cwd(), '../backend');
  const backendRequire = createRequire(resolve(backendDir, 'package.json'));
  const dotenv = backendRequire('dotenv') as { parse: (content: Buffer) => Record<string, string> };
  const env = dotenv.parse(readFileSync(resolve(backendDir, '.env')));
  if (env.NODE_ENV !== 'development')
    throw new Error('This acceptance test requires the local development database');
  const database = new URL(env.DATABASE_URL ?? 'postgresql://localhost');
  if (!env.DATABASE_URL) {
    database.hostname = env.POSTGRES_HOST;
    database.port = env.POSTGRES_PORT ?? '5432';
    database.username = env.POSTGRES_USER;
    database.password = env.POSTGRES_PASSWORD;
    database.pathname = `/${env.POSTGRES_DB}`;
  }
  if (
    !['localhost', '127.0.0.1'].includes(database.hostname) ||
    database.pathname !== '/safeops_db'
  )
    throw new Error('Refusing a non-local or unexpected database');
  const pg = backendRequire('pg') as {
    Client: new (config: { connectionString: string }) => {
      connect: () => Promise<void>;
      end: () => Promise<void>;
      query: (sql: string, args?: unknown[]) => Promise<{ rowCount: number }>;
    };
  };
  const db = new pg.Client({ connectionString: database.toString() });
  // Verify cleanup access before creating anything. Never print DB configuration.
  await db.connect().catch(() => {
    throw new Error('Local acceptance database is not reachable');
  });
  const suffix = randomUUID();
  const email = `profile-password-${suffix}@example.test`;
  const fullName = `Profile password acceptance ${suffix}`;
  const currentPassword = `Old-${randomBytes(16).toString('hex')}`;
  const newPassword = `New-${randomBytes(16).toString('hex')}`;
  let createdId: string | undefined;
  try {
    expect((await request.get(`${apiOrigin}/health`)).status()).toBe(200);
    const registered = await request.post(`${uiOrigin}/api/auth/register`, {
      headers: { Origin: uiOrigin },
      data: { email, fullName, password: currentPassword },
    });
    expect(registered.status()).toBe(201);
    const registration = (await registered.json()) as { data: { id: string } };
    createdId = registration.data.id;
    expect(typeof createdId === 'string').toBe(true);
    await page.goto(`${uiOrigin}/login`);
    await page.getByLabel('Địa chỉ email', { exact: true }).fill(email);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(currentPassword);
    const loginResponse = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/auth/login') && response.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    const login = await loginResponse;
    expect(login.status()).toBe(200);
    const session = (await login.json()) as { data: { accessToken: string } };
    const oldRefresh = (await context.cookies()).find(
      (cookie) => cookie.name === 'safeops_refresh',
    )?.value;
    expect(typeof oldRefresh === 'string').toBe(true);
    await expect(page).toHaveURL(`${uiOrigin}/`);
    await page.goto(`${uiOrigin}/profile`);
    const updatedName = `${fullName} updated`;
    await page.getByRole('button', { name: 'Chỉnh sửa thông tin' }).click();
    await page.getByLabel('Họ và tên').fill(updatedName);
    await page.getByLabel('Số điện thoại liên hệ').fill('0912345678');
    await expect(page.getByLabel('Email tài khoản')).not.toBeEditable();
    const contactResponse = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/auth/me') && response.request().method() === 'PATCH',
    );
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
    expect((await contactResponse).status()).toBe(200);
    await expect(page.getByRole('heading', { name: updatedName, exact: true })).toBeVisible();
    await expect(page.locator('.reporter-header')).toContainText(updatedName);
    await page.reload();
    await expect(page.getByLabel('Họ và tên')).toHaveValue(updatedName);
    await expect(page.getByLabel('Số điện thoại liên hệ')).toHaveValue('0912345678');
    const savedContact = await request.get(`${apiOrigin}/auth/me`, {
      headers: { Authorization: `Bearer ${session.data.accessToken}` },
    });
    expect(savedContact.status()).toBe(200);
    expect((await savedContact.json()).data).toMatchObject({
      id: createdId,
      email,
      fullName: updatedName,
      phone: '0912345678',
      role: 'REPORTER',
    });
    await page.getByRole('button', { name: 'Chỉnh sửa thông tin' }).click();
    await page.getByLabel('Họ và tên').fill(fullName);
    await page.getByLabel('Số điện thoại liên hệ').fill('');
    const clearedContact = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/auth/me') && response.request().method() === 'PATCH',
    );
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
    expect((await clearedContact).status()).toBe(200);
    await expect(page.getByRole('heading', { name: fullName, exact: true })).toBeVisible();
    await expect(page.getByLabel('Số điện thoại liên hệ')).toHaveValue('');
    const form = page.getByRole('form', { name: 'Đổi mật khẩu', exact: true });
    await expect(form).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Truy cập nhanh' })).toHaveCount(0);
    await form.getByLabel('Mật khẩu hiện tại', { exact: true }).fill('Wrong-current-password!');
    await form.getByLabel('Mật khẩu mới', { exact: true }).fill(newPassword);
    await form.getByLabel('Xác nhận mật khẩu mới', { exact: true }).fill(newPassword);
    const wrongResponse = page.waitForResponse((response) =>
      response.url().endsWith('/api/auth/change-password'),
    );
    await form.getByRole('button', { name: 'Đổi mật khẩu', exact: true }).click();
    expect((await wrongResponse).status()).toBe(422);
    await expect(form.getByRole('alert')).toContainText('Mật khẩu hiện tại không đúng');
    await form.getByLabel('Mật khẩu hiện tại', { exact: true }).fill(currentPassword);
    await form.getByLabel('Mật khẩu mới', { exact: true }).fill(newPassword);
    await form.getByLabel('Xác nhận mật khẩu mới', { exact: true }).fill(newPassword);
    const changedResponse = page.waitForResponse((response) =>
      response.url().endsWith('/api/auth/change-password'),
    );
    await form.getByRole('button', { name: 'Đổi mật khẩu', exact: true }).click();
    expect((await changedResponse).status()).toBe(200);
    await expect(page).toHaveURL(/\/login\?next=%2Fprofile$/);
    await expect(
      page.getByText('Đã đổi mật khẩu. Vui lòng đăng nhập lại.', { exact: true }),
    ).toBeVisible();
    expect((await context.cookies()).some((cookie) => cookie.name === 'safeops_refresh')).toBe(
      false,
    );
    expect(
      (
        await request.get(`${apiOrigin}/auth/me`, {
          headers: { Authorization: `Bearer ${session.data.accessToken}` },
        })
      ).status(),
    ).toBe(401);
    expect(
      (
        await request.post(`${apiOrigin}/auth/refresh`, { data: { refreshToken: oldRefresh } })
      ).status(),
    ).toBe(401);
    expect(
      (
        await request.post(`${apiOrigin}/auth/login`, {
          data: { email, password: currentPassword },
        })
      ).status(),
    ).toBe(401);
    expect(
      (
        await request.post(`${apiOrigin}/auth/login`, { data: { email, password: newPassword } })
      ).status(),
    ).toBe(200);
  } finally {
    try {
      if (createdId) {
        await db.query('BEGIN');
        try {
          const result = await db.query(
            'UPDATE users SET is_active=false, deleted_at=NOW() WHERE id=$1 AND email=$2 AND full_name IN ($3, $4) AND role=$5',
            [createdId, email, fullName, `${fullName} updated`, 'REPORTER'],
          );
          if (result.rowCount !== 1) throw new Error('Acceptance account cleanup scope mismatch');
          await db.query('UPDATE refresh_tokens SET is_revoked=true WHERE user_id=$1', [createdId]);
          await db.query('COMMIT');
        } catch (error) {
          await db.query('ROLLBACK');
          throw error;
        }
      }
    } finally {
      await db.end();
    }
  }
});

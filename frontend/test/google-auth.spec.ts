import { expect, test } from '@playwright/test';
import { NextRequest } from 'next/server';
import { GET, POST } from '../src/app/api/auth/[action]/route';
import { createAuthService } from '../src/services/auth.service';

const context = { params: Promise.resolve({ action: 'google' }) };
const user = {
  id: 'new-reporter',
  email: 'new@gmail.com',
  fullName: 'New Reporter',
  role: 'REPORTER',
  unitId: null,
};
const savedFetch = globalThis.fetch;
const savedApi = process.env.API_URL;
test.afterEach(() => {
  globalThis.fetch = savedFetch;
  if (savedApi === undefined) delete process.env.API_URL;
  else process.env.API_URL = savedApi;
});

test('Google nonce is random, browser-bound and not cached', async () => {
  const response = await GET(new NextRequest('http://localhost:3000/api/auth/google'), context);
  const { nonce } = await response.json();
  expect(nonce).toMatch(/^[a-f0-9]{64}$/);
  expect(response.cookies.get('safeops_google_nonce')?.value).toBe(nonce);
  expect(response.headers.get('set-cookie')).toContain('HttpOnly');
  expect(response.headers.get('cache-control')).toBe('no-store');
});

test('Google proxy rejects cross-site login and missing browser nonce', async () => {
  process.env.API_URL = 'http://backend.test/api/v1';
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    throw new Error('unexpected');
  };
  for (const [origin, expected] of [
    ['https://evil.test', 403],
    ['http://localhost:3000', 401],
  ] as const) {
    const response = await POST(
      new NextRequest('http://localhost:3000/api/auth/google', {
        method: 'POST',
        headers: { origin },
        body: JSON.stringify({ credential: 'token' }),
      }),
      context,
    );
    expect(response.status).toBe(expected);
  }
  expect(calls).toBe(0);
});

test('Google proxy forwards only credential and cookie nonce and keeps refresh token HttpOnly', async () => {
  process.env.API_URL = 'http://backend.test/api/v1';
  const nonce = 'a'.repeat(64);
  globalThis.fetch = async (url, init) => {
    expect(String(url)).toBe('http://backend.test/api/v1/auth/google');
    expect(JSON.parse(String(init?.body))).toEqual({ credential: 'google-token', nonce });
    return Response.json({
      data: {
        accessToken: 'safeops-access',
        refreshToken: 'private-refresh',
        expiresIn: 900,
        user: { ...user, passwordHash: 'private-hash', googleSubject: 'private-sub' },
      },
    });
  };
  const response = await POST(
    new NextRequest('http://localhost:3000/api/auth/google', {
      method: 'POST',
      headers: { origin: 'http://localhost:3000', cookie: `safeops_google_nonce=${nonce}` },
      body: JSON.stringify({ credential: 'google-token', nonce: 'attacker-nonce', role: 'ADMIN' }),
    }),
    context,
  );
  expect(response.status).toBe(200);
  const text = await response.text();
  for (const secret of ['private-refresh', 'private-hash', 'private-sub'])
    expect(text).not.toContain(secret);
  expect(response.cookies.get('safeops_refresh')?.value).toBe('private-refresh');
  expect(response.cookies.get('safeops_google_nonce')?.value).toBe('');
});

test('Google auth service establishes the existing session through me', async () => {
  const service = createAuthService({
    notify: () => {},
    fetcher: async (url, init) => {
      if (String(url).endsWith('/google')) {
        expect(JSON.parse(String(init?.body))).toEqual({ credential: 'google-token' });
        return Response.json({ data: { accessToken: 'access', expiresIn: 900, user } });
      }
      expect(String(url)).toMatch(/\/me$/);
      return Response.json({ data: user });
    },
  });
  expect(await service.loginGoogle('google-token')).toEqual(user);
  expect(service.session.getSnapshot()).toMatchObject({
    status: 'authenticated',
    accessToken: 'access',
    user,
  });
});

test('Google button sends SDK credential and shows email collision without creating a session', async ({
  page,
}) => {
  await page.route('https://accounts.google.com/gsi/client', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `window.google = {accounts: {id: {
      initialize(options) { window.testGoogleOptions = options; },
      renderButton(element) { const button = document.createElement('button'); button.textContent = 'Tiếp tục với Google'; button.onclick = () => window.testGoogleOptions.callback({credential: 'sdk-credential'}); element.appendChild(button); }
    }}};`,
    }),
  );
  await page.route('**/api/auth/refresh', (route) =>
    route.fulfill({ status: 401, json: { code: 'UNAUTHORIZED' } }),
  );
  await page.route('**/api/auth/google', async (route) => {
    if (route.request().method() === 'GET')
      return route.fulfill({ json: { nonce: 'a'.repeat(64) } });
    expect(route.request().postDataJSON()).toEqual({ credential: 'sdk-credential' });
    return route.fulfill({
      status: 409,
      json: { code: 'GOOGLE_ACCOUNT_NOT_LINKED', message: 'Tài khoản chưa liên kết Google.' },
    });
  });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Tiếp tục với Google', exact: true }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Tài khoản chưa liên kết Google.' }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

test('Google signup opens the Reporter home and restores the session after reload', async ({
  page,
  context: browser,
}) => {
  await page.route('https://accounts.google.com/gsi/client', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `window.google = {accounts: {id: {
      initialize(options) { if (options.nonce !== '${'a'.repeat(64)}') throw new Error('nonce missing'); window.testGoogleOptions = options; },
      renderButton(element) { const button = document.createElement('button'); button.textContent = 'Tiếp tục với Google'; button.onclick = () => window.testGoogleOptions.callback({credential: 'sdk-credential'}); element.appendChild(button); }
    }}};`,
    }),
  );
  await page.route('**/api/auth/**', async (route) => {
    const action = new URL(route.request().url()).pathname.split('/').at(-1);
    if (action === 'google' && route.request().method() === 'GET')
      return route.fulfill({ json: { nonce: 'a'.repeat(64) } });
    if (action === 'google')
      return route.fulfill({
        json: { data: { accessToken: 'google-safeops-access', expiresIn: 900, user } },
        headers: {
          'Set-Cookie': 'safeops_refresh=google-refresh; HttpOnly; SameSite=Lax; Path=/api/auth',
        },
      });
    if (action === 'me') return route.fulfill({ json: { data: user } });
    if (
      action === 'refresh' &&
      route.request().headers().cookie?.includes('safeops_refresh=google-refresh')
    )
      return route.fulfill({
        json: { data: { accessToken: 'restored-google-access', expiresIn: 900 } },
      });
    return route.fulfill({ status: 401, json: { code: 'UNAUTHORIZED' } });
  });
  await page.goto('/register');
  await page.getByRole('button', { name: 'Tiếp tục với Google', exact: true }).click();
  await expect(page).toHaveURL('/');
  const dialog = page.getByRole('dialog', { name: 'Hoàn thiện thông tin cá nhân' });
  await expect(dialog.getByLabel('Họ và tên')).toHaveValue(user.fullName);
  await expect(dialog.getByLabel('Email tài khoản')).toHaveAttribute('readonly', '');
  const phone = dialog.getByLabel('Số điện thoại liên hệ');
  const warning = dialog.getByText('Số điện thoại không đúng định dạng', { exact: true });
  await phone.click();
  await page.keyboard.type('0363514840777');
  await expect(phone).toHaveValue('0363514840');
  await expect(warning).toBeVisible();
  await expect(phone).toBeFocused();
  await page.keyboard.press('Backspace');
  const keyboard = await browser.newCDPSession(page);
  await keyboard.send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: '5',
    code: 'Numpad5',
    text: '5',
    isKeypad: true,
  });
  await keyboard.send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: '5',
    code: 'Numpad5',
    isKeypad: true,
  });
  await keyboard.detach();
  await expect(phone).toHaveValue('0363514845');
  await expect(warning).toHaveCount(0);
  await phone.fill('');
  // Simulate a browser filling the field before notifying React.
  await phone.evaluate((input: HTMLInputElement) => {
    input.value = '0901234567';
  });
  await page.keyboard.press('8');
  await expect(phone).toHaveValue('0901234567');
  await expect(warning).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Lưu thông tin' })).toBeEnabled();
  await page.keyboard.press('Backspace');
  await page.keyboard.press('9');
  await expect(phone).toHaveValue('0901234569');
  await expect(warning).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Để sau' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Mở menu tài khoản' })).toContainText(
    user.fullName,
  );
  expect(
    (await browser.cookies()).find((cookie) => cookie.name === 'safeops_refresh')?.httpOnly,
  ).toBe(true);
  await page.reload();
  await expect(page.getByText('Hoàn thiện thông tin cá nhân')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Mở menu tài khoản' })).toContainText(
    user.fullName,
  );
  expect(
    await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length })),
  ).toEqual({ local: 0, session: 0 });
});

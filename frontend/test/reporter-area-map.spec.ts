import { expect, test } from '@playwright/test';
import { mockSession } from './helpers/auth';

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jB1kAAAAASUVORK5CYII=',
  'base64',
);

test.beforeEach(async ({ page }) => {
  await mockSession(page, 'REPORTER');
  await page.route('https://*.tile.openstreetmap.org/**', (route) =>
    route.fulfill({ body: png, contentType: 'image/png' }),
  );
});

test('area map opens from the resident sidebar without exposing operational data or fake live alerts', async ({
  page,
}) => {
  const errors: string[] = [];
  const privateRequests: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (/\/api\/v1\/(incidents|units|users)/.test(request.url()))
      privateRequests.push(request.url());
  });
  await page.goto('/');
  await page.getByRole('link', { name: 'Bản đồ khu vực', exact: true }).click();
  await expect(page).toHaveURL(/\/area-map$/);
  await expect(page.getByRole('heading', { name: 'Bản đồ khu vực', exact: true })).toBeVisible();
  await expect(page.getByLabel('Bản đồ khu vực xung quanh')).toHaveClass(/leaflet-container/);
  await expect(page.locator('.area-center')).toContainText('10.80460, 106.71650');
  await expect(page.getByRole('link', { name: 'Bản đồ khu vực', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.locator('.area-data-notice')).toContainText(
    'Chưa có dữ liệu cảnh báo cộng đồng',
  );
  await expect(page.locator('.area-incident-marker')).toHaveCount(0);
  await page.getByRole('button', { name: 'Xem lớp minh họa', exact: true }).click();
  await expect(page.locator('.area-example-card')).toHaveCount(3);
  await expect(page.locator('.area-incident-marker')).toHaveCount(3);
  await page.getByLabel('Bán kính quanh tâm', { exact: true }).click();
  await page.getByRole('option', { name: '500 m', exact: true }).click();
  await expect(page.locator('.area-example-card')).toHaveCount(2);
  await page.getByLabel('Chỉ hiện sự cố mẫu đang xử lý').uncheck();
  await expect(page.locator('.area-example-card')).toHaveCount(3);
  await page.getByTitle('Minh họa: Khói bất thường', { exact: true }).click();
  await expect(page.locator('.area-example-card[aria-pressed=true]')).toContainText(
    'Khói bất thường',
  );
  await expect(page.locator('.area-example-card[aria-pressed=true]')).toContainText(
    'không phải cảnh báo thực tế',
  );
  await page.getByLabel('Loại sự cố minh họa', { exact: true }).click();
  await page.getByRole('option', { name: 'Hỏa hoạn & mùi khét bất thường', exact: true }).click();
  await expect(page.locator('.area-incident-marker')).toHaveCount(1);
  await page.getByRole('button', { name: 'Tắt lớp minh họa', exact: true }).click();
  await expect(page.locator('.area-incident-marker')).toHaveCount(0);
  expect(privateRequests).toEqual([]);
  expect(errors).toEqual([]);
});

test('GPS, choosing an area and returning to UTH work across mobile and desktop with tile failures', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 10.76, longitude: 106.66 });
  await page.goto('/area-map');
  const map = page.getByLabel('Bản đồ khu vực xung quanh');
  await expect(map).toHaveClass(/leaflet-container/);
  await page.getByRole('button', { name: 'Dùng vị trí của tôi', exact: true }).click();
  await expect(page.locator('.area-center')).toContainText('10.76000, 106.66000');
  await page.getByRole('button', { name: 'Xem lớp minh họa', exact: true }).click();
  await expect(page.getByText('Không có điểm mẫu phù hợp', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Về UTH', exact: true }).click();
  await expect(page.locator('.area-center')).toContainText('10.80460, 106.71650');
  await map.click({ position: { x: 180, y: 200 } });
  await expect(page.locator('.area-center')).toContainText('Khu vực đã chọn trên bản đồ');
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `area map at ${width}px`,
    ).toBe(true);
  }
  await page.unroute('https://*.tile.openstreetmap.org/**');
  await page.route('https://*.tile.openstreetmap.org/**', (route) => route.abort());
  await page.reload();
  await expect(page.locator('.area-map-tile-error')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Thử tải lại', exact: true })).toBeVisible();
});

test('area map rejects anonymous users and remains separate from the operational map', async ({
  page,
}) => {
  await mockSession(page, 'OPERATOR');
  await page.goto('/area-map');
  await expect(
    page.getByRole('heading', { name: 'Bạn không có quyền truy cập trang này' }),
  ).toBeVisible();
  await page.route('**/api/auth/refresh', (route) =>
    route.fulfill({ status: 401, json: { code: 'UNAUTHORIZED' } }),
  );
  await page.goto('/area-map');
  await expect(page).toHaveURL(/\/login\?next=%2Farea-map$/);
});

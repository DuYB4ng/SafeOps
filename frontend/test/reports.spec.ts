import { expect, test, type Page } from '@playwright/test';
import { mockSession } from './helpers/auth';

const id = '0193b515-7a00-7000-8000-000000000101';
const imageId = '0193b515-7a00-7000-8000-000000000102';
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jB1kAAAAASUVORK5CYII=',
  'base64',
);
const photo = {
  id: imageId,
  filePath: `/api/v1/uploads/${imageId}`,
  originalName: 'smoke.png',
  mimeType: 'image/png',
  fileSize: png.length,
};
const report = {
  id,
  description: 'Khói gần lối vào\n\nCó khói ở tủ điện cạnh cửa chính.',
  locationDescription: 'Sảnh chính',
  latitude: 10.7625,
  longitude: 106.66,
  receivedAt: '2026-12-10T08:00:00.000Z',
  status: 'NEW',
  priority: null,
  incidentType: null,
  incidentId: null,
  handledAt: null,
  dismissReason: null,
  attachments: [photo],
};
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
  'access-control-allow-headers': 'authorization,content-type',
};

test.beforeEach(async ({ page }) => {
  await mockSession(page, 'REPORTER');
  await page.route('**/api/v1/incident-types', (route) =>
    route.fulfill({ headers: cors, json: { data: [{ id, code: 'FIRE', name: 'Cháy' }] } }),
  );
});

async function enterReport(page: Page) {
  await page.getByLabel('Tiêu đề sự cố', { exact: false }).fill('Khói gần lối vào');
  await page
    .getByLabel('Chi tiết sự cố / Ghi chú', { exact: false })
    .fill('Có khói ở tủ điện cạnh cửa chính.');
  await page.getByLabel('Tầng / Vị trí chi tiết', { exact: false }).fill('Sảnh chính');
  await page.getByRole('button', { name: /Kiểm tra & gửi phản ánh/ }).click();
}

test('loads, filters, and paginates the signed-in reporter list', async ({ page }) => {
  await page.route(/\/api\/v1\/alerts\/my-reports\?/, async (route) => {
    const url = new URL(route.request().url());
    const matches = !url.searchParams.has('q') || url.searchParams.get('q') === 'khói';
    const second = url.searchParams.get('page') === '2';
    await route.fulfill({
      headers: cors,
      json: {
        data: matches
          ? [{ ...report, description: second ? 'Báo cáo trang hai' : report.description }]
          : [],
        meta: { total: matches ? 11 : 0, totalPages: matches ? 2 : 0 },
      },
    });
  });
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Khói gần lối vào' })).toBeVisible();
  await page.getByRole('button', { name: 'Sau', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Báo cáo trang hai' })).toBeVisible();
  await page.getByLabel('Tìm báo cáo của tôi').fill('không có');
  await expect(page.getByText('Không tìm thấy báo cáo.')).toBeVisible();
  await page.getByLabel('Tìm báo cáo của tôi').fill('khói');
  await expect(page.getByRole('link', { name: 'Khói gần lối vào' })).toBeVisible();
});

test('sends one multipart upload then submits its ID and reads the private image', async ({
  page,
}) => {
  const writes: string[] = [];
  await page.route(/\/api\/v1\/uploads(?:\/[^?]+)?$/, async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ headers: cors, status: 204 });
    expect(req.headers().authorization).toBe('Bearer ui-test-access');
    if (req.method() === 'POST') {
      expect(req.headers()['content-type']).toContain('multipart/form-data');
      writes.push('upload');
      return route.fulfill({ headers: cors, status: 201, json: { data: photo } });
    }
    return route.fulfill({ headers: cors, contentType: 'image/png', body: png });
  });
  await page.route('**/api/v1/alerts', async (route) => {
    if (route.request().method() === 'OPTIONS')
      return route.fulfill({ headers: cors, status: 204 });
    writes.push('report');
    expect(route.request().postDataJSON()).toMatchObject({
      attachmentIds: [imageId],
      locationDescription: 'Sảnh chính',
      description: report.description,
    });
    await route.fulfill({ headers: cors, status: 201, json: { data: report } });
  });
  await page.route(`**/api/v1/alerts/${id}`, (route) =>
    route.fulfill({ headers: cors, json: { data: report } }),
  );
  await page.goto('/new');
  await page
    .getByLabel('Chọn ảnh minh chứng', { exact: true })
    .setInputFiles({ name: 'smoke.png', mimeType: 'image/png', buffer: png });
  await enterReport(page);
  await page.getByRole('button', { name: 'Gửi báo cáo', exact: true }).click();
  await expect(page).toHaveURL(`/${id}`);
  await expect(page.getByRole('img', { name: 'smoke.png' })).toBeVisible();
  expect(writes).toEqual(['upload', 'report']);
});

test('reports a rate limit and keeps the form available for another attempt', async ({ page }) => {
  await page.route('**/api/v1/alerts', (route) =>
    route.fulfill({
      headers: cors,
      status: 429,
      json: { error: 'RATE_LIMIT_EXCEEDED', message: 'Too many reports' },
    }),
  );
  await page.goto('/new');
  await enterReport(page);
  await page.getByRole('button', { name: 'Gửi báo cáo', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText(
    'Bạn đã gửi quá nhiều báo cáo',
  );
  await expect(page.getByRole('button', { name: 'Gửi báo cáo', exact: true })).toBeEnabled();
});

test('validates an invalid image before uploading', async ({ page }) => {
  await page.goto('/new');
  await page.getByLabel('Chọn ảnh minh chứng', { exact: true }).setInputFiles({
    name: 'test.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg />'),
  });
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'chỉ nhận JPG, PNG hoặc WebP',
  );
});

test('shows an error instead of fixture data when the report cannot be read', async ({ page }) => {
  await page.route(`**/api/v1/alerts/${id}`, (route) =>
    route.fulfill({
      headers: cors,
      status: 404,
      json: { error: 'NOT_FOUND', message: 'Report not found' },
    }),
  );
  await page.goto(`/${id}`);
  await expect(page.getByText('Không tìm thấy báo cáo.', { exact: true })).toBeVisible();
});

test('restores an unclassified draft and requests GPS on demand', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 10.76, longitude: 106.66 });
  await page.goto('/new');
  const title = page.getByLabel('Tiêu đề sự cố', { exact: false });
  await title.fill('Bản nháp kiểm tra rò rỉ nước');
  await page.getByRole('button', { name: 'Lưu nháp', exact: true }).click();
  await page.reload();
  await expect(title).toHaveValue('');
  await page.getByRole('button', { name: 'Khôi phục nháp', exact: true }).click();
  await expect(title).toHaveValue('Bản nháp kiểm tra rò rỉ nước');
  await page.getByRole('button', { name: 'Lấy vị trí hiện tại của tôi', exact: true }).click();
  await expect(page.locator('.reporter-map-coordinates')).toContainText('10.76000, 106.66000');
});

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
  await page.route('**/reverse?**', (route) => route.fulfill({ json: { features: [] } }));
  await page.route('**/photon.komoot.io/api/**', (route) =>
    route.fulfill({ json: { features: [] } }),
  );
  await page.route('**/api/v1/incident-types', (route) =>
    route.fulfill({ headers: cors, json: { data: [{ id, code: 'FIRE', name: 'Cháy' }] } }),
  );
});

test('adding a contact from a report preserves the draft and only updates the profile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/new');
  const title = page.locator('#report-title');
  await title.fill('Khói gần lối vào');
  await page.getByRole('button', { name: 'Bổ sung ngay' }).click();
  const dialog = page.getByRole('dialog', { name: 'Hoàn thiện thông tin cá nhân' });
  const phone = dialog.getByLabel('Số điện thoại liên hệ');
  const save = dialog.getByRole('button', { name: 'Lưu thông tin' });
  await phone.fill('abc');
  await expect(phone).toHaveValue('');
  await phone.pressSequentially('01234567890');
  await expect(phone).toHaveValue('0123456789');
  await phone.fill('012345678');
  await save.click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await page.route('**/api/auth/me', async (route) => {
    expect(route.request().method()).toBe('PATCH');
    expect(route.request().postDataJSON()).toEqual({
      fullName: 'UI REPORTER',
      phone: '0901234567',
    });
    await route.fulfill({
      json: {
        data: {
          id: 'ui-test-user',
          role: 'REPORTER',
          fullName: 'UI REPORTER',
          email: 'ui@example.test',
          phone: '0901234567',
          unitId: null,
        },
      },
    });
  });
  await phone.fill('0901234567');
  await save.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('Bổ sung ngay')).toHaveCount(0);
  await expect(title).toHaveValue('Khói gần lối vào');
});

test('new reports have no preset location and cannot submit the initial map viewport', async ({
  page,
}) => {
  await page.goto('/new');
  await expect(page.getByLabel('Địa chỉ đường / khu vực')).toHaveValue('');
  await expect(page.locator('.reporter-map-coordinates')).toContainText('Chưa chọn vị trí sự cố');
  await expect(page.locator('.reporter-location-map .safeops-picker-pin')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Về vị trí UTH', exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Chọn địa điểm', { exact: true })).toHaveCount(0);
  await page.getByLabel('Tiêu đề sự cố', { exact: false }).fill('Khói gần lối vào');
  await page
    .getByLabel('Chi tiết sự cố / Ghi chú', { exact: false })
    .fill('Có khói ở tủ điện cạnh cửa chính.');
  await page.getByLabel('Tầng / Vị trí chi tiết', { exact: false }).fill('Sảnh chính');
  await page.getByRole('button', { name: /Kiểm tra & gửi phản ánh/ }).click();
  await expect(page.locator('#report-location-error')).toContainText('chọn vị trí trên bản đồ');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('legacy preset drafts preserve text but require selecting the incident location again', async ({
  page,
}) => {
  await page.goto('/new');
  await page.evaluate(() =>
    sessionStorage.setItem(
      'safeops:report-draft:v1',
      JSON.stringify({
        title: 'Nội dung nháp cũ',
        description: 'Mô tả sự cố trong nháp cũ',
        category: '',
        priority: null,
        building: 'uth',
        address: 'Số 2 Võ Oanh, TP. Hồ Chí Minh',
        location: 'Sảnh chính',
        latitude: 10.8046,
        longitude: 106.7165,
      }),
    ),
  );
  await page.getByRole('button', { name: 'Khôi phục nháp', exact: true }).click();
  await expect(page.getByLabel('Tiêu đề sự cố', { exact: false })).toHaveValue('Nội dung nháp cũ');
  await expect(page.getByLabel('Địa chỉ đường / khu vực')).toHaveValue('');
  await expect(page.locator('.reporter-map-coordinates')).toContainText('Chưa chọn vị trí sự cố');
  await expect(page.locator('.reporter-location-map .safeops-picker-pin')).toHaveCount(0);
});

async function enterReport(page: Page) {
  // A viewport is not an incident location: select a pin explicitly.
  const map = page.locator('.reporter-location-map .leaflet-container');
  await expect(map).toBeVisible();
  await map.click({ position: { x: 180, y: 170 } });
  await expect(page.locator('.reporter-map-coordinates')).not.toContainText('Chưa chọn');
  await page.getByLabel('Địa chỉ đường / khu vực').fill('12 Nguyễn Gia Trí, TP. Hồ Chí Minh');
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
  const submittedReport = {
    ...report,
    locationDescription: '12 Nguyễn Gia Trí, TP. Hồ Chí Minh · Sảnh chính',
  };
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
      locationDescription: submittedReport.locationDescription,
      description: report.description,
    });
    await route.fulfill({ headers: cors, status: 201, json: { data: submittedReport } });
  });
  await page.route(`**/api/v1/alerts/${id}`, (route) =>
    route.fulfill({ headers: cors, json: { data: submittedReport } }),
  );
  await page.goto('/new');
  await page
    .getByLabel('Chọn ảnh minh chứng', { exact: true })
    .setInputFiles({ name: 'smoke.png', mimeType: 'image/png', buffer: png });
  await enterReport(page);
  const review = page.getByRole('dialog');
  await expect(
    review.getByText('12 Nguyễn Gia Trí, TP. Hồ Chí Minh', { exact: true }),
  ).toBeVisible();
  await expect(review.getByRole('img', { name: 'smoke.png', exact: true })).toBeVisible();
  expect(writes).toEqual([]);
  await page.getByRole('button', { name: 'Gửi báo cáo', exact: true }).click();
  await expect(page).toHaveURL(`/${id}`);
  await expect(page.getByRole('img', { name: 'smoke.png' })).toBeVisible();
  await expect(page.getByText(submittedReport.locationDescription, { exact: true })).toBeVisible();
  await expect(page.locator('.reporter-live-detail > header')).toHaveCSS('min-height', '0px');
  expect(writes).toEqual(['upload', 'report']);
});

test('keeps the selected photo and does not create a report when upload fails', async ({
  page,
}) => {
  let reportWrites = 0;
  await page.route('**/api/v1/uploads', (route) => {
    if (route.request().method() === 'OPTIONS')
      return route.fulfill({ headers: cors, status: 204 });
    return route.fulfill({
      headers: cors,
      status: 503,
      json: { message: 'Kho ảnh tạm thời không khả dụng' },
    });
  });
  await page.route('**/api/v1/alerts', (route) => {
    if (route.request().method() !== 'OPTIONS') reportWrites++;
    return route.fulfill({ headers: cors, status: 500 });
  });
  await page.goto('/new');
  await page
    .getByLabel('Chọn ảnh minh chứng', { exact: true })
    .setInputFiles({ name: 'smoke.png', mimeType: 'image/png', buffer: png });
  await enterReport(page);
  await page.getByRole('button', { name: 'Gửi báo cáo', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible();
  await expect(
    page.getByRole('dialog').getByRole('img', { name: 'smoke.png', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Gửi báo cáo', exact: true })).toBeEnabled();
  expect(reportWrites).toBe(0);
  await expect(page).toHaveURL('/new');
});

test('keeps live report detail compact and returns to the home list on desktop and mobile', async ({
  page,
}) => {
  await page.route(`**/api/v1/alerts/${id}`, (route) =>
    route.fulfill({ headers: cors, json: { data: { ...report, attachments: [] } } }),
  );
  await page.route(/\/api\/v1\/alerts\/my-reports\?/, (route) =>
    route.fulfill({ headers: cors, json: { data: [report], meta: { total: 1, totalPages: 1 } } }),
  );
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(`/${id}`);
    await expect(
      page.getByRole('heading', { name: 'Khói gần lối vào', exact: true }),
    ).toBeVisible();
    await expect(page.locator('.reporter-live-detail .leaflet-container')).toBeVisible();
    const header = await page.locator('.reporter-live-detail > header').boundingBox();
    expect(header!.height).toBeLessThan(350);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await page.screenshot({ path: `../output/reporter-detail-${width}.png`, fullPage: true });
    await page
      .getByRole('navigation', { name: 'Đường dẫn' })
      .getByRole('link', { name: 'Báo cáo của tôi' })
      .click();
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('link', { name: 'Khói gần lối vào', exact: true })).toBeVisible();
    const card = await page.locator('.reporter-live-card').boundingBox();
    expect(card!.height).toBeLessThan(400);
    await page.screenshot({ path: `../output/reporter-home-${width}.png`, fullPage: true });
  }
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

const addressFeatures = {
  features: [
    {
      geometry: { type: 'Point', coordinates: [106.66, 10.76] },
      properties: { housenumber: '12', street: 'Nguyễn Gia Trí', city: 'TP. Hồ Chí Minh' },
    },
    {
      geometry: { type: 'Point', coordinates: [106.6601, 10.7601] },
      properties: { name: 'Gần cổng trường', street: 'Võ Oanh', city: 'TP. Hồ Chí Minh' },
    },
  ],
};

test('fills a GPS address and lets the reporter choose a nearby suggestion without moving the pin', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 10.76, longitude: 106.66 });
  await page.route('**/reverse?**', (route) => {
    const url = new URL(route.request().url());
    expect(url.searchParams.get('lat')).toBe('10.76');
    expect(url.searchParams.get('lon')).toBe('106.66');
    expect(route.request().headers().authorization).toBeUndefined();
    return route.fulfill({ json: addressFeatures });
  });
  await page.goto('/new');
  await page.getByRole('button', { name: 'Lấy vị trí hiện tại của tôi', exact: true }).click();
  await expect(page.getByLabel('Địa chỉ đường / khu vực')).toHaveValue(
    '12 Nguyễn Gia Trí, TP. Hồ Chí Minh',
  );
  await page
    .getByRole('button', { name: 'Gần cổng trường, Võ Oanh, TP. Hồ Chí Minh', exact: true })
    .click();
  await expect(page.getByLabel('Địa chỉ đường / khu vực')).toHaveValue(
    'Gần cổng trường, Võ Oanh, TP. Hồ Chí Minh',
  );
  await expect(page.locator('.reporter-map-coordinates')).toContainText('10.76000, 106.66000');
  await page.screenshot({ path: '../output/reporter-gps-address.png', fullPage: true });
});

test('does not overwrite a manual address with a slow lookup response', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 10.76, longitude: 106.66 });
  let release!: () => void;
  const responseReady = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/reverse?**', async (route) => {
    await responseReady;
    await route.fulfill({ json: addressFeatures });
  });
  await page.goto('/new');
  await page.getByRole('button', { name: 'Lấy vị trí hiện tại của tôi', exact: true }).click();
  await expect(
    page.getByText('Đang tìm địa chỉ gần vị trí đã chọn…', { exact: true }),
  ).toBeVisible();
  await page.getByLabel('Địa chỉ đường / khu vực').fill('Địa chỉ đã được tôi xác nhận');
  release();
  await expect(
    page.getByText('Địa chỉ gần đúng từ bản đồ. Kiểm tra hoặc sửa lại trước khi gửi.', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByLabel('Địa chỉ đường / khu vực')).toHaveValue(
    'Địa chỉ đã được tôi xác nhận',
  );
});

test('keeps GPS and manual input available when geocoding fails and retries on demand', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 10.76, longitude: 106.66 });
  await page.route('**/reverse?**', (route) => route.fulfill({ status: 503, body: 'unavailable' }));
  await page.goto('/new');
  await page.getByRole('button', { name: 'Lấy vị trí hiện tại của tôi', exact: true }).click();
  await expect(
    page.getByText('Chưa tra được địa chỉ. Tọa độ vẫn được giữ, bạn có thể nhập địa chỉ.', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.locator('.reporter-map-coordinates')).toContainText('10.76000, 106.66000');
  await page.getByLabel('Địa chỉ đường / khu vực').fill('Địa chỉ nhập tay');
  await page.route('**/reverse?**', (route) => route.fulfill({ json: addressFeatures }));
  await page.getByRole('button', { name: 'Thử tra lại địa chỉ', exact: true }).click();
  await expect(
    page.getByText('Địa chỉ gần đúng từ bản đồ. Kiểm tra hoặc sửa lại trước khi gửi.', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByLabel('Địa chỉ đường / khu vực')).toHaveValue('Địa chỉ nhập tay');
});

test('clearing the selected location removes the pin and ignores a late reverse lookup', async ({
  page,
}) => {
  let release!: () => void;
  const responseReady = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requested = false;
  await page.route('**/reverse?**', async (route) => {
    requested = true;
    await responseReady;
    await route.fulfill({ json: addressFeatures }).catch(() => undefined);
  });
  await page.goto('/new');
  const map = page.locator('.reporter-location-map .leaflet-container');
  await expect(map).toBeVisible();
  await map.click({ position: { x: 180, y: 170 } });
  await expect.poll(() => requested).toBe(true);
  await page.getByRole('button', { name: 'Xóa vị trí đã chọn', exact: true }).click();
  release();
  await expect(page.getByLabel('Địa chỉ đường / khu vực')).toHaveValue('');
  await expect(page.locator('.reporter-map-coordinates')).toContainText('Chưa chọn vị trí sự cố');
  await expect(page.locator('.reporter-location-map .safeops-picker-pin')).toHaveCount(0);
  await expect(page.getByText('Đang tìm địa chỉ gần vị trí đã chọn…', { exact: true })).toHaveCount(
    0,
  );
});

test('automatically locates typed Vietnamese address on the map without manual pin or suggestion click', async ({
  page,
}) => {
  const queries: string[] = [];
  await page.route('**/photon.komoot.io/api/**', (route) => {
    const q = new URL(route.request().url()).searchParams.get('q') ?? '';
    queries.push(q);
    // Simulate OSM missing newly merged ward "phường Chợ Lớn" & "TP." on first raw attempt,
    // succeeding on normalized street + city fallback ("217 Hồng Bàng, Hồ Chí Minh").
    if (q === '217 Hồng Bàng, Hồ Chí Minh') {
      return route.fulfill({
        json: {
          features: [
            {
              geometry: { type: 'Point', coordinates: [106.66481, 10.75542] },
              properties: {
                name: 'Bệnh viện Đại học Y Dược',
                housenumber: '217',
                street: 'Hồng Bàng',
                city: 'Hồ Chí Minh',
              },
            },
          ],
        },
      });
    }
    return route.fulfill({ json: { features: [] } });
  });

  let createdPayload: Record<string, unknown> | null = null;
  await page.route('**/api/v1/alerts', async (route) => {
    if (route.request().method() === 'OPTIONS')
      return route.fulfill({ headers: cors, status: 204 });
    createdPayload = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({ headers: cors, status: 201, json: { data: report } });
  });
  await page.route(`**/api/v1/alerts/${id}`, (route) =>
    route.fulfill({ headers: cors, json: { data: report } }),
  );

  await page.goto('/new');
  await page.getByLabel('Tiêu đề sự cố', { exact: false }).fill('26122026_DHYD_T2');
  await page
    .getByLabel('Chi tiết sự cố / Ghi chú', { exact: false })
    .fill('Phát hiện cháy khẩn cấp tại hành lang tầng 1');
  await page
    .getByLabel('Địa chỉ đường / khu vực')
    .fill('217 Hồng Bàng, phường Chợ Lớn, TP. Hồ Chí Minh');
  await page.getByLabel('Tầng / Vị trí chi tiết', { exact: false }).fill('tầng 1');

  // Pin is placed automatically without clicking on the map or picking any suggestion
  await expect(page.getByTestId('reporter-auto-geocoded-label')).toContainText(
    'Bệnh viện Đại học Y Dược, 217 Hồng Bàng, Hồ Chí Minh',
  );
  await expect(page.locator('.reporter-location-map .safeops-picker-pin')).toHaveCount(1);
  await expect(page.locator('.reporter-map-coordinates')).toContainText('10.75542, 106.66481');
  await expect(page.getByLabel('Địa chỉ đường / khu vực')).toHaveValue(
    '217 Hồng Bàng, phường Chợ Lớn, TP. Hồ Chí Minh',
  );
  expect(queries).toContain('217 Hồng Bàng, Hồ Chí Minh');

  await page.getByRole('button', { name: /Kiểm tra & gửi phản ánh/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Gửi báo cáo', exact: true }).click();
  await expect(page).toHaveURL(`/${id}`);
  expect(createdPayload).toMatchObject({
    latitude: 10.75542,
    longitude: 106.66481,
    locationDescription: '217 Hồng Bàng, phường Chợ Lớn, TP. Hồ Chí Minh · tầng 1',
  });
});

import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { mockSession } from './helpers/auth';

const items = Array.from({ length: 12 }, (_, index) => ({
  id: `live-incident-${index}`,
  code: `INC-20261215-${String(index + 1).padStart(4, '0')}`,
  title: index === 0 ? 'Phản ánh thực tế từ API' : `Sự cố API số ${index + 1}`,
  priority: index % 2 === 0 ? 'HIGH' : 'LOW',
  status: 'CONFIRMED',
  latitude: 10.7625 + index * 0.001,
  longitude: 106.66 + index * 0.001,
  locationDescription: `Khu vực thực tế ${index + 1}`,
  incidentType: { id: 'security', code: 'SECURITY', name: 'An ninh' },
  createdAt: '2026-12-15T08:00:00Z',
  version: 1,
  activeDispatchesCount: index === 0 ? 2 : 0,
  dispatchSlaBreachedAt: index === 0 ? '2026-12-15T08:15:00Z' : null,
}));
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jB1kAAAAASUVORK5CYII=',
  'base64',
);

test.beforeEach(async ({ page }) => {
  await mockSession(page, 'OPERATOR');
  await page.route('**/api/v1/incidents**', (route) => {
    const url = new URL(route.request().url());
    const detail = items.find((item) => url.pathname.endsWith(`/${item.id}`));
    if (detail)
      return route.fulfill({
        json: {
          data: {
            ...detail,
            description: 'Chi tiết API',
            allowedActions: [],
            attachments: [],
            dispatches: [],
          },
        },
      });
    const search = url.searchParams.get('search')?.toLowerCase() ?? '';
    const filtered = items.filter(
      (item) =>
        (!url.searchParams.has('priority') || item.priority === url.searchParams.get('priority')) &&
        `${item.code} ${item.title} ${item.locationDescription}`.toLowerCase().includes(search),
    );
    const limit = Number(url.searchParams.get('limit') ?? 20),
      current = Number(url.searchParams.get('page') ?? 1);
    return route.fulfill({
      json: {
        data: filtered.slice((current - 1) * limit, current * limit),
        meta: {
          total: filtered.length,
          totalPages: Math.ceil(filtered.length / limit),
          page: current,
          limit,
        },
      },
    });
  });
  await page.route('**/api/v1/units**', (route) =>
    route.fulfill({
      json: {
        data: [
          {
            id: 'live-unit',
            name: 'Đội an ninh thật',
            type: 'SECURITY',
            status: 'AVAILABLE',
            latitude: 10.7627,
            longitude: 106.6602,
            area: 'Khu vực thực tế',
            version: 1,
            allowedActions: [],
          },
        ],
        meta: { total: 1, totalPages: 1, page: 1, limit: 100 },
      },
    }),
  );
  await page.route('**/api/v1/statistics/overview', (route) =>
    route.fulfill({
      json: {
        data: {
          activeIncidentsCount: 12,
          pendingAlertsCount: 5,
          availableUnitsCount: 7,
          busyUnitsCount: 3,
          criticalIncidentsCount: 2,
          slaBreachedCount: 1,
        },
      },
    }),
  );
  await page.route(
    /tile\.openstreetmap\.org\/|basemaps\.cartocdn\.com\/|services\.arcgisonline\.com\//,
    (route) => route.fulfill({ contentType: 'image/png', body: png }),
  );
  await page.goto('/dashboard');
});

test('shows real API KPIs, rows, total and server pagination without sample content', async ({
  page,
}) => {
  const metrics = page.getByRole('region', { name: 'Tổng quan ca trực' });
  await expect(metrics).toContainText('12');
  await expect(metrics).toContainText('2 nguy cấp');
  await expect(metrics).toContainText('5');
  await expect(metrics).toContainText('/ 10 đội trực');
  await expect(metrics).toContainText('3 đội đang làm nhiệm vụ');
  await expect(metrics).toContainText('1');
  await expect(page.getByText('Chỉ số tổng quan minh họa', { exact: false })).toHaveCount(0);
  await expect(page.getByText('04:32', { exact: false })).toHaveCount(0);

  const table = page.getByRole('table', { name: 'Luồng sự cố điều hành' });
  await expect(table.locator('tbody tr')).toHaveCount(10);
  await expect(table).toContainText('Phản ánh thực tế từ API');
  await expect(table.getByText('Quá hạn SLA', { exact: true })).toHaveCount(1);
  await expect(page.locator('.feed-count')).toHaveText('12');
  await expect(page.getByTestId('operator-leaflet-map')).toBeVisible();
  await page.screenshot({ path: '../output/dashboard-live-desktop.png', fullPage: true });
  await expect(page.getByText('Phân bố sự cố khu vực', { exact: true })).toHaveCount(0);
  await expect(page.getByText('INC-1024', { exact: false })).toHaveCount(0);
  await page.getByRole('button', { name: 'Trang sau', exact: true }).click();
  await expect(table.locator('tbody tr')).toHaveCount(2);
  await expect(table).toContainText('INC-20261215-0011');
  await expect(page.getByRole('button', { name: 'Trang sau', exact: true })).toBeDisabled();
});

test('filters and searches through the API and exports only the current real results', async ({
  page,
}) => {
  const table = page.getByRole('table', { name: 'Luồng sự cố điều hành' });
  await expect(table.locator('tbody tr')).toHaveCount(10);
  await page.keyboard.press('Control+k');
  const search = page.getByRole('textbox', { name: 'Tìm mã, tiêu đề hoặc vị trí sự cố' });
  await expect(search).toBeFocused();
  await search.fill('INC-20261215-0001');
  await expect(table.locator('tbody tr')).toHaveCount(1);
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Xuất báo cáo', exact: true }).click();
  const file = await downloaded;
  expect(file.suggestedFilename()).toMatch(/^safeops-incidents-/);
  const csv = await readFile((await file.path())!, 'utf8');
  expect(csv).toContain('INC-20261215-0001');
  expect(csv).not.toContain('INC-1024');
  await page.getByRole('combobox', { name: 'Lọc mức độ sự cố' }).click();
  await page.getByRole('option', { name: 'LOW', exact: true }).click();
  await expect(table).toContainText('Không tìm thấy sự cố phù hợp.');
  await expect(page.getByRole('button', { name: 'Xuất báo cáo', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Xóa bộ lọc', exact: true }).click();
  await expect(table.locator('tbody tr')).toHaveCount(10);
});

test('uses the shared Leaflet map, real markers and opens the incident detail page', async ({
  page,
}) => {
  const map = page.getByRole('region', { name: 'Bản đồ điều hành trực tuyến', exact: true });
  await expect(map.getByTestId('operator-leaflet-map')).toBeVisible();
  await expect(
    map.getByRole('button', { name: 'Lực lượng Đội an ninh thật', exact: true }),
  ).toHaveCount(1);
  await map.getByRole('button', { name: 'Lực lượng', exact: true }).click();
  await expect(
    map.getByRole('button', { name: 'Lực lượng Đội an ninh thật', exact: true }),
  ).toHaveCount(0);
  await map.getByRole('button', { name: 'Gom cụm', exact: true }).click();
  await map.getByRole('button', { name: 'Sự cố INC-20261215-0001', exact: true }).click();
  await expect(map.getByRole('complementary', { name: 'Sự cố đã chọn trên bản đồ' })).toContainText(
    'Phản ánh thực tế từ API',
  );
  await map.getByRole('link', { name: 'Xem chi tiết sự cố', exact: true }).click();
  await expect(page).toHaveURL(/\/incidents\/live-incident-0$/);
});

test('shows API errors and retries without falling back to sample incidents', async ({ page }) => {
  await page.route('**/api/v1/statistics/overview', (route) =>
    route.fulfill({ status: 503, json: { message: 'Unavailable' } }),
  );
  await page.route('**/api/v1/incidents**', (route) =>
    route.fulfill({ status: 503, json: { message: 'Unavailable' } }),
  );
  await page.reload();
  await expect(
    page.getByText('Không tải được chỉ số tổng quan ca trực.', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText('04:32', { exact: false })).toHaveCount(0);
  await expect(page.getByText('Không tải được danh sách sự cố.', { exact: true })).toBeVisible();
  await expect(page.getByText('Không tải được dữ liệu bản đồ.', { exact: true })).toBeVisible();
  await expect(page.getByText('INC-1024', { exact: false })).toHaveCount(0);
  await page.route('**/api/v1/statistics/overview', (route) =>
    route.fulfill({
      json: {
        data: {
          activeIncidentsCount: 4,
          pendingAlertsCount: 1,
          availableUnitsCount: 5,
          busyUnitsCount: 2,
          criticalIncidentsCount: 1,
          slaBreachedCount: 0,
        },
      },
    }),
  );
  await page.route('**/api/v1/incidents**', (route) =>
    route.fulfill({
      json: { data: [items[0]], meta: { total: 1, totalPages: 1, page: 1, limit: 10 } },
    }),
  );
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Tổng quan ca trực' })).toContainText(
    '/ 7 đội trực',
  );
  await page.getByRole('button', { name: 'Thử lại sự cố', exact: true }).click();
  await expect(page.getByRole('table', { name: 'Luồng sự cố điều hành' })).toContainText(
    'Phản ánh thực tế từ API',
  );
});

test('keeps overflow in the table on mobile and opens the full online map', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('table', { name: 'Luồng sự cố điều hành' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(
    await page
      .locator('.incident-feed [data-slot="table-container"]')
      .evaluate((element) => element.scrollWidth > element.clientWidth),
  ).toBe(true);
  await expect(page.getByTestId('operator-leaflet-map')).toBeVisible();
  await page.screenshot({ path: '../output/dashboard-live-mobile.png', fullPage: true });
  await page.getByRole('button', { name: 'Mở bản đồ đầy đủ', exact: true }).click();
  await expect(page).toHaveURL(/\/map$/);
  await expect(
    page.getByRole('region', { name: 'Bản đồ Leaflet điều hành', exact: true }),
  ).toBeVisible();
});

test('keeps header and sidebar fixed while scrolling the main content pane', async ({ page }) => {
  await expect(page.locator('.dashboard-body > .dashboard-shared-sidebar')).toBeVisible();
  for (const height of [1000, 600]) {
    await page.setViewportSize({ width: 1440, height });
    for (const position of [0, 250, 100000, 0]) {
      await page.evaluate((top) => {
        const scroller = document.querySelector('.dashboard-content');
        if (scroller) scroller.scrollTo({ top, behavior: 'instant' });
      }, position);
      await expect
        .poll(async () =>
          page.evaluate(() => {
            const header = document.querySelector('.safeops-header')!.getBoundingClientRect();
            const body = document.querySelector('.dashboard-body')!.getBoundingClientRect();
            const sidebar = document
              .querySelector('.dashboard-body > .dashboard-shared-sidebar')!
              .getBoundingClientRect();
            return Math.max(
              Math.abs(header.top),
              Math.abs(sidebar.top - Math.max(0, body.top)),
              Math.abs(sidebar.bottom - Math.min(innerHeight, body.bottom)),
            );
          }),
        )
        .toBeLessThanOrEqual(2);
    }
  }
});

test('uses the shared AppShell sidebar and navigates to /incidents when clicking Quản lý sự cố', async ({
  page,
}) => {
  await page.route('**/api/v1/incidents*', (route) =>
    route.fulfill({
      json: {
        data: [],
        meta: { total: 0, page: 1, limit: 20, totalPages: 1 },
      },
    }),
  );
  await page.route('**/api/v1/incident-types*', (route) => route.fulfill({ json: { data: [] } }));
  const nav = page.getByRole('navigation', { name: 'Điều hướng SafeOps' });
  await expect(nav.getByRole('link', { name: 'Tổng quan', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await nav.getByRole('link', { name: 'Quản lý sự cố', exact: true }).click();
  await expect(page).toHaveURL(/\/incidents$/);
});

test('header user avatar opens account dropdown for profile info and logout confirmation', async ({
  page,
}) => {
  await expect(
    page.locator('aside').getByRole('button', { name: 'Đăng xuất', exact: true }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Mở menu tài khoản', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.getByRole('menuitem', { name: 'Thông tin tài khoản' }).click();
  const profileDialog = page.getByRole('dialog');
  await expect(profileDialog.getByRole('heading', { name: 'Thông tin tài khoản' })).toBeVisible();
  await expect(profileDialog.getByText('ui@example.test')).toBeVisible();
  await profileDialog.getByRole('button', { name: 'Đóng', exact: true }).click();
  await expect(profileDialog).toHaveCount(0);

  await page.getByRole('button', { name: 'Mở menu tài khoản', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Đăng xuất' }).click();
  const confirmDialog = page.getByRole('dialog');
  await expect(confirmDialog.getByRole('heading', { name: 'Xác nhận đăng xuất' })).toBeVisible();
  await confirmDialog.getByRole('button', { name: 'Hủy', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test('dashboard KPI cards navigate to their corresponding screens and respect ADMIN alert restriction', async ({
  page,
}) => {
  await page.route('**/api/v1/alerts*', (route) =>
    route.fulfill({ json: { data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 0 } } }),
  );
  await page.route('**/api/v1/incident-types*', (route) => route.fulfill({ json: { data: [] } }));
  await page.route('**/api/v1/statistics/incidents-by-type*', (route) =>
    route.fulfill({ json: { data: [] } }),
  );
  await page.route('**/api/v1/statistics/incidents-timeline*', (route) =>
    route.fulfill({ json: { data: [] } }),
  );
  await page.route('**/api/v1/statistics/sla-breaches*', (route) =>
    route.fulfill({
      json: {
        data: {
          confirmBreachesCount: 0,
          dispatchBreachesCount: 0,
          totalBreachesCount: 0,
          breachRatePercent: 0,
          falseAlarmRatePercent: 0,
          recentBreaches: [],
        },
      },
    }),
  );

  const metrics = page.getByRole('region', { name: 'Tổng quan ca trực' });
  await expect(metrics.getByRole('link', { name: /SỰ CỐ ĐANG HOẠT ĐỘNG/ })).toHaveAttribute(
    'href',
    '/incidents',
  );
  await expect(metrics.getByRole('link', { name: /CẢNH BÁO CHỜ XỬ LÝ/ })).toHaveAttribute(
    'href',
    '/alerts',
  );
  await expect(metrics.getByRole('link', { name: /LỰC LƯỢNG SẴN SÀNG/ })).toHaveAttribute(
    'href',
    '/units',
  );
  await expect(metrics.getByRole('link', { name: /VI PHẠM SLA/ })).toHaveAttribute(
    'href',
    '/statistics',
  );

  await metrics.getByRole('link', { name: /CẢNH BÁO CHỜ XỬ LÝ/ }).click();
  await expect(page).toHaveURL(/\/alerts$/);

  await page.goto('/dashboard');
  await metrics.getByRole('link', { name: /LỰC LƯỢNG SẴN SÀNG/ }).click();
  await expect(page).toHaveURL(/\/units$/);

  await page.goto('/dashboard');
  await metrics.getByRole('link', { name: /VI PHẠM SLA/ }).click();
  await expect(page).toHaveURL(/\/statistics$/);

  await mockSession(page, 'ADMIN');
  await page.goto('/dashboard');
  await expect(metrics.getByRole('link', { name: /CẢNH BÁO CHỜ XỬ LÝ/ })).toHaveCount(0);
  await expect(metrics.getByRole('link', { name: /SỰ CỐ ĐANG HOẠT ĐỘNG/ })).toHaveAttribute(
    'href',
    '/incidents',
  );
});

import { expect, test, type Page } from '@playwright/test';
import { mockSession } from './helpers/auth';
import { getNotificationLink, getNotificationReportTargetId } from '../src/lib/notification-link';

const reportId = '01a29849-b076-7625-8f8b-42678c0b7e60';
const incidentId = '01a2984a-d479-7556-8891-35aac7b51749';
const report = {
  id: reportId,
  description: 'Khói tại tầng trệt\n\nKhói bốc lên từ tủ điện khu A.',
  status: 'CONFIRMED',
  priority: 'HIGH',
  latitude: 10.8046,
  longitude: 106.7165,
  receivedAt: '2026-12-21T01:00:00Z',
  handledAt: '2026-12-21T01:02:00Z',
  locationDescription: 'Tủ điện tầng trệt khu A',
  incidentType: { id: 'type', code: 'FIRE', name: 'Cháy nổ' },
  incidentId,
  dismissReason: null,
  attachments: [],
};
const incident = {
  id: incidentId,
  code: 'INC-20261221-0001',
  status: 'CLOSED',
  confirmedAt: '2026-12-21T01:02:00Z',
  resolvedAt: '2026-12-21T01:10:00Z',
  closedAt: '2026-12-21T01:15:00Z',
  resolutionNote: 'Đã ngắt nguồn điện, xử lý khói và kiểm tra an toàn khu vực.',
  cancelReason: null,
};

test('Reporter report UUID links are supported without accepting arbitrary routes or external links', () => {
  expect(getNotificationLink('/' + reportId, 'REPORTER')).toBe('/' + reportId);
  expect(getNotificationLink('/reports/' + reportId, 'REPORTER')).toBe('/reports/' + reportId);
  expect(getNotificationReportTargetId('/reports/' + reportId)).toBe(reportId);
  expect(getNotificationLink('/reports/' + reportId, 'ADMIN')).toBeNull();
  expect(getNotificationLink('/reports/not-a-report', 'REPORTER')).toBeNull();
  expect(getNotificationLink('/' + reportId, 'OPERATOR')).toBeNull();
  expect(getNotificationLink('/' + reportId, 'ADMIN')).toBeNull();
  for (const link of [
    '/unknown',
    '//evil.test/' + reportId,
    'https://evil.test',
    '/api/auth/me',
    '/login',
    '/%2f%2fevil.test',
    '/%252f%252fevil.test',
    '/bad\\route',
  ]) {
    expect(getNotificationLink(link, 'REPORTER'), link).toBeNull();
  }
});

async function setup(page: Page, isRead = false, legacy = false, legacyIncident = false) {
  await mockSession(page, 'REPORTER');
  let read = isRead;
  const writes: string[] = [];
  await page.route('**/api/v1/alerts/my-reports?*', (route) =>
    route.fulfill({
      json: { data: [report], meta: { page: 1, limit: 10, total: 1, totalPages: 1 } },
    }),
  );
  await page.route('**/api/v1/notifications/unread-count', (route) =>
    route.fulfill({ json: { data: { count: read ? 0 : 1 } } }),
  );
  await page.route('**/api/v1/notifications?*', (route) =>
    route.fulfill({
      json: {
        data: [
          {
            id: 'notification',
            title: 'Báo cáo đã được xử lý',
            body: null,
            link: (legacy ? '/reports/' : '/') + (legacyIncident ? incidentId : reportId),
            isRead: read,
            createdAt: '2026-12-21T01:15:00Z',
          },
        ],
        meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
      },
    }),
  );
  await page.route('**/api/v1/notifications/notification/read', (route) => {
    read = true;
    writes.push(route.request().method());
    return route.fulfill({ status: 200, json: { data: { isRead: true } } });
  });
  await page.route('**/api/v1/alerts/' + reportId, (route) =>
    route.fulfill({ json: { data: report } }),
  );
  await page.route('**/api/v1/incidents/' + incidentId, (route) =>
    route.fulfill({ json: { data: incident } }),
  );
  await page.route(/tile\.openstreetmap\.org\//, (route) => route.abort());
  return writes;
}

for (const isRead of [false, true]) {
  test(`Reporter notification keeps the normal sidebar and opens complete report details (${isRead ? 'already read' : 'unread'})`, async ({
    page,
  }) => {
    const writes = await setup(page, isRead, isRead, isRead);
    await page.goto('/notifications');
    const sidebar = page.locator('.reporter-sidebar').first();
    await expect(sidebar).toBeVisible();
    for (const name of [
      'Trang chủ',
      'Báo cáo sự cố mới',
      'Thông báo',
      'Bản đồ khu vực',
      'Cá nhân & tài khoản',
    ])
      await expect(sidebar.getByRole('link', { name, exact: true })).toBeVisible();
    await expect(sidebar.getByRole('link', { name: 'Thông báo', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    const notification = page.getByRole('button', { name: /Báo cáo đã được xử lý/ });
    await expect(notification).toContainText('Khói tại tầng trệt');
    await expect(notification).toContainText(reportId);
    await expect(notification).toContainText(report.locationDescription);
    await page.getByRole('button', { name: /Báo cáo đã được xử lý/ }).click();
    await expect(page).toHaveURL(new RegExp('/' + reportId + '$'));
    await expect(
      page.getByRole('heading', { name: 'Khói tại tầng trệt', exact: true }),
    ).toBeVisible();
    await expect(page.getByText('Khói bốc lên từ tủ điện khu A.', { exact: true })).toBeVisible();
    const resolution = page.getByRole('region', { name: 'Tiến độ và kết quả xử lý', exact: true });
    await expect(resolution).toContainText(incident.resolutionNote);
    await expect(resolution).toContainText('Đã đóng');
    expect(writes).toEqual(isRead ? [] : ['PATCH']);
  });
}

test('Reporter mobile drawer keeps navigation and notification links work from the bell', async ({
  page,
}) => {
  await setup(page, true, true, true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/notifications');
  await page.getByRole('button', { name: 'Mở điều hướng', exact: true }).click();
  const drawer = page.locator('.reporter-drawer-sidebar');
  await expect(drawer).toBeVisible();
  await drawer.getByRole('link', { name: 'Trang chủ', exact: true }).click();
  await expect(page).toHaveURL('/');
  await page.getByRole('button', { name: 'Thông báo (0)', exact: true }).click();
  await page
    .getByRole('menu')
    .getByRole('button', { name: /Báo cáo đã được xử lý/ })
    .click();
  await expect(page).toHaveURL(new RegExp('/' + reportId + '$'));
  await expect(page.getByText(incident.resolutionNote, { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true,
  );
});

test('Linked processing details show loading, scoped errors and retry without hiding the report', async ({
  page,
}) => {
  await setup(page, true);
  let fail = true,
    release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/v1/incidents/' + incidentId, async (route) => {
    await wait;
    return route.fulfill(
      fail ? { status: 403, json: { message: 'scope denied' } } : { json: { data: incident } },
    );
  });
  await page.goto('/' + reportId);
  await expect(page.getByText('Đang tải thông tin xử lý…', { exact: true })).toBeVisible();
  release();
  await expect(page.getByText('Thông tin xử lý chưa khả dụng.', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Khói tại tầng trệt', exact: true }),
  ).toBeVisible();
  fail = false;
  await page
    .getByRole('region', { name: 'Tiến độ và kết quả xử lý' })
    .getByRole('button', { name: 'Thử lại', exact: true })
    .click();
  await expect(page.getByText(incident.resolutionNote, { exact: true })).toBeVisible();
});

test('Historical incident links search later pages of owned reports', async ({ page }) => {
  await setup(page, true, true, true);
  const pages: number[] = [];
  await page.route('**/api/v1/alerts/my-reports?*', (route) => {
    const requested = Number(new URL(route.request().url()).searchParams.get('page'));
    pages.push(requested);
    return route.fulfill({
      json: {
        data: requested === 2 ? [report] : [],
        meta: { page: requested, limit: 100, total: 101, totalPages: 2 },
      },
    });
  });
  await page.goto('/notifications');
  const item = page.getByRole('button', { name: /Báo cáo đã được xử lý/ });
  await expect(item).toContainText(reportId);
  expect(pages).toEqual([1, 2]);
  await item.click();
  await expect(page).toHaveURL(new RegExp('/' + reportId + '$'));
});

test('Historical incident links offer a choice when several owned reports match', async ({
  page,
}) => {
  await setup(page, true, true, true);
  const other = {
    ...report,
    id: '01a29849-b076-7625-8f8b-42678c0b7e61',
    description: 'Khói ở hành lang',
  };
  await page.route('**/api/v1/alerts/my-reports?*', (route) =>
    route.fulfill({
      json: { data: [report, other], meta: { page: 1, limit: 100, total: 2, totalPages: 1 } },
    }),
  );
  await page.goto('/notifications');
  await page.getByRole('button', { name: /Báo cáo đã được xử lý/ }).click();
  const picker = page.getByRole('dialog', { name: 'Báo cáo liên quan' });
  await expect(picker).toBeVisible();
  await expect(picker.getByRole('button', { name: /Khói ở hành lang/ })).toBeVisible();
  await expect(page).toHaveURL('/notifications');
  await picker.getByRole('button', { name: /Khói tại tầng trệt/ }).click();
  await expect(page).toHaveURL(new RegExp('/' + reportId + '$'));
});

test('Historical incident links do not guess a report when no owned record matches', async ({
  page,
}) => {
  await setup(page, true, true, true);
  await page.route('**/api/v1/alerts/my-reports?*', (route) =>
    route.fulfill({ json: { data: [], meta: { page: 1, limit: 100, total: 0, totalPages: 0 } } }),
  );
  await page.goto('/notifications');
  const item = page.getByRole('button', { name: /Báo cáo đã được xử lý/ });
  await expect(item).toContainText('Không tìm thấy báo cáo tương ứng trong tài khoản.');
  await item.click();
  await expect(
    page.getByText('Không tìm thấy báo cáo tương ứng trong tài khoản của bạn.', { exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL('/notifications');
});

test('A failed historical report lookup can be retried by clicking the notification', async ({
  page,
}) => {
  await setup(page, true, true, true);
  let failed = true;
  await page.route('**/api/v1/alerts/my-reports?*', (route) =>
    route.fulfill(
      failed
        ? { status: 500, json: { message: 'temporarily unavailable' } }
        : { json: { data: [report], meta: { page: 1, limit: 100, total: 1, totalPages: 1 } } },
    ),
  );
  await page.goto('/notifications');
  const item = page.getByRole('button', { name: /Báo cáo đã được xử lý/ });
  await expect(item).toContainText('Chưa tải được tên báo cáo. Bấm để xem chi tiết.');
  failed = false;
  await item.click();
  await expect(page).toHaveURL(new RegExp('/' + reportId + '$'));
});

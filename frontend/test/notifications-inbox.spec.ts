import { expect, test, type Page } from '@playwright/test';
import { mockSession } from './helpers/auth';
import type { UserRole } from '../src/types/enums';

async function setup(page: Page, role: UserRole = 'ADMIN') {
  await mockSession(page, role);
  const items = [
    {
      id: 'n1',
      title: 'Cập nhật mới',
      body: 'Kiểm tra khu A',
      isRead: false,
      link: null,
      createdAt: '2026-12-21T18:00:00Z',
    },
    {
      id: 'n2',
      title: 'Cảnh báo cần xem',
      body: 'Kiểm tra khu B',
      isRead: false,
      link: null,
      createdAt: '2026-12-21T04:00:00Z',
    },
    {
      id: 'n3',
      title: 'Thông báo đã xem',
      body: 'Đã hoàn thành kiểm tra',
      isRead: true,
      link: null,
      createdAt: '2026-12-20T04:00:00Z',
    },
  ];
  let failure: string | null = null;
  const writes: string[] = [];
  const queries: string[] = [];
  await page.route('**/api/v1/notifications/unread-count', (route) =>
    route.fulfill({ json: { data: { count: items.filter((item) => !item.isRead).length } } }),
  );
  await page.route('**/api/v1/notifications?*', (route) => {
    const read = new URL(route.request().url()).searchParams.get('isRead');
    queries.push(read ?? 'all');
    const rows = items.filter((item) => read === null || item.isRead === (read === 'true'));
    return route.fulfill({
      json: {
        data: rows,
        meta: { page: 1, limit: 20, total: rows.length, totalPages: rows.length ? 1 : 0 },
      },
    });
  });
  await page.route('**/api/v1/notifications/*/read', (route) => {
    const id = new URL(route.request().url()).pathname.split('/').at(-2)!;
    writes.push(id);
    if (failure === id)
      return route.fulfill({ status: 500, json: { message: 'Temporary failure' } });
    items.find((item) => item.id === id)!.isRead = true;
    return route.fulfill({ json: { data: items.find((item) => item.id === id) } });
  });
  await page.route('**/api/v1/notifications/mark-all-read', (route) => {
    writes.push('all');
    items.forEach((item) => {
      item.isRead = true;
    });
    return route.fulfill({ json: { data: { updatedCount: 2 } } });
  });
  return {
    items,
    writes,
    queries,
    fail: (id: string | null) => {
      failure = id;
    },
  };
}

for (const role of ['ADMIN', 'COMMANDER', 'OPERATOR', 'RESPONDER', 'REPORTER'] as const) {
  test(`${role} has the shared inbox layout in light/dark on desktop/mobile`, async ({ page }) => {
    await setup(page, role);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    for (const theme of ['light', 'dark']) {
      await page.addInitScript((value) => localStorage.setItem('safeops-theme', value), theme);
      for (const width of [1440, 320]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto('/notifications');
        await expect(page.getByRole('heading', { name: 'Thông báo', exact: true })).toBeVisible();
        await expect(page.getByRole('navigation', { name: 'Thư mục thông báo' })).toBeVisible();
        await expect(page.getByRole('button', { name: /Cập nhật mới/ })).toBeVisible();
        await expect(
          page.getByRole('checkbox', { name: 'Chọn thông báo n1', exact: true }),
        ).toBeVisible();
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        ).toBe(true);
      }
    }
    expect(errors).toEqual([]);
  });
}

test('read filters use the scoped API and search/sort/date grouping apply to the current page', async ({
  page,
}) => {
  const state = await setup(page);
  await page.goto('/notifications');
  const inbox = page.getByRole('region', { name: 'Hộp thư thông báo', exact: true });
  await expect(inbox.getByRole('heading', { name: '22/12/2026', exact: true })).toBeVisible();
  await page.getByLabel('Nhóm thông báo', { exact: true }).selectOption('none');
  await page.getByLabel('Sắp xếp thông báo trên trang', { exact: true }).selectOption('oldest');
  await expect(inbox.locator('li button').first()).toContainText('Thông báo đã xem');
  await page.getByRole('textbox', { name: 'Tìm thông báo trên trang hiện tại' }).fill('khu B');
  await expect(inbox.getByRole('button', { name: /Cảnh báo cần xem/ })).toBeVisible();
  await expect(inbox.getByRole('button', { name: /Cập nhật mới/ })).toHaveCount(0);
  await page
    .getByRole('textbox', { name: 'Tìm thông báo trên trang hiện tại' })
    .fill('không có kết quả');
  await expect(inbox.getByText('Không tìm thấy thông báo phù hợp')).toBeVisible();
  await page.getByRole('button', { name: 'Xóa tìm kiếm', exact: true }).click();
  await page.getByRole('button', { name: 'Đã đọc', exact: true }).click();
  await expect(inbox.getByRole('button', { name: /Thông báo đã xem/ })).toBeVisible();
  await expect(inbox.getByRole('button', { name: /Cập nhật mới/ })).toHaveCount(0);
  expect(state.queries).toContain('true');
  await page.getByRole('button', { name: 'Chưa đọc', exact: true }).click();
  await expect(inbox.getByRole('button', { name: /Cảnh báo cần xem/ })).toBeVisible();
  expect(state.queries).toContain('false');
});

test('selection marks only selected unread items and keeps partial failures retryable', async ({
  page,
}) => {
  const state = await setup(page);
  state.fail('n2');
  await page.goto('/notifications');
  await page.getByRole('checkbox', { name: 'Chọn tất cả thông báo chưa đọc trên trang' }).check();
  await page.getByRole('button', { name: 'Đánh dấu đã chọn', exact: true }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Không thể đánh dấu đã đọc.' }),
  ).toBeVisible();
  expect(state.writes.toSorted()).toEqual(['n1', 'n2']);
  await expect(
    page.getByRole('checkbox', { name: 'Chọn thông báo n1', exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole('checkbox', { name: 'Chọn thông báo n2', exact: true }),
  ).toBeChecked();
  state.fail(null);
  await page.getByRole('button', { name: 'Đánh dấu đã chọn', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Đánh dấu đã chọn', exact: true })).toBeDisabled();
  expect(state.writes).toEqual(['n1', 'n2', 'n2']);
  await expect(page.getByRole('button', { name: 'Thông báo (0)', exact: true })).toBeVisible();
});

test('search limits selection to visible records and all-read uses the existing endpoint', async ({
  page,
}) => {
  const state = await setup(page);
  await page.goto('/notifications');
  await page.getByRole('textbox', { name: 'Tìm thông báo trên trang hiện tại' }).fill('khu A');
  await page.getByRole('checkbox', { name: 'Chọn tất cả thông báo chưa đọc trên trang' }).check();
  await page.getByRole('button', { name: 'Đánh dấu đã chọn', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Đánh dấu đã chọn', exact: true })).toBeDisabled();
  expect(state.writes).toEqual(['n1']);
  await page.getByRole('button', { name: 'Đánh dấu tất cả đã đọc', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Thông báo (0)', exact: true })).toBeVisible();
  expect(state.writes).toEqual(['n1', 'all']);
});

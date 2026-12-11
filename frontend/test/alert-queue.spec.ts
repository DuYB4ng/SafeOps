import { expect, test } from '@playwright/test';
import { mockSession } from './helpers/auth';

const first = {
  id: 'alert-first',
  description: 'Khói tại kho B',
  source: 'AUTOMATED',
  status: 'NEW',
  incidentType: null,
  priority: 'CRITICAL',
  locationDescription: 'Kho B',
  receivedAt: '2026-12-11T11:00:00Z',
  handledAt: null,
};

test('operator opens the queue, pages results, and filters by status', async ({ page }) => {
  await mockSession(page, 'OPERATOR');
  await page.route('**/alerts?*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    const pageNumber = Number(params.get('page'));
    const isNew = params.get('status') === 'NEW';
    return route.fulfill({
      json: {
        data: isNew
          ? [pageNumber === 1 ? first : { ...first, description: 'Cảnh báo trang hai' }]
          : [],
        meta: { page: pageNumber, limit: 20, total: isNew ? 21 : 0, totalPages: isNew ? 2 : 0 },
      },
    });
  });
  await page.goto('/alerts');
  await expect(page.getByRole('heading', { name: 'Hàng đợi cảnh báo' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Khói tại kho B/ })).toContainText('Khẩn cấp');
  await page.getByRole('button', { name: 'Trang sau' }).click();
  await expect(page.getByText('Cảnh báo trang hai', { exact: true })).toBeVisible();
  await page.getByLabel('Trạng thái').selectOption('CONFIRMED');
  await expect(page.getByText('Không có cảnh báo ở trang này.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Trang trước' })).toHaveCount(0);
});

test('commander sees an error and can retry against the server', async ({ page }) => {
  await mockSession(page, 'COMMANDER');
  let available = false;
  await page.route('**/alerts?*', (route) =>
    route.fulfill(
      available
        ? { json: { data: [first], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } } }
        : { status: 503, json: { error: 'SERVICE_UNAVAILABLE' } },
    ),
  );
  await page.goto('/alerts');
  await expect(page.getByText('Không tải được hàng đợi cảnh báo.')).toBeVisible();
  available = true;
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await expect(page.getByText(first.description)).toBeVisible();
});

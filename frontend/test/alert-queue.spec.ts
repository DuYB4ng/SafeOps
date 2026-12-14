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

test('shows similar alerts and incidents without modifying them', async ({ page }) => {
  await mockSession(page, 'OPERATOR');
  await page.route('**/alerts?*', (route) =>
    route.fulfill({
      json: { data: [first], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } },
    }),
  );
  await page.route('**/alerts/alert-first/check-duplicate', (route) =>
    route.fulfill({
      json: {
        data: {
          alerts: [{ id: 'nearby', description: 'Khói phía cổng', distanceMeters: 40 }],
          incidents: [
            {
              id: 'incident-1',
              code: 'INC-20261213-0001',
              title: 'Cháy nhà kho',
              distanceMeters: 12,
            },
          ],
        },
      },
    }),
  );
  await page.goto('/alerts');
  await page.getByRole('button', { name: 'Kiểm tra trùng' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Khói phía cổng')).toBeVisible();
  await expect(dialog.getByRole('link', { name: /Cháy nhà kho/ })).toHaveAttribute(
    'href',
    '/incidents/incident-1',
  );
});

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

test('shows only the actions returned by the API and refreshes the queue after dismissal', async ({
  page,
}) => {
  await mockSession(page, 'OPERATOR');
  let dismissed = false;
  await page.route('**/alerts?*', (route) =>
    route.fulfill({
      json: {
        data: dismissed ? [] : [{ ...first, allowedActions: ['DISMISS'] }],
        meta: { page: 1, limit: 20, total: dismissed ? 0 : 1, totalPages: dismissed ? 0 : 1 },
      },
    }),
  );
  await page.route('**/alerts/alert-first/dismiss', async (route) => {
    expect(route.request().method()).toBe('POST');
    expect(route.request().postDataJSON()).toEqual({ reason: 'Cảnh báo nhầm' });
    dismissed = true;
    await route.fulfill({ json: { data: { status: 'DISMISSED' } } });
  });
  await page.goto('/alerts');
  const row = page.getByRole('row', { name: /Khói tại kho B/ });
  await expect(row.getByRole('button', { name: 'Xác nhận' })).toHaveCount(0);
  await expect(row.getByRole('button', { name: 'Gộp' })).toHaveCount(0);
  await row.getByRole('button', { name: 'Loại bỏ' }).click();
  const dialog = page.getByRole('dialog');
  const submit = dialog.getByRole('button', { name: 'Loại bỏ' });
  await expect(submit).toBeDisabled();
  await dialog.getByLabel('Lý do thực hiện (bắt buộc)').fill('  Cảnh báo nhầm  ');
  await submit.click();
  await expect(page.getByText('Đã loại bỏ cảnh báo.')).toBeVisible();
  await expect(row).toHaveCount(0);
});

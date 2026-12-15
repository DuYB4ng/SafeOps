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
  latitude: 10.8046,
  longitude: 106.7165,
  receivedAt: '2026-12-11T11:00:00Z',
  handledAt: null,
};

test('operator reviews the report before explicitly confirming an incident', async ({ page }) => {
  await mockSession(page, 'OPERATOR');
  await page.route('**/alerts/alert-first', (route) =>
    route.fulfill({ json: { data: { ...first, attachments: [] } } }),
  );
  await page.route('**/alerts?*', (route) =>
    route.fulfill({
      json: {
        data: [{ ...first, allowedActions: ['CONFIRM'] }],
        meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
      },
    }),
  );
  await page.route('**/incident-types*', (route) =>
    route.fulfill({
      json: { data: [{ id: 'fire', code: 'FIRE', name: 'Cháy nổ', isActive: true }] },
    }),
  );
  const writes: unknown[] = [];
  await page.route('**/alerts/alert-first/confirm', async (route) => {
    writes.push(route.request().postDataJSON());
    await route.fulfill({ json: { data: { status: 'CONFIRMED', incidentId: 'incident' } } });
  });
  await page.goto('/alerts');
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Xác nhận cảnh báo' });
  const review = dialog.getByRole('region', { name: 'Thông tin báo cáo' });
  await expect(review).toContainText('Khói tại kho B');
  await expect(review).toContainText('Kho B');
  await expect(review).toContainText('Tự động');
  await expect(review).toContainText('11/12/2026');
  expect(writes).toEqual([]);
  await dialog.getByLabel('Tiêu đề sự cố').fill('Cháy kho B');
  await dialog.getByRole('combobox', { name: /^Loại sự cố/ }).selectOption('fire');
  await dialog.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  await expect
    .poll(() => writes)
    .toEqual([{ title: 'Cháy kho B', incidentTypeId: 'fire', priority: 'CRITICAL' }]);
});

test('operator pins the incident location and can restore the report position before confirming', async ({
  page,
}) => {
  await mockSession(page, 'OPERATOR');
  await page.route('**/alerts?*', (route) =>
    route.fulfill({
      json: {
        data: [{ ...first, allowedActions: ['CONFIRM'] }],
        meta: { total: 1, totalPages: 1 },
      },
    }),
  );
  await page.route('**/alerts/alert-first', (route) =>
    route.fulfill({ json: { data: { ...first, attachments: [] } } }),
  );
  await page.route('**/incident-types*', (route) =>
    route.fulfill({
      json: { data: [{ id: 'fire', code: 'FIRE', name: 'Cháy nổ', isActive: true }] },
    }),
  );
  const writes: Record<string, unknown>[] = [];
  await page.route('**/alerts/alert-first/confirm', async (route) => {
    writes.push(route.request().postDataJSON());
    await route.fulfill({ json: { data: { status: 'CONFIRMED', incidentId: 'incident' } } });
  });
  await page.goto('/alerts');
  for (const restore of [false, true]) {
    await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Xác nhận cảnh báo', exact: true });
    const section = dialog.getByRole('region', { name: 'Vị trí xác nhận sự cố' });
    const map = section.locator('.leaflet-container');
    await expect(map).toBeVisible();
    await expect(map.locator('.safeops-picker-pin')).toHaveCount(1);
    await expect(
      section.getByText('Đang dùng vị trí gốc của báo cáo.', { exact: true }),
    ).toBeVisible();
    await map.click({ position: { x: 100, y: 180 } });
    await expect(
      section.getByText('Đã điều chỉnh ghim. Vị trí này sẽ được dùng khi xác nhận sự cố.', {
        exact: true,
      }),
    ).toBeVisible();
    if (restore) {
      await section.getByRole('button', { name: 'Dùng lại vị trí báo cáo', exact: true }).click();
      await expect(
        section.getByText('Đang dùng vị trí gốc của báo cáo.', { exact: true }),
      ).toBeVisible();
    }
    await dialog.getByLabel('Tiêu đề sự cố').fill('Cháy kho B');
    await dialog.getByRole('combobox', { name: /^Loại sự cố/ }).selectOption('fire');
    if (!restore) await page.screenshot({ path: '../output/alert-confirm-map.png' });
    await dialog.getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await expect(dialog).toHaveCount(0);
  }
  expect(writes).toHaveLength(2);
  expect(writes[0]).toMatchObject({
    title: 'Cháy kho B',
    incidentTypeId: 'fire',
    priority: 'CRITICAL',
    latitude: expect.any(Number),
    longitude: expect.any(Number),
  });
  expect(writes[0].latitude).not.toBe(first.latitude);
  expect(writes[0].longitude).not.toBe(first.longitude);
  expect(writes[1]).toEqual({ title: 'Cháy kho B', incidentTypeId: 'fire', priority: 'CRITICAL' });
});

test('operator reads private Reporter photos in a wide responsive review and can enlarge them', async ({
  page,
}) => {
  await mockSession(page, 'OPERATOR');
  const photoId = '0193b515-7a00-7000-8000-000000000102';
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jB1kAAAAASUVORK5CYII=',
    'base64',
  );
  const alert = { ...first, source: 'REPORTER', allowedActions: ['CONFIRM'] };
  await page.route('**/alerts?*', (route) =>
    route.fulfill({ json: { data: [alert], meta: { total: 1, totalPages: 1 } } }),
  );
  await page.route('**/incident-types*', (route) => route.fulfill({ json: { data: [] } }));
  await page.route('**/alerts/alert-first', (route) =>
    route.fulfill({
      json: {
        data: {
          ...alert,
          attachments: [
            {
              id: photoId,
              originalName: 'reporter-evidence.png',
              mimeType: 'image/png',
              fileSize: png.length,
            },
          ],
        },
      },
    }),
  );
  await page.route(`**/uploads/${photoId}`, (route) => {
    expect(route.request().headers().authorization).toBe('Bearer ui-test-access');
    return route.fulfill({ contentType: 'image/png', body: png });
  });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('/alerts');
    await expect(page.getByRole('button', { name: 'Xác nhận', exact: true })).toBeVisible();
    await page.screenshot({ path: `../output/alert-queue-${width}.png`, fullPage: true });
    await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
    const review = page.getByRole('dialog', { name: 'Xác nhận cảnh báo', exact: true });
    await expect(
      review.getByRole('img', { name: 'reporter-evidence.png', exact: true }),
    ).toBeVisible();
    await expect(review.getByLabel('Kinh độ')).toHaveCount(0);
    await expect(review.getByLabel('Vĩ độ')).toHaveCount(0);
    const box = await review.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(width - 30);
    if (width === 1440) expect(box!.width).toBeGreaterThan(1000);
    expect(await review.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
      true,
    );
    await page.screenshot({ path: `../output/alert-review-${width}.png` });
    await review.getByLabel('Tiêu đề sự cố').fill('Tiêu đề Operator đã kiểm tra');
    await review
      .getByRole('button', { name: 'Phóng to ảnh reporter-evidence.png', exact: true })
      .click();
    await expect(
      page.getByRole('dialog', { name: 'reporter-evidence.png', exact: true }).getByRole('img'),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(review).toBeVisible();
    await expect(review.getByLabel('Tiêu đề sự cố')).toHaveValue('Tiêu đề Operator đã kiểm tra');
    await expect(
      review.getByRole('button', { name: 'Phóng to ảnh reporter-evidence.png', exact: true }),
    ).toBeFocused();
    await page.keyboard.press('Escape');
  }
});

test('shows image loading errors with retry instead of claiming no evidence exists', async ({
  page,
}) => {
  await mockSession(page, 'OPERATOR');
  const photoId = '0193b515-7a00-7000-8000-000000000102';
  await page.route('**/alerts?*', (route) =>
    route.fulfill({
      json: {
        data: [{ ...first, allowedActions: ['CONFIRM'] }],
        meta: { total: 1, totalPages: 1 },
      },
    }),
  );
  await page.route('**/incident-types*', (route) => route.fulfill({ json: { data: [] } }));
  let ready = false;
  await page.route('**/alerts/alert-first', (route) =>
    route.fulfill(
      ready
        ? {
            json: {
              data: { ...first, attachments: [{ id: photoId, originalName: 'unavailable.png' }] },
            },
          }
        : { status: 503, json: { message: 'Unavailable' } },
    ),
  );
  await page.route(`**/uploads/${photoId}`, (route) =>
    route.fulfill({ status: 503, json: { message: 'Image unavailable' } }),
  );
  await page.goto('/alerts');
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  await expect(
    page.getByText('Chưa tải được chi tiết và ảnh báo cáo.', { exact: true }),
  ).toBeVisible();
  ready = true;
  await page.getByRole('button', { name: 'Thử lại chi tiết', exact: true }).click();
  await expect(page.getByText('Không tải được ảnh minh chứng.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Thử lại ảnh', exact: true })).toBeVisible();
  await expect(page.getByText('Báo cáo không có ảnh đính kèm.', { exact: true })).toHaveCount(0);
});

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

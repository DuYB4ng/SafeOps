import { expect, test } from '@playwright/test';
import { mockSession } from './helpers/auth';

test.beforeEach(async ({ page }) => {
  await mockSession(page, 'OPERATOR');
  await page.route('**/*.tile.openstreetmap.org/**', (route) =>
    route.fulfill({
      contentType: 'image/png',
      body: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
        'base64',
      ),
    }),
  );
});

test('fixtures are opt-in and anonymous sessions cannot open the preview', async ({ page }) => {
  await page.route('**/api/v1/alerts**', (route) =>
    route.fulfill({
      json: { success: true, data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 1 } },
    }),
  );
  await page.goto('/alerts');
  await expect(page.getByRole('heading', { name: 'Hàng đợi cảnh báo', exact: true })).toBeVisible();
  await expect(page.getByText('Không có cảnh báo ở trang này.', { exact: true })).toBeVisible();
  await expect(page.locator('.operator-workspace')).toHaveCount(0);
  await expect(page.getByText('CB-4092', { exact: true })).toHaveCount(0);
  await page.goto('/alerts?preview=1');
  await expect(page).toHaveURL('/alerts?preview=1');
  await expect(page.getByRole('heading', { name: 'Tiếp nhận & Xác minh cảnh báo' })).toBeVisible();
  await page.route('**/api/auth/**', (route) =>
    route.fulfill({ status: 401, json: { error: 'UNAUTHORIZED' } }),
  );
  await page.reload();
  await expect(page).toHaveURL(/\/login\?next=/);
});

test('alert filters and selection update the verification panel; dismiss needs a reason', async ({
  page,
}) => {
  let businessWrites = 0;
  page.on('request', (request) => {
    if (request.url().includes('/api/v1/') && request.method() !== 'GET') businessWrites++;
  });
  await page.goto('/alerts?preview=1');
  await page.getByRole('button', { name: /Gợi ý trùng \(1\)/ }).click();
  await expect(page.locator('.op-alert-card')).toHaveCount(1);
  await page.getByRole('button', { name: 'Tất cả (4)', exact: true }).click();
  await page.getByRole('combobox', { name: 'Lọc theo nguồn tin', exact: true }).click();
  await page.getByRole('option', { name: 'App Cư dân', exact: true }).click();
  await expect(page.locator('.op-alert-card')).toHaveCount(2);
  await page.locator('.op-alert-card').last().click();
  await expect(page.getByRole('region', { name: 'Xác minh cảnh báo' })).toContainText('CB-4086');
  await page.getByRole('button', { name: 'Loại bỏ', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Xác nhận bản xem thử' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Vui lòng nhập lý do');
  await dialog.getByLabel('Lý do thực hiện (bắt buộc)').fill('Đã xác minh không có sự cố.');
  await dialog.getByRole('button', { name: 'Xác nhận bản xem thử' }).click();
  await expect(dialog).toHaveCount(0);
  expect(businessWrites).toBe(0);
});

test('manual form validates map position and classification before confirmation', async ({
  page,
}) => {
  await page.goto('/alerts/new?preview=1');
  await page.getByLabel('Tóm tắt sự việc *', { exact: true }).fill('Có mùi khét ở hành lang');
  await page.getByLabel('Diễn biến chi tiết *').fill('Người gọi phát hiện khói nhẹ tại tủ điện.');
  await page.getByLabel('Tòa nhà / Khu vực *').fill('Tòa B');
  await page.getByRole('button', { name: 'Lưu & xác nhận', exact: true }).click();
  await expect(page.locator('.op-content').getByRole('alert')).toContainText(
    'Vui lòng chọn vị trí',
  );
  await page.locator('.leaflet-container').click({ position: { x: 100, y: 150 } });
  await page.getByRole('button', { name: 'Lưu & xác nhận', exact: true }).click();
  await expect(page.locator('.op-content').getByRole('alert')).toContainText(
    'Vui lòng chọn loại sự cố',
  );
  await page.getByRole('combobox', { name: 'Loại sự cố', exact: true }).click();
  await page.getByRole('option', { name: 'Hỏa hoạn', exact: true }).click();
  await page.getByRole('combobox', { name: 'Mức độ ưu tiên', exact: true }).click();
  await page.getByRole('option', { name: 'HIGH', exact: true }).click();
  await page.getByRole('button', { name: 'Lưu & xác nhận', exact: true }).click();
  await expect(
    page.getByText('Nội dung hợp lệ trong bản xem thử.', { exact: false }),
  ).toBeVisible();
});

test('incident list supports empty search, filters and actual pagination', async ({ page }) => {
  await page.goto('/incidents?preview=1');
  await page.getByRole('combobox', { name: 'Số dòng mỗi trang' }).click();
  await page.getByRole('option', { name: '3', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(3);
  await page.getByRole('button', { name: 'Trang sau', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(2);
  await page.getByRole('textbox', { name: 'Tìm sự cố', exact: true }).fill('KHONG TIM THAY');
  await expect(page.getByText('Không có kết quả phù hợp với bộ lọc.')).toBeVisible();
  await page.getByRole('textbox', { name: 'Tìm sự cố', exact: true }).fill('chap dien');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByRole('link', { name: /Xem hồ sơ/ }).click();
  await expect(page).toHaveURL('/incidents/demo-8924?preview=1');
});

test('detail shows contextual actions and multi-unit dispatch without a priority override', async ({
  page,
}) => {
  await page.goto('/incidents/demo-8924?preview=1');
  await expect(page.getByRole('button', { name: 'Đóng sự cố', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Điều phối lực lượng', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Phù hợp nhất', { exact: true })).toBeVisible();
  await expect(dialog.getByRole('checkbox')).toHaveCount(6);
  await expect(dialog.getByRole('radio')).toHaveCount(0);
  await expect(dialog.getByRole('checkbox', { checked: false }).first()).toBeDisabled();
  await dialog.getByLabel('Chỉ dẫn hiện trường (tùy chọn):').fill('Tiếp cận từ thang bộ B2.');
  await dialog.getByRole('button', { name: 'Xác nhận & Điều phối ngay' }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: 'Thu hồi lệnh', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Chỉ thu hồi lệnh đang chọn');
  await page.keyboard.press('Escape');
  await page.goto('/incidents/demo-8918?preview=1');
  await page.getByRole('button', { name: 'Đóng sự cố', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Xác nhận đóng sự cố' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Vui lòng nhập kết quả');
});

test('units selection respects busy status and filters to an empty state', async ({ page }) => {
  await page.goto('/units?preview=1');
  await page.locator('.op-unit-card').filter({ hasText: 'Đội PCCC Nội khu 01' }).click();
  await expect(page.getByRole('button', { name: 'Đổi ca trực', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'OFFLINE (1)', exact: true }).click();
  await expect(page.locator('.op-unit-card')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Đổi ca trực', exact: true })).toBeEnabled();
  await page.getByRole('textbox', { name: 'Tìm lực lượng' }).fill('does-not-exist');
  await expect(page.getByText('Không có đơn vị phù hợp.')).toBeVisible();
});

test('notifications paginate and mark read locally', async ({ page }) => {
  await page.goto('/alerts?preview=1');
  await expect(
    page.getByRole('navigation').getByRole('link', { name: 'Thông báo', exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole('banner')
    .getByRole('button', { name: /Thông báo \(0\)/ })
    .click();
  await expect(page).toHaveURL('/notifications?preview=1');
  await expect(page.locator('.op-notification')).toHaveCount(3);
  await page.getByRole('button', { name: 'Trang sau', exact: true }).click();
  await expect(page.locator('.op-notification')).toHaveCount(1);
  await page.getByRole('button', { name: 'Đánh dấu tất cả đã đọc', exact: true }).click();
  await page.getByRole('button', { name: 'Chưa đọc (0)', exact: true }).click();
  await expect(page.getByText('Bạn đã đọc tất cả thông báo minh họa.')).toBeVisible();
});

test('map selection and filters synchronize markers with the list', async ({ page }) => {
  await page.goto('/map?preview=1');
  await expect(
    page.getByRole('region', { name: 'Bản đồ sự cố và lực lượng minh họa' }),
  ).toBeVisible();
  await page.locator('.op-map-list button').filter({ hasText: 'Rò rỉ đường ống' }).click();
  await expect(page.getByRole('link', { name: 'Xem hồ sơ đầy đủ' })).toHaveAttribute(
    'href',
    '/incidents/demo-8921?preview=1',
  );
  await page.getByRole('combobox', { name: 'Ưu tiên bản đồ', exact: true }).click();
  await page.getByRole('option', { name: 'LOW', exact: true }).click();
  await expect(page.getByText('Không có sự cố phù hợp trên bản đồ.')).toBeVisible();
  await expect(page.locator('.op-map-marker')).toHaveCount(0);
});

test('the removed statistics page returns not found and is absent from navigation', async ({
  page,
}) => {
  await page.goto('/alerts?preview=1');
  await expect(page.getByRole('link', { name: /Thống kê & SLA/ })).toHaveCount(0);
  await page.goto('/statistics?preview=1');
  await expect(
    page.getByRole('heading', { name: 'Không tìm thấy nội dung yêu cầu' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Xem giao diện với dữ liệu minh họa' }),
  ).toHaveCount(0);
});

for (const width of [320, 768, 1440]) {
  test(`all Operator screens fit ${width}px without page overflow or runtime errors`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setViewportSize({ width, height: 1000 });
    for (const path of [
      '/alerts',
      '/alerts/new',
      '/incidents',
      '/incidents/new',
      '/incidents/demo-8924',
      '/units',
      '/map',
      '/notifications',
    ]) {
      await page.goto(`${path}?preview=1`);
      await expect(page.locator('h1')).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        path,
      ).toBe(true);
    }
    expect(errors).toEqual([]);
    if (width === 320) {
      await page.getByRole('button', { name: 'Mở điều hướng', exact: true }).click();
      await page.getByRole('link', { name: /Hàng đợi cảnh báo/ }).click();
      await expect(page).toHaveURL('/alerts?preview=1');
    }
    await page.goto('/alerts?preview=1');
    await expect(
      page.getByRole('heading', { name: 'Tiếp nhận & Xác minh cảnh báo' }),
    ).toBeVisible();
    await page.screenshot({ path: `test-results/operator-alerts-${width}.png`, fullPage: true });
  });
}

test('non-Operator roles never see the internal preview dataset or contact details', async ({
  page,
}) => {
  await page.route('**/api/v1/incidents/**', (route) =>
    route.fulfill({
      status: 403,
      json: {
        success: false,
        statusCode: 403,
        error: 'FORBIDDEN_SCOPE',
        message: 'Không có quyền truy cập hồ sơ kiểm thử.',
      },
    }),
  );
  for (const role of ['REPORTER', 'RESPONDER', 'COMMANDER', 'ADMIN'] as const) {
    await mockSession(page, role);
    await page.goto('/incidents/demo-8924?preview=1');
    await expect(
      page.getByRole('alert').filter({ hasText: 'Không có quyền truy cập hồ sơ kiểm thử.' }),
    ).toBeVisible();
    await expect(page.locator('.operator-workspace')).toHaveCount(0);
    await expect(page.getByText('Người báo cáo minh họa', { exact: true })).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Điều phối lực lượng', exact: true }),
    ).toHaveCount(0);
  }
});

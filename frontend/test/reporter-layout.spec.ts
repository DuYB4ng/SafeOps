import { expect, test } from '@playwright/test';
import { mockSession } from './helpers/auth';

test.beforeEach(async ({ page }) => {
  await mockSession(page, 'REPORTER');
});

test('desktop sidebar expands to 256px and collapses to a 72px rail with tooltips', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  const sidebar = page.locator('.reporter-desktop-sidebar .reporter-sidebar');
  await expect(page.getByRole('button', { name: 'Thu gọn thanh điều hướng' })).toBeVisible();
  expect((await sidebar.boundingBox())!.width).toBe(256);
  await page.getByRole('button', { name: 'Thu gọn thanh điều hướng' }).click();
  expect((await sidebar.boundingBox())!.width).toBe(72);
  await expect(page.locator('.reporter-viewport')).toHaveCSS('margin-left', '72px');
  const create = sidebar.getByRole('link', { name: 'Báo cáo sự cố mới', exact: true });
  await create.hover();
  await expect(page.getByRole('tooltip')).toContainText('Báo cáo sự cố mới');
  await create.click();
  await expect(page).toHaveURL(/\/new$/);
  expect((await sidebar.boundingBox())!.width).toBe(72);
  await page.getByRole('button', { name: 'Mở rộng thanh điều hướng' }).click();
  expect((await sidebar.boundingBox())!.width).toBe(256);
  await expect(
    sidebar.getByRole('link', { name: 'Báo cáo sự cố mới', exact: true }),
  ).toHaveAttribute('aria-current', 'page');
});

test('tablet and mobile use a drawer with keyboard dismissal and navigation', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Mở rộng thanh điều hướng' })).toBeVisible();
  expect(
    (await page.locator('.reporter-desktop-sidebar .reporter-sidebar').boundingBox())!.width,
  ).toBe(72);
  for (const width of [1023, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(page.locator('.reporter-desktop-sidebar')).toBeHidden();
    await expect(page.locator('.reporter-viewport')).toHaveCSS('margin-left', '0px');
    const menu = page.locator('.reporter-header .dashboard-menu-button');
    await menu.click();
    const drawer = page.getByRole('dialog', { name: 'Điều hướng cư dân' });
    await expect(drawer).toBeVisible();
    await expect.poll(async () => (await drawer.boundingBox())?.x).toBe(0);
    const drawerBounds = (await drawer.boundingBox())!;
    expect(drawerBounds.x).toBeGreaterThanOrEqual(0);
    expect(drawerBounds.y).toBeGreaterThanOrEqual(0);
    expect(drawerBounds.width).toBe(256);
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(menu).toBeFocused();
    await menu.click();
    await drawer.getByRole('link', { name: 'Báo cáo sự cố mới', exact: true }).click();
    await expect(page).toHaveURL(/\/new$/);
    await expect(drawer).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await menu.click();
    await expect(drawer).toBeVisible();
    await page.mouse.click(width - 8, 200);
    await expect(drawer).toBeHidden();
    await page.goto('/');
  }
  await page.getByRole('button', { name: 'Mở điều hướng', exact: true }).click();
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.getByRole('dialog', { name: 'Điều hướng cư dân' })).toBeHidden();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('dialog', { name: 'Điều hướng cư dân' })).toBeHidden();
});

test('grid and list views preserve filters and pagination with API report data', async ({
  page,
}) => {
  await page.route('**/api/v1/incident-types', (route) => route.fulfill({ json: { data: [] } }));
  const requests: URL[] = [];
  await page.route('**/api/v1/alerts/my-reports?*', (route) => {
    const url = new URL(route.request().url());
    requests.push(url);
    const filtered = url.searchParams.get('q') === 'khoi boc';
    const currentPage = Number(url.searchParams.get('page'));
    const data = Array.from({ length: filtered ? 1 : 3 }, (_, index) => ({
      id: `report-${currentPage}-${index}`,
      description: filtered
        ? 'Khói bốc lên từ tủ điện'
        : `Báo cáo API trang ${currentPage} mục ${index + 1}`,
      status: 'NEW',
      priority: null,
      incidentType: null,
      locationDescription: 'Sảnh chính',
      receivedAt: '2026-12-14T03:00:00.000Z',
      attachments: [],
    }));
    return route.fulfill({
      json: {
        data,
        meta: {
          page: currentPage,
          limit: 10,
          total: filtered ? 1 : 13,
          totalPages: filtered ? 1 : 2,
        },
      },
    });
  });
  await page.goto('/');
  await expect(page.locator('.reporter-live-card')).toHaveCount(3);
  await expect(page.locator('.reporter-live-card').first()).toContainText('Chờ xác minh');
  await page
    .getByRole('navigation', { name: 'Phân trang báo cáo' })
    .getByRole('button', { name: 'Sau', exact: true })
    .click();
  await expect(
    page.getByRole('link', { name: 'Báo cáo API trang 2 mục 1', exact: true }),
  ).toBeVisible();
  const reportLinks = page.locator('.reporter-live-card h3 a');
  const ids = await reportLinks.allTextContents();
  await page.getByRole('button', { name: 'Dạng danh sách', exact: true }).click();
  await expect(page.locator('.reporter-card-grid')).toHaveAttribute('data-view', 'list');
  expect(await reportLinks.allTextContents()).toEqual(ids);
  await page.getByLabel('Tìm báo cáo của tôi').fill('khoi boc');
  await expect(page.locator('.reporter-live-card')).toHaveCount(1);
  await expect(
    page.getByRole('link', { name: 'Khói bốc lên từ tủ điện', exact: true }),
  ).toBeVisible();
  expect(requests.at(-1)?.searchParams.get('page')).toBe('1');
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `list at ${width}px`,
    ).toBe(true);
  }
  await page.getByRole('button', { name: 'Dạng lưới', exact: true }).click();
  await expect(page.getByLabel('Tìm báo cáo của tôi')).toHaveValue('khoi boc');
  await expect(page.locator('.reporter-live-card')).toHaveCount(1);
});

test('sample hotline is removed and the real workflow help remains available', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('a[href="tel:1900113114"]')).toHaveCount(0);
  await expect(page.locator('.reporter-hotline-card')).toHaveCount(0);
  await page.getByRole('button', { name: 'Thu gọn thanh điều hướng' }).click();
  await expect(
    page.getByRole('button', { name: 'Thông tin trực ban Ban Quản lý', exact: true }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Trợ giúp & hướng dẫn', exact: true }).click();
  const help = page.getByRole('dialog', { name: 'Hướng dẫn gửi phản ánh', exact: true });
  await expect(help).toContainText('Quy trình');
  await expect(help).not.toContainText('bản xem thử');
});

import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { mockSession } from './helpers/auth';

test.beforeEach(async ({ page }) => {
  await mockSession(page, 'OPERATOR');
  await page.goto('/dashboard');
});

test('fills the visible sidebar area while scrolling without covering the footer', async ({
  page,
}) => {
  await expect(page.locator('.dashboard-body > .dashboard-shared-sidebar')).toBeVisible();
  for (const height of [1000, 600]) {
    await page.setViewportSize({ width: 1440, height });
    for (const position of [0, 250, 100000, 0]) {
      await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), position);
      await expect
        .poll(async () =>
          page.evaluate(() => {
            const body = document.querySelector('.dashboard-body')!.getBoundingClientRect();
            const sidebar = document
              .querySelector('.dashboard-body > .dashboard-shared-sidebar')!
              .getBoundingClientRect();
            return Math.max(
              Math.abs(sidebar.top - Math.max(0, body.top)),
              Math.abs(sidebar.bottom - Math.min(innerHeight, body.bottom)),
            );
          }),
        )
        .toBeLessThanOrEqual(2);
    }
  }
});

test('filters and searches incidents, exports the selected results and resets empty results', async ({
  page,
}) => {
  const table = page.getByRole('table', { name: 'Luồng sự cố điều hành' });
  await expect(table.locator('tbody tr')).toHaveCount(4);
  await page.keyboard.press('Control+k');
  const search = page.getByRole('textbox', { name: 'Tìm sự cố, vị trí, đơn vị' });
  await expect(search).toBeFocused();
  await search.fill('B4');
  await expect(table.locator('tbody tr')).toHaveCount(1);
  await expect(table).toContainText('INC-1023');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Xuất báo cáo' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('safeops-su-co-mau.csv');
  const csv = await readFile((await download.path())!, 'utf8');
  expect(csv).toContain('INC-1023');
  expect(csv).not.toContain('INC-1024');
  await page.getByRole('combobox', { name: 'Lọc mức độ sự cố' }).click();
  await page.getByRole('option', { name: 'MEDIUM', exact: true }).click();
  await expect(table).toContainText('Không tìm thấy sự cố phù hợp.');
  await page
    .getByRole('button', { name: 'Xuất báo cáo' })
    .isDisabled()
    .then((disabled) => expect(disabled).toBe(true));
  await page.getByRole('button', { name: 'Xóa bộ lọc' }).click();
  await expect(table.locator('tbody tr')).toHaveCount(4);
  await expect(search).toHaveValue('');
});

test('dispatches a selected preview row and returns keyboard focus to its trigger', async ({
  page,
}) => {
  const trigger = page.getByRole('button', { name: 'Điều phối INC-1023' });
  await trigger.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('#INC-1023');
  await expect(dialog.getByRole('radio', { name: 'HIGH', exact: true })).toBeChecked();
  await dialog.getByText('LOW', { exact: true }).click();
  await dialog.getByRole('button', { name: 'Xác nhận & Điều phối ngay' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(page.locator('[data-sonner-toast]')).toContainText('INC-1023 · LOW');
  await expect(page.getByRole('button', { name: 'Điều phối INC-1021' })).toHaveCount(0);
});

test('shows incident details from a map pin and toggles independent map layers', async ({
  page,
}) => {
  const map = page.getByRole('region', { name: 'Bản đồ điều hành trực tuyến' });
  await map.getByRole('button', { name: 'Lực lượng', exact: true }).click();
  await expect(map.getByRole('button', { name: 'Alpha 1', exact: true })).toHaveCount(0);
  await expect(map.getByRole('button', { name: 'Drone 02', exact: true })).toBeVisible();
  await map.getByRole('button', { name: 'Lực lượng', exact: true }).click();
  await map.getByRole('button', { name: 'Alpha 1', exact: true }).click();
  await expect(map.getByRole('status')).toContainText('Nguyễn Văn A');
  await map.getByRole('button', { name: 'Đặt lại sơ đồ' }).click();
  await expect(map.getByRole('status')).toHaveCount(0);
  await map.getByRole('button', { name: 'Xem sự cố INC-1024 trên sơ đồ' }).click();
  await expect(page.getByRole('dialog')).toContainText('Cảnh báo xâm nhập trái phép');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('requires a cancellation reason for the selected incident preview', async ({ page }) => {
  await page.getByRole('button', { name: 'Điều phối INC-1023' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Hủy / Báo cáo giả' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('#INC-1023');
  await dialog.getByRole('button', { name: 'Xác nhận hủy (mẫu)' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Vui lòng nhập lý do.');
  await dialog.getByLabel('Lý do bắt buộc').fill('Cảnh báo trùng lặp.');
  await dialog.getByRole('button', { name: 'Xác nhận hủy (mẫu)' }).click();
  await expect(dialog).toHaveCount(0);
});

test('keeps mobile overflow inside the table and navigates to the operator map', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const scroller = page.locator('.incident-feed [data-slot="table-container"]');
  expect(await scroller.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(
    true,
  );
  await page.getByRole('button', { name: 'Mở điều hướng' }).click();
  await expect(page.getByRole('navigation', { name: 'Điều hướng SafeOps' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('navigation', { name: 'Điều hướng SafeOps' })).toBeHidden();
  await page.getByRole('button', { name: 'Mở điều hướng' }).click();
  await page.getByRole('link', { name: 'Bản đồ trực tuyến', exact: true }).click();
  await expect(page).toHaveURL(/\/map$/);
  await expect(page.getByRole('navigation', { name: 'Điều hướng SafeOps' })).toBeHidden();
  await expect(page.getByRole('region', { name: 'Bản đồ Leaflet điều hành' })).toBeVisible();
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

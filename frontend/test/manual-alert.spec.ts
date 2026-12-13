import { expect, test } from '@playwright/test';
import { mockSession } from './helpers/auth';

test('commander can submit and confirm a manual alert in one request', async ({ page }) => {
  await mockSession(page, 'COMMANDER');
  await page.route('**/incident-types', (route) =>
    route.fulfill({
      json: { data: [{ id: 'fire', name: 'Cháy' }] },
    }),
  );
  await page.route('**/alerts/manual', async (route) => {
    expect(route.request().method()).toBe('POST');
    expect(JSON.parse(route.request().postData() ?? '{}')).toMatchObject({
      title: 'Cháy kho',
      description: 'Khói trong kho',
      latitude: 0,
      longitude: 106.66,
      priority: 'HIGH',
      incidentTypeId: 'fire',
      confirmImmediately: true,
    });
    await route.fulfill({
      status: 201,
      json: {
        data: {
          alertId: 'alert',
          incidentId: 'incident',
          incidentCode: 'INC-20261213-0001',
          status: 'CONFIRMED',
        },
      },
    });
  });
  await page.goto('/alerts/new');
  await page.getByLabel('Mô tả', { exact: true }).fill('Khói trong kho');
  await page.getByLabel('Vĩ độ').fill('0');
  await page.getByLabel('Kinh độ').fill('106.66');
  await page.getByLabel('Loại sự cố').selectOption('fire');
  await page.getByLabel('Mức ưu tiên').selectOption('HIGH');
  await page.getByLabel('Tiêu đề sự cố khi xác nhận ngay').fill('Cháy kho');
  await page.getByRole('button', { name: 'Lưu và xác nhận ngay' }).click();
  await expect(page.getByRole('link', { name: /INC-20261213-0001/ })).toHaveAttribute(
    'href',
    '/incidents/incident',
  );
});

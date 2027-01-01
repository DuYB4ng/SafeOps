import { expect, test } from '@playwright/test';
import { mockSession } from './helpers/auth';
import {
  changePrioritySchema,
  closeIncidentSchema,
  createIncidentSchema,
  editIncidentSchema,
} from '../src/features/incidents/schemas';
import { createApiClient } from '../src/services/api-client';

const TYPE_UUID = '019b0b25-0000-7000-8000-000000000010';

test('createIncidentSchema & editIncidentSchema validate coordinates, 7 decimals, UUID, and NUL bytes', () => {
  const validCreate = createIncidentSchema.safeParse({
    title: 'Khói tại hầm để xe B2',
    description: 'Khói đen bốc lên gần cột C4',
    incidentTypeId: TYPE_UUID,
    priority: 'HIGH',
    latitude: 10.7625123,
    longitude: 106.6600456,
    locationDescription: 'Hầm B2, Tòa A',
  });
  expect(validCreate.success).toBe(true);

  const tooManyDecimals = createIncidentSchema.safeParse({
    title: 'Khói tại hầm B2',
    description: '',
    incidentTypeId: TYPE_UUID,
    priority: 'HIGH',
    latitude: 10.12345678,
    longitude: 106.66,
    locationDescription: '',
  });
  expect(tooManyDecimals.success).toBe(false);

  const outOfRangeLat = createIncidentSchema.safeParse({
    title: 'Khói tại hầm B2',
    description: '',
    incidentTypeId: TYPE_UUID,
    priority: 'HIGH',
    latitude: 95,
    longitude: 106.66,
    locationDescription: '',
  });
  expect(outOfRangeLat.success).toBe(false);

  const nulInTitle = editIncidentSchema.safeParse({
    title: 'Sự cố\u0000',
    description: '',
    incidentTypeId: TYPE_UUID,
    latitude: 10.76,
    longitude: 106.66,
    locationDescription: '',
  });
  expect(nulInTitle.success).toBe(false);
});

test('changePrioritySchema and closeIncidentSchema enforce mandatory reason and resolutionNote', () => {
  expect(changePrioritySchema.safeParse({ priority: 'CRITICAL', reason: '  ' }).success).toBe(
    false,
  );
  expect(
    changePrioritySchema.safeParse({
      priority: 'CRITICAL',
      reason: 'Đám cháy lan sang khu vực kho chứa vật liệu',
    }).success,
  ).toBe(true);

  expect(closeIncidentSchema.safeParse({ resolutionNote: 'ok' }).success).toBe(false);
  expect(
    closeIncidentSchema.safeParse({
      resolutionNote: 'Đội PCCC đã dập tắt hoàn toàn và bàn giao hiện trường an toàn.',
    }).success,
  ).toBe(true);
});

test('apiClient handles E4 optimistic locking 409 CONCURRENT_MODIFICATION error envelope', async () => {
  const client = createApiClient({
    baseUrl: '/api/v1',
    fetcher: async () =>
      Response.json(
        {
          success: false,
          statusCode: 409,
          error: 'CONCURRENT_MODIFICATION',
          message: 'Dữ liệu đã thay đổi. Vui lòng tải lại và thử lại.',
          requestId: 'req-e4-409',
          timestamp: '2026-12-13T00:00:00.000Z',
          path: '/api/v1/incidents/019b0b25-0000-7000-8000-000000000002',
        },
        { status: 409 },
      ),
  });

  await expect(
    client.request('/incidents/019b0b25-0000-7000-8000-000000000002', {
      method: 'PATCH',
      auth: false,
    }),
  ).rejects.toMatchObject({
    statusCode: 409,
    code: 'CONCURRENT_MODIFICATION',
  });
});

test('incidents list type badges hug medium labels and enable horizontal marquee for overflowing labels', async ({
  page,
}) => {
  await mockSession(page, 'OPERATOR');
  await page.route('**/api/v1/incident-types*', (route) => route.fulfill({ json: { data: [] } }));
  await page.route('**/api/v1/incidents?*', (route) =>
    route.fulfill({
      json: {
        data: [
          {
            id: 'inc-short-type',
            code: 'INC-20261226-0010',
            title: 'Cháy tủ điện',
            status: 'CONFIRMED',
            priority: 'HIGH',
            latitude: 10.7625,
            longitude: 106.66,
            locationDescription: 'Tầng 1',
            createdAt: '2026-12-26T05:00:00.000Z',
            activeDispatchesCount: 0,
            dispatchSlaBreachedAt: null,
            incidentType: { id: 't1', code: 'FIRE', name: 'Cháy nổ (PCCC)' },
          },
          {
            id: 'inc-long-type',
            code: 'INC-20261226-0011',
            title: 'Rò rỉ hệ thống cấp thoát nước',
            status: 'CONFIRMED',
            priority: 'MEDIUM',
            latitude: 10.7625,
            longitude: 106.66,
            locationDescription: 'Hầm B2',
            createdAt: '2026-12-26T05:05:00.000Z',
            activeDispatchesCount: 1,
            dispatchSlaBreachedAt: null,
            incidentType: {
              id: 't2',
              code: 'INFRA',
              name: 'Sự cố kỹ thuật điện nước hạ tầng khu vực tầng hầm B2',
            },
          },
        ],
        meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
      },
    }),
  );

  await page.goto('/incidents');

  // Medium label fits naturally without fixed 100px clipping or marquee overflow
  const mediumBadge = page.locator('[data-slot="badge"]', { hasText: 'Cháy nổ (PCCC)' });
  await expect(mediumBadge).toBeVisible();
  const mediumViewport = mediumBadge.locator('[data-slot="marquee-viewport"]');
  await expect(mediumViewport).not.toHaveAttribute('data-overflow', 'true');
  const mediumBox = await mediumBadge.boundingBox();
  expect(mediumBox!.width).toBeGreaterThan(100);

  // Very long label caps at max-width and activates horizontal marquee with exact negative distance
  const longBadge = page.locator('[data-slot="badge"]', {
    hasText: 'Sự cố kỹ thuật điện nước hạ tầng khu vực tầng hầm B2',
  });
  await expect(longBadge).toBeVisible();
  const longViewport = longBadge.locator('[data-slot="marquee-viewport"]');
  await expect(longViewport).toHaveAttribute('data-overflow', 'true');
  const marqueeDistance = await longBadge
    .locator('[data-slot="marquee-text"]')
    .evaluate((el) => (el as HTMLElement).style.getPropertyValue('--marquee-distance'));
  expect(marqueeDistance).toMatch(/^-\d+px$/);
});

import { expect, test } from '@playwright/test';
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

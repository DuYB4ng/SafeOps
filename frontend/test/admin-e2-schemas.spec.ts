import { expect, test } from '@playwright/test';
import { createApiClient } from '../src/services/api-client';
import { createUserSchema, editUserSchema } from '../src/features/users/schemas';
import { incidentTypeSchema } from '../src/features/incident-types/schemas';

test('requestPaginated extracts both data array and pagination meta from Backend envelope', async () => {
  const client = createApiClient({
    baseUrl: '/api/v1',
    fetcher: async () =>
      Response.json({
        success: true,
        statusCode: 200,
        data: [{ id: 'u-1', email: 'admin@safeops.local' }],
        meta: { total: 11, page: 1, limit: 20, totalPages: 1 },
        timestamp: '2026-12-07T00:00:00.000Z',
        requestId: 'req-e2-1',
      }),
  });

  const result = await client.requestPaginated<{ id: string; email: string }>('/users', {
    auth: false,
  });
  expect(result.data).toEqual([{ id: 'u-1', email: 'admin@safeops.local' }]);
  expect(result.meta).toEqual({ total: 11, page: 1, limit: 20, totalPages: 1 });
});

test('createUserSchema & editUserSchema enforce unitId for RESPONDER and 72-byte bcrypt limit', () => {
  const missingUnit = createUserSchema.safeParse({
    email: 'responder@safeops.local',
    password: 'Password@123',
    fullName: 'Đội viên A',
    phone: '',
    role: 'RESPONDER',
    unitId: '',
  });
  expect(missingUnit.success).toBe(false);

  const validResponder = createUserSchema.safeParse({
    email: 'responder@safeops.local',
    password: 'Password@123',
    fullName: 'Đội viên A',
    phone: '0901234567',
    role: 'RESPONDER',
    unitId: '550e8400-e29b-41d4-a716-446655440000',
  });
  expect(validResponder.success).toBe(true);

  const validOperator = editUserSchema.safeParse({
    fullName: 'Trực ban B',
    phone: '',
    role: 'OPERATOR',
    unitId: '',
  });
  expect(validOperator.success).toBe(true);

  // 25 chữ tiếng Việt có dấu (> 72 UTF-8 bytes) phải bị chặn
  const tooManyUtf8Bytes = createUserSchema.safeParse({
    email: 'op@safeops.local',
    password: 'ă'.repeat(40),
    fullName: 'Operator',
    phone: '',
    role: 'OPERATOR',
    unitId: '',
  });
  expect(tooManyUtf8Bytes.success).toBe(false);
});

test('incidentTypeSchema validates uppercase code, rejects NUL bytes, and preserves suggestedUnitTypes order', () => {
  const valid = incidentTypeSchema.safeParse({
    code: 'FIRE_RESPONSE',
    name: 'Cháy nổ (PCCC)',
    description: 'Ưu tiên PCCC trước, Bảo vệ hỗ trợ phong tỏa',
    displayOrder: 1,
    suggestedUnitTypes: ['FIRE_FIGHTING', 'SECURITY', 'MEDICAL'],
  });
  expect(valid.success).toBe(true);
  if (valid.success) {
    expect(valid.data.suggestedUnitTypes).toEqual(['FIRE_FIGHTING', 'SECURITY', 'MEDICAL']);
  }

  const nulInName = incidentTypeSchema.safeParse({
    code: 'SECURITY',
    name: 'An ninh\u0000',
    description: '',
    displayOrder: 0,
    suggestedUnitTypes: [],
  });
  expect(nulInName.success).toBe(false);

  const lowercaseCode = incidentTypeSchema.safeParse({
    code: 'fire-response',
    name: 'Cháy nổ',
    description: '',
    displayOrder: 0,
    suggestedUnitTypes: [],
  });
  expect(lowercaseCode.success).toBe(false);
});

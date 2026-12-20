import { expect, test, type Page } from '@playwright/test';
import { mockSession } from './helpers/auth';

const unitId = '019b0b25-0000-7000-8000-000000000001';
const incidentId = '019b0b25-0000-7000-8000-000000000002';
const unit = {
  id: unitId,
  name: 'Tổ bảo vệ E5',
  type: 'SECURITY',
  status: 'OFFLINE',
  area: 'Khu A',
  contactInfo: 'Bộ đàm 01',
  latitude: 10.76,
  longitude: 106.66,
  version: 1,
  createdAt: '2026-12-12T17:00:00Z',
  updatedAt: '2026-12-12T17:00:00Z',
  allowedActions: ['UPDATE', 'UPDATE_LOCATION', 'SET_AVAILABLE'],
};
const incident = {
  id: incidentId,
  code: 'INC-E5',
  title: 'Sự cố kiểm thử E5',
  status: 'CONFIRMED',
  priority: 'HIGH',
  latitude: 10.76,
  longitude: 106.66,
  locationDescription: 'Khu A',
  incidentType: { id: 'type-e5', code: 'SECURITY', name: 'An ninh' },
  version: 1,
  createdAt: '2026-12-12T17:00:00Z',
  description: 'Mô tả sự cố',
  allowedActions: ['DISPATCH', 'CANCEL'],
};
const envelope = (data: unknown) => ({ success: true, data });

async function mockUnits(
  page: Page,
  options: {
    actions?: string[];
    create?: boolean;
    fail?: boolean;
    empty?: boolean;
    coordinates?: { latitude: number | null; longitude: number | null };
  } = {},
) {
  let record = {
    ...unit,
    ...options.coordinates,
    allowedActions: options.actions ?? unit.allowedActions,
  };
  const writes: { method: string; path: string; body: Record<string, unknown> }[] = [];
  const state = { fail: options.fail ?? false };
  await page.route('**/api/v1/units**', async (route) => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    if (state.fail)
      return route.fulfill({
        status: 503,
        json: { code: 'SERVICE_UNAVAILABLE', message: 'Không tải được lực lượng.' },
      });
    if (method === 'GET') {
      if (url.pathname.endsWith('/suggestions'))
        return route.fulfill({
          json: envelope({
            incidentId,
            data: [
              {
                ...record,
                status: 'AVAILABLE',
                recommended: true,
                groupLabel: 'Phù hợp nhất',
                distanceMeters: 250,
              },
              {
                ...record,
                id: 'other',
                name: 'Tổ y tế E5',
                status: 'AVAILABLE',
                recommended: false,
                groupLabel: 'Đơn vị sẵn sàng khác',
                distanceMeters: null,
              },
            ],
          }),
        });
      if (url.pathname.endsWith(`/${unitId}`) || url.pathname.endsWith('/ui-unit'))
        return route.fulfill({
          json: envelope({
            ...record,
            members: [{ id: 'member', fullName: 'Nhân sự E5', isActive: true }],
          }),
        });
      return route.fulfill({
        json: {
          ...envelope(options.empty ? [] : [record]),
          meta: {
            total: options.empty ? 0 : 1,
            page: 1,
            limit: 20,
            totalPages: options.empty ? 0 : 1,
            allowedActions: options.create === false ? [] : ['CREATE'],
          },
        },
      });
    }
    const body = route.request().postDataJSON() as Record<string, unknown>;
    writes.push({ method, path: url.pathname, body });
    if (url.pathname.endsWith('/status'))
      record = {
        ...record,
        status: String(body.status),
        version: record.version + 1,
        allowedActions: ['UPDATE', 'UPDATE_LOCATION', 'SET_OFFLINE'],
      };
    return route.fulfill({ status: method === 'POST' ? 201 : 200, json: envelope(record) });
  });
  await page.route('**/api/v1/incidents**', async (route) => {
    const url = new URL(route.request().url());
    return route.fulfill({
      json: url.pathname.endsWith(`/${incidentId}`)
        ? envelope(incident)
        : { ...envelope([incident]), meta: { total: 1, page: 1, limit: 100, totalPages: 1 } },
    });
  });
  return { writes, state };
}

test('lists real API data and creates/edits without sending status or location through metadata PATCH', async ({
  page,
}) => {
  await mockSession(page, 'OPERATOR');
  const { writes } = await mockUnits(page);
  await page.goto('/units');
  await expect(page.getByRole('heading', { name: 'Danh bạ lực lượng' })).toBeVisible();
  await expect(page.getByRole('heading', { name: unit.name, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Thêm lực lượng', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Tên lực lượng').fill('Đội mới E5');
  await page.getByRole('dialog').getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(writes[0].body).toMatchObject({
    name: 'Đội mới E5',
    type: 'SECURITY',
    latitude: null,
    longitude: null,
  });
  expect(writes[0].body).not.toHaveProperty('status');
  await page.getByRole('button', { name: 'Chỉnh sửa', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Tên lực lượng').fill('Đổi tên E5');
  await page.getByRole('dialog').getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(writes[1].body).toMatchObject({ name: 'Đổi tên E5', version: 1 });
  expect(writes[1].body).not.toHaveProperty('latitude');
});
test('ADMIN can edit metadata with incomplete legacy coordinates without changing location', async ({
  page,
}) => {
  await mockSession(page, 'ADMIN');
  const { writes } = await mockUnits(page, {
    actions: ['UPDATE'],
    coordinates: { latitude: null, longitude: 106.66 },
  });
  await page.goto('/units');
  await page.getByRole('button', { name: 'Chỉnh sửa', exact: true }).click();
  await expect(page.getByRole('dialog').getByLabel('Vĩ độ')).toHaveCount(0);
  await page.getByRole('dialog').getByLabel('Tên lực lượng').fill('Tên mới cho đội legacy');
  await page.getByRole('dialog').getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(writes).toHaveLength(1);
  expect(writes[0].body).toMatchObject({ name: 'Tên mới cho đội legacy', version: 1 });
  expect(writes[0].body).not.toHaveProperty('latitude');
  expect(writes[0].body).not.toHaveProperty('longitude');
});

test('create and location forms still reject an incomplete coordinate pair', async ({ page }) => {
  await mockSession(page, 'OPERATOR');
  const { writes } = await mockUnits(page);
  await page.goto('/units');
  await page.getByRole('button', { name: 'Thêm lực lượng', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Tên lực lượng').fill('Đội chưa đủ tọa độ');
  await page.getByRole('dialog').getByLabel('Vĩ độ').fill('10');
  await page.getByRole('dialog').getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveText(
    'Nhập đủ cặp tọa độ hợp lệ hoặc để trống cả hai.',
  );
  await page.getByRole('dialog').getByRole('button', { name: 'Hủy', exact: true }).click();
  await page.getByRole('button', { name: 'Vị trí', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Kinh độ').fill('');
  await page.getByRole('dialog').getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveText(
    'Nhập đủ cặp tọa độ hợp lệ hoặc để trống cả hai.',
  );
  expect(writes).toEqual([]);
});

test('uses backend actions, updates shift/location and shows personnel', async ({ page }) => {
  await mockSession(page, 'OPERATOR');
  const { writes } = await mockUnits(page);
  await page.goto('/units');
  await page.getByRole('button', { name: 'Vào ca', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Kết thúc ca', exact: true })).toBeVisible();
  expect(writes[0].body).toEqual({ status: 'AVAILABLE', version: 1 });
  await page.getByRole('button', { name: 'Vị trí', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Vĩ độ').fill('0');
  await page.getByRole('dialog').getByLabel('Kinh độ').fill('0');
  await page.getByRole('dialog').getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(writes[1].body).toEqual({ latitude: 0, longitude: 0, version: 2 });
  await page.getByRole('button', { name: `Xem nhân sự · ${unit.name}` }).click();
  await expect(page.getByText('Nhân sự E5', { exact: true })).toBeVisible();
});
test('hides mutation buttons when backend returns no actions and handles empty/error/retry', async ({
  page,
}) => {
  await mockSession(page, 'COMMANDER');
  const { state } = await mockUnits(page, { actions: [], create: false, fail: true });
  await page.goto('/units');
  await expect(
    page.getByRole('alert').filter({ hasText: 'Không tải được lực lượng.' }).first(),
  ).toBeVisible();
  state.fail = false;
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await expect(page.getByRole('heading', { name: unit.name, exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Chỉnh sửa', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Thêm lực lượng', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Vào ca', exact: true })).toHaveCount(0);
});
test('shows an actionable empty directory and responsive filters', async ({ page }) => {
  await mockSession(page, 'OPERATOR');
  await mockUnits(page, { empty: true });
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto('/units');
  await expect(page.getByText('Không có lực lượng phù hợp.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Thêm lực lượng', exact: true })).toBeVisible();
  await page.getByLabel('Tìm lực lượng', { exact: true }).fill('PCCC');
  await page.getByLabel('Lọc chuyên môn', { exact: true }).selectOption('FIRE_FIGHTING');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
test('RESPONDER controls only the assigned unit from my-tasks and cannot read the directory', async ({
  page,
}) => {
  await mockSession(page, 'RESPONDER');
  await mockUnits(page, { actions: ['SET_AVAILABLE', 'UPDATE_LOCATION'] });
  await page.goto('/my-tasks');
  await expect(page.getByRole('heading', { name: `Đơn vị của tôi · ${unit.name}` })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Vào ca', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Chỉnh sửa', exact: true })).toHaveCount(0);
  await page.goto('/units');
  await expect(
    page.getByRole('heading', { name: 'Bạn không có quyền truy cập trang này' }),
  ).toBeVisible();
});
test('shows grouped API suggestions from Incident detail without dispatching or inventing distances', async ({
  page,
}) => {
  await mockSession(page, 'OPERATOR');
  const { writes } = await mockUnits(page);
  await page.goto(`/incidents/${incidentId}`);
  await page.getByRole('button', { name: 'Gợi ý lực lượng', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Phù hợp nhất', { exact: true })).toBeVisible();
  await expect(dialog.getByText('Đơn vị sẵn sàng khác', { exact: true })).toBeVisible();
  await expect(dialog.getByText('250 m', { exact: true })).toBeVisible();
  await expect(dialog.getByText('Tổ y tế E5 · Chưa có vị trí', { exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Xác nhận & Điều phối ngay' })).toHaveCount(0);
  expect(writes).toEqual([]);
});
test('incident dispatch posts one unit and instruction, then reloads the incident', async ({
  page,
}) => {
  await mockSession(page, 'OPERATOR');
  await mockUnits(page);
  const writes: unknown[] = [];
  let detailReads = 0;
  await page.route(`**/api/v1/incidents/${incidentId}`, async (route) => {
    detailReads++;
    await route.fulfill({
      json: envelope({
        ...incident,
        status: writes.length ? 'DISPATCHED' : 'CONFIRMED',
        dispatches: writes.length
          ? [
              {
                id: 'dispatch-new',
                status: 'ASSIGNED',
                assignedAt: incident.createdAt,
                unit: { id: unitId, name: unit.name, type: unit.type },
              },
            ]
          : [],
      }),
    });
  });
  await page.route('**/api/v1/dispatches', async (route) => {
    writes.push(route.request().postDataJSON());
    await route.fulfill({
      status: 201,
      json: envelope({
        id: 'dispatch-new',
        incidentId,
        unitId,
        status: 'ASSIGNED',
        assignedAt: incident.createdAt,
      }),
    });
  });
  await page.goto(`/incidents/${incidentId}`);
  await page.getByRole('button', { name: 'Điều phối lực lượng', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Điều phối lực lượng', exact: true });
  await dialog.getByRole('radio', { name: /Tổ bảo vệ E5/ }).click();
  await dialog.getByLabel('Chỉ dẫn hiện trường (tùy chọn):').fill('  Tiếp cận cổng B  ');
  expect(writes).toEqual([]);
  await dialog.getByRole('button', { name: 'Xác nhận & Điều phối ngay' }).click();
  await expect(dialog).toHaveCount(0);
  expect(writes).toEqual([{ incidentId, unitId, instruction: 'Tiếp cận cổng B' }]);
  expect(detailReads).toBeGreaterThan(1);
  await expect(page.getByText('Lệnh điều phối lực lượng (1)')).toBeVisible();
});

for (const code of ['UNIT_NOT_AVAILABLE', 'INCIDENT_NOT_DISPATCHABLE']) {
  test(`incident dispatch keeps the dialog open after ${code}`, async ({ page }) => {
    await mockSession(page, 'OPERATOR');
    await mockUnits(page);
    await page.route('**/api/v1/dispatches', (route) =>
      route.fulfill({
        status: 409,
        json: { error: code, message: code },
      }),
    );
    await page.goto(`/incidents/${incidentId}`);
    await page.getByRole('button', { name: 'Điều phối lực lượng', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Điều phối lực lượng', exact: true });
    await dialog.getByRole('radio', { name: /Tổ bảo vệ E5/ }).click();
    await dialog.getByRole('button', { name: 'Xác nhận & Điều phối ngay' }).click();
    await expect(dialog.getByRole('alert')).toContainText(
      code === 'UNIT_NOT_AVAILABLE' ? 'Hãy chọn lực lượng khác' : 'Hãy tải lại thông tin',
    );
    await expect(dialog).toBeVisible();
  });
}

test('commander cancels an active dispatch with a mandatory reason on incident detail', async ({
  page,
}) => {
  await mockSession(page, 'COMMANDER');
  await mockUnits(page);
  let cancelled = false;
  const cancelPayloads: unknown[] = [];
  await page.route(`**/api/v1/incidents/${incidentId}`, (route) =>
    route.fulfill({
      json: envelope({
        ...incident,
        status: cancelled ? 'CONFIRMED' : 'DISPATCHED',
        dispatches: [
          {
            id: 'dispatch-active-1',
            status: cancelled ? 'CANCELLED' : 'ASSIGNED',
            assignedAt: incident.createdAt,
            unit: { id: unitId, name: unit.name, type: unit.type },
          },
        ],
      }),
    }),
  );
  await page.route('**/api/v1/dispatches/dispatch-active-1/cancel', (route) => {
    cancelPayloads.push(route.request().postDataJSON());
    cancelled = true;
    return route.fulfill({
      json: envelope({
        id: 'dispatch-active-1',
        incidentId,
        unitId,
        status: 'CANCELLED',
        assignedAt: incident.createdAt,
        instruction: null,
      }),
    });
  });

  await page.goto(`/incidents/${incidentId}`);
  await page.getByRole('button', { name: 'Thu hồi', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/Thu hồi lệnh điều phối/)).toBeVisible();
  await dialog.getByLabel('Lý do thu hồi lệnh (BR-02) *').fill('Điều chuyển sang ca nguy cấp hơn');
  await dialog.getByRole('button', { name: 'Xác nhận thu hồi', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(cancelPayloads).toEqual([{ reason: 'Điều chuyển sang ca nguy cấp hơn' }]);
  await expect(page.getByText('Đã thu hồi', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Thu hồi', exact: true })).toHaveCount(0);
});

test('map uses real API incidents and units, opens suggestions, and supports real dispatch', async ({
  page,
}) => {
  await mockSession(page, 'OPERATOR');
  await mockUnits(page);
  const dispatches: unknown[] = [];
  await page.route('**/api/v1/dispatches', (route) => {
    dispatches.push(route.request().postDataJSON());
    return route.fulfill({
      status: 201,
      json: envelope({
        id: 'dispatch-map-1',
        incidentId,
        unitId,
        status: 'ASSIGNED',
        assignedAt: incident.createdAt,
      }),
    });
  });
  await page.goto('/map');
  await page.getByRole('button', { name: 'Định vị INC-E5', exact: true }).click();
  const summary = page.getByRole('region', { name: 'Tóm tắt INC-E5', exact: true });
  await summary.getByRole('button', { name: 'Gợi ý lực lượng', exact: true }).click();
  await expect(page.getByRole('dialog').getByText('250 m', { exact: true })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Đóng', exact: true }).click();

  await summary.getByRole('button', { name: 'Điều phối lực lượng', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Điều phối lực lượng', exact: true });
  await dialog.getByRole('radio', { name: /Tổ bảo vệ E5/ }).click();
  await dialog.getByLabel('Chỉ dẫn hiện trường (tùy chọn):').fill('Đi cổng chính');
  await dialog.getByRole('button', { name: 'Xác nhận & Điều phối ngay' }).click();
  await expect(dialog).toHaveCount(0);
  expect(dispatches).toEqual([{ incidentId, unitId, instruction: 'Đi cổng chính' }]);
});

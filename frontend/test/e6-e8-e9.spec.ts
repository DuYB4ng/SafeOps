import { expect, test } from '@playwright/test';
import { mockSession } from './helpers/auth';

test('responder follows backend actions and submits evidence with the completion', async ({
  page,
}) => {
  await mockSession(page, 'RESPONDER');
  await page.setViewportSize({ width: 390, height: 844 });
  const task = {
    id: 'task-1',
    incidentId: 'incident-1',
    unitId: 'ui-unit',
    assignedAt: '2026-12-13T08:00:00.000Z',
    instruction: 'Đi vào cổng số 2',
    incident: { code: 'INC-1', title: 'Khói ở kho hàng', priority: 'HIGH' },
  };
  const workflow = [
    ['ASSIGNED', ['ACCEPT', 'DECLINE']],
    ['ACCEPTED', ['EN_ROUTE']],
    ['EN_ROUTE', ['ON_SCENE']],
    ['ON_SCENE', ['DONE']],
    ['DONE', []],
  ] as const;
  let step = 0;
  const pngBytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j3ioAAAAASUVORK5CYII=',
    'base64',
  );
  let savedResultNote: string | null = null;
  let savedAttachments: Array<{
    id: string;
    filePath: string;
    originalName: string;
    fileSize: number;
    mimeType: string;
  }> = [];
  const writes: string[] = [];
  const listQueries: string[] = [];
  const readTask = () => ({
    ...task,
    status: workflow[step][0],
    resultNote: savedResultNote,
    attachments: savedAttachments,
    allowedActions: workflow[step][1],
  });
  await page.route(/tile\.openstreetmap\.org\/|services\.arcgisonline\.com\//, (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: pngBytes }),
  );
  await page.route('**/api/v1/units/ui-unit', (route) =>
    route.fulfill({
      json: { data: { id: 'ui-unit', name: 'Đội 1', status: 'AVAILABLE', allowedActions: [] } },
    }),
  );
  await page.route('**/api/v1/dispatches/my-tasks*', (route) => {
    const url = new URL(route.request().url());
    const statusParam = url.searchParams.get('status') ?? '';
    listQueries.push(statusParam);
    const current = readTask();
    const filtered = !statusParam || current.status === statusParam ? [current] : [];
    return route.fulfill({
      json: {
        data: filtered,
        meta: { page: 1, limit: 20, total: filtered.length, totalPages: filtered.length ? 1 : 0 },
      },
    });
  });
  await page.route('**/api/v1/dispatches/task-1', (route) =>
    route.fulfill({ json: { data: readTask() } }),
  );
  await page.route('**/api/v1/dispatches/task-1/*', (route) => {
    const action = new URL(route.request().url()).pathname.split('/').at(-1)!;
    writes.push(action);
    if (action === 'done') {
      const payload = route.request().postDataJSON() as {
        resultNote: string;
        attachmentIds: string[];
      };
      expect(payload).toEqual({
        resultNote: 'Đã xử lý xong',
        attachmentIds: ['upload-1'],
      });
      savedResultNote = payload.resultNote;
      savedAttachments = [
        {
          id: 'att-row-1',
          filePath: '/api/v1/uploads/upload-1',
          originalName: 'evidence.png',
          fileSize: pngBytes.length,
          mimeType: 'image/png',
        },
      ];
    }
    step += 1;
    return route.fulfill({ json: { data: readTask() } });
  });
  await page.route('**/api/v1/uploads/upload-1', (route) => {
    expect(route.request().headers().authorization).toMatch(/^Bearer /);
    return route.fulfill({ status: 200, contentType: 'image/png', body: pngBytes });
  });
  await page.route('**/api/v1/uploads', (route) => {
    expect(route.request().method()).toBe('POST');
    expect(route.request().headers()['content-type']).toContain('multipart/form-data');
    writes.push('upload');
    return route.fulfill({ status: 201, json: { data: { id: 'upload-1' } } });
  });
  await page.route('**/api/v1/incidents/incident-1', (route) => {
    // Mô phỏng đúng Backend E4: khi lệnh đã kết thúc (DONE), RESPONDER hết quyền đọc /incidents/:id -> 403.
    if (workflow[step][0] === 'DONE') {
      return route.fulfill({
        status: 403,
        json: {
          success: false,
          statusCode: 403,
          error: 'FORBIDDEN_SCOPE',
          message: 'Không có quyền truy cập sự cố khi không còn lệnh hoạt động.',
        },
      });
    }
    return route.fulfill({
      json: {
        data: {
          ...task.incident,
          description: 'Phát hiện khói',
          locationDescription: 'Kho A',
          latitude: 10.76,
          longitude: 106.66,
          reporter: { phone: '0900000001' },
        },
      },
    });
  });

  await page.goto('/my-tasks');
  await page.getByLabel('Trạng thái lệnh điều phối').selectOption('DONE');
  await expect(page.getByText('Không có nhiệm vụ ở trạng thái này.')).toBeVisible();
  await page.getByLabel('Trạng thái lệnh điều phối').selectOption('ASSIGNED');
  await page.getByRole('link', { name: /Khói ở kho hàng/ }).click();
  await expect(page.getByText(task.instruction)).toBeVisible();
  await expect(page.getByText('0900000001')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'ĐÃ ĐẾN HIỆN TRƯỜNG' })).toHaveCount(0);
  await page.getByRole('button', { name: 'TỪ CHỐI', exact: true }).click();
  await expect(page.getByRole('dialog').getByLabel('Lý do thực hiện (bắt buộc)')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Hủy', exact: true }).click();
  await page.getByRole('button', { name: 'CHẤP NHẬN', exact: true }).click();
  await page.getByRole('button', { name: 'ĐANG DI CHUYỂN', exact: true }).click();
  await page.getByRole('button', { name: 'ĐÃ ĐẾN HIỆN TRƯỜNG', exact: true }).click();
  const onSceneBadge = page.locator('[data-slot="badge"]', { hasText: 'Đã đến hiện trường' });
  await expect(onSceneBadge).toBeVisible();
  expect(
    await onSceneBadge.evaluate((element) => element.scrollWidth <= element.clientWidth + 1),
  ).toBe(true);
  await page.getByLabel('Kết quả xử lý').fill('Đã xử lý xong');
  await page.getByLabel('Chọn ảnh minh chứng').setInputFiles({
    name: 'evidence.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j3ioAAAAASUVORK5CYII=',
      'base64',
    ),
  });
  await page.getByRole('button', { name: 'HOÀN THÀNH', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Cập nhật nhiệm vụ' })).toHaveCount(0);
  await expect(page.getByText('Đã xử lý xong', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Ảnh minh chứng đã gửi (1)', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Phóng to ảnh minh chứng evidence.png', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Không tải được chi tiết nhiệm vụ')).toHaveCount(0);
  expect(listQueries).toEqual(['', 'DONE', 'ASSIGNED']);
  expect(writes).toEqual(['accept', 'en-route', 'on-scene', 'upload', 'done']);
});

test('notification bell opens a dropdown and navigates to /notifications only via Xem thêm', async ({
  page,
}) => {
  await mockSession(page, 'ADMIN');
  const items = [
    { id: 'n1', title: 'Kiểm tra đường dẫn', link: '//external.test', isRead: false },
    { id: 'n2', title: 'Sự cố mới tại cổng A', link: '/incidents', isRead: false },
  ];
  await page.route('**/api/v1/statistics/overview', (route) =>
    route.fulfill({
      json: {
        data: {
          activeIncidentsCount: 0,
          pendingAlertsCount: 0,
          availableUnitsCount: 0,
          busyUnitsCount: 0,
          criticalIncidentsCount: 0,
          slaBreachedCount: 0,
        },
      },
    }),
  );
  await page.route('**/api/v1/incidents**', (route) =>
    route.fulfill({
      json: { data: [], meta: { page: 1, limit: 10, total: 0, totalPages: 0 } },
    }),
  );
  await page.route('**/api/v1/units**', (route) =>
    route.fulfill({
      json: { data: [], meta: { page: 1, limit: 100, total: 0, totalPages: 0 } },
    }),
  );
  await page.route('**/api/v1/notifications/unread-count', (route) =>
    route.fulfill({
      json: { data: { count: items.filter((item) => !item.isRead).length } },
    }),
  );
  await page.route('**/api/v1/notifications?*', (route) => {
    const unreadOnly = new URL(route.request().url()).searchParams.get('isRead') === 'false';
    const data = items
      .filter((item) => !unreadOnly || !item.isRead)
      .map((item) => ({ ...item, createdAt: '2026-12-13T08:00:00Z', body: null }));
    return route.fulfill({
      json: { data, meta: { page: 1, limit: 20, total: data.length, totalPages: 1 } },
    });
  });
  await page.route('**/api/v1/notifications/*/read', (route) => {
    expect(route.request().method()).toBe('PATCH');
    const id = new URL(route.request().url()).pathname.split('/').at(-2);
    const target = items.find((item) => item.id === id);
    if (target) target.isRead = true;
    return route.fulfill({ status: 204 });
  });
  await page.route('**/api/v1/notifications/mark-all-read', (route) => {
    expect(route.request().method()).toBe('POST');
    items.forEach((item) => {
      item.isRead = true;
    });
    return route.fulfill({ status: 204 });
  });

  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Thông báo (2)', exact: true }).click();
  await expect(page).toHaveURL('/dashboard');
  const dropdown = page.getByRole('menu', { name: 'Thông báo (2)' });
  await expect(dropdown).toBeVisible();
  await expect(dropdown.getByText('2 chưa đọc', { exact: true })).toBeVisible();
  await expect(dropdown.getByRole('button', { name: /Kiểm tra đường dẫn/ })).toBeVisible();
  await expect(dropdown.getByRole('button', { name: /Sự cố mới tại cổng A/ })).toBeVisible();
  await dropdown.getByRole('button', { name: 'Xem thêm', exact: true }).click();
  await expect(page).toHaveURL('/notifications');

  await page.getByRole('button', { name: 'Chưa đọc', exact: true }).click();
  await page.getByRole('button', { name: /Kiểm tra đường dẫn/ }).click();
  await expect(page.getByRole('button', { name: 'Thông báo (1)', exact: true })).toBeVisible();
  await expect(page).toHaveURL('/notifications');
  await expect(page.getByRole('button', { name: /Kiểm tra đường dẫn/ })).toHaveCount(0);

  await page.getByRole('button', { name: 'Thông báo (1)', exact: true }).click();
  const dropdownAfterRead = page.getByRole('menu', { name: 'Thông báo (1)' });
  await dropdownAfterRead.getByRole('button', { name: /Sự cố mới tại cổng A/ }).click();
  await expect(page).toHaveURL('/incidents');
  await expect(page.getByRole('button', { name: 'Thông báo (0)', exact: true })).toBeVisible();

  await page.goto('/notifications');
  await page.getByRole('button', { name: 'Chưa đọc', exact: true }).click();
  await expect(page.getByText('Không có thông báo chưa đọc trên trang này.')).toBeVisible();
});

for (const role of ['COMMANDER', 'OPERATOR'] as const) {
  test(`${role} navigates to statistics from sidebar and only authorized roles request response times`, async ({
    page,
  }) => {
    await mockSession(page, role);
    const requested: string[] = [];
    await page.route('**/api/v1/incidents**', (route) =>
      route.fulfill({
        json: { data: [], meta: { page: 1, limit: 10, total: 0, totalPages: 0 } },
      }),
    );
    await page.route('**/api/v1/units**', (route) =>
      route.fulfill({
        json: { data: [], meta: { page: 1, limit: 100, total: 0, totalPages: 0 } },
      }),
    );
    await page.route('**/api/v1/statistics/*', (route) => {
      const url = new URL(route.request().url());
      const endpoint = url.pathname.split('/').at(-1);
      const period = url.searchParams.get('period');
      requested.push(`${endpoint}:${period}`);
      const data =
        endpoint === 'response-times'
          ? {
              averageConfirmMinutes: 1,
              averageDispatchMinutes: 2,
              averageOnSceneMinutes: 3,
              averageResolutionMinutes: 4,
              slaComplianceRatePercent: 90,
              slaBreachRatePercent: 10,
              falseAlarmRatePercent: 12.5,
            }
          : endpoint === 'incidents-by-type'
            ? [{ typeName: period === 'month' ? 'Sự cố trong tháng' : 'An ninh', count: 2 }]
            : endpoint === 'sla-breached'
              ? [
                  {
                    kind: 'CONFIRM',
                    alertId: 'alert-sla-01',
                    dueAt: '2026-12-16T08:00:00.000Z',
                    overdueMinutes: 15,
                  },
                ]
              : [];
      return route.fulfill({ json: { data } });
    });

    await page.goto('/dashboard');
    await page
      .getByRole('navigation')
      .getByRole('link', { name: 'Thống kê & SLA', exact: true })
      .click();
    await expect(page).toHaveURL('/statistics');
    await expect(page.getByText('An ninh', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Cảnh báo alert-sl', exact: true }),
    ).toHaveAttribute('href', '/alerts');
    await page.getByRole('button', { name: 'Tháng', exact: true }).click();
    await expect(page.getByText('Sự cố trong tháng', { exact: true })).toBeVisible();
    const responseHeading = page.getByRole('heading', { name: 'Thời gian phản hồi trung bình' });
    if (role === 'COMMANDER') {
      await expect(responseHeading).toBeVisible();
      await expect(page.getByText('4 phút', { exact: true })).toBeVisible();
      await expect(page.getByText('90%', { exact: true })).toBeVisible();
      await expect(page.getByText('10%', { exact: true })).toBeVisible();
      await expect(page.getByText('12,5%', { exact: true })).toBeVisible();
      expect(requested).toContain('response-times:month');
    } else {
      await expect(responseHeading).toHaveCount(0);
      expect(requested.filter((request) => request.startsWith('response-times:'))).toEqual([]);
    }
  });
}

test('responder views live traffic route from unit coordinates or GPS, toggles traffic overlay, and falls back to Esri street map', async ({
  page,
  context,
}) => {
  await mockSession(page, 'RESPONDER');
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 10.7712, longitude: 106.6698 });

  const pngBytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j3ioAAAAASUVORK5CYII=',
    'base64',
  );
  let failOsm = false;
  let failDirections = true;
  let trafficTilesFetched = 0;
  const directionQueries: string[] = [];

  await page.route('https://tile.openstreetmap.org/**', (route) =>
    failOsm
      ? route.abort()
      : route.fulfill({ status: 200, contentType: 'image/png', body: pngBytes }),
  );
  await page.route('https://services.arcgisonline.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: pngBytes }),
  );
  await page.route('**/api/v1/units/ui-unit', (route) =>
    route.fulfill({
      json: {
        data: {
          id: 'ui-unit',
          name: 'Xe PCCC 1',
          type: 'FIRE_FIGHTING',
          status: 'BUSY',
          latitude: 10.7625,
          longitude: 106.66,
          version: 1,
          allowedActions: [],
        },
      },
    }),
  );
  await page.route('**/api/v1/dispatches/task-route-1', (route) =>
    route.fulfill({
      json: {
        data: {
          id: 'task-route-1',
          incidentId: 'inc-route-1',
          unitId: 'ui-unit',
          status: 'EN_ROUTE',
          assignedAt: '2026-12-24T04:30:00.000Z',
          instruction: 'Tiếp cận lối cổng phụ phía Đông',
          incident: {
            code: 'INC-20261224-0009',
            title: 'Cháy tủ điện tầng trệt',
            priority: 'CRITICAL',
            description: 'Khói đen bốc mạnh',
            locationDescription: 'Khu B — Cổng phụ phía Đông',
            latitude: 10.7785,
            longitude: 106.678,
          },
          attachments: [],
          allowedActions: ['ON_SCENE'],
        },
      },
    }),
  );
  await page.route('**/api/v1/routing/status', (route) =>
    route.fulfill({
      json: { success: true, statusCode: 200, data: { provider: 'TOMTOM', enabled: true } },
    }),
  );
  await page.route('**/api/v1/routing/traffic-tiles/**', (route) => {
    trafficTilesFetched += 1;
    expect(route.request().headers().authorization).toMatch(/^Bearer /);
    return route.fulfill({ status: 200, contentType: 'image/png', body: pngBytes });
  });
  await page.route('**/api/v1/routing/directions**', (route) => {
    const search = new URL(route.request().url()).searchParams;
    directionQueries.push(`${search.get('originLat')},${search.get('originLng')}`);
    if (failDirections) {
      return route.fulfill({
        status: 503,
        json: {
          success: false,
          statusCode: 503,
          error: 'TRAFFIC_ROUTING_UNAVAILABLE',
          message: 'Dịch vụ dẫn đường chưa sẵn sàng (thiếu TOMTOM_API_KEY).',
        },
      });
    }
    return route.fulfill({
      json: {
        success: true,
        statusCode: 200,
        data: {
          provider: 'TOMTOM',
          distanceMeters: 4200,
          travelTimeSeconds: 660,
          noTrafficTravelTimeSeconds: 360,
          trafficDelaySeconds: 300,
          congestionLevel: 'HEAVY',
          departureTime: '2026-12-24T04:50:00.000Z',
          arrivalTime: '2026-12-24T05:01:00.000Z',
          coordinates: [
            [Number(search.get('originLat')), Number(search.get('originLng'))],
            [10.774, 106.673],
            [10.7785, 106.678],
          ],
        },
      },
    });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/my-tasks/task-route-1');

  const routeMap = page.getByTestId('responder-route-map');
  await expect(routeMap).toHaveAttribute('data-street-source', 'osm');
  await expect(routeMap).toContainText('Map chính · OpenStreetMap');

  // 1. Trigger route from Unit coordinates -> 503 error without fake fallback
  await page.getByRole('button', { name: 'Lộ trình từ đơn vị (Xe PCCC 1)', exact: true }).click();
  await expect(page.getByText(/TOMTOM_API_KEY/)).toBeVisible();
  await expect(page.getByTestId('responder-live-route-card')).toHaveCount(0);

  // 2. Retry -> renders live route card, heavy congestion polyline, and Google Maps link with origin
  failDirections = false;
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
  const routeCard = page.getByTestId('responder-live-route-card');
  await expect(routeCard).toContainText('Xe PCCC 1 → Hiện trường #INC-20261224-0009');
  await expect(routeCard).toContainText('Kẹt xe');
  await expect(routeCard).toContainText('4,2 km');
  await expect(routeCard).toContainText('11 phút');
  await expect(routeCard).toContainText('+5 phút');
  await expect(page.locator('.responder-route-line.congestion-heavy')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Mở Google Maps' })).toHaveAttribute(
    'href',
    /origin=10\.7625%2C106\.66.*destination=10\.7785%2C106\.678|destination=10\.7785%2C106\.678.*origin=10\.7625%2C106\.66/,
  );

  // 3. Switch to live browser GPS origin
  await page.getByRole('button', { name: 'Dẫn đường từ GPS hiện tại', exact: true }).click();
  await expect(routeCard).toContainText('Vị trí GPS thiết bị → Hiện trường #INC-20261224-0009');
  expect(directionQueries).toContain('10.7712,106.6698');

  // 4. Toggle live traffic tile layer
  await routeMap.getByRole('button', { name: 'Giao thông', exact: true }).click();
  await expect.poll(() => trafficTilesFetched).toBeGreaterThan(0);

  // 5. Responsive 320px + automatic Esri fallback when OpenStreetMap fails
  await page.setViewportSize({ width: 320, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  failOsm = true;
  await page.reload();
  await expect(page.getByTestId('responder-route-map')).toHaveAttribute(
    'data-street-source',
    'esri',
  );
  await expect(page.getByTestId('responder-route-map')).toContainText('Map dự phòng · Esri');
});

test('accepting a task automatically expands the map, calculates GPS route with unit fallback, and offers Google Maps handoff', async ({
  page,
  context,
}) => {
  await mockSession(page, 'RESPONDER');
  const pngBytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j3ioAAAAASUVORK5CYII=',
    'base64',
  );

  let taskStatus: 'ASSIGNED' | 'ACCEPTED' = 'ASSIGNED';
  await page.route(/tile\.openstreetmap\.org\/|services\.arcgisonline\.com\//, (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: pngBytes }),
  );
  await page.route('**/api/v1/units/ui-unit', (route) =>
    route.fulfill({
      json: {
        data: {
          id: 'ui-unit',
          name: 'Tổ y tế',
          type: 'MEDICAL',
          status: 'BUSY',
          latitude: 10.7555,
          longitude: 106.6622,
          version: 1,
          allowedActions: [],
        },
      },
    }),
  );
  const readTask = () => ({
    id: 'task-auto-route',
    incidentId: 'inc-auto-route',
    unitId: 'ui-unit',
    status: taskStatus,
    assignedAt: '2026-12-26T04:31:00.000Z',
    instruction: 'Triển khai gấp',
    incident: {
      code: 'INC-20261226-0001',
      title: '261226_DHYD_T1',
      priority: 'CRITICAL',
      description: 'Cấp cứu hiện trường',
      locationDescription: '217 Hồng Bàng, phường Chợ Lớn, TP. Hồ Chí Minh',
      latitude: 10.75022,
      longitude: 106.65106,
    },
    attachments: [],
    allowedActions: taskStatus === 'ASSIGNED' ? ['ACCEPT', 'DECLINE'] : ['EN_ROUTE'],
  });
  await page.route('**/api/v1/dispatches/task-auto-route', (route) =>
    route.fulfill({ json: { data: readTask() } }),
  );
  await page.route('**/api/v1/dispatches/task-auto-route/accept', (route) => {
    taskStatus = 'ACCEPTED';
    return route.fulfill({ json: { data: readTask() } });
  });
  await page.route('**/api/v1/incidents/inc-auto-route', (route) =>
    route.fulfill({ json: { data: readTask().incident } }),
  );
  await page.route('**/api/v1/routing/directions**', (route) => {
    const search = new URL(route.request().url()).searchParams;
    const originLat = Number(search.get('originLat'));
    const originLng = Number(search.get('originLng'));
    return route.fulfill({
      json: {
        success: true,
        statusCode: 200,
        data: {
          provider: 'TOMTOM',
          distanceMeters: 1850,
          travelTimeSeconds: 300,
          noTrafficTravelTimeSeconds: 240,
          trafficDelaySeconds: 60,
          congestionLevel: 'MODERATE',
          departureTime: '2026-12-26T04:32:00.000Z',
          arrivalTime: '2026-12-26T04:37:00.000Z',
          coordinates: [
            [originLat, originLng],
            [10.7525, 106.656],
            [10.75022, 106.65106],
          ],
        },
      },
    });
  });

  // Case 1: GPS available -> uses device GPS right after clicking CHẤP NHẬN
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 10.7588, longitude: 106.6644 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/my-tasks/task-auto-route');

  const routeMap = page.getByTestId('responder-route-map');
  await expect(routeMap).toHaveAttribute('data-expanded', 'false');
  await expect(page.getByTestId('responder-live-route-card')).toHaveCount(0);

  await page.getByRole('button', { name: 'CHẤP NHẬN', exact: true }).click();
  await expect(routeMap).toHaveAttribute('data-expanded', 'true');
  const routeCard = page.getByTestId('responder-live-route-card');
  await expect(routeCard).toContainText('Vị trí GPS thiết bị → Hiện trường #INC-20261226-0001');
  await expect(routeCard).toContainText('1,9 km');
  await expect(routeCard).toContainText('5 phút');
  await expect(page.locator('.responder-route-line.congestion-moderate')).toBeVisible();
  const handoff = page.getByTestId('responder-google-maps-handoff');
  await expect(handoff).toContainText('Chuyển qua Google Maps');
  await expect(handoff.getByRole('link', { name: 'Mở Google Maps' })).toHaveAttribute(
    'href',
    /origin=10\.7588%2C106\.6644/,
  );

  // Case 2: GPS denied -> automatically falls back to unit coordinates upon clicking CHẤP NHẬN
  taskStatus = 'ASSIGNED';
  await context.clearPermissions();
  await page.reload();
  await expect(routeMap).toHaveAttribute('data-expanded', 'false');

  await page.getByRole('button', { name: 'CHẤP NHẬN', exact: true }).click();
  await expect(routeMap).toHaveAttribute('data-expanded', 'true');
  await expect(page.getByText(/đã tự động dẫn đường từ vị trí đơn vị \(Tổ y tế\)/)).toBeVisible();
  await expect(routeCard).toContainText('Tổ y tế → Hiện trường #INC-20261226-0001');
  await expect(handoff.getByRole('link', { name: 'Mở Google Maps' })).toHaveAttribute(
    'href',
    /origin=10\.7555%2C106\.6622/,
  );
});

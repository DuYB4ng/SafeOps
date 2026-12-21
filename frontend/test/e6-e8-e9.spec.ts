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

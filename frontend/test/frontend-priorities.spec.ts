import { expect, test, type Page, type WebSocketRoute } from '@playwright/test';
import { mockSession } from './helpers/auth';

const incident = (id: string, status = 'CONFIRMED') => ({
  id,
  code: `INC-${id}`,
  title: `Sự cố ${id}`,
  status,
  priority: 'HIGH',
  latitude: 10.7625,
  longitude: 106.66,
  createdAt: '2026-12-21T01:00:00Z',
  incidentType: { id: 'security', code: 'SECURITY', name: 'An ninh' },
});

async function emptyDashboard(page: Page) {
  await page.route('**/api/v1/incidents**', (route) =>
    route.fulfill({
      json: {
        data: [],
        meta: { page: 1, limit: 100, total: 0, totalPages: 0 },
      },
    }),
  );
  await page.route('**/api/v1/units**', (route) =>
    route.fulfill({
      json: {
        data: [],
        meta: { page: 1, limit: 100, total: 0, totalPages: 0 },
      },
    }),
  );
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
}

test('Reporter uses session name, real unread count and inbox navigation, with retry and empty states', async ({
  page,
}) => {
  await mockSession(page, 'REPORTER');
  await page.route('**/api/v1/alerts/my-reports?*', (route) =>
    route.fulfill({ json: { data: [], meta: { page: 1, limit: 10, total: 0, totalPages: 0 } } }),
  );
  let count = 1,
    fail = true;
  await page.route('**/api/v1/notifications/unread-count', (route) =>
    route.fulfill({ json: { data: { count } } }),
  );
  await page.route('**/api/v1/notifications?*', (route) =>
    route.fulfill(
      fail
        ? { status: 503, json: { message: 'Unavailable' } }
        : {
            json: {
              data: count
                ? [
                    {
                      id: 'n1',
                      title: 'Đã đóng báo cáo của bạn',
                      body: null,
                      link: '/',
                      isRead: false,
                      createdAt: '2026-12-21T01:00:00Z',
                    },
                  ]
                : [],
              meta: { page: 1, limit: 6, total: count, totalPages: count },
            },
          },
    ),
  );
  await page.route('**/api/v1/notifications/n1/read', (route) => {
    count = 0;
    return route.fulfill({ status: 204 });
  });
  await page.goto('/');
  await expect(page.getByText('Xin chào,', { exact: false })).toContainText('UI REPORTER!');
  await page.getByRole('button', { name: 'Thông báo (1)', exact: true }).click();
  const menu = page.getByRole('menu', { name: 'Thông báo (1)', exact: true });
  await expect(menu.getByText('Không tải được thông báo.', { exact: true })).toBeVisible();
  fail = false;
  await menu.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await menu.getByRole('button', { name: /Đã đóng báo cáo của bạn/ }).click();
  await expect(page.getByRole('button', { name: 'Thông báo (0)', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Thông báo (0)', exact: true }).click();
  await expect(page.getByText('Chưa có thông báo nào.', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Thông báo', exact: true }).click();
  await expect(page).toHaveURL(/\/notifications$/);
});

for (const role of ['ADMIN', 'OPERATOR', 'COMMANDER'] as const) {
  test(`${role} Dashboard SOS respects role access`, async ({ page }) => {
    await mockSession(page, role);
    await emptyDashboard(page);
    await page.goto('/dashboard');
    if (role === 'ADMIN')
      await expect(page.getByRole('button', { name: 'SOS', exact: true })).toHaveCount(0);
    else {
      await page.getByRole('button', { name: 'SOS', exact: true }).click();
      await expect(page).toHaveURL(/\/alerts\?manual=1$/);
    }
  });
}

test('Dashboard map reads page two for Incidents and Units and excludes terminal incidents', async ({
  page,
}) => {
  await mockSession(page, 'OPERATOR');
  await emptyDashboard(page);
  const incidentPages: number[] = [],
    unitPages: number[] = [];
  await page.route('**/api/v1/incidents?*', (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('limit') !== '100')
      return route.fulfill({ json: { data: [], meta: { total: 0, totalPages: 0 } } });
    const current = Number(url.searchParams.get('page'));
    incidentPages.push(current);
    const data =
      current === 2
        ? [incident('page-two')]
        : Array.from({ length: 100 }, (_, i) =>
            incident('terminal-' + i, i % 2 ? 'CLOSED' : 'CANCELLED'),
          );
    return route.fulfill({
      json: { data, meta: { page: current, limit: 100, total: 101, totalPages: 2 } },
    });
  });
  await page.route('**/api/v1/units?*', (route) => {
    const current = Number(new URL(route.request().url()).searchParams.get('page'));
    unitPages.push(current);
    return route.fulfill({
      json: {
        data:
          current === 2
            ? [
                {
                  id: 'unit-two',
                  name: 'Đội trang hai',
                  type: 'SECURITY',
                  status: 'AVAILABLE',
                  latitude: 10.763,
                  longitude: 106.66,
                },
              ]
            : Array.from({ length: 100 }, (_, i) => ({
                id: 'unit-' + i,
                name: 'Đội không tọa độ ' + i,
                type: 'SECURITY',
                status: 'OFFLINE',
                latitude: null,
                longitude: null,
              })),
        meta: { page: current, limit: 100, total: 101, totalPages: 2 },
      },
    });
  });
  await page.goto('/dashboard');
  const map = page.getByRole('region', { name: 'Bản đồ điều hành trực tuyến' });
  await expect(map).toContainText('1 sự cố đang mở · 101 lực lượng');
  expect(incidentPages).toContain(2);
  expect(unitPages).toContain(2);
  await map.getByRole('button', { name: 'Sự cố INC-page-two', exact: true }).click();
  await expect(map.getByRole('link', { name: 'Xem chi tiết sự cố', exact: true })).toHaveAttribute(
    'href',
    '/incidents/page-two',
  );
  await expect(map.getByRole('button', { name: /Sự cố INC-terminal/ })).toHaveCount(0);
});

test('Alert queue retains confirmation SLA breach badge after reload, without inventing breach from age', async ({
  page,
}) => {
  await mockSession(page, 'OPERATOR');
  await page.route('**/api/v1/alerts?*', (route) =>
    route.fulfill({
      json: {
        data: [
          {
            id: 'late',
            description: 'Cảnh báo đã quá hạn',
            source: 'REPORTER',
            status: 'NEW',
            receivedAt: '2026-12-21T01:00:00Z',
            confirmSlaBreachedAt: '2026-12-21T01:15:00Z',
            allowedActions: [],
          },
          {
            id: 'not-flagged',
            description: 'Cảnh báo chưa có cờ SLA',
            source: 'REPORTER',
            status: 'NEW',
            receivedAt: '2026-12-21T01:00:00Z',
            confirmSlaBreachedAt: null,
            allowedActions: [],
          },
        ],
        meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
      },
    }),
  );
  for (let i = 0; i < 2; i++) {
    await page.goto('/alerts');
    await expect(
      page
        .getByRole('row')
        .filter({ hasText: 'Cảnh báo đã quá hạn' })
        .getByText('Quá hạn SLA', { exact: true }),
    ).toBeVisible();
    await expect(
      page
        .getByRole('row')
        .filter({ hasText: 'Cảnh báo chưa có cờ SLA' })
        .getByText('Quá hạn SLA', { exact: true }),
    ).toHaveCount(0);
  }
});

test('SLA and CRITICAL use user-enabled audio, dedupe events, show banners and stop on logout', async ({
  page,
}) => {
  await mockSession(page, 'OPERATOR');
  await emptyDashboard(page);
  await page.addInitScript(() => {
    const proto = AudioContext.prototype,
      original = proto.createOscillator;
    (window as unknown as { alarmStarts: number }).alarmStarts = 0;
    proto.createOscillator = function () {
      const oscillator = original.call(this),
        start = oscillator.start.bind(oscillator);
      oscillator.start = (when?: number) => {
        (window as unknown as { alarmClock: BaseAudioContext }).alarmClock = oscillator.context;
        (window as unknown as { lastAlarmTime: number }).lastAlarmTime =
          oscillator.context.currentTime;
        (window as unknown as { alarmStarts: number }).alarmStarts++;
        start(when);
      };
      return oscillator;
    };
  });
  let socket: WebSocketRoute | undefined;
  await page.routeWebSocket(/\/socket\.io\//, (route) => {
    socket = route;
    route.onMessage((m) => {
      if (String(m).startsWith('40')) route.send('40{"sid":"priorities"}');
    });
    route.send(
      '0{"sid":"priorities-engine","upgrades":[],"pingInterval":60000,"pingTimeout":30000}',
    );
  });
  await page.goto('/dashboard');
  await expect(page.getByTitle('Socket: Đã kết nối')).toBeVisible();
  const emit = (name: string, payload: object) =>
    socket!.send('42' + JSON.stringify([name, payload]));
  const readStarts = () =>
    page.evaluate(() => (window as unknown as { alarmStarts: number }).alarmStarts);
  const readSoundElapsed = () =>
    page.evaluate(() => {
      const audio = window as unknown as { alarmClock?: BaseAudioContext; lastAlarmTime?: number };
      return audio.alarmClock ? audio.alarmClock.currentTime - (audio.lastAlarmTime ?? 0) : 0;
    });
  emit('sla.breached', {
    eventId: 'silent',
    occurredAt: new Date().toISOString(),
    kind: 'CONFIRM',
    alertId: 'a',
    overdueMinutes: 2,
  });
  await expect(page.getByRole('button', { name: 'Đóng cảnh báo SLA', exact: true })).toBeVisible();
  expect(await readStarts()).toBe(0);
  await page.getByRole('button', { name: 'Bật âm báo SLA và nguy cấp', exact: true }).click();
  await expect.poll(readStarts).toBe(1);
  await expect.poll(readSoundElapsed, { timeout: 10000 }).toBeGreaterThan(1.05);
  emit('sla.breached', { eventId: 'audible', kind: 'CONFIRM', alertId: 'a', overdueMinutes: 3 });
  await expect.poll(readStarts).toBe(2);
  await expect.poll(readSoundElapsed, { timeout: 10000 }).toBeGreaterThan(1.05);
  const critical = {
    eventId: 'critical-1',
    alertId: 'a',
    priority: 'CRITICAL',
    summary: 'Khói nguy cấp',
    occurredAt: new Date().toISOString(),
  };
  emit('alert.created', critical);
  emit('alert.created', critical);
  await expect(
    page.getByRole('button', { name: 'Đóng cảnh báo nguy cấp', exact: true }),
  ).toBeVisible();
  await expect.poll(readStarts).toBe(3);
  const headerBox = await page.locator('.safeops-header').boundingBox();
  await expect
    .poll(async () => {
      const toastBox = await page.locator('[data-sonner-toast][data-front="true"]').boundingBox();
      return toastBox?.y ?? -Infinity;
    })
    .toBeGreaterThanOrEqual(headerBox!.y + headerBox!.height);
  emit('alert.resolved', { eventId: 'resolved', alertId: 'a', resolution: 'DISMISSED' });
  await expect(
    page.getByRole('button', { name: 'Đóng cảnh báo nguy cấp', exact: true }),
  ).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Đóng cảnh báo SLA', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Tắt âm báo SLA và nguy cấp', exact: true }).click();
  await page.waitForTimeout(1100);
  emit('sla.breached', { eventId: 'muted', kind: 'CONFIRM', alertId: 'a', overdueMinutes: 3 });
  expect(await readStarts()).toBe(3);
  await page.getByRole('button', { name: 'Mở menu tài khoản', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Đăng xuất', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận đăng xuất', exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto('/dashboard');
  await expect(
    page.getByRole('button', { name: 'Bật âm báo SLA và nguy cấp', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Đóng cảnh báo nguy cấp', exact: true }),
  ).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Đóng cảnh báo SLA', exact: true })).toHaveCount(0);
});

test('unsupported audio shows a retryable message without breaking the Dashboard', async ({
  page,
}) => {
  await mockSession(page, 'OPERATOR');
  await emptyDashboard(page);
  await page.addInitScript(() => {
    Object.defineProperty(window, 'AudioContext', { value: undefined, configurable: true });
  });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Bật âm báo SLA và nguy cấp', exact: true }).click();
  await expect(
    page.getByText('Trình duyệt này chưa hỗ trợ âm báo.', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Bật âm báo SLA và nguy cấp', exact: true }),
  ).toBeEnabled();
  expect(errors).toEqual([]);
});

test('clicking realtime Sonner toasts and alert banners navigates directly to the target screen', async ({
  page,
}) => {
  await mockSession(page, 'OPERATOR');
  await emptyDashboard(page);
  await page.route('**/api/v1/alerts*', (route) =>
    route.fulfill({ json: { data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } } }),
  );
  await page.route('**/api/v1/incidents/inc-toast-1', (route) =>
    route.fulfill({
      json: {
        data: {
          ...incident('toast-1', 'RESOLVED'),
          id: 'inc-toast-1',
          description: 'Đã xử lý xong hiện trường',
          locationDescription: '217 Hồng Bàng',
          allowedActions: [],
          attachments: [],
        },
      },
    }),
  );
  await page.route('**/api/v1/incidents/inc-toast-1/logs', (route) =>
    route.fulfill({ json: { data: [] } }),
  );
  await page.route('**/api/v1/dispatches/incident/inc-toast-1', (route) =>
    route.fulfill({ json: { data: [] } }),
  );

  let markedReadId = '';
  await page.route('**/api/v1/notifications/noti-toast-1/read', (route) => {
    markedReadId = 'noti-toast-1';
    return route.fulfill({ status: 204 });
  });

  let socket: WebSocketRoute | undefined;
  await page.routeWebSocket(/\/socket\.io\//, (route) => {
    socket = route;
    route.onMessage((m) => {
      if (String(m).startsWith('40')) route.send('40{"sid":"toast-nav"}');
    });
    route.send(
      '0{"sid":"toast-nav-engine","upgrades":[],"pingInterval":60000,"pingTimeout":30000}',
    );
  });

  await page.goto('/dashboard');
  await expect(page.getByTitle('Socket: Đã kết nối')).toBeVisible();
  const emit = (name: string, payload: object) =>
    socket!.send('42' + JSON.stringify([name, payload]));

  // 1. Clicking notification.created Sonner toast marks read and navigates to incident detail
  emit('notification.created', {
    eventId: 'evt-noti-nav-1',
    occurredAt: new Date().toISOString(),
    notificationId: 'noti-toast-1',
    type: 'INCIDENT_RESOLVED',
    title: 'Sự cố đã xử lý xong, chờ đóng',
    body: 'INC-toast-1 đã hoàn tất',
    link: '/incidents/inc-toast-1',
  });
  const notiToast = page.locator('[data-sonner-toast]').filter({
    hasText: 'Sự cố đã xử lý xong, chờ đóng',
  });
  await expect(notiToast).toBeVisible();
  await notiToast.click();
  await expect(page).toHaveURL(/\/incidents\/inc-toast-1$/);
  await expect.poll(() => markedReadId).toBe('noti-toast-1');

  // 2. Clicking critical alert banner navigates directly to /alerts
  emit('alert.created', {
    eventId: 'evt-crit-nav-1',
    occurredAt: new Date().toISOString(),
    alertId: 'alert-crit-nav-1',
    source: 'REPORTER',
    priority: 'CRITICAL',
    location: { lat: 10.76, lng: 106.66 },
    summary: 'Khói đen tại khu A',
    receivedAt: new Date().toISOString(),
  });
  const critBannerButton = page.getByRole('button', {
    name: /Cảnh báo nguy cấp: Khói đen tại khu A/,
  });
  await expect(critBannerButton).toBeVisible();
  await critBannerButton.click();
  await expect(page).toHaveURL(/\/alerts$/);
});

test('clicking dispatch.assigned Sonner toast as RESPONDER opens the task detail page', async ({
  page,
}) => {
  await mockSession(page, 'RESPONDER');
  await page.route('**/api/v1/units/ui-unit', (route) =>
    route.fulfill({
      json: { data: { id: 'ui-unit', name: 'Tổ y tế', status: 'AVAILABLE', allowedActions: [] } },
    }),
  );
  await page.route('**/api/v1/dispatches/my-tasks*', (route) =>
    route.fulfill({ json: { data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } } }),
  );
  await page.route('**/api/v1/dispatches/disp-toast-9', (route) =>
    route.fulfill({
      json: {
        data: {
          id: 'disp-toast-9',
          incidentId: 'inc-resp-9',
          unitId: 'ui-unit',
          status: 'ASSIGNED',
          assignedAt: '2026-12-26T05:00:00.000Z',
          instruction: 'Tiếp cận cổng chính',
          incident: { code: 'INC-20261226-0009', title: 'Cấp cứu khẩn', priority: 'CRITICAL' },
          attachments: [],
          allowedActions: ['ACCEPT', 'DECLINE'],
        },
      },
    }),
  );
  await page.route('**/api/v1/incidents/inc-resp-9', (route) =>
    route.fulfill({
      json: {
        data: {
          code: 'INC-20261226-0009',
          title: 'Cấp cứu khẩn',
          priority: 'CRITICAL',
          description: 'Cần hỗ trợ y tế',
        },
      },
    }),
  );

  let socket: WebSocketRoute | undefined;
  await page.routeWebSocket(/\/socket\.io\//, (route) => {
    socket = route;
    route.onMessage((m) => {
      if (String(m).startsWith('40')) route.send('40{"sid":"resp-toast"}');
    });
    route.send(
      '0{"sid":"resp-toast-engine","upgrades":[],"pingInterval":60000,"pingTimeout":30000}',
    );
  });

  await page.goto('/my-tasks');
  await expect(page.getByTitle('Socket: Đã kết nối')).toBeVisible();
  socket!.send(
    '42' +
      JSON.stringify([
        'dispatch.assigned',
        {
          eventId: 'evt-disp-9',
          occurredAt: new Date().toISOString(),
          dispatchId: 'disp-toast-9',
          incidentId: 'inc-resp-9',
          incidentCode: 'INC-20261226-0009',
          unitId: 'ui-unit',
          type: 'MEDICAL',
          priority: 'CRITICAL',
          location: { lat: 10.75, lng: 106.65 },
          instruction: 'Tiếp cận cổng chính',
        },
      ]),
  );

  const dispatchToast = page.locator('[data-sonner-toast]').filter({
    hasText: 'Lệnh điều phối mới: INC-20261226-0009',
  });
  await expect(dispatchToast).toBeVisible();
  await dispatchToast.click();
  await expect(page).toHaveURL(/\/my-tasks\/disp-toast-9$/);
});

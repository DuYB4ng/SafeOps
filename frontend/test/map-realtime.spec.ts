import { expect, test, type Page } from '@playwright/test';
import { mockSession } from './helpers/auth';

const incident = (id: string, status = 'CONFIRMED') => ({
  id,
  code: `INC-${id}`,
  title: `Sự cố ${id}`,
  status,
  priority: 'HIGH',
  latitude: 10.7625,
  longitude: 106.66,
  locationDescription: 'Khu vực cổng chính',
  incidentType: { id: 'type', code: 'FIRE', name: 'Cháy nổ' },
  version: 1,
  createdAt: '2026-12-15T01:00:00.000Z',
  allowedActions: ['DISPATCH'],
});
const unit = (id: string, latitude: number | null = 10.763) => ({
  id,
  name: `Đội ${id}`,
  type: 'SECURITY',
  status: 'AVAILABLE',
  area: 'Khu A',
  latitude,
  longitude: latitude === null ? null : 106.66,
  version: 1,
  allowedActions: [],
});

async function tiles(page: Page) {
  await page.route(
    /tile\.openstreetmap\.org\/|basemaps\.cartocdn\.com\/|services\.arcgisonline\.com\//,
    (route) =>
      route.fulfill({
        contentType: 'image/png',
        body: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
          'base64',
        ),
      }),
  );
}

test('map reads every API page, hides terminal incidents and units without coordinates, and links details', async ({
  page,
}) => {
  await mockSession(page, 'COMMANDER');
  await tiles(page);
  const pages: string[] = [];
  let release!: () => void;
  const loading = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/v1/incidents**', async (route) => {
    const url = new URL(route.request().url());
    if (!url.pathname.endsWith('/incidents'))
      return route.fulfill({ json: { data: incident('second') } });
    pages.push(url.searchParams.get('page')!);
    await loading;
    const data =
      url.searchParams.get('page') === '2'
        ? [incident('second')]
        : Array.from({ length: 100 }, (_, index) =>
            incident(
              `${index === 99 ? 'cancelled' : 'closed'}-${index}`,
              index === 99 ? 'CANCELLED' : 'CLOSED',
            ),
          );
    return route.fulfill({
      json: {
        data,
        meta: { total: 101, page: Number(url.searchParams.get('page')), limit: 100, totalPages: 2 },
      },
    });
  });
  await page.route('**/api/v1/units?**', (route) => {
    const second = new URL(route.request().url()).searchParams.get('page') === '2';
    return route.fulfill({
      json: {
        data: second
          ? [unit('second')]
          : Array.from({ length: 100 }, (_, index) => unit(`unlocated-${index}`, null)),
        meta: { total: 101, page: second ? 2 : 1, limit: 100, totalPages: 2 },
      },
    });
  });
  await page.goto('/map');
  await expect(page.getByText('Đang tải dữ liệu bản đồ...', { exact: true })).toBeVisible();
  release();
  await expect(page.getByRole('button', { name: 'Định vị INC-second', exact: true })).toBeVisible();
  expect(pages).toContain('2');
  await expect(
    page.getByRole('button', { name: 'Lực lượng Đội second', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /Lực lượng Đội unlocated-/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Định vị INC-(closed|cancelled)/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Định vị INC-second', exact: true }).click();
  await expect(
    page
      .getByRole('region', { name: 'Tóm tắt INC-second' })
      .getByRole('link', { name: 'Xem chi tiết' }),
  ).toHaveAttribute('href', '/incidents/second');
});

test('SocketProvider deduplicates bursts, refreshes map markers, and catches missed updates on reconnect', async ({
  page,
}) => {
  await mockSession(page, 'OPERATOR');
  await tiles(page);
  let rows = [incident('live')];
  let reads = 0;
  let unitReads = 0;
  await page.route('**/api/v1/incidents**', (route) => {
    if (!new URL(route.request().url()).pathname.endsWith('/incidents'))
      return route.fulfill({ json: { data: rows[0] } });
    reads++;
    return route.fulfill({
      json: { data: rows, meta: { total: rows.length, page: 1, limit: 100, totalPages: 1 } },
    });
  });
  await page.route('**/api/v1/units?**', (route) => {
    unitReads++;
    return route.fulfill({
      json: { data: [unit('live')], meta: { total: 1, page: 1, limit: 100, totalPages: 1 } },
    });
  });
  // Engine.IO/Socket.IO frames exercise the actual browser SocketProvider and query cache.
  let socket: Parameters<Parameters<Page['routeWebSocket']>[1]>[0] | undefined;
  let connections = 0;
  let pauseHandshake = false;
  let resumeHandshake: (() => void) | undefined;
  await page.routeWebSocket(/\/socket\.io\//, (connection) => {
    socket = connection;
    connection.onMessage((message) => {
      if (String(message).startsWith('40')) {
        expect(String(message)).toContain('ui-test-access');
        const complete = () => {
          connections++;
          connection.send('40{"sid":"socket-test"}');
        };
        if (pauseHandshake) resumeHandshake = complete;
        else complete();
      }
    });
    connection.send(
      '0{"sid":"engine-test","upgrades":[],"pingInterval":60000,"pingTimeout":30000,"maxPayload":1000000}',
    );
  });
  await page.goto('/map');
  await expect(page.getByTitle('Socket: Đã kết nối')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Định vị INC-live', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Định vị INC-live', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Tóm tắt INC-live' })).toBeVisible();
  await expect.poll(() => reads).toBeGreaterThan(0);
  const before = reads;
  rows = [incident('live', 'CLOSED')];
  const event = [
    'incident.updated',
    {
      eventId: 'closed-event',
      occurredAt: new Date().toISOString(),
      incidentId: 'live',
      code: 'INC-live',
      status: 'CLOSED',
      changedFields: ['status'],
    },
  ];
  for (let index = 0; index < 10; index++) socket!.send(`42${JSON.stringify(event)}`);
  await expect(page.getByRole('button', { name: 'Định vị INC-live', exact: true })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Tóm tắt INC-live' })).toHaveCount(0);
  expect(reads - before).toBe(1);
  // Update REST while disconnected. No domain event is sent for the missed change.
  rows = [incident('recovered')];
  pauseHandshake = true;
  socket!.close();
  await expect(page.getByTitle('Socket: Đang kết nối lại')).toBeVisible();
  await expect(
    page.getByRole('status').filter({ hasText: 'Đang mất kết nối, đang thử lại...' }),
  ).toBeVisible();
  await expect.poll(() => Boolean(resumeHandshake)).toBe(true);
  pauseHandshake = false;
  resumeHandshake!();
  await expect.poll(() => connections).toBe(2);
  await expect(page.getByTitle('Socket: Đã kết nối')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Định vị INC-recovered', exact: true }),
  ).toBeVisible();
  const beforeUnits = unitReads;
  socket!.send(
    `42${JSON.stringify(['unit.updated', { eventId: 'unit-event', occurredAt: new Date().toISOString(), unitId: 'live', status: 'BUSY' }])}`,
  );
  await expect.poll(() => unitReads).toBe(beforeUnits + 1);
});

test('map exposes API errors with retry and renders an empty result without fixture fallback', async ({
  page,
}) => {
  await mockSession(page, 'OPERATOR');
  await tiles(page);
  let failed = true;
  await page.route('**/api/v1/incidents?**', (route) =>
    route.fulfill(
      failed
        ? { status: 403, json: { error: 'FORBIDDEN_SCOPE', message: 'Không có quyền đọc sự cố' } }
        : { json: { data: [], meta: { total: 0, page: 1, limit: 100, totalPages: 0 } } },
    ),
  );
  await page.route('**/api/v1/units?**', (route) =>
    route.fulfill({ json: { data: [], meta: { total: 0, page: 1, limit: 100, totalPages: 0 } } }),
  );
  await page.goto('/map');
  await expect(
    page.getByRole('alert').filter({ hasText: 'Không có quyền đọc sự cố' }),
  ).toBeVisible();
  await expect(page.locator('.operator-map-incident-card')).toHaveCount(0);
  failed = false;
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Không có quyền đọc sự cố' })).toHaveCount(
    0,
  );
  await expect(page.getByText('Không tìm thấy sự cố phù hợp.', { exact: true })).toBeVisible();
});

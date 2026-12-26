import { expect, test } from '@playwright/test';
import {
  createDebouncedInvalidator,
  createEventDeduplicator,
  getInvalidationKeys,
  createQueryClientInvalidator,
} from '../src/lib/realtime/event-handlers';
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { queryKeys } from '../src/lib/query-keys';
import {
  canAccessRoute,
  canViewReporterPhone,
  canViewResponseTimeMetrics,
} from '../src/lib/permissions';
import { createApiClient } from '../src/services/api-client';
import { resolveRealtimeEventTarget } from '../src/lib/realtime/notify';
import { SOCKET_EVENTS } from '../src/types/socket-events';

test('getInvalidationKeys maps socket events to the documented TanStack Query keys', () => {
  expect(
    getInvalidationKeys(SOCKET_EVENTS.ALERT_CREATED, {
      eventId: 'e1',
      occurredAt: '2026-12-02T00:00:00.000Z',
      alertId: 'a1',
      source: 'REPORTER',
      location: { lat: 10.76, lng: 106.66 },
      summary: 'Cháy nhỏ',
      receivedAt: '2026-12-02T00:00:00.000Z',
    }),
  ).toEqual([['alerts'], ['dashboard']]);

  expect(
    getInvalidationKeys(SOCKET_EVENTS.INCIDENT_UPDATED, {
      eventId: 'e2',
      occurredAt: '2026-12-02T00:00:00.000Z',
      incidentId: 'inc-99',
      code: 'INC-20261202-0001',
      status: 'IN_PROGRESS',
      changedFields: ['status'],
    }),
  ).toEqual([
    ['incidents'],
    ['incidents', 'inc-99'],
    ['units', 'suggestions', 'inc-99'],
    ['map'],
    ['my-tasks'],
    ['reports'],
    ['dashboard'],
    ['statistics'],
  ]);

  expect(
    getInvalidationKeys(SOCKET_EVENTS.DISPATCH_ASSIGNED, {
      eventId: 'e-assign-1',
      occurredAt: '2026-12-02T00:00:00.000Z',
      dispatchId: 'd1',
      incidentId: 'inc-99',
      incidentCode: 'INC-20261202-0001',
      unitId: 'u1',
      type: 'FIRE',
      priority: 'HIGH',
      location: { lat: 10.76, lng: 106.66 },
    }),
  ).toEqual([['my-tasks'], ['units']]);

  expect(
    getInvalidationKeys(SOCKET_EVENTS.DISPATCH_UPDATED, {
      eventId: 'e3',
      occurredAt: '2026-12-02T00:00:00.000Z',
      dispatchId: 'd1',
      incidentId: 'inc-99',
      unitId: 'u1',
      status: 'ON_SCENE',
      previousStatus: 'EN_ROUTE',
    }),
  ).toEqual([
    ['incidents', 'inc-99'],
    ['dispatches', 'incident', 'inc-99'],
    ['my-tasks'],
    ['units'],
    ['map'],
    ['statistics'],
  ]);
});

test('incident.updated refetches active suggestions after E4 changes location or classification', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: 15000, retry: false, refetchOnWindowFocus: false } },
  });
  const key = queryKeys.units.suggestions('inc-99');
  let distance = 100;
  let fetches = 0;
  const observer = new QueryObserver(client, {
    queryKey: key,
    queryFn: () => {
      fetches++;
      return Promise.resolve({ distance });
    },
  });
  const unsubscribe = observer.subscribe(() => {});
  const invalidator = createQueryClientInvalidator(client, 0);
  try {
    await observer.refetch();
    expect(client.getQueryData(key)).toEqual({ distance: 100 });
    distance = 900;
    invalidator.schedule(
      getInvalidationKeys(SOCKET_EVENTS.INCIDENT_UPDATED, {
        eventId: 'e4-context-changed',
        occurredAt: new Date().toISOString(),
        incidentId: 'inc-99',
        code: 'INC-E5',
        status: 'CONFIRMED',
        changedFields: ['latitude', 'longitude', 'incidentTypeId'],
      }),
    );
    await expect.poll(() => client.getQueryData(key)).toEqual({ distance: 900 });
    expect(fetches).toBe(2);
  } finally {
    invalidator.clear();
    unsubscribe();
    client.clear();
  }
});

test('createEventDeduplicator ignores duplicates and evicts oldest entries past capacity', () => {
  const dedupe = createEventDeduplicator(2);
  expect(dedupe.isDuplicate('e1')).toBe(false);
  expect(dedupe.isDuplicate('e1')).toBe(true);
  expect(dedupe.isDuplicate('e2')).toBe(false);
  expect(dedupe.isDuplicate('e3')).toBe(false);
  // e1 đã bị đẩy ra khỏi tập 2 phần tử gần nhất
  expect(dedupe.isDuplicate('e1')).toBe(false);
});

test('createDebouncedInvalidator collapses rapid bursts per query key into one invalidation', async () => {
  const calls: unknown[] = [];
  const invalidator = createDebouncedInvalidator((key) => calls.push(key), 40);

  invalidator.schedule([['alerts'], ['dashboard']]);
  invalidator.schedule([['alerts']]);
  invalidator.schedule([['alerts'], ['dashboard']]);

  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(calls).toEqual([['alerts'], ['dashboard']]);
});

test('one incident burst refetches an active detail once when list and detail keys overlap', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  let fetches = 0;
  const observer = new QueryObserver(client, {
    queryKey: queryKeys.incidents.detail('inc-99'),
    queryFn: async () => {
      fetches++;
      return { version: fetches };
    },
  });
  const unsubscribe = observer.subscribe(() => {});
  const invalidator = createQueryClientInvalidator(client, 20);
  try {
    await observer.refetch();
    const before = fetches;
    for (let index = 0; index < 5; index++) {
      invalidator.schedule([queryKeys.incidents.detail('inc-99'), queryKeys.incidents.all]);
    }
    await expect.poll(() => fetches).toBe(before + 1);
  } finally {
    invalidator.clear();
    unsubscribe();
    client.clear();
  }
});

test('a stream of unit events does not postpone an unrelated alert refresh', async () => {
  const calls: unknown[] = [];
  const invalidator = createDebouncedInvalidator((key) => calls.push(key), 30);
  const stream = setInterval(() => invalidator.schedule([queryKeys.units.all]), 5);
  try {
    invalidator.schedule([queryKeys.alerts.all]);
    await expect.poll(() => calls, { timeout: 1000 }).toContainEqual(['alerts']);
  } finally {
    clearInterval(stream);
    invalidator.clear();
  }
});

test('permissions enforce RBAC routes, BR-09 reporter phone masking, and response-time visibility', () => {
  expect(canAccessRoute('ADMIN', '/admin/users')).toBe(true);
  expect(canAccessRoute('OPERATOR', '/admin/users')).toBe(false);
  expect(canAccessRoute('RESPONDER', '/my-tasks/123')).toBe(true);
  expect(canAccessRoute('RESPONDER', '/alerts')).toBe(false);
  expect(canAccessRoute('REPORTER', '/reports/new')).toBe(true);
  expect(canAccessRoute('REPORTER', '/dashboard')).toBe(false);

  expect(canViewReporterPhone('OPERATOR')).toBe(true);
  expect(canViewReporterPhone('COMMANDER')).toBe(true);
  expect(canViewReporterPhone('RESPONDER')).toBe(false);
  expect(canViewReporterPhone('ADMIN')).toBe(false);

  expect(canViewResponseTimeMetrics('COMMANDER')).toBe(true);
  expect(canViewResponseTimeMetrics('ADMIN')).toBe(true);
  expect(canViewResponseTimeMetrics('OPERATOR')).toBe(false);
});

test('api-client parses Backend AllExceptionsFilter envelope with error field and array message', async () => {
  const client = createApiClient({
    baseUrl: '/api/v1',
    fetcher: async () =>
      Response.json(
        {
          success: false,
          statusCode: 400,
          error: 'VALIDATION_FAILED',
          message: ['Trường title không được trống', 'Tọa độ không hợp lệ'],
          requestId: 'req-123',
          timestamp: '2026-12-02T00:00:00.000Z',
          path: '/api/v1/incidents',
        },
        { status: 400 },
      ),
  });

  await expect(client.request('/incidents', { auth: false })).rejects.toMatchObject({
    statusCode: 400,
    code: 'VALIDATION_FAILED',
    message: 'Trường title không được trống; Tọa độ không hợp lệ',
    requestId: 'req-123',
  });
});

test('resolveRealtimeEventTarget maps realtime events to role-permitted routes and blocks unsafe links', () => {
  expect(
    resolveRealtimeEventTarget(
      SOCKET_EVENTS.ALERT_CREATED,
      {
        eventId: 'e-a1',
        occurredAt: '2026-12-26T00:00:00.000Z',
        alertId: 'a1',
        source: 'REPORTER',
        priority: 'CRITICAL',
        location: { lat: 10.76, lng: 106.66 },
        summary: 'Cháy tầng 1',
        receivedAt: '2026-12-26T00:00:00.000Z',
      },
      'OPERATOR',
    )?.href,
  ).toBe('/alerts');

  expect(
    resolveRealtimeEventTarget(
      SOCKET_EVENTS.ALERT_CREATED,
      {
        eventId: 'e-a2',
        occurredAt: '2026-12-26T00:00:00.000Z',
        alertId: 'a2',
        source: 'REPORTER',
        location: { lat: 10.76, lng: 106.66 },
        summary: 'Không có quyền',
        receivedAt: '2026-12-26T00:00:00.000Z',
      },
      'RESPONDER',
    ),
  ).toBeNull();

  expect(
    resolveRealtimeEventTarget(
      SOCKET_EVENTS.DISPATCH_ASSIGNED,
      {
        eventId: 'e-d1',
        occurredAt: '2026-12-26T00:00:00.000Z',
        dispatchId: 'disp-1',
        incidentId: 'inc-1',
        incidentCode: 'INC-20261226-0001',
        unitId: 'u1',
        type: 'FIRE',
        priority: 'HIGH',
        location: { lat: 10.76, lng: 106.66 },
      },
      'RESPONDER',
    )?.href,
  ).toBe('/my-tasks/disp-1');

  expect(
    resolveRealtimeEventTarget(
      SOCKET_EVENTS.SLA_BREACHED,
      {
        eventId: 'e-s1',
        occurredAt: '2026-12-26T00:00:00.000Z',
        kind: 'DISPATCH',
        incidentId: 'inc-77',
        priority: 'HIGH',
        dueAt: '2026-12-26T00:05:00.000Z',
        overdueMinutes: 4,
      },
      'COMMANDER',
    )?.href,
  ).toBe('/incidents/inc-77');

  expect(
    resolveRealtimeEventTarget(
      SOCKET_EVENTS.NOTIFICATION_CREATED,
      {
        eventId: 'e-n1',
        occurredAt: '2026-12-26T00:00:00.000Z',
        notificationId: 'noti-1',
        type: 'INCIDENT_RESOLVED',
        title: 'Sự cố đã xử lý xong',
        link: '//evil.example/phish',
      },
      'OPERATOR',
    ),
  ).toMatchObject({ href: '/notifications', notificationId: 'noti-1' });
});

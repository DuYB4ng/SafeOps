import { expect, test } from '@playwright/test';
import {
  createDebouncedInvalidator,
  createEventDeduplicator,
  getInvalidationKeys,
} from '../src/lib/realtime/event-handlers';
import {
  canAccessRoute,
  canViewReporterPhone,
  canViewResponseTimeMetrics,
} from '../src/lib/permissions';
import { createApiClient } from '../src/services/api-client';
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
    ['map'],
    ['my-tasks'],
    ['reports'],
    ['dashboard'],
  ]);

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
  ).toEqual([['incidents', 'inc-99'], ['my-tasks'], ['units'], ['map']]);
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

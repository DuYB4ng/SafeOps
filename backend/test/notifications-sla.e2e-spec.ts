import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { randomUUID } from 'node:crypto';
import { io, Socket } from 'socket.io-client';
import type { Server } from 'socket.io';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/bootstrap/setup-app';
import {
  AlertSource,
  AlertStatus,
  IncidentPriority as P,
  IncidentStatus as I,
  NotificationType as N,
  UnitStatus,
  UnitType,
  UserRole as R,
} from '../src/common/enums';
import { DomainEvents, type AlertCreatedEvent } from '../src/common/events/domain-events';
import { Alert } from '../src/modules/alerts/entities/alert.entity';
import { AlertSlaService } from '../src/modules/alerts/alert-sla.service';
import { IncidentSlaService } from '../src/modules/incidents/incident-sla.service';
import { Incident } from '../src/modules/incidents/entities/incident.entity';
import { IncidentType } from '../src/modules/incident-types/entities/incident-type.entity';
import { Notification } from '../src/modules/notifications/entities/notification.entity';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { RealtimeGateway } from '../src/modules/realtime/realtime.gateway';
import { SLA_MINUTES } from '../src/modules/sla/sla.constants';
import { SlaService } from '../src/modules/sla/sla.service';
import { Unit } from '../src/modules/units/entities/unit.entity';
import { User } from '../src/modules/users/entities/user.entity';
import { UsersService } from '../src/modules/users/users.service';

type Account = {
  id: string;
  token: string;
  socket: Socket;
  received: { name: string; payload: Record<string, unknown> }[];
};
type Item = {
  id: string;
  type: N;
  title: string;
  body: string | null;
  link: string | null;
  isRead: boolean;
  createdAt: string;
};
type Envelope<T> = {
  data: T;
  meta: { total: number; totalPages: number; page: number; limit: number };
};

describe('E8 notifications and SLA (isolated PostgreSQL / HTTP / Socket.IO)', () => {
  let app: INestApplication;
  let db: DataSource;
  let url: string;
  let typeId: string;
  let operator: Account;
  let commander: Account;
  let reporter: Account;
  let responder: Account;
  let admin: Account;
  let inactive: Account;
  let deleted: Account;
  const accounts: Account[] = [];
  const alertIds: string[] = [];
  const incidentIds: string[] = [];
  const now = new Date('2020-01-01T12:00:00.000Z');
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60000);
  const body = <T>(response: { body: unknown }) => response.body as Envelope<T>;
  const http = (method: 'get' | 'patch' | 'post', path: string, actor = reporter) =>
    request(url)[method](`/api/v1${path}`).auth(actor.token, { type: 'bearer' });
  const notices = (actor: Account) =>
    actor.received.filter((item) => item.name === 'notification.created');

  async function account(role: R, unitId: string | null = null): Promise<Account> {
    const user = await db.manager.save(
      db.manager.create(User, {
        email: `e8-${randomUUID()}@example.test`,
        fullName: 'E8 user',
        phone: '0912345678',
        passwordHash: 'unused-real-jwt-fixture',
        isActive: true,
        role,
        unitId,
      }),
    );
    const token = await app.get(JwtService).signAsync({ sub: user.id });
    const socket = io(url, {
      autoConnect: false,
      transports: ['websocket'],
      auth: { token },
      reconnection: false,
    });
    const result: Account = { id: user.id, token, socket, received: [] };
    accounts.push(result);
    socket.onAny((name: string, payload: Record<string, unknown>) => {
      if (name !== 'test.flush') result.received.push({ name, payload });
    });
    socket.on('test.flush', (ack: () => void) => ack());
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('connect_error', reject);
      socket.connect();
    });
    return result;
  }
  async function flush() {
    await (app.get(RealtimeGateway).server as unknown as Server)
      .timeout(3000)
      .emitWithAck('test.flush');
  }
  async function notification(actor: Account, isRead = false, createdAt = now) {
    return db.manager.save(
      db.manager.create(Notification, {
        userId: actor.id,
        type: N.REPORT_UPDATED,
        title: 'Offline notice',
        body: null,
        link: '/alerts',
        isRead,
        createdAt,
      }),
    );
  }
  async function alert(priority: P | null = P.HIGH, extra: Partial<Alert> = {}) {
    const item = await db.manager.save(
      db.manager.create(Alert, {
        source: AlertSource.REPORTER,
        reporterId: reporter.id,
        status: AlertStatus.NEW,
        description: 'Private report 0912345678',
        latitude: 10.7625,
        longitude: 106.66,
        incidentTypeId: typeId,
        priority,
        receivedAt: ago(200),
        ...extra,
      }),
    );
    alertIds.push(item.id);
    return item;
  }
  async function incident(extra: Partial<Incident> = {}) {
    const item = await db.manager.save(
      db.manager.create(Incident, {
        code: `E8-${randomUUID().slice(0, 18)}`,
        title: 'SLA incident',
        createdById: operator.id,
        incidentTypeId: typeId,
        priority: P.HIGH,
        status: I.CONFIRMED,
        latitude: 10.7625,
        longitude: 106.66,
        confirmedAt: ago(200),
        ...extra,
      }),
    );
    incidentIds.push(item.id);
    return item;
  }

  beforeAll(async () => {
    if (process.env.SAFEOPS_E4_TEST_ISOLATED !== '1')
      throw new Error('Use isolated PostgreSQL runner');
    app = (
      await Test.createTestingModule({ imports: [AppModule] }).compile()
    ).createNestApplication();
    setupApp(app);
    await app.listen(0, '127.0.0.1');
    url = await app.getUrl();
    db = app.get(DataSource);
    const unit = await db.manager.save(
      db.manager.create(Unit, {
        name: `E8 ${randomUUID()}`,
        type: UnitType.SECURITY,
        status: UnitStatus.AVAILABLE,
      }),
    );
    typeId = (
      await db.manager.save(
        db.manager.create(IncidentType, {
          code: `E8_${randomUUID()}`,
          name: 'E8 type',
          isActive: true,
          suggestedUnitTypes: [UnitType.SECURITY],
        }),
      )
    ).id;
    operator = await account(R.OPERATOR);
    commander = await account(R.COMMANDER);
    reporter = await account(R.REPORTER);
    responder = await account(R.RESPONDER, unit.id);
    admin = await account(R.ADMIN);
    inactive = await account(R.OPERATOR);
    deleted = await account(R.COMMANDER);
    inactive.socket.disconnect();
    deleted.socket.disconnect();
    await db.manager.update(User, inactive.id, { isActive: false });
    await db.manager.softDelete(User, deleted.id);
  }, 30000);
  beforeEach(() => {
    for (const actor of accounts) actor.received.length = 0;
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    // Only this suite's fixtures in the explicitly isolated DB, using normal soft delete.
    if (alertIds.length) await db.manager.softDelete(Alert, alertIds.splice(0));
    if (incidentIds.length) await db.manager.softDelete(Incident, incidentIds.splice(0));
  });
  afterAll(async () => {
    for (const actor of accounts) actor.socket.disconnect();
    await app?.close();
  });

  it('requires JWT on all four endpoints and rejects invalid sessions', async () => {
    for (const [method, path] of [
      ['get', '/notifications'],
      ['get', '/notifications/unread-count'],
      ['patch', `/notifications/${randomUUID()}/read`],
      ['post', '/notifications/mark-all-read'],
    ] as const) {
      await request(url)[method](`/api/v1${path}`).expect(401);
      await http(method, path, inactive).expect(401);
    }
    await http('get', '/notifications', deleted).expect(401);
  });

  it.each([R.REPORTER, R.OPERATOR, R.COMMANDER, R.ADMIN, R.RESPONDER])(
    'allows %s to read only their own inbox/count',
    async (role) => {
      const actor = {
        REPORTER: reporter,
        OPERATOR: operator,
        COMMANDER: commander,
        ADMIN: admin,
        RESPONDER: responder,
      }[role];
      const own = await notification(actor);
      const response = await http('get', '/notifications', actor).expect(200);
      const items = body<Item[]>(response).data;
      expect(items.some((item) => item.id === own.id)).toBe(true);
      for (const item of items) {
        await expect(
          db.manager.findOneByOrFail(Notification, { id: item.id }),
        ).resolves.toMatchObject({ userId: actor.id });
        expect(Object.keys(item).sort()).toEqual(
          ['id', 'type', 'title', 'body', 'link', 'isRead', 'createdAt'].sort(),
        );
      }
      const responseCount = await http('get', '/notifications/unread-count', actor).expect(200);
      expect(body<{ count: number }>(responseCount).data.count).toBe(
        await db.manager.countBy(Notification, { userId: actor.id, isRead: false }),
      );
    },
  );

  it('paginates deterministically, parses false correctly, and supports read/empty pages', async () => {
    const actor = await account(R.REPORTER);
    const a = await notification(actor);
    const b = await notification(actor);
    const read = await notification(actor, true);
    const first = body<Item[]>(
      await http('get', '/notifications?page=1&limit=1&isRead=false', actor).expect(200),
    );
    const second = body<Item[]>(
      await http('get', '/notifications?page=2&limit=1&isRead=false', actor).expect(200),
    );
    expect(first.meta).toMatchObject({ total: 2, totalPages: 2, page: 1, limit: 1 });
    expect([first.data[0].id, second.data[0].id]).toEqual([a.id, b.id].sort().reverse());
    expect(
      body<Item[]>(await http('get', '/notifications?isRead=true', actor).expect(200)).data.map(
        (item) => item.id,
      ),
    ).toEqual([read.id]);
    expect(
      body<Item[]>(await http('get', '/notifications?page=99', actor).expect(200)).data,
    ).toEqual([]);
    const empty = await account(R.REPORTER);
    expect(body<Item[]>(await http('get', '/notifications', empty).expect(200)).meta.total).toBe(0);
  });

  it.each([
    'page=0',
    'page=1.5',
    'limit=101',
    'limit=0',
    'isRead=0',
    'isRead=FALSE',
    'isRead=',
    'isRead=true&isRead=false',
    `userId=${randomUUID()}`,
  ])('rejects invalid or foreign-scope query %s', async (query) => {
    expect((await http('get', `/notifications?${query}`).expect(400)).body).toMatchObject({
      error: 'VALIDATION_FAILED',
    });
  });

  it('marks own notifications idempotently, refuses foreign IDs, and mark-all cannot change another inbox', async () => {
    const own = await notification(reporter);
    const foreign = await notification(commander);
    await http('patch', '/notifications/not-a-uuid/read').expect(400);
    await http('patch', `/notifications/${randomUUID()}/read`).expect(404);
    expect(
      (await http('patch', `/notifications/${foreign.id}/read`).expect(403)).body,
    ).toMatchObject({ error: 'FORBIDDEN_SCOPE' });
    for (let i = 0; i < 2; i++)
      expect(
        body<Item>(await http('patch', `/notifications/${own.id}/read`).expect(200)).data.isRead,
      ).toBe(true);
    const remaining = await db.manager.countBy(Notification, {
      userId: reporter.id,
      isRead: false,
    });
    expect(
      body<{ updatedCount: number }>(await http('post', '/notifications/mark-all-read').expect(200))
        .data.updatedCount,
    ).toBe(remaining);
    expect(
      body<{ updatedCount: number }>(await http('post', '/notifications/mark-all-read').expect(200))
        .data.updatedCount,
    ).toBe(0);
    await expect(
      db.manager.findOneByOrFail(Notification, { id: foreign.id }),
    ).resolves.toMatchObject({ isRead: false });
    await flush();
    expect(notices(reporter)).toEqual([]);
  });

  it('persists urgent alerts only for active Operators, with no sensitive content in notifications', async () => {
    const id = (await alert()).id;
    const event: AlertCreatedEvent = {
      eventId: randomUUID(),
      occurredAt: new Date().toISOString(),
      alertId: id,
      source: AlertSource.REPORTER,
      priority: P.HIGH,
      location: { lat: 10, lng: 106 },
      summary: 'Sensitive 0912345678',
      receivedAt: now.toISOString(),
    };
    await app.get(EventEmitter2).emitAsync(DomainEvents.ALERT_CREATED, event);
    await flush();
    expect(notices(operator)).toHaveLength(1);
    for (const actor of [commander, reporter, responder, admin]) expect(notices(actor)).toEqual([]);
    expect(await db.manager.countBy(Notification, { userId: inactive.id })).toBe(0);
    expect(await db.manager.countBy(Notification, { userId: deleted.id })).toBe(0);
    const stored = await db.manager.findOneByOrFail(Notification, {
      id: notices(operator)[0].payload.notificationId as string,
    });
    expect(stored).toMatchObject({ userId: operator.id, type: N.ALERT_HIGH_PRIORITY });
    expect(JSON.stringify(notices(operator))).not.toContain('0912345678');
    operator.received.length = 0;
    await app.get(EventEmitter2).emitAsync(DomainEvents.ALERT_CREATED, {
      ...event,
      eventId: randomUUID(),
      priority: P.MEDIUM,
    });
    await flush();
    expect(notices(operator)).toEqual([]);
  });

  it('notifies the Reporter after a real dismissal/merge and links to the scoped report', async () => {
    const a = await alert();
    await http('post', `/alerts/${a.id}/dismiss`, operator)
      .send({ reason: 'Private 0912345678' })
      .expect(200);
    const b = await alert();
    const target = await incident();
    await http('post', `/alerts/${b.id}/merge`, operator)
      .send({ targetIncidentId: target.id })
      .expect(200);
    await flush();
    expect(notices(reporter)).toHaveLength(2);
    for (const [index, expected] of [a.id, b.id].entries()) {
      const notice = await db.manager.findOneByOrFail(Notification, {
        id: notices(reporter)[index].payload.notificationId as string,
      });
      expect(notice).toMatchObject({
        userId: reporter.id,
        type: N.REPORT_UPDATED,
        link: `/${expected}`,
      });
      await http('get', `/alerts/${expected}`).expect(200);
    }
    expect(JSON.stringify(notices(reporter))).not.toContain('0912345678');
  });

  it.each(Object.values(P))(
    'uses the exact %s SLA thresholds with no breach at equality',
    async (priority) => {
      const a = await alert(priority, { receivedAt: ago(SLA_MINUTES[priority].CONFIRM) });
      const i = await incident({ priority, confirmedAt: ago(SLA_MINUTES[priority].DISPATCH) });
      await app.get(SlaService).scan(now);
      expect(
        (await db.manager.findOneByOrFail(Alert, { id: a.id })).confirmSlaBreachedAt,
      ).toBeNull();
      expect(
        (await db.manager.findOneByOrFail(Incident, { id: i.id })).dispatchSlaBreachedAt,
      ).toBeNull();
      await app.get(SlaService).scan(new Date(now.getTime() + 1));
      expect(
        (await db.manager.findOneByOrFail(Alert, { id: a.id })).confirmSlaBreachedAt,
      ).toBeTruthy();
      expect(
        (await db.manager.findOneByOrFail(Incident, { id: i.id })).dispatchSlaBreachedAt,
      ).toBeTruthy();
      await flush();
      for (const actor of [operator, commander]) {
        expect(actor.received.filter((item) => item.name === 'sla.breached')).toHaveLength(2);
        expect(notices(actor)).toHaveLength(2);
        for (const event of notices(actor))
          await expect(
            db.manager.findOneBy(Notification, { id: event.payload.notificationId as string }),
          ).resolves.toMatchObject({ userId: actor.id, type: N.SLA_BREACHED });
      }
      for (const actor of [reporter, responder, admin]) expect(actor.received).toEqual([]);
    },
  );

  it('uses MEDIUM for unclassified alerts and ignores stopped clocks, terminal and soft-deleted records', async () => {
    const fallback = await alert(null, { receivedAt: ago(16) });
    const safe = await alert(null, { receivedAt: ago(14) });
    const dismissed = await alert(P.CRITICAL, { status: AlertStatus.DISMISSED });
    const removed = await alert(P.CRITICAL, { deletedAt: ago(1) });
    const completed = await alert(P.CRITICAL, { confirmSlaBreachedAt: ago(2) });
    const stopped = await incident({ firstDispatchedAt: ago(180) });
    const reopenedAfterDispatch = await incident({
      firstDispatchedAt: ago(190),
      status: I.CONFIRMED,
    });
    const fresh = await incident({ status: I.NEW, confirmedAt: null });
    const terminal = await incident({ status: I.CANCELLED });
    const removedIncident = await incident({ deletedAt: ago(1) });
    await app.get(SlaService).scan(now);
    expect(
      (await db.manager.findOneByOrFail(Alert, { id: fallback.id })).confirmSlaBreachedAt,
    ).toEqual(now);
    for (const item of [safe, dismissed])
      expect(
        (await db.manager.findOneByOrFail(Alert, { id: item.id })).confirmSlaBreachedAt,
      ).toBeNull();
    expect(
      (await db.manager.findOneOrFail(Alert, { where: { id: removed.id }, withDeleted: true }))
        .confirmSlaBreachedAt,
    ).toBeNull();
    expect(
      (await db.manager.findOneByOrFail(Alert, { id: completed.id })).confirmSlaBreachedAt,
    ).toEqual(ago(2));
    for (const item of [stopped, reopenedAfterDispatch, fresh, terminal])
      expect(
        (await db.manager.findOneByOrFail(Incident, { id: item.id })).dispatchSlaBreachedAt,
      ).toBeNull();
    expect(
      (
        await db.manager.findOneOrFail(Incident, {
          where: { id: removedIncident.id },
          withDeleted: true,
        })
      ).dispatchSlaBreachedAt,
    ).toBeNull();
  });

  it('claims each breach once across concurrent scans and retains the flag/clock after real reopen', async () => {
    const item = await incident();
    const a = await alert();
    await Promise.all([app.get(SlaService).scan(now), app.get(SlaService).scan(now)]);
    await app.get(SlaService).scan(new Date(now.getTime() + 60000));
    await flush();
    expect(notices(operator)).toHaveLength(2);
    expect(notices(commander)).toHaveLength(2);
    for (const actor of [operator, commander])
      expect(actor.received.filter((event) => event.name === 'sla.breached')).toHaveLength(2);
    await db.manager.update(Incident, item.id, {
      status: I.CLOSED,
      resolutionNote: 'Previously closed',
      closedAt: ago(1),
      resolvedAt: ago(2),
    });
    await http('post', `/incidents/${item.id}/reopen`, commander)
      .send({ reason: 'Reopen test' })
      .expect(200);
    await app.get(SlaService).scan(new Date(now.getTime() + 120000));
    const reopened = await db.manager.findOneByOrFail(Incident, { id: item.id });
    expect(reopened.confirmedAt).toEqual(item.confirmedAt);
    expect(reopened.dispatchSlaBreachedAt).toEqual(now);
    expect((await db.manager.findOneByOrFail(Alert, { id: a.id })).confirmSlaBreachedAt).toEqual(
      now,
    );
    await flush();
    expect(notices(operator)).toHaveLength(2);
  });

  it('rolls back both breach flag and notification on failure, emits nothing, and retries successfully', async () => {
    const item = await incident();
    const service = app.get(NotificationsService);
    const original = service.record.bind(service);
    jest.spyOn(service, 'record').mockImplementationOnce(async (...args) => {
      await original(...args);
      throw new Error('Injected failure after notification INSERT');
    });
    await expect(app.get(SlaService).scan(now)).rejects.toThrow('Injected failure');
    expect(
      (await db.manager.findOneByOrFail(Incident, { id: item.id })).dispatchSlaBreachedAt,
    ).toBeNull();
    expect(
      await db.manager.countBy(Notification, {
        link: `/incidents/${item.id}`,
        type: N.SLA_BREACHED,
      }),
    ).toBe(0);
    await flush();
    for (const actor of accounts) expect(actor.received).toEqual([]);
    await app.get(SlaService).scan(now);
    await flush();
    expect(notices(operator)).toHaveLength(1);
    expect(notices(commander)).toHaveLength(1);
  });

  it('skips a locked incident, then rechecks its updated clock after the concurrent dispatch commits', async () => {
    const item = await incident();
    const runner = db.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      await runner.manager.findOne(Incident, {
        where: { id: item.id },
        lock: { mode: 'pessimistic_write' },
      });
      await app.get(SlaService).scan(now);
      await runner.manager.update(Incident, item.id, {
        firstDispatchedAt: ago(1),
        status: I.DISPATCHED,
      });
      await runner.commitTransaction();
    } finally {
      if (runner.isTransactionActive) await runner.rollbackTransaction();
      await runner.release();
    }
    await app.get(SlaService).scan(now);
    expect(
      (await db.manager.findOneByOrFail(Incident, { id: item.id })).dispatchSlaBreachedAt,
    ).toBeNull();
    await flush();
    expect(notices(operator)).toEqual([]);
  });

  it('processes more than one batch without losing or duplicating violations', async () => {
    for (let n = 0; n < 101; n++) await alert(P.LOW);
    await app.get(SlaService).scan(now);
    await flush();
    expect(notices(operator)).toHaveLength(101);
    expect(notices(commander)).toHaveLength(101);
    expect(new Set(notices(operator).map((item) => item.payload.notificationId)).size).toBe(101);
  }, 30000);

  it('runs through the real Nest cron scheduler and exposes persisted SLA flags through scoped REST', async () => {
    const a = await alert(P.CRITICAL, { receivedAt: new Date(Date.now() - 3 * 60000) });
    const i = await incident({
      priority: P.CRITICAL,
      confirmedAt: new Date(Date.now() - 6 * 60000),
    });
    const scheduled = new SlaService(
      db,
      app.get(AlertSlaService),
      app.get(IncidentSlaService),
      app.get(UsersService),
      app.get(NotificationsService),
      app.get(EventEmitter2),
      new ConfigService({ app: { slaCheckIntervalSeconds: 1 } }),
    );
    const scheduler = await Test.createTestingModule({
      imports: [ScheduleModule.forRoot()],
      providers: [{ provide: SlaService, useValue: scheduled }],
    }).compile();
    let timer: NodeJS.Timeout | undefined;
    let onNotice: ((event: { link?: string }) => void) | undefined;
    const received = new Promise<void>((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('Cron did not deliver a real notification')), 8000);
      onNotice = (event) => {
        if (event.link !== `/incidents/${i.id}`) return;
        clearTimeout(timer);
        resolve();
      };
      operator.socket.on('notification.created', onNotice);
    });
    try {
      await scheduler.init();
      await received;
      const alerts = body<(Item & { confirmSlaBreachedAt: string | null })[]>(
        await http('get', '/alerts?limit=100', operator).expect(200),
      );
      expect(alerts.data.find((item) => item.id === a.id)?.confirmSlaBreachedAt).toEqual(
        expect.any(String),
      );
      const incidents = body<(Item & { dispatchSlaBreachedAt: string | null })[]>(
        await http('get', '/incidents?limit=100', operator).expect(200),
      );
      expect(incidents.data.find((item) => item.id === i.id)?.dispatchSlaBreachedAt).toEqual(
        expect.any(String),
      );
      await http('get', `/incidents/${i.id}`, reporter).expect(403);
    } finally {
      clearTimeout(timer);
      if (onNotice) operator.socket.off('notification.created', onNotice);
      await scheduler.close();
    }
  }, 15000);
});

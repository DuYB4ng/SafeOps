import { INestApplication } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import { hash } from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { io, Socket } from 'socket.io-client';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/bootstrap/setup-app';
import {
  AlertSource,
  AlertStatus,
  DispatchStatus as D,
  IncidentPriority as P,
  IncidentStatus as I,
  LogAction,
  NotificationType,
  UnitStatus,
  UnitType,
  UserRole as R,
} from '../src/common/enums';
import {
  DomainEvents,
  IncidentCreatedEvent,
  IncidentUpdatedEvent,
} from '../src/common/events/domain-events';
import { Alert } from '../src/modules/alerts/entities/alert.entity';
import { Dispatch } from '../src/modules/dispatch/entities/dispatch.entity';
import { IncidentLog } from '../src/modules/incident-logs/entities/incident-log.entity';
import { IncidentLogsService } from '../src/modules/incident-logs/incident-logs.service';
import { IncidentType } from '../src/modules/incident-types/entities/incident-type.entity';
import { IncidentAttachment } from '../src/modules/incidents/entities/incident-attachment.entity';
import { Incident } from '../src/modules/incidents/entities/incident.entity';
import { IncidentCodeService } from '../src/modules/incidents/incident-code.service';
import { IncidentsService } from '../src/modules/incidents/incidents.service';
import { toAuthenticatedUser } from '../src/modules/auth/types/authenticated-user';
import { Notification } from '../src/modules/notifications/entities/notification.entity';
import {
  NOTIFICATION_CREATED,
  NotificationCreatedEvent,
} from '../src/modules/notifications/incident-notifications.module';
import { Unit } from '../src/modules/units/entities/unit.entity';
import { User } from '../src/modules/users/entities/user.entity';

interface Pair {
  accessToken: string;
  user: { id: string; role: R; unitId: string | null };
}
interface Detail {
  id: string;
  code: string;
  title: string;
  status: I;
  priority: P;
  version: number;
  description: string | null;
  confirmedAt: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  firstDispatchedAt: string | null;
  dispatchSlaBreachedAt: string | null;
  reporter: { id: string; fullName: string; phone: string | null } | null;
  allowedActions: string[];
  dispatches: { id: string; status: D }[];
  attachments: { id: string }[];
}
interface Envelope<T> {
  success: boolean;
  data: T;
  error?: string;
  meta: { total: number; page: number; limit: number; totalPages: number };
}
const data = <T>(response: request.Response): T => (response.body as Envelope<T>).data;

describe('E4 Incident HTTP, audit, concurrency and Socket.IO on PostgreSQL 16', () => {
  let app: INestApplication;
  let db: DataSource;
  let emitter: EventEmitter2;
  let url: string;
  let type: IncidentType;
  let inactive: IncidentType;
  let unit: Unit;
  let foreignReporter: Pair;
  let foreignResponder: Pair;
  let scopeIncident: Detail;
  let passwordHash: string;
  const password = 'E4-test-only-password!';
  const marker = randomUUID();
  const pairs = new Map<R, Pair>();
  const sockets: Socket[] = [];
  const updated: IncidentUpdatedEvent[] = [];
  const committed: boolean[] = [];
  const notificationsCommitted: boolean[] = [];
  const pair = (role: R) => pairs.get(role)!;

  function http(method: 'get' | 'post' | 'patch' | 'delete', route: string, identity?: R | Pair) {
    const req = request(url)[method](`/api/v1${route}`);
    const who = typeof identity === 'string' ? pair(identity) : identity;
    return who ? req.set('Authorization', `Bearer ${who.accessToken}`) : req;
  }

  async function account(role: R, unitId: string | null = null): Promise<Pair> {
    const repository = db.getRepository(User);
    const user = await repository.save(
      repository.create({
        email: `e4-${randomUUID()}@example.test`,
        fullName: `E4 ${role}`,
        passwordHash,
        role,
        unitId,
        isActive: true,
        phone: role === R.REPORTER ? '0901234567' : null,
      }),
    );
    return data<Pair>(
      await request(url)
        .post('/api/v1/auth/login')
        .send({ email: user.email, password })
        .expect(200),
    );
  }

  async function newUnit(): Promise<Unit> {
    const repository = db.getRepository(Unit);
    return repository.save(
      repository.create({
        name: `E4 unit ${randomUUID()}`,
        type: UnitType.SECURITY,
        status: UnitStatus.BUSY,
        contactInfo: 'private-unit-contact',
      }),
    );
  }

  function input(extra: Record<string, unknown> = {}) {
    return {
      title: `E4 ${marker} ${randomUUID()}`,
      incidentTypeId: type.id,
      priority: P.HIGH,
      latitude: 10.7,
      longitude: 106.6,
      ...extra,
    };
  }

  async function create(extra: Record<string, unknown> = {}, role = R.OPERATOR): Promise<Detail> {
    return data<Detail>(await http('post', '/incidents', role).send(input(extra)).expect(201));
  }

  async function fixture(status: I, reporterId?: string): Promise<Detail> {
    const item = await create();
    await db
      .getRepository(Incident)
      .update(item.id, { status, ...(reporterId ? { reporterId } : {}) });
    return data<Detail>(await http('get', `/incidents/${item.id}`, R.OPERATOR).expect(200));
  }

  async function dispatch(incidentId: string, status: D, assignedUnit?: Unit): Promise<Dispatch> {
    const owner = assignedUnit ?? (await newUnit());
    const repository = db.getRepository(Dispatch);
    return repository.save(
      repository.create({
        incidentId,
        unitId: owner.id,
        assignedById: pair(R.OPERATOR).user.id,
        status,
      }),
    );
  }

  async function connect(identity: Pair): Promise<Socket> {
    const socket = io(url, {
      auth: { token: identity.accessToken },
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });
    sockets.push(socket);
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Socket connection timeout')), 5000);
      socket.once('connect', () => {
        clearTimeout(timer);
        resolve();
      });
      socket.once('connect_error', (error) => {
        clearTimeout(timer);
        reject(error);
      });
    });
    return socket;
  }

  function once<T>(socket: Socket, name: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const handler = (payload: T) => {
        clearTimeout(timer);
        resolve(payload);
      };
      const timer = setTimeout(() => {
        socket.off(name, handler);
        reject(new Error(`No ${name} event`));
      }, 5000);
      socket.once(name, handler);
    });
  }

  beforeAll(async () => {
    if (process.env.SAFEOPS_E4_TEST_ISOLATED !== '1')
      throw new Error('Use pnpm test:e4:isolated with a disposable database');
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.listen(0, '127.0.0.1');
    db = app.get(DataSource);
    emitter = app.get(EventEmitter2);
    url = await app.getUrl();
    passwordHash = await hash(password, 10);
    unit = await newUnit();
    for (const role of Object.values(R))
      pairs.set(role, await account(role, role === R.RESPONDER ? unit.id : null));
    foreignReporter = await account(R.REPORTER);
    foreignResponder = await account(R.RESPONDER, (await newUnit()).id);
    const types = db.getRepository(IncidentType);
    const typeCodeSuffix = marker.replaceAll('-', '').toUpperCase();
    type = await types.save(
      types.create({ code: `E4_${typeCodeSuffix}`, name: 'E4 active type', isActive: true }),
    );
    inactive = await types.save(
      types.create({ code: `E4_OFF_${typeCodeSuffix}`, name: 'E4 inactive type', isActive: false }),
    );
    // eslint-disable-next-line @typescript-eslint/no-misused-promises -- EventEmitter2.emitAsync awaits this test listener.
    emitter.on(DomainEvents.INCIDENT_CREATED, async (event: IncidentCreatedEvent) => {
      committed.push(await db.getRepository(Incident).existsBy({ id: event.incidentId }));
      committed.push(
        (await db.getRepository(IncidentLog).countBy({ incidentId: event.incidentId })) > 0,
      );
    });
    emitter.on(DomainEvents.INCIDENT_UPDATED, (event: IncidentUpdatedEvent) => {
      updated.push(event);
    });
    // eslint-disable-next-line @typescript-eslint/no-misused-promises -- EventEmitter2.emitAsync awaits the committed-DB check.
    emitter.on(NOTIFICATION_CREATED, async (event: NotificationCreatedEvent) => {
      notificationsCommitted.push(
        await db
          .getRepository(Notification)
          .existsBy({ id: event.notificationId, userId: event.userId }),
      );
    });
    scopeIncident = await fixture(I.CONFIRMED, pair(R.REPORTER).user.id);
    await dispatch(scopeIncident.id, D.ASSIGNED, unit);
  }, 30000);

  afterAll(async () => {
    for (const socket of sockets) socket.disconnect();
    if (app) await app.close();
  });

  it('requires JWT and rejects every write route for REPORTER/RESPONDER/ADMIN', async () => {
    await http('get', '/incidents').expect(401);
    for (const role of [R.REPORTER, R.RESPONDER, R.ADMIN]) {
      for (const [method, path] of [
        ['post', '/incidents'],
        ['patch', `/incidents/${scopeIncident.id}`],
        ['patch', `/incidents/${scopeIncident.id}/priority`],
        ['post', `/incidents/${scopeIncident.id}/confirm`],
        ['post', `/incidents/${scopeIncident.id}/close`],
        ['post', `/incidents/${scopeIncident.id}/cancel`],
        ['post', `/incidents/${scopeIncident.id}/reopen`],
      ] as const)
        await http(method, path, role).send({}).expect(403);
    }
    await http('post', `/incidents/${scopeIncident.id}/reopen`, R.OPERATOR)
      .send({ reason: 'test' })
      .expect(403);
  });

  it('creates NEW with server-owned fields, UUIDv7, safe response and committed audit', async () => {
    const item = await create({ title: '  trimmed title  ' }, R.COMMANDER);
    expect(item).toMatchObject({
      title: 'trimmed title',
      status: I.NEW,
      version: 1,
      reporter: null,
    });
    expect(item.id[14]).toBe('7');
    expect(item.code).toMatch(/^INC-\d{8}-\d{4}$/);
    expect(item.allowedActions).toEqual(expect.arrayContaining(['CONFIRM', 'CANCEL', 'UPDATE']));
    expect(JSON.stringify(item)).not.toContain('passwordHash');
    expect(committed.length).toBeGreaterThan(0);
    expect(committed.every(Boolean)).toBe(true);
  });

  it('allocates unique daily codes under concurrent real HTTP creates and never reuses soft-deleted codes', async () => {
    const rows = await Promise.all(Array.from({ length: 8 }, () => create()));
    expect(new Set(rows.map((row) => row.code)).size).toBe(8);
    const last = rows.sort((a, b) => a.code.localeCompare(b.code)).at(-1)!;
    await db.getRepository(Incident).softDelete(last.id);
    const next = await create();
    expect(Number(next.code.slice(-4))).toBeGreaterThan(Number(last.code.slice(-4)));
    await http('get', `/incidents/${last.id}`, R.ADMIN).expect(404);
  });

  it('reports daily capacity exhaustion without creating another code or table', async () => {
    await expect(
      db.transaction(async (manager) => {
        const repo = manager.getRepository(Incident);
        await repo.save(
          repo.create({
            code: 'INC-19990101-9999',
            title: 'capacity fixture',
            incidentTypeId: type.id,
            priority: P.LOW,
            latitude: 10,
            longitude: 106,
            createdById: pair(R.OPERATOR).user.id,
          }),
        );
        await app.get(IncidentCodeService).next(manager, new Date('1999-01-01T03:00:00Z'));
      }),
    ).rejects.toMatchObject({
      response: { code: 'INCIDENT_CODE_EXHAUSTED' },
    });
  });

  it('exports a transaction-aware E3 creator without premature events or nested transactions', async () => {
    const actor = toAuthenticatedUser(
      await db.getRepository(User).findOneByOrFail({ id: pair(R.OPERATOR).user.id }),
    );
    const beforeEvents = committed.length;
    const result = await db.transaction((manager) =>
      app.get(IncidentsService).createFromAlert(manager, input(), actor, {
        alertId: randomUUID(),
        reporterId: pair(R.REPORTER).user.id,
      }),
    );
    expect(result.item).toMatchObject({
      status: I.CONFIRMED,
      reporterId: pair(R.REPORTER).user.id,
      confirmedById: actor.id,
    });
    expect(result.item.confirmedAt).toBeInstanceOf(Date);
    expect(result.event.incidentId).toBe(result.item.id);
    expect(committed.length).toBe(beforeEvents);
    expect(await db.getRepository(IncidentLog).countBy({ incidentId: result.item.id })).toBe(1);
  });

  it('rolls back the E3 creator and its audit with the caller transaction', async () => {
    const actor = toAuthenticatedUser(
      await db.getRepository(User).findOneByOrFail({ id: pair(R.OPERATOR).user.id }),
    );
    let id = '';
    await expect(
      db.transaction(async (manager) => {
        const result = await app
          .get(IncidentsService)
          .createFromAlert(manager, input(), actor, { alertId: randomUUID(), reporterId: null });
        id = result.item.id;
        throw new Error('outer workflow rollback');
      }),
    ).rejects.toThrow('outer workflow rollback');
    expect(await db.getRepository(Incident).existsBy({ id })).toBe(false);
    expect(await db.getRepository(IncidentLog).countBy({ incidentId: id })).toBe(0);
  });

  it('rejects the E3 creator outside a transaction or for a non-OPERATOR actor', async () => {
    const actor = toAuthenticatedUser(
      await db.getRepository(User).findOneByOrFail({ id: pair(R.OPERATOR).user.id }),
    );
    const service = app.get(IncidentsService);
    await expect(
      service.createFromAlert(db.manager, input(), actor, {
        alertId: randomUUID(),
        reporterId: null,
      }),
    ).rejects.toThrow('caller transaction');
    await expect(
      db.transaction((manager) =>
        service.createFromAlert(
          manager,
          input(),
          { ...actor, role: R.COMMANDER },
          { alertId: randomUUID(), reporterId: null },
        ),
      ),
    ).rejects.toMatchObject({ response: { code: 'FORBIDDEN_ROLE' } });
  });

  it('validates create types, coordinates, classification, lengths and server-owned fields', async () => {
    for (const extra of [
      { title: ' ' },
      { title: true },
      { title: 'a'.repeat(256) },
      { latitude: 91 },
      { longitude: -181 },
      { latitude: '10.7' },
      { latitude: null },
      { incidentTypeId: 'invalid' },
      { priority: 'URGENT' },
      { status: I.CLOSED },
      { code: 'fake' },
      { reporterId: pair(R.REPORTER).user.id },
      { createdById: pair(R.ADMIN).user.id },
    ])
      await http('post', '/incidents', R.OPERATOR).send(input(extra)).expect(400);
    const response = await http('post', '/incidents', R.OPERATOR)
      .send(input({ incidentTypeId: inactive.id }))
      .expect(422);
    expect(response.body).toMatchObject({ error: 'MISSING_CLASSIFICATION' });
  });

  it('confirms only NEW, rechecks active classification, records actor/time and rejects repeats/stale version', async () => {
    const item = await create();
    const confirmed = data<Detail>(
      await http('post', `/incidents/${item.id}/confirm`, R.COMMANDER)
        .send({ version: item.version })
        .expect(200),
    );
    expect(confirmed.status).toBe(I.CONFIRMED);
    expect(confirmed.confirmedAt).toBeTruthy();
    expect(confirmed.version).toBe(2);
    expect((await db.getRepository(Incident).findOneByOrFail({ id: item.id })).confirmedById).toBe(
      pair(R.COMMANDER).user.id,
    );
    await http('post', `/incidents/${item.id}/confirm`, R.OPERATOR).send({}).expect(409);
    await http('post', `/incidents/${item.id}/confirm`, R.OPERATOR)
      .send({ version: 1 })
      .expect(409);
    const unclassified = await create();
    await db.getRepository(Incident).update(unclassified.id, { incidentTypeId: inactive.id });
    expect(
      (await http('post', `/incidents/${unclassified.id}/confirm`, R.OPERATOR).send({}).expect(422))
        .body,
    ).toMatchObject({ error: 'MISSING_CLASSIFICATION' });
  });

  it('applies own/unit scope to both list and detail before pagination', async () => {
    for (const role of [R.OPERATOR, R.COMMANDER, R.ADMIN, R.REPORTER, R.RESPONDER]) {
      await http('get', `/incidents/${scopeIncident.id}`, role).expect(200);
      const response = await http(
        'get',
        `/incidents?search=${scopeIncident.code}&page=1&limit=1`,
        role,
      ).expect(200);
      expect(data<Detail[]>(response).map((item) => item.id)).toEqual([scopeIncident.id]);
      expect((response.body as Envelope<Detail[]>).meta).toMatchObject({
        total: 1,
        page: 1,
        limit: 1,
      });
    }
    for (const identity of [foreignReporter, foreignResponder]) {
      await http('get', `/incidents/${scopeIncident.id}`, identity).expect(403);
      const response = await http(
        'get',
        `/incidents?search=${scopeIncident.code}`,
        identity,
      ).expect(200);
      expect(data<Detail[]>(response)).toEqual([]);
      expect((response.body as Envelope<Detail[]>).meta.total).toBe(0);
    }
  });

  it('recognizes a linked MERGED reporter without leaking unrelated or deleted Alert ownership', async () => {
    const target = await fixture(I.CONFIRMED, foreignReporter.user.id);
    const alerts = db.getRepository(Alert);
    const linked = await alerts.save(
      alerts.create({
        source: AlertSource.REPORTER,
        reporterId: pair(R.REPORTER).user.id,
        description: 'linked fixture',
        latitude: 10,
        longitude: 106,
        status: AlertStatus.MERGED,
        incidentId: target.id,
      }),
    );
    await http('get', `/incidents/${target.id}`, R.REPORTER).expect(200);
    await alerts.softDelete(linked.id);
    await http('get', `/incidents/${target.id}`, R.REPORTER).expect(403);
  });

  it('filters, paginates and treats search wildcards literally; rejects invalid queries/UUIDs', async () => {
    const item = await create({ title: `literal%_${marker}`, priority: P.CRITICAL });
    const response = await http(
      'get',
      `/incidents?search=${encodeURIComponent(`literal%_${marker}`)}&status=NEW&priority=CRITICAL&typeId=${type.id}&limit=1`,
      R.ADMIN,
    ).expect(200);
    expect(data<Detail[]>(response).map((row) => row.id)).toEqual([item.id]);
    for (const query of [
      'page=0',
      'limit=101',
      'status=BOGUS',
      'priority=invalid',
      'typeId=invalid',
      'startDate=no',
      'startDate=2026-12-31&endDate=2026-01-01',
      'unexpected=1',
    ]) {
      await http('get', `/incidents?${query}`, R.OPERATOR).expect(400);
    }
    await http('get', '/incidents/not-a-uuid', R.OPERATOR).expect(400);
    await http('get', `/incidents/${randomUUID()}`, R.OPERATOR).expect(404);
  });

  it('redacts reporter phone outside OPERATOR/COMMANDER and allowlists nested User/Unit data', async () => {
    for (const role of [R.OPERATOR, R.COMMANDER, R.ADMIN, R.REPORTER, R.RESPONDER]) {
      const response = await http('get', `/incidents/${scopeIncident.id}`, role).expect(200);
      const detail = data<Detail>(response);
      expect(detail.reporter?.phone).toBe(
        role === R.OPERATOR || role === R.COMMANDER ? '0901234567' : null,
      );
      expect(response.text).not.toContain('passwordHash');
      expect(response.text).not.toContain('private-unit-contact');
      if ([R.ADMIN, R.REPORTER, R.RESPONDER].includes(role))
        expect(detail.allowedActions).toEqual([]);
      const list = await http('get', `/incidents?search=${scopeIncident.code}`, role).expect(200);
      expect(list.text).not.toContain('0901234567');
    }
    const files = db.getRepository(IncidentAttachment);
    const file = await files.save(
      files.create({
        incidentId: scopeIncident.id,
        uploadedById: pair(R.OPERATOR).user.id,
        filePath: '/api/v1/uploads/test-fixture',
        originalName: 'evidence.png',
        fileSize: 12,
        mimeType: 'image/png',
      }),
    );
    expect(
      data<Detail>(await http('get', `/incidents/${scopeIncident.id}`, R.ADMIN).expect(200))
        .attachments,
    ).toContainEqual(expect.objectContaining({ id: file.id }));
  });

  it('updates core fields with atomic expected version and old/new audit; prevents priority bypass', async () => {
    const item = await create();
    const updatedItem = data<Detail>(
      await http('patch', `/incidents/${item.id}`, R.OPERATOR)
        .send({
          version: item.version,
          title: 'Updated E4 title',
          description: 'Updated description',
        })
        .expect(200),
    );
    expect(updatedItem.version).toBe(item.version + 1);
    const logs = await db
      .getRepository(IncidentLog)
      .findBy({ incidentId: item.id, action: LogAction.FIELD_UPDATED });
    expect(logs).toHaveLength(2);
    expect(logs).toContainEqual(
      expect.objectContaining({
        fromValue: item.title,
        toValue: 'Updated E4 title',
        metadata: { field: 'title' },
      }),
    );
    await http('patch', `/incidents/${item.id}`, R.OPERATOR)
      .send({ version: updatedItem.version, priority: P.LOW })
      .expect(400);
    await http('patch', `/incidents/${item.id}`, R.OPERATOR)
      .send({ title: 'no version' })
      .expect(400);
    await http('patch', `/incidents/${item.id}`, R.OPERATOR)
      .send({ version: updatedItem.version })
      .expect(400);
    for (const extra of [
      { status: I.CLOSED },
      { title: null },
      { version: '2', title: 'bad' },
      { version: null, title: 'bad' },
    ]) {
      await http('patch', `/incidents/${item.id}`, R.OPERATOR)
        .send({ version: updatedItem.version, ...extra })
        .expect(400);
    }
    const stale = await http('patch', `/incidents/${item.id}`, R.OPERATOR)
      .send({ version: item.version, title: 'stale' })
      .expect(409);
    expect(stale.body).toMatchObject({ error: 'CONCURRENT_MODIFICATION' });
  });

  it('allows exactly one concurrent PATCH with the same version, without lost updates or extra audit', async () => {
    const item = await create();
    const responses = await Promise.all(
      ['A', 'B'].map((title) =>
        http('patch', `/incidents/${item.id}`, R.OPERATOR).send({ version: item.version, title }),
      ),
    );
    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(
      await db
        .getRepository(IncidentLog)
        .countBy({ incidentId: item.id, action: LogAction.FIELD_UPDATED }),
    ).toBe(1);
    expect((await db.getRepository(Incident).findOneByOrFail({ id: item.id })).version).toBe(
      item.version + 1,
    );
  });

  it('requires priority reason/version and emits change with audit; same-value update is a no-op', async () => {
    const item = await create();
    for (const reason of [undefined, '', ' ', null]) {
      const response = await http('patch', `/incidents/${item.id}/priority`, R.OPERATOR)
        .send({ version: item.version, priority: P.CRITICAL, reason })
        .expect(422);
      expect(response.body).toMatchObject({ error: 'REASON_REQUIRED' });
    }
    await http('patch', `/incidents/${item.id}/priority`, R.OPERATOR)
      .send({ priority: P.LOW, reason: 'test' })
      .expect(400);
    const changed = data<Detail>(
      await http('patch', `/incidents/${item.id}/priority`, R.COMMANDER)
        .send({ version: item.version, priority: P.CRITICAL, reason: ' Escalation ' })
        .expect(200),
    );
    expect(changed.priority).toBe(P.CRITICAL);
    expect(
      await db
        .getRepository(IncidentLog)
        .findOneByOrFail({ incidentId: item.id, action: LogAction.PRIORITY_CHANGED }),
    ).toMatchObject({ fromValue: P.HIGH, toValue: P.CRITICAL, reason: 'Escalation' });
    const beforeEvents = updated.length;
    const same = data<Detail>(
      await http('patch', `/incidents/${item.id}/priority`, R.OPERATOR)
        .send({ version: changed.version, priority: P.CRITICAL, reason: 'unchanged' })
        .expect(200),
    );
    expect(same.version).toBe(changed.version);
    expect(updated.length).toBe(beforeEvents);
  });

  it.each([I.RESOLVED, I.CLOSED, I.CANCELLED])(
    'blocks core edits and priority changes at %s',
    async (status) => {
      const item = await fixture(status);
      await http('patch', `/incidents/${item.id}`, R.OPERATOR)
        .send({ version: item.version, title: 'forbidden' })
        .expect(409);
      await http('patch', `/incidents/${item.id}/priority`, R.OPERATOR)
        .send({ version: item.version, priority: P.LOW, reason: 'test' })
        .expect(409);
    },
  );

  it('serves ordered internal timeline with own-unit scope, hides raw actors, and exposes no log write API', async () => {
    for (const role of [R.OPERATOR, R.COMMANDER, R.ADMIN, R.RESPONDER]) {
      const response = await http('get', `/incidents/${scopeIncident.id}/logs`, role).expect(200);
      expect(data<unknown[]>(response).length).toBeGreaterThan(0);
      expect(response.text).not.toContain('passwordHash');
      expect(response.text).not.toContain('0901234567');
    }
    await http('get', `/incidents/${scopeIncident.id}/logs`, R.REPORTER).expect(403);
    await http('get', `/incidents/${scopeIncident.id}/logs`, foreignResponder).expect(403);
    await http('get', `/incidents/${randomUUID()}/logs`, R.ADMIN).expect(404);
    await http('patch', `/incidents/${scopeIncident.id}/logs`, R.OPERATOR).send({}).expect(404);
    await http('delete', `/incidents/${scopeIncident.id}/logs`, R.OPERATOR).expect(404);
  });

  it('closes RESOLVED only, requires resolutionNote, persists reporter notification before emit', async () => {
    const item = await fixture(I.RESOLVED, pair(R.REPORTER).user.id);
    const linkedAlerts = db.getRepository(Alert);
    for (const reporterId of [
      pair(R.REPORTER).user.id,
      pair(R.REPORTER).user.id,
      foreignReporter.user.id,
    ]) {
      await linkedAlerts.save(
        linkedAlerts.create({
          source: AlertSource.REPORTER,
          status: AlertStatus.MERGED,
          incidentId: item.id,
          reporterId,
          description: 'related report',
          latitude: 10,
          longitude: 106,
        }),
      );
    }
    for (const resolutionNote of [undefined, '', ' ', null]) {
      expect(
        (
          await http('post', `/incidents/${item.id}/close`, R.OPERATOR)
            .send({ resolutionNote })
            .expect(422)
        ).body,
      ).toMatchObject({ error: 'RESOLUTION_REQUIRED' });
    }
    const closed = data<Detail>(
      await http('post', `/incidents/${item.id}/close`, R.OPERATOR)
        .send({ resolutionNote: 'Resolved safely' })
        .expect(200),
    );
    expect(closed.status).toBe(I.CLOSED);
    expect(closed.closedAt).toBeTruthy();
    const reportLink = async (reporterId: string) =>
      `/${
        (
          await linkedAlerts.findOneOrFail({
            where: { incidentId: item.id, reporterId },
            order: { createdAt: 'ASC', id: 'ASC' },
          })
        ).id
      }`;
    const ownLink = await reportLink(pair(R.REPORTER).user.id);
    const foreignLink = await reportLink(foreignReporter.user.id);
    const notices = await db
      .getRepository(Notification)
      .findBy({ userId: pair(R.REPORTER).user.id, link: ownLink });
    expect(notices).toHaveLength(1);
    expect(notices[0].type).toBe(NotificationType.REPORT_UPDATED);
    expect(
      await db
        .getRepository(Notification)
        .countBy({ userId: foreignReporter.user.id, link: foreignLink }),
    ).toBe(1);
    expect(await db.getRepository(Notification).countBy({ link: ownLink })).toBe(1);
    expect(await db.getRepository(Notification).countBy({ link: foreignLink })).toBe(1);
    expect(notificationsCommitted.length).toBeGreaterThan(0);
    expect(notificationsCommitted.every(Boolean)).toBe(true);
    await http('post', `/incidents/${item.id}/close`, R.OPERATOR)
      .send({ resolutionNote: 'again' })
      .expect(409);
    const notReady = await create();
    await http('post', `/incidents/${notReady.id}/close`, R.COMMANDER)
      .send({ resolutionNote: 'too soon' })
      .expect(409);
  });

  it.each([I.RESOLVED, I.CLOSED])(
    'reopens %s only for COMMANDER without resetting SLA, milestones or historical DONE',
    async (status) => {
      const item = await fixture(status);
      const old = new Date('2026-01-01T00:00:00Z');
      await db.getRepository(Incident).update(item.id, {
        confirmedAt: old,
        firstDispatchedAt: old,
        firstOnSceneAt: old,
        dispatchSlaBreachedAt: old,
        resolvedAt: old,
        closedAt: status === I.CLOSED ? old : null,
      });
      const done = await dispatch(item.id, D.DONE);
      expect(
        (await http('post', `/incidents/${item.id}/reopen`, R.COMMANDER).send({}).expect(422)).body,
      ).toMatchObject({ error: 'REASON_REQUIRED' });
      const reopened = data<Detail>(
        await http('post', `/incidents/${item.id}/reopen`, R.COMMANDER)
          .send({ reason: 'Situation recurred' })
          .expect(200),
      );
      expect(reopened).toMatchObject({
        status: I.CONFIRMED,
        resolvedAt: null,
        closedAt: null,
        confirmedAt: old.toISOString(),
        firstDispatchedAt: old.toISOString(),
        dispatchSlaBreachedAt: old.toISOString(),
      });
      expect((await db.getRepository(Dispatch).findOneByOrFail({ id: done.id })).status).toBe(
        D.DONE,
      );
      expect(
        await db
          .getRepository(IncidentLog)
          .countBy({ incidentId: item.id, action: LogAction.REOPENED }),
      ).toBe(1);
      await http('post', `/incidents/${item.id}/reopen`, R.COMMANDER)
        .send({ reason: 'again' })
        .expect(409);
    },
  );

  it.each([I.NEW, I.CONFIRMED, I.DISPATCHED, I.IN_PROGRESS])(
    'cancels %s with a required reason',
    async (status) => {
      const item = await fixture(status);
      expect(
        (
          await http('post', `/incidents/${item.id}/cancel`, R.OPERATOR)
            .send({ reason: ' ' })
            .expect(422)
        ).body,
      ).toMatchObject({ error: 'REASON_REQUIRED' });
      expect(
        data<Detail>(
          await http('post', `/incidents/${item.id}/cancel`, R.COMMANDER)
            .send({ reason: 'No longer valid' })
            .expect(200),
        ).status,
      ).toBe(I.CANCELLED);
    },
  );

  it.each([I.RESOLVED, I.CLOSED, I.CANCELLED])('rejects cancellation at %s', async (status) => {
    const item = await fixture(status);
    await http('post', `/incidents/${item.id}/cancel`, R.OPERATOR)
      .send({ reason: 'not allowed' })
      .expect(409);
  });

  it('cancels all active dispatches including ON_SCENE, preserves terminal history, and locks INCIDENT -> DISPATCH -> UNIT', async () => {
    const item = await fixture(I.IN_PROGRESS);
    const active: Dispatch[] = [];
    for (const status of [D.ASSIGNED, D.ACCEPTED, D.EN_ROUTE, D.ON_SCENE]) {
      const assigned = await newUnit();
      active.push(await dispatch(item.id, status, assigned));
      await account(R.RESPONDER, assigned.id);
    }
    const terminal = await Promise.all(
      [D.DONE, D.DECLINED, D.CANCELLED].map((status) => dispatch(item.id, status)),
    );
    const queries: string[] = [];
    const logger = jest.spyOn(db.logger, 'logQuery').mockImplementation((query) => {
      queries.push(query);
    });
    try {
      await http('post', `/incidents/${item.id}/cancel`, R.OPERATOR)
        .send({ reason: 'Cancel all' })
        .expect(200);
    } finally {
      logger.mockRestore();
    }
    const locks = queries.filter((query) => query.includes('FOR UPDATE'));
    expect(locks[0]).toContain('"incidents"');
    expect(locks[1]).toContain('"dispatches"');
    expect(locks[2]).toContain('"units"');
    expect(locks[1]).toContain('ORDER BY');
    expect(locks[2]).toContain('ORDER BY');
    for (const row of active) {
      expect(await db.getRepository(Dispatch).findOneByOrFail({ id: row.id })).toMatchObject({
        status: D.CANCELLED,
        cancelReason: 'Cancel all',
      });
      expect((await db.getRepository(Unit).findOneByOrFail({ id: row.unitId })).status).toBe(
        UnitStatus.AVAILABLE,
      );
    }
    for (const row of terminal)
      expect((await db.getRepository(Dispatch).findOneByOrFail({ id: row.id })).status).toBe(
        row.status,
      );
    expect(
      await db
        .getRepository(IncidentLog)
        .countBy({ incidentId: item.id, action: LogAction.DISPATCH_STATUS_CHANGED }),
    ).toBe(4);
    expect(
      await db.getRepository(Notification).countBy({ type: NotificationType.DISPATCH_CANCELLED }),
    ).toBeGreaterThanOrEqual(4);
  });

  it('never releases a Unit that still has another active dispatch', async () => {
    const assigned = await newUnit();
    const a = await fixture(I.DISPATCHED);
    const b = await fixture(I.DISPATCHED);
    await dispatch(a.id, D.ASSIGNED, assigned);
    const other = await dispatch(b.id, D.ASSIGNED, assigned); // defensive handling of legacy inconsistent data
    await http('post', `/incidents/${a.id}/cancel`, R.OPERATOR)
      .send({ reason: 'cancel a' })
      .expect(200);
    expect((await db.getRepository(Unit).findOneByOrFail({ id: assigned.id })).status).toBe(
      UnitStatus.BUSY,
    );
    expect((await db.getRepository(Dispatch).findOneByOrFail({ id: other.id })).status).toBe(
      D.ASSIGNED,
    );
  });

  it('rolls back Incident, Dispatch, Unit, version and audit if final cancellation audit fails; emits nothing', async () => {
    const item = await fixture(I.IN_PROGRESS);
    const row = await dispatch(item.id, D.ON_SCENE);
    const originalUnit = await db.getRepository(Unit).findOneByOrFail({ id: row.unitId });
    const audit = app.get(IncidentLogsService);
    const original = audit.record.bind(audit);
    const beforeEvents = updated.length;
    const beforeLogs = await db.getRepository(IncidentLog).countBy({ incidentId: item.id });
    const fault = jest.spyOn(audit, 'record').mockImplementation(async (manager, log) => {
      if (log.action === LogAction.STATUS_CHANGED && log.toValue === I.CANCELLED)
        throw new Error('private failure text');
      return original(manager, log);
    });
    try {
      const response = await http('post', `/incidents/${item.id}/cancel`, R.OPERATOR)
        .send({ reason: 'rollback' })
        .expect(500);
      expect(response.text).not.toContain('private failure text');
    } finally {
      fault.mockRestore();
    }
    expect(await db.getRepository(Incident).findOneByOrFail({ id: item.id })).toMatchObject({
      status: item.status,
      version: item.version,
    });
    expect((await db.getRepository(Dispatch).findOneByOrFail({ id: row.id })).status).toBe(
      D.ON_SCENE,
    );
    expect(await db.getRepository(Unit).findOneByOrFail({ id: row.unitId })).toMatchObject({
      status: originalUnit.status,
      version: originalUnit.version,
    });
    expect(await db.getRepository(IncidentLog).countBy({ incidentId: item.id })).toBe(beforeLogs);
    expect(updated.length).toBe(beforeEvents);
  });

  it('serializes two concurrent cancellations so only one succeeds and no duplicate audit is written', async () => {
    const item = await fixture(I.DISPATCHED);
    const row = await dispatch(item.id, D.ACCEPTED);
    const responses = await Promise.all(
      ['A', 'B'].map((reason) =>
        http('post', `/incidents/${item.id}/cancel`, R.OPERATOR).send({ reason }),
      ),
    );
    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(
      await db
        .getRepository(IncidentLog)
        .countBy({ incidentId: item.id, action: LogAction.DISPATCH_STATUS_CHANGED }),
    ).toBe(1);
    expect((await db.getRepository(Unit).findOneByOrFail({ id: row.unitId })).status).toBe(
      UnitStatus.AVAILABLE,
    );
  });

  it('emits minimal live Socket payloads to SOC, related reporter/unit, not unrelated users or ADMIN', async () => {
    const [soc, commander, reporter, responder, outsider, admin] = await Promise.all(
      [
        pair(R.OPERATOR),
        pair(R.COMMANDER),
        pair(R.REPORTER),
        pair(R.RESPONDER),
        foreignReporter,
        pair(R.ADMIN),
      ].map(connect),
    );
    const forbidden: unknown[] = [];
    for (const socket of [outsider, admin])
      socket.on('incident.updated', (payload: unknown) => forbidden.push(payload));
    const createdSoc = once<Record<string, unknown>>(soc, 'incident.created');
    const createdCommander = once<Record<string, unknown>>(commander, 'incident.created');
    await create({ title: 'private-title-0901234567', description: 'private-description' });
    const [createdA, createdB] = await Promise.all([createdSoc, createdCommander]);
    expect(createdA.incidentId).toBe(createdB.incidentId);
    expect(JSON.stringify(createdA)).not.toContain('private-title');
    const waits = [soc, reporter, responder].map((socket) =>
      once<Record<string, unknown>>(socket, 'incident.updated'),
    );
    const current = data<Detail>(
      await http('get', `/incidents/${scopeIncident.id}`, R.OPERATOR).expect(200),
    );
    await http('patch', `/incidents/${scopeIncident.id}`, R.OPERATOR)
      .send({ version: current.version, description: 'private-description-0901234567' })
      .expect(200);
    for (const payload of await Promise.all(waits)) {
      expect(payload.incidentId).toBe(scopeIncident.id);
      expect(payload).not.toHaveProperty('reporterIds');
      expect(payload).not.toHaveProperty('activeUnitIds');
      expect(JSON.stringify(payload)).not.toContain('0901234567');
      expect(JSON.stringify(payload)).not.toContain('private-description');
    }
    await delay(80);
    expect(forbidden).toEqual([]);
    // Close notifications are stored first, then delivered only to that user's room.
    const item = await fixture(I.RESOLVED, pair(R.REPORTER).user.id);
    const notification = once<{ notificationId: string }>(reporter, 'notification.created');
    await http('post', `/incidents/${item.id}/close`, R.OPERATOR)
      .send({ resolutionNote: 'Finished' })
      .expect(200);
    expect(
      await db
        .getRepository(Notification)
        .existsBy({ id: (await notification).notificationId, userId: pair(R.REPORTER).user.id }),
    ).toBe(true);
    for (const socket of sockets) socket.disconnect();
  });

  it('delivers cancellation to the formerly assigned unit and its users, without routing to unrelated rooms', async () => {
    const item = await fixture(I.IN_PROGRESS);
    const assigned = await newUnit();
    const responder = await account(R.RESPONDER, assigned.id);
    const row = await dispatch(item.id, D.ON_SCENE, assigned);
    const [soc, team, stranger, admin] = await Promise.all(
      [pair(R.OPERATOR), responder, foreignResponder, pair(R.ADMIN)].map(connect),
    );
    const leaked: unknown[] = [];
    for (const socket of [stranger, admin])
      for (const name of [
        'dispatch.updated',
        'incident.updated',
        'unit.updated',
        'notification.created',
      ]) {
        socket.on(name, (payload: unknown) => leaked.push(payload));
      }
    const dispatchEvent = once<Record<string, unknown>>(team, 'dispatch.updated');
    const incidentEvent = once<Record<string, unknown>>(team, 'incident.updated');
    const unitEvent = once<Record<string, unknown>>(soc, 'unit.updated');
    const notification = once<{ notificationId: string }>(team, 'notification.created');
    await http('post', `/incidents/${item.id}/cancel`, R.OPERATOR)
      .send({ reason: 'private cancellation reason' })
      .expect(200);
    const changedDispatch = await dispatchEvent;
    expect(changedDispatch).toMatchObject({
      dispatchId: row.id,
      status: D.CANCELLED,
      unitId: assigned.id,
    });
    expect(changedDispatch).not.toHaveProperty('recipientUserIds');
    expect(JSON.stringify(changedDispatch)).not.toContain('private cancellation reason');
    expect(await incidentEvent).toMatchObject({ incidentId: item.id, status: I.CANCELLED });
    expect(await unitEvent).toMatchObject({ unitId: assigned.id, status: UnitStatus.AVAILABLE });
    expect(
      await db
        .getRepository(Notification)
        .existsBy({ id: (await notification).notificationId, userId: responder.user.id }),
    ).toBe(true);
    await http('get', `/incidents/${item.id}`, responder).expect(403);
    await delay(80);
    expect(leaked).toEqual([]);
    for (const socket of [soc, team, stranger, admin]) socket.disconnect();
  });

  it('keeps successful committed HTTP semantics if a post-commit listener fails', async () => {
    const fail = () => {
      throw new Error('private listener failure');
    };
    emitter.on(DomainEvents.INCIDENT_CREATED, fail);
    try {
      const item = await create();
      expect(await db.getRepository(Incident).existsBy({ id: item.id })).toBe(true);
      expect(await db.getRepository(IncidentLog).countBy({ incidentId: item.id })).toBe(1);
    } finally {
      emitter.off(DomainEvents.INCIDENT_CREATED, fail);
    }
  });

  it('publishes Swagger for every E4 endpoint without losing global envelopes/requestIds', async () => {
    const response = await request(url).get('/api/docs-json').expect(200);
    for (const suffix of [
      '',
      '/{id}',
      '/{id}/confirm',
      '/{id}/priority',
      '/{id}/close',
      '/{id}/cancel',
      '/{id}/reopen',
      '/{id}/logs',
    ]) {
      expect(response.text).toContain(`/api/v1/incidents${suffix}`);
    }
    const health = await http('get', '/health').expect(200);
    expect(health.body).toMatchObject({ success: true, statusCode: 200 });
    expect(health.headers['x-request-id']).toBeDefined();
    console.info(
      'E4 live HTTP: create 201 -> confirm 200 -> update 200 / stale 409; close/reopen/cancel 200; scope 403; reasons 422; PostgreSQL rollback + Socket routing verified.',
    );
  });
});

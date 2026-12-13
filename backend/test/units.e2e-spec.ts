import { INestApplication } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { io, Socket } from 'socket.io-client';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/bootstrap/setup-app';
import {
  DispatchStatus as D,
  IncidentPriority,
  IncidentStatus,
  UnitStatus as S,
  UnitType as T,
  UserRole as R,
} from '../src/common/enums';
import { DomainEvents, UnitUpdatedEvent } from '../src/common/events/domain-events';
import { Dispatch } from '../src/modules/dispatch/entities/dispatch.entity';
import { IncidentType } from '../src/modules/incident-types/entities/incident-type.entity';
import { Incident } from '../src/modules/incidents/entities/incident.entity';
import { Unit } from '../src/modules/units/entities/unit.entity';
import { User } from '../src/modules/users/entities/user.entity';

interface UnitView {
  id: string;
  name: string;
  status: S;
  version: number;
  latitude: number | null;
  longitude: number | null;
  allowedActions: string[];
}
interface Envelope<T> {
  data: T;
  meta: { total: number; allowedActions: string[] };
}
const data = <T>(response: request.Response) => (response.body as Envelope<T>).data;

describe('E5 Units HTTP/Socket.IO with real PostgreSQL', () => {
  let app: INestApplication;
  let db: DataSource;
  let events: EventEmitter2;
  let own: Unit;
  let incident: Incident;
  let url: string;
  const tokens = new Map<R, string>();
  const users = new Map<R, User>();
  const sockets: Socket[] = [];
  const marker = `e5-${randomUUID().slice(0, 8)}`;
  const committed: boolean[] = [];
  const emitted: UnitUpdatedEvent[] = [];

  function http(method: 'get' | 'post' | 'patch', path: string, role: R = R.OPERATOR) {
    return request(app.getHttpServer() as Parameters<typeof request>[0])
      [method](`/api/v1${path}`)
      .set('Authorization', `Bearer ${tokens.get(role)}`);
  }
  async function unit(
    status = S.OFFLINE,
    type = T.SECURITY,
    latitude: number | null = 10,
    longitude: number | null = 106,
  ) {
    return db
      .getRepository(Unit)
      .save(
        db
          .getRepository(Unit)
          .create({ name: `${marker}-${randomUUID()}`, type, status, latitude, longitude }),
      );
  }
  async function connect(role: R) {
    const socket = io(url, {
      auth: { token: tokens.get(role) },
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });
    sockets.push(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('connect_error', reject);
    });
    return socket;
  }

  beforeAll(async () => {
    if (process.env.SAFEOPS_E4_TEST_ISOLATED !== '1')
      throw new Error('Use the disposable test runner; development DB is prohibited');
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.listen(0, '127.0.0.1');
    url = await app.getUrl();
    db = app.get(DataSource);
    events = app.get(EventEmitter2);
    own = await unit();
    for (const role of Object.values(R)) {
      const user = await db.getRepository(User).save(
        db.getRepository(User).create({
          email: `${marker}-${role}@example.test`,
          fullName: role,
          role,
          unitId: role === R.RESPONDER ? own.id : null,
          isActive: true,
          passwordHash: 'unused-e5-fixture',
        }),
      );
      users.set(role, user);
      tokens.set(
        role,
        await new JwtService().signAsync(
          { sub: user.id },
          { secret: process.env.JWT_ACCESS_SECRET!, expiresIn: '15m', algorithm: 'HS256' },
        ),
      );
    }
    const type = await db.getRepository(IncidentType).save(
      db.getRepository(IncidentType).create({
        code: `E5_${marker}`,
        name: marker,
        suggestedUnitTypes: [T.FIRE_FIGHTING, T.SECURITY],
      }),
    );
    incident = await db.getRepository(Incident).save(
      db.getRepository(Incident).create({
        code: marker,
        title: marker,
        incidentTypeId: type.id,
        priority: IncidentPriority.HIGH,
        status: IncidentStatus.CONFIRMED,
        latitude: 10,
        longitude: 106,
        createdById: users.get(R.OPERATOR)!.id,
      }),
    );
    // eslint-disable-next-line @typescript-eslint/no-misused-promises -- emitAsync awaits the committed-row assertion.
    events.on(DomainEvents.UNIT_UPDATED, async (event: UnitUpdatedEvent) => {
      emitted.push(event);
      committed.push(
        await db.getRepository(Unit).existsBy({ id: event.unitId, status: event.status }),
      );
    });
  }, 30000);
  afterAll(async () => {
    for (const socket of sockets) socket.disconnect();
    if (app) await app.close();
  });

  it('requires JWT and enforces the read/create/update role matrix', async () => {
    await request(app.getHttpServer() as Parameters<typeof request>[0])
      .get('/api/v1/units')
      .expect(401);
    for (const role of [R.REPORTER, R.RESPONDER]) await http('get', '/units', role).expect(403);
    for (const role of [R.ADMIN, R.OPERATOR, R.COMMANDER])
      await http('get', '/units', role).expect(200);
    for (const role of [R.REPORTER, R.RESPONDER, R.COMMANDER]) {
      await http('post', '/units', role).send({ name: 'forbidden', type: T.SECURITY }).expect(403);
      await http('patch', `/units/${own.id}`, role)
        .send({ name: 'forbidden', version: 1 })
        .expect(403);
    }
  });
  it('creates OFFLINE, trims fields and exposes CREATE even for an empty filtered list', async () => {
    const created = data<UnitView>(
      await http('post', '/units', R.ADMIN)
        .send({ name: `  ${marker} created  `, type: T.SECURITY, latitude: 0, longitude: 0 })
        .expect(201),
    );
    expect(created).toMatchObject({
      name: `${marker} created`,
      status: S.OFFLINE,
      version: 1,
      latitude: 0,
    });
    expect(created.allowedActions).toEqual(['UPDATE']);
    const empty = await http('get', `/units?search=${randomUUID()}`).expect(200);
    expect(data<UnitView[]>(empty)).toEqual([]);
    expect((empty.body as Envelope<UnitView[]>).meta.allowedActions).toEqual(['CREATE']);
    expect(committed.every(Boolean)).toBe(true);
  });
  it.each([
    { name: ' ', type: T.SECURITY },
    { name: 'x\u0000', type: T.SECURITY },
    { name: 7, type: T.SECURITY },
    { name: 'x', type: T.SECURITY, status: S.BUSY },
    { name: 'x', type: T.SECURITY, latitude: '10', longitude: 106 },
    { name: 'x', type: T.SECURITY, latitude: 91, longitude: 106 },
    { name: 'x', type: T.SECURITY, latitude: 10 },
    { name: 'x', type: T.SECURITY, latitude: null, longitude: 106 },
  ])('rejects malformed create payload %#', async (payload) => {
    await http('post', '/units').send(payload).expect(400);
  });
  it('filters/paginates with literal search and excludes soft-deleted units', async () => {
    const target = await unit();
    await db.getRepository(Unit).softDelete(target.id);
    const result = await http(
      'get',
      `/units?search=${marker}&status=OFFLINE&type=SECURITY&limit=1&page=1`,
    ).expect(200);
    expect(data<UnitView[]>(result)).toHaveLength(1);
    expect(data<UnitView[]>(result)[0].status).toBe(S.OFFLINE);
    expect(data<UnitView[]>(await http('get', '/units?search=%25%25%25').expect(200))).toEqual([]);
    await http('get', `/units/${target.id}`).expect(404);
    await http('get', '/units?limit=101').expect(400);
  });
  it('returns own unit to RESPONDER, rejects another unit including uppercase UUIDs, and does not expose hashes', async () => {
    const detail = await http('get', `/units/${own.id.toUpperCase()}`, R.RESPONDER).expect(200);
    expect(data<UnitView>(detail).allowedActions).toContain('SET_AVAILABLE');
    expect(JSON.stringify(detail.body)).not.toMatch(/password|hash|token/i);
    const other = await unit();
    await http('get', `/units/${other.id}`, R.RESPONDER).expect(403);
    await http('patch', `/units/${other.id}/status`, R.RESPONDER)
      .send({ status: S.AVAILABLE, version: other.version })
      .expect(403);
    await http('patch', `/units/${other.id}/location`, R.RESPONDER)
      .send({ latitude: 0, longitude: 0, version: other.version })
      .expect(403);
  });
  it('enforces status/location privileges and blocks location bypass through metadata PATCH', async () => {
    await http('patch', `/units/${own.id}/status`, R.ADMIN)
      .send({ status: S.AVAILABLE, version: 1 })
      .expect(403);
    for (const role of [R.ADMIN, R.COMMANDER])
      await http('patch', `/units/${own.id}/location`, role)
        .send({ latitude: 0, longitude: 0, version: 1 })
        .expect(403);
    await http('patch', `/units/${own.id}`, R.ADMIN)
      .send({ latitude: 0, longitude: 0, version: 1 })
      .expect(400);
    await http('patch', `/units/${own.id}`).send({ version: 1 }).expect(400);
    await http('patch', `/units/${own.id}/status`).send({ status: S.BUSY, version: 1 }).expect(400);
  });
  it('updates own shift and location with exact versions, rejects stale writes without emitting', async () => {
    const active = data<UnitView>(
      await http('patch', `/units/${own.id}/status`, R.RESPONDER)
        .send({ status: S.AVAILABLE, version: 1 })
        .expect(200),
    );
    expect(active.version).toBe(2);
    const location = data<UnitView>(
      await http('patch', `/units/${own.id}/location`, R.RESPONDER)
        .send({ latitude: 0, longitude: 0, version: 2 })
        .expect(200),
    );
    expect(location).toMatchObject({ latitude: 0, longitude: 0, version: 3 });
    const before = emitted.length;
    await http('patch', `/units/${own.id}/status`, R.COMMANDER)
      .send({ status: S.OFFLINE, version: 1 })
      .expect(409);
    expect(emitted).toHaveLength(before);
    await http('patch', `/units/${own.id}/location`, R.RESPONDER)
      .send({ latitude: null, longitude: null, version: 3 })
      .expect(200);
  });
  it('serializes concurrent updates so only one same-version writer succeeds', async () => {
    const item = await unit();
    const results = await Promise.all(
      ['first', 'second'].map((name) =>
        http('patch', `/units/${item.id}`).send({ name, version: 1 }),
      ),
    );
    expect(results.map((response) => response.status).sort()).toEqual([200, 409]);
    expect((await db.getRepository(Unit).findOneByOrFail({ id: item.id })).version).toBe(2);
  });
  it.each([D.ASSIGNED, D.ACCEPTED, D.EN_ROUTE, D.ON_SCENE])(
    'blocks shift changes for active Dispatch %s even with inconsistent AVAILABLE',
    async (status) => {
      const item = await unit(S.AVAILABLE);
      await db.getRepository(Dispatch).save(
        db.getRepository(Dispatch).create({
          unitId: item.id,
          incidentId: incident.id,
          assignedById: users.get(R.OPERATOR)!.id,
          status,
        }),
      );
      await http('patch', `/units/${item.id}/status`)
        .send({ status: S.OFFLINE, version: 1 })
        .expect(409);
      expect(
        data<UnitView>(await http('get', `/units/${item.id}`).expect(200)).allowedActions,
      ).not.toContain('SET_OFFLINE');
      await http('patch', `/units/${item.id}/location`)
        .send({ latitude: 0, longitude: 0, version: 1 })
        .expect(200);
    },
  );
  it('blocks manual BUSY overrides but ignores terminal/deleted dispatches for AVAILABLE units', async () => {
    const busy = await unit(S.BUSY);
    await http('patch', `/units/${busy.id}/status`)
      .send({ status: S.OFFLINE, version: 1 })
      .expect(409);
    for (const status of [D.DONE, D.DECLINED, D.CANCELLED]) {
      const item = await unit(S.AVAILABLE);
      await db.getRepository(Dispatch).save(
        db.getRepository(Dispatch).create({
          unitId: item.id,
          incidentId: incident.id,
          assignedById: users.get(R.OPERATOR)!.id,
          status,
        }),
      );
      await http('patch', `/units/${item.id}/status`)
        .send({ status: S.OFFLINE, version: 1 })
        .expect(200);
    }
  });
  it('sorts available suggestions by specialty then meters, retains unknown location and uses the current IncidentType order', async () => {
    const fire = await unit(S.AVAILABLE, T.FIRE_FIGHTING, 11, 106);
    const security = await unit(S.AVAILABLE, T.SECURITY, 10, 106);
    const medical = await unit(S.AVAILABLE, T.MEDICAL, 10, 106);
    const unknown = await unit(S.AVAILABLE, T.FIRE_FIGHTING, null, null);
    const offline = await unit(S.OFFLINE, T.FIRE_FIGHTING);
    const result = data<{
      data: (UnitView & { distanceMeters: number | null; recommended: boolean })[];
    }>(await http('get', `/units/suggestions?incidentId=${incident.id}`).expect(200));
    const ids = result.data.map((item) => item.id);
    expect(ids.indexOf(fire.id)).toBeLessThan(ids.indexOf(unknown.id));
    expect(ids.indexOf(unknown.id)).toBeLessThan(ids.indexOf(security.id));
    expect(ids.indexOf(security.id)).toBeLessThan(ids.indexOf(medical.id));
    expect(ids).not.toContain(offline.id);
    expect(result.data.find((item) => item.id === unknown.id)?.distanceMeters).toBeNull();
    await db
      .getRepository(IncidentType)
      .update(incident.incidentTypeId, { suggestedUnitTypes: [T.MEDICAL] });
    const updated = data<{ data: (UnitView & { recommended: boolean })[] }>(
      await http('get', `/units/suggestions?incidentId=${incident.id}`).expect(200),
    );
    expect(updated.data.find((item) => item.id === medical.id)?.recommended).toBe(true);
    expect(updated.data.find((item) => item.id === fire.id)?.recommended).toBe(false);
  });
  it('uses one batch Dispatch lookup for a list or suggestions, independent of Unit count', async () => {
    const items = await Promise.all(Array.from({ length: 4 }, () => unit(S.AVAILABLE)));
    await db.getRepository(Dispatch).save(
      db.getRepository(Dispatch).create({
        unitId: items[0].id,
        incidentId: incident.id,
        assignedById: users.get(R.OPERATOR)!.id,
        status: D.ASSIGNED,
      }),
    );
    const trace = jest.spyOn(db.logger, 'logQuery').mockImplementation(() => undefined);
    const dispatchLookups = () =>
      trace.mock.calls.filter(([sql]) => sql.includes('"dispatches"')).length;
    try {
      const listing = await http('get', `/units?limit=100&search=${marker}`).expect(200);
      expect(dispatchLookups()).toBe(1);
      expect(
        data<UnitView[]>(listing).find((item) => item.id === items[0].id)?.allowedActions,
      ).not.toContain('SET_OFFLINE');
      expect(
        data<UnitView[]>(listing).find((item) => item.id === items[1].id)?.allowedActions,
      ).toContain('SET_OFFLINE');
      trace.mockClear();
      await http('get', `/units/suggestions?incidentId=${incident.id}`).expect(200);
      expect(dispatchLookups()).toBe(1);
    } finally {
      trace.mockRestore();
    }
  });

  it('ignores a soft-deleted active Dispatch when changing a Unit shift', async () => {
    const item = await unit(S.AVAILABLE);
    const command = await db.getRepository(Dispatch).save(
      db.getRepository(Dispatch).create({
        unitId: item.id,
        incidentId: incident.id,
        assignedById: users.get(R.OPERATOR)!.id,
        status: D.ASSIGNED,
      }),
    );
    await db.getRepository(Dispatch).softDelete(command.id);
    await http('patch', `/units/${item.id}/status`)
      .send({ status: S.OFFLINE, version: item.version })
      .expect(200);
  });

  it('validates suggestions role, UUID and missing/soft-deleted Incident', async () => {
    for (const role of [R.REPORTER, R.RESPONDER, R.ADMIN])
      await http('get', `/units/suggestions?incidentId=${incident.id}`, role).expect(403);
    await http('get', '/units/suggestions?incidentId=bad').expect(400);
    await http('get', `/units/suggestions?incidentId=${randomUUID()}`).expect(404);
    await db.getRepository(Incident).softDelete(incident.id);
    await http('get', `/units/suggestions?incidentId=${incident.id}`).expect(404);
  });
  it('routes minimal unit.updated to SOC sockets after commit and excludes REPORTER', async () => {
    const operator = await connect(R.OPERATOR);
    const reporter = await connect(R.REPORTER);
    let leaked = false;
    reporter.on('unit.updated', () => {
      leaked = true;
    });
    const received = new Promise<UnitUpdatedEvent>((resolve) =>
      operator.once('unit.updated', resolve),
    );
    const created = data<UnitView>(
      await http('post', '/units').send({ name: marker, type: T.SECURITY }).expect(201),
    );
    const event = await received;
    expect(event).toMatchObject({ unitId: created.id, status: S.OFFLINE });
    expect(Object.keys(event)).toEqual(
      expect.arrayContaining(['eventId', 'occurredAt', 'unitId', 'status']),
    );
    expect(event).not.toHaveProperty('contactInfo');
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(leaked).toBe(false);
    expect(committed.every(Boolean)).toBe(true);
  });
});

import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { io, Socket } from 'socket.io-client';
import type { Server } from 'socket.io';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/bootstrap/setup-app';
import {
  AlertStatus,
  IncidentPriority,
  IncidentStatus,
  UnitStatus,
  UnitType,
  UserRole,
} from '../src/common/enums';
import { Alert } from '../src/modules/alerts/entities/alert.entity';
import { IncidentLogsService } from '../src/modules/incident-logs/incident-logs.service';
import { IncidentType } from '../src/modules/incident-types/entities/incident-type.entity';
import { Incident } from '../src/modules/incidents/entities/incident.entity';
import { Notification } from '../src/modules/notifications/entities/notification.entity';
import { RealtimeGateway } from '../src/modules/realtime/realtime.gateway';
import { Unit } from '../src/modules/units/entities/unit.entity';
import { User } from '../src/modules/users/entities/user.entity';

interface Account {
  id: string;
  token: string;
  socket: Socket;
  received: { name: string; payload: Record<string, unknown> }[];
}

describe('E7 real JWT/HTTP/PostgreSQL/Socket workflow', () => {
  let app: INestApplication;
  let db: DataSource;
  let url: string;
  let typeId: string;
  let unitId: string;
  let operator: Account;
  let commander: Account;
  let reporter: Account;
  let outsider: Account;
  let responder: Account;
  let otherTeam: Account;
  let admin: Account;
  const accounts: Account[] = [];

  async function account(role: UserRole, team?: string): Promise<Account> {
    const user = await db.manager.save(
      db.manager.create(User, {
        email: `e7-${randomUUID()}@example.test`,
        fullName: 'Realtime workflow',
        phone: '0912345678',
        passwordHash: 'unused-jwt-fixture',
        isActive: true,
        role,
        unitId: team ?? null,
      }),
    );
    const token = await app.get(JwtService).signAsync({ sub: user.id });
    const socket = io(url, {
      autoConnect: false,
      transports: ['websocket'],
      reconnection: false,
      auth: { token },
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
    const server = app.get(RealtimeGateway).server as unknown as Server;
    await server.timeout(3000).emitWithAck('test.flush');
  }
  const post = (path: string, actor: Account, body: object) =>
    request(url).post(`/api/v1/${path}`).auth(actor.token, { type: 'bearer' }).send(body);
  const received = (actor: Account, name: string) =>
    actor.received.filter((item) => item.name === name);

  beforeAll(async () => {
    if (process.env.SAFEOPS_E4_TEST_ISOLATED !== '1')
      throw new Error('Use the isolated PostgreSQL test runner');
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.listen(0, '127.0.0.1');
    db = app.get(DataSource);
    url = await app.getUrl();
    const units = db.getRepository(Unit);
    unitId = (
      await units.save(
        units.create({
          name: `E7 ${randomUUID()}`,
          type: UnitType.FIRE_FIGHTING,
          status: UnitStatus.AVAILABLE,
          latitude: 10.7625,
          longitude: 106.66,
        }),
      )
    ).id;
    const otherUnitId = (
      await units.save(
        units.create({
          name: `E7 other ${randomUUID()}`,
          type: UnitType.SECURITY,
          status: UnitStatus.AVAILABLE,
        }),
      )
    ).id;
    const types = db.getRepository(IncidentType);
    typeId = (
      await types.save(
        types.create({
          code: `E7_${randomUUID()}`,
          name: 'E7 fire',
          suggestedUnitTypes: [UnitType.FIRE_FIGHTING],
          isActive: true,
        }),
      )
    ).id;
    operator = await account(UserRole.OPERATOR);
    commander = await account(UserRole.COMMANDER);
    reporter = await account(UserRole.REPORTER);
    outsider = await account(UserRole.REPORTER);
    responder = await account(UserRole.RESPONDER, unitId);
    otherTeam = await account(UserRole.RESPONDER, otherUnitId);
    admin = await account(UserRole.ADMIN);
  }, 30000);

  beforeEach(() => {
    for (const actor of accounts) actor.received.length = 0;
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => {
    for (const actor of accounts) actor.socket.disconnect();
    await app?.close();
  });

  async function newReport() {
    const response = await post('alerts', reporter, {
      description: 'Private report content 0912345678',
      latitude: 10.7625,
      longitude: 106.66,
      incidentTypeId: typeId,
      priority: IncidentPriority.HIGH,
    }).expect(201);
    return (response.body as { data: { id: string } }).data.id;
  }

  it('routes the golden flow after committed writes, protects other users and persists notifications first', async () => {
    const alertId = await newReport();
    await flush();
    for (const actor of [operator, commander])
      expect(received(actor, 'alert.created')).toHaveLength(1);
    for (const actor of [reporter, outsider, responder, otherTeam, admin])
      expect(actor.received).toEqual([]);
    await expect(db.manager.findOneBy(Alert, { id: alertId })).resolves.toMatchObject({
      status: AlertStatus.NEW,
    });

    const confirmation = await post(`alerts/${alertId}/confirm`, operator, {
      title: 'E7 fire',
    }).expect(200);
    const incidentId = (confirmation.body as { data: { incidentId: string } }).data.incidentId;
    await flush();
    expect(received(reporter, 'alert.resolved')).toHaveLength(1);
    expect(received(reporter, 'incident.created')).toHaveLength(0);
    expect(received(operator, 'incident.created')).toHaveLength(1);
    await expect(db.manager.findOneBy(Incident, { id: incidentId })).resolves.toMatchObject({
      status: IncidentStatus.CONFIRMED,
    });

    const dispatch = await post('dispatches', operator, { incidentId, unitId }).expect(201);
    let task = (dispatch.body as { data: { id: string; version: number } }).data;
    await flush();
    expect(received(responder, 'dispatch.assigned')).toHaveLength(1);
    expect(received(otherTeam, 'dispatch.assigned')).toHaveLength(0);
    expect(received(operator, 'dispatch.updated')).toHaveLength(1);
    for (const [action, status] of [
      ['accept', IncidentStatus.DISPATCHED],
      ['en-route', IncidentStatus.DISPATCHED],
      ['on-scene', IncidentStatus.IN_PROGRESS],
      ['done', IncidentStatus.RESOLVED],
    ] as const) {
      const response = await post(`dispatches/${task.id}/${action}`, responder, {
        version: task.version,
        ...(action === 'done' ? { resultNote: 'Situation controlled' } : {}),
      }).expect(200);
      task = (response.body as { data: typeof task }).data;
      await flush();
      await expect(db.manager.findOneBy(Incident, { id: incidentId })).resolves.toMatchObject({
        status,
      });
      const last = received(reporter, 'incident.updated').at(-1)!;
      expect(last.payload.status).toBe(status);
    }
    const incident = await db.manager.findOneByOrFail(Incident, { id: incidentId });
    await post(`incidents/${incidentId}/close`, operator, {
      version: incident.version,
      resolutionNote: 'Completed',
    }).expect(200);
    await flush();
    expect(received(reporter, 'incident.updated').at(-1)?.payload.status).toBe(
      IncidentStatus.CLOSED,
    );
    await expect(db.manager.findOneBy(Unit, { id: unitId })).resolves.toMatchObject({
      status: UnitStatus.AVAILABLE,
    });
    for (const actor of [outsider, otherTeam, admin]) expect(actor.received).toEqual([]);
    for (const actor of accounts) {
      for (const item of actor.received) {
        expect(item.payload.eventId).toEqual(expect.any(String));
        expect(item.payload.occurredAt).toEqual(expect.any(String));
        for (const key of [
          'phone',
          'description',
          'attachments',
          'reporterIds',
          'activeUnitIds',
          'operatorIds',
          'recipientUserIds',
          'userId',
          'reporterId',
        ])
          expect(item.payload).not.toHaveProperty(key);
        expect(JSON.stringify(item.payload)).not.toContain('0912345678');
        if (item.name === 'notification.created') {
          await expect(
            db.manager.findOneBy(Notification, { id: item.payload.notificationId as string }),
          ).resolves.toMatchObject({ userId: actor.id });
        }
      }
    }
    expect(received(reporter, 'notification.created')).toHaveLength(1);
  });

  it('does not emit any socket event when confirmation rolls back because audit fails', async () => {
    const id = await newReport();
    await flush();
    for (const actor of accounts) actor.received.length = 0;
    jest
      .spyOn(app.get(IncidentLogsService), 'record')
      .mockRejectedValueOnce(new Error('E7 injected audit failure'));
    await post(`alerts/${id}/confirm`, operator, { title: 'Rolled back' }).expect(500);
    await flush();
    for (const actor of accounts) expect(actor.received).toEqual([]);
    await expect(db.manager.findOneBy(Alert, { id })).resolves.toMatchObject({
      status: AlertStatus.NEW,
      incidentId: null,
    });
  });

  it('delivers dismissal only to SOC and its reporter without exposing the reason', async () => {
    const id = await newReport();
    await flush();
    for (const actor of accounts) actor.received.length = 0;
    await post(`alerts/${id}/dismiss`, operator, { reason: 'Private dismissal 0912345678' }).expect(
      200,
    );
    await flush();
    for (const actor of [operator, commander, reporter]) {
      expect(received(actor, 'alert.resolved')).toHaveLength(1);
      expect(received(actor, 'alert.resolved')[0].payload).toEqual({
        eventId: expect.any(String) as unknown,
        occurredAt: expect.any(String) as unknown,
        alertId: id,
        resolution: 'DISMISSED',
      });
    }
    for (const actor of [outsider, responder, otherTeam, admin]) expect(actor.received).toEqual([]);
  });
});

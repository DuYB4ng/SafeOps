import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/bootstrap/setup-app';
import {
  AlertSource,
  AlertStatus,
  IncidentPriority,
  IncidentStatus,
  LogAction,
  UserRole,
} from '../src/common/enums';
import { DomainEvents, type AlertCreatedEvent } from '../src/common/events/domain-events';
import { Alert } from '../src/modules/alerts/entities/alert.entity';
import { IncidentLog } from '../src/modules/incident-logs/entities/incident-log.entity';
import { IncidentLogsService } from '../src/modules/incident-logs/incident-logs.service';
import { IncidentType } from '../src/modules/incident-types/entities/incident-type.entity';
import { Incident } from '../src/modules/incidents/entities/incident.entity';
import { User } from '../src/modules/users/entities/user.entity';

describe('Alert intake on PostgreSQL', () => {
  const route = '/api/v1/alerts/automated';
  const input = { description: 'Sensor detected smoke', latitude: 0, longitude: 106.661 };
  let app: INestApplication;
  let server: Server;
  let db: DataSource;
  let apiKey: string;

  beforeAll(async () => {
    if (process.env.SAFEOPS_E1_TEST_ISOLATED !== '1') {
      throw new Error('Configure a dedicated E2E database first; see backend/README.md');
    }
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.listen(0, '127.0.0.1');
    server = app.getHttpServer() as Server;
    db = app.get(DataSource);
    apiKey = app.get(ConfigService).getOrThrow<string>('ALERT_API_KEY');
  });

  afterAll(async () => {
    await app?.close();
  });

  async function authenticatedUser(role: UserRole) {
    const user = await db.manager.save(
      db.manager.create(User, {
        role,
        email: `${randomUUID()}@example.test`,
        fullName: 'Alert intake test',
        passwordHash: 'unused',
        isActive: true,
      }),
    );
    const token = await app.get(JwtService).signAsync({ sub: user.id });
    return { id: user.id, authorization: `Bearer ${token}` };
  }

  it('rejects a missing or incorrect API key without writing alerts', async () => {
    const count = await db.manager.count(Alert);
    await request(server)
      .post(route)
      .send(input)
      .expect(401)
      .expect(({ body }) => {
        expect(body).toMatchObject({ error: 'UNAUTHORIZED' });
      });
    await request(server).post(route).set('x-api-key', 'invalid').send(input).expect(401);
    expect(await db.manager.count(Alert)).toBe(count);
  });

  it('stores suggestions, leaves the alert NEW, and publishes only after saving it', async () => {
    const catalog = await db.manager.save(
      db.manager.create(IncidentType, { code: 'S33_SENSOR', name: 'Sensor fire', isActive: true }),
    );
    const incidentCount = await db.manager.count(Incident);
    const emitter = app.get(EventEmitter2);
    const seen: { event: AlertCreatedEvent; alert: Promise<Alert | null> }[] = [];
    const listener = (event: AlertCreatedEvent) => {
      seen.push({ event, alert: db.manager.findOneBy(Alert, { id: event.alertId }) });
    };
    emitter.on(DomainEvents.ALERT_CREATED, listener);
    try {
      const response = await request(server)
        .post(route)
        .set('x-api-key', apiKey)
        .send({
          ...input,
          description: ' Sensor detected smoke ',
          incidentTypeCode: catalog.code,
          priority: IncidentPriority.HIGH,
          locationDescription: 'Warehouse entrance',
        })
        .expect(201);
      const { data } = response.body as { data: { id: string; receivedAt: string } };
      expect(data.id).toMatch(/^[a-f0-9-]{36}$/);
      expect(Number.isNaN(Date.parse(data.receivedAt))).toBe(false);
      expect(data).toMatchObject({ source: AlertSource.AUTOMATED, status: AlertStatus.NEW });
      expect(seen).toHaveLength(1);
      expect(seen[0].event).toMatchObject({
        alertId: data.id,
        source: AlertSource.AUTOMATED,
        type: catalog.code,
        priority: IncidentPriority.HIGH,
        location: { lat: input.latitude, lng: input.longitude },
      });
      await expect(seen[0].alert).resolves.toMatchObject({
        description: input.description,
        status: AlertStatus.NEW,
        reporterId: null,
        operatorId: null,
        incidentTypeId: catalog.id,
        incidentId: null,
        priority: IncidentPriority.HIGH,
        locationDescription: 'Warehouse entrance',
      });
      expect(await db.manager.count(Incident)).toBe(incidentCount);
    } finally {
      emitter.off(DomainEvents.ALERT_CREATED, listener);
    }
  });

  it('accepts a sensor alert without suggestions', async () => {
    const response = await request(server)
      .post(route)
      .set('x-api-key', apiKey)
      .send(input)
      .expect(201);
    const { data } = response.body as { data: { id: string } };
    await expect(db.manager.findOneBy(Alert, { id: data.id })).resolves.toMatchObject({
      incidentTypeId: null,
      priority: null,
      locationDescription: null,
    });
  });

  it('rejects malformed data and unknown or inactive incident-type codes', async () => {
    const count = await db.manager.count(Alert);
    const inactive = await db.manager.save(
      db.manager.create(IncidentType, { code: 'S33_INACTIVE', name: 'Inactive', isActive: false }),
    );
    for (const body of [
      { ...input, latitude: 91 },
      { ...input, longitude: '106.661' },
      { ...input, description: 42 },
      { ...input, description: '  ' },
      { ...input, priority: 'URGENT' },
      { ...input, status: 'CONFIRMED' },
    ]) {
      await request(server).post(route).set('x-api-key', apiKey).send(body).expect(400);
    }
    for (const incidentTypeCode of ['S33_UNKNOWN', inactive.code]) {
      await request(server)
        .post(route)
        .set('x-api-key', apiKey)
        .send({ ...input, incidentTypeCode })
        .expect(404);
    }
    expect(await db.manager.count(Alert)).toBe(count);
  });

  describe('manual alert entry', () => {
    const manualRoute = '/api/v1/alerts/manual';

    it.each([UserRole.OPERATOR, UserRole.COMMANDER])(
      'allows %s to save a NEW alert',
      async (role) => {
        const actor = await authenticatedUser(role);
        const response = await request(server)
          .post(manualRoute)
          .set('Authorization', actor.authorization)
          .send(input)
          .expect(201);
        const { data } = response.body as { data: { alertId: string } };
        expect(data).toMatchObject({
          status: AlertStatus.NEW,
          incidentId: null,
          incidentCode: null,
        });
        await expect(db.manager.findOneBy(Alert, { id: data.alertId })).resolves.toMatchObject({
          source: AlertSource.OPERATOR,
          operatorId: actor.id,
          reporterId: null,
          incidentId: null,
          status: AlertStatus.NEW,
        });
      },
    );

    it('requires JWT and denies manual entry to a reporter', async () => {
      const actor = await authenticatedUser(UserRole.REPORTER);
      await request(server).post(manualRoute).set('x-api-key', apiKey).send(input).expect(401);
      await request(server)
        .post(manualRoute)
        .set('Authorization', actor.authorization)
        .send(input)
        .expect(403);
    });

    it.each([UserRole.OPERATOR, UserRole.COMMANDER])(
      'allows %s to confirm a new manual alert atomically',
      async (role) => {
        const actor = await authenticatedUser(role);
        const catalog = await db.manager.save(
          db.manager.create(IncidentType, {
            code: `S33_MANUAL_${role}`,
            name: 'Manual fire',
            isActive: true,
          }),
        );
        const submit = (body: Record<string, unknown>) =>
          request(server).post(manualRoute).set('Authorization', actor.authorization).send(body);
        await submit({ ...input, confirmImmediately: 'false' }).expect(400);
        await submit({ ...input, confirmImmediately: true }).expect(422);
        const response = await submit({
          ...input,
          incidentTypeId: catalog.id,
          priority: IncidentPriority.HIGH,
          title: 'Manual fire incident',
          confirmImmediately: true,
        }).expect(201);
        const { data } = response.body as { data: { alertId: string; incidentId: string } };
        expect(data).toMatchObject({ status: AlertStatus.CONFIRMED });
        await expect(db.manager.findOneBy(Alert, { id: data.alertId })).resolves.toMatchObject({
          source: AlertSource.OPERATOR,
          status: AlertStatus.CONFIRMED,
          operatorId: actor.id,
          incidentId: data.incidentId,
        });
        await expect(
          db.manager.findOneBy(Incident, { id: data.incidentId }),
        ).resolves.toMatchObject({
          status: IncidentStatus.CONFIRMED,
          confirmedById: actor.id,
        });
        await expect(
          db.manager.findOneBy(IncidentLog, {
            incidentId: data.incidentId,
            action: LogAction.ALERT_CONFIRMED,
          }),
        ).resolves.toMatchObject({
          metadata: {
            alertId: data.alertId,
            transitions: [
              { from: null, to: AlertStatus.NEW },
              { from: AlertStatus.NEW, to: AlertStatus.CONFIRMED },
            ],
          },
        });
      },
    );

    it('rolls back both new records when alert audit fails', async () => {
      const actor = await authenticatedUser(UserRole.COMMANDER);
      const type = await db.manager.save(
        db.manager.create(IncidentType, { code: 'S33_ROLLBACK', name: 'Rollback', isActive: true }),
      );
      const alertCount = await db.manager.count(Alert);
      const incidentCount = await db.manager.count(Incident);
      const logCount = await db.manager.count(IncidentLog);
      const logs = app.get(IncidentLogsService);
      const original = logs.record.bind(logs);
      const spy = jest.spyOn(logs, 'record').mockImplementation(async (manager, record) => {
        if (record.action === LogAction.ALERT_CONFIRMED) throw new Error('Audit failure fixture');
        await original(manager, record);
      });
      const emitter = app.get(EventEmitter2);
      const event = jest.fn();
      emitter.on(DomainEvents.ALERT_RESOLVED, event);
      emitter.on(DomainEvents.INCIDENT_CREATED, event);
      try {
        await request(server)
          .post(manualRoute)
          .set('Authorization', actor.authorization)
          .send({
            ...input,
            incidentTypeId: type.id,
            priority: IncidentPriority.HIGH,
            title: 'Rollback incident',
            confirmImmediately: true,
          })
          .expect(500);
      } finally {
        spy.mockRestore();
        emitter.off(DomainEvents.ALERT_RESOLVED, event);
        emitter.off(DomainEvents.INCIDENT_CREATED, event);
      }
      expect(await db.manager.count(Alert)).toBe(alertCount);
      expect(await db.manager.count(Incident)).toBe(incidentCount);
      expect(await db.manager.count(IncidentLog)).toBe(logCount);
      expect(event).not.toHaveBeenCalled();
    });
  });
});

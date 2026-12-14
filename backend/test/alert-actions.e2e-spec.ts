import type { INestApplication } from '@nestjs/common';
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
import { DomainEvents, type AlertResolvedEvent } from '../src/common/events/domain-events';
import { Alert } from '../src/modules/alerts/entities/alert.entity';
import { AlertAttachment } from '../src/modules/alerts/entities/alert-attachment.entity';
import { IncidentLog } from '../src/modules/incident-logs/entities/incident-log.entity';
import { IncidentLogsService } from '../src/modules/incident-logs/incident-logs.service';
import { IncidentType } from '../src/modules/incident-types/entities/incident-type.entity';
import { IncidentAttachment } from '../src/modules/incidents/entities/incident-attachment.entity';
import { Incident } from '../src/modules/incidents/entities/incident.entity';
import { User } from '../src/modules/users/entities/user.entity';

describe('Resolve alerts on PostgreSQL', () => {
  let app: INestApplication;
  let server: Server;
  let db: DataSource;
  let operator: string;
  let operatorId: string;
  let incidentTypeId: string;

  const route = (id: string) => `/api/v1/alerts/${id}/dismiss`;

  async function user(role: UserRole) {
    const account = await db.manager.save(
      db.manager.create(User, {
        role,
        email: `${randomUUID()}@example.test`,
        fullName: 'Alert dismissal tester',
        passwordHash: 'unused',
        isActive: true,
      }),
    );
    const token = await app.get(JwtService).signAsync({ sub: account.id });
    return { id: account.id, authorization: `Bearer ${token}` };
  }

  function newAlert(reporterId?: string, fields: Partial<Alert> = {}) {
    return db.manager.save(
      db.manager.create(Alert, {
        source: reporterId ? AlertSource.REPORTER : AlertSource.AUTOMATED,
        reporterId: reporterId ?? null,
        status: AlertStatus.NEW,
        description: 'Test alert',
        latitude: 0,
        longitude: 106.66,
        ...fields,
      }),
    );
  }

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
    const actor = await user(UserRole.OPERATOR);
    operator = actor.authorization;
    operatorId = actor.id;
    const type = await db.manager.save(
      db.manager.create(IncidentType, {
        code: 'S35_FIRE',
        name: 'S3.5 fire test',
        isActive: true,
      }),
    );
    incidentTypeId = type.id;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('requires JWT and denies Commander, Reporter and Admin', async () => {
    const alert = await newAlert();
    await request(server).post(route(alert.id)).send({ reason: 'False alarm' }).expect(401);
    for (const role of [UserRole.COMMANDER, UserRole.REPORTER, UserRole.ADMIN]) {
      const { authorization } = await user(role);
      const result = await request(server)
        .post(route(alert.id))
        .set('Authorization', authorization)
        .send({ reason: 'False alarm' })
        .expect(403);
      expect(result.body).toMatchObject({ error: 'FORBIDDEN_ROLE' });
    }
    await expect(db.manager.findOneBy(Alert, { id: alert.id })).resolves.toMatchObject({
      status: AlertStatus.NEW,
      dismissReason: null,
    });
  });

  it('checks the reason and rejects malformed, missing and soft-deleted targets', async () => {
    const alert = await newAlert();
    const submit = (id: string, body: Record<string, unknown>) =>
      request(server).post(route(id)).set('Authorization', operator).send(body);

    for (const body of [{}, { reason: '  ' }, { reason: null }]) {
      const result = await submit(alert.id, body).expect(422);
      expect(result.body).toMatchObject({ error: 'REASON_REQUIRED' });
    }
    await submit(alert.id, { reason: 123 }).expect(400);
    await submit(alert.id, { reason: 'bad\u0000text' }).expect(400);
    await submit('invalid-uuid', { reason: 'False alarm' }).expect(400);
    await submit(randomUUID(), { reason: 'False alarm' }).expect(404);
    await db.manager.softDelete(Alert, alert.id);
    await submit(alert.id, { reason: 'False alarm' }).expect(404);
    await expect(
      db.manager.findOne(Alert, { where: { id: alert.id }, withDeleted: true }),
    ).resolves.toMatchObject({ status: AlertStatus.NEW, handledAt: null, dismissReason: null });
  });

  it('allows one concurrent dismissal and publishes a single event after commit', async () => {
    const reporter = await user(UserRole.REPORTER);
    const alert = await newAlert(reporter.id);
    const emitter = app.get(EventEmitter2);
    const seen: { event: AlertResolvedEvent; record: Promise<Alert | null> }[] = [];
    const listener = (event: AlertResolvedEvent) => {
      seen.push({ event, record: db.manager.findOneBy(Alert, { id: event.alertId }) });
    };
    emitter.on(DomainEvents.ALERT_RESOLVED, listener);
    try {
      const submit = (reason: string) =>
        request(server).post(route(alert.id)).set('Authorization', operator).send({ reason });
      const responses = await Promise.all([
        submit('  False alarm  '),
        submit('  Duplicate call  '),
      ]);
      expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
      const success = responses.find(({ status }) => status === 200);
      const conflict = responses.find(({ status }) => status === 409);
      expect(conflict?.body).toMatchObject({ error: 'INVALID_TRANSITION' });
      const { data } = success?.body as {
        data: { alertId: string; status: AlertStatus; dismissReason: string; handledAt: string };
      };
      expect(data).toMatchObject({ alertId: alert.id, status: AlertStatus.DISMISSED });
      expect(['False alarm', 'Duplicate call']).toContain(data.dismissReason);
      expect(new Date(data.handledAt).toISOString()).toBe(data.handledAt);
      expect(seen).toHaveLength(1);
      expect(seen[0].event).toMatchObject({
        alertId: alert.id,
        resolution: AlertStatus.DISMISSED,
        reporterId: reporter.id,
      });
      expect(seen[0].event).not.toHaveProperty('dismissReason');
      await expect(seen[0].record).resolves.toMatchObject({
        status: AlertStatus.DISMISSED,
        dismissReason: data.dismissReason,
        handledAt: new Date(data.handledAt),
      });
    } finally {
      emitter.off(DomainEvents.ALERT_RESOLVED, listener);
    }
  });

  function submit(id: string, action: 'confirm' | 'merge', body: object, authorization = operator) {
    return request(server)
      .post(`/api/v1/alerts/${id}/${action}`)
      .set('Authorization', authorization)
      .send(body);
  }

  function classifiedAlert(reporterId?: string) {
    return newAlert(reporterId, { incidentTypeId, priority: IncidentPriority.HIGH });
  }

  it('confirms once, links the reporter and copies private evidence metadata in the transaction', async () => {
    const reporter = await user(UserRole.REPORTER);
    const alert = await classifiedAlert(reporter.id);
    const image = await db.manager.save(
      db.manager.create(AlertAttachment, {
        alertId: alert.id,
        filePath: `/api/v1/uploads/${randomUUID()}`,
        originalName: 'scene.png',
        fileSize: 100,
        mimeType: 'image/png',
      }),
    );
    const emitter = app.get(EventEmitter2);
    const committedReads: Promise<Alert | null>[] = [];
    const listener = (event: AlertResolvedEvent) => {
      committedReads.push(db.manager.findOneBy(Alert, { id: event.alertId }));
    };
    const createdListener = jest.fn();
    emitter.on(DomainEvents.ALERT_RESOLVED, listener);
    emitter.on(DomainEvents.INCIDENT_CREATED, createdListener);
    try {
      const responses = await Promise.all([
        submit(alert.id, 'confirm', { title: 'Fire at warehouse' }),
        submit(alert.id, 'confirm', { title: 'Fire at warehouse' }),
      ]);
      expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
      const winner = responses.find((response) => response.status === 200);
      const { data } = winner?.body as { data: { incidentId: string; incidentCode: string } };
      expect(data).toMatchObject({ alertId: alert.id, status: AlertStatus.CONFIRMED });
      expect(data.incidentCode).toMatch(/^INC-\d{8}-\d{4}$/);
      expect(committedReads).toHaveLength(1);
      expect(createdListener).toHaveBeenCalledTimes(1);
      await expect(committedReads[0]).resolves.toMatchObject({
        incidentId: data.incidentId,
        status: AlertStatus.CONFIRMED,
      });
      await expect(db.manager.findOneBy(Incident, { id: data.incidentId })).resolves.toMatchObject({
        status: IncidentStatus.CONFIRMED,
        reporterId: reporter.id,
        priority: IncidentPriority.HIGH,
        incidentTypeId,
        latitude: alert.latitude,
        longitude: alert.longitude,
      });
      await expect(
        db.manager.findOneBy(IncidentAttachment, { incidentId: data.incidentId }),
      ).resolves.toMatchObject({
        filePath: image.filePath,
        sourceAlertId: alert.id,
        uploadedById: reporter.id,
      });
      await expect(
        db.manager.findOneBy(IncidentLog, {
          incidentId: data.incidentId,
          action: LogAction.ALERT_CONFIRMED,
        }),
      ).resolves.toMatchObject({ actorId: operatorId, metadata: { alertId: alert.id } });
      expect(await db.manager.existsBy(AlertAttachment, { id: image.id })).toBe(true);
    } finally {
      emitter.off(DomainEvents.ALERT_RESOLVED, listener);
      emitter.off(DomainEvents.INCIDENT_CREATED, createdListener);
    }
  });

  it('merges into an open incident and rejects closed, missing or already processed targets', async () => {
    const completed = await classifiedAlert();
    const newIncident = await submit(completed.id, 'confirm', { title: 'Merge target' }).expect(
      200,
    );
    const { data } = newIncident.body as { data: { incidentId: string; incidentCode: string } };
    const reporter = await user(UserRole.REPORTER);
    const alert = await newAlert(reporter.id);
    const bus = app.get(EventEmitter2);
    const updated = jest.fn();
    bus.on(DomainEvents.INCIDENT_UPDATED, updated);
    try {
      const result = await submit(alert.id, 'merge', { targetIncidentId: data.incidentId }).expect(
        200,
      );
      expect(result.body).toMatchObject({
        data: {
          alertId: alert.id,
          incidentId: data.incidentId,
          incidentCode: data.incidentCode,
          status: AlertStatus.MERGED,
        },
      });
      expect(updated).toHaveBeenCalledWith(
        expect.objectContaining({
          incidentId: data.incidentId,
          reporterIds: [reporter.id],
          changedFields: ['alerts'],
        }),
      );
      await expect(
        db.manager.findOneBy(IncidentLog, {
          incidentId: data.incidentId,
          action: LogAction.ALERT_MERGED,
        }),
      ).resolves.toMatchObject({ actorId: operatorId, metadata: { alertId: alert.id } });
      await submit(alert.id, 'merge', { targetIncidentId: data.incidentId }).expect(409);
      await db.manager.update(Incident, data.incidentId, { status: IncidentStatus.CLOSED });
      const unprocessed = await newAlert();
      await submit(unprocessed.id, 'merge', { targetIncidentId: data.incidentId }).expect(409);
      await submit(unprocessed.id, 'merge', { targetIncidentId: randomUUID() }).expect(404);
      await expect(db.manager.findOneBy(Alert, { id: unprocessed.id })).resolves.toMatchObject({
        status: AlertStatus.NEW,
      });
      expect(updated).toHaveBeenCalledTimes(1);
    } finally {
      bus.off(DomainEvents.INCIDENT_UPDATED, updated);
    }
  });

  it('denies Commander and validates classification, paired coordinates and incident IDs', async () => {
    const alert = await newAlert();
    const commander = await user(UserRole.COMMANDER);
    await submit(alert.id, 'confirm', { title: 'Denied' }, commander.authorization).expect(403);
    await submit(
      alert.id,
      'merge',
      { targetIncidentId: randomUUID() },
      commander.authorization,
    ).expect(403);
    const missing = await submit(alert.id, 'confirm', { title: 'Unclassified' }).expect(422);
    expect(missing.body).toMatchObject({ error: 'MISSING_CLASSIFICATION' });
    await submit(alert.id, 'confirm', { title: 'Invalid coordinates', latitude: 0 }).expect(400);
    await submit(alert.id, 'merge', { targetIncidentId: 'invalid' }).expect(400);
  });

  it('rolls back the Incident and Alert and skips events if linking audit fails', async () => {
    const alert = await classifiedAlert();
    const logs = app.get(IncidentLogsService);
    const originalRecord = logs.record.bind(logs);
    const audit = jest.spyOn(logs, 'record').mockImplementation(async (manager, input) => {
      if (input.action === LogAction.ALERT_CONFIRMED) throw new Error('Test audit failure');
      await originalRecord(manager, input);
    });
    const bus = app.get(EventEmitter2);
    const listener = jest.fn();
    bus.on(DomainEvents.ALERT_RESOLVED, listener);
    bus.on(DomainEvents.INCIDENT_CREATED, listener);
    try {
      const before = await db.manager.count(IncidentLog);
      await submit(alert.id, 'confirm', { title: 'Rolled back incident' }).expect(500);
      expect(await db.manager.existsBy(Incident, { title: 'Rolled back incident' })).toBe(false);
      expect(await db.manager.count(IncidentLog)).toBe(before);
      await expect(db.manager.findOneBy(Alert, { id: alert.id })).resolves.toMatchObject({
        status: AlertStatus.NEW,
        incidentId: null,
        handledAt: null,
      });
      expect(listener).not.toHaveBeenCalled();
    } finally {
      audit.mockRestore();
      bus.off(DomainEvents.ALERT_RESOLVED, listener);
      bus.off(DomainEvents.INCIDENT_CREATED, listener);
    }
  });
});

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
import { AlertSource, AlertStatus, UserRole } from '../src/common/enums';
import { DomainEvents, type AlertResolvedEvent } from '../src/common/events/domain-events';
import { Alert } from '../src/modules/alerts/entities/alert.entity';
import { User } from '../src/modules/users/entities/user.entity';

describe('Dismiss alerts on PostgreSQL', () => {
  let app: INestApplication;
  let server: Server;
  let db: DataSource;
  let operator: string;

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

  function newAlert(reporterId?: string) {
    return db.manager.save(
      db.manager.create(Alert, {
        source: reporterId ? AlertSource.REPORTER : AlertSource.AUTOMATED,
        reporterId: reporterId ?? null,
        status: AlertStatus.NEW,
        description: 'Test alert',
        latitude: 0,
        longitude: 106.66,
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
    operator = (await user(UserRole.OPERATOR)).authorization;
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
});

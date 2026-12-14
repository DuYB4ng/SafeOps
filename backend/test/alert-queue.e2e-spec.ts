import type { INestApplication } from '@nestjs/common';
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
  UserRole,
} from '../src/common/enums';
import { Alert } from '../src/modules/alerts/entities/alert.entity';
import { IncidentType } from '../src/modules/incident-types/entities/incident-type.entity';
import { Incident } from '../src/modules/incidents/entities/incident.entity';
import { User } from '../src/modules/users/entities/user.entity';

describe('Alert queue on PostgreSQL', () => {
  const url = '/api/v1/alerts';
  let app: INestApplication;
  let server: Server;
  let db: DataSource;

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
  });

  afterAll(async () => {
    await app?.close();
  });

  async function authorization(role: UserRole) {
    const actor = await db.manager.save(
      db.manager.create(User, {
        email: `${randomUUID()}@example.test`,
        fullName: 'Queue test',
        isActive: true,
        passwordHash: 'unused',
        role,
      }),
    );
    return `Bearer ${await app.get(JwtService).signAsync({ sub: actor.id })}`;
  }

  it('requires JWT and limits access to queue roles', async () => {
    await request(server).get(url).expect(401);
    const reporter = await authorization(UserRole.REPORTER);
    await request(server).get(url).set('Authorization', reporter).expect(403);
  });

  it('sorts by priority then oldest first, filters status, and omits soft-deleted alerts', async () => {
    const base = {
      latitude: 0,
      longitude: 0,
      source: AlertSource.AUTOMATED,
      status: AlertStatus.NEW,
    };
    const older = new Date('2026-12-11T11:00:00Z');
    const newer = new Date('2026-12-11T11:05:00Z');
    const fixtures = db.manager.create(Alert, [
      { ...base, description: 'unclassified', receivedAt: older },
      { ...base, description: 'newer high', receivedAt: newer, priority: IncidentPriority.HIGH },
      { ...base, description: 'older high', receivedAt: older, priority: IncidentPriority.HIGH },
      { ...base, description: 'critical', receivedAt: newer, priority: IncidentPriority.CRITICAL },
      { ...base, description: 'dismissed', receivedAt: older, status: AlertStatus.DISMISSED },
      { ...base, description: 'deleted', receivedAt: older, deletedAt: newer },
    ]);
    const rows = await db.manager.save(fixtures);
    const operator = await authorization(UserRole.OPERATOR);
    const commander = await authorization(UserRole.COMMANDER);
    const all = await request(server)
      .get(url)
      .query({ limit: 100 })
      .set('Authorization', operator)
      .expect(200);
    const allRows = (all.body as { data: { id: string }[] }).data;
    const ownIds = new Set(rows.map(({ id }) => id));
    expect(allRows.filter((row) => ownIds.has(row.id)).map(({ id }) => id)).toEqual([
      rows[3].id,
      rows[2].id,
      rows[1].id,
      rows[0].id,
    ]);
    const total = await db.manager.countBy(Alert, { status: AlertStatus.NEW });
    const first = await request(server)
      .get(url)
      .query({ limit: 2 })
      .set('Authorization', operator)
      .expect(200);
    expect(first.body).toMatchObject({
      data: allRows.slice(0, 2),
      meta: { total, page: 1, limit: 2, totalPages: Math.ceil(total / 2) },
    });
    const { data } = first.body as { data: Record<string, unknown>[] };
    expect(data[0].allowedActions).toEqual(['CONFIRM', 'DISMISS', 'MERGE']);
    expect(data[0]).not.toHaveProperty('reporter');
    expect(data[0]).not.toHaveProperty('reporterId');
    const second = await request(server)
      .get(url)
      .query({ page: 2, limit: 2 })
      .set('Authorization', commander)
      .expect(200);
    expect(second.body).toMatchObject({
      data: allRows.slice(2, 4).map((row) => ({ ...row, allowedActions: [] })),
    });
    const handled = await request(server)
      .get(url)
      .query({ status: 'DISMISSED' })
      .set('Authorization', operator)
      .expect(200);
    const dismissed = (handled.body as { data: { id: string; allowedActions: string[] }[] }).data;
    expect(dismissed.find(({ id }) => id === rows[4].id)?.allowedActions).toEqual([]);
    await request(server)
      .get(url)
      .query({ status: 'OPEN' })
      .set('Authorization', operator)
      .expect(400);
  });

  it('finds nearby open records of the same type and enforces access', async () => {
    const type = await db.manager.save(
      db.manager.create(IncidentType, { code: 'S34_FIRE', name: 'Fire' }),
    );
    const operator = await authorization(UserRole.OPERATOR);
    const createdBy = await db.manager.findOneByOrFail(User, { role: UserRole.OPERATOR });
    const now = new Date();
    const base = {
      source: AlertSource.OPERATOR,
      status: AlertStatus.NEW,
      description: 'Smoke',
      latitude: 0,
      longitude: 0,
      incidentTypeId: type.id,
      receivedAt: now,
    };
    const [ref, match, old] = await db.manager.save(
      db.manager.create(Alert, [
        base,
        { ...base, latitude: 0.0001 },
        { ...base, receivedAt: new Date(now.getTime() - 600001) },
      ]),
    );
    const incident = {
      incidentTypeId: type.id,
      priority: IncidentPriority.HIGH,
      status: IncidentStatus.CONFIRMED,
      title: 'Nearby fire',
      latitude: 0,
      longitude: 0.0002,
      createdById: createdBy.id,
      createdAt: now,
    };
    const [nearby] = await db.manager.save(
      db.manager.create(Incident, [
        { ...incident, code: 'S34_NEARBY' },
        { ...incident, code: 'S34_CLOSED', status: IncidentStatus.CLOSED },
        { ...incident, code: 'S34_DISTANT', latitude: 0.001 },
        { ...incident, code: 'S34_DELETED', deletedAt: now },
      ]),
    );
    const route = `${url}/${ref.id}/check-duplicate`;
    await request(server).get(route).expect(401);
    await request(server)
      .get(route)
      .set('Authorization', await authorization(UserRole.REPORTER))
      .expect(403);
    const response = await request(server).get(route).set('Authorization', operator).expect(200);
    expect(response.body).toMatchObject({
      data: { alerts: [{ id: match.id }], incidents: [{ id: nearby.id, code: nearby.code }] },
    });
    expect(JSON.stringify(response.body)).not.toContain(old.id);
    await request(server)
      .get(`${url}/${randomUUID()}/check-duplicate`)
      .set('Authorization', operator)
      .expect(404);
  });

  it('finds nearby alerts when the bounding box crosses the antimeridian', async () => {
    const type = await db.manager.save(
      db.manager.create(IncidentType, { code: 'S34_BOUNDARY', name: 'Boundary' }),
    );
    const base = {
      source: AlertSource.AUTOMATED,
      status: AlertStatus.NEW,
      description: 'Boundary alert',
      latitude: 0,
      incidentTypeId: type.id,
      receivedAt: new Date(),
    };
    const [reference, nearby] = await db.manager.save(
      db.manager.create(Alert, [
        { ...base, longitude: 179.9998 },
        { ...base, longitude: -179.9998 },
        { ...base, longitude: -179.998 },
      ]),
    );
    const response = await request(server)
      .get(`${url}/${reference.id}/check-duplicate`)
      .set('Authorization', await authorization(UserRole.OPERATOR))
      .expect(200);
    expect(response.body).toMatchObject({ data: { alerts: [{ id: nearby.id }], incidents: [] } });
  });
});

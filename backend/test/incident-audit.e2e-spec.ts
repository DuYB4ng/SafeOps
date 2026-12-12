import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { DataSource, EntityManager } from 'typeorm';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/bootstrap/setup-app';
import {
  IncidentPriority,
  IncidentStatus,
  LogAction,
  LogActorType,
  UserRole,
} from '../src/common/enums';
import { IncidentLog } from '../src/modules/incident-logs/entities/incident-log.entity';
import { IncidentLogsModule } from '../src/modules/incident-logs/incident-logs.module';
import { IncidentLogsService } from '../src/modules/incident-logs/incident-logs.service';
import { IncidentType } from '../src/modules/incident-types/entities/incident-type.entity';
import { Incident } from '../src/modules/incidents/entities/incident.entity';
import { User } from '../src/modules/users/entities/user.entity';

describe('E4 A3 audit writer on real PostgreSQL', () => {
  let app: INestApplication;
  let db: DataSource;
  let logs: IncidentLogsService;
  let type: IncidentType;
  let actor: User;
  const marker = randomUUID();

  beforeAll(async () => {
    if (process.env.SAFEOPS_E4_TEST_ISOLATED !== '1') {
      throw new Error('Use pnpm test:e4:isolated; development databases are not allowed');
    }
    const module = await Test.createTestingModule({
      imports: [AppModule, IncidentLogsModule],
    }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.init();
    db = app.get(DataSource);
    logs = app.get(IncidentLogsService);
    const users = db.getRepository(User);
    actor = await users.save(
      users.create({
        email: `audit-${marker}@example.test`,
        passwordHash: 'unused-test-fixture',
        fullName: 'Audit test actor',
        role: UserRole.OPERATOR,
        isActive: true,
      }),
    );
    const types = db.getRepository(IncidentType);
    type = await types.save(types.create({ code: `AUDIT_${marker}`, name: 'Audit fixture' }));
  }, 30000);

  afterAll(async () => {
    if (app) await app.close();
  });

  function newIncident(manager: EntityManager) {
    const repository = manager.getRepository(Incident);
    return repository.save(
      repository.create({
        code: `TEST-${randomUUID().slice(0, 20)}`,
        title: 'Audit transaction fixture',
        incidentTypeId: type.id,
        createdById: actor.id,
        priority: IncidentPriority.HIGH,
        latitude: 10.7,
        longitude: 106.6,
      }),
    );
  }

  it('commits business data and INSERT-only audit using the same transaction', async () => {
    const incident = await db.transaction(async (manager) => {
      const item = await newIncident(manager);
      await logs.record(manager, {
        incidentId: item.id,
        actorId: actor.id,
        action: LogAction.STATUS_CHANGED,
        fromValue: null,
        toValue: IncidentStatus.NEW,
        metadata: { source: 'DIRECT' },
      });
      return item;
    });
    const records = await db.getRepository(IncidentLog).findBy({ incidentId: incident.id });
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      actorId: actor.id,
      actorType: LogActorType.USER,
      metadata: { source: 'DIRECT' },
    });
    expect(records[0].id[14]).toBe('7');
    expect(db.getMetadata(IncidentLog).updateDateColumn).toBeUndefined();
    expect(db.getMetadata(IncidentLog).deleteDateColumn).toBeUndefined();
  });

  it('rolls back a business INSERT when audit INSERT fails a real FK constraint', async () => {
    let incidentId = '';
    await expect(
      db.transaction(async (manager) => {
        const item = await newIncident(manager);
        incidentId = item.id;
        await logs.record(manager, {
          incidentId: item.id,
          actorId: randomUUID(),
          action: LogAction.STATUS_CHANGED,
        });
      }),
    ).rejects.toBeDefined();
    expect(await db.getRepository(Incident).existsBy({ id: incidentId })).toBe(false);
    expect(await db.getRepository(IncidentLog).countBy({ incidentId })).toBe(0);
  });

  it('rolls back both a valid audit INSERT and a later failed business operation', async () => {
    const item = await db.transaction((manager) => newIncident(manager));
    await expect(
      db.transaction(async (manager) => {
        await manager.getRepository(Incident).update(item.id, { status: IncidentStatus.CONFIRMED });
        await logs.record(manager, {
          incidentId: item.id,
          actorId: actor.id,
          action: LogAction.STATUS_CHANGED,
          fromValue: IncidentStatus.NEW,
          toValue: IncidentStatus.CONFIRMED,
        });
        throw new Error('Later transaction step failed');
      }),
    ).rejects.toThrow('Later transaction step failed');
    expect((await db.getRepository(Incident).findOneByOrFail({ id: item.id })).status).toBe(
      IncidentStatus.NEW,
    );
    expect(await db.getRepository(IncidentLog).countBy({ incidentId: item.id })).toBe(0);
  });

  it('preserves existing logs when recording additional changes', async () => {
    const item = await db.transaction((manager) => newIncident(manager));
    await db.transaction((manager) =>
      logs.record(manager, {
        incidentId: item.id,
        actorId: null,
        action: LogAction.STATUS_CHANGED,
        toValue: IncidentStatus.NEW,
      }),
    );
    const first = await db.getRepository(IncidentLog).findOneByOrFail({ incidentId: item.id });
    await db.transaction((manager) =>
      logs.record(manager, {
        incidentId: item.id,
        actorId: actor.id,
        action: LogAction.FIELD_UPDATED,
        fromValue: 'old title',
        toValue: 'new title',
        metadata: { field: 'title' },
      }),
    );
    expect(await db.getRepository(IncidentLog).findOneByOrFail({ id: first.id })).toEqual(first);
    expect(await db.getRepository(IncidentLog).countBy({ incidentId: item.id })).toBe(2);
    expect(first.actorType).toBe(LogActorType.SYSTEM);
    const timeline = await logs.timeline(item.id);
    expect(timeline.map((log) => log.id)[0]).toBe(first.id);
    expect(JSON.stringify(timeline)).not.toContain('passwordHash');
    expect(JSON.stringify(timeline)).not.toContain('unused-test-fixture');
  });

  it('refuses a global manager even on a database with valid schema', async () => {
    await expect(
      logs.record(db.manager, {
        incidentId: randomUUID(),
        actorId: actor.id,
        action: LogAction.STATUS_CHANGED,
      }),
    ).rejects.toThrow('active transaction');
  });
});

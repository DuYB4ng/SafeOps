import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import {
  AlertSource,
  AlertStatus as A,
  IncidentPriority as P,
  IncidentStatus as I,
  UnitStatus as U,
  UnitType,
  UserRole as R,
} from '../src/common/enums';
import { Alert } from '../src/modules/alerts/entities/alert.entity';
import { Incident } from '../src/modules/incidents/entities/incident.entity';
import { IncidentType } from '../src/modules/incident-types/entities/incident-type.entity';
import { Unit } from '../src/modules/units/entities/unit.entity';
import { User } from '../src/modules/users/entities/user.entity';
import { StatisticsPeriod } from '../src/modules/statistics/dto/statistics-query.dto';
import { AlertStatisticsReadService } from '../src/modules/alerts/alert-statistics-read.service';
import { statisticsWindow } from '../src/modules/statistics/statistics-window';
import { createE9Harness } from './support/e9-harness';

type Counts = Record<string, number>;
type Rates = Record<string, number | null>;
type Envelope<T> = { data: T; success: boolean; statusCode: number; requestId: string };

describe('E9 real PostgreSQL statistics', () => {
  let harness: Awaited<ReturnType<typeof createE9Harness>>;
  const tokens = new Map<R, string>();
  let creatorId: string;
  let typeId: string;
  let now: Date;
  const paths = [
    'overview',
    'incidents-by-type',
    'incidents-timeline',
    'sla-breached',
    'response-times',
  ];
  const get = (path: string, role = R.COMMANDER) =>
    request(harness.url)
      .get(`/api/v1/statistics/${path}`)
      .auth(tokens.get(role)!, { type: 'bearer' });
  const at = (minutes: number) => new Date(now.getTime() + minutes * 60000);

  beforeAll(async () => {
    harness = await createE9Harness();
    const unitRepository = harness.db.getRepository(Unit);
    const identityUnit = await unitRepository.save(
      unitRepository.create({
        name: 'Statistics responder identity',
        type: UnitType.SECURITY,
        status: U.OFFLINE,
      }),
    );
    const repo = harness.db.getRepository(User);
    for (const role of Object.values(R)) {
      const user = await repo.save(
        repo.create({
          email: `${randomUUID()}@example.test`,
          fullName: 'Statistics identity',
          passwordHash: 'unused-fixture',
          role,
          isActive: true,
          phone: '0912345678',
          unitId: role === R.RESPONDER ? identityUnit.id : null,
        }),
      );
      if (role === R.OPERATOR) creatorId = user.id;
      tokens.set(role, await harness.app.get(JwtService).signAsync({ sub: user.id }));
    }
  }, 40000);
  afterAll(async () => {
    await harness?.close();
  });
  beforeEach(async () => {
    // Only this harness's own newly created database; never mutate another suite/dev DB.
    for (const table of ['alerts', 'incidents', 'units'])
      await harness.db.query(
        `UPDATE ${table} SET deleted_at = CURRENT_TIMESTAMP WHERE deleted_at IS NULL`,
      );
    const clock = await harness.db.query<[{ now: Date }]>('SELECT CURRENT_TIMESTAMP AS now');
    now = clock[0].now;
    const repo = harness.db.getRepository(IncidentType);
    typeId = (
      await repo.save(
        repo.create({
          code: `T_${randomUUID().replace(/-/g, '')}`,
          name: 'Historical type',
          suggestedUnitTypes: [],
        }),
      )
    ).id;
  });

  async function incident(fields: Partial<Incident> = {}) {
    const repo = harness.db.getRepository(Incident);
    return repo.save(
      repo.create({
        code: `E9-${randomUUID().slice(0, 20)}`,
        title: 'Private incident',
        incidentTypeId: typeId,
        createdById: creatorId,
        priority: P.HIGH,
        status: I.NEW,
        latitude: 10.7625,
        longitude: 106.66,
        ...fields,
      }),
    );
  }
  async function alert(fields: Partial<Alert> = {}) {
    const repo = harness.db.getRepository(Alert);
    return repo.save(
      repo.create({
        source: AlertSource.AUTOMATED,
        status: A.NEW,
        description: 'Private 0912345678',
        latitude: 10.7625,
        longitude: 106.66,
        receivedAt: at(-1),
        ...fields,
      }),
    );
  }
  async function unit(status: U, deleted = false) {
    const repo = harness.db.getRepository(Unit);
    await repo.save(
      repo.create({
        name: 'Unit',
        type: UnitType.SECURITY,
        status,
        deletedAt: deleted ? at(0) : null,
      }),
    );
  }

  it.each(paths)('requires a JWT for %s', async (path) => {
    await request(harness.url).get(`/api/v1/statistics/${path}`).expect(401);
  });

  it.each([R.REPORTER, R.RESPONDER])('denies every statistic to %s', async (role) => {
    for (const path of paths) await get(path, role).expect(403);
  });

  it.each([R.OPERATOR, R.COMMANDER, R.ADMIN])(
    'enforces the endpoint role matrix for %s',
    async (role) => {
      for (const path of paths)
        await get(path, role).expect(path === 'response-times' && role === R.OPERATOR ? 403 : 200);
    },
  );

  it('returns empty/null rather than invented statistics', async () => {
    const result = await get('overview').expect(200);
    const envelope = result.body as Envelope<Counts>;
    expect(envelope).toMatchObject({
      success: true,
      statusCode: 200,
      requestId: expect.any(String) as string,
    });
    expect(Object.values(envelope.data)).toEqual([0, 0, 0, 0, 0, 0]);
    expect((await get('incidents-by-type')).body as Envelope<unknown[]>).toMatchObject({
      data: [],
    });
    expect((await get('sla-breached')).body as Envelope<unknown[]>).toMatchObject({ data: [] });
    const metrics = (await get('response-times')).body as Envelope<Rates>;
    expect(Object.values(metrics.data)).toEqual(Array<null>(7).fill(null));
  });

  it('counts open/critical/backlog and units without terminal or soft-delete leakage', async () => {
    for (const status of Object.values(I)) await incident({ status, priority: P.CRITICAL });
    await incident({ status: I.CONFIRMED, confirmedAt: at(-20), dispatchSlaBreachedAt: at(-5) });
    await incident({ status: I.CLOSED, confirmedAt: at(-20), dispatchSlaBreachedAt: at(-5) });
    await incident({ deletedAt: at(0), priority: P.CRITICAL });
    await alert({ confirmSlaBreachedAt: at(-1) });
    await alert({ status: A.DISMISSED, confirmSlaBreachedAt: at(-1) });
    await alert({ deletedAt: at(0), confirmSlaBreachedAt: at(-1) });
    await unit(U.AVAILABLE);
    await unit(U.BUSY);
    await unit(U.OFFLINE);
    await unit(U.AVAILABLE, true);
    expect(((await get('overview').expect(200)).body as Envelope<Counts>).data).toEqual({
      activeIncidentsCount: 6,
      pendingAlertsCount: 1,
      availableUnitsCount: 1,
      busyUnitsCount: 1,
      criticalIncidentsCount: 5,
      slaBreachedCount: 2,
    });
  });

  it('retains historical classifications and excludes deleted/out-of-period/future incidents', async () => {
    await incident();
    await incident();
    await incident({ deletedAt: at(0) });
    await incident({ createdAt: at(-60 * 24 * 40) });
    await incident({ createdAt: at(60) });
    await harness.db.getRepository(IncidentType).update(typeId, { isActive: false });
    const response = await get('incidents-by-type?period=week').expect(200);
    const rows = (response.body as Envelope<{ typeId: string; count: number }[]>).data;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ typeId, typeName: 'Historical type', count: 2 });
  });

  it.each([
    ['day', 1],
    ['week', 7],
    ['month', 30],
  ] as const)('zero-fills %s into %i Vietnam days', async (period, size) => {
    const window = statisticsWindow(period as StatisticsPeriod, now);
    await incident({ createdAt: window.start });
    await incident({ createdAt: new Date(window.start.getTime() - 1) });
    const response = await get(`incidents-timeline?period=${period}`).expect(200);
    const rows = (response.body as Envelope<{ date: string; count: number }[]>).data;
    expect(rows).toHaveLength(size);
    expect(rows[0]).toEqual({ date: window.dates[0], count: 1 });
    expect(rows.reduce((sum, row) => sum + row.count, 0)).toBe(1);
  });

  it.each([
    '?period=year',
    '?period=',
    '?period=day&period=week',
    '?period[foo]=day',
    '?unknown=1',
  ])('rejects invalid query %s', async (query) => {
    await get(`incidents-by-type${query}`).expect(400);
  });

  it('rejects filters on point-in-time overview', async () => {
    await get('overview?period=week').expect(400);
  });

  it('lists only active persisted breaches in the selected period with safe due times', async () => {
    const a = await alert({ priority: null, receivedAt: at(-20), confirmSlaBreachedAt: at(-3) });
    const i = await incident({
      status: I.CONFIRMED,
      confirmedAt: at(-20),
      priority: P.CRITICAL,
      dispatchSlaBreachedAt: at(-3),
    });
    await incident({
      status: I.DISPATCHED,
      confirmedAt: at(-20),
      firstDispatchedAt: at(-10),
      dispatchSlaBreachedAt: at(-3),
    });
    await alert({ receivedAt: at(-60000), confirmSlaBreachedAt: at(-3) });
    const response = await get('sla-breached?period=week').expect(200);
    const cases = (
      response.body as Envelope<
        {
          kind: string;
          alertId?: string;
          incidentId?: string;
          dueAt: string;
          overdueMinutes: number;
        }[]
      >
    ).data;
    expect(cases).toHaveLength(2);
    expect(cases[0]).toMatchObject({
      kind: 'DISPATCH',
      incidentId: i.id,
      dueAt: at(-15).toISOString(),
    });
    expect(cases[1]).toMatchObject({ kind: 'CONFIRM', alertId: a.id, dueAt: at(-5).toISOString() });
    expect(cases[0].overdueMinutes).toBeGreaterThanOrEqual(15);
    expect(JSON.stringify(cases)).not.toMatch(/phone|description|0912345678|reporter/);
  });

  it('calculates stage averages and weights both SLA clocks, not notifications', async () => {
    await alert({ status: A.CONFIRMED, receivedAt: at(-30), handledAt: at(-28), priority: P.HIGH });
    await alert({ status: A.DISMISSED, receivedAt: at(-30), handledAt: at(-20), priority: P.HIGH });
    await alert({
      status: A.NEW,
      receivedAt: at(-30),
      priority: P.HIGH,
      confirmSlaBreachedAt: at(-10),
    });
    await alert({ status: A.NEW, receivedAt: at(-1), priority: P.HIGH }); // not yet assessable
    await incident({
      status: I.CLOSED,
      confirmedAt: at(-30),
      firstDispatchedAt: at(-25),
      firstOnSceneAt: at(-15),
      resolvedAt: at(-5),
    });
    await incident({ status: I.CONFIRMED, confirmedAt: at(-30), dispatchSlaBreachedAt: at(-10) });
    await incident({ status: I.CANCELLED, confirmedAt: at(-30), firstDispatchedAt: at(-20) });
    const rates = ((await get('response-times').expect(200)).body as Envelope<Rates>).data;
    expect(rates).toEqual({
      averageConfirmMinutes: 2,
      averageDispatchMinutes: 5,
      averageOnSceneMinutes: 10,
      averageResolutionMinutes: 10,
      slaComplianceRatePercent: 40,
      slaBreachRatePercent: 60,
      falseAlarmRatePercent: 50,
    });
  });

  it('does not turn missing, negative or future milestones into zero-valued samples', async () => {
    await alert({ status: A.CONFIRMED, receivedAt: at(-10), handledAt: at(-11) });
    await alert({ status: A.CONFIRMED, receivedAt: at(-10), handledAt: at(60) });
    await incident({ status: I.CLOSED, confirmedAt: at(-10), firstDispatchedAt: at(-11) });
    await incident({ status: I.CLOSED, confirmedAt: at(-10), firstDispatchedAt: at(60) });
    const rates = ((await get('response-times').expect(200)).body as Envelope<Rates>).data;
    expect(Object.values(rates)).toEqual(Array<null>(7).fill(null));
  });

  it('keeps committed breach flags even when a milestone duration looks compliant', async () => {
    await alert({
      status: A.CONFIRMED,
      receivedAt: at(-3),
      handledAt: at(-2),
      confirmSlaBreachedAt: at(-2),
    });
    const rates = ((await get('response-times')).body as Envelope<Rates>).data;
    expect(rates).toMatchObject({
      averageConfirmMinutes: 1,
      slaComplianceRatePercent: 0,
      slaBreachRatePercent: 100,
    });
  });

  it('counts exact-deadline completions as compliant and preserves a real zero duration', async () => {
    await alert({ status: A.CONFIRMED, priority: P.HIGH, receivedAt: at(-10), handledAt: at(-5) });
    await incident({ status: I.DISPATCHED, confirmedAt: at(-10), firstDispatchedAt: at(-10) });
    const rates = ((await get('response-times').expect(200)).body as Envelope<Rates>).data;
    expect(rates).toMatchObject({
      averageConfirmMinutes: 5,
      averageDispatchMinutes: 0,
      slaComplianceRatePercent: 100,
      slaBreachRatePercent: 0,
    });
  });

  it('does not expose database details on an aggregate failure', async () => {
    const fault = jest
      .spyOn(harness.app.get(AlertStatisticsReadService), 'overview')
      .mockRejectedValueOnce(new Error('SELECT private_database_credentials'));
    try {
      const response = await get('overview').expect(500);
      expect(JSON.stringify(response.body)).not.toMatch(/SELECT|private_database|stack/);
    } finally {
      fault.mockRestore();
    }
  });

  it('runs aggregate reads in a read-only repeatable snapshot', async () => {
    const queries: string[] = [];
    const logger = jest.spyOn(harness.db.logger, 'logQuery').mockImplementation((sql: string) => {
      queries.push(sql);
    });
    try {
      await get('overview').expect(200);
    } finally {
      logger.mockRestore();
    }
    expect(queries).toContain('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    expect(queries).toContain('SET TRANSACTION READ ONLY');
    expect(queries.some((sql) => /^(INSERT|UPDATE|DELETE)/i.test(sql))).toBe(false);
  });
});

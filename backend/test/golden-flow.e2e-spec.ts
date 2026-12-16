import { hash } from 'bcrypt';
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import request from 'supertest';
import {
  AlertSource,
  AlertStatus,
  DispatchStatus,
  IncidentPriority,
  IncidentStatus,
  UnitStatus,
  UnitType,
  UserRole,
} from '../src/common/enums';
import { IncidentLogsService } from '../src/modules/incident-logs/incident-logs.service';
import { IncidentLog } from '../src/modules/incident-logs/entities/incident-log.entity';
import { Alert } from '../src/modules/alerts/entities/alert.entity';
import { Incident } from '../src/modules/incidents/entities/incident.entity';
import { Dispatch } from '../src/modules/dispatch/entities/dispatch.entity';
import { Unit } from '../src/modules/units/entities/unit.entity';
import { User } from '../src/modules/users/entities/user.entity';
import { createE9Harness } from './support/e9-harness';

type Data = { id: string; version: number; status: string; [key: string]: unknown };
type Envelope<T> = { data: T; success: boolean; requestId: string };

describe('E9 Golden Flow through real HTTP APIs and PostgreSQL', () => {
  let harness: Awaited<ReturnType<typeof createE9Harness>>;
  let admin: string;
  let operator: string;
  let commander: string;
  let reporter: string;
  let responder: string;
  let outsider: string;
  let unit: Data;
  let otherUnit: Data;
  let typeId: string;
  const phone = '0912345678';
  const password = `Test-${randomBytes(12).toString('hex')}`;
  const data = (response: request.Response) => (response.body as Envelope<Data>).data;
  const post = (path: string, token: string, body: object) =>
    request(harness.url).post(`/api/v1/${path}`).auth(token, { type: 'bearer' }).send(body);
  const get = (path: string, token: string) =>
    request(harness.url).get(`/api/v1/${path}`).auth(token, { type: 'bearer' });

  async function login(email: string) {
    const response = await request(harness.url)
      .post('/api/v1/auth/login')
      .send({ email, password })
      .expect(200);
    return (response.body as Envelope<{ accessToken: string }>).data.accessToken;
  }
  async function user(role: UserRole, unitId?: string) {
    const email = `${randomUUID()}@example.test`;
    await post('users', admin, {
      email,
      password,
      fullName: role,
      role,
      ...(unitId ? { unitId } : {}),
    }).expect(201);
    return login(email);
  }
  async function confirmedIncident() {
    const item = data(
      await post('incidents', operator, {
        title: 'E9 concurrency check',
        incidentTypeId: typeId,
        priority: IncidentPriority.HIGH,
        latitude: 10.7625,
        longitude: 106.66,
      }).expect(201),
    );
    return data(
      await post(`incidents/${item.id}/confirm`, operator, { version: item.version }).expect(200),
    );
  }

  beforeAll(async () => {
    harness = await createE9Harness();
    // Only the initial administrator is a DB bootstrap fixture. Other actors log in through Auth.
    const email = `${randomUUID()}@example.test`;
    const repo = harness.db.getRepository(User);
    await repo.save(
      repo.create({
        email,
        fullName: 'E9 administrator',
        passwordHash: await hash(password, 10),
        role: UserRole.ADMIN,
        isActive: true,
      }),
    );
    admin = await login(email);
    operator = await user(UserRole.OPERATOR);
    commander = await user(UserRole.COMMANDER);
    for (const code of ['SECURITY', 'FIRE', 'MEDICAL', 'INFRASTRUCTURE', 'OTHER']) {
      const result = data(
        await post('incident-types', admin, {
          code,
          name: code,
          suggestedUnitTypes: [UnitType.FIRE_FIGHTING, UnitType.SECURITY],
        }).expect(201),
      );
      if (code === 'FIRE') typeId = result.id;
    }
    unit = data(
      await post('units', admin, {
        name: 'E9 fire team',
        type: UnitType.FIRE_FIGHTING,
        latitude: 10.7625,
        longitude: 106.66,
      }).expect(201),
    );
    otherUnit = data(
      await post('units', admin, {
        name: 'E9 security team',
        type: UnitType.SECURITY,
        latitude: 10.7625,
        longitude: 106.66,
      }).expect(201),
    );
    // A new team starts OFFLINE. Start its shift through the real E5 route.
    for (const team of [unit, otherUnit]) {
      const shifted = await request(harness.url)
        .patch(`/api/v1/units/${team.id}/status`)
        .auth(operator, { type: 'bearer' })
        .send({ status: UnitStatus.AVAILABLE, version: team.version })
        .expect(200);
      Object.assign(team, data(shifted));
    }
    responder = await user(UserRole.RESPONDER, unit.id);
    outsider = await user(UserRole.RESPONDER, otherUnit.id);
    const reportEmail = `${randomUUID()}@example.test`;
    await request(harness.url)
      .post('/api/v1/auth/register')
      .send({ email: reportEmail, password, fullName: 'E9 reporter', phone })
      .expect(201);
    reporter = await login(reportEmail);
  }, 45000);
  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => {
    await harness?.close();
  });

  it('runs report → confirm → suggestions → manual dispatch → progress → close, preserving privacy and audit', async () => {
    const report = data(
      await post('alerts', reporter, {
        description: 'E9 synthetic fire report',
        incidentTypeId: typeId,
        priority: IncidentPriority.HIGH,
        latitude: 10.7625,
        longitude: 106.66,
      }).expect(201),
    );
    expect(report.status).toBe(AlertStatus.NEW);
    const confirmation = data(
      await post(`alerts/${report.id}/confirm`, operator, { title: 'E9 verified fire' }).expect(
        200,
      ),
    );
    const id = confirmation.incidentId as string;
    expect(data(await get(`incidents/${id}`, operator).expect(200)).status).toBe(
      IncidentStatus.CONFIRMED,
    );
    const before = await harness.db.getRepository(Dispatch).count({ where: { incidentId: id } });
    const suggestions = await get(`units/suggestions?incidentId=${id}`, operator).expect(200);
    const choices = (suggestions.body as Envelope<{ incidentId: string; data: Data[] }>).data.data;
    expect(choices[0]).toMatchObject({ id: unit.id, recommended: true, distanceMeters: 0 });
    expect(choices.find((item) => item.id === otherUnit.id)).toBeDefined();
    // BR-15: suggestions do not create any command or occupy a team.
    expect(await harness.db.getRepository(Dispatch).count({ where: { incidentId: id } })).toBe(
      before,
    );
    expect(data(await get(`units/${unit.id}`, operator)).status).toBe(UnitStatus.AVAILABLE);
    let task = data(
      await post('dispatches', operator, { incidentId: id, unitId: unit.id }).expect(201),
    );
    expect(task.status).toBe(DispatchStatus.ASSIGNED);
    expect(data(await get(`units/${unit.id}`, operator)).status).toBe(UnitStatus.BUSY);
    expect(data(await get(`incidents/${id}`, operator)).status).toBe(IncidentStatus.DISPATCHED);
    await post(`dispatches/${task.id}/accept`, outsider, { version: task.version }).expect(403);
    await get(`incidents/${id}`, outsider).expect(403);
    for (const token of [operator, commander, responder, admin, reporter]) {
      const detail = data(await get(`incidents/${id}`, token).expect(200));
      const profile = detail.reporter as { phone: string | null };
      expect(profile.phone).toBe(token === operator || token === commander ? phone : null);
      expect(JSON.stringify(detail)).not.toMatch(/passwordHash|tokenHash/);
      if (token !== operator && token !== commander)
        expect(JSON.stringify(detail)).not.toContain(phone);
    }
    await post(`dispatches/${task.id}/done`, responder, { version: task.version }).expect(409);
    for (const [action, dispatchStatus, incidentStatus] of [
      ['accept', DispatchStatus.ACCEPTED, IncidentStatus.DISPATCHED],
      ['en-route', DispatchStatus.EN_ROUTE, IncidentStatus.DISPATCHED],
      ['on-scene', DispatchStatus.ON_SCENE, IncidentStatus.IN_PROGRESS],
      ['done', DispatchStatus.DONE, IncidentStatus.RESOLVED],
    ] as const) {
      task = data(
        await post(`dispatches/${task.id}/${action}`, responder, {
          version: task.version,
          ...(action === 'done' ? { resultNote: 'Synthetic fire controlled' } : {}),
        }).expect(200),
      );
      expect(task.status).toBe(dispatchStatus);
      expect(data(await get(`incidents/${id}`, operator)).status).toBe(incidentStatus);
    }
    expect(data(await get(`units/${unit.id}`, operator)).status).toBe(UnitStatus.AVAILABLE);
    const resolved = data(await get(`incidents/${id}`, operator));
    await post(`incidents/${id}/close`, operator, { version: resolved.version }).expect(422);
    const closed = data(
      await post(`incidents/${id}/close`, operator, {
        version: resolved.version,
        resolutionNote: 'E9 closed',
      }).expect(200),
    );
    expect(closed.status).toBe(IncidentStatus.CLOSED);
    const logs = (await get(`incidents/${id}/logs`, operator).expect(200)).body as Envelope<
      { action: string; toValue: string }[]
    >;
    expect(logs.data.some((log) => log.action === 'DISPATCH_CREATED')).toBe(true);
    expect(logs.data.at(-1)).toMatchObject({
      action: 'STATUS_CHANGED',
      toValue: IncidentStatus.CLOSED,
    });
    await get(`incidents/${id}/logs`, reporter).expect(403);
    const record = await harness.db.getRepository(Incident).findOneByOrFail({ id });
    expect(record.firstDispatchedAt).toBeInstanceOf(Date);
    expect(record.firstOnSceneAt).toBeInstanceOf(Date);
    expect(record.resolvedAt).toBeInstanceOf(Date);
    const counts = (await get('statistics/incidents-by-type', operator).expect(200))
      .body as Envelope<{ typeId: string; count: number }[]>;
    expect(counts.data.find((row) => row.typeId === typeId)?.count).toBe(1);
  }, 20000);

  it('allows only one simultaneous assignment of an available unit', async () => {
    const first = await confirmedIncident();
    const second = await confirmedIncident();
    const results = await Promise.all(
      [first, second].map((item) =>
        post('dispatches', operator, { incidentId: item.id, unitId: unit.id }),
      ),
    );
    expect(results.map((item) => item.status).sort()).toEqual([201, 409]);
    const winner = data(results.find((item) => item.status === 201)!);
    expect((results.find((item) => item.status === 409)!.body as { error: string }).error).toBe(
      'UNIT_NOT_AVAILABLE',
    );
    await post(`dispatches/${winner.id}/cancel`, operator, {
      version: winner.version,
      reason: 'End isolated concurrency check',
    }).expect(200);
    expect(data(await get(`units/${unit.id}`, operator)).status).toBe(UnitStatus.AVAILABLE);
  });

  it('rolls back assignment, team occupation and audit when the audit writer fails', async () => {
    const incident = await confirmedIncident();
    const before = await harness.db
      .getRepository(IncidentLog)
      .count({ where: { incidentId: incident.id } });
    jest
      .spyOn(harness.app.get(IncidentLogsService), 'record')
      .mockRejectedValueOnce(new Error('Injected audit failure'));
    const failed = await post('dispatches', operator, {
      incidentId: incident.id,
      unitId: unit.id,
    }).expect(500);
    expect(JSON.stringify(failed.body)).not.toMatch(/stack|Injected audit/);
    expect(
      await harness.db.getRepository(Dispatch).count({ where: { incidentId: incident.id } }),
    ).toBe(0);
    expect(
      await harness.db.getRepository(IncidentLog).count({ where: { incidentId: incident.id } }),
    ).toBe(before);
    expect(data(await get(`incidents/${incident.id}`, operator)).status).toBe(
      IncidentStatus.CONFIRMED,
    );
    expect(data(await get(`units/${unit.id}`, operator)).status).toBe(UnitStatus.AVAILABLE);
  });

  it('keeps soft-deleted records physically stored but absent from APIs, suggestions and statistics', async () => {
    const item = await confirmedIncident();
    await harness.db.getRepository(Incident).softDelete(item.id);
    const saved = await harness.db
      .getRepository(Incident)
      .findOne({ where: { id: item.id }, withDeleted: true });
    expect(saved?.deletedAt).toBeInstanceOf(Date);
    await get(`incidents/${item.id}`, operator).expect(404);
    await get(`incidents/${item.id}/logs`, operator).expect(404);
    await get(`units/suggestions?incidentId=${item.id}`, operator).expect(404);
    const after = await confirmedIncident();
    expect(after.code).not.toBe(item.code);
    await harness.db.getRepository(Unit).softDelete(otherUnit.id);
    const choices = (await get(`units/suggestions?incidentId=${after.id}`, operator))
      .body as Envelope<{ incidentId: string; data: Data[] }>;
    expect(choices.data.data.some((choice) => choice.id === otherUnit.id)).toBe(false);
    await harness.db.getRepository(Unit).restore(otherUnit.id);
  });

  async function runSimulator(mode: string, key = process.env.ALERT_API_KEY!) {
    return new Promise<{ code: number | null; output: string }>((resolve, reject) => {
      const child = spawn(
        process.execPath,
        [
          '-r',
          'ts-node/register',
          'scripts/simulate-alerts.ts',
          '--base-url',
          harness.url,
          '--count',
          '2',
          '--interval-ms',
          '100',
          '--mode',
          mode,
        ],
        {
          cwd: join(__dirname, '..'),
          env: { ...process.env, ALERT_API_KEY: key, TS_NODE_PROJECT: 'scripts/tsconfig.json' },
          stdio: ['ignore', 'pipe', 'pipe'],
        },
      );
      let output = '';
      child.stdout.on('data', (chunk: Buffer) => {
        output += chunk.toString();
      });
      child.stderr.on('data', (chunk: Buffer) => {
        output += chunk.toString();
      });
      const timeout = setTimeout(() => {
        child.kill();
        reject(new Error('Simulator timeout'));
      }, 20000);
      child.once('error', (error) => {
        clearTimeout(timeout);
        reject(error);
      });
      child.once('close', (code) => {
        clearTimeout(timeout);
        resolve({ code, output });
      });
    });
  }

  it.each(['sequential', 'random'])(
    'executes the actual simulator CLI in %s mode against HTTP',
    async (mode) => {
      const repo = harness.db.getRepository(Alert);
      const before = await repo.count({ where: { source: AlertSource.AUTOMATED } });
      const result = await runSimulator(mode);
      expect(result.code).toBe(0);
      expect(result.output).toContain('Simulation complete: 2 alerts created.');
      expect(result.output).not.toContain(process.env.ALERT_API_KEY!);
      expect(await repo.count({ where: { source: AlertSource.AUTOMATED } })).toBe(before + 2);
    },
    25000,
  );

  it('rejects a wrong simulator API key without creating or retrying alerts', async () => {
    const before = await harness.db.getRepository(Alert).count();
    const wrongKey = randomBytes(32).toString('hex');
    const result = await runSimulator('sequential', wrongKey);
    expect(result.code).toBe(1);
    expect(result.output).toContain('HTTP 401');
    expect(result.output).not.toContain(wrongKey);
    expect(await harness.db.getRepository(Alert).count()).toBe(before);
  }, 25000);
});

import { EventEmitter2, EventEmitterModule } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { createServer, Server as HttpServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { Server } from 'socket.io';
import { io, Socket } from 'socket.io-client';
import { RealtimeGateway } from './realtime.gateway';
import { RealtimeListener } from './realtime.listener';
import { SOCKET_EVENTS } from './events/socket-events';
import { Rooms } from './rooms';
import { UserRole } from '../../common/enums';

describe('S7.2 event subscriptions with real Socket.IO room routing', () => {
  let module: TestingModule;
  let http: HttpServer;
  let server: Server;
  let events: EventEmitter2;
  const clients: Socket[] = [];
  const received: Record<string, unknown[]>[] = [];
  const identities = [
    { id: 'operator', role: UserRole.OPERATOR },
    { id: 'commander', role: UserRole.COMMANDER },
    { id: 'reporter', role: UserRole.REPORTER },
    { id: 'other-reporter', role: UserRole.REPORTER },
    { id: 'responder', role: UserRole.RESPONDER, unitId: 'unit-a' },
    { id: 'other-responder', role: UserRole.RESPONDER, unitId: 'unit-b' },
    { id: 'admin', role: UserRole.ADMIN },
  ];
  const base = { eventId: randomUUID(), occurredAt: new Date().toISOString() };
  const location = { lat: 10.7625, lng: 106.66 };
  const cases: [string, Record<string, unknown>, number[]][] = [
    [
      'alert.created',
      {
        alertId: 'alert',
        source: 'REPORTER',
        location,
        summary: 'New report',
        receivedAt: base.occurredAt,
      },
      [0, 1],
    ],
    [
      'alert.resolved',
      { alertId: 'alert', resolution: 'DISMISSED', reporterId: 'reporter' },
      [0, 1, 2],
    ],
    [
      'alert.resolved',
      { alertId: 'alert', resolution: 'CONFIRMED', incidentId: 'incident' },
      [0, 1],
    ],
    [
      'incident.created',
      {
        incidentId: 'incident',
        code: 'INC-1',
        type: 'FIRE',
        priority: 'HIGH',
        status: 'NEW',
        location,
      },
      [0, 1],
    ],
    [
      'incident.updated',
      {
        incidentId: 'incident',
        code: 'INC-1',
        status: 'IN_PROGRESS',
        changedFields: ['status'],
        reporterIds: ['reporter', 'operator'],
        activeUnitIds: ['unit-a'],
        operatorIds: ['operator'],
      },
      [0, 1, 2, 4],
    ],
    [
      'dispatch.assigned',
      {
        dispatchId: 'dispatch',
        incidentId: 'incident',
        incidentCode: 'INC-1',
        unitId: 'unit-a',
        type: 'FIRE',
        priority: 'HIGH',
        location,
        recipientUserIds: ['responder'],
      },
      [4],
    ],
    [
      'dispatch.updated',
      {
        dispatchId: 'dispatch',
        incidentId: 'incident',
        unitId: 'unit-a',
        status: 'ACCEPTED',
        previousStatus: 'ASSIGNED',
        recipientUserIds: ['responder'],
      },
      [0, 1, 4],
    ],
    ['unit.updated', { unitId: 'unit-a', status: 'BUSY', location }, [0, 1]],
    [
      'sla.breached',
      {
        kind: 'CONFIRM',
        alertId: 'alert',
        priority: 'HIGH',
        dueAt: base.occurredAt,
        overdueMinutes: 2,
      },
      [0, 1],
    ],
    [
      'sla.breached',
      {
        kind: 'DISPATCH',
        incidentId: 'incident',
        priority: 'HIGH',
        dueAt: base.occurredAt,
        overdueMinutes: 3,
      },
      [0, 1],
    ],
    [
      'notification.created',
      {
        notificationId: 'notification',
        userId: 'reporter',
        type: 'REPORT_UPDATED',
        title: 'Report updated',
        link: '/reports/alert',
      },
      [2],
    ],
  ];

  beforeAll(async () => {
    http = createServer();
    server = new Server(http);
    // Test-only identities isolate routing from S7.1's JWT/DB handshake suite.
    server.on('connection', (socket) => {
      const identity = identities[Number(socket.handshake.auth.index)];
      void socket.join([
        Rooms.user(identity.id),
        Rooms.role(identity.role),
        ...('unitId' in identity ? [Rooms.unit(identity.unitId!)] : []),
      ]);
    });
    await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
    const address = http.address();
    if (!address || typeof address === 'string') throw new Error('Missing test socket port');
    module = await Test.createTestingModule({
      imports: [EventEmitterModule.forRoot()],
      providers: [RealtimeListener, { provide: RealtimeGateway, useValue: { server } }],
    }).compile();
    await module.init();
    events = module.get(EventEmitter2);
    for (let index = 0; index < identities.length; index++) {
      const records: Record<string, unknown[]> = {};
      received.push(records);
      const client = io(`http://127.0.0.1:${address.port}`, {
        autoConnect: false,
        transports: ['websocket'],
        reconnection: false,
        auth: { index },
      });
      clients.push(client);
      client.onAny((event: string, payload: unknown) => {
        if (Object.values(SOCKET_EVENTS).includes(event as never))
          (records[event] ??= []).push(payload);
      });
      client.on('test.flush', (ack: () => void) => ack());
      await new Promise<void>((resolve, reject) => {
        client.once('connect', resolve);
        client.once('connect_error', reject);
        client.connect();
      });
    }
  });

  beforeEach(() => {
    for (const records of received) for (const key of Object.keys(records)) delete records[key];
  });

  afterAll(async () => {
    for (const client of clients) client.disconnect();
    await module?.close();
    await new Promise<void>((resolve) => {
      void server.close(() => resolve());
    });
  });

  it.each(cases)(
    '%s delivers once to authorized rooms and strips private fields (%#)',
    async (name, payload, targets) => {
      const privateFields = {
        phone: '0912345678',
        description: 'Private full report',
        attachments: ['private.png'],
        dismissReason: 'Private reason',
        passwordHash: 'secret',
      };
      await events.emitAsync(name, { ...base, ...payload, ...privateFields });
      // Acknowledgements are ordered after the domain event on each real connection.
      await server.timeout(3000).emitWithAck('test.flush');
      const {
        reporterId,
        reporterIds,
        activeUnitIds,
        operatorIds,
        recipientUserIds,
        userId,
        ...wire
      } = payload;
      void [reporterId, reporterIds, activeUnitIds, operatorIds, recipientUserIds, userId];
      for (let index = 0; index < identities.length; index++) {
        expect(received[index][name] ?? []).toEqual(
          targets.includes(index) ? [{ ...base, ...wire }] : [],
        );
      }
    },
  );
});

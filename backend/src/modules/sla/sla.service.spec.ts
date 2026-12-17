import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DataSource } from 'typeorm';
import { AlertSlaService } from '../alerts/alert-sla.service';
import { IncidentSlaService } from '../incidents/incident-sla.service';
import { NotificationsService } from '../notifications/notifications.service';
import { UsersService } from '../users/users.service';
import { SlaService } from './sla.service';

describe('SLA configurable scheduling', () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it.each([30, 90])(
    'scans every %i seconds rather than on every scheduler tick',
    async (seconds) => {
      jest.useFakeTimers({ now: new Date('2020-01-01T00:00:00Z') });
      const service = new SlaService(
        {} as DataSource,
        {} as AlertSlaService,
        {} as IncidentSlaService,
        {} as UsersService,
        {} as NotificationsService,
        {} as EventEmitter2,
        new ConfigService({ app: { slaCheckIntervalSeconds: seconds } }),
      );
      const scan = jest.spyOn(service, 'scan').mockResolvedValue();
      await service.tick();
      jest.setSystemTime(Date.now() + seconds * 1000 - 1);
      await service.tick();
      expect(scan).not.toHaveBeenCalled();
      jest.setSystemTime(Date.now() + 1);
      await service.tick();
      await service.tick();
      expect(scan).toHaveBeenCalledTimes(1);
      jest.setSystemTime(Date.now() + seconds * 1000);
      await service.tick();
      expect(scan).toHaveBeenCalledTimes(2);
    },
  );

  it('keeps scheduling after a failed database scan', async () => {
    jest.useFakeTimers({ now: new Date('2020-01-01T00:00:00Z') });
    const service = new SlaService(
      {} as DataSource,
      {} as AlertSlaService,
      {} as IncidentSlaService,
      {} as UsersService,
      {} as NotificationsService,
      {} as EventEmitter2,
      new ConfigService({ app: { slaCheckIntervalSeconds: 30 } }),
    );
    const scan = jest
      .spyOn(service, 'scan')
      .mockRejectedValueOnce(new Error('DB unavailable'))
      .mockResolvedValue();
    jest.setSystemTime(Date.now() + 30000);
    await expect(service.tick()).resolves.toBeUndefined();
    jest.setSystemTime(Date.now() + 30000);
    await service.tick();
    expect(scan).toHaveBeenCalledTimes(2);
  });
});

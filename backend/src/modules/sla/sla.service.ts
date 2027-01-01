import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import { IncidentPriority, NotificationType, UserRole } from '../../common/enums';
import { DomainEvents, SlaBreachedEvent } from '../../common/events/domain-events';
import { AlertSlaService } from '../alerts/alert-sla.service';
import { IncidentSlaService } from '../incidents/incident-sla.service';
import { eventIdentity } from '../incidents/incident-effects.service';
import { NotificationsService } from '../notifications/notifications.service';
import { UsersService } from '../users/users.service';
import { SLA_BATCH_SIZE, SLA_MINUTES } from './sla.constants';

@Injectable()
export class SlaService {
  private readonly logger = new Logger(SlaService.name);
  private nextScanAt: number;
  private readonly intervalMs: number;

  constructor(
    private readonly db: DataSource,
    private readonly alerts: AlertSlaService,
    private readonly incidents: IncidentSlaService,
    private readonly users: UsersService,
    private readonly notifications: NotificationsService,
    private readonly events: EventEmitter2,
    config: ConfigService,
  ) {
    this.intervalMs = config.getOrThrow<number>('app.slaCheckIntervalSeconds') * 1000;
    this.nextScanAt = Date.now() + this.intervalMs;
  }

  // One-second scheduler resolution supports any positive interval, including values over 60s.
  @Cron(CronExpression.EVERY_SECOND, { name: 'sla-monitor', waitForCompletion: true })
  async tick(): Promise<void> {
    const now = new Date();
    if (now.getTime() < this.nextScanAt) return;
    this.nextScanAt = now.getTime() + this.intervalMs;
    const startedAt = performance.now();
    try {
      await this.scan(now);
    } catch {
      this.logger.error(
        { job: 'sla-monitor', durationMs: Math.round(performance.now() - startedAt) },
        'SLA scan failed',
      );
    }
  }

  async scan(now = new Date()): Promise<void> {
    const startedAt = performance.now();
    let breachCount = 0;
    for (const kind of ['CONFIRM', 'DISPATCH'] as const) {
      for (const priority of Object.values(IncidentPriority)) {
        let claimed: number;
        do {
          const result = await this.db.transaction(async (manager) => {
            const minutes = SLA_MINUTES[priority][kind];
            const cutoff = new Date(now.getTime() - minutes * 60000);
            const items = await (kind === 'CONFIRM' ? this.alerts : this.incidents).claim(
              manager,
              cutoff,
              priority,
              now,
              SLA_BATCH_SIZE,
            );
            if (!items.length) return [];
            const ids = await this.users.activeRoleIds(manager, [
              UserRole.OPERATOR,
              UserRole.COMMANDER,
            ]);
            const pending = [];
            for (const item of items) {
              const dueAt = new Date(item.startedAt.getTime() + minutes * 60000);
              const event: SlaBreachedEvent = {
                ...eventIdentity(),
                occurredAt: now.toISOString(),
                kind,
                priority,
                ...(kind === 'CONFIRM' ? { alertId: item.id } : { incidentId: item.id }),
                dueAt: dueAt.toISOString(),
                overdueMinutes: Math.ceil((now.getTime() - dueAt.getTime()) / 60000),
              };
              const notices = await this.notifications.record(manager, ids, {
                type: NotificationType.SLA_BREACHED,
                title: kind === 'CONFIRM' ? 'Quá hạn xác nhận cảnh báo' : 'Quá hạn điều phối sự cố',
                link: kind === 'CONFIRM' ? '/alerts' : `/incidents/${item.id}`,
              });
              pending.push({ event, notices });
            }
            return pending;
          });
          claimed = result.length;
          breachCount += claimed;
          for (const { event, notices } of result) {
            try {
              await this.events.emitAsync(DomainEvents.SLA_BREACHED, event);
            } catch {
              this.logger.error(
                {
                  eventName: DomainEvents.SLA_BREACHED,
                  eventId: event.eventId,
                  incidentId: event.incidentId,
                },
                'Post-commit event delivery failed',
              );
            }
            await this.notifications.publish(notices);
          }
        } while (claimed === SLA_BATCH_SIZE);
      }
    }
    if (breachCount > 0) {
      this.logger.log(
        { job: 'sla-monitor', breachCount, durationMs: Math.round(performance.now() - startedAt) },
        'SLA breaches recorded',
      );
    }
  }
}

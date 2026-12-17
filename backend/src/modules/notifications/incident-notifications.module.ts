import { Injectable, Module } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { DataSource } from 'typeorm';
import {
  AlertStatus,
  DispatchStatus,
  IncidentPriority,
  IncidentStatus,
  NotificationType,
  UserRole,
} from '../../common/enums';
import {
  AlertCreatedEvent,
  AlertResolvedEvent,
  DispatchUpdatedEvent,
  DispatchAssignedEvent,
  DomainEvents,
  IncidentUpdatedEvent,
} from '../../common/events/domain-events';
import {
  AlertIncidentLinksModule,
  AlertIncidentLinksService,
} from '../alerts/alert-incident-links.service';
import { UsersModule } from '../users/users.module';
import { UsersService } from '../users/users.service';
import { NotificationsModule } from './notifications.module';
import { NotificationsService, type NotificationCreatedEvent } from './notifications.service';

// Preserve the E4/E6 imports while keeping one shared notification writer.
export {
  NOTIFICATION_CREATED,
  type NotificationCreatedPayload,
  type NotificationCreatedEvent,
} from './notifications.service';

// SLA records notifications atomically with its flag; it must not be recorded again here.
@Injectable()
export class IncidentNotificationsListener {
  constructor(
    private readonly db: DataSource,
    private readonly users: UsersService,
    private readonly notifications: NotificationsService,
    private readonly links: AlertIncidentLinksService,
  ) {}

  @OnEvent(DomainEvents.INCIDENT_UPDATED, { suppressErrors: false })
  async closed(event: IncidentUpdatedEvent): Promise<void> {
    if (event.status !== IncidentStatus.CLOSED || !event.changedFields.includes('status')) return;
    const recorded = await this.db.transaction(async (manager) => {
      const links = await this.links.reportLinks(manager, event.incidentId);
      const result: NotificationCreatedEvent[] = [];
      for (const id of new Set(event.reporterIds)) {
        result.push(
          ...(await this.notifications.record(manager, [id], {
            type: NotificationType.REPORT_UPDATED,
            title: 'Báo cáo đã được xử lý',
            ...(links.has(id) ? { link: links.get(id)! } : {}),
          })),
        );
      }
      return result;
    });
    await this.notifications.publish(recorded);
  }

  @OnEvent(DomainEvents.ALERT_CREATED, { suppressErrors: false })
  async urgent(event: AlertCreatedEvent): Promise<void> {
    if (event.priority !== IncidentPriority.CRITICAL && event.priority !== IncidentPriority.HIGH)
      return;
    const recorded = await this.db.transaction(async (manager) => {
      const ids = await this.users.activeRoleIds(manager, [UserRole.OPERATOR]);
      return this.notifications.record(manager, ids, {
        type: NotificationType.ALERT_HIGH_PRIORITY,
        title: 'Có cảnh báo mức ưu tiên cao',
        link: '/alerts',
      });
    });
    await this.notifications.publish(recorded);
  }

  @OnEvent(DomainEvents.ALERT_RESOLVED, { suppressErrors: false })
  async reportUpdated(event: AlertResolvedEvent): Promise<void> {
    if (
      !event.reporterId ||
      (event.resolution !== AlertStatus.DISMISSED && event.resolution !== AlertStatus.MERGED)
    )
      return;
    await this.persist(
      [event.reporterId],
      NotificationType.REPORT_UPDATED,
      event.resolution === AlertStatus.DISMISSED
        ? 'Báo cáo đã được xem xét'
        : 'Báo cáo đã được liên kết với sự cố',
      `/${event.alertId}`,
    );
  }

  @OnEvent(DomainEvents.DISPATCH_UPDATED, { suppressErrors: false })
  async cancelled(event: DispatchUpdatedEvent): Promise<void> {
    if (
      event.status !== DispatchStatus.CANCELLED ||
      event.previousStatus === DispatchStatus.CANCELLED
    )
      return;
    await this.persist(
      event.recipientUserIds,
      NotificationType.DISPATCH_CANCELLED,
      'Lệnh điều phối đã được thu hồi',
      '/my-tasks',
    );
  }

  @OnEvent(DomainEvents.DISPATCH_ASSIGNED, { suppressErrors: false })
  async assigned(event: DispatchAssignedEvent): Promise<void> {
    await this.persist(
      event.recipientUserIds,
      NotificationType.DISPATCH_ASSIGNED,
      'Bạn có lệnh điều phối mới',
      `/my-tasks/${event.dispatchId}`,
    );
  }

  @OnEvent(DomainEvents.DISPATCH_UPDATED, { suppressErrors: false })
  async declined(event: DispatchUpdatedEvent): Promise<void> {
    if (
      event.status !== DispatchStatus.DECLINED ||
      event.previousStatus === DispatchStatus.DECLINED
    )
      return;
    await this.persist(
      event.recipientUserIds,
      NotificationType.DISPATCH_DECLINED,
      'Lực lượng đã từ chối lệnh điều phối',
      `/incidents/${event.incidentId}`,
    );
  }

  @OnEvent(DomainEvents.INCIDENT_UPDATED, { suppressErrors: false })
  async resolved(event: IncidentUpdatedEvent): Promise<void> {
    if (
      event.status !== IncidentStatus.RESOLVED ||
      event.previousStatus === IncidentStatus.RESOLVED
    )
      return;
    await this.persist(
      event.operatorIds ?? [],
      NotificationType.INCIDENT_RESOLVED,
      'Sự cố đã xử lý xong, chờ đóng',
      `/incidents/${event.incidentId}`,
    );
  }

  private async persist(
    ids: readonly string[],
    type: NotificationType,
    title: string,
    link: string,
  ): Promise<void> {
    const recorded = await this.db.transaction((manager) =>
      this.notifications.record(manager, ids, { type, title, link }),
    );
    await this.notifications.publish(recorded);
  }
}

@Module({
  imports: [UsersModule, NotificationsModule, AlertIncidentLinksModule],
  providers: [IncidentNotificationsListener],
})
export class IncidentNotificationsModule {}

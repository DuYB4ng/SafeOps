import { Injectable, Module } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { DataSource } from 'typeorm';
import { DispatchStatus, IncidentStatus, NotificationType } from '../../common/enums';
import {
  BaseEventPayload,
  DispatchUpdatedEvent,
  DomainEvents,
  IncidentUpdatedEvent,
} from '../../common/events/domain-events';
import { eventIdentity } from '../incidents/incident-effects.service';
import { UsersModule } from '../users/users.module';
import { UsersService } from '../users/users.service';
import { Notification } from './entities/notification.entity';

export const NOTIFICATION_CREATED = 'notification.created';
export interface NotificationCreatedPayload extends BaseEventPayload {
  notificationId: string;
  type: NotificationType;
  title: string;
  body?: string;
  link?: string;
}
export interface NotificationCreatedEvent extends NotificationCreatedPayload {
  userId: string;
}

// Minimal durable notifications required by E4. Other E8 producers and read APIs remain separate.
@Injectable()
export class IncidentNotificationsListener {
  constructor(
    private readonly db: DataSource,
    private readonly users: UsersService,
    private readonly events: EventEmitter2,
  ) {}

  @OnEvent(DomainEvents.INCIDENT_UPDATED, { suppressErrors: false })
  async closed(event: IncidentUpdatedEvent): Promise<void> {
    if (event.status !== IncidentStatus.CLOSED || !event.changedFields.includes('status')) return;
    await this.persist(
      event.reporterIds,
      NotificationType.REPORT_UPDATED,
      'Báo cáo đã được xử lý',
      `/reports/${event.incidentId}`,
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

  private async persist(
    ids: readonly string[],
    type: NotificationType,
    title: string,
    link: string,
  ): Promise<void> {
    const notifications = await this.db.transaction(async (manager) => {
      const userIds = await this.users.activeIds(manager, ids);
      const repository = manager.getRepository(Notification);
      const result: NotificationCreatedEvent[] = [];
      for (const userId of userIds) {
        const item = await repository.save(
          repository.create({ userId, type, title, link, body: null, isRead: false }),
        );
        result.push({ ...eventIdentity(), userId, notificationId: item.id, type, title, link });
      }
      return result;
    });
    // The notification transaction is committed before any notification.created is emitted.
    for (const notification of notifications)
      await this.events.emitAsync(NOTIFICATION_CREATED, notification);
  }
}

@Module({ imports: [UsersModule], providers: [IncidentNotificationsListener] })
export class IncidentNotificationsModule {}

import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DataSource, EntityManager } from 'typeorm';
import { NotificationType } from '../../common/enums';
import { ForbiddenScopeError } from '../../common/errors/business.errors';
import type { BaseEventPayload } from '../../common/events/domain-events';
import { eventIdentity } from '../incidents/incident-effects.service';
import { UsersService } from '../users/users.service';
import { NotificationQueryDto } from './dto/notification-query.dto';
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
export interface NotificationDraft {
  type: NotificationType;
  title: string;
  body?: string;
  link?: string;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  constructor(
    private readonly db: DataSource,
    private readonly users: UsersService,
    private readonly events: EventEmitter2,
  ) {}

  async list(userId: string, query: NotificationQueryDto) {
    const [items, total] = await this.db.getRepository(Notification).findAndCount({
      where: { userId, ...(query.isRead === undefined ? {} : { isRead: query.isRead === 'true' }) },
      order: { createdAt: 'DESC', id: 'DESC' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    });
    return {
      data: items.map((item) => this.dto(item)),
      meta: {
        total,
        page: query.page,
        limit: query.limit,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async unreadCount(userId: string) {
    return { count: await this.db.getRepository(Notification).countBy({ userId, isRead: false }) };
  }

  async markRead(userId: string, id: string) {
    const repository = this.db.getRepository(Notification);
    const item = await repository.findOneBy({ id });
    if (!item) throw new NotFoundException('Notification not found');
    if (item.userId !== userId) throw new ForbiddenScopeError();
    await repository.update({ id, userId, isRead: false }, { isRead: true });
    item.isRead = true;
    return this.dto(item);
  }

  async markAllRead(userId: string) {
    const result = await this.db
      .getRepository(Notification)
      .update({ userId, isRead: false }, { isRead: true });
    return { updatedCount: result.affected ?? 0 };
  }

  // Caller owns the transaction. SLA uses this same writer so a notification failure rolls back its flag.
  async record(
    manager: EntityManager,
    ids: readonly string[],
    draft: NotificationDraft,
  ): Promise<NotificationCreatedEvent[]> {
    const userIds = await this.users.activeIds(manager, ids);
    const repository = manager.getRepository(Notification);
    const result: NotificationCreatedEvent[] = [];
    for (const userId of userIds) {
      const item = await repository.save(
        repository.create({
          userId,
          ...draft,
          body: draft.body ?? null,
          link: draft.link ?? null,
          isRead: false,
        }),
      );
      result.push({ ...eventIdentity(), userId, notificationId: item.id, ...draft });
    }
    return result;
  }

  async publish(events: readonly NotificationCreatedEvent[]): Promise<void> {
    for (const event of events) {
      try {
        await this.events.emitAsync(NOTIFICATION_CREATED, event);
      } catch {
        this.logger.error(
          { eventName: NOTIFICATION_CREATED, eventId: event.eventId },
          'Post-commit event delivery failed',
        );
      }
    }
  }

  private dto(item: Notification) {
    const { id, type, title, body, link, isRead, createdAt } = item;
    return { id, type, title, body, link, isRead, createdAt };
  }
}

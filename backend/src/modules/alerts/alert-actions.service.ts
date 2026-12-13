import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DataSource } from 'typeorm';
import { v7 as uuid } from 'uuid';
import type { AlertStatus } from '../../common/enums';
import { InvalidTransitionError, ReasonRequiredError } from '../../common/errors/business.errors';
import { DomainEvents, type AlertResolvedEvent } from '../../common/events/domain-events';
import { DISMISS_ALERT_TRANSITION } from './alert-transitions';
import { Alert } from './entities/alert.entity';

@Injectable()
export class AlertActionsService {
  private readonly logger = new Logger(AlertActionsService.name);

  constructor(
    private readonly db: DataSource,
    private readonly events: EventEmitter2,
  ) {}

  async dismiss(id: string, reason?: string | null) {
    if (!reason) throw new ReasonRequiredError();
    const { from, to } = DISMISS_ALERT_TRANSITION;
    const allowedFrom: readonly AlertStatus[] = from;

    const { result, reporterId } = await this.db.transaction(async (manager) => {
      const alert = await manager.findOne(Alert, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!alert) throw new NotFoundException('Alert not found.');
      if (!allowedFrom.includes(alert.status)) throw new InvalidTransitionError(alert.status, to);

      const handledAt = new Date();
      await manager.update(Alert, id, { status: to, dismissReason: reason, handledAt });
      return {
        result: { alertId: alert.id, status: to, dismissReason: reason, handledAt },
        reporterId: alert.reporterId,
      };
    });

    const event: AlertResolvedEvent = {
      eventId: uuid(),
      occurredAt: result.handledAt.toISOString(),
      alertId: result.alertId,
      resolution: result.status,
      ...(reporterId ? { reporterId } : {}),
    };
    await this.events
      .emitAsync(DomainEvents.ALERT_RESOLVED, event)
      .catch(() => this.logger.error('Failed to deliver alert.resolved after commit'));

    return result;
  }
}

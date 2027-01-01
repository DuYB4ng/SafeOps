import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomUUID } from 'node:crypto';
import { DomainEventName, DomainEventPayloads } from '../../common/events/domain-events';

export function eventIdentity() {
  return { eventId: randomUUID(), occurredAt: new Date().toISOString() };
}

@Injectable()
export class IncidentEffectsService {
  private readonly logger = new Logger(IncidentEffectsService.name);
  constructor(private readonly events: EventEmitter2) {}

  async publish<K extends DomainEventName>(
    name: K,
    payload: DomainEventPayloads[K],
  ): Promise<void> {
    // Call only after transaction resolution. A committed mutation must not become a false HTTP rollback.
    try {
      await this.events.emitAsync(name, payload);
    } catch {
      this.logger.error(
        {
          eventName: name,
          eventId: payload.eventId,
          incidentId: 'incidentId' in payload ? payload.incidentId : undefined,
        },
        'Post-commit event delivery failed',
      );
    }
  }
}

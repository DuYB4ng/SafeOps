import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { DomainEvents, UserSessionsInvalidatedEvent } from '../../common/events/domain-events';
import { RealtimeGateway } from './realtime.gateway';

@Injectable()
export class RealtimeListener {
  constructor(private readonly gateway: RealtimeGateway) {}

  @OnEvent(DomainEvents.USER_SESSIONS_INVALIDATED)
  invalidateUser(event: UserSessionsInvalidatedEvent): void {
    this.gateway.invalidateSessions(event);
  }
}

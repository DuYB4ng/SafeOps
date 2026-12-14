import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  DispatchUpdatedEvent,
  DispatchAssignedEvent,
  DomainEvents,
  IncidentCreatedEvent,
  IncidentUpdatedEvent,
  UnitUpdatedEvent,
  UserSessionsInvalidatedEvent,
} from '../../common/events/domain-events';
import { UserRole } from '../../common/enums';
import {
  NOTIFICATION_CREATED,
  NotificationCreatedEvent,
} from '../notifications/incident-notifications.module';
import { Rooms } from './rooms';
import { RealtimeGateway } from './realtime.gateway';

@Injectable()
export class RealtimeListener {
  constructor(private readonly gateway: RealtimeGateway) {}

  @OnEvent(DomainEvents.USER_SESSIONS_INVALIDATED)
  invalidateUser(event: UserSessionsInvalidatedEvent): void {
    this.gateway.invalidateSessions(event);
  }

  @OnEvent(DomainEvents.INCIDENT_CREATED, { suppressErrors: false })
  incidentCreated(event: IncidentCreatedEvent): void {
    const { eventId, occurredAt, incidentId, code, type, priority, status, location } = event;
    this.gateway.server
      .to([Rooms.role(UserRole.OPERATOR), Rooms.role(UserRole.COMMANDER)])
      .emit('incident.created', {
        eventId,
        occurredAt,
        incidentId,
        code,
        type,
        priority,
        status,
        location,
      });
  }

  @OnEvent(DomainEvents.INCIDENT_UPDATED, { suppressErrors: false })
  incidentUpdated(event: IncidentUpdatedEvent): void {
    const { eventId, occurredAt, incidentId, code, status, previousStatus, changedFields } = event;
    this.gateway.server
      .to([
        Rooms.role(UserRole.OPERATOR),
        Rooms.role(UserRole.COMMANDER),
        ...event.reporterIds.map(Rooms.user),
        ...event.activeUnitIds.map(Rooms.unit),
      ])
      .emit('incident.updated', {
        eventId,
        occurredAt,
        incidentId,
        code,
        status,
        previousStatus,
        changedFields,
      });
  }

  @OnEvent(DomainEvents.DISPATCH_UPDATED, { suppressErrors: false })
  dispatchUpdated(event: DispatchUpdatedEvent): void {
    const { eventId, occurredAt, dispatchId, incidentId, unitId, status, previousStatus } = event;
    this.gateway.server
      .to([Rooms.role(UserRole.OPERATOR), Rooms.role(UserRole.COMMANDER), Rooms.unit(unitId)])
      .emit('dispatch.updated', {
        eventId,
        occurredAt,
        dispatchId,
        incidentId,
        unitId,
        status,
        previousStatus,
      });
  }

  @OnEvent(DomainEvents.DISPATCH_ASSIGNED, { suppressErrors: false })
  dispatchAssigned(event: DispatchAssignedEvent): void {
    const {
      eventId,
      occurredAt,
      dispatchId,
      incidentId,
      incidentCode,
      unitId,
      type,
      priority,
      location,
      instruction,
    } = event;
    this.gateway.server.to(Rooms.unit(unitId)).emit('dispatch.assigned', {
      eventId,
      occurredAt,
      dispatchId,
      incidentId,
      incidentCode,
      unitId,
      type,
      priority,
      location,
      ...(instruction ? { instruction } : {}),
    });
  }

  @OnEvent(DomainEvents.UNIT_UPDATED, { suppressErrors: false })
  unitUpdated(event: UnitUpdatedEvent): void {
    const { eventId, occurredAt, unitId, status, previousStatus, location } = event;
    this.gateway.server
      .to([Rooms.role(UserRole.OPERATOR), Rooms.role(UserRole.COMMANDER)])
      .emit('unit.updated', { eventId, occurredAt, unitId, status, previousStatus, location });
  }

  @OnEvent(NOTIFICATION_CREATED, { suppressErrors: false })
  notificationCreated(event: NotificationCreatedEvent): void {
    const { eventId, occurredAt, notificationId, type, title, body, link } = event;
    this.gateway.server.to(Rooms.user(event.userId)).emit('notification.created', {
      eventId,
      occurredAt,
      notificationId,
      type,
      title,
      body,
      link,
    });
  }
}

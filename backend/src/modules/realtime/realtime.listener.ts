import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  AlertCreatedEvent,
  AlertResolvedEvent,
  DispatchUpdatedEvent,
  DispatchAssignedEvent,
  DomainEvents,
  IncidentCreatedEvent,
  IncidentUpdatedEvent,
  SlaBreachedEvent,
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
import { SOCKET_EVENTS } from './events/socket-events';

@Injectable()
export class RealtimeListener {
  constructor(private readonly gateway: RealtimeGateway) {}

  @OnEvent(DomainEvents.USER_SESSIONS_INVALIDATED)
  invalidateUser(event: UserSessionsInvalidatedEvent): void {
    this.gateway.invalidateSessions(event);
  }

  @OnEvent(DomainEvents.ALERT_CREATED, { suppressErrors: false })
  alertCreated(event: AlertCreatedEvent): void {
    const { eventId, occurredAt, alertId, source, type, priority, location, summary, receivedAt } =
      event;
    this.gateway.server
      .to([Rooms.role(UserRole.OPERATOR), Rooms.role(UserRole.COMMANDER)])
      .emit(SOCKET_EVENTS.ALERT_CREATED, {
        eventId,
        occurredAt,
        alertId,
        source,
        type,
        priority,
        location,
        summary,
        receivedAt,
      });
  }

  @OnEvent(DomainEvents.ALERT_RESOLVED, { suppressErrors: false })
  alertResolved(event: AlertResolvedEvent): void {
    const { eventId, occurredAt, alertId, resolution, incidentId } = event;
    this.gateway.server
      .to([
        Rooms.role(UserRole.OPERATOR),
        Rooms.role(UserRole.COMMANDER),
        ...(event.reporterId ? [Rooms.user(event.reporterId)] : []),
      ])
      .emit(SOCKET_EVENTS.ALERT_RESOLVED, {
        eventId,
        occurredAt,
        alertId,
        resolution,
        ...(incidentId ? { incidentId } : {}),
      });
  }

  @OnEvent(DomainEvents.SLA_BREACHED, { suppressErrors: false })
  slaBreached(event: SlaBreachedEvent): void {
    const { eventId, occurredAt, kind, alertId, incidentId, priority, dueAt, overdueMinutes } =
      event;
    this.gateway.server
      .to([Rooms.role(UserRole.OPERATOR), Rooms.role(UserRole.COMMANDER)])
      .emit(SOCKET_EVENTS.SLA_BREACHED, {
        eventId,
        occurredAt,
        kind,
        alertId,
        incidentId,
        priority,
        dueAt,
        overdueMinutes,
      });
  }

  @OnEvent(DomainEvents.INCIDENT_CREATED, { suppressErrors: false })
  incidentCreated(event: IncidentCreatedEvent): void {
    const { eventId, occurredAt, incidentId, code, type, priority, status, location } = event;
    this.gateway.server
      .to([Rooms.role(UserRole.OPERATOR), Rooms.role(UserRole.COMMANDER)])
      .emit(SOCKET_EVENTS.INCIDENT_CREATED, {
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
      .emit(SOCKET_EVENTS.INCIDENT_UPDATED, {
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
      .emit(SOCKET_EVENTS.DISPATCH_UPDATED, {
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
    this.gateway.server.to(Rooms.unit(unitId)).emit(SOCKET_EVENTS.DISPATCH_ASSIGNED, {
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
      .emit(SOCKET_EVENTS.UNIT_UPDATED, {
        eventId,
        occurredAt,
        unitId,
        status,
        previousStatus,
        location,
      });
  }

  @OnEvent(NOTIFICATION_CREATED, { suppressErrors: false })
  notificationCreated(event: NotificationCreatedEvent): void {
    const { eventId, occurredAt, notificationId, type, title, body, link } = event;
    this.gateway.server.to(Rooms.user(event.userId)).emit(SOCKET_EVENTS.NOTIFICATION_CREATED, {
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

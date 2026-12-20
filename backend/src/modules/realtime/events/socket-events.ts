import type {
  AlertCreatedEvent,
  AlertResolvedEvent,
  DispatchAssignedEvent,
  DispatchUpdatedEvent,
  IncidentCreatedEvent,
  IncidentUpdatedEvent,
  SlaBreachedEvent,
  UnitUpdatedEvent,
} from '../../../common/events/domain-events';
import { DomainEvents } from '../../../common/events/domain-events';
import {
  NOTIFICATION_CREATED,
  type NotificationCreatedPayload,
} from '../../notifications/incident-notifications.module';

export type { BaseEventPayload } from '../../../common/events/domain-events';

export const SOCKET_EVENTS = {
  ALERT_CREATED: DomainEvents.ALERT_CREATED,
  ALERT_RESOLVED: DomainEvents.ALERT_RESOLVED,
  INCIDENT_CREATED: DomainEvents.INCIDENT_CREATED,
  INCIDENT_UPDATED: DomainEvents.INCIDENT_UPDATED,
  DISPATCH_ASSIGNED: DomainEvents.DISPATCH_ASSIGNED,
  DISPATCH_UPDATED: DomainEvents.DISPATCH_UPDATED,
  UNIT_UPDATED: DomainEvents.UNIT_UPDATED,
  SLA_BREACHED: DomainEvents.SLA_BREACHED,
  NOTIFICATION_CREATED,
} as const;

// Routing metadata stays inside the server. Wire payloads follow realtime-events.md §4.3.
export interface SocketEventPayloads {
  'alert.created': AlertCreatedEvent;
  'alert.resolved': Omit<AlertResolvedEvent, 'reporterId'>;
  'incident.created': IncidentCreatedEvent;
  'incident.updated': Omit<IncidentUpdatedEvent, 'reporterIds' | 'activeUnitIds' | 'operatorIds'>;
  'dispatch.assigned': Omit<DispatchAssignedEvent, 'recipientUserIds'>;
  'dispatch.updated': Omit<DispatchUpdatedEvent, 'recipientUserIds'>;
  'unit.updated': UnitUpdatedEvent;
  'sla.breached': SlaBreachedEvent;
  'notification.created': NotificationCreatedPayload;
}

export type SocketServerEvents = {
  [E in keyof SocketEventPayloads]: (payload: SocketEventPayloads[E]) => void;
};

// Internal events are published after the database transaction commits.
import type {
  AlertSource,
  AlertStatus,
  DispatchStatus,
  IncidentPriority,
  IncidentStatus,
  UnitStatus,
} from '../enums';

export interface EventLocation {
  lat: number;
  lng: number;
}

export const DomainEvents = {
  USER_SESSIONS_INVALIDATED: 'user.sessions-invalidated',
  ALERT_CREATED: 'alert.created',
  ALERT_RESOLVED: 'alert.resolved',
  INCIDENT_CREATED: 'incident.created',
  INCIDENT_UPDATED: 'incident.updated',
  DISPATCH_ASSIGNED: 'dispatch.assigned',
  DISPATCH_UPDATED: 'dispatch.updated',
  UNIT_UPDATED: 'unit.updated',
  SLA_BREACHED: 'sla.breached',
} as const;

export type DomainEventName = (typeof DomainEvents)[keyof typeof DomainEvents];

export interface BaseEventPayload {
  eventId: string;
  occurredAt: string;
}

export interface UserSessionsInvalidatedEvent extends BaseEventPayload {
  userId: string;
  reason: 'ROLE_CHANGED' | 'ACCOUNT_LOCKED' | 'UNIT_CHANGED' | 'PASSWORD_CHANGED';
}

export interface AlertCreatedEvent extends BaseEventPayload {
  alertId: string;
  source: AlertSource;
  type?: string;
  priority?: IncidentPriority;
  location: EventLocation;
  summary: string;
  receivedAt: string;
}

export interface AlertResolvedEvent extends BaseEventPayload {
  alertId: string;
  resolution: Exclude<AlertStatus, AlertStatus.NEW>;
  reporterId?: string;
  incidentId?: string;
}

export interface IncidentCreatedEvent extends BaseEventPayload {
  incidentId: string;
  code: string;
  type: string;
  priority: IncidentPriority;
  status: IncidentStatus;
  location: EventLocation;
}

export interface IncidentUpdatedEvent extends BaseEventPayload {
  incidentId: string;
  code: string;
  status: IncidentStatus;
  previousStatus?: IncidentStatus;
  changedFields: readonly string[];
  reporterIds: readonly string[];
  activeUnitIds: readonly string[];
  operatorIds?: readonly string[]; // E6 notification recipients captured before commit.
}

export interface DispatchAssignedEvent extends BaseEventPayload {
  dispatchId: string;
  incidentId: string;
  incidentCode: string;
  unitId: string;
  type: string;
  priority: IncidentPriority;
  location: EventLocation;
  instruction?: string;
  recipientUserIds: readonly string[];
}

export interface DispatchUpdatedEvent extends BaseEventPayload {
  dispatchId: string;
  incidentId: string;
  unitId: string;
  status: DispatchStatus;
  previousStatus: DispatchStatus | null;
  recipientUserIds: readonly string[];
}

export interface UnitUpdatedEvent extends BaseEventPayload {
  unitId: string;
  status: UnitStatus;
  previousStatus?: UnitStatus;
  location?: EventLocation;
}

export interface SlaBreachedEvent extends BaseEventPayload {
  kind: 'CONFIRM' | 'DISPATCH';
  alertId?: string;
  incidentId?: string;
  priority: IncidentPriority;
  dueAt: string;
  overdueMinutes: number;
}

// Listeners map internal routing data to the public Socket.IO payload.
export interface DomainEventPayloads {
  [DomainEvents.USER_SESSIONS_INVALIDATED]: UserSessionsInvalidatedEvent;
  [DomainEvents.ALERT_CREATED]: AlertCreatedEvent;
  [DomainEvents.ALERT_RESOLVED]: AlertResolvedEvent;
  [DomainEvents.INCIDENT_CREATED]: IncidentCreatedEvent;
  [DomainEvents.INCIDENT_UPDATED]: IncidentUpdatedEvent;
  [DomainEvents.DISPATCH_ASSIGNED]: DispatchAssignedEvent;
  [DomainEvents.DISPATCH_UPDATED]: DispatchUpdatedEvent;
  [DomainEvents.UNIT_UPDATED]: UnitUpdatedEvent;
  [DomainEvents.SLA_BREACHED]: SlaBreachedEvent;
}

// docs/02-architecture/realtime-events.md — mục 4: danh mục sự kiện & kiểu payload Socket.IO.
import type {
  AlertSource,
  DispatchStatus,
  IncidentPriority,
  IncidentStatus,
  IncidentTypeCode,
  NotificationType,
  SlaBreachKind,
  UnitStatus,
} from '@/types/enums';
export interface SocketLocation {
  lat: number;
  lng: number;
}

export const SOCKET_EVENTS = {
  ALERT_CREATED: 'alert.created',
  ALERT_RESOLVED: 'alert.resolved',
  INCIDENT_CREATED: 'incident.created',
  INCIDENT_UPDATED: 'incident.updated',
  DISPATCH_ASSIGNED: 'dispatch.assigned',
  DISPATCH_UPDATED: 'dispatch.updated',
  UNIT_UPDATED: 'unit.updated',
  SLA_BREACHED: 'sla.breached',
  NOTIFICATION_CREATED: 'notification.created',
} as const;

export type SocketEventName = (typeof SOCKET_EVENTS)[keyof typeof SOCKET_EVENTS];

export interface BaseEventPayload {
  eventId: string;
  occurredAt: string;
}

export interface AlertCreatedPayload extends BaseEventPayload {
  alertId: string;
  source: AlertSource;
  type?: IncidentTypeCode;
  priority?: IncidentPriority;
  location: SocketLocation;
  summary: string;
  receivedAt: string;
}

export interface AlertResolvedPayload extends BaseEventPayload {
  alertId: string;
  resolution: 'CONFIRMED' | 'DISMISSED' | 'MERGED';
  incidentId?: string;
}

export interface IncidentCreatedPayload extends BaseEventPayload {
  incidentId: string;
  code: string;
  type: IncidentTypeCode;
  priority: IncidentPriority;
  status: IncidentStatus;
  location: SocketLocation;
}

export interface IncidentUpdatedPayload extends BaseEventPayload {
  incidentId: string;
  code: string;
  status: IncidentStatus;
  previousStatus?: IncidentStatus;
  changedFields: string[];
}

export interface DispatchAssignedPayload extends BaseEventPayload {
  dispatchId: string;
  incidentId: string;
  incidentCode: string;
  unitId: string;
  type: IncidentTypeCode;
  priority: IncidentPriority;
  location: SocketLocation;
  instruction?: string;
}

export interface DispatchUpdatedPayload extends BaseEventPayload {
  dispatchId: string;
  incidentId: string;
  unitId: string;
  status: DispatchStatus;
  previousStatus: DispatchStatus | null;
}

export interface UnitUpdatedPayload extends BaseEventPayload {
  unitId: string;
  status: UnitStatus;
  previousStatus?: UnitStatus;
  location?: SocketLocation;
}

export interface SlaBreachedPayload extends BaseEventPayload {
  kind: SlaBreachKind;
  alertId?: string;
  incidentId?: string;
  priority: IncidentPriority;
  dueAt: string;
  overdueMinutes: number;
}

export interface NotificationCreatedPayload extends BaseEventPayload {
  notificationId: string;
  type: NotificationType;
  title: string;
  body?: string;
  link?: string;
}

export interface SocketEventPayloads {
  [SOCKET_EVENTS.ALERT_CREATED]: AlertCreatedPayload;
  [SOCKET_EVENTS.ALERT_RESOLVED]: AlertResolvedPayload;
  [SOCKET_EVENTS.INCIDENT_CREATED]: IncidentCreatedPayload;
  [SOCKET_EVENTS.INCIDENT_UPDATED]: IncidentUpdatedPayload;
  [SOCKET_EVENTS.DISPATCH_ASSIGNED]: DispatchAssignedPayload;
  [SOCKET_EVENTS.DISPATCH_UPDATED]: DispatchUpdatedPayload;
  [SOCKET_EVENTS.UNIT_UPDATED]: UnitUpdatedPayload;
  [SOCKET_EVENTS.SLA_BREACHED]: SlaBreachedPayload;
  [SOCKET_EVENTS.NOTIFICATION_CREATED]: NotificationCreatedPayload;
}

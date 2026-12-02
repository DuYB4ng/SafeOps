// Bản sao enum từ docs/03-database/erd.md, docs/02-architecture/realtime-events.md
// và docs/04-api/api-contract.md. Backend là nguồn sự thật kiểm soát nghiệp vụ.

export type UserRole = 'REPORTER' | 'OPERATOR' | 'RESPONDER' | 'COMMANDER' | 'ADMIN';

export type IncidentPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type IncidentStatus =
  'NEW' | 'CONFIRMED' | 'DISPATCHED' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED' | 'CANCELLED';

export type AlertSource = 'REPORTER' | 'OPERATOR' | 'AUTOMATED';

export type AlertStatus = 'NEW' | 'CONFIRMED' | 'DISMISSED' | 'MERGED';

export type DispatchStatus =
  'ASSIGNED' | 'ACCEPTED' | 'EN_ROUTE' | 'ON_SCENE' | 'DONE' | 'DECLINED' | 'CANCELLED';

export type UnitType = 'SECURITY' | 'FIRE_FIGHTING' | 'MEDICAL' | 'TECHNICAL';

export type UnitStatus = 'AVAILABLE' | 'BUSY' | 'OFFLINE';

export type NotificationType =
  | 'ALERT_HIGH_PRIORITY'
  | 'DISPATCH_ASSIGNED'
  | 'DISPATCH_DECLINED'
  | 'DISPATCH_CANCELLED'
  | 'INCIDENT_RESOLVED'
  | 'REPORT_UPDATED'
  | 'SLA_BREACHED';

export type ActorType = 'USER' | 'SYSTEM';

export type LogAction =
  | 'STATUS_CHANGED'
  | 'FIELD_UPDATED'
  | 'PRIORITY_CHANGED'
  | 'DISPATCH_CREATED'
  | 'DISPATCH_STATUS_CHANGED'
  | 'ALERT_CONFIRMED'
  | 'ALERT_MERGED'
  | 'ATTACHMENT_ADDED'
  | 'REOPENED';

export type IncidentTypeCode =
  'SECURITY' | 'FIRE' | 'MEDICAL' | 'INFRASTRUCTURE' | 'OTHER' | (string & {});

export type SlaBreachKind = 'CONFIRM' | 'DISPATCH';

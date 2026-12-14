import type { AlertSource, IncidentPriority, IncidentStatus, UnitStatus, UnitType } from './enums';
import type { GeoPoint } from './geo';

/** View models for the explicitly selected Operator UI preview, not backend DTOs. */
export type OperatorScreen =
  'alerts' | 'manual' | 'incidents' | 'detail' | 'create' | 'units' | 'map' | 'notifications';
export type OperatorIncident = GeoPoint & {
  id: string;
  code: string;
  title: string;
  description: string;
  location: string;
  type: string;
  priority: IncidentPriority;
  status: IncidentStatus;
  receivedAt: string;
  unit: string | null;
  overdue: boolean;
  allowedActions: readonly string[];
};
export type OperatorAlert = GeoPoint & {
  id: string;
  code: string;
  title: string;
  location: string;
  source: AlertSource;
  priority: IncidentPriority | null;
  receivedAt: string;
  waitLabel: string;
  duplicateId: string | null;
  allowedActions: readonly string[];
};
export type OperatorUnit = GeoPoint & {
  id: string;
  name: string;
  type: UnitType;
  status: UnitStatus;
  area: string;
  specialty: string;
  members: readonly string[];
  updatedAt: string;
  distanceMeters: number;
};

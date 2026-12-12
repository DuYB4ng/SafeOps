import type { PaginationMeta } from './api';
import type { UnitStatus, UnitType } from './enums';

export type UnitAction = 'CREATE' | 'UPDATE' | 'SET_AVAILABLE' | 'SET_OFFLINE' | 'UPDATE_LOCATION';
export type UnitRecord = {
  id: string;
  name: string;
  type: UnitType;
  status: UnitStatus;
  area: string | null;
  contactInfo: string | null;
  latitude: number | null;
  longitude: number | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  allowedActions: UnitAction[];
  members?: { id: string; fullName: string; isActive: boolean }[];
};
export type UnitsPage = {
  data: UnitRecord[];
  meta: PaginationMeta & { allowedActions?: UnitAction[] };
};
export type UnitInput = {
  name: string;
  type: UnitType;
  area?: string | null;
  contactInfo?: string | null;
  latitude?: number | null;
  longitude?: number | null;
};
export type UnitsQuery = {
  page?: number;
  limit?: number;
  type?: UnitType;
  status?: UnitStatus;
  search?: string;
};
export type UnitSuggestionRecord = UnitRecord & {
  distanceMeters: number | null;
  recommended: boolean;
  groupLabel: string;
};
export type UnitSuggestions = { incidentId: string; data: UnitSuggestionRecord[] };

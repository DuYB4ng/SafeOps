import type { IncidentPriority, IncidentStatus } from '@/types/enums';
import type { GeoPoint } from '@/types/geo';
export type { GeoPoint } from '@/types/geo';

export type ReportCategory = 'FIRE' | 'SECURITY' | 'MEDICAL' | 'INFRASTRUCTURE' | 'OTHER';
export type ReportScene = 'fire' | 'parking' | 'electrical';

// View model minh họa của Reporter, không phải DTO của API.
export type ReporterReport = GeoPoint & {
  id: string;
  title: string;
  description: string;
  category: ReportCategory;
  priority: IncidentPriority | null;
  status: IncidentStatus;
  location: string;
  receivedAt: string;
  scene: ReportScene;
  unit: string | null;
  progress: number;
  supplementRequest?: string;
  update?: { at: string; author: string; message: string };
  timelineTimes?: readonly string[];
  estimatedCompletion?: string;
  unitContact?: { name: string; description: string; communication: string };
  allowedActions: readonly ('ADD_INFORMATION' | 'RATE')[];
};

export type ReportDraft = GeoPoint & {
  locationSelected?: boolean;
  title: string;
  category: string;
  priority: IncidentPriority | null;
  description: string;
  building: string;
  address?: string;
  location: string;
};

export type LiveReport = GeoPoint & {
  id: string;
  description: string;
  receivedAt: string;
  status: 'NEW' | 'CONFIRMED' | 'MERGED' | 'DISMISSED';
  locationDescription: string | null;
  incidentType: { id: string; code: string; name: string } | null;
  priority: IncidentPriority | null;
  incidentId: string | null;
  handledAt: string | null;
  dismissReason: string | null;
  attachments: { id: string; originalName: string; mimeType: string; fileSize: number }[];
};

export type ReportFormErrors = Partial<Record<'title' | 'description' | 'location', string>>;

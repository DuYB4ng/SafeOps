import type {
  ActorType,
  DispatchStatus,
  IncidentPriority,
  IncidentStatus,
  LogAction,
  UnitType,
} from '@/types/enums';

// View model của Dashboard mẫu; giữ trạng thái API nhưng chưa phải DTO đầy đủ.
export type DashboardIncident = {
  id: string;
  code: string;
  title: string;
  source: string;
  priority: IncidentPriority;
  status: IncidentStatus;
  location: string;
  area: string;
  unit: string | null;
  unitName: string | null;
  time: string;
  date: string;
  allowedActions: readonly string[];
};

export type IncidentTypeSummary = {
  id: string;
  code: string;
  name: string;
};

export type IncidentSummary = {
  id: string;
  code: string;
  title: string;
  priority: IncidentPriority;
  status: IncidentStatus;
  latitude: number;
  longitude: number;
  locationDescription: string | null;
  incidentType: IncidentTypeSummary | null;
  version: number;
  createdAt: string;
  activeDispatchesCount?: number;
};

export type IncidentReporterInfo = {
  id: string;
  fullName: string;
  /** BR-09: Chỉ khác null khi Backend trả về cho OPERATOR / COMMANDER. */
  phone: string | null;
};

export type IncidentDispatchSummary = {
  id: string;
  status: DispatchStatus;
  assignedAt: string;
  unit: {
    id: string;
    name: string;
    type: UnitType;
  } | null;
};

export type IncidentAttachmentItem = {
  id: string;
  filePath: string;
  originalName: string;
  fileSize: number;
  mimeType: string;
};

export type IncidentDetail = IncidentSummary & {
  description: string | null;
  reporter?: IncidentReporterInfo | null;
  dispatches?: IncidentDispatchSummary[];
  attachments?: IncidentAttachmentItem[];
  resolutionNote?: string | null;
  cancelReason?: string | null;
  confirmedAt?: string | null;
  firstDispatchedAt?: string | null;
  firstOnSceneAt?: string | null;
  resolvedAt?: string | null;
  closedAt?: string | null;
  cancelledAt?: string | null;
  dispatchSlaBreachedAt?: string | null;
  allowedActions: string[];
  updatedAt?: string;
};

export type IncidentLogItem = {
  id: string;
  incidentId: string;
  actorType: ActorType;
  actor: { id: string; fullName: string } | null;
  action: LogAction;
  fromValue: string | null;
  toValue: string | null;
  reason: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
};

export type IncidentsQuery = {
  page?: number;
  limit?: number;
  status?: IncidentStatus;
  priority?: IncidentPriority;
  typeId?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
};

export type CreateIncidentInput = {
  title: string;
  description?: string | null;
  incidentTypeId: string;
  priority: IncidentPriority;
  latitude: number;
  longitude: number;
  locationDescription?: string | null;
};

export type UpdateIncidentInput = {
  version: number;
  title?: string;
  description?: string | null;
  incidentTypeId?: string;
  latitude?: number;
  longitude?: number;
  locationDescription?: string | null;
};

export type ChangeIncidentPriorityInput = {
  version: number;
  priority: IncidentPriority;
  reason: string;
};

export type CloseIncidentInput = {
  version?: number;
  resolutionNote: string;
};

export type IncidentReasonInput = {
  version?: number;
  reason: string;
};

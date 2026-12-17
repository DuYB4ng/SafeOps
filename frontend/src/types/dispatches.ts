import type { DispatchStatus, IncidentPriority } from '@/types/enums';
import type { IncidentAttachmentItem } from '@/types/incidents';

export type ResponderAction = 'ACCEPT' | 'DECLINE' | 'EN_ROUTE' | 'ON_SCENE' | 'DONE';

export type DispatchTaskIncident = {
  code: string;
  title: string;
  priority?: IncidentPriority | null;
  description?: string | null;
  locationDescription?: string | null;
  latitude?: number | null;
  longitude?: number | null;
};

export type DispatchTask = {
  id: string;
  incidentId: string;
  unitId: string;
  status: DispatchStatus;
  assignedAt: string;
  instruction: string | null;
  declineReason?: string | null;
  cancelReason?: string | null;
  resultNote?: string | null;
  doneAt?: string | null;
  attachments?: IncidentAttachmentItem[];
  allowedActions?: readonly ResponderAction[];
  incident?: DispatchTaskIncident | null;
};

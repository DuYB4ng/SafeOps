import { apiClient } from '@/services/auth.service';
import type {
  CreateIncidentTypeInput,
  IncidentTypeItem,
  UpdateIncidentTypeInput,
} from '@/types/admin';

export type IncidentTypesFilter = {
  includeInactive?: boolean;
  isActive?: boolean;
};

function buildQuery(filter: IncidentTypesFilter): string {
  const params = new URLSearchParams();
  if (typeof filter.isActive === 'boolean') {
    params.set('isActive', String(filter.isActive));
  } else if (filter.includeInactive) {
    params.set('includeInactive', 'true');
  }
  const qs = params.toString();
  return qs ? `/incident-types?${qs}` : '/incident-types';
}

export const incidentTypesApi = {
  list(filter: IncidentTypesFilter = {}): Promise<IncidentTypeItem[]> {
    return apiClient.request<IncidentTypeItem[]>(buildQuery(filter));
  },

  detail(id: string): Promise<IncidentTypeItem> {
    return apiClient.request<IncidentTypeItem>(`/incident-types/${encodeURIComponent(id)}`);
  },

  create(body: CreateIncidentTypeInput): Promise<IncidentTypeItem> {
    return apiClient.request<IncidentTypeItem>('/incident-types', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  },

  update(id: string, body: UpdateIncidentTypeInput): Promise<IncidentTypeItem> {
    return apiClient.request<IncidentTypeItem>(`/incident-types/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  },

  deactivate(id: string): Promise<void> {
    return apiClient.request<void>(`/incident-types/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
};

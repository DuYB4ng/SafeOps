import { apiClient } from '@/services/auth.service';
import type { PaginatedData } from '@/types/api';
import type {
  ChangeIncidentPriorityInput,
  CloseIncidentInput,
  CreateIncidentInput,
  IncidentDetail,
  IncidentLogItem,
  IncidentReasonInput,
  IncidentsQuery,
  IncidentSummary,
  IncidentTypeSummary,
  UpdateIncidentInput,
} from '@/types/incidents';

function buildIncidentsQuery(query: IncidentsQuery): string {
  const params = new URLSearchParams();
  if (query.page) params.set('page', String(query.page));
  if (query.limit) params.set('limit', String(query.limit));
  if (query.status) params.set('status', query.status);
  if (query.priority) params.set('priority', query.priority);
  if (query.typeId) params.set('typeId', query.typeId);
  if (query.search?.trim()) params.set('search', query.search.trim());
  if (query.startDate) params.set('startDate', query.startDate);
  if (query.endDate) params.set('endDate', query.endDate);
  const qs = params.toString();
  return qs ? `/incidents?${qs}` : '/incidents';
}

export const incidentsApi = {
  list(query: IncidentsQuery = {}): Promise<PaginatedData<IncidentSummary>> {
    return apiClient.requestPaginated<IncidentSummary>(buildIncidentsQuery(query));
  },

  detail(id: string): Promise<IncidentDetail> {
    return apiClient.request<IncidentDetail>(`/incidents/${encodeURIComponent(id)}`);
  },

  async logs(id: string): Promise<IncidentLogItem[]> {
    const items = await apiClient.request<unknown[]>(`/incidents/${encodeURIComponent(id)}/logs`, {
      notify: false,
    });
    if (!Array.isArray(items)) return [];
    return items.filter(
      (item): item is IncidentLogItem =>
        item !== null &&
        typeof item === 'object' &&
        'action' in item &&
        typeof (item as { action?: unknown }).action === 'string',
    );
  },

  activeIncidentTypes(): Promise<IncidentTypeSummary[]> {
    return apiClient.request<IncidentTypeSummary[]>('/incident-types');
  },

  create(body: CreateIncidentInput): Promise<IncidentDetail> {
    return apiClient.request<IncidentDetail>('/incidents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  },

  update(id: string, body: UpdateIncidentInput): Promise<IncidentDetail> {
    return apiClient.request<IncidentDetail>(`/incidents/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  },

  changePriority(id: string, body: ChangeIncidentPriorityInput): Promise<IncidentDetail> {
    return apiClient.request<IncidentDetail>(`/incidents/${encodeURIComponent(id)}/priority`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  },

  confirm(id: string, version?: number): Promise<IncidentDetail> {
    return apiClient.request<IncidentDetail>(`/incidents/${encodeURIComponent(id)}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(version !== undefined ? { version } : {}),
    });
  },

  close(id: string, body: CloseIncidentInput): Promise<IncidentDetail> {
    return apiClient.request<IncidentDetail>(`/incidents/${encodeURIComponent(id)}/close`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  },

  cancel(id: string, body: IncidentReasonInput): Promise<IncidentDetail> {
    return apiClient.request<IncidentDetail>(`/incidents/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  },

  reopen(id: string, body: IncidentReasonInput): Promise<IncidentDetail> {
    return apiClient.request<IncidentDetail>(`/incidents/${encodeURIComponent(id)}/reopen`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  },
};

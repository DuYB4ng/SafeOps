import { apiClient } from './auth.service';
import type { IncidentDetail, IncidentSummary, IncidentsQuery } from '@/types/incidents';

export const incidentsReadApi = {
  page: (filters: IncidentsQuery, signal?: AbortSignal) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters))
      if (value !== undefined && value !== '') params.set(key, String(value));
    return apiClient.requestPaginated<IncidentSummary>(`/incidents?${params}`, {
      signal,
      notify: false,
    });
  },
  list: () => apiClient.requestPaginated<IncidentSummary>('/incidents?limit=100'),
  detail: (id: string, options?: { signal?: AbortSignal; notify?: boolean }) =>
    apiClient.request<IncidentDetail>(`/incidents/${encodeURIComponent(id)}`, options),
};

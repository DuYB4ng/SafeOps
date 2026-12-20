import { apiClient } from './auth.service';
import type {
  IncidentDetail,
  IncidentSummary,
  IncidentTypeSummary,
  IncidentsQuery,
} from '@/types/incidents';

export const incidentsReadApi = {
  page: (filters: IncidentsQuery, signal?: AbortSignal, options?: { notify?: boolean }) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value === undefined || value === '') continue;
      if (key === 'search' && typeof value === 'string') {
        const trimmed = value.trim();
        if (trimmed) params.set(key, trimmed);
        continue;
      }
      params.set(key, String(value));
    }
    const qs = params.toString();
    return apiClient.requestPaginated<IncidentSummary>(qs ? `/incidents?${qs}` : '/incidents', {
      signal,
      notify: options?.notify ?? false,
    });
  },
  list: () => apiClient.requestPaginated<IncidentSummary>('/incidents?limit=100'),
  detail: (id: string, options?: { signal?: AbortSignal; notify?: boolean }) =>
    apiClient.request<IncidentDetail>(`/incidents/${encodeURIComponent(id)}`, options),
  activeIncidentTypes: (options?: { signal?: AbortSignal; notify?: boolean }) =>
    apiClient.request<IncidentTypeSummary[]>('/incident-types', options),
};

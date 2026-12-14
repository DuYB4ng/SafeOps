import { apiClient } from './auth.service';
import type { IncidentDetail, IncidentSummary } from '@/types/incidents';

export const incidentsReadApi = {
  list: () => apiClient.requestPaginated<IncidentSummary>('/incidents?limit=100'),
  detail: (id: string, options?: { signal?: AbortSignal; notify?: boolean }) =>
    apiClient.request<IncidentDetail>(`/incidents/${encodeURIComponent(id)}`, options),
};

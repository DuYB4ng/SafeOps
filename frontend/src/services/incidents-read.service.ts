import { apiClient } from './auth.service';
import type { IncidentDetail, IncidentSummary } from '@/types/incidents';
export const incidentsReadApi = {
  list: () => apiClient.requestPaginated<IncidentSummary>('/incidents?limit=100'),
  detail: (id: string) => apiClient.request<IncidentDetail>(`/incidents/${encodeURIComponent(id)}`),
};

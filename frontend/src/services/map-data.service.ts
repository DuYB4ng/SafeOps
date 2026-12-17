import { apiClient } from './auth.service';
import type { IncidentSummary } from '@/types/incidents';
import type { UnitRecord } from '@/types/units';

async function allPages<T extends { id: string }>(
  path: string,
  signal?: AbortSignal,
): Promise<T[]> {
  const items = new Map<string, T>();
  let page = 1;
  let totalPages = 1;
  do {
    const result = await apiClient.requestPaginated<T>(`${path}?page=${page}&limit=100`, {
      signal,
    });
    for (const item of result.data) items.set(item.id, item);
    totalPages = result.meta.totalPages;
    page++;
  } while (page <= totalPages);
  return [...items.values()];
}

// Use the existing scoped read APIs; never substitute fixtures for an API failure.
export const mapDataApi = {
  incidents: async (signal?: AbortSignal): Promise<IncidentSummary[]> => {
    const items = await allPages<IncidentSummary>('/incidents', signal);
    return items.filter((item) => item.status !== 'CLOSED' && item.status !== 'CANCELLED');
  },
  units: (signal?: AbortSignal): Promise<UnitRecord[]> => allPages<UnitRecord>('/units', signal),
};

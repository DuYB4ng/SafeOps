import { apiClient } from './auth.service';
import type { UnitInput, UnitRecord, UnitsPage, UnitsQuery, UnitSuggestions } from '@/types/units';

const json = (body: unknown) => ({
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});
export const unitsApi = {
  list(query: UnitsQuery = {}): Promise<UnitsPage> {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query))
      if (value !== undefined && value !== '') params.set(key, String(value));
    return apiClient.requestPaginated<UnitRecord>(`/units?${params}`);
  },
  detail: (id: string, init?: { signal?: AbortSignal; notify?: boolean }) =>
    apiClient.request<UnitRecord>(`/units/${encodeURIComponent(id)}`, init),
  create: (body: UnitInput) =>
    apiClient.request<UnitRecord>('/units', { method: 'POST', ...json(body) }),
  update: (id: string, body: Partial<UnitInput> & { version: number }) =>
    apiClient.request<UnitRecord>(`/units/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      ...json(body),
    }),
  status: (id: string, body: { status: 'AVAILABLE' | 'OFFLINE'; version: number }) =>
    apiClient.request<UnitRecord>(`/units/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      ...json(body),
    }),
  location: (
    id: string,
    body: { latitude: number | null; longitude: number | null; version: number },
  ) =>
    apiClient.request<UnitRecord>(`/units/${encodeURIComponent(id)}/location`, {
      method: 'PATCH',
      ...json(body),
    }),
  suggestions: (incidentId: string) =>
    apiClient.request<UnitSuggestions>(
      `/units/suggestions?incidentId=${encodeURIComponent(incidentId)}`,
    ),
};

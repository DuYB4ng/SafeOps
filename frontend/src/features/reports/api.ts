import { apiClient } from '@/services/auth.service';
import type { LiveReport, ReportDraft } from '@/types/reports';
import { UTH_MAIN_CAMPUS } from '@/lib/locations';
import { reportsReadApi } from '@/services/reports-read.service';

export type ReportIncidentType = { id: string; code: string; name: string };

export const reportApi = {
  types(signal?: AbortSignal) {
    return apiClient.request<ReportIncidentType[]>('/incident-types', { signal, notify: false });
  },
  list: reportsReadApi.list,
  detail: reportsReadApi.detail,
  image(id: string, signal?: AbortSignal) {
    return apiClient.requestBlob(`/uploads/${encodeURIComponent(id)}`, { signal, notify: false });
  },
  async upload(file: File) {
    const body = new FormData();
    body.append('file', file);
    const { id } = await apiClient.request<{ id: string }>('/uploads', {
      method: 'POST',
      body,
      notify: false,
    });
    return id;
  },
  create(draft: ReportDraft, attachmentIds: string[], incidentTypeId?: string) {
    return apiClient.request<LiveReport>('/alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        description: `${draft.title.trim()}\n\n${draft.description.trim()}`,
        locationDescription: [
          draft.address?.trim() ?? (draft.building === 'uth' ? UTH_MAIN_CAMPUS.address : ''),
          draft.location.trim(),
        ]
          .filter(Boolean)
          .join(' · '),
        latitude: draft.latitude,
        longitude: draft.longitude,
        priority: draft.priority ?? undefined,
        incidentTypeId,
        attachmentIds,
      }),
      notify: false,
    });
  },
};

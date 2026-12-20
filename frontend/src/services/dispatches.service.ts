import { apiClient } from '@/services/auth.service';
import type { DispatchTask, ResponderAction } from '@/types/dispatches';

export type TaskUpdate =
  | { action: 'ACCEPT' | 'EN_ROUTE' | 'ON_SCENE' }
  | { action: 'DECLINE'; reason: string }
  | { action: 'DONE'; resultNote: string; attachmentIds: string[] };

const actionPaths: Record<ResponderAction, string> = {
  ACCEPT: 'accept',
  DECLINE: 'decline',
  EN_ROUTE: 'en-route',
  ON_SCENE: 'on-scene',
  DONE: 'done',
};

export const dispatchesApi = {
  create(body: { incidentId: string; unitId: string; instruction?: string }) {
    return apiClient.request<{
      id: string;
      incidentId: string;
      unitId: string;
      status: 'ASSIGNED';
      assignedAt: string;
    }>('/dispatches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      notify: false,
    });
  },
  list(signal: AbortSignal) {
    return apiClient.request<DispatchTask[]>('/dispatches/my-tasks', { signal, notify: false });
  },
  detail(id: string, signal: AbortSignal) {
    return apiClient.request<DispatchTask>(`/dispatches/${encodeURIComponent(id)}`, {
      signal,
      notify: false,
    });
  },
  update(id: string, update: TaskUpdate) {
    const { action, ...body } = update;
    return apiClient.request<unknown>(
      `/dispatches/${encodeURIComponent(id)}/${actionPaths[action]}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        notify: false,
      },
    );
  },
};

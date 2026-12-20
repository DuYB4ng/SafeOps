import { apiClient } from '@/services/auth.service';
import type { PaginatedData } from '@/types/api';
import type { DispatchStatus } from '@/types/enums';
import type { DispatchTask, ResponderAction } from '@/types/dispatches';

export type TaskUpdate =
  | { action: 'ACCEPT' | 'EN_ROUTE' | 'ON_SCENE' }
  | { action: 'DECLINE'; reason: string }
  | { action: 'DONE'; resultNote: string; attachmentIds: string[] };

export type MyTasksQuery = {
  page?: number;
  limit?: number;
  status?: DispatchStatus;
};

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
  cancel(id: string, body: { reason: string; version?: number }) {
    return apiClient.request<DispatchTask>(`/dispatches/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      notify: false,
    });
  },
  listPage(query: MyTasksQuery, signal: AbortSignal): Promise<PaginatedData<DispatchTask>> {
    const params = new URLSearchParams();
    if (query.page) params.set('page', String(query.page));
    if (query.limit) params.set('limit', String(query.limit));
    if (query.status) params.set('status', query.status);
    const qs = params.toString();
    return apiClient.requestPaginated<DispatchTask>(
      qs ? `/dispatches/my-tasks?${qs}` : '/dispatches/my-tasks',
      { signal, notify: false },
    );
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

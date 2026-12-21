import { z } from 'zod';
import { apiClient } from '@/services/auth.service';

export type PersonalNotification = {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  isRead: boolean;
  createdAt: string;
};

const unreadCountSchema = z.object({ count: z.number().int().nonnegative() });

export const notificationsApi = {
  list(page: number, unreadOnly: boolean, signal: AbortSignal, limit = 20, readOnly = false) {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (unreadOnly) params.set('isRead', 'false');
    else if (readOnly) params.set('isRead', 'true');
    return apiClient.requestPaginated<PersonalNotification>(`/notifications?${params}`, {
      signal,
      notify: false,
    });
  },
  async unreadCount(signal: AbortSignal) {
    const data = await apiClient.request<unknown>('/notifications/unread-count', {
      signal,
      notify: false,
    });
    return unreadCountSchema.parse(data).count;
  },
  markRead(id: string) {
    return apiClient.request<unknown>(`/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
      notify: false,
    });
  },
  markAllRead() {
    return apiClient.request<unknown>('/notifications/mark-all-read', {
      method: 'POST',
      notify: false,
    });
  },
};

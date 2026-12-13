'use client';

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import { notificationsApi } from '@/services/notifications.service';

export function useNotificationCount(userId?: string) {
  return useQuery({
    queryKey: [...queryKeys.notifications.unreadCount(), userId],
    queryFn: ({ signal }) => notificationsApi.unreadCount(signal),
    enabled: Boolean(userId),
    retry: false,
  });
}

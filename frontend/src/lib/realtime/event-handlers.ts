import type { QueryClient, QueryKey } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import {
  SOCKET_EVENTS,
  type SocketEventName,
  type SocketEventPayloads,
} from '@/types/socket-events';

/**
 * Bảng ánh xạ sự kiện Socket.IO -> các khóa TanStack Query cần làm mới.
 * Tham chiếu: docs/02-architecture/realtime-events.md mục 6.2.
 */
export function getInvalidationKeys<E extends SocketEventName>(
  event: E,
  payload: SocketEventPayloads[E],
): QueryKey[] {
  switch (event) {
    case SOCKET_EVENTS.ALERT_CREATED:
      return [queryKeys.alerts.all, queryKeys.dashboard.all];
    case SOCKET_EVENTS.ALERT_RESOLVED:
      return [queryKeys.alerts.all, queryKeys.reports.all, queryKeys.dashboard.all];
    case SOCKET_EVENTS.INCIDENT_CREATED:
      return [
        queryKeys.incidents.all,
        queryKeys.map.all,
        queryKeys.dashboard.all,
        queryKeys.statistics.all,
      ];
    case SOCKET_EVENTS.INCIDENT_UPDATED: {
      const data = payload as SocketEventPayloads[typeof SOCKET_EVENTS.INCIDENT_UPDATED];
      return [
        queryKeys.incidents.all,
        queryKeys.incidents.detail(data.incidentId),
        queryKeys.units.suggestions(data.incidentId),
        queryKeys.map.all,
        queryKeys.myTasks.all,
        queryKeys.reports.all,
        queryKeys.dashboard.all,
        queryKeys.statistics.all,
      ];
    }
    case SOCKET_EVENTS.DISPATCH_ASSIGNED:
      return [queryKeys.myTasks.all, queryKeys.units.all];
    case SOCKET_EVENTS.DISPATCH_UPDATED: {
      const data = payload as SocketEventPayloads[typeof SOCKET_EVENTS.DISPATCH_UPDATED];
      return [
        queryKeys.incidents.detail(data.incidentId),
        queryKeys.dispatches.byIncident(data.incidentId),
        queryKeys.myTasks.all,
        queryKeys.units.all,
        queryKeys.map.all,
        queryKeys.statistics.all,
      ];
    }
    case SOCKET_EVENTS.UNIT_UPDATED:
      return [queryKeys.units.all, queryKeys.map.all, queryKeys.dashboard.all];
    case SOCKET_EVENTS.SLA_BREACHED:
      return [
        queryKeys.alerts.all,
        queryKeys.incidents.all,
        queryKeys.dashboard.all,
        queryKeys.statistics.all,
      ];
    case SOCKET_EVENTS.NOTIFICATION_CREATED:
      return [queryKeys.notifications.all];
    default:
      return [];
  }
}

/**
 * Khử trùng lặp bằng Set giữ tối đa `maxSize` eventId gần nhất (mặc định 50).
 */
export function createEventDeduplicator(maxSize = 50) {
  const seen = new Set<string>();
  return {
    isDuplicate(eventId: string | undefined): boolean {
      if (!eventId) return false;
      if (seen.has(eventId)) return true;
      seen.add(eventId);
      if (seen.size > maxSize) {
        const oldest = seen.values().next().value;
        if (oldest !== undefined) seen.delete(oldest);
      }
      return false;
    },
    clear() {
      seen.clear();
    },
  };
}

/**
 * Gộp (debounce ~300ms) các lệnh invalidateQueries theo từng khóa truy vấn.
 */
export function createDebouncedInvalidator(
  invalidate: (queryKey: QueryKey) => void,
  delayMs = 300,
) {
  const pending = new Map<string, { key: QueryKey; timer: ReturnType<typeof setTimeout> }>();
  const covers = (parent: QueryKey, child: QueryKey) =>
    parent.length <= child.length &&
    parent.every((part, index) => JSON.stringify(part) === JSON.stringify(child[index]));

  return {
    schedule(keys: readonly QueryKey[]) {
      for (const key of keys) {
        const parent = [...pending.values()].find((entry) => covers(entry.key, key));
        const effectiveKey = parent?.key ?? key;
        for (const [serialized, entry] of pending) {
          if (covers(effectiveKey, entry.key)) {
            clearTimeout(entry.timer);
            pending.delete(serialized);
          }
        }
        const serialized = JSON.stringify(effectiveKey);
        const timer = setTimeout(() => {
          pending.delete(serialized);
          invalidate(effectiveKey);
        }, delayMs);
        pending.set(serialized, { key: effectiveKey, timer });
      }
    },
    clear() {
      for (const entry of pending.values()) clearTimeout(entry.timer);
      pending.clear();
    },
  };
}

export function createQueryClientInvalidator(queryClient: QueryClient, delayMs = 300) {
  return createDebouncedInvalidator((queryKey) => {
    void queryClient.invalidateQueries({ queryKey });
  }, delayMs);
}

import { ApiError } from '@/services/api-client';
import { dispatchesApi } from '@/services/dispatches.service';
import { incidentsReadApi } from '@/services/incidents-read.service';
import type { DispatchTaskIncident } from '@/types/dispatches';
import type { DispatchStatus } from '@/types/enums';

const ACTIVE_TASK_STATUSES: readonly DispatchStatus[] = [
  'ASSIGNED',
  'ACCEPTED',
  'EN_ROUTE',
  'ON_SCENE',
];

function hasFullIncidentContext(incident?: DispatchTaskIncident | null): boolean {
  return Boolean(
    incident &&
    incident.description !== undefined &&
    typeof incident.latitude === 'number' &&
    typeof incident.longitude === 'number',
  );
}

export async function getTaskDetail(id: string, signal: AbortSignal) {
  const task = await dispatchesApi.detail(id, signal);
  signal.throwIfAborted();

  const embedded = task.incident;
  const isActive = ACTIVE_TASK_STATUSES.includes(task.status);

  // Backend E4 chỉ cấp scope đọc GET /incidents/:id cho RESPONDER khi còn lệnh active;
  // khi lệnh đã DONE / DECLINED / CANCELLED, GET /incidents/:id sẽ trả 403 FORBIDDEN_SCOPE.
  if (isActive && !hasFullIncidentContext(embedded)) {
    try {
      const detail = await incidentsReadApi.detail(task.incidentId, { signal, notify: false });
      return {
        task,
        incident: {
          code: detail.code,
          title: detail.title,
          priority: detail.priority,
          description: detail.description,
          locationDescription: detail.locationDescription,
          latitude: detail.latitude,
          longitude: detail.longitude,
        } satisfies DispatchTaskIncident,
      };
    } catch (cause) {
      if (cause instanceof Error && cause.name === 'AbortError') throw cause;
      if (signal.aborted) throw cause;
      const canFallback =
        Boolean(embedded) ||
        (cause instanceof ApiError && (cause.statusCode === 403 || cause.statusCode === 404));
      if (!canFallback) throw cause;
    }
  }

  return {
    task,
    incident: {
      code: embedded?.code ?? task.incidentId.slice(0, 8),
      title: embedded?.title ?? 'Nhiệm vụ điều phối hiện trường',
      priority: embedded?.priority ?? null,
      description: embedded?.description ?? null,
      locationDescription: embedded?.locationDescription ?? null,
      latitude: typeof embedded?.latitude === 'number' ? embedded.latitude : null,
      longitude: typeof embedded?.longitude === 'number' ? embedded.longitude : null,
    } satisfies DispatchTaskIncident,
  };
}

'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import { ApiError } from '@/services/api-client';
import { dispatchesApi, type TaskUpdate } from '@/services/dispatches.service';
import { getTaskDetail } from '../api';

export function useMyTasks(unitId?: string | null) {
  return useQuery({
    queryKey: queryKeys.myTasks.list({ unitId }),
    queryFn: ({ signal }) => dispatchesApi.list(signal),
    enabled: Boolean(unitId),
    retry: false,
  });
}

export function useTaskDetail(id: string, unitId?: string | null) {
  return useQuery({
    queryKey: [...queryKeys.myTasks.detail(id), unitId],
    queryFn: ({ signal }) => getTaskDetail(id, signal),
    enabled: Boolean(unitId),
    retry: false,
  });
}

export function useUpdateTask(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (update: TaskUpdate) => dispatchesApi.update(id, update),
    onSettled: async (_result, error) => {
      if (
        error &&
        !(error instanceof ApiError && [404, 409, 0, 500, 502, 503, 504].includes(error.statusCode))
      )
        return;
      await Promise.all([
        client.invalidateQueries({ queryKey: queryKeys.myTasks.all }),
        client.invalidateQueries({ queryKey: queryKeys.incidents.all }),
        client.invalidateQueries({ queryKey: queryKeys.units.all }),
        client.invalidateQueries({ queryKey: queryKeys.map.all }),
        client.invalidateQueries({ queryKey: queryKeys.statistics.all }),
      ]);
    },
  });
}

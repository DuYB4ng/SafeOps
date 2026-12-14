'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import type {
  ChangeIncidentPriorityInput,
  CloseIncidentInput,
  CreateIncidentInput,
  IncidentReasonInput,
  IncidentsQuery,
  UpdateIncidentInput,
} from '@/types/incidents';
import { incidentsApi } from '../api';

export function useIncidents(filters: IncidentsQuery) {
  return useQuery({
    queryKey: queryKeys.incidents.list(filters as Record<string, unknown>),
    queryFn: () => incidentsApi.list(filters),
  });
}

export function useIncident(id: string) {
  return useQuery({
    queryKey: queryKeys.incidents.detail(id),
    queryFn: () => incidentsApi.detail(id),
    enabled: Boolean(id),
  });
}

export function useIncidentLogs(id: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.incidents.logs(id),
    queryFn: () => incidentsApi.logs(id),
    enabled: Boolean(id) && enabled,
    retry: false,
  });
}

export function useActiveIncidentTypes(enabled = true) {
  return useQuery({
    queryKey: queryKeys.incidentTypes.list({ isActive: true }),
    queryFn: () => incidentsApi.activeIncidentTypes(),
    enabled,
    staleTime: 60_000,
  });
}

export function useIncidentMutations(incidentId?: string) {
  const queryClient = useQueryClient();

  const invalidateRelated = async (id?: string) => {
    const targetId = id ?? incidentId;
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.incidents.all }),
      ...(targetId
        ? [
            queryClient.invalidateQueries({ queryKey: queryKeys.incidents.detail(targetId) }),
            queryClient.invalidateQueries({ queryKey: queryKeys.incidents.logs(targetId) }),
          ]
        : []),
      queryClient.invalidateQueries({ queryKey: queryKeys.map.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.units.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.myTasks.all }),
    ]);
  };

  const createIncident = useMutation({
    mutationFn: (input: CreateIncidentInput) => incidentsApi.create(input),
    onSuccess: (created) => {
      void invalidateRelated(created.id);
    },
  });

  const updateIncident = useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateIncidentInput }) =>
      incidentsApi.update(id, body),
    onSuccess: (_data, vars) => {
      void invalidateRelated(vars.id);
    },
  });

  const changePriority = useMutation({
    mutationFn: ({ id, body }: { id: string; body: ChangeIncidentPriorityInput }) =>
      incidentsApi.changePriority(id, body),
    onSuccess: (_data, vars) => {
      void invalidateRelated(vars.id);
    },
  });

  const confirmIncident = useMutation({
    mutationFn: ({ id, version }: { id: string; version?: number }) =>
      incidentsApi.confirm(id, version),
    onSuccess: (_data, vars) => {
      void invalidateRelated(vars.id);
    },
  });

  const closeIncident = useMutation({
    mutationFn: ({ id, body }: { id: string; body: CloseIncidentInput }) =>
      incidentsApi.close(id, body),
    onSuccess: (_data, vars) => {
      void invalidateRelated(vars.id);
    },
  });

  const cancelIncident = useMutation({
    mutationFn: ({ id, body }: { id: string; body: IncidentReasonInput }) =>
      incidentsApi.cancel(id, body),
    onSuccess: (_data, vars) => {
      void invalidateRelated(vars.id);
    },
  });

  const reopenIncident = useMutation({
    mutationFn: ({ id, body }: { id: string; body: IncidentReasonInput }) =>
      incidentsApi.reopen(id, body),
    onSuccess: (_data, vars) => {
      void invalidateRelated(vars.id);
    },
  });

  return {
    createIncident,
    updateIncident,
    changePriority,
    confirmIncident,
    closeIncident,
    cancelIncident,
    reopenIncident,
  };
}

'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import type { CreateIncidentTypeInput, UpdateIncidentTypeInput } from '@/types/admin';
import { incidentTypesApi, type IncidentTypesFilter } from '../api';

export function useIncidentTypes(filter: IncidentTypesFilter = { includeInactive: true }) {
  return useQuery({
    queryKey: queryKeys.incidentTypes.list(filter as Record<string, unknown>),
    queryFn: () => incidentTypesApi.list(filter),
  });
}

export function useIncidentTypeMutations() {
  const queryClient = useQueryClient();

  const invalidate = () => queryClient.invalidateQueries({ queryKey: queryKeys.incidentTypes.all });

  const createMutation = useMutation({
    mutationFn: (input: CreateIncidentTypeInput) => incidentTypesApi.create(input),
    onSuccess: () => {
      void invalidate();
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateIncidentTypeInput }) =>
      incidentTypesApi.update(id, body),
    onSuccess: () => {
      void invalidate();
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: (id: string) => incidentTypesApi.deactivate(id),
    onSuccess: () => {
      void invalidate();
    },
  });

  return {
    createType: createMutation,
    updateType: updateMutation,
    deactivateType: deactivateMutation,
  };
}

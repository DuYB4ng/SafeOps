'use client';

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import { incidentsReadApi } from '@/services/incidents-read.service';
import type { IncidentsQuery } from '@/types/incidents';

export function useIncidents(filters: IncidentsQuery) {
  return useQuery({
    queryKey: queryKeys.incidents.list(filters as Record<string, unknown>),
    queryFn: ({ signal }) => incidentsReadApi.page(filters, signal, { notify: true }),
  });
}

export function useActiveIncidentTypes(enabled = true) {
  return useQuery({
    queryKey: queryKeys.incidentTypes.list({ isActive: true }),
    queryFn: ({ signal }) => incidentsReadApi.activeIncidentTypes({ signal }),
    enabled,
    staleTime: 60_000,
  });
}

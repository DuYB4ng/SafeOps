'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import { unitsApi } from '@/services/units.service';
import type { UnitInput, UnitsQuery } from '@/types/units';

export function useUnits(query: UnitsQuery = {}) {
  return useQuery({ queryKey: queryKeys.units.list(query), queryFn: () => unitsApi.list(query) });
}
export function useUnit(id: string | null) {
  return useQuery({
    queryKey: queryKeys.units.detail(id ?? ''),
    queryFn: () => unitsApi.detail(id!),
    enabled: !!id,
  });
}
export function useUnitSuggestions(incidentId: string | null) {
  return useQuery({
    queryKey: queryKeys.units.suggestions(incidentId ?? ''),
    queryFn: () => unitsApi.suggestions(incidentId!),
    enabled: !!incidentId,
  });
}
export function useUnitMutations() {
  const client = useQueryClient();
  const invalidate = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: queryKeys.units.all }),
      client.invalidateQueries({ queryKey: queryKeys.users.all }),
      client.invalidateQueries({ queryKey: queryKeys.map.all }),
    ]);
  };
  return {
    create: useMutation({
      mutationFn: (body: UnitInput) => unitsApi.create(body),
      onSuccess: invalidate,
    }),
    update: useMutation({
      mutationFn: ({ id, body }: { id: string; body: Partial<UnitInput> & { version: number } }) =>
        unitsApi.update(id, body),
      onSuccess: invalidate,
      onError: invalidate,
    }),
    status: useMutation({
      mutationFn: ({
        id,
        ...body
      }: {
        id: string;
        status: 'AVAILABLE' | 'OFFLINE';
        version: number;
      }) => unitsApi.status(id, body),
      onSuccess: invalidate,
      onError: invalidate,
    }),
    location: useMutation({
      mutationFn: ({
        id,
        ...body
      }: {
        id: string;
        latitude: number | null;
        longitude: number | null;
        version: number;
      }) => unitsApi.location(id, body),
      onSuccess: invalidate,
      onError: invalidate,
    }),
  };
}

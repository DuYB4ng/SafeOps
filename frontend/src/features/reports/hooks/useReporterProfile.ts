'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { queryKeys } from '@/lib/query-keys';
import { authService } from '@/services/auth.service';
import type { UpdateProfileRequest } from '@/types/auth';

export function useReporterProfile() {
  const { user, status } = useAuth();
  return useQuery({
    queryKey: queryKeys.auth.me(user?.id ?? '', authService.session.getRevision()),
    queryFn: ({ signal }) => authService.getMe(signal),
    enabled: status === 'authenticated',
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
}

export function useUpdateReporterProfile() {
  const { user } = useAuth();
  const client = useQueryClient();
  const key = queryKeys.auth.me(user?.id ?? '', authService.session.getRevision());
  return useMutation({
    mutationFn: (values: UpdateProfileRequest) => authService.updateMe(values),
    onMutate: () => client.cancelQueries({ queryKey: key }),
    onSuccess: async (updated) => {
      client.setQueryData(key, updated);
      await client.invalidateQueries({ queryKey: key });
    },
  });
}

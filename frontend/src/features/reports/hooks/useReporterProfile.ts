'use client';

import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { queryKeys } from '@/lib/query-keys';
import { authService } from '@/services/auth.service';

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

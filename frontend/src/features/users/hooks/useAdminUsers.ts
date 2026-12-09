'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import type {
  AdminUsersQuery,
  ChangeAdminUserRoleInput,
  CreateAdminUserInput,
  UpdateAdminUserProfileInput,
} from '@/types/admin';
import { usersAdminApi } from '../api';

export function useAdminUsers(filters: AdminUsersQuery) {
  return useQuery({
    queryKey: queryKeys.users.list(filters as Record<string, unknown>),
    queryFn: () => usersAdminApi.list(filters),
  });
}

export function useUnitOptions(enabled = true) {
  return useQuery({
    queryKey: [...queryKeys.users.all, 'unit-options'] as const,
    queryFn: () => usersAdminApi.unitOptions(),
    enabled,
    staleTime: 60_000,
  });
}

export function useAdminUserMutations() {
  const queryClient = useQueryClient();

  const invalidateUsers = () => queryClient.invalidateQueries({ queryKey: queryKeys.users.all });

  const createMutation = useMutation({
    mutationFn: (input: CreateAdminUserInput) => usersAdminApi.create(input),
    onSuccess: () => {
      void invalidateUsers();
    },
  });

  const updateProfileMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateAdminUserProfileInput }) =>
      usersAdminApi.updateProfile(id, body),
    onSuccess: () => {
      void invalidateUsers();
    },
  });

  const changeRoleMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: ChangeAdminUserRoleInput }) =>
      usersAdminApi.changeRole(id, body),
    onSuccess: () => {
      void invalidateUsers();
    },
  });

  const changeStatusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      usersAdminApi.changeStatus(id, isActive),
    onSuccess: () => {
      void invalidateUsers();
    },
  });

  return {
    createUser: createMutation,
    updateProfile: updateProfileMutation,
    changeRole: changeRoleMutation,
    changeStatus: changeStatusMutation,
  };
}

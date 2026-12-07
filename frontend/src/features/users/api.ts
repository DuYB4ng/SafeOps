import { apiClient } from '@/services/auth.service';
import type { PaginatedData } from '@/types/api';
import type {
  AdminUser,
  AdminUsersQuery,
  ChangeAdminUserRoleInput,
  CreateAdminUserInput,
  UnitOption,
  UpdateAdminUserProfileInput,
} from '@/types/admin';

function buildUsersQueryString(query: AdminUsersQuery): string {
  const params = new URLSearchParams();
  if (query.page) params.set('page', String(query.page));
  if (query.limit) params.set('limit', String(query.limit));
  if (query.role) params.set('role', query.role);
  if (typeof query.isActive === 'boolean') params.set('isActive', String(query.isActive));
  if (query.search?.trim()) params.set('search', query.search.trim());
  const qs = params.toString();
  return qs ? `/users?${qs}` : '/users';
}

export const usersAdminApi = {
  list(query: AdminUsersQuery = {}): Promise<PaginatedData<AdminUser>> {
    return apiClient.requestPaginated<AdminUser>(buildUsersQueryString(query));
  },

  unitOptions(): Promise<UnitOption[]> {
    return apiClient.request<UnitOption[]>('/users/unit-options');
  },

  detail(id: string): Promise<AdminUser> {
    return apiClient.request<AdminUser>(`/users/${encodeURIComponent(id)}`);
  },

  create(body: CreateAdminUserInput): Promise<AdminUser> {
    return apiClient.request<AdminUser>('/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  },

  updateProfile(id: string, body: UpdateAdminUserProfileInput): Promise<AdminUser> {
    return apiClient.request<AdminUser>(`/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  },

  changeRole(id: string, body: ChangeAdminUserRoleInput): Promise<AdminUser> {
    return apiClient.request<AdminUser>(`/users/${encodeURIComponent(id)}/role`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  },

  changeStatus(id: string, isActive: boolean): Promise<AdminUser> {
    return apiClient.request<AdminUser>(`/users/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive }),
    });
  },
};

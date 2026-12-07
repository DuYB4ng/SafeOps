import type { UnitType, UserRole } from '@/types/enums';

export type AdminUser = {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: UserRole;
  unitId: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type UnitOption = {
  id: string;
  name: string;
  type: UnitType;
};

export type AdminUsersQuery = {
  page?: number;
  limit?: number;
  role?: UserRole;
  isActive?: boolean;
  search?: string;
};

export type CreateAdminUserInput = {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  role: UserRole;
  unitId?: string | null;
};

export type UpdateAdminUserProfileInput = {
  fullName?: string;
  phone?: string | null;
  unitId?: string | null;
};

export type ChangeAdminUserRoleInput = {
  role: UserRole;
  unitId?: string | null;
};

export type IncidentTypeItem = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  suggestedUnitTypes: UnitType[];
  isActive: boolean;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type CreateIncidentTypeInput = {
  code: string;
  name: string;
  description?: string | null;
  suggestedUnitTypes: UnitType[];
  displayOrder?: number;
  isActive?: boolean;
};

export type UpdateIncidentTypeInput = Partial<CreateIncidentTypeInput>;

import { UserRole } from '../../../common/enums';
import { User } from '../../users/entities/user.entity';

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  unitId: string | null;
  phone: string | null;
  isActive: boolean;
}

export function toAuthenticatedUser(user: User): AuthenticatedUser {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    unitId: user.unitId ?? null,
    phone: user.phone ?? null,
    isActive: user.isActive,
  };
}

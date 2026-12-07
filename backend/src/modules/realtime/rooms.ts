import { UserRole } from '../../common/enums';

export const Rooms = {
  user: (id: string) => `user:${id}`,
  role: (role: UserRole) => `role:${role}`,
  unit: (id: string) => `unit:${id}`,
};

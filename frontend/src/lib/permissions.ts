import type { UserRole } from '@/types/enums';

export const ROLE_LABELS: Record<UserRole, string> = {
  REPORTER: 'Người báo cáo',
  OPERATOR: 'Điều hành viên',
  RESPONDER: 'Lực lượng xử lý',
  COMMANDER: 'Chỉ huy',
  ADMIN: 'Quản trị viên',
};

export const ROLE_DEFAULT_ROUTE: Record<UserRole, string> = {
  REPORTER: '/',
  OPERATOR: '/dashboard',
  RESPONDER: '/my-tasks',
  COMMANDER: '/dashboard',
  ADMIN: '/dashboard',
};

type RoutePermissionRule = {
  prefix: string;
  roles: readonly UserRole[];
};

// Sắp xếp từ đường dẫn cụ thể nhất đến tổng quát hơn.
const ROUTE_RULES: readonly RoutePermissionRule[] = [
  { prefix: '/admin/users', roles: ['ADMIN'] },
  { prefix: '/admin/incident-types', roles: ['ADMIN'] },
  { prefix: '/admin', roles: ['ADMIN'] },
  { prefix: '/alerts', roles: ['OPERATOR', 'COMMANDER'] },
  { prefix: '/incidents', roles: ['OPERATOR', 'COMMANDER', 'ADMIN', 'RESPONDER', 'REPORTER'] },
  { prefix: '/units', roles: ['OPERATOR', 'COMMANDER', 'ADMIN'] },
  { prefix: '/map', roles: ['OPERATOR', 'COMMANDER', 'ADMIN'] },
  { prefix: '/statistics', roles: ['OPERATOR', 'COMMANDER', 'ADMIN'] },
  { prefix: '/dashboard', roles: ['OPERATOR', 'COMMANDER', 'ADMIN'] },
  { prefix: '/my-tasks', roles: ['RESPONDER'] },
  { prefix: '/reports', roles: ['REPORTER'] },
  { prefix: '/new', roles: ['REPORTER'] },
  { prefix: '/profile', roles: ['REPORTER'] },
  { prefix: '/area-map', roles: ['REPORTER'] },
  { prefix: '/notifications', roles: ['REPORTER', 'OPERATOR', 'RESPONDER', 'COMMANDER', 'ADMIN'] },
];

export function canAccessRoute(role: UserRole, pathname: string): boolean {
  const normalized =
    pathname.endsWith('/') && pathname.length > 1 ? pathname.slice(0, -1) : pathname;
  if (normalized === '/') return role === 'REPORTER';
  if (normalized === '/forbidden') return true;
  const matched = ROUTE_RULES.find(
    (rule) => normalized === rule.prefix || normalized.startsWith(`${rule.prefix}/`),
  );
  if (!matched) return true;
  return matched.roles.includes(role);
}

export function getAuthDestination(role: UserRole, next: string | null): string {
  if (next?.startsWith('/') && !next.startsWith('//') && !/[\\\s]/.test(next)) {
    try {
      const url = new URL(next, 'https://safeops.local');
      const path = decodeURIComponent(url.pathname);
      if (
        url.origin === 'https://safeops.local' &&
        !/^\/(?:api|login|register)(?:\/|$)/.test(path) &&
        !path.startsWith('//') &&
        !path.includes('\\') &&
        canAccessRoute(role, path)
      ) {
        return `${url.pathname}${url.search}${url.hash}`;
      }
    } catch {
      /* Fall back to the role's home for malformed URLs. */
    }
  }
  return ROLE_DEFAULT_ROUTE[role];
}

/** BR-09: Chỉ OPERATOR và COMMANDER được xem SĐT người báo cáo. */
export function canViewReporterPhone(role: UserRole): boolean {
  return role === 'OPERATOR' || role === 'COMMANDER';
}

/** Chỉ COMMANDER và ADMIN được xem khối thống kê thời gian phản hồi 4 chặng. */
export function canViewResponseTimeMetrics(role: UserRole): boolean {
  return role === 'COMMANDER' || role === 'ADMIN';
}

/** ADMIN chỉ xem danh sách sự cố ở chế độ chỉ đọc (không tạo/sửa/điều phối). */
export function canMutateIncidents(role: UserRole): boolean {
  return role === 'OPERATOR' || role === 'COMMANDER';
}

export type AppNavItem = {
  id: string;
  label: string;
  href: string;
  roles: readonly UserRole[];
};

export const APP_NAV_ITEMS: readonly AppNavItem[] = [
  {
    id: 'dashboard',
    label: 'Tổng quan',
    href: '/dashboard',
    roles: ['OPERATOR', 'COMMANDER', 'ADMIN'],
  },
  { id: 'alerts', label: 'Hàng đợi cảnh báo', href: '/alerts', roles: ['OPERATOR', 'COMMANDER'] },
  {
    id: 'alert-intake',
    label: 'Nhập cảnh báo',
    href: '/alerts/new',
    roles: ['OPERATOR', 'COMMANDER'],
  },
  {
    id: 'incidents',
    label: 'Quản lý sự cố',
    href: '/incidents',
    roles: ['OPERATOR', 'COMMANDER', 'ADMIN'],
  },
  {
    id: 'map',
    label: 'Bản đồ trực tuyến',
    href: '/map',
    roles: ['OPERATOR', 'COMMANDER', 'ADMIN'],
  },
  { id: 'units', label: 'Lực lượng', href: '/units', roles: ['OPERATOR', 'COMMANDER', 'ADMIN'] },
  { id: 'my-tasks', label: 'Nhiệm vụ của tôi', href: '/my-tasks', roles: ['RESPONDER'] },
  { id: 'reports', label: 'Báo cáo của tôi', href: '/', roles: ['REPORTER'] },
  { id: 'area-map', label: 'Bản đồ khu vực', href: '/area-map', roles: ['REPORTER'] },
  {
    id: 'statistics',
    label: 'Thống kê & SLA',
    href: '/statistics',
    roles: ['OPERATOR', 'COMMANDER', 'ADMIN'],
  },
  {
    id: 'notifications',
    label: 'Thông báo',
    href: '/notifications',
    roles: ['REPORTER', 'OPERATOR', 'RESPONDER', 'COMMANDER', 'ADMIN'],
  },
  { id: 'admin-users', label: 'Người dùng', href: '/admin/users', roles: ['ADMIN'] },
  {
    id: 'admin-incident-types',
    label: 'Loại sự cố',
    href: '/admin/incident-types',
    roles: ['ADMIN'],
  },
];

export function getNavItemsForRole(role: UserRole): AppNavItem[] {
  return APP_NAV_ITEMS.filter((item) => item.roles.includes(role));
}

const IMPLEMENTED_ROUTE_PREFIXES: readonly string[] = [
  '/alerts/new',
  '/units',
  '/incidents',
  '/dashboard',
  '/map',
  '/admin/users',
  '/admin/incident-types',
  '/my-tasks',
  '/notifications',
  '/statistics',
  '/new',
  '/profile',
  '/area-map',
  '/forbidden',
];

/**
 * Kiểm tra route đã có page thật hay chưa (tránh rơi vào dynamic route `/[id]` của Reporter gây 403 giả).
 */
export function isImplementedRoute(href: string): boolean {
  if (href === '/') return true;
  return IMPLEMENTED_ROUTE_PREFIXES.some(
    (prefix) => href === prefix || href.startsWith(`${prefix}/`),
  );
}

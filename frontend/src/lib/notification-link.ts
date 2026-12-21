import { canAccessRoute, isImplementedRoute } from '@/lib/permissions';
import type { UserRole } from '@/types/enums';

export function getNotificationLink(link: string | null, role: UserRole): string | null {
  if (!link?.startsWith('/') || link.startsWith('//') || /[\\\s]/u.test(link)) return null;

  try {
    const origin = 'https://safeops.local';
    const url = new URL(link, origin);
    const path = decodeURIComponent(url.pathname);
    if (
      url.origin !== origin ||
      /[\\\s]/u.test(path) ||
      /%(?:2f|5c|25)/i.test(url.pathname) ||
      !isImplementedRoute(path) ||
      !canAccessRoute(role, path)
    )
      return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

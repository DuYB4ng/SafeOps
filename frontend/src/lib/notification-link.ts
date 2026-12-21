import { canAccessRoute, isImplementedRoute } from '@/lib/permissions';
import type { UserRole } from '@/types/enums';

const REPORT_PATH =
  /^\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i;
const LEGACY_REPORT_PATH =
  /^\/reports\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i;

export function getNotificationLink(link: string | null, role: UserRole): string | null {
  if (!link?.startsWith('/') || link.startsWith('//') || /[\\\s]/u.test(link)) return null;

  try {
    const origin = 'https://safeops.local';
    const url = new URL(link, origin);
    const path = decodeURIComponent(url.pathname);
    const legacyReport = role === 'REPORTER' ? path.match(LEGACY_REPORT_PATH) : null;
    const reporterReport = role === 'REPORTER' && (REPORT_PATH.test(path) || Boolean(legacyReport));
    if (
      url.origin !== origin ||
      /[\\\s]/u.test(path) ||
      /%(?:2f|5c|25)/i.test(url.pathname) ||
      (!isImplementedRoute(path) && !reporterReport) ||
      !canAccessRoute(role, path)
    )
      return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

export function getNotificationReportTargetId(link: string | null): string | null {
  const target = getNotificationLink(link, 'REPORTER');
  if (!target) return null;
  const path = decodeURIComponent(new URL(target, 'https://safeops.local').pathname);
  return path.match(REPORT_PATH)?.[1] ?? path.match(LEGACY_REPORT_PATH)?.[1] ?? null;
}

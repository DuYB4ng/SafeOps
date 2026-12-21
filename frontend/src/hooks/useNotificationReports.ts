'use client';

import { useQuery, type QueryClient } from '@tanstack/react-query';
import { getNotificationReportTargetId } from '@/lib/notification-link';
import { queryKeys } from '@/lib/query-keys';
import { reportsReadApi } from '@/services/reports-read.service';
import type { LiveReport } from '@/types/reports';

function reportQuery(link: string | null, userId?: string) {
  const id = getNotificationReportTargetId(link);
  // Historical /reports/:id notifications may identify either the Alert or
  // its Incident. Resolve only against reports returned by the own-scope API.
  const legacy = Boolean(id && link?.startsWith('/reports/'));
  return {
    id,
    legacy,
    query: {
      queryKey: legacy
        ? queryKeys.reports.list({ view: 'notification-lookup', userId })
        : [...queryKeys.reports.detail(id ?? ''), 'notification-preview', userId],
      queryFn: async ({ signal }: { signal: AbortSignal }): Promise<LiveReport[]> =>
        legacy ? reportsReadApi.allOwned(signal) : [await reportsReadApi.detail(id!, signal)],
      retry: false as const,
      staleTime: 15_000,
    },
  };
}

function matchingReports(rows: LiveReport[], id: string | null, legacy: boolean) {
  return rows.filter((report) => report.id === id || (legacy && report.incidentId === id));
}

export function useNotificationReports(link: string | null, userId?: string) {
  const { id, legacy, query } = reportQuery(link, userId);
  return {
    reportId: id,
    ...useQuery({
      ...query,
      enabled: Boolean(id && userId),
      select: (rows) => matchingReports(rows, id, legacy),
    }),
  };
}

export async function resolveNotificationReports(
  client: QueryClient,
  link: string | null,
  userId: string,
) {
  const { id, legacy, query } = reportQuery(link, userId);
  if (!id) return [];
  const rows = await client.fetchQuery(query);
  return matchingReports(rows, id, legacy);
}

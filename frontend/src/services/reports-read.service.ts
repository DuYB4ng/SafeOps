import { apiClient } from '@/services/auth.service';
import type { LiveReport } from '@/types/reports';

export const reportsReadApi = {
  list(query: URLSearchParams, signal?: AbortSignal) {
    return apiClient.requestPaginated<LiveReport>(`/alerts/my-reports?${query}`, {
      signal,
      notify: false,
    });
  },
  async allOwned(signal?: AbortSignal): Promise<LiveReport[]> {
    const reports = new Map<string, LiveReport>();
    let page = 1;
    let totalPages = 1;
    do {
      const result = await reportsReadApi.list(
        new URLSearchParams({ page: String(page), limit: '100' }),
        signal,
      );
      result.data.forEach((report) => reports.set(report.id, report));
      totalPages = result.meta.totalPages;
      page++;
    } while (page <= totalPages);
    return [...reports.values()];
  },
  detail(id: string, signal?: AbortSignal) {
    return apiClient.request<LiveReport>(`/alerts/${encodeURIComponent(id)}`, {
      signal,
      notify: false,
    });
  },
};

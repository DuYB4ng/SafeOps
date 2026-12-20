import { z } from 'zod';
import { apiClient } from '@/services/auth.service';

export type StatisticsPeriod = 'day' | 'week' | 'month';

const totals = z.number().int().nonnegative();
const duration = z.number().nonnegative().nullable();
const rate = z.number().min(0).max(100).nullable();

const overviewSchema = z.object({
  activeIncidentsCount: totals,
  pendingAlertsCount: totals,
  availableUnitsCount: totals,
  busyUnitsCount: totals,
  criticalIncidentsCount: totals,
  slaBreachedCount: totals,
});
export type StatisticsOverview = z.infer<typeof overviewSchema>;

const typeCounts = z.array(z.object({ typeName: z.string(), count: totals }));
const timeline = z.array(z.object({ date: z.string(), count: totals }));
const slaCases = z.array(
  z.object({
    kind: z.enum(['CONFIRM', 'DISPATCH']),
    alertId: z.string().nullish(),
    incidentId: z.string().nullish(),
    dueAt: z.string(),
    overdueMinutes: z.number().nonnegative(),
  }),
);
const responseTimes = z.object({
  averageConfirmMinutes: duration,
  averageDispatchMinutes: duration,
  averageOnSceneMinutes: duration,
  averageResolutionMinutes: duration,
  slaComplianceRatePercent: rate,
  slaBreachRatePercent: rate.optional(),
  falseAlarmRatePercent: rate.optional(),
});

async function fetchStatistics<T>(
  endpoint: string,
  schema: z.ZodType<T>,
  period: StatisticsPeriod,
  signal: AbortSignal,
): Promise<T> {
  const params = new URLSearchParams({ period });
  const payload = await apiClient.request<unknown>(`/statistics/${endpoint}?${params}`, {
    signal,
    notify: false,
  });
  return schema.parse(payload);
}

export const statisticsApi = {
  async overview(signal: AbortSignal): Promise<StatisticsOverview> {
    const payload = await apiClient.request<unknown>('/statistics/overview', {
      signal,
      notify: false,
    });
    return overviewSchema.parse(payload);
  },
  byType: (period: StatisticsPeriod, signal: AbortSignal) =>
    fetchStatistics('incidents-by-type', typeCounts, period, signal),
  timeline: (period: StatisticsPeriod, signal: AbortSignal) =>
    fetchStatistics('incidents-timeline', timeline, period, signal),
  slaBreaches: (period: StatisticsPeriod, signal: AbortSignal) =>
    fetchStatistics('sla-breached', slaCases, period, signal),
  responseTimes: (period: StatisticsPeriod, signal: AbortSignal) =>
    fetchStatistics('response-times', responseTimes, period, signal),
};

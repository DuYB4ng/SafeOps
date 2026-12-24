'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { formatDateTimeVN, formatDateVN } from '@/lib/datetime';
import { canAccessRoute, canViewResponseTimeMetrics } from '@/lib/permissions';
import { queryKeys } from '@/lib/query-keys';
import { ApiError } from '@/services/api-client';
import { statisticsApi, type StatisticsPeriod } from '../api';

const periods = {
  day: 'Ngày',
  week: 'Tuần',
  month: 'Tháng',
} as const;
const numberFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

type PanelProps = {
  title: string;
  query: { isPending: boolean; error: Error | null; refetch: () => Promise<unknown> };
  children: ReactNode;
};

function StatisticsPanel({ title, query, children }: PanelProps) {
  const unavailable = query.error instanceof ApiError && query.error.statusCode === 404;

  return (
    <section className="grid min-w-0 content-start gap-4 rounded-xl border bg-card p-4 sm:p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      {query.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Đang tải dữ liệu…
        </p>
      )}
      {query.error && (
        <div role="alert" className="grid justify-items-start gap-2 text-sm">
          <p>
            {unavailable ? 'Nguồn dữ liệu này chưa sẵn sàng.' : 'Không tải được dữ liệu thống kê.'}
          </p>
          <Button size="sm" variant="outline" onClick={() => void query.refetch()}>
            Thử lại
          </Button>
        </div>
      )}
      {!query.error && children}
    </section>
  );
}

function CountChart({ rows }: { rows: { key: string; label: string; count: number }[] }) {
  if (!rows.length)
    return <p className="text-sm text-muted-foreground">Không có dữ liệu trong kỳ này.</p>;
  const max = Math.max(1, ...rows.map((row) => row.count));

  return (
    <ul className="grid gap-3">
      {rows.map(({ key, label, count }) => (
        <li className="grid gap-1" key={key}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 break-words">{label}</span>
            <strong className="tabular-nums">{numberFormat.format(count)}</strong>
          </div>
          <div aria-hidden="true" className="h-2 overflow-hidden rounded bg-muted">
            <div
              className="h-full rounded bg-primary"
              style={{ width: `${(count / max) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function StatisticsScreen() {
  const { user } = useAuth();
  const [period, setPeriod] = useState<StatisticsPeriod>('week');
  const filters = { period };
  const showResponseTimes = Boolean(user && canViewResponseTimeMetrics(user.role));
  const canOpenAlerts = Boolean(user && canAccessRoute(user.role, '/alerts'));

  const byType = useQuery({
    queryKey: queryKeys.statistics.byType(filters),
    queryFn: ({ signal }) => statisticsApi.byType(period, signal),
    retry: false,
  });
  const timeline = useQuery({
    queryKey: queryKeys.statistics.timeline(filters),
    queryFn: ({ signal }) => statisticsApi.timeline(period, signal),
    retry: false,
  });
  const breaches = useQuery({
    queryKey: queryKeys.statistics.slaBreaches(filters),
    queryFn: ({ signal }) => statisticsApi.slaBreaches(period, signal),
    retry: false,
  });
  const response = useQuery({
    queryKey: queryKeys.statistics.responseTimes(filters),
    queryFn: ({ signal }) => statisticsApi.responseTimes(period, signal),
    enabled: showResponseTimes,
    retry: false,
  });
  const responseMetrics =
    response.data &&
    ([
      ['Xác nhận', response.data.averageConfirmMinutes],
      ['Điều phối', response.data.averageDispatchMinutes],
      ['Đến hiện trường', response.data.averageOnSceneMinutes],
      ['Hoàn tất xử lý', response.data.averageResolutionMinutes],
    ] as const);

  return (
    <AppShell title="Thống kê & SLA">
      <div className="mx-auto grid min-w-0 w-full max-w-6xl gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold">Thống kê & SLA</h1>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Khoảng thời gian">
            {(Object.keys(periods) as StatisticsPeriod[]).map((value) => (
              <Button
                key={value}
                variant={period === value ? 'default' : 'outline'}
                aria-pressed={period === value}
                onClick={() => setPeriod(value)}
              >
                {periods[value]}
              </Button>
            ))}
          </div>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <StatisticsPanel title="Sự cố theo loại" query={byType}>
            {byType.data && (
              <CountChart
                rows={byType.data.map(({ typeName, count }) => ({
                  key: typeName,
                  label: typeName,
                  count,
                }))}
              />
            )}
          </StatisticsPanel>
          <StatisticsPanel title="Sự cố theo thời gian" query={timeline}>
            {timeline.data && (
              <CountChart
                rows={timeline.data.map(({ date, count }) => ({
                  key: date,
                  label: formatDateVN(date, date),
                  count,
                }))}
              />
            )}
          </StatisticsPanel>
        </div>
        {showResponseTimes && (
          <StatisticsPanel title="Thời gian phản hồi trung bình" query={response}>
            {responseMetrics && (
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {responseMetrics.map(([label, minutes]) => (
                  <div className="min-w-0 rounded-lg bg-muted p-3" key={label}>
                    <dt className="text-sm text-muted-foreground">{label}</dt>
                    <dd className="mt-1 text-lg font-semibold">
                      {minutes === null ? '—' : `${numberFormat.format(minutes)} phút`}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            {response.data && (
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="min-w-0 rounded-lg border border-border px-3 py-2.5">
                  <dt className="text-xs text-muted-foreground">Tỷ lệ đạt SLA</dt>
                  <dd className="mt-1 text-base font-semibold tabular-nums">
                    {response.data.slaComplianceRatePercent == null
                      ? '—'
                      : `${numberFormat.format(response.data.slaComplianceRatePercent)}%`}
                  </dd>
                </div>
                <div className="min-w-0 rounded-lg border border-border px-3 py-2.5">
                  <dt className="text-xs text-muted-foreground">Tỷ lệ vi phạm SLA</dt>
                  <dd className="mt-1 text-base font-semibold tabular-nums text-destructive">
                    {response.data.slaBreachRatePercent == null
                      ? '—'
                      : `${numberFormat.format(response.data.slaBreachRatePercent)}%`}
                  </dd>
                </div>
                <div className="min-w-0 rounded-lg border border-border px-3 py-2.5">
                  <dt className="text-xs text-muted-foreground">Tỷ lệ báo động giả</dt>
                  <dd className="mt-1 text-base font-semibold tabular-nums">
                    {response.data.falseAlarmRatePercent == null
                      ? '—'
                      : `${numberFormat.format(response.data.falseAlarmRatePercent)}%`}
                  </dd>
                </div>
              </dl>
            )}
          </StatisticsPanel>
        )}
        <StatisticsPanel title="Các ca vi phạm SLA" query={breaches}>
          {breaches.data?.length === 0 && (
            <p className="text-sm text-muted-foreground">Không có ca vi phạm SLA trong kỳ này.</p>
          )}
          {Boolean(breaches.data?.length) && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b text-muted-foreground">
                  <tr>
                    <th scope="col" className="p-2">
                      Hồ sơ
                    </th>
                    <th scope="col" className="p-2">
                      Loại SLA
                    </th>
                    <th scope="col" className="p-2">
                      Hạn xử lý
                    </th>
                    <th scope="col" className="p-2">
                      Quá hạn
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {breaches.data?.map((item) => (
                    <tr
                      className="border-b last:border-0"
                      key={`${item.incidentId ?? item.alertId}-${item.kind}-${item.dueAt}`}
                    >
                      <td className="p-2">
                        {item.incidentId ? (
                          <Link
                            href={`/incidents/${encodeURIComponent(item.incidentId)}`}
                            className="font-medium text-primary underline"
                          >
                            Sự cố {item.incidentId.slice(0, 8)}
                          </Link>
                        ) : item.alertId ? (
                          canOpenAlerts ? (
                            <Link href="/alerts" className="font-medium text-primary underline">
                              Cảnh báo {item.alertId.slice(0, 8)}
                            </Link>
                          ) : (
                            `Cảnh báo ${item.alertId.slice(0, 8)}`
                          )
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="p-2">{item.kind === 'CONFIRM' ? 'Xác nhận' : 'Điều phối'}</td>
                      <td className="p-2">{formatDateTimeVN(item.dueAt)}</td>
                      <td className="p-2 tabular-nums">
                        {numberFormat.format(item.overdueMinutes)} phút
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </StatisticsPanel>
      </div>
    </AppShell>
  );
}

'use client';

import Link from 'next/link';
import { Activity, Clock3, ShieldAlert, UsersRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { canAccessRoute } from '@/lib/permissions';
import type { UserRole } from '@/types/enums';
import type { StatisticsOverview } from '../api';

const numberFormat = new Intl.NumberFormat('vi-VN');

export function DashboardMetrics({
  data,
  loading,
  error,
  role,
  onRetry,
}: {
  data?: StatisticsOverview;
  loading: boolean;
  error: boolean;
  role?: UserRole;
  onRetry: () => void;
}) {
  if (error) {
    return (
      <section
        className="rounded-xl border border-destructive/30 bg-card p-4 text-sm"
        aria-label="Tổng quan ca trực"
        role="alert"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-medium text-destructive">Không tải được chỉ số tổng quan ca trực.</p>
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            Thử lại
          </Button>
        </div>
      </section>
    );
  }

  if (loading || !data) {
    return (
      <section className="dashboard-metrics" aria-label="Tổng quan ca trực" aria-busy="true">
        {['Sự cố đang hoạt động', 'Cảnh báo chờ xử lý', 'Lực lượng sẵn sàng', 'Vi phạm SLA'].map(
          (label) => (
            <article className="dashboard-metric" key={label} data-tone="blue">
              <div className="metric-heading">
                <span>{label.toUpperCase()}</span>
              </div>
              <div className="metric-value text-muted-foreground">…</div>
              <div className="metric-bottom">
                <p>Đang tải dữ liệu…</p>
              </div>
            </article>
          ),
        )}
      </section>
    );
  }

  const totalOnDutyUnits = data.availableUnitsCount + data.busyUnitsCount;
  const availableRatio =
    totalOnDutyUnits > 0 ? Math.round((data.availableUnitsCount / totalOnDutyUnits) * 100) : 0;

  const metrics = [
    {
      label: 'SỰ CỐ ĐANG HOẠT ĐỘNG',
      href: '/incidents',
      value: numberFormat.format(data.activeIncidentsCount),
      unit: 'sự cố',
      icon: Activity,
      tone: 'blue',
      highlight:
        data.criticalIncidentsCount > 0
          ? `${numberFormat.format(data.criticalIncidentsCount)} nguy cấp`
          : 'Không có ca nguy cấp',
      note: 'Trạng thái chưa đóng / hủy',
    },
    {
      label: 'CẢNH BÁO CHỜ XỬ LÝ',
      href: '/alerts',
      value: numberFormat.format(data.pendingAlertsCount),
      unit: 'cảnh báo',
      icon: ShieldAlert,
      tone: 'red',
      highlight: data.pendingAlertsCount > 0 ? 'Cần xác minh' : 'Hàng đợi trống',
      note: 'Chờ xác minh và phân loại',
    },
    {
      label: 'LỰC LƯỢNG SẴN SÀNG',
      href: '/units',
      value: numberFormat.format(data.availableUnitsCount),
      unit: `/ ${numberFormat.format(totalOnDutyUnits)} đội trực`,
      icon: UsersRound,
      tone: 'green',
      highlight: `${availableRatio}% khả dụng`,
      note: `${numberFormat.format(data.busyUnitsCount)} đội đang làm nhiệm vụ`,
    },
    {
      label: 'VI PHẠM SLA',
      href: '/statistics',
      value: numberFormat.format(data.slaBreachedCount),
      unit: 'trường hợp',
      icon: Clock3,
      tone: 'amber',
      highlight: data.slaBreachedCount > 0 ? 'Ưu tiên xử lý' : 'Đang đạt chuẩn SLA',
      note: 'Quá hạn xác nhận hoặc điều phối',
    },
  ] as const;

  return (
    <section className="dashboard-metrics" aria-label="Tổng quan ca trực">
      {metrics.map(({ icon: Icon, href, ...metric }) => {
        const clickable = !role || canAccessRoute(role, href);
        const body = (
          <>
            <div className="metric-heading">
              <span>{metric.label}</span>
              <span className="metric-icon">
                <Icon size={16} />
              </span>
            </div>
            <div className="metric-value">
              {metric.value}
              <span>{metric.unit}</span>
            </div>
            <div className="metric-bottom">
              <div>
                <strong>{metric.highlight}</strong>
                <p>{metric.note}</p>
              </div>
            </div>
          </>
        );

        return clickable ? (
          <Link
            href={href}
            className="dashboard-metric dashboard-metric-link"
            key={metric.label}
            data-tone={metric.tone}
          >
            {body}
          </Link>
        ) : (
          <article className="dashboard-metric" key={metric.label} data-tone={metric.tone}>
            {body}
          </article>
        );
      })}
    </section>
  );
}

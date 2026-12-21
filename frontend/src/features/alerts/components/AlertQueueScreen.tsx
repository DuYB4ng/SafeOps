'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  BellRing,
  Clock3,
  FileSearch,
  MapPin,
  Merge,
  ShieldCheck,
  UserRound,
  Zap,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  AlertActionDialog,
  alertActionLabels,
  alertActionButtonStyles,
  type AlertAction,
  type AlertResolution,
} from './AlertActionDialog';
import { AlertDuplicatesDialog } from './AlertDuplicatesDialog';
import { ManualAlertDialog } from './ManualAlertDialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { queryKeys } from '@/lib/query-keys';
import { formatDateTimeVN } from '@/lib/datetime';
import { apiClient } from '@/services/auth.service';
import type { AlertSource, AlertStatus, IncidentPriority } from '@/types/enums';

type QueueAlert = {
  id: string;
  source: AlertSource;
  description: string;
  priority: IncidentPriority | null;
  incidentType: { id: string; code: string; name: string } | null;
  locationDescription: string | null;
  receivedAt: string;
  handledAt: string | null;
  confirmSlaBreachedAt?: string | null;
  allowedActions?: AlertAction[];
};

const statusLabels: Record<AlertStatus, string> = {
  NEW: 'Chờ xử lý',
  CONFIRMED: 'Đã xác nhận',
  DISMISSED: 'Đã loại bỏ',
  MERGED: 'Đã gộp',
};
const sourceLabels: Record<AlertSource, string> = {
  REPORTER: 'Người báo cáo',
  OPERATOR: 'Nhập tay',
  AUTOMATED: 'Tự động',
};
const priorityLabels: Record<IncidentPriority, string> = {
  CRITICAL: 'Khẩn cấp',
  HIGH: 'Cao',
  MEDIUM: 'Trung bình',
  LOW: 'Thấp',
};
const priorityVariants = {
  CRITICAL: 'critical',
  HIGH: 'high',
  MEDIUM: 'medium',
  LOW: 'low',
} as const;
const priorityBorders = {
  CRITICAL: 'var(--critical-fg)',
  HIGH: 'var(--high-fg)',
  MEDIUM: 'var(--medium-fg)',
  LOW: 'var(--low-fg)',
};

function formatWaitingTime(alert: QueueAlert, now: number) {
  const end = alert.handledAt ? Date.parse(alert.handledAt) : now;
  const minutes = Math.max(0, Math.floor((end - Date.parse(alert.receivedAt)) / 60000));
  if (minutes < 1) return 'Dưới 1 phút';
  if (minutes < 60) return `${minutes} phút`;
  return `${Math.floor(minutes / 60)} giờ ${minutes % 60} phút`;
}

export function AlertQueueScreen() {
  const [status, setStatus] = useState<AlertStatus>('NEW');
  const [page, setPage] = useState(1);
  const [duplicateAlert, setDuplicateAlert] = useState<QueueAlert | null>(null);
  const [selectedAction, setSelectedAction] = useState<{
    alert: QueueAlert;
    action: AlertAction;
  } | null>(null);
  const [resolution, setResolution] = useState<AlertResolution | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const queue = useQuery({
    queryKey: queryKeys.alerts.list({ status, page }),
    queryFn: ({ signal }) => {
      const query = new URLSearchParams({ status, page: String(page) });
      return apiClient.requestPaginated<QueueAlert>(`/alerts?${query.toString()}`, {
        signal,
        notify: false,
      });
    },
  });

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 10000);
    return () => window.clearInterval(timer);
  }, []);

  const alerts = queue.data?.data ?? [];
  const totalPages = queue.data?.meta.totalPages ?? 0;

  return (
    <AppShell title="Hàng đợi cảnh báo">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-primary/15 bg-linear-to-r from-primary/10 via-card to-card p-6 shadow-sm">
          <div className="flex items-center gap-4">
            <span className="rounded-xl bg-primary p-3 text-primary-foreground shadow-sm">
              <BellRing size={24} />
            </span>
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-primary">
                Trung tâm tiếp nhận
              </p>
              <h1 className="text-2xl font-semibold tracking-tight">Hàng đợi cảnh báo</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Kiểm tra phản ánh, đối chiếu minh chứng và xác nhận sự cố.
              </p>
            </div>
          </div>
          <div className="grid w-full items-end gap-3 sm:w-auto sm:grid-cols-[auto_auto]">
            <ManualAlertDialog />
            <label className="grid gap-1 text-sm font-medium">
              Trạng thái
              <select
                className="h-10 w-full rounded-lg border border-primary/20 bg-card px-3 text-foreground shadow-sm"
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value as AlertStatus);
                  setPage(1);
                }}
              >
                {Object.entries(statusLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
        {queue.isSuccess && (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="rounded-lg border border-primary/15 bg-primary/5 px-3 py-2 text-primary">
              <strong>{queue.data.meta.total}</strong> cảnh báo · {statusLabels[status]}
            </span>
            <span className="rounded-lg border border-[var(--high-fg)]/20 bg-[var(--high-bg)] px-3 py-2 text-[var(--high-fg)]">
              <strong>
                {
                  alerts.filter((item) => item.priority === 'CRITICAL' || item.priority === 'HIGH')
                    .length
                }
              </strong>{' '}
              mức cao / khẩn cấp trên trang
            </span>
          </div>
        )}
        {resolution && (
          <p
            role="status"
            className="rounded-xl border border-[var(--resolved-fg)]/20 bg-[var(--resolved-bg)] px-4 py-3 text-sm text-[var(--resolved-fg)]"
          >
            {resolution.incidentId
              ? resolution.status === 'CONFIRMED'
                ? 'Đã xác nhận cảnh báo.'
                : 'Đã gộp cảnh báo.'
              : 'Đã loại bỏ cảnh báo.'}
            {resolution.incidentId && (
              <>
                {' '}
                <Link className="underline" href={`/incidents/${resolution.incidentId}`}>
                  {resolution.incidentCode}
                </Link>
              </>
            )}
          </p>
        )}
        {queue.isPending ? (
          <p role="status" className="text-muted-foreground">
            Đang tải cảnh báo…
          </p>
        ) : queue.isError ? (
          <div className="flex items-center gap-3" role="alert">
            <p>Không tải được hàng đợi cảnh báo.</p>
            <Button variant="outline" onClick={() => void queue.refetch()}>
              Thử lại
            </Button>
          </div>
        ) : (
          <>
            {alerts.length === 0 ? (
              <p role="status" className="text-muted-foreground">
                Không có cảnh báo ở trang này.
              </p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
                <Table>
                  <TableHeader className="bg-primary/5 [&_th]:py-4 [&_th]:font-semibold [&_th]:text-foreground">
                    <TableRow>
                      <TableHead>Cảnh báo</TableHead>
                      <TableHead>Nguồn</TableHead>
                      <TableHead>Mức ưu tiên</TableHead>
                      <TableHead>Thời gian chờ</TableHead>
                      {status === 'NEW' && (
                        <TableHead>
                          <span className="sr-only">Thao tác</span>
                        </TableHead>
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {alerts.map((alert) => (
                      <TableRow
                        key={alert.id}
                        style={{
                          borderInlineStart: `4px solid ${alert.priority ? priorityBorders[alert.priority] : 'var(--border)'}`,
                        }}
                        className="hover:bg-primary/3"
                      >
                        <TableCell className="max-w-sm whitespace-normal break-words py-5">
                          <p className="line-clamp-3 whitespace-pre-line font-semibold leading-6">
                            {alert.description}
                          </p>
                          <p className="mt-2 flex items-start gap-1.5 text-xs leading-5 text-muted-foreground">
                            <MapPin size={14} className="mt-0.5 shrink-0" />
                            {[alert.incidentType?.name, alert.locationDescription]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </TableCell>
                        <TableCell>
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-secondary px-2.5 py-1.5 text-xs font-medium text-secondary-foreground">
                            {alert.source === 'AUTOMATED' ? (
                              <Zap size={14} />
                            ) : (
                              <UserRound size={14} />
                            )}
                            {sourceLabels[alert.source]}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={alert.priority ? priorityVariants[alert.priority] : 'outline'}
                          >
                            {alert.priority ? priorityLabels[alert.priority] : 'Chưa phân mức'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm text-muted-foreground">
                            <Clock3 size={14} />
                            {formatWaitingTime(alert, now)}
                          </span>
                          {status === 'NEW' && alert.confirmSlaBreachedAt && (
                            <Badge
                              variant="critical"
                              className="mt-2 w-auto px-2"
                              title={`Quá hạn SLA xác nhận lúc ${formatDateTimeVN(alert.confirmSlaBreachedAt)}`}
                            >
                              Quá hạn SLA
                            </Badge>
                          )}
                        </TableCell>
                        {status === 'NEW' && (
                          <TableCell className="w-64">
                            <div className="flex flex-wrap justify-end gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                className="safeops-alert-action safeops-alert-duplicate"
                                onClick={() => setDuplicateAlert(alert)}
                              >
                                <FileSearch size={16} aria-hidden="true" />
                                Kiểm tra trùng
                              </Button>
                              {(alert.allowedActions ?? []).map((action) => (
                                <Button
                                  key={action}
                                  className={alertActionButtonStyles[action]}
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setResolution(null);
                                    setSelectedAction({ alert, action });
                                  }}
                                >
                                  {action === 'CONFIRM' && <ShieldCheck size={14} />}
                                  {action === 'MERGE' && <Merge size={16} aria-hidden="true" />}
                                  {alertActionLabels[action]}
                                </Button>
                              ))}
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
            {(totalPages > 1 || page > 1) && (
              <nav aria-label="Phân trang hàng đợi" className="flex items-center justify-end gap-3">
                <Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>
                  Trang trước
                </Button>
                <span className="text-sm">Trang {page}</span>
                <Button
                  variant="outline"
                  disabled={page >= totalPages}
                  onClick={() => setPage(page + 1)}
                >
                  Trang sau
                </Button>
              </nav>
            )}
          </>
        )}
      </div>
      {duplicateAlert && (
        <AlertDuplicatesDialog alert={duplicateAlert} close={() => setDuplicateAlert(null)} />
      )}
      {selectedAction && (
        <AlertActionDialog
          {...selectedAction}
          close={() => setSelectedAction(null)}
          onResolved={(result) => {
            setResolution(result);
            setSelectedAction(null);
            if (alerts.length === 1 && page > 1) setPage(page - 1);
          }}
        />
      )}
    </AppShell>
  );
}

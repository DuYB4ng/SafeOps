'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  AlertActionDialog,
  alertActionLabels,
  type AlertAction,
  type AlertResolution,
} from './AlertActionDialog';
import { AlertDuplicatesDialog } from './AlertDuplicatesDialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { queryKeys } from '@/lib/query-keys';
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
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="text-2xl font-semibold">Hàng đợi cảnh báo</h1>
          <label className="grid gap-1 text-sm font-medium">
            Trạng thái
            <select
              className="h-9 rounded-md border bg-background px-3"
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
        {resolution && (
          <p role="status" className="rounded-md border px-3 py-2 text-sm">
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
              <div className="rounded-lg border">
                <Table>
                  <TableHeader>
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
                      <TableRow key={alert.id}>
                        <TableCell className="max-w-sm whitespace-normal break-words">
                          <p className="font-medium">{alert.description}</p>
                          <p className="text-sm text-muted-foreground">
                            {[alert.incidentType?.name, alert.locationDescription]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </TableCell>
                        <TableCell>{sourceLabels[alert.source]}</TableCell>
                        <TableCell>
                          <Badge
                            variant={alert.priority === 'CRITICAL' ? 'destructive' : 'outline'}
                          >
                            {alert.priority ? priorityLabels[alert.priority] : 'Chưa phân mức'}
                          </Badge>
                        </TableCell>
                        <TableCell>{formatWaitingTime(alert, now)}</TableCell>
                        {status === 'NEW' && (
                          <TableCell className="w-64">
                            <div className="flex flex-wrap justify-end gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setDuplicateAlert(alert)}
                              >
                                Kiểm tra trùng
                              </Button>
                              {(alert.allowedActions ?? []).map((action) => (
                                <Button
                                  key={action}
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setResolution(null);
                                    setSelectedAction({ alert, action });
                                  }}
                                >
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

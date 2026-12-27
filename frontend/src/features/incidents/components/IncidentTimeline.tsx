'use client';

import { ArrowRight, Bot, Clock3, History, UserRound } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatDateTimeVN } from '@/lib/datetime';
import type { LogAction } from '@/types/enums';
import type { IncidentLogItem } from '@/types/incidents';

const LOG_ACTION_LABELS: Record<LogAction, string> = {
  STATUS_CHANGED: 'Chuyển trạng thái sự cố',
  FIELD_UPDATED: 'Cập nhật thông tin hồ sơ',
  PRIORITY_CHANGED: 'Thay đổi mức độ ưu tiên',
  DISPATCH_CREATED: 'Giao lệnh điều phối lực lượng',
  DISPATCH_STATUS_CHANGED: 'Cập nhật trạng thái lệnh điều phối',
  ALERT_CONFIRMED: 'Xác nhận cảnh báo thành sự cố',
  ALERT_MERGED: 'Gộp cảnh báo trùng vào sự cố',
  ATTACHMENT_ADDED: 'Bổ sung tệp đính kèm',
  REOPENED: 'Mở lại hồ sơ sự cố',
};

const FIELD_NAMES_VI: Record<string, string> = {
  title: 'Tiêu đề',
  description: 'Mô tả',
  incidentTypeId: 'Loại sự cố',
  latitude: 'Vĩ độ',
  longitude: 'Kinh độ',
  locationDescription: 'Mô tả vị trí',
  priority: 'Mức ưu tiên',
};

type IncidentTimelineProps = {
  logs: readonly IncidentLogItem[];
  isLoading: boolean;
  isError: boolean;
  errorMessage?: string;
  onRetry: () => void;
};

export function IncidentTimeline({
  logs,
  isLoading,
  isError,
  errorMessage,
  onRetry,
}: IncidentTimelineProps) {
  return (
    <section aria-label="Nhật ký bất biến" className="rounded-xl border border-border bg-card p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
            <History className="size-4 text-primary" aria-hidden="true" />
            Nhật ký sự cố bất biến (Audit Timeline)
          </h2>
          <p className="text-xs text-muted-foreground">
            Ghi nhận tự động mọi thay đổi theo thứ tự thời gian; không thể chỉnh sửa hoặc xóa
            (FR-LOG-02).
          </p>
        </div>
        <Badge variant="secondary" className="w-auto px-2.5">
          {logs.length} bản ghi
        </Badge>
      </div>

      {isLoading ? (
        <p className="py-6 text-center text-sm text-muted-foreground" role="status">
          Đang tải dòng thời gian nhật ký...
        </p>
      ) : isError ? (
        <div className="flex flex-col items-center gap-2 py-6 text-center">
          <p className="text-sm text-destructive">
            {errorMessage ?? 'Không thể tải nhật ký sự cố.'}
          </p>
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            Tải lại nhật ký
          </Button>
        </div>
      ) : logs.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          Chưa có bản ghi nhật ký nào cho sự cố này.
        </p>
      ) : (
        <ol className="relative ml-3 flex flex-col gap-4 border-l border-border pl-5">
          {logs.map((log) => {
            const label = LOG_ACTION_LABELS[log.action] ?? log.action;
            const fieldKey = typeof log.metadata?.field === 'string' ? log.metadata.field : null;
            const unitName =
              typeof log.metadata?.unitName === 'string' ? log.metadata.unitName : null;

            return (
              <li key={log.id} className="relative flex flex-col gap-1">
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 -left-[1.55rem] size-2.5 rounded-full border-2 border-background bg-primary"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                    <span>{label}</span>
                    {fieldKey && (
                      <Badge variant="outline" className="w-auto px-2.5">
                        {FIELD_NAMES_VI[fieldKey] ?? fieldKey}
                      </Badge>
                    )}
                    {unitName && (
                      <Badge variant="secondary" className="w-auto px-2.5">
                        {unitName}
                      </Badge>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock3 className="size-3" aria-hidden="true" />
                    {formatDateTimeVN(log.createdAt)}
                  </span>
                </div>

                {(log.fromValue !== null || log.toValue !== null) && (
                  <div className="inline-flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <code className="rounded bg-secondary px-1.5 py-0.5 text-secondary-foreground">
                      {log.fromValue ?? '∅'}
                    </code>
                    <ArrowRight className="size-3" aria-hidden="true" />
                    <code className="rounded bg-accent px-1.5 py-0.5 font-medium text-accent-foreground">
                      {log.toValue ?? '∅'}
                    </code>
                  </div>
                )}

                {log.reason && (
                  <p className="mt-0.5 rounded-md border border-border bg-secondary/40 px-3 py-1.5 text-xs text-foreground">
                    <span className="font-medium text-muted-foreground">Lý do / Ghi chú: </span>
                    {log.reason}
                  </p>
                )}

                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  {log.actorType === 'SYSTEM' ? (
                    <>
                      <Bot className="size-3.5" aria-hidden="true" />
                      <span>Hệ thống tự động</span>
                    </>
                  ) : (
                    <>
                      <UserRound className="size-3.5" aria-hidden="true" />
                      <span>{log.actor?.fullName ?? 'Người dùng nội bộ'}</span>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

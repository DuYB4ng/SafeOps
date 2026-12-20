'use client';

import Link from 'next/link';
import { useState } from 'react';
import { DispatchStatusBadge, dispatchStatusLabels } from '@/components/common/DispatchStatusBadge';
import { MyUnitPanel } from '@/components/common/MyUnitPanel';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { formatDateTimeVN } from '@/lib/datetime';
import { ApiError } from '@/services/api-client';
import type { DispatchStatus } from '@/types/enums';
import { useMyTasks } from '../hooks/useMyTasks';

const PAGE_LIMIT = 20;

export function MyTasksLanding() {
  const { user } = useAuth();
  const unitId = user?.unitId ?? null;
  const [status, setStatus] = useState<DispatchStatus | ''>('');
  const [page, setPage] = useState(1);
  const tasks = useMyTasks(unitId, {
    page,
    limit: PAGE_LIMIT,
    status: status || undefined,
  });
  const visibleTasks = tasks.data?.data;
  const meta = tasks.data?.meta;
  const unavailable = tasks.error instanceof ApiError && tasks.error.statusCode === 404;

  return (
    <AppShell title="Nhiệm vụ của tôi">
      <div className="mx-auto flex w-full max-w-2xl min-w-0 flex-col gap-5">
        <h1 className="text-2xl font-semibold">Nhiệm vụ của tôi</h1>
        <MyUnitPanel unitId={unitId} />
        <section className="grid gap-4 rounded-xl border bg-card p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-medium">Lệnh điều phối</h2>
            <select
              aria-label="Trạng thái lệnh điều phối"
              className="min-h-10 max-w-full rounded-md border bg-background px-3 text-sm"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as DispatchStatus | '');
                setPage(1);
              }}
            >
              <option value="">Tất cả trạng thái</option>
              {Object.entries(dispatchStatusLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {!unitId && <p>Liên hệ quản trị viên để được gán đơn vị.</p>}
          {unitId && tasks.isPending && <p role="status">Đang tải nhiệm vụ…</p>}
          {tasks.isError && (
            <div role="alert" className="grid justify-items-start gap-2 text-sm">
              <p className="font-medium">
                {unavailable
                  ? 'Chức năng nhiệm vụ chưa sẵn sàng'
                  : 'Không tải được danh sách nhiệm vụ.'}
              </p>
              <Button variant="outline" onClick={() => void tasks.refetch()}>
                Thử lại
              </Button>
            </div>
          )}
          {!tasks.isError && visibleTasks?.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {status ? 'Không có nhiệm vụ ở trạng thái này.' : 'Đơn vị của bạn chưa có nhiệm vụ.'}
            </p>
          )}
          {!tasks.isError && Boolean(visibleTasks?.length) && (
            <>
              <ul className="grid gap-2">
                {visibleTasks?.map((task) => (
                  <li key={task.id}>
                    <Link
                      href={`/my-tasks/${encodeURIComponent(task.id)}`}
                      className="flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-lg border p-3 hover:bg-accent"
                    >
                      <div className="min-w-0 break-words">
                        {task.incident?.code && (
                          <div className="text-xs text-muted-foreground">{task.incident.code}</div>
                        )}
                        <div className="font-medium">
                          {task.incident?.title ?? task.instruction ?? 'Chi tiết lệnh điều phối'}
                        </div>
                        <div className="text-sm text-muted-foreground">
                          {formatDateTimeVN(task.assignedAt)}
                        </div>
                      </div>
                      <DispatchStatusBadge status={task.status} />
                    </Link>
                  </li>
                ))}
              </ul>
              {meta && meta.totalPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-sm">
                  <span className="text-muted-foreground">
                    Trang {meta.page} / {meta.totalPages} ({meta.total} nhiệm vụ)
                  </span>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={page <= 1}
                      onClick={() => setPage((current) => Math.max(1, current - 1))}
                    >
                      Trang trước
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={page >= meta.totalPages}
                      onClick={() => setPage((current) => current + 1)}
                    >
                      Trang sau
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </AppShell>
  );
}

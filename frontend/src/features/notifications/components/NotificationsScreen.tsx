'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { formatDateTimeVN } from '@/lib/datetime';
import { queryKeys } from '@/lib/query-keys';
import { ApiError } from '@/services/api-client';
import { notificationsApi, type PersonalNotification } from '@/services/notifications.service';
import { getNotificationLink } from '../notification-link';

export function NotificationsScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const list = useQuery({
    queryKey: queryKeys.notifications.list({ page, unreadOnly, userId: user?.id }),
    queryFn: ({ signal }) => notificationsApi.list(page, unreadOnly, signal),
    enabled: Boolean(user),
    retry: false,
  });
  const markRead = useMutation({
    mutationFn: async (id: string | null) => {
      if (id) await notificationsApi.markRead(id);
      else await notificationsApi.markAllRead();
    },
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: queryKeys.notifications.all });
    },
  });
  const unavailable = list.error instanceof ApiError && list.error.statusCode === 404;

  async function openNotification(item: PersonalNotification) {
    if (!user || markRead.isPending) return;
    if (!item.isRead) {
      await markRead.mutateAsync(item.id);
      if (unreadOnly && list.data?.data.length === 1 && page > 1) setPage(page - 1);
    }
    const link = getNotificationLink(item.link, user.role);
    if (link) router.push(link);
  }

  return (
    <AppShell title="Thông báo">
      <section className="mx-auto grid w-full min-w-0 max-w-3xl gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold">Thông báo</h1>
          <Button
            variant="outline"
            className="max-w-full whitespace-normal"
            onClick={() => markRead.mutate(null, { onSuccess: () => setPage(1) })}
            disabled={markRead.isPending || !list.isSuccess}
          >
            Đánh dấu tất cả đã đọc
          </Button>
        </div>
        <div role="group" aria-label="Lọc thông báo" className="flex gap-2">
          {([false, true] as const).map((onlyUnread) => (
            <Button
              key={String(onlyUnread)}
              variant={unreadOnly === onlyUnread ? 'default' : 'outline'}
              aria-pressed={unreadOnly === onlyUnread}
              onClick={() => {
                setUnreadOnly(onlyUnread);
                setPage(1);
                markRead.reset();
              }}
              disabled={markRead.isPending}
            >
              {onlyUnread ? 'Chưa đọc' : 'Tất cả'}
            </Button>
          ))}
        </div>
        {markRead.isError && (
          <p role="alert" className="text-sm text-destructive">
            Không thể đánh dấu đã đọc. Vui lòng thử lại.
          </p>
        )}
        {list.isPending && <p role="status">Đang tải thông báo…</p>}
        {list.isError && (
          <div role="alert" className="grid justify-items-start gap-2 rounded-lg border p-4">
            <p>
              {unavailable ? 'Chức năng thông báo chưa sẵn sàng.' : 'Không tải được thông báo.'}
            </p>
            <Button variant="outline" onClick={() => void list.refetch()}>
              Thử lại
            </Button>
          </div>
        )}
        {list.data && !list.isError && (
          <>
            {list.data.data.length > 0 ? (
              <ul className="grid gap-2">
                {list.data.data.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      disabled={markRead.isPending}
                      onClick={() => void openNotification(item).catch(() => undefined)}
                      className="grid w-full min-w-0 gap-2 rounded-lg border bg-card p-4 text-left hover:bg-accent focus-visible:outline-ring disabled:opacity-70"
                    >
                      <span className="flex flex-wrap items-center gap-2">
                        <strong className="min-w-0 break-words">{item.title}</strong>
                        {!item.isRead && <Badge variant="secondary">Chưa đọc</Badge>}
                      </span>
                      {item.body && (
                        <span className="whitespace-pre-wrap break-words text-sm">{item.body}</span>
                      )}
                      <time dateTime={item.createdAt} className="text-xs text-muted-foreground">
                        {formatDateTimeVN(item.createdAt)}
                      </time>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-lg border bg-card p-4 text-muted-foreground">
                {unreadOnly
                  ? 'Không có thông báo chưa đọc trên trang này.'
                  : 'Không có thông báo trên trang này.'}
              </p>
            )}
            {(page > 1 || list.data.meta.totalPages > 1) && (
              <nav
                aria-label="Phân trang thông báo"
                className="flex flex-wrap items-center justify-between gap-2"
              >
                <Button
                  variant="outline"
                  disabled={page <= 1 || markRead.isPending}
                  onClick={() => setPage(page - 1)}
                >
                  Trang trước
                </Button>
                <span className="text-sm">Trang {page}</span>
                <Button
                  variant="outline"
                  disabled={page >= list.data.meta.totalPages || markRead.isPending}
                  onClick={() => setPage(page + 1)}
                >
                  Trang sau
                </Button>
              </nav>
            )}
          </>
        )}
      </section>
    </AppShell>
  );
}

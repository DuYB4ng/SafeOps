'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { ArrowRight, Bell, CheckCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NotificationReportPreview } from '@/components/common/NotificationReportPreview';
import { NotificationReportPicker } from '@/components/common/NotificationReportPicker';
import { useNotificationNavigation } from '@/hooks/useNotificationNavigation';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuth } from '@/hooks/useAuth';
import { formatDateTimeVN } from '@/lib/datetime';
import { queryKeys } from '@/lib/query-keys';
import { ApiError } from '@/services/api-client';
import { notificationsApi, type PersonalNotification } from '@/services/notifications.service';

const DROPDOWN_LIMIT = 6;

export function NotificationDropdown({ count }: { count: number | null }) {
  const { user } = useAuth();
  const router = useRouter();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const navigation = useNotificationNavigation();

  const list = useQuery({
    queryKey: queryKeys.notifications.list({
      page: 1,
      limit: DROPDOWN_LIMIT,
      unreadOnly: false,
      userId: user?.id,
    }),
    queryFn: ({ signal }) => notificationsApi.list(1, false, signal, DROPDOWN_LIMIT),
    enabled: open && Boolean(user),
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
  const items = list.data?.data ?? [];
  const hasUnread = (count !== null && count > 0) || items.some((item) => !item.isRead);

  async function handleItemClick(item: PersonalNotification) {
    if (!user || markRead.isPending) return;
    if (!item.isRead) {
      try {
        await markRead.mutateAsync(item.id);
      } catch {
        return;
      }
    }
    if (await navigation.open(item.link)) setOpen(false);
  }

  return (
    <>
      <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
        <DropdownMenuTrigger asChild>
          <button type="button" className="header-action">
            <Bell size={17} aria-hidden="true" />
            {count !== null && (
              <span aria-hidden="true" className="dashboard-notification-count">
                {count}
              </span>
            )}
            <span className="sr-only">Thông báo{count === null ? '' : ` (${count})`}</span>
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          align="end"
          className="w-[min(360px,calc(100vw-1rem))] p-0"
          aria-label="Danh sách thông báo"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-foreground">Thông báo</span>
              {count !== null && count > 0 && (
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                  {count} chưa đọc
                </span>
              )}
            </div>
            {hasUnread && (
              <button
                type="button"
                disabled={markRead.isPending}
                onClick={() => markRead.mutate(null)}
                className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-1 text-xs font-medium text-primary hover:bg-accent disabled:opacity-60"
              >
                <CheckCheck size={13} aria-hidden="true" />
                Đọc tất cả
              </button>
            )}
          </div>

          <div className="max-h-[340px] overflow-y-auto">
            {markRead.isError && (
              <p
                role="alert"
                className="border-b border-border px-3.5 py-2 text-xs text-destructive"
              >
                Không thể cập nhật trạng thái thông báo. Vui lòng thử lại.
              </p>
            )}

            {list.isPending && (
              <p role="status" className="px-3.5 py-6 text-center text-xs text-muted-foreground">
                Đang tải thông báo…
              </p>
            )}

            {list.isError && (
              <div role="alert" className="grid justify-items-center gap-2 px-3.5 py-5 text-center">
                <p className="text-xs text-muted-foreground">
                  {unavailable ? 'Chức năng thông báo chưa sẵn sàng.' : 'Không tải được thông báo.'}
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void list.refetch()}
                >
                  Thử lại
                </Button>
              </div>
            )}

            {list.data && !list.isError && items.length === 0 && (
              <p className="px-3.5 py-6 text-center text-xs text-muted-foreground">
                Chưa có thông báo nào.
              </p>
            )}

            {list.data && !list.isError && items.length > 0 && (
              <ul className="divide-y divide-border">
                {items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      disabled={markRead.isPending || navigation.pending}
                      onClick={() => void handleItemClick(item)}
                      className="flex w-full cursor-pointer items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-accent/70 disabled:opacity-60"
                    >
                      <span
                        aria-hidden="true"
                        className={
                          item.isRead
                            ? 'mt-1.5 size-2 shrink-0 rounded-full bg-transparent'
                            : 'mt-1.5 size-2 shrink-0 rounded-full bg-primary'
                        }
                      />
                      <span className="grid min-w-0 flex-1 gap-0.5">
                        <span
                          className={
                            item.isRead
                              ? 'break-words text-xs font-medium text-foreground'
                              : 'break-words text-xs font-semibold text-foreground'
                          }
                        >
                          {item.title}
                        </span>
                        {item.body && (
                          <span className="line-clamp-2 break-words text-xs text-muted-foreground">
                            {item.body}
                          </span>
                        )}
                        {user?.role === 'REPORTER' && (
                          <NotificationReportPreview link={item.link} />
                        )}
                        <time
                          dateTime={item.createdAt}
                          className="text-[11px] text-muted-foreground"
                        >
                          {formatDateTimeVN(item.createdAt)}
                        </time>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="border-t border-border p-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full justify-center gap-1.5 text-xs font-medium text-primary hover:text-primary"
              onClick={() => {
                setOpen(false);
                router.push('/notifications');
              }}
            >
              Xem thêm
              <ArrowRight size={13} aria-hidden="true" />
            </Button>
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
      <NotificationReportPicker
        reports={navigation.choices}
        onClose={navigation.close}
        onSelect={navigation.select}
      />
    </>
  );
}

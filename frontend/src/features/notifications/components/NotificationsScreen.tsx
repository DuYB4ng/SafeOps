'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  ArrowUpRight,
  Bell,
  Check,
  CheckCheck,
  CircleAlert,
  ClipboardList,
  Inbox,
  Search,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NotificationReportPreview } from '@/components/common/NotificationReportPreview';
import { NotificationReportPicker } from '@/components/common/NotificationReportPicker';
import { useNotificationNavigation } from '@/hooks/useNotificationNavigation';
import { useNotificationCount } from '@/hooks/useNotificationCount';
import { useAuth } from '@/hooks/useAuth';
import { formatDateTimeVN, formatDateVN } from '@/lib/datetime';
import { queryKeys } from '@/lib/query-keys';
import { ApiError } from '@/services/api-client';
import { notificationsApi, type PersonalNotification } from '@/services/notifications.service';
import type { UserRole } from '@/types/enums';
import { getNotificationLink } from '../notification-link';

type InboxFilter = 'all' | 'unread' | 'read';
const filters = [
  { id: 'all', label: 'Hộp thư', tab: 'Tất cả', icon: Inbox },
  { id: 'unread', label: 'Chưa đọc', tab: 'Chưa đọc', icon: Bell },
  { id: 'read', label: 'Đã đọc', tab: 'Đã đọc', icon: CheckCheck },
] as const;
const roleDescriptions: Record<UserRole, string> = {
  REPORTER: 'Theo dõi phản hồi và kết quả xử lý các báo cáo của bạn.',
  OPERATOR: 'Theo dõi cảnh báo, điều phối và cập nhật xử lý sự cố.',
  RESPONDER: 'Theo dõi lệnh điều phối và các cập nhật nhiệm vụ của bạn.',
  COMMANDER: 'Theo dõi diễn biến sự cố và các thông báo cần chú ý.',
  ADMIN: 'Theo dõi các thông báo dành cho tài khoản quản trị của bạn.',
};
const selectClass =
  'h-10 min-w-0 max-w-full rounded-md border border-border bg-card px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring';

export function NotificationsScreen() {
  return (
    <AppShell title="Thông báo">
      <NotificationsContent />
    </AppShell>
  );
}

export function NotificationsContent() {
  const { user } = useAuth();
  const navigation = useNotificationNavigation();
  const client = useQueryClient();
  const unread = useNotificationCount(user?.id);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<InboxFilter>('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('newest');
  const [groupByDate, setGroupByDate] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const unreadOnly = filter === 'unread';
  const readOnly = filter === 'read';
  const list = useQuery({
    queryKey: queryKeys.notifications.list({ page, unreadOnly, readOnly, userId: user?.id }),
    queryFn: ({ signal }) => notificationsApi.list(page, unreadOnly, signal, 20, readOnly),
    enabled: Boolean(user),
    retry: false,
  });
  const markRead = useMutation({
    mutationFn: async (ids: string | string[] | null) => {
      if (Array.isArray(ids)) {
        const results = await Promise.allSettled(ids.map((id) => notificationsApi.markRead(id)));
        if (results.some((result) => result.status === 'rejected'))
          throw new Error('Partial read failure');
      } else if (ids) await notificationsApi.markRead(ids);
      else await notificationsApi.markAllRead();
    },
    onSettled: async () => {
      await client.invalidateQueries({ queryKey: queryKeys.notifications.all });
    },
  });
  const unavailable = list.error instanceof ApiError && list.error.statusCode === 404;
  const busy = markRead.isPending || navigation.pending;
  const query = search.trim().toLocaleLowerCase('vi');
  const visible = (list.data?.data ?? [])
    .filter(
      (item) =>
        !query ||
        `${item.title} ${item.body ?? ''} ${item.link ?? ''}`
          .toLocaleLowerCase('vi')
          .includes(query),
    )
    .sort(
      (a, b) =>
        (sort === 'newest' ? -1 : 1) *
        (Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id)),
    );
  const selectable = visible.filter((item) => !item.isRead);
  const selectedUnread = selectable.filter((item) => selected.includes(item.id));
  const allSelected =
    selectable.length > 0 && selectable.every((item) => selected.includes(item.id));
  const groups = new Map<string, PersonalNotification[]>();
  for (const item of visible) {
    const key = groupByDate ? formatDateVN(item.createdAt) : 'Thông báo';
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }

  function changeFilter(next: InboxFilter) {
    setFilter(next);
    setPage(1);
    setSelected([]);
    setSearch('');
    markRead.reset();
  }
  function changePage(next: number) {
    setPage(next);
    setSelected([]);
  }
  async function openNotification(item: PersonalNotification) {
    if (!user || busy) return;
    if (!item.isRead) {
      await markRead.mutateAsync(item.id);
      if (unreadOnly && list.data?.data.length === 1 && page > 1) changePage(page - 1);
    }
    await navigation.open(item.link);
  }

  return (
    <section
      aria-label="Hộp thư thông báo"
      className="mx-auto grid w-full min-w-0 max-w-[1600px] items-start gap-6 xl:grid-cols-[200px_minmax(0,1fr)]"
    >
      <aside className="min-w-0 xl:sticky xl:top-6">
        <h2 className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Trung tâm thông báo
        </h2>
        <nav aria-label="Thư mục thông báo" className="grid grid-cols-3 gap-1 xl:grid-cols-1">
          {filters.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-label={`Chỉ xem ${label.toLocaleLowerCase('vi')}`}
              aria-current={filter === id ? 'page' : undefined}
              disabled={busy}
              onClick={() => changeFilter(id)}
              className={`flex min-h-11 min-w-0 items-center gap-2 rounded-md border-l-[3px] px-3 py-2 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50 ${filter === id ? 'border-primary bg-accent font-semibold text-foreground' : 'border-transparent text-muted-foreground hover:bg-accent hover:text-foreground'}`}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words">{label}</span>
              {id === 'unread' && unread.isSuccess && (
                <span className="ml-auto hidden rounded-full bg-secondary px-2 py-0.5 text-xs sm:inline">
                  {unread.data}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="mt-6 hidden border-t pt-5 xl:block">
          <p className="px-3 text-sm font-medium">Dành cho bạn</p>
          <p className="mt-2 px-3 text-xs leading-5 text-muted-foreground">
            {user && roleDescriptions[user.role]}
          </p>
        </div>
      </aside>

      <div className="grid min-w-0 gap-4">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Thông báo</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {user && roleDescriptions[user.role]}
            </p>
          </div>
          <Button
            variant="outline"
            className="min-h-10 max-w-full whitespace-normal"
            disabled={busy || !list.isSuccess || unread.data === 0}
            onClick={() =>
              markRead.mutate(null, {
                onSuccess: () => {
                  changePage(1);
                  setSelected([]);
                },
              })
            }
          >
            <CheckCheck className="size-4" aria-hidden="true" /> Đánh dấu tất cả đã đọc
          </Button>
        </header>

        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Lọc thông báo"
            className="inline-flex rounded-md border bg-card p-1"
          >
            {filters.map(({ id, tab }) => (
              <Button
                key={id}
                variant={filter === id ? 'secondary' : 'ghost'}
                className="min-h-9 px-3"
                aria-pressed={filter === id}
                disabled={busy}
                onClick={() => changeFilter(id)}
              >
                {tab}
              </Button>
            ))}
          </div>
          <div className="relative min-w-0 basis-full sm:min-w-48 sm:flex-1 sm:basis-auto">
            <Search
              className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              aria-label="Tìm thông báo trên trang hiện tại"
              placeholder="Tìm trong trang hiện tại…"
              value={search}
              className="h-10 pl-9"
              onChange={(event) => {
                setSearch(event.target.value);
                setSelected([]);
              }}
            />
          </div>
          <select
            aria-label="Sắp xếp thông báo trên trang"
            value={sort}
            className={selectClass}
            onChange={(event) => setSort(event.target.value)}
          >
            <option value="newest">Mới nhất trước</option>
            <option value="oldest">Cũ nhất trước</option>
          </select>
          <select
            aria-label="Nhóm thông báo"
            value={groupByDate ? 'date' : 'none'}
            className={selectClass}
            onChange={(event) => setGroupByDate(event.target.value === 'date')}
          >
            <option value="date">Nhóm theo ngày</option>
            <option value="none">Không phân nhóm</option>
          </select>
        </div>
        {list.isSuccess && (
          <p className="text-xs text-muted-foreground">
            {list.data.meta.total} thông báo
            {filter === 'unread' ? ' chưa đọc' : filter === 'read' ? ' đã đọc' : ''} · Trang {page}
            {search && ` · ${visible.length} kết quả trên trang này`}. Tìm kiếm và sắp xếp áp dụng
            cho trang hiện tại.
          </p>
        )}
        {markRead.isError && (
          <p
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            Không thể đánh dấu đã đọc. Vui lòng thử lại.
          </p>
        )}
        {list.isPending && (
          <div
            role="status"
            className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground"
          >
            Đang tải thông báo…
          </div>
        )}
        {list.isError && (
          <div
            role="alert"
            className="grid justify-items-center gap-3 rounded-lg border bg-card p-8 text-center"
          >
            <Bell className="size-8 text-muted-foreground" aria-hidden="true" />
            <p>
              {unavailable ? 'Chức năng thông báo chưa sẵn sàng.' : 'Không tải được thông báo.'}
            </p>
            <Button variant="outline" onClick={() => void list.refetch()}>
              Thử lại
            </Button>
          </div>
        )}
        {list.data && !list.isError && (
          <div className="min-w-0 overflow-hidden rounded-lg border border-border">
            <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-b bg-card px-4 py-2">
              <label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm font-medium">
                <input
                  type="checkbox"
                  aria-label="Chọn tất cả thông báo chưa đọc trên trang"
                  checked={allSelected}
                  disabled={!selectable.length || busy}
                  ref={(element) => {
                    if (element) element.indeterminate = selectedUnread.length > 0 && !allSelected;
                  }}
                  onChange={() => setSelected(allSelected ? [] : selectable.map((item) => item.id))}
                  className="size-4 accent-primary"
                />
                {selectedUnread.length ? `Đã chọn ${selectedUnread.length}` : 'Chọn tất cả'}
              </label>
              <Button
                variant="outline"
                className="min-h-10"
                disabled={!selectedUnread.length || busy}
                onClick={() =>
                  markRead.mutate(
                    selectedUnread.map((item) => item.id),
                    {
                      onSuccess: () => {
                        setSelected([]);
                        if (unreadOnly) changePage(1);
                      },
                    },
                  )
                }
              >
                <Check className="size-4" aria-hidden="true" /> Đánh dấu đã chọn
              </Button>
            </div>
            {visible.length > 0 ? (
              [...groups].map(([date, items]) => (
                <div key={date}>
                  {groupByDate && (
                    <h2 className="border-b bg-background px-4 py-2 text-xs font-semibold text-muted-foreground">
                      {date}
                    </h2>
                  )}
                  <ul>
                    {items.map((item) => {
                      const target = getNotificationLink(item.link, user?.role ?? 'REPORTER');
                      const Icon = item.link?.startsWith('/my-tasks')
                        ? ClipboardList
                        : item.link?.startsWith('/incidents')
                          ? CircleAlert
                          : Bell;
                      return (
                        <li
                          key={item.id}
                          className={`flex min-w-0 items-start gap-1 border-b border-border last:border-b-0 sm:gap-2 ${item.isRead ? 'bg-background' : 'bg-card'}`}
                        >
                          <label className="flex min-h-14 shrink-0 cursor-pointer items-center gap-2 pl-3 pr-1 sm:pl-4">
                            <span
                              aria-hidden="true"
                              className={`size-2 shrink-0 rounded-full ${item.isRead ? 'bg-transparent' : 'bg-primary'}`}
                            />
                            <input
                              type="checkbox"
                              aria-label={`Chọn thông báo ${item.id}`}
                              checked={!item.isRead && selected.includes(item.id)}
                              disabled={item.isRead || busy}
                              onChange={(event) =>
                                setSelected(
                                  event.target.checked
                                    ? [...selected, item.id]
                                    : selected.filter((id) => id !== item.id),
                                )
                              }
                              className="size-4 accent-primary"
                            />
                          </label>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void openNotification(item).catch(() => undefined)}
                            className="flex min-h-20 min-w-0 flex-1 flex-col items-start gap-3 rounded-sm px-2 py-4 text-left hover:bg-accent/60 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-[-2px] disabled:opacity-60 sm:flex-row sm:px-3"
                          >
                            <Icon
                              className={`mt-0.5 hidden size-5 shrink-0 sm:block ${item.isRead ? 'text-muted-foreground' : 'text-primary'}`}
                              aria-hidden="true"
                            />
                            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                              <span
                                className={`break-words text-sm ${item.isRead ? 'font-medium text-muted-foreground' : 'font-semibold text-foreground'}`}
                              >
                                {item.title}
                                {!item.isRead && <span className="sr-only"> · Chưa đọc</span>}
                              </span>
                              {item.body && (
                                <span className="whitespace-pre-wrap break-words text-sm text-muted-foreground">
                                  {item.body}
                                </span>
                              )}
                              {user?.role === 'REPORTER' && (
                                <NotificationReportPreview link={item.link} compact />
                              )}
                              {target && (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                                  {user?.role === 'REPORTER'
                                    ? 'Xem chi tiết báo cáo →'
                                    : 'Xem chi tiết →'}
                                  <ArrowUpRight className="size-3" aria-hidden="true" />
                                </span>
                              )}
                            </span>
                            <time
                              dateTime={item.createdAt}
                              className="shrink-0 text-xs text-muted-foreground sm:ml-auto sm:max-w-32 sm:text-right"
                            >
                              {formatDateTimeVN(item.createdAt)}
                            </time>
                          </button>
                          {!item.isRead && (
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Đánh dấu đã đọc"
                              title="Đánh dấu đã đọc"
                              className="my-2 mr-1 min-h-11 min-w-11 shrink-0 sm:mr-2"
                              disabled={busy}
                              onClick={() =>
                                markRead.mutate(item.id, {
                                  onSuccess: () => {
                                    if (unreadOnly && list.data?.data.length === 1 && page > 1)
                                      changePage(page - 1);
                                  },
                                })
                              }
                            >
                              <Check className="size-4" aria-hidden="true" />
                            </Button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))
            ) : (
              <div className="grid justify-items-center gap-2 bg-background px-5 py-14 text-center">
                <Inbox className="mb-2 size-10 text-muted-foreground" aria-hidden="true" />
                <h2 className="text-base font-semibold">
                  {search ? 'Không tìm thấy thông báo phù hợp' : 'Hộp thư đã gọn gàng'}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {search
                    ? 'Thử từ khóa khác hoặc chuyển sang trang tiếp theo.'
                    : unreadOnly
                      ? 'Không có thông báo chưa đọc trên trang này.'
                      : readOnly
                        ? 'Không có thông báo đã đọc trên trang này.'
                        : 'Không có thông báo trên trang này.'}
                </p>
                {search && (
                  <Button variant="outline" className="mt-2" onClick={() => setSearch('')}>
                    Xóa tìm kiếm
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
        {list.data && !list.isError && (page > 1 || list.data.meta.totalPages > 1) && (
          <nav
            aria-label="Phân trang thông báo"
            className="flex flex-wrap items-center justify-between gap-3"
          >
            <Button
              variant="outline"
              className="min-h-10"
              disabled={page <= 1 || busy}
              onClick={() => changePage(page - 1)}
            >
              Trang trước
            </Button>
            <span className="text-sm text-muted-foreground">
              Trang {page} / {Math.max(1, list.data.meta.totalPages)}
            </span>
            <Button
              variant="outline"
              className="min-h-10"
              disabled={page >= list.data.meta.totalPages || busy}
              onClick={() => changePage(page + 1)}
            >
              Trang sau
            </Button>
          </nav>
        )}
      </div>
      <NotificationReportPicker
        reports={navigation.choices}
        onClose={navigation.close}
        onSelect={navigation.select}
      />
    </section>
  );
}

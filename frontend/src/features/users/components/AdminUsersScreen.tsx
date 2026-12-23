'use client';

import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Lock,
  LockOpen,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  UserCog,
} from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAuth } from '@/hooks/useAuth';
import { formatDateTimeVN } from '@/lib/datetime';
import { ROLE_LABELS } from '@/lib/permissions';
import { UNIT_TYPE_LABELS } from '@/lib/unit-labels';
import type { AdminUser } from '@/types/admin';
import type { UserRole } from '@/types/enums';
import { useAdminUserMutations, useAdminUsers, useUnitOptions } from '../hooks/useAdminUsers';
import { USER_ROLES } from '../schemas';
import { UserFormDialog } from './UserFormDialog';
import { ResetPasswordDialog } from './ResetPasswordDialog';

type RoleFilter = 'ALL' | UserRole;
type StatusFilter = 'ALL' | 'ACTIVE' | 'LOCKED';

const PAGE_LIMIT = 20;

export function AdminUsersScreen() {
  const { user: currentUser } = useAuth();
  const [searchInput, setSearchInput] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [togglingUser, setTogglingUser] = useState<AdminUser | null>(null);
  const [resettingUser, setResettingUser] = useState<AdminUser | null>(null);

  const queryParams = useMemo(
    () => ({
      page,
      limit: PAGE_LIMIT,
      ...(roleFilter !== 'ALL' ? { role: roleFilter } : {}),
      ...(statusFilter !== 'ALL' ? { isActive: statusFilter === 'ACTIVE' } : {}),
      ...(searchInput.trim() ? { search: searchInput.trim() } : {}),
    }),
    [page, roleFilter, statusFilter, searchInput],
  );

  const usersQuery = useAdminUsers(queryParams);
  const unitsQuery = useUnitOptions(true);
  const mutations = useAdminUserMutations();

  const unitMap = useMemo(() => {
    const map = new Map<string, { name: string; typeLabel: string }>();
    for (const unit of unitsQuery.data ?? []) {
      map.set(unit.id, { name: unit.name, typeLabel: UNIT_TYPE_LABELS[unit.type] });
    }
    return map;
  }, [unitsQuery.data]);

  const users = usersQuery.data?.data ?? [];
  const meta = usersQuery.data?.meta;

  function resetFilters() {
    setSearchInput('');
    setRoleFilter('ALL');
    setStatusFilter('ALL');
    setPage(1);
  }

  return (
    <AppShell title="Quản trị người dùng">
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-semibold text-foreground">
              <UserCog className="size-6 text-primary" aria-hidden="true" />
              Quản trị người dùng
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Quản lý tài khoản nội bộ, phân quyền vai trò và trạng thái hoạt động trong hệ thống
              SafeOps.
            </p>
          </div>
          <Button type="button" onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" aria-hidden="true" />
            Tạo người dùng
          </Button>
        </div>

        <section
          aria-label="Bộ lọc người dùng"
          className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4"
        >
          <div className="relative min-w-[220px] flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              aria-label="Tìm kiếm người dùng"
              value={searchInput}
              onChange={(event) => {
                setSearchInput(event.target.value);
                setPage(1);
              }}
              placeholder="Tìm theo họ tên hoặc địa chỉ email..."
              className="pl-9"
            />
          </div>

          <div className="w-full sm:w-48">
            <Select
              value={roleFilter}
              onValueChange={(value) => {
                setRoleFilter(value as RoleFilter);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Lọc theo vai trò">
                <SelectValue placeholder="Tất cả vai trò" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả vai trò</SelectItem>
                {USER_ROLES.map((role) => (
                  <SelectItem key={role} value={role}>
                    {ROLE_LABELS[role]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="w-full sm:w-44">
            <Select
              value={statusFilter}
              onValueChange={(value) => {
                setStatusFilter(value as StatusFilter);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Lọc theo trạng thái">
                <SelectValue placeholder="Tất cả trạng thái" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả trạng thái</SelectItem>
                <SelectItem value="ACTIVE">Đang hoạt động</SelectItem>
                <SelectItem value="LOCKED">Đã khóa</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {(searchInput || roleFilter !== 'ALL' || statusFilter !== 'ALL') && (
            <Button type="button" variant="ghost" size="sm" onClick={resetFilters}>
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Đặt lại
            </Button>
          )}
        </section>

        <section className="overflow-hidden rounded-xl border border-border bg-card">
          {usersQuery.isLoading ? (
            <div className="p-10 text-center text-sm text-muted-foreground" role="status">
              Đang tải danh sách người dùng...
            </div>
          ) : usersQuery.isError ? (
            <div className="flex flex-col items-center gap-3 p-10 text-center">
              <p className="text-sm font-medium text-destructive">
                {usersQuery.error instanceof Error
                  ? usersQuery.error.message
                  : 'Không thể tải danh sách người dùng.'}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void usersQuery.refetch()}
              >
                Thử lại
              </Button>
            </div>
          ) : users.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">
              Không tìm thấy tài khoản người dùng phù hợp với bộ lọc hiện tại.
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Người dùng</TableHead>
                      <TableHead>Số điện thoại</TableHead>
                      <TableHead>Vai trò</TableHead>
                      <TableHead>Đơn vị lực lượng</TableHead>
                      <TableHead>Trạng thái</TableHead>
                      <TableHead>Ngày tạo</TableHead>
                      <TableHead className="text-right">Thao tác</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {users.map((item) => {
                      const isSelf =
                        Boolean(currentUser?.id) &&
                        item.id.toLowerCase() === currentUser?.id.toLowerCase();
                      const unit = item.unitId ? unitMap.get(item.unitId) : null;

                      return (
                        <TableRow key={item.id}>
                          <TableCell>
                            <div className="flex flex-col">
                              <span className="font-medium text-foreground">
                                {item.fullName}
                                {isSelf && (
                                  <span className="ml-1.5 text-xs font-normal text-primary">
                                    (Bạn)
                                  </span>
                                )}
                              </span>
                              <span className="text-xs text-muted-foreground">{item.email}</span>
                            </div>
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {item.phone ?? '—'}
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary">{ROLE_LABELS[item.role]}</Badge>
                          </TableCell>
                          <TableCell className="text-sm">
                            {item.unitId ? (
                              unit ? (
                                <div className="flex flex-col">
                                  <span className="font-medium text-foreground">{unit.name}</span>
                                  <span className="text-xs text-muted-foreground">
                                    {unit.typeLabel}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-xs text-muted-foreground">{item.unitId}</span>
                              )
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge variant={item.isActive ? 'resolved' : 'canceled'}>
                              {item.isActive ? 'Hoạt động' : 'Đã khóa'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {formatDateTimeVN(item.createdAt)}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isSelf || !item.isActive}
                                title={
                                  isSelf ? 'Dùng mục Đổi mật khẩu trong menu tài khoản' : undefined
                                }
                                onClick={() => setResettingUser(item)}
                                aria-label={`Đặt lại mật khẩu ${item.fullName}`}
                              >
                                Đặt lại mật khẩu
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setEditingUser(item)}
                                aria-label={`Sửa ${item.fullName}`}
                              >
                                <Pencil className="size-3.5" aria-hidden="true" />
                                Sửa
                              </Button>
                              <Button
                                type="button"
                                variant={item.isActive ? 'outline' : 'secondary'}
                                size="sm"
                                disabled={isSelf}
                                title={
                                  isSelf ? 'Không thể tự khóa tài khoản của chính mình' : undefined
                                }
                                onClick={() => setTogglingUser(item)}
                                aria-label={
                                  item.isActive
                                    ? `Khóa ${item.fullName}`
                                    : `Mở khóa ${item.fullName}`
                                }
                              >
                                {item.isActive ? (
                                  <>
                                    <Lock
                                      className="size-3.5 text-destructive"
                                      aria-hidden="true"
                                    />
                                    Khóa
                                  </>
                                ) : (
                                  <>
                                    <LockOpen className="size-3.5" aria-hidden="true" />
                                    Mở khóa
                                  </>
                                )}
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {meta && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs text-muted-foreground">
                  <span>
                    Trang {meta.page}/{Math.max(meta.totalPages, 1)} · Tổng {meta.total} tài khoản
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={meta.page <= 1}
                      onClick={() => setPage((current) => Math.max(1, current - 1))}
                    >
                      <ChevronLeft className="size-3.5" aria-hidden="true" />
                      Trước
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={meta.page >= meta.totalPages}
                      onClick={() => setPage((current) => current + 1)}
                    >
                      Sau
                      <ChevronRight className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {resettingUser && (
        <ResetPasswordDialog
          key={resettingUser.id}
          user={resettingUser}
          onClose={() => setResettingUser(null)}
        />
      )}
      <UserFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        mode="create"
        currentAdminId={currentUser?.id}
        unitOptions={unitsQuery.data ?? []}
        onCreate={async (input) => {
          const created = await mutations.createUser.mutateAsync(input);
          toast.success(`Đã tạo tài khoản ${created.fullName}`);
        }}
        onUpdate={async () => undefined}
      />

      <UserFormDialog
        open={Boolean(editingUser)}
        onOpenChange={(open) => {
          if (!open) setEditingUser(null);
        }}
        mode="edit"
        initialUser={editingUser}
        currentAdminId={currentUser?.id}
        unitOptions={unitsQuery.data ?? []}
        onCreate={async () => undefined}
        onUpdate={async ({ id, roleChange, profileChange }) => {
          if (roleChange) {
            await mutations.changeRole.mutateAsync({ id, body: roleChange });
          }
          if (profileChange) {
            await mutations.updateProfile.mutateAsync({ id, body: profileChange });
          }
          toast.success('Đã cập nhật thông tin người dùng');
        }}
      />

      <ConfirmDialog
        open={Boolean(togglingUser)}
        onOpenChange={(open) => {
          if (!open) setTogglingUser(null);
        }}
        title={
          togglingUser?.isActive
            ? `Khóa tài khoản ${togglingUser.fullName}?`
            : `Mở khóa tài khoản ${togglingUser?.fullName ?? ''}?`
        }
        description={
          togglingUser?.isActive
            ? 'Toàn bộ phiên đăng nhập và kết nối Socket.IO hiện tại của tài khoản này sẽ bị thu hồi ngay lập tức.'
            : 'Người dùng sẽ có thể đăng nhập trở lại hệ thống với vai trò đã được cấp.'
        }
        confirmLabel={togglingUser?.isActive ? 'Khóa tài khoản' : 'Mở khóa'}
        confirmVariant={togglingUser?.isActive ? 'destructive' : 'default'}
        onConfirm={async () => {
          if (!togglingUser) return;
          const nextStatus = !togglingUser.isActive;
          const updated = await mutations.changeStatus.mutateAsync({
            id: togglingUser.id,
            isActive: nextStatus,
          });
          toast.success(
            updated.isActive
              ? `Đã mở khóa tài khoản ${updated.fullName}`
              : `Đã khóa tài khoản ${updated.fullName}`,
          );
        }}
      />
    </AppShell>
  );
}

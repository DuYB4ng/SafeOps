'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, ChevronDown, Home, LogOut, Mail, Phone, ShieldCheck, UserRound } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuth } from '@/hooks/useAuth';
import { ROLE_DEFAULT_ROUTE, ROLE_LABELS } from '@/lib/permissions';

const groupLabelClass =
  'px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground';
const separatorClass = 'my-1 h-px bg-border';

export function UserAccountMenu() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const role = user?.role ?? 'OPERATOR';
  const roleLabel = ROLE_LABELS[role];
  const displayName = user?.fullName ?? 'Người dùng SafeOps';
  const homeHref = ROLE_DEFAULT_ROUTE[role];

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
    } catch {
      // AuthService đã xóa phiên cục bộ và thông báo lỗi máy chủ nếu có.
    } finally {
      setLoggingOut(false);
      setConfirmLogout(false);
    }
  }

  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            ref={triggerRef}
            type="button"
            className="header-action"
            aria-label="Mở menu tài khoản"
          >
            <span className="dashboard-avatar">
              <UserRound size={18} />
            </span>
            <span className="dashboard-user-name">
              {displayName}
              {user && <small>{roleLabel}</small>}
            </span>
            <ChevronDown size={13} />
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          align="end"
          className="w-[300px]"
          aria-label="Menu tài khoản"
          onCloseAutoFocus={(event) => {
            if (profileOpen || confirmLogout) event.preventDefault();
          }}
        >
          <DropdownMenuLabel className="px-3 py-3 font-normal">
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-primary">
                <UserRound size={20} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-foreground">{displayName}</p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <Badge variant="secondary" className="w-auto px-2 text-[10px]">
                    {roleLabel}
                  </Badge>
                  <span className="text-[10px] font-medium text-muted-foreground">{role}</span>
                </div>
              </div>
            </div>
            {user && (
              <div className="mt-3 grid gap-1.5 text-xs text-muted-foreground">
                <p className="flex items-center gap-2 truncate">
                  <Mail size={13} className="shrink-0" aria-hidden="true" />
                  <span className="truncate">{user.email}</span>
                </p>
                {user.phone && (
                  <p className="flex items-center gap-2">
                    <Phone size={13} className="shrink-0" aria-hidden="true" />
                    <span>{user.phone}</span>
                  </p>
                )}
              </div>
            )}
          </DropdownMenuLabel>

          <DropdownMenuSeparator className={separatorClass} />

          <DropdownMenuGroup aria-label="Tài khoản">
            <DropdownMenuLabel className={groupLabelClass}>Tài khoản</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => router.push('/change-password')}>
              <ShieldCheck />
              <span>Đổi mật khẩu</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setProfileOpen(true)}>
              <UserRound />
              <span>Thông tin tài khoản</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => router.push('/notifications')}>
              <Bell />
              <span>Thông báo của tôi</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => router.push(homeHref)}>
              <Home />
              <span>Về trang chính</span>
            </DropdownMenuItem>
          </DropdownMenuGroup>

          <DropdownMenuSeparator className={separatorClass} />

          <DropdownMenuItem
            className="text-destructive data-[highlighted]:bg-destructive/10 data-[highlighted]:text-destructive"
            onSelect={() => setConfirmLogout(true)}
          >
            <LogOut />
            <span>Đăng xuất</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={profileOpen} onOpenChange={setProfileOpen}>
        <DialogContent
          className="sm:max-w-[28rem]"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            triggerRef.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck size={18} className="text-primary" aria-hidden="true" />
              Thông tin tài khoản
            </DialogTitle>
            <DialogDescription>
              Thông tin phiên đăng nhập hiện tại trên hệ thống SafeOps.
            </DialogDescription>
          </DialogHeader>
          <dl className="grid grid-cols-[120px_1fr] gap-x-3 gap-y-3 text-sm">
            <dt className="text-muted-foreground">Họ và tên</dt>
            <dd className="font-medium break-words">{displayName}</dd>

            <dt className="text-muted-foreground">Email</dt>
            <dd className="break-all">{user?.email ?? '—'}</dd>

            <dt className="text-muted-foreground">Số điện thoại</dt>
            <dd>{user?.phone || 'Chưa cập nhật'}</dd>

            <dt className="text-muted-foreground">Vai trò</dt>
            <dd className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="w-auto px-2.5">
                {roleLabel}
              </Badge>
              <span className="text-xs text-muted-foreground">({role})</span>
            </dd>

            {user?.unitId && (
              <>
                <dt className="text-muted-foreground">Mã đơn vị</dt>
                <dd className="font-mono text-xs break-all">{user.unitId}</dd>
              </>
            )}

            <dt className="text-muted-foreground">Trạng thái</dt>
            <dd>
              <Badge
                variant={user?.isActive === false ? 'canceled' : 'resolved'}
                className="w-auto px-2.5"
              >
                {user?.isActive === false ? 'Đã khóa' : 'Đang hoạt động'}
              </Badge>
            </dd>
          </dl>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setProfileOpen(false)}>
              Đóng
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={confirmLogout}
        onOpenChange={(open) => {
          if (!loggingOut) setConfirmLogout(open);
        }}
      >
        <DialogContent
          className="sm:max-w-[28rem]"
          showCloseButton={!loggingOut}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            triggerRef.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>Xác nhận đăng xuất</DialogTitle>
            <DialogDescription>
              Bạn có muốn đăng xuất khỏi phiên làm việc SafeOps trên thiết bị này không?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={loggingOut}
              onClick={() => setConfirmLogout(false)}
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={loggingOut}
              onClick={() => {
                void handleLogout();
              }}
            >
              <LogOut size={15} aria-hidden="true" />
              {loggingOut ? 'Đang đăng xuất...' : 'Xác nhận đăng xuất'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

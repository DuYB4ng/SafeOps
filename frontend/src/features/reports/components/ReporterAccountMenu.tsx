'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import {
  Bell,
  Building2,
  ChevronDown,
  CircleHelp,
  Globe,
  LockKeyhole,
  LogOut,
  MapPin,
  Moon,
  Phone,
  UserRound,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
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
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
} from '@/components/ui/dropdown-menu';

const groupLabel =
  'px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground';
const separator = 'my-1 h-px bg-border';

export function ReporterAccountMenu({ onHelp }: { onHelp: () => void }) {
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  const dark = theme === 'dark';
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
    } catch {
      // AuthService clears the local session and reports server failures.
    } finally {
      router.replace('/login');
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
              {user?.fullName ?? 'Tài khoản'}
              <small>Cư dân · REPORTER</small>
            </span>
            <ChevronDown size={13} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          aria-label="Tài khoản cư dân"
          onCloseAutoFocus={(event) => {
            if (confirmLogout) event.preventDefault();
          }}
        >
          <DropdownMenuLabel className="px-3 py-3 font-normal">
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-primary">
                <UserRound size={21} />
              </span>
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold">{user?.fullName ?? 'Tài khoản'}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">Cư dân</p>
              </div>
            </div>
            <div className="mt-3 grid gap-2 text-xs text-muted-foreground">
              <p className="flex items-center gap-2">
                <Phone size={13} />
                {user?.phone || 'Chưa cập nhật số điện thoại'}
              </p>
              {user?.phone && (
                <p className="pl-5 text-[10px]">Chưa có thông tin xác thực số điện thoại</p>
              )}
              <p className="flex items-center gap-2">
                <MapPin size={13} />
                Chưa thiết lập vị trí mặc định
              </p>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator className={separator} />
          <DropdownMenuGroup aria-label="Tài khoản & Định danh">
            <DropdownMenuLabel className={groupLabel}>Tài khoản & Định danh</DropdownMenuLabel>
            <DropdownMenuItem asChild>
              <Link href="/profile#personal-info">
                <UserRound />
                <span>Hồ sơ cá nhân</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/profile#residence">
                <Building2 />
                <span>Căn hộ / Vị trí mặc định</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/profile#security">
                <LockKeyhole />
                <span>Bảo mật tài khoản</span>
              </Link>
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator className={separator} />
          <DropdownMenuGroup aria-label="Tùy chỉnh">
            <DropdownMenuLabel className={groupLabel}>Tùy chỉnh</DropdownMenuLabel>
            <DropdownMenuItem asChild>
              <Link href="/profile#notifications">
                <Bell />
                <span>Cài đặt cảnh báo & Thông báo</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuCheckboxItem
              checked={dark}
              onCheckedChange={(checked) => setTheme(checked ? 'dark' : 'light')}
              onSelect={(event) => event.preventDefault()}
            >
              <Moon />
              <span>Chế độ tối</span>
              <span
                aria-hidden="true"
                className={`ml-auto flex h-5 w-9 items-center rounded-full p-0.5 ${dark ? 'bg-primary' : 'bg-muted-foreground/30'}`}
              >
                <span
                  className={`size-4 rounded-full bg-card transition-transform ${dark ? 'translate-x-4' : ''}`}
                />
              </span>
            </DropdownMenuCheckboxItem>
            <DropdownMenuItem disabled>
              <Globe />
              <span className="flex-1">
                Ngôn ngữ · Tiếng Việt
                <small className="mt-0.5 block text-[10px]">English · Sắp có</small>
              </span>
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator className={separator} />
          <DropdownMenuGroup aria-label="Trợ giúp">
            <DropdownMenuLabel className={groupLabel}>Trợ giúp</DropdownMenuLabel>
            <DropdownMenuItem onSelect={onHelp}>
              <CircleHelp />
              <span>Hướng dẫn & Quy trình xử lý</span>
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator className={separator} />
          <DropdownMenuItem
            className="text-destructive data-[highlighted]:bg-destructive/10 data-[highlighted]:text-destructive"
            onSelect={() => setConfirmLogout(true)}
          >
            <LogOut />
            <span>Đăng xuất</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog
        open={confirmLogout}
        onOpenChange={(open) => {
          if (!loggingOut) setConfirmLogout(open);
        }}
      >
        <DialogContent
          showCloseButton={!loggingOut}
          closeButtonLabel="Đóng xác nhận đăng xuất"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            triggerRef.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>Xác nhận đăng xuất</DialogTitle>
            <DialogDescription>
              Bạn có muốn đăng xuất khỏi SafeOps trên thiết bị này? Bạn sẽ cần đăng nhập lại để tiếp
              tục sử dụng.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={loggingOut} onClick={() => setConfirmLogout(false)}>
              Hủy
            </Button>
            <Button
              variant="destructive"
              disabled={loggingOut}
              onClick={() => {
                void handleLogout();
              }}
            >
              <LogOut size={16} />
              {loggingOut ? 'Đang đăng xuất...' : 'Xác nhận đăng xuất'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

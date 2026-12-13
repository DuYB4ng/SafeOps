'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  BellRing,
  ChartNoAxesCombined,
  ClipboardList,
  FileText,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Map,
  Radio,
  Shield,
  Tags,
  UserCog,
  UsersRound,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Header } from '@/components/layout/Header';
import { Sidebar, type SidebarItem } from '@/components/layout/Sidebar';
import { ConnectionBanner } from '@/components/common/ConnectionBanner';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { useNotificationCount } from '@/hooks/useNotificationCount';
import { useKeyboardShortcut } from '@/hooks/useKeyboardShortcut';
import {
  getNavItemsForRole,
  isImplementedRoute,
  ROLE_DEFAULT_ROUTE,
  ROLE_LABELS,
} from '@/lib/permissions';
import type { UserRole } from '@/types/enums';
import { useUiStore } from '@/stores/ui.store';

const NAV_ICONS: Record<string, ReactNode> = {
  dashboard: <LayoutDashboard size={16} />,
  alerts: <BellRing size={16} />,
  incidents: <Radio size={16} />,
  map: <Map size={16} />,
  units: <UsersRound size={16} />,
  'my-tasks': <ClipboardList size={16} />,
  reports: <FileText size={16} />,
  statistics: <ChartNoAxesCombined size={16} />,
  notifications: <Bell size={16} />,
  'admin-users': <UserCog size={16} />,
  'admin-incident-types': <Tags size={16} />,
};

export function buildRoleSidebarItems(role: UserRole): SidebarItem[] {
  return getNavItemsForRole(role).map((item) => ({
    id: item.id,
    label: item.label,
    href: item.href,
    icon: NAV_ICONS[item.id] ?? <FolderKanban size={16} />,
  }));
}

type AppShellProps = {
  children: ReactNode;
  title?: string;
  headerActions?: ReactNode;
  headerSearch?: ReactNode;
};

export function AppShell({ children, title, headerActions, headerSearch }: AppShellProps) {
  const { user, logout } = useAuth();
  const unread = useNotificationCount(user?.id);
  const pathname = usePathname() ?? '/';
  const router = useRouter();

  const sidebarOpen = useUiStore((state) => state.sidebarOpen);
  const setSidebarOpen = useUiStore((state) => state.setSidebarOpen);
  const toggleSidebar = useUiStore((state) => state.toggleSidebar);
  const connectionStatus = useUiStore((state) => state.connectionStatus);
  const slaAlerts = useUiStore((state) => state.slaAlerts);
  const dismissSlaAlert = useUiStore((state) => state.dismissSlaAlert);

  useKeyboardShortcut('Escape', () => setSidebarOpen(false));

  const role = user?.role ?? 'OPERATOR';
  const navItems = buildRoleSidebarItems(role);

  const activeItem =
    [...navItems]
      .sort((a, b) => b.href.length - a.href.length)
      .find((item) =>
        item.href === '/'
          ? pathname === '/'
          : pathname === item.href || pathname.startsWith(`${item.href}/`),
      ) ?? navItems[0];

  const homeHref = ROLE_DEFAULT_ROUTE[role];

  return (
    <div className="admin-dashboard" data-nav-open={sidebarOpen}>
      <a href="#main-content" className="dashboard-skip">
        Đến nội dung chính
      </a>
      <Header
        variant="dashboard"
        title={title}
        connectionStatus={connectionStatus}
        notificationCount={unread.data ?? null}
        userName={user?.fullName ?? 'Người dùng SafeOps'}
        userSubtitle={user ? ROLE_LABELS[user.role] : undefined}
        onMenuClick={toggleSidebar}
        search={headerSearch}
        actions={headerActions}
        onNotificationsClick={() => router.push('/notifications')}
        onUserClick={() => {
          void logout().catch(() => undefined);
        }}
        brand={
          <Link href={homeHref} className="dashboard-brand">
            <span>
              <Shield size={23} strokeWidth={2.4} />
            </span>
            <span>
              SafeOps<small>SECURITY OPERATIONS</small>
            </span>
          </Link>
        }
      />

      {connectionStatus !== 'connected' && (
        <div className="dashboard-warning">
          <ConnectionBanner status={connectionStatus} />
        </div>
      )}

      {slaAlerts.length > 0 && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-xs font-medium text-destructive"
          role="alert"
        >
          <span>
            Cảnh báo quá hạn SLA ({slaAlerts[0].kind === 'CONFIRM' ? 'Xác nhận' : 'Điều phối'} ·{' '}
            {slaAlerts[0].overdueMinutes} phút)
          </span>
          <button
            type="button"
            className="inline-flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 hover:bg-destructive/15"
            onClick={() => dismissSlaAlert(slaAlerts[0].eventId)}
            aria-label="Đóng cảnh báo SLA"
          >
            <X size={13} />
            Ẩn
          </button>
        </div>
      )}

      <div className="dashboard-body">
        {sidebarOpen && (
          <button
            type="button"
            className="dashboard-nav-backdrop"
            aria-label="Đóng điều hướng"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        <Sidebar
          variant="dashboard"
          items={navItems}
          activeId={activeItem?.id ?? ''}
          onNavigate={(id) => {
            const target = navItems.find((item) => item.id === id);
            setSidebarOpen(false);
            if (!target) return undefined;
            if (!isImplementedRoute(target.href)) {
              toast.info(`${target.label} · Chưa triển khai`, {
                description: 'Màn hình này thuộc Epic tiếp theo trong lộ trình phát triển.',
              });
              return false;
            }
            router.push(target.href);
            return false;
          }}
          header={
            <div className="dashboard-workspace">
              <span>{role.slice(0, 1)}</span>
              <div>
                <strong>SAFEOPS SOC</strong>
                <small>{ROLE_LABELS[role]}</small>
              </div>
            </div>
          }
          footer={
            <div className="dashboard-sidebar-footer">
              <Button
                type="button"
                variant="outline"
                className="w-full justify-start gap-2"
                onClick={() => {
                  void logout().catch(() => undefined);
                }}
              >
                <LogOut size={15} />
                Đăng xuất
              </Button>
            </div>
          }
        />

        <main id="main-content" className="dashboard-main">
          {children}
        </main>
      </div>

      <footer className="dashboard-footer">
        <span>
          <Shield size={12} />
          SafeOps · Security Operations Center
        </span>
        <span>{user ? `${user.email} · ${ROLE_LABELS[user.role]}` : 'SafeOps'}</span>
      </footer>
    </div>
  );
}

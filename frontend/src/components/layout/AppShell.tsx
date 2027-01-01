'use client';

import { useTransition, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  Bell,
  BellRing,
  ClipboardList,
  FileText,
  FolderKanban,
  LayoutDashboard,
  Loader2,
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
import type { SidebarItem } from '@/components/layout/Sidebar';
import { DashboardSidebar, DashboardSidebarFooter } from '@/components/layout/DashboardSidebar';
import { NotificationDropdown } from '@/components/layout/NotificationDropdown';
import { AlertSoundControl } from '@/components/layout/AlertSoundControl';
import { UserAccountMenu } from '@/components/layout/UserAccountMenu';
import { ConnectionBanner } from '@/components/common/ConnectionBanner';
import { useAuth } from '@/hooks/useAuth';
import { useNotificationCount } from '@/hooks/useNotificationCount';
import { useKeyboardShortcut } from '@/hooks/useKeyboardShortcut';
import { getNotificationLink } from '@/lib/notification-link';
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
  statistics: <BarChart3 size={16} />,
  notifications: <Bell size={16} />,
  'admin-users': <UserCog size={16} />,
  'admin-incident-types': <Tags size={16} />,
};

export function buildRoleSidebarItems(role: UserRole): SidebarItem[] {
  return getNavItemsForRole(role)
    .filter((item) => role !== 'OPERATOR' || item.id !== 'notifications')
    .map((item) => ({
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
  const { user } = useAuth();
  const unread = useNotificationCount(user?.id);
  const pathname = usePathname() ?? '/';
  const router = useRouter();
  const [isNavigating, startTransition] = useTransition();

  const sidebarOpen = useUiStore((state) => state.sidebarOpen);
  const setSidebarOpen = useUiStore((state) => state.setSidebarOpen);
  const toggleSidebar = useUiStore((state) => state.toggleSidebar);
  const connectionStatus = useUiStore((state) => state.connectionStatus);
  const slaAlerts = useUiStore((state) => state.slaAlerts);
  const dismissSlaAlert = useUiStore((state) => state.dismissSlaAlert);
  const criticalAlerts = useUiStore((state) => state.criticalAlerts);
  const dismissCriticalAlert = useUiStore((state) => state.dismissCriticalAlert);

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
  const criticalAlert = criticalAlerts[0] ?? null;
  const criticalHref = criticalAlert ? getNotificationLink('/alerts', role) : null;
  const slaAlert = slaAlerts[0] ?? null;
  const slaRawLink = slaAlert
    ? slaAlert.kind === 'CONFIRM'
      ? '/alerts'
      : slaAlert.incidentId
        ? `/incidents/${encodeURIComponent(slaAlert.incidentId)}`
        : '/incidents'
    : null;
  const slaHref = slaRawLink ? getNotificationLink(slaRawLink, role) : null;

  return (
    <div className="admin-dashboard" data-nav-open={sidebarOpen}>
      <a href="#main-content" className="dashboard-skip">
        Đến nội dung chính
      </a>
      <div className="dashboard-top-chrome">
        <Header
          variant="dashboard"
          title={title}
          connectionStatus={connectionStatus}
          notificationCount={unread.data ?? null}
          userName={user?.fullName ?? 'Người dùng SafeOps'}
          userSubtitle={user ? ROLE_LABELS[user.role] : undefined}
          onMenuClick={toggleSidebar}
          menuExpanded={sidebarOpen}
          search={headerSearch}
          actions={
            <>
              {user && ['OPERATOR', 'COMMANDER'].includes(user.role) && <AlertSoundControl />}
              {headerActions}
            </>
          }
          notificationMenu={<NotificationDropdown count={unread.data ?? null} />}
          userMenu={<UserAccountMenu />}
          brand={
            <Link href={homeHref} className="dashboard-brand">
              <span>
                <Shield size={23} strokeWidth={2.4} />
              </span>
              <span>SafeOps</span>
            </Link>
          }
        />

        {connectionStatus !== 'connected' && (
          <div className="dashboard-warning">
            <ConnectionBanner status={connectionStatus} />
          </div>
        )}

        {criticalAlert && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-xs font-medium text-destructive"
          >
            {criticalHref ? (
              <button
                type="button"
                className="flex min-w-0 flex-1 cursor-pointer flex-wrap items-center gap-x-2 gap-y-0.5 text-left hover:underline"
                onClick={() => {
                  dismissCriticalAlert(criticalAlert.eventId);
                  router.push(criticalHref);
                }}
              >
                <span className="min-w-0 break-words">
                  Cảnh báo nguy cấp: {criticalAlert.summary}
                </span>
                <span className="shrink-0 text-[11px] font-semibold underline">Xem ngay →</span>
              </button>
            ) : (
              <span className="min-w-0 break-words">
                Cảnh báo nguy cấp: {criticalAlert.summary}
              </span>
            )}
            <button
              type="button"
              className="shrink-0 rounded p-1 hover:bg-destructive/15"
              aria-label="Đóng cảnh báo nguy cấp"
              onClick={() => dismissCriticalAlert(criticalAlert.eventId)}
            >
              <X size={13} />
            </button>
          </div>
        )}
        {slaAlert && (
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-xs font-medium text-destructive"
            role="alert"
          >
            {slaHref ? (
              <button
                type="button"
                className="flex min-w-0 flex-1 cursor-pointer flex-wrap items-center gap-x-2 gap-y-0.5 text-left hover:underline"
                onClick={() => {
                  dismissSlaAlert(slaAlert.eventId);
                  router.push(slaHref);
                }}
              >
                <span>
                  Cảnh báo quá hạn SLA ({slaAlert.kind === 'CONFIRM' ? 'Xác nhận' : 'Điều phối'} ·{' '}
                  {slaAlert.overdueMinutes} phút)
                </span>
                <span className="shrink-0 text-[11px] font-semibold underline">Xem ngay →</span>
              </button>
            ) : (
              <span>
                Cảnh báo quá hạn SLA ({slaAlert.kind === 'CONFIRM' ? 'Xác nhận' : 'Điều phối'} ·{' '}
                {slaAlert.overdueMinutes} phút)
              </span>
            )}
            <button
              type="button"
              className="inline-flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 hover:bg-destructive/15"
              onClick={() => dismissSlaAlert(slaAlert.eventId)}
              aria-label="Đóng cảnh báo SLA"
            >
              <X size={13} />
              Ẩn
            </button>
          </div>
        )}
      </div>

      <div className="dashboard-body">
        {sidebarOpen && (
          <button
            type="button"
            className="dashboard-nav-backdrop"
            aria-label="Đóng điều hướng"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        <DashboardSidebar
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
            if (target.href !== pathname) {
              startTransition(() => {
                router.push(target.href);
              });
            }
            return false;
          }}
          footer={<DashboardSidebarFooter role={role} />}
        />

        <div className="dashboard-content" aria-busy={isNavigating || undefined}>
          <div
            className={
              isNavigating
                ? 'pointer-events-none flex flex-1 select-none flex-col opacity-55 blur-[2px] transition-[filter,opacity] duration-150'
                : 'flex flex-1 flex-col transition-[filter,opacity] duration-150'
            }
          >
            <main id="main-content" className="dashboard-main">
              {children}
            </main>

            <footer className="dashboard-footer">
              <span>
                <Shield size={12} />
                SafeOps · Security Operations Center
              </span>
              <span>{user ? `${user.email} · ${ROLE_LABELS[user.role]}` : 'SafeOps'}</span>
            </footer>
          </div>

          {isNavigating && (
            <div
              role="status"
              aria-live="polite"
              className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center md:absolute md:bg-background/25 md:backdrop-blur-[1.5px]"
            >
              <div className="flex items-center gap-2 rounded-full border border-border bg-card/95 px-4 py-2 text-xs font-medium text-muted-foreground shadow-sm">
                <Loader2 className="size-4 animate-spin text-primary" aria-hidden="true" />
                <span>Đang chuyển trang…</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

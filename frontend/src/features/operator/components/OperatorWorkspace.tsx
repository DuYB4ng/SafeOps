'use client';

import { lazy, Suspense, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams, useRouter } from 'next/navigation';
import { Search, Shield, ShieldCheck, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Header } from '@/components/layout/Header';
import { ROLE_LABELS } from '@/lib/permissions';
import { toast } from 'sonner';
import { DashboardSidebar, DashboardSidebarFooter } from '@/components/layout/DashboardSidebar';
import { buildRoleSidebarItems } from '@/components/layout/AppShell';
import { useAuth } from '@/hooks/useAuth';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useKeyboardShortcut } from '@/hooks/useKeyboardShortcut';
import { useUiStore } from '@/stores/ui.store';
import type { OperatorScreen } from '@/types/operator';
import '../operator.css';

const OperatorPreview = lazy(() => import('../preview/OperatorPreview'));
export const previewHref = (href: string) => `${href}?preview=1`;

function OperatorShell({ children, preview }: { children: ReactNode; preview: boolean }) {
  const router = useRouter();
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const connection = useUiStore((state) => state.connectionStatus);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [help, setHelp] = useState(false);
  const narrow = useMediaQuery('(max-width: 767px)');
  useKeyboardShortcut('Escape', () => setMobileOpen(false));
  const hrefFor = (href: string) => (preview && href !== '/dashboard' ? previewHref(href) : href);
  const role = user?.role ?? 'OPERATOR';
  const navItems = buildRoleSidebarItems(role).map((item) => ({
    ...item,
    href: hrefFor(item.href),
  }));
  const activeItem = navItems.find(
    (item) =>
      pathname === item.href.split('?')[0] ||
      (item.href.split('?')[0] !== '/dashboard' &&
        pathname.startsWith(`${item.href.split('?')[0]}/`)),
  );
  return (
    <div className="operator-workspace">
      <a href="#operator-content" className="op-skip">
        Đến nội dung chính
      </a>
      <div className="admin-dashboard op-original-header">
        <Header
          variant="dashboard"
          connectionStatus={connection}
          userName={user?.fullName ?? 'Người dùng SafeOps'}
          userSubtitle={ROLE_LABELS[role]}
          onMenuClick={() => setMobileOpen(!mobileOpen)}
          menuExpanded={mobileOpen}
          onNotificationsClick={() => router.push(hrefFor('/notifications'))}
          onUserClick={() =>
            toast.info(user?.fullName ?? 'Tài khoản SafeOps', { description: ROLE_LABELS[role] })
          }
          brand={
            <Link href="/dashboard" className="dashboard-brand">
              <span>
                <Shield size={23} strokeWidth={2.4} />
              </span>
              <span>
                SafeOps<small>SECURITY OPERATIONS</small>
              </span>
            </Link>
          }
        />
      </div>
      {mobileOpen && (
        <button
          className="op-backdrop"
          aria-label="Đóng menu"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <div
        className="op-sidebar-host"
        data-open={mobileOpen}
        aria-label="Điều hướng Operator"
        inert={narrow && !mobileOpen}
      >
        <DashboardSidebar
          role={role}
          items={navItems}
          activeId={activeItem?.id ?? ''}
          onNavigate={() => setMobileOpen(false)}
          footer={
            <DashboardSidebarFooter
              role={role}
              preview={preview}
              onHelp={() => setHelp(!help)}
              onLogout={() => void logout().catch(() => undefined)}
            />
          }
        />
      </div>
      <div className="op-work-area">
        {help && (
          <div className="op-help" role="status">
            Chọn cảnh báo để xác minh, mở hồ sơ sự cố để điều phối và theo dõi tiến độ. Bản xem thử
            không gửi dữ liệu đến SOC.
          </div>
        )}
        <div className="op-preview-note">
          <Info size={15} />
          <span>
            {preview
              ? 'Bản xem thử giao diện · Dữ liệu minh họa · Thao tác chưa gửi đến SOC'
              : 'Giao diện đang chờ tích hợp dữ liệu nghiệp vụ'}
          </span>
          {preview && <Link href={pathname}>Thoát xem thử</Link>}
        </div>
        <main id="operator-content" className="op-content">
          {children}
        </main>
        <footer className="op-footer">
          <span>SafeOps · Security Operations Center</span>
          <span>{preview ? 'Dữ liệu minh họa' : 'Không gian điều phối'} · Asia/Ho_Chi_Minh</span>
        </footer>
      </div>
    </div>
  );
}

export function OperatorWorkspace({
  screen,
  incidentId,
}: {
  screen: OperatorScreen;
  incidentId?: string;
}) {
  const { user } = useAuth();
  const search = useSearchParams();
  const pathname = usePathname();
  const preview = search.get('preview') === '1' && user?.role === 'OPERATOR';
  return (
    <OperatorShell preview={preview}>
      {user?.role !== 'OPERATOR' ? (
        <section className="op-empty">
          <ShieldCheck size={36} />
          <h1>Giao diện vai trò này đang được chuẩn bị</h1>
          <p>Bộ màn hình xem thử hiện dành cho điều phối viên Operator.</p>
          <Link
            href={
              user?.role === 'REPORTER'
                ? '/'
                : user?.role === 'RESPONDER'
                  ? '/my-tasks'
                  : '/dashboard'
            }
          >
            Về khu vực của bạn
          </Link>
        </section>
      ) : preview ? (
        <Suspense
          fallback={
            <div className="op-loading" role="status">
              Đang tải giao diện Operator…
            </div>
          }
        >
          <OperatorPreview
            key={`${screen}-${incidentId ?? ''}`}
            screen={screen}
            incidentId={incidentId}
          />
        </Suspense>
      ) : (
        <section className="op-empty">
          <Search size={36} />
          <h1>Không gian điều phối Operator</h1>
          <p>
            Giao diện đã sẵn sàng xem thử. Dữ liệu nghiệp vụ sẽ hiển thị sau khi hoàn tất tích hợp
            API.
          </p>
          <Button asChild>
            <Link href={previewHref(pathname)}>Xem giao diện với dữ liệu minh họa</Link>
          </Button>
          <small>Không có dữ liệu mẫu tự thay thế khi API gặp lỗi.</small>
        </section>
      )}
    </OperatorShell>
  );
}

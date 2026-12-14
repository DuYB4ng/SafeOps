'use client';

import { useLayoutEffect, useRef } from 'react';
import { ChevronDown, CircleHelp, LogOut, Megaphone } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Sidebar, type SidebarProps } from './Sidebar';
import { ROLE_LABELS } from '@/lib/permissions';
import type { UserRole } from '@/types/enums';
import { cn } from '@/lib/utils';
import './dashboard-sidebar.css';

/** The Dashboard sidebar is the shared navigation design for the SOC workspace. */
export function DashboardSidebar({
  role,
  className,
  ...props
}: Omit<SidebarProps, 'variant' | 'header'> & { role: UserRole }) {
  const sidebarRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const sidebar = sidebarRef.current;
    const host = sidebar?.parentElement;
    if (!sidebar || !host) return;
    const inDashboard = host.classList.contains('dashboard-body');
    const inOperator = host.classList.contains('op-sidebar-host');
    const bounds = inDashboard
      ? host
      : inOperator
        ? host.parentElement?.querySelector('.op-work-area')
        : null;
    if (!bounds) return;
    const target = inOperator ? host : sidebar;
    let frame: number | undefined;
    function update() {
      frame = undefined;
      if (window.innerWidth < 768) {
        target.style.removeProperty('--soc-sidebar-available-height');
        return;
      }
      const rect = bounds!.getBoundingClientRect();
      const top = Math.max(0, rect.top);
      const bottom = Math.min(window.innerHeight, rect.bottom);
      const height = `${Math.max(0, Math.floor(bottom - top))}px`;
      if (target.style.getPropertyValue('--soc-sidebar-available-height') !== height) {
        target.style.setProperty('--soc-sidebar-available-height', height);
      }
    }
    function schedule() {
      if (frame === undefined) frame = requestAnimationFrame(update);
    }
    const observer = new ResizeObserver(schedule);
    observer.observe(bounds);
    if (bounds.parentElement) observer.observe(bounds.parentElement);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    update();
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (frame !== undefined) cancelAnimationFrame(frame);
      target.style.removeProperty('--soc-sidebar-available-height');
    };
  }, []);
  return (
    <Sidebar
      {...props}
      elementRef={sidebarRef}
      variant="dashboard"
      className={cn('dashboard-shared-sidebar', className)}
      header={
        <div className="dashboard-workspace">
          <span>{role.slice(0, 1)}</span>
          <div>
            <strong>SAFEOPS SOC</strong>
            <small>{ROLE_LABELS[role]}</small>
          </div>
          <ChevronDown size={13} />
        </div>
      }
    />
  );
}

export function DashboardSidebarFooter({
  role,
  preview = false,
  onHelp,
  onLogout,
}: {
  role: UserRole;
  preview?: boolean;
  onHelp: () => void;
  onLogout: () => void;
}) {
  return (
    <div className="dashboard-sidebar-footer">
      {(role === 'OPERATOR' || role === 'COMMANDER') && (
        <Button
          className="broadcast-button"
          onClick={() =>
            toast.info('Phát thông báo · Bản xem thử', {
              description: 'Chưa gửi thông báo đến lực lượng.',
            })
          }
        >
          <Megaphone size={15} />
          Phát thông báo khẩn
        </Button>
      )}
      <div className="sidebar-system-state">
        <span>
          <i />
          Hệ thống giám sát
        </span>
        <small>{preview ? 'Dữ liệu mẫu' : 'SafeOps'}</small>
      </div>
      <button type="button" className="sidebar-help" onClick={onHelp}>
        <CircleHelp size={15} />
        Trợ giúp & hướng dẫn
      </button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-full justify-start gap-2"
        onClick={onLogout}
      >
        <LogOut size={14} />
        Đăng xuất
      </Button>
    </div>
  );
}

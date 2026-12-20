'use client';

import { cn } from '@/lib/utils';
import type { ReactNode, Ref } from 'react';
import Link from 'next/link';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

export type SidebarItem = {
  id: string;
  label: string;
  href: string;
  icon?: ReactNode;
  badge?: string;
  badgeDot?: boolean;
};

export type SidebarProps = {
  elementRef?: Ref<HTMLElement>;
  items: readonly SidebarItem[];
  activeId: string;
  onNavigate?: (id: string) => void | boolean;
  className?: string;
  variant?: 'default' | 'dashboard';
  header?: ReactNode;
  footer?: ReactNode;
  collapsed?: boolean;
};

export function Sidebar({
  elementRef,
  items,
  activeId,
  onNavigate,
  className,
  variant = 'default',
  header,
  footer,
  collapsed = false,
}: SidebarProps) {
  return (
    <aside
      ref={elementRef}
      className={cn('safeops-sidebar', className)}
      data-variant={variant}
      data-figma-node="13:29"
      data-collapsed={collapsed}
    >
      <div>
        {header}
        <TooltipProvider delayDuration={150}>
          <nav aria-label="Điều hướng SafeOps" className="flex flex-col gap-2">
            {items.map((item) => {
              const link = (
                <Link
                  key={item.id}
                  href={item.href}
                  className="safeops-nav-item"
                  aria-label={collapsed ? item.label : undefined}
                  aria-current={item.id === activeId ? 'page' : undefined}
                  onClick={(event) => {
                    if (onNavigate?.(item.id) === false) event.preventDefault();
                  }}
                >
                  {item.icon}
                  <span className={collapsed ? 'sr-only' : undefined}>{item.label}</span>
                  {item.badge && <span className="nav-count">{item.badge}</span>}
                  {item.badgeDot && (
                    <span
                      aria-hidden="true"
                      className="ml-auto size-2 shrink-0 rounded-full bg-destructive"
                    />
                  )}
                </Link>
              );
              return collapsed ? (
                <Tooltip key={item.id}>
                  <TooltipTrigger asChild>{link}</TooltipTrigger>
                  <TooltipContent side="right">{item.label}</TooltipContent>
                </Tooltip>
              ) : (
                link
              );
            })}
          </nav>
        </TooltipProvider>
      </div>
      {footer}
    </aside>
  );
}

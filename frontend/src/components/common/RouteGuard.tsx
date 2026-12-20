'use client';

import { useEffect, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { canAccessRoute, ROLE_DEFAULT_ROUTE } from '@/lib/permissions';
import { ErrorState } from '@/components/common/ErrorState';
import type { UserRole } from '@/types/enums';

type RouteGuardProps = {
  children: ReactNode;
  allowedRoles?: readonly UserRole[];
};

/**
 * Bảo vệ route phía client dựa trên AuthProvider (cookie refresh HttpOnly đặt tại path /api/auth).
 */
export function RouteGuard({ children, allowedRoles }: RouteGuardProps) {
  const { status, user, error, retry } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const isRootRedirect =
    status === 'authenticated' &&
    Boolean(user) &&
    !allowedRoles &&
    (pathname === '/' || pathname === '') &&
    ROLE_DEFAULT_ROUTE[user!.role] !== '/';

  useEffect(() => {
    if (status === 'anonymous') {
      const next = pathname && pathname !== '/login' ? `?next=${encodeURIComponent(pathname)}` : '';
      router.replace(`/login${next}`);
      return;
    }
    if (isRootRedirect && user) {
      router.replace(ROLE_DEFAULT_ROUTE[user.role]);
    }
  }, [status, pathname, router, isRootRedirect, user]);

  if (status === 'loading' || status === 'anonymous') {
    return (
      <div
        className="flex min-h-[60vh] items-center justify-center bg-background text-sm text-muted-foreground"
        role="status"
      >
        Đang kiểm tra phiên đăng nhập...
      </div>
    );
  }

  if (status === 'error') {
    return (
      <ErrorState
        code={500}
        title="Không thể xác thực phiên làm việc"
        description={error ?? 'Vui lòng kiểm tra kết nối mạng và thử lại.'}
        onRetry={() => {
          void retry();
        }}
      />
    );
  }

  if (!user) return null;

  if (isRootRedirect) {
    return (
      <div
        className="flex min-h-[60vh] items-center justify-center bg-background text-sm text-muted-foreground"
        role="status"
      >
        Đang chuyển hướng về trang chính...
      </div>
    );
  }

  const isAllowed = allowedRoles
    ? allowedRoles.includes(user.role)
    : canAccessRoute(user.role, pathname ?? '/');

  if (!isAllowed) {
    return (
      <ErrorState
        code={403}
        homeHref={ROLE_DEFAULT_ROUTE[user.role]}
        homeLabel="Về khu vực của bạn"
      />
    );
  }

  return <>{children}</>;
}

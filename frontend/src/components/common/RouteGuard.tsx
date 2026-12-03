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

  useEffect(() => {
    if (status === 'anonymous') {
      const next = pathname && pathname !== '/login' ? `?next=${encodeURIComponent(pathname)}` : '';
      router.replace(`/login${next}`);
    }
  }, [status, pathname, router]);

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

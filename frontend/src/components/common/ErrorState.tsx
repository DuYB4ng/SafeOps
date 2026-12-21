'use client';

import Link from 'next/link';
import { ShieldAlert, FileQuestion, AlertTriangle, ArrowLeft, Home } from 'lucide-react';
import { Button } from '@/components/ui/button';

export type ErrorStateCode = 403 | 404 | 500;

type ErrorStateProps = {
  code?: ErrorStateCode;
  title?: string;
  description?: string;
  homeHref?: string;
  homeLabel?: string;
  onRetry?: () => void;
  retryLabel?: string;
};

const DEFAULTS: Record<ErrorStateCode, { title: string; description: string; badge: string }> = {
  403: {
    badge: '403 · Không có quyền truy cập',
    title: 'Bạn không có quyền truy cập trang này',
    description:
      'Vai trò tài khoản hiện tại không được phép xem hoặc thao tác khu vực này. Vui lòng quay lại trang chính hoặc liên hệ Quản trị viên.',
  },
  404: {
    badge: '404 · Không tìm thấy trang',
    title: 'Không tìm thấy nội dung yêu cầu',
    description: 'Đường dẫn có thể đã thay đổi, bị xóa hoặc không tồn tại trong hệ thống SafeOps.',
  },
  500: {
    badge: 'Lỗi kết nối',
    title: 'Đã xảy ra sự cố khi tải dữ liệu',
    description: 'Hệ thống tạm thời không thể hoàn tất yêu cầu. Vui lòng thử lại sau giây lát.',
  },
};

export function ErrorState({
  code = 404,
  title,
  description,
  homeHref = '/dashboard',
  homeLabel = 'Về trang chính',
  onRetry,
  retryLabel = 'Thử lại',
}: ErrorStateProps) {
  const preset = DEFAULTS[code];
  const Icon = code === 403 ? ShieldAlert : code === 404 ? FileQuestion : AlertTriangle;

  return (
    <div className="flex min-h-[70vh] w-full items-center justify-center bg-background px-4 py-12">
      <div className="flex w-full max-w-md flex-col items-center rounded-xl border border-border bg-card p-8 text-center shadow-sm">
        <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-accent text-primary">
          <Icon className="size-7" aria-hidden="true" />
        </div>
        <span className="mb-2 inline-flex items-center rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
          {preset.badge}
        </span>
        <h1 className="text-xl font-semibold text-foreground">{title ?? preset.title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {description ?? preset.description}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {onRetry && (
            <Button type="button" onClick={onRetry}>
              {retryLabel}
            </Button>
          )}
          <Button asChild variant={onRetry ? 'outline' : 'default'}>
            <Link href={homeHref}>
              <Home className="size-4" aria-hidden="true" />
              {homeLabel}
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            className="safeops-back-control"
            onClick={() => {
              if (typeof window !== 'undefined') window.history.back();
            }}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Quay lại
          </Button>
        </div>
      </div>
    </div>
  );
}

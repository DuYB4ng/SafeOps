'use client';

import { useAuth } from '@/hooks/useAuth';
import { useNotificationReports } from '@/hooks/useNotificationReports';

export function NotificationReportPreview({
  link,
  compact = false,
}: {
  link: string | null;
  compact?: boolean;
}) {
  const { user } = useAuth();
  const query = useNotificationReports(link, user?.role === 'REPORTER' ? user.id : undefined);
  if (!query.reportId) return null;
  return (
    <span
      className={
        compact
          ? 'grid min-w-0 gap-1 text-sm'
          : 'grid min-w-0 gap-1 rounded-md border border-border bg-background/50 px-3 py-2 text-sm'
      }
    >
      {query.isPending && (
        <span role="status" className="text-muted-foreground">
          Đang tải thông tin báo cáo…
        </span>
      )}
      {query.data?.map((report) => (
        <span key={report.id} className="grid gap-1">
          <strong className="line-clamp-2 break-words">{report.description.split('\n')[0]}</strong>
          {report.locationDescription && (
            <span className="break-words text-muted-foreground">{report.locationDescription}</span>
          )}
          <span className="break-all text-xs text-muted-foreground">Mã báo cáo: {report.id}</span>
        </span>
      ))}
      {query.data?.length === 0 && (
        <span className="text-muted-foreground">
          Không tìm thấy báo cáo tương ứng trong tài khoản.
        </span>
      )}
      {query.isError && (
        <span className="text-muted-foreground">
          Chưa tải được tên báo cáo. Bấm để xem chi tiết.
        </span>
      )}
    </span>
  );
}

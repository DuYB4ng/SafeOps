import { Suspense } from 'react';
import { RolePreviewBoundary } from '@/components/common/RolePreviewBoundary';
import { NotificationsScreen } from '@/features/notifications/components/NotificationsScreen';
import { OperatorPage } from '@/features/operator/components/OperatorPage';

export default function NotificationsPage() {
  return (
    <Suspense fallback={<p role="status">Đang tải…</p>}>
      <RolePreviewBoundary
        preview={<OperatorPage screen="notifications" />}
        fallback={<NotificationsScreen />}
      />
    </Suspense>
  );
}

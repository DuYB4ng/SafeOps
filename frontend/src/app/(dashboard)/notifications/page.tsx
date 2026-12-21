import { Suspense } from 'react';
import { RolePreviewBoundary } from '@/components/common/RolePreviewBoundary';
import { AppShellLoadingFallback } from '@/components/layout/AppShellLoadingFallback';
import { NotificationsScreen } from '@/features/notifications/components/NotificationsScreen';
import { OperatorPage } from '@/features/operator/components/OperatorPage';

export default function NotificationsPage() {
  return (
    <Suspense fallback={<AppShellLoadingFallback title="Thông báo" />}>
      <RolePreviewBoundary
        preview={<OperatorPage screen="notifications" />}
        fallback={<NotificationsScreen />}
      />
    </Suspense>
  );
}

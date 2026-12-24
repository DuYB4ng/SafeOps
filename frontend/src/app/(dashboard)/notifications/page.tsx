import { Suspense } from 'react';
import { RolePreviewBoundary } from '@/components/common/RolePreviewBoundary';
import { AppShellLoadingFallback } from '@/components/layout/AppShellLoadingFallback';
import { NotificationWorkspace } from './NotificationWorkspace';
import { OperatorPage } from '@/features/operator/components/OperatorPage';

export default function NotificationsPage() {
  return (
    <Suspense fallback={<AppShellLoadingFallback title="Thông báo" />}>
      <RolePreviewBoundary
        preview={<OperatorPage screen="notifications" />}
        fallback={<NotificationWorkspace />}
      />
    </Suspense>
  );
}

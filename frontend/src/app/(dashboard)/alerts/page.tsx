import { Suspense } from 'react';
import { RolePreviewBoundary } from '@/components/common/RolePreviewBoundary';
import { AppShellLoadingFallback } from '@/components/layout/AppShellLoadingFallback';
import { AlertQueueScreen } from '@/features/alerts/components/AlertQueueScreen';
import { OperatorPage } from '@/features/operator/components/OperatorPage';

export default function AlertsPage() {
  return (
    <Suspense fallback={<AppShellLoadingFallback title="Hàng đợi cảnh báo" />}>
      <RolePreviewBoundary
        preview={<OperatorPage screen="alerts" />}
        fallback={<AlertQueueScreen />}
      />
    </Suspense>
  );
}

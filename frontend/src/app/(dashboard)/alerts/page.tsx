import { Suspense } from 'react';
import { RolePreviewBoundary } from '@/components/common/RolePreviewBoundary';
import { AlertQueueScreen } from '@/features/alerts/components/AlertQueueScreen';
import { OperatorPage } from '@/features/operator/components/OperatorPage';

export default function AlertsPage() {
  return (
    <Suspense fallback={<p role="status">Đang tải…</p>}>
      <RolePreviewBoundary
        preview={<OperatorPage screen="alerts" />}
        fallback={<AlertQueueScreen />}
      />
    </Suspense>
  );
}

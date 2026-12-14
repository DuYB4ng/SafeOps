import { Suspense } from 'react';
import { RolePreviewBoundary } from '@/components/common/RolePreviewBoundary';
import { ManualAlertScreen } from '@/features/alerts/components/ManualAlertScreen';
import { OperatorPage } from '@/features/operator/components/OperatorPage';

export default function ManualAlertPage() {
  return (
    <Suspense fallback={<p role="status">Đang tải…</p>}>
      <RolePreviewBoundary
        preview={<OperatorPage screen="manual" />}
        fallback={<ManualAlertScreen />}
      />
    </Suspense>
  );
}

import { Suspense } from 'react';
import { RolePreviewBoundary } from '@/components/common/RolePreviewBoundary';
import { IncidentsListScreen } from '@/features/incidents/components/IncidentsListScreen';
import { OperatorPage } from '@/features/operator/components/OperatorPage';

export default function IncidentsPage() {
  return (
    <Suspense fallback={<p role="status">Đang tải…</p>}>
      <RolePreviewBoundary
        preview={<OperatorPage screen="incidents" />}
        fallback={<IncidentsListScreen />}
      />
    </Suspense>
  );
}

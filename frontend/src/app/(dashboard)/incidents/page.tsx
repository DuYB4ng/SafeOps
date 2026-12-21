import { Suspense } from 'react';
import { RolePreviewBoundary } from '@/components/common/RolePreviewBoundary';
import { AppShellLoadingFallback } from '@/components/layout/AppShellLoadingFallback';
import { IncidentsListScreen } from '@/features/incidents/components/IncidentsListScreen';
import { OperatorPage } from '@/features/operator/components/OperatorPage';

export default function IncidentsPage() {
  return (
    <Suspense fallback={<AppShellLoadingFallback title="Quản lý sự cố" />}>
      <RolePreviewBoundary
        preview={<OperatorPage screen="incidents" />}
        fallback={<IncidentsListScreen />}
      />
    </Suspense>
  );
}

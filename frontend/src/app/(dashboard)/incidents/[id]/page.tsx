import { Suspense } from 'react';
import { RolePreviewBoundary } from '@/components/common/RolePreviewBoundary';
import { IncidentDetailScreen } from '@/features/incidents/components/IncidentDetailScreen';
import { OperatorPage } from '@/features/operator/components/OperatorPage';

export default async function IncidentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  return (
    <Suspense fallback={<p role="status">Đang tải…</p>}>
      <RolePreviewBoundary
        preview={<OperatorPage screen="detail" incidentId={id} />}
        fallback={<IncidentDetailScreen id={id} />}
      />
    </Suspense>
  );
}

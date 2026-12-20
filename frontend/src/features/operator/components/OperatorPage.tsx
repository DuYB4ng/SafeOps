import { Suspense } from 'react';
import type { OperatorScreen } from '@/types/operator';
import { OperatorWorkspace } from './OperatorWorkspace';

export function OperatorPage({
  screen,
  incidentId,
}: {
  screen: OperatorScreen;
  incidentId?: string;
}) {
  return (
    <Suspense fallback={<p role="status">Đang tải không gian điều phối…</p>}>
      <OperatorWorkspace screen={screen} incidentId={incidentId} />
    </Suspense>
  );
}

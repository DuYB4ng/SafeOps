import { Suspense } from 'react';
import { RolePreviewBoundary } from '@/components/common/RolePreviewBoundary';
import { UnitsScreen } from '@/features/units/components/UnitsScreen';
import { OperatorPage } from '@/features/operator/components/OperatorPage';

export default function UnitsPage() {
  return (
    <Suspense fallback={<p role="status">Đang tải…</p>}>
      <RolePreviewBoundary preview={<OperatorPage screen="units" />} fallback={<UnitsScreen />} />
    </Suspense>
  );
}

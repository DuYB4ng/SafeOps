import { Suspense } from 'react';
import { RolePreviewBoundary } from '@/components/common/RolePreviewBoundary';
import { AppShellLoadingFallback } from '@/components/layout/AppShellLoadingFallback';
import { UnitsScreen } from '@/features/units/components/UnitsScreen';
import { OperatorPage } from '@/features/operator/components/OperatorPage';

export default function UnitsPage() {
  return (
    <Suspense fallback={<AppShellLoadingFallback title="Quản lý lực lượng" />}>
      <RolePreviewBoundary preview={<OperatorPage screen="units" />} fallback={<UnitsScreen />} />
    </Suspense>
  );
}

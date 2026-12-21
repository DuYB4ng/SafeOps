import type { Metadata } from 'next';
import { Suspense } from 'react';
import { OperatorMapScreen } from '@/features/map/components/OperatorMapScreen';
import { OperatorPage } from '@/features/operator/components/OperatorPage';
import { RolePreviewBoundary } from '@/components/common/RolePreviewBoundary';
import { AppShellLoadingFallback } from '@/components/layout/AppShellLoadingFallback';
import 'leaflet/dist/leaflet.css';
import '@/features/map/operator-map.css';

export const metadata: Metadata = { title: 'Bản đồ điều hành OPERATOR — SafeOps' };

export default function MapPage() {
  return (
    <Suspense fallback={<AppShellLoadingFallback title="Bản đồ trực tuyến" />}>
      <RolePreviewBoundary
        preview={<OperatorPage screen="map" />}
        fallback={<OperatorMapScreen />}
      />
    </Suspense>
  );
}

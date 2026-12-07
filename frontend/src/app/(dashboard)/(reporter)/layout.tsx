import { ReporterShell } from '@/features/reports/components/ReporterShell';
import { RouteGuard } from '@/components/common/RouteGuard';
import '@/features/reports/reporter.css';

export default function ReportsLayout({ children }: { children: React.ReactNode }) {
  return (
    <RouteGuard allowedRoles={['REPORTER']}>
      <ReporterShell>{children}</ReporterShell>
    </RouteGuard>
  );
}

'use client';

import { useAuth } from '@/hooks/useAuth';
import { ReporterShell } from '@/features/reports/components/ReporterShell';
import {
  NotificationsContent,
  NotificationsScreen,
} from '@/features/notifications/components/NotificationsScreen';
import '@/features/reports/reporter.css';

export function NotificationWorkspace() {
  const { user } = useAuth();
  if (user?.role !== 'REPORTER') return <NotificationsScreen />;
  return (
    <ReporterShell>
      <div className="w-full min-w-0 px-3 py-5 sm:px-6">
        <NotificationsContent />
      </div>
    </ReporterShell>
  );
}

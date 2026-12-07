import type { ReactNode } from 'react';
import { RouteGuard } from '@/components/common/RouteGuard';
import '@/features/statistics/dashboard.css';

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return <RouteGuard>{children}</RouteGuard>;
}

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { resolveNotificationReports } from '@/hooks/useNotificationReports';
import { getNotificationLink, getNotificationReportTargetId } from '@/lib/notification-link';
import type { LiveReport } from '@/types/reports';

export function useNotificationNavigation() {
  const { user } = useAuth();
  const router = useRouter();
  const client = useQueryClient();
  const [choices, setChoices] = useState<LiveReport[]>([]);
  const [pending, setPending] = useState(false);
  async function open(link: string | null): Promise<boolean> {
    if (!user || pending) return false;
    setPending(true);
    try {
      if (user.role === 'REPORTER' && getNotificationReportTargetId(link)) {
        const reports = await resolveNotificationReports(client, link, user.id);
        if (!reports.length) {
          toast.error('Không tìm thấy báo cáo tương ứng trong tài khoản của bạn.');
          return false;
        }
        if (reports.length === 1) router.push(`/${reports[0].id}`);
        else setChoices(reports);
        return true;
      }
      const target = getNotificationLink(link, user.role);
      if (!target) {
        toast.info('Thông báo này chưa có liên kết chi tiết khả dụng.');
        return false;
      }
      router.push(target);
      return true;
    } catch {
      toast.error('Không tải được báo cáo liên quan. Vui lòng thử lại.');
      return false;
    } finally {
      setPending(false);
    }
  }
  return {
    open,
    pending,
    choices,
    close: () => setChoices([]),
    select: (report: LiveReport) => {
      setChoices([]);
      router.push(`/${report.id}`);
    },
  };
}

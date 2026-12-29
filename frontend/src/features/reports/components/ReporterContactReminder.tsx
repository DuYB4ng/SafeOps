'use client';

import { useState } from 'react';
import { Phone } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAuth } from '@/hooks/useAuth';
import { authService } from '@/services/auth.service';
import { ReporterPersonalInfoCard } from './ReporterPersonalInfoCard';

export function ReporterContactReminder({ inline = false }: { inline?: boolean }) {
  const { user, promptForContact } = useAuth();
  const pathname = usePathname();
  const [requested, setRequested] = useState(false);
  if (!user || user.role !== 'REPORTER' || user.phone?.trim()) return null;
  if (!inline && (pathname === '/new' || pathname === '/profile' || !promptForContact)) return null;

  function defer() {
    setRequested(false);
    authService.session.dismissContactPrompt();
  }

  return (
    <>
      {inline && (
        <aside className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <Phone size={18} aria-hidden="true" />
          <div className="min-w-48 flex-1">
            <strong>Bạn chưa có số điện thoại liên hệ.</strong>
            <p>Bạn vẫn có thể gửi báo cáo ngay hoặc thêm số để điều phối viên gọi lại.</p>
          </div>
          <Button type="button" variant="outline" onClick={() => setRequested(true)}>
            Bổ sung ngay
          </Button>
        </aside>
      )}
      <Dialog
        open={!inline || requested}
        onOpenChange={(open) => {
          if (!open) defer();
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Hoàn thiện thông tin cá nhân</DialogTitle>
            <DialogDescription>
              Thêm số điện thoại để điều phối viên có thể liên hệ khi cần xác minh sự cố.
            </DialogDescription>
          </DialogHeader>
          <ReporterPersonalInfoCard key={user.id} user={user} onDefer={defer} />
        </DialogContent>
      </Dialog>
    </>
  );
}

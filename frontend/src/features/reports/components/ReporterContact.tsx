'use client';

import { useState } from 'react';
import { Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export function ReporterContact({ label = 'Liên hệ Ban Quản lý' }: { label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Phone size={13} />
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Liên hệ Ban Quản lý</DialogTitle>
            <DialogDescription>Thông tin trực ban của đơn vị chưa được cấu hình.</DialogDescription>
          </DialogHeader>
          <p className="text-sm leading-6 text-muted-foreground">
            Vui lòng sử dụng kênh liên hệ do Ban Quản lý cung cấp tại nơi bạn đang ở. Thông tin lực
            lượng trên báo cáo hiện là dữ liệu minh họa.
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}

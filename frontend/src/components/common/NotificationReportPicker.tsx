'use client';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { LiveReport } from '@/types/reports';

export function NotificationReportPicker({
  reports,
  onClose,
  onSelect,
}: {
  reports: LiveReport[];
  onClose: () => void;
  onSelect: (report: LiveReport) => void;
}) {
  return (
    <Dialog
      open={reports.length > 1}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Báo cáo liên quan</DialogTitle>
          <DialogDescription>
            Các báo cáo của bạn được liên kết với cùng sự cố này. Chọn báo cáo để xem chi tiết.
          </DialogDescription>
        </DialogHeader>
        {reports.map((report) => (
          <Button
            key={report.id}
            variant="outline"
            className="h-auto min-w-0 flex-col items-start whitespace-normal p-3 text-left"
            onClick={() => onSelect(report)}
          >
            <span className="break-words font-semibold">{report.description.split('\n')[0]}</span>
            <span className="break-all text-xs text-muted-foreground">{report.id}</span>
          </Button>
        ))}
      </DialogContent>
    </Dialog>
  );
}

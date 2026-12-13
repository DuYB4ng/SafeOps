'use client';

import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { closeIncidentSchema } from '../schemas';

type CloseIncidentDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  incidentCode: string;
  onConfirm: (resolutionNote: string) => Promise<void>;
};

function CloseIncidentBody({
  onConfirm,
  onOpenChange,
}: Omit<CloseIncidentDialogProps, 'open' | 'incidentCode'>) {
  const fieldId = useId();
  const [resolutionNote, setResolutionNote] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const parsed = closeIncidentSchema.safeParse({ resolutionNote });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Vui lòng nhập kết quả xử lý.');
      return;
    }

    setPending(true);
    setError('');
    try {
      await onConfirm(parsed.data.resolutionNote);
      onOpenChange(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Chưa thể đóng sự cố.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={fieldId}>Kết quả xử lý &amp; biên bản nghiệm thu (TR-IN-07) *</Label>
        <Textarea
          id={fieldId}
          rows={4}
          value={resolutionNote}
          disabled={pending}
          autoFocus
          onChange={(e) => {
            setResolutionNote(e.target.value);
            if (error) setError('');
          }}
          placeholder="Tóm tắt biện pháp khắc phục, hiện trạng khu vực sau xử lý..."
        />
        {error && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}
      </div>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => onOpenChange(false)}
        >
          Hủy
        </Button>
        <Button type="submit" disabled={pending || !resolutionNote.trim()}>
          {pending ? 'Đang đóng...' : 'Xác nhận đóng sự cố'}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function CloseIncidentDialog(props: CloseIncidentDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-[30rem]">
        <DialogHeader>
          <DialogTitle>Đóng hồ sơ sự cố · {props.incidentCode}</DialogTitle>
          <DialogDescription>
            Xác nhận nghiệm thu và khép lại vòng đời sự cố. Thông báo hoàn tất sẽ được gửi tới người
            báo cáo liên quan.
          </DialogDescription>
        </DialogHeader>
        {props.open && (
          <CloseIncidentBody onConfirm={props.onConfirm} onOpenChange={props.onOpenChange} />
        )}
      </DialogContent>
    </Dialog>
  );
}

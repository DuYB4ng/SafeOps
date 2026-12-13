'use client';

import { useId, useState } from 'react';
import { SeverityBadge } from '@/components/common/SeverityBadge';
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
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import type { IncidentPriority } from '@/types/enums';
import { changePrioritySchema, INCIDENT_PRIORITIES } from '../schemas';

type ChangePriorityDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  incidentCode: string;
  currentPriority: IncidentPriority;
  onConfirm: (params: { priority: IncidentPriority; reason: string }) => Promise<void>;
};

function ChangePriorityBody({
  currentPriority,
  onConfirm,
  onOpenChange,
}: Omit<ChangePriorityDialogProps, 'open' | 'incidentCode'>) {
  const formId = useId();
  const defaultNext = INCIDENT_PRIORITIES.find((p) => p !== currentPriority) ?? currentPriority;
  const [priority, setPriority] = useState<IncidentPriority>(defaultNext);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (priority === currentPriority) {
      setError('Vui lòng chọn mức ưu tiên mới khác với mức hiện tại.');
      return;
    }

    const parsed = changePrioritySchema.safeParse({ priority, reason });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Thông tin không hợp lệ.');
      return;
    }

    setPending(true);
    setError('');
    try {
      await onConfirm(parsed.data);
      onOpenChange(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Chưa thể thay đổi mức ưu tiên.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-col gap-2">
        <Label>Chọn mức độ ưu tiên mới *</Label>
        <RadioGroup
          disabled={pending}
          value={priority}
          onValueChange={(val) => {
            setPriority(val as IncidentPriority);
            if (error) setError('');
          }}
          aria-label="Mức ưu tiên mới"
          className="grid grid-cols-2 gap-2 sm:grid-cols-4"
        >
          {INCIDENT_PRIORITIES.map((item) => (
            <label key={item} className="relative cursor-pointer">
              <RadioGroupItem value={item} id={`${formId}-${item}`} className="peer sr-only" />
              <SeverityBadge
                priority={item}
                className="w-full peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-data-[state=checked]:outline-2 peer-data-[state=checked]:outline-offset-2 peer-data-[state=checked]:outline-primary"
              />
            </label>
          ))}
        </RadioGroup>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${formId}-reason`}>Lý do thay đổi mức ưu tiên (BR-12) *</Label>
        <Textarea
          id={`${formId}-reason`}
          rows={3}
          value={reason}
          disabled={pending}
          onChange={(e) => {
            setReason(e.target.value);
            if (error) setError('');
          }}
          placeholder="Nhập căn cứ nâng/hạ mức độ nghiêm trọng của sự cố..."
        />
      </div>

      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => onOpenChange(false)}
        >
          Hủy
        </Button>
        <Button type="submit" disabled={pending || priority === currentPriority || !reason.trim()}>
          {pending ? 'Đang cập nhật...' : 'Xác nhận đổi ưu tiên'}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function ChangePriorityDialog(props: ChangePriorityDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-[30rem]">
        <DialogHeader>
          <DialogTitle>Đổi mức ưu tiên · {props.incidentCode}</DialogTitle>
          <DialogDescription>
            Mọi thao tác thay đổi mức ưu tiên bắt buộc ghi rõ lý do vào nhật ký bất biến (BR-12).
          </DialogDescription>
        </DialogHeader>
        {props.open && (
          <ChangePriorityBody
            currentPriority={props.currentPriority}
            onConfirm={props.onConfirm}
            onOpenChange={props.onOpenChange}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

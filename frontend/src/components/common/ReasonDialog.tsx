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

type ReasonDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  label?: string;
  placeholder?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmVariant?: 'default' | 'destructive' | 'secondary';
  minLength?: number;
  onConfirm: (reason: string) => void | Promise<void>;
};

function ReasonForm({
  label = 'Lý do thực hiện (bắt buộc)',
  placeholder = 'Nhập lý do chi tiết...',
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy',
  confirmVariant = 'destructive',
  minLength = 3,
  onConfirm,
  onOpenChange,
}: Omit<ReasonDialogProps, 'open' | 'title' | 'description'>) {
  const fieldId = useId();
  const [reason, setReason] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const trimmed = reason.trim();
    if (trimmed.length < minLength) {
      setError(`Vui lòng nhập lý do ít nhất ${minLength} ký tự.`);
      return;
    }
    setPending(true);
    setError('');
    try {
      await onConfirm(trimmed);
      onOpenChange(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Chưa thể thực hiện yêu cầu.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor={fieldId}>{label}</Label>
        <Textarea
          id={fieldId}
          value={reason}
          onChange={(event) => {
            setReason(event.target.value);
            if (error) setError('');
          }}
          placeholder={placeholder}
          rows={4}
          disabled={pending}
          autoFocus
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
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
          {cancelLabel}
        </Button>
        <Button type="submit" variant={confirmVariant} disabled={pending || !reason.trim()}>
          {pending ? 'Đang xử lý...' : confirmLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}

/**
 * BR-02 & BR-12: Hộp thoại bắt buộc nhập lý do cho các hành động hủy, loại bỏ,
 * mở lại, đổi mức ưu tiên, thu hồi hoặc từ chối lệnh điều phối.
 */
export function ReasonDialog(props: ReasonDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-[30rem]">
        <DialogHeader>
          <DialogTitle>{props.title}</DialogTitle>
          {props.description && <DialogDescription>{props.description}</DialogDescription>}
        </DialogHeader>
        {props.open && <ReasonForm {...props} />}
      </DialogContent>
    </Dialog>
  );
}

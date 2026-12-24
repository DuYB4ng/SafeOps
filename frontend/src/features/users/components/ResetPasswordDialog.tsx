'use client';

import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { passwordApi } from '@/services/password.service';
import type { AdminUser } from '@/types/admin';

export function ResetPasswordDialog({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    if (password.length < 8 || new TextEncoder().encode(password).length > 72) {
      setError('Mật khẩu cần ít nhất 8 ký tự và không quá 72 byte UTF-8.');
      return;
    }
    if (password !== confirmation) {
      setError('Xác nhận mật khẩu chưa khớp.');
      return;
    }
    setPending(true);
    setError('');
    try {
      await passwordApi.adminReset(user.id, current, password);
      toast.success('Đã đặt lại mật khẩu và thu hồi các phiên của người dùng.');
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Chưa thể đặt lại mật khẩu.');
    } finally {
      setCurrent('');
      setPassword('');
      setConfirmation('');
      setPending(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent showCloseButton={!pending}>
        <DialogHeader>
          <DialogTitle>Đặt lại mật khẩu</DialogTitle>
          <DialogDescription>
            Tài khoản {user.fullName} ({user.email}) sẽ bị đăng xuất trên mọi thiết bị. Nhập mật
            khẩu của bạn để xác nhận.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="admin-current-password">Mật khẩu Admin hiện tại</Label>
            <Input
              id="admin-current-password"
              type="password"
              autoComplete="current-password"
              required
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              disabled={pending}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="admin-new-password">Mật khẩu mới của người dùng</Label>
            <Input
              id="admin-new-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={pending}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="admin-confirm-password">Xác nhận mật khẩu mới</Label>
            <Input
              id="admin-confirm-password"
              type="password"
              autoComplete="new-password"
              required
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              disabled={pending}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" disabled={pending} aria-busy={pending}>
              {pending ? 'Đang xử lý...' : 'Xác nhận đặt lại'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

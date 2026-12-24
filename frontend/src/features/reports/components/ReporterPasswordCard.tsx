'use client';

import { useRef, useState, type FormEvent } from 'react';
import { KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { PasswordInput } from '@/components/common/PasswordInput';
import { Label } from '@/components/ui/label';
import { passwordApi } from '@/services/password.service';

export function ReporterPasswordCard() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState('');
  const confirmationRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting.current) return;
    setError('');
    if (newPassword.length < 8 || new TextEncoder().encode(newPassword).length > 72) {
      setError('Mật khẩu cần ít nhất 8 ký tự và không quá 72 byte UTF-8.');
      passwordRef.current?.focus();
      return;
    }
    if (newPassword !== confirmation) {
      setError('Xác nhận mật khẩu chưa khớp.');
      confirmationRef.current?.focus();
      return;
    }
    submitting.current = true;
    setPending(true);
    try {
      await passwordApi.change(currentPassword, newPassword);
      // The profile's RouteGuard redirects after the real API clears the session.
      toast.success('Đã đổi mật khẩu. Vui lòng đăng nhập lại.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Chưa thể đổi mật khẩu. Vui lòng thử lại.');
    } finally {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmation('');
      setPending(false);
      submitting.current = false;
    }
  }

  return (
    <section className="profile-card" id="change-password" aria-labelledby="profile-password-title">
      <div className="profile-card-heading">
        <span className="profile-section-icon">
          <KeyRound size={18} aria-hidden="true" />
        </span>
        <div>
          <h2 id="profile-password-title">Đổi mật khẩu</h2>
          <p>Bảo vệ tài khoản của bạn.</p>
        </div>
      </div>
      <form onSubmit={submit} className="grid gap-4" aria-label="Đổi mật khẩu" aria-busy={pending}>
        <div className="profile-field">
          <Label htmlFor="profile-current-password">Mật khẩu hiện tại</Label>
          <PasswordInput
            id="profile-current-password"
            visibilityLabel="mật khẩu hiện tại"
            autoComplete="current-password"
            required
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            disabled={pending}
          />
        </div>
        <div className="profile-field">
          <Label htmlFor="profile-new-password">Mật khẩu mới</Label>
          <PasswordInput
            id="profile-new-password"
            ref={passwordRef}
            visibilityLabel="mật khẩu mới"
            autoComplete="new-password"
            required
            minLength={8}
            aria-describedby="profile-password-hint"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            disabled={pending}
          />
          <small id="profile-password-hint">Ít nhất 8 ký tự, tối đa 72 byte UTF-8.</small>
        </div>
        <div className="profile-field">
          <Label htmlFor="profile-confirm-password">Xác nhận mật khẩu mới</Label>
          <PasswordInput
            id="profile-confirm-password"
            ref={confirmationRef}
            visibilityLabel="xác nhận mật khẩu mới"
            autoComplete="new-password"
            required
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            disabled={pending}
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <p className="text-xs leading-5 text-muted-foreground">
          Sau khi đổi mật khẩu, bạn sẽ được đăng xuất trên mọi thiết bị và cần đăng nhập lại.
        </p>
        <Button type="submit" disabled={pending} className="w-full">
          <KeyRound className="size-4" aria-hidden="true" />
          {pending ? 'Đang đổi mật khẩu...' : 'Đổi mật khẩu'}
        </Button>
      </form>
    </section>
  );
}

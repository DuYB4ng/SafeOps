'use client';

import { PhoneInput } from '@/components/common/PhoneInput';
import { PHONE_ERROR, PHONE_REGEX } from '@/lib/phone';

import { useRef, useState, type FormEvent } from 'react';
import { Pencil, ShieldCheck, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { AuthUser } from '@/types/auth';
import { useUpdateReporterProfile } from '../hooks/useReporterProfile';

export function ReporterPersonalInfoCard({
  user,
  onDefer,
}: {
  user: AuthUser;
  onDefer?: () => void;
}) {
  const [editing, setEditing] = useState(Boolean(onDefer));
  const [name, setName] = useState(user.fullName);
  const [phone, setPhone] = useState(user.phone ?? '');
  const [error, setError] = useState('');
  const [invalidField, setInvalidField] = useState<'name' | 'phone' | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const submitting = useRef(false);
  const update = useUpdateReporterProfile();
  const changed = name.trim() !== user.fullName || phone.trim() !== (user.phone ?? '');

  function startEditing() {
    setName(user.fullName);
    setPhone(user.phone ?? '');
    setError('');
    setInvalidField(null);
    setEditing(true);
    requestAnimationFrame(() => nameRef.current?.focus());
  }

  function cancel() {
    setName(user.fullName);
    setPhone(user.phone ?? '');
    setError('');
    setInvalidField(null);
    setEditing(false);
    requestAnimationFrame(() => editRef.current?.focus());
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || !editing) return;
    setError('');
    setInvalidField(null);
    const fullName = name.trim();
    const contact = phone.trim();
    if (!fullName || fullName.length > 255) {
      setError('Họ và tên cần từ 1 đến 255 ký tự.');
      setInvalidField('name');
      nameRef.current?.focus();
      return;
    }
    if (onDefer && !contact) {
      setError('Nhập số điện thoại hoặc chọn Để sau.');
      setInvalidField('phone');
      phoneRef.current?.focus();
      return;
    }
    if (contact && !PHONE_REGEX.test(contact)) {
      setError(PHONE_ERROR);
      setInvalidField('phone');
      phoneRef.current?.focus();
      return;
    }
    if (!changed) return;
    submitting.current = true;
    try {
      await update.mutateAsync({ fullName, phone: contact || null });
      setEditing(false);
      toast.success('Đã cập nhật thông tin cá nhân.');
      requestAnimationFrame(() => editRef.current?.focus());
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Chưa thể lưu thông tin. Vui lòng thử lại.',
      );
    } finally {
      submitting.current = false;
    }
  }

  return (
    <section
      className={onDefer ? 'space-y-4' : 'profile-card'}
      id="personal-info"
      aria-labelledby={onDefer ? undefined : 'profile-personal-title'}
    >
      {!onDefer && (
        <div className="profile-card-heading flex-wrap">
          <span className="profile-section-icon">
            <UserRound size={18} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="profile-personal-title">Thông tin cá nhân</h2>
            <p>
              {user.phone?.trim()
                ? 'Thông tin liên hệ trên tài khoản của bạn.'
                : 'Bạn chưa cập nhật số điện thoại liên hệ.'}
            </p>
          </div>
          {!editing && (
            <Button
              ref={editRef}
              type="button"
              variant="outline"
              className="ml-auto max-sm:w-full"
              onClick={startEditing}
            >
              <Pencil aria-hidden="true" /> Chỉnh sửa thông tin
            </Button>
          )}
        </div>
      )}
      <form
        onSubmit={submit}
        aria-label="Thông tin cá nhân"
        aria-busy={update.isPending}
        noValidate
      >
        <div
          className={
            onDefer
              ? 'grid gap-4 [&>div]:grid [&>div]:gap-2 [&_small]:text-muted-foreground'
              : 'profile-fields'
          }
        >
          <div className="profile-field profile-full">
            <Label htmlFor="profile-name">Họ và tên</Label>
            <Input
              id="profile-name"
              ref={nameRef}
              value={editing ? name : user.fullName}
              onChange={(event) => setName(event.target.value)}
              readOnly={!editing}
              disabled={update.isPending}
              autoComplete="name"
              required
              maxLength={255}
              aria-invalid={invalidField === 'name'}
              aria-describedby={invalidField === 'name' ? 'profile-contact-error' : undefined}
            />
          </div>
          <div className="profile-field profile-full">
            <Label htmlFor="profile-email">Email tài khoản</Label>
            <Input
              id="profile-email"
              type="email"
              value={user.email}
              readOnly
              aria-describedby="profile-email-note"
            />
            <small id="profile-email-note">
              Email dùng để đăng nhập và không thể chỉnh sửa tại đây.
            </small>
          </div>
          <div className="profile-field profile-full">
            <Label htmlFor="profile-phone">Số điện thoại liên hệ</Label>
            <PhoneInput
              key={editing ? 'edit' : 'view'}
              id="profile-phone"
              ref={phoneRef}
              required={Boolean(onDefer)}
              value={editing ? phone : (user.phone ?? '')}
              onValueChange={(next) => {
                setPhone(next);
                if (invalidField === 'phone') {
                  setInvalidField(null);
                  setError('');
                }
              }}
              placeholder="Chưa cập nhật số điện thoại"
              readOnly={!editing}
              disabled={update.isPending}
              autoComplete="tel"
              aria-invalid={invalidField === 'phone'}
              aria-describedby={invalidField === 'phone' ? 'profile-contact-error' : undefined}
            />
          </div>
        </div>
        {editing && (
          <>
            {error && (
              <p id="profile-contact-error" role="alert" className="mt-4 text-sm text-destructive">
                {error}
              </p>
            )}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={onDefer ?? cancel}
                disabled={update.isPending}
              >
                {onDefer ? 'Để sau' : 'Hủy'}
              </Button>
              <Button type="submit" disabled={update.isPending || !changed}>
                {update.isPending ? 'Đang lưu...' : onDefer ? 'Lưu thông tin' : 'Lưu thay đổi'}
              </Button>
            </div>
          </>
        )}
      </form>
      <p
        className={
          onDefer ? 'flex items-start gap-2 text-xs text-muted-foreground' : 'profile-inline-note'
        }
      >
        <ShieldCheck size={14} aria-hidden="true" /> Chỉ bạn và người có quyền truy cập được xem
        thông tin liên hệ này.
      </p>
    </section>
  );
}

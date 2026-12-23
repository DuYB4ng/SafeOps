'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/common/PasswordInput';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/useAuth';
import { passwordApi } from '@/services/password.service';

export function PasswordForm({ mode }: { mode: 'forgot' | 'reset' | 'change' }) {
  const router = useRouter();
  const { status } = useAuth();
  const [email, setEmail] = useState('');
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const token = useRef('');
  const [validToken, setValidToken] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (mode !== 'reset') return;
    // Fragment never reaches Next/backend logs or Referer. Clear immediately;
    // keep only in memory (including across StrictMode's second effect run).
    const consumeFragment = () => {
      if (window.location.hash) {
        token.current = new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';
        window.history.replaceState(window.history.state, '', window.location.pathname);
        setDone(false);
        setError('');
      }
      setValidToken(/^[a-f0-9]{64}$/.test(token.current));
    };
    consumeFragment();
    window.addEventListener('hashchange', consumeFragment);
    return () => window.removeEventListener('hashchange', consumeFragment);
  }, [mode]);

  const title =
    mode === 'forgot' ? 'Quên mật khẩu' : mode === 'reset' ? 'Đặt lại mật khẩu' : 'Đổi mật khẩu';
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setError('');
    if (mode !== 'forgot') {
      if (password.length < 8 || new TextEncoder().encode(password).length > 72) {
        setError('Mật khẩu cần ít nhất 8 ký tự và không quá 72 byte UTF-8.');
        return;
      }
      if (password !== confirmation) {
        setError('Xác nhận mật khẩu chưa khớp.');
        return;
      }
    }
    setPending(true);
    try {
      if (mode === 'forgot') await passwordApi.forgot(email.trim());
      else if (mode === 'reset') await passwordApi.reset(token.current, password);
      else await passwordApi.change(current, password);
      token.current = '';
      if (mode === 'change') {
        toast.success('Đã đổi mật khẩu. Vui lòng đăng nhập lại.');
        router.replace('/login');
      } else setDone(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Chưa thể xử lý yêu cầu.');
    } finally {
      setCurrent('');
      setPassword('');
      setConfirmation('');
      setPending(false);
    }
  }

  return (
    <section className="w-full rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-sm sm:p-8">
      <h2 className="text-2xl font-semibold">{title}</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {mode === 'forgot'
          ? 'Nhập email tài khoản để yêu cầu liên kết khôi phục có hiệu lực 15 phút.'
          : 'Sau khi thay đổi, bạn cần đăng nhập lại trên mọi thiết bị.'}
      </p>
      {done ? (
        <div role="status" className="mt-6 space-y-4">
          <p>
            {mode === 'forgot'
              ? 'Nếu email khớp tài khoản đang hoạt động, hệ thống sẽ gửi liên kết khôi phục. Kiểm tra cả thư rác; có thể yêu cầu lại sau một phút.'
              : 'Mật khẩu đã được cập nhật. Vui lòng đăng nhập lại.'}
          </p>
          <Link href="/login" className="text-primary underline">
            Về đăng nhập
          </Link>
        </div>
      ) : mode === 'change' && status !== 'authenticated' ? (
        <div className="mt-6" role="status">
          {status === 'loading' ? (
            'Đang kiểm tra phiên...'
          ) : (
            <Link href="/login?next=%2Fchange-password">Đăng nhập để đổi mật khẩu</Link>
          )}
        </div>
      ) : mode === 'reset' && !validToken ? (
        <div className="mt-6 space-y-3" role="alert">
          <p>
            Liên kết khôi phục không hợp lệ. Nếu đã tải lại trang, vui lòng mở lại liên kết trong
            email.
          </p>
          <Link href="/forgot-password" className="text-primary underline">
            Yêu cầu liên kết mới
          </Link>
        </div>
      ) : (
        <form className="mt-6 space-y-4" onSubmit={submit}>
          {mode === 'forgot' ? (
            <div className="space-y-2">
              <Label htmlFor="recovery-email">Email tài khoản</Label>
              <Input
                id="recovery-email"
                type="email"
                autoComplete="email"
                required
                maxLength={255}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={pending}
              />
            </div>
          ) : (
            <>
              {mode === 'change' && (
                <div className="space-y-2">
                  <Label htmlFor="current-password">Mật khẩu hiện tại</Label>
                  <PasswordInput
                    id="current-password"
                    visibilityLabel="mật khẩu hiện tại"
                    autoComplete="current-password"
                    required
                    value={current}
                    onChange={(e) => setCurrent(e.target.value)}
                    disabled={pending}
                  />
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="new-password">Mật khẩu mới</Label>
                <PasswordInput
                  id="new-password"
                  visibilityLabel="mật khẩu mới"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={pending}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm-password">Xác nhận mật khẩu mới</Label>
                <PasswordInput
                  id="confirm-password"
                  visibilityLabel="xác nhận mật khẩu mới"
                  autoComplete="new-password"
                  required
                  value={confirmation}
                  onChange={(e) => setConfirmation(e.target.value)}
                  disabled={pending}
                />
              </div>
            </>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={pending} aria-busy={pending}>
            {pending
              ? 'Đang xử lý...'
              : mode === 'forgot'
                ? 'Gửi liên kết khôi phục'
                : 'Lưu mật khẩu mới'}
          </Button>
          <Link href="/" className="block text-center text-sm text-primary underline">
            Về trang chủ
          </Link>
        </form>
      )}
    </section>
  );
}

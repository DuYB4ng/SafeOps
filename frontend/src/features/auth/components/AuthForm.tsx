'use client';

import { PhoneInput } from '@/components/common/PhoneInput';

import { useRef, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  CircleAlert,
  CircleHelp,
  LogIn,
  Mail,
  Phone,
  ShieldCheck,
  UserRound,
  UserRoundPlus,
} from 'lucide-react';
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
import { PasswordField } from './PasswordField';
import type { AuthMode } from '@/types/auth';
import { useAuthForm } from '../hooks/useAuthForm';
import { useAuth } from '@/hooks/useAuth';
import { GoogleSignIn } from './GoogleSignIn';

type InfoTopic = 'terms' | 'privacy';
const infoContent: Record<InfoTopic, { title: string; description: string; content: string }> = {
  terms: {
    title: 'Điều khoản sử dụng',
    description:
      'Nội dung điều khoản chính thức sẽ được đơn vị vận hành cung cấp trước khi mở đăng ký.',
    content:
      'Tài khoản tự đăng ký dành cho người báo cáo. Vui lòng liên hệ đơn vị vận hành để biết điều khoản áp dụng; hệ thống chưa lưu phiên bản điều khoản đã chấp thuận.',
  },
  privacy: {
    title: 'Chính sách bảo mật',
    description:
      'Chính sách bảo mật chính thức sẽ được đơn vị vận hành cung cấp trước khi mở đăng ký.',
    content:
      'Đăng ký và đăng nhập gửi thông tin đến máy chủ xác thực. Mật khẩu không được lưu vào bộ nhớ trình duyệt. Phiên làm việc được duy trì bằng cookie bảo mật và token trong bộ nhớ tab.',
  },
};

export function AuthForm({ mode }: { mode: AuthMode }) {
  const auth = useAuth();
  const register = mode === 'register';
  const { formRef, values, errors, result, succeeded, pending, updateValue, handleSubmit } =
    useAuthForm(mode);
  const infoTrigger = useRef<HTMLButtonElement | null>(null);
  const [topic, setTopic] = useState<InfoTopic | null>(null);

  function openInfo(nextTopic: InfoTopic, trigger: HTMLButtonElement) {
    infoTrigger.current = trigger;
    setTopic(nextTopic);
  }

  return (
    <section className="auth-card" data-mode={mode} aria-labelledby="auth-card-title">
      <nav className="auth-switcher" aria-label="Đăng nhập hoặc đăng ký">
        <Link href="/login" aria-current={!register ? 'page' : undefined}>
          <LogIn size={15} />
          Đăng nhập
        </Link>
        <Link href="/register" aria-current={register ? 'page' : undefined}>
          <UserRoundPlus size={15} />
          Đăng ký
        </Link>
      </nav>
      <div className="auth-card-heading">
        <span className="auth-card-shield">
          <ShieldCheck size={23} />
        </span>
        <h2 id="auth-card-title">{register ? 'Tạo tài khoản SafeOps' : 'Chào mừng trở lại'}</h2>
        <p>
          {register
            ? 'Bắt đầu kết nối và báo cáo sự cố, cùng xây dựng một môi trường an toàn hơn.'
            : 'Đăng nhập để tiếp tục theo dõi và phối hợp xử lý sự cố cùng đội ngũ của bạn.'}
        </p>
      </div>
      {!register && auth.status === 'error' && (
        <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
          <p>Chưa thể kiểm tra phiên đăng nhập.</p>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              void auth.retry();
            }}
          >
            Thử lại kiểm tra phiên
          </Button>
        </div>
      )}
      <GoogleSignIn disabled={pending} />
      <div className="auth-divider">
        <span>hoặc sử dụng email</span>
      </div>
      <form ref={formRef} className="auth-fields" noValidate onSubmit={handleSubmit}>
        {register && (
          <div className="auth-field">
            <Label htmlFor="auth-full-name">Họ và tên</Label>
            <div className="auth-input-wrap">
              <UserRound size={15} aria-hidden="true" />
              <Input
                id="auth-full-name"
                name="fullName"
                autoComplete="name"
                required
                value={values.fullName}
                onChange={(event) => updateValue('fullName', event.target.value)}
                placeholder="Nguyễn Văn An"
                aria-invalid={Boolean(errors.fullName)}
                aria-describedby={errors.fullName ? 'full-name-error' : undefined}
              />
            </div>
            {errors.fullName && (
              <p id="full-name-error" className="auth-field-error">
                {errors.fullName}
              </p>
            )}
          </div>
        )}
        <div className="auth-field">
          <Label htmlFor="auth-email">Địa chỉ email</Label>
          <div className="auth-input-wrap">
            <Mail size={15} aria-hidden="true" />
            <Input
              id="auth-email"
              name="email"
              type="email"
              autoComplete={register ? 'email' : 'username'}
              autoCapitalize="none"
              spellCheck={false}
              required
              value={values.email}
              onChange={(event) => updateValue('email', event.target.value)}
              placeholder="an.nguyen@safeops.vn"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'email-error' : undefined}
            />
          </div>
          {errors.email && (
            <p id="email-error" className="auth-field-error">
              {errors.email}
            </p>
          )}
        </div>
        {register && (
          <div className="auth-field">
            <Label htmlFor="auth-phone">
              Số điện thoại <span className="auth-optional"></span>
            </Label>
            <div className="auth-input-wrap">
              <Phone size={15} aria-hidden="true" />
              <PhoneInput
                id="auth-phone"
                name="phone"
                autoComplete="tel"
                value={values.phone}
                onValueChange={(next) => updateValue('phone', next)}
                placeholder="0912345678"
                aria-invalid={Boolean(errors.phone)}
                aria-describedby={errors.phone ? 'phone-error' : undefined}
              />
            </div>
            {errors.phone && (
              <p id="phone-error" className="auth-field-error">
                {errors.phone}
              </p>
            )}
          </div>
        )}
        <PasswordField
          register={register}
          value={values.password}
          onChange={(value) => updateValue('password', value)}
          error={errors.password}
        />
        {register ? (
          <div className="auth-agreement">
            <div>
              <input
                id="auth-terms"
                name="terms"
                type="checkbox"
                checked={values.terms}
                onChange={(event) => updateValue('terms', event.target.checked)}
                required
                aria-invalid={Boolean(errors.terms)}
                aria-describedby={errors.terms ? 'terms-error' : undefined}
              />
              <label htmlFor="auth-terms">
                Tôi đồng ý với{' '}
                <button type="button" onClick={(event) => openInfo('terms', event.currentTarget)}>
                  Điều khoản sử dụng
                </button>{' '}
                và{' '}
                <button type="button" onClick={(event) => openInfo('privacy', event.currentTarget)}>
                  Chính sách bảo mật
                </button>{' '}
                của SafeOps.
              </label>
            </div>
            {errors.terms && (
              <p id="terms-error" className="auth-field-error">
                {errors.terms}
              </p>
            )}
          </div>
        ) : (
          <div className="auth-login-options">
            <span>
              <ShieldCheck size={13} />
              Tài khoản được phân quyền
            </span>
            <Link href="/forgot-password">Quên mật khẩu?</Link>
          </div>
        )}
        <Button type="submit" className="auth-submit" disabled={pending} aria-busy={pending}>
          {register ? <UserRoundPlus size={16} /> : <LogIn size={16} />}
          {pending
            ? register
              ? 'Đang tạo tài khoản...'
              : 'Đang đăng nhập...'
            : register
              ? 'Tạo tài khoản'
              : 'Đăng nhập'}
        </Button>
        {result && (
          <p className="auth-result" role="status">
            {succeeded ? <Check size={15} /> : <CircleAlert size={15} />}
            {result}
          </p>
        )}
      </form>
      <p className="auth-bottom-note">
        {register ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}{' '}
        <Link href={register ? '/login' : '/register'}>
          {register ? 'Đăng nhập ngay' : 'Đăng ký ngay'}
        </Link>
      </p>
      <p className="auth-form-note">
        <CircleHelp size={12} />
        {register
          ? 'Tài khoản đăng ký mới dành cho người báo cáo.'
          : 'Sử dụng tài khoản do đơn vị cấp hoặc tài khoản người báo cáo.'}
      </p>
      <Dialog
        open={topic !== null}
        onOpenChange={(open) => {
          if (!open) setTopic(null);
        }}
      >
        <DialogContent
          onCloseAutoFocus={(event) => {
            if (infoTrigger.current?.isConnected) {
              event.preventDefault();
              infoTrigger.current.focus();
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>{topic && infoContent[topic].title}</DialogTitle>
            <DialogDescription>{topic && infoContent[topic].description}</DialogDescription>
          </DialogHeader>
          <p className="text-sm leading-6 text-muted-foreground">
            {topic && infoContent[topic].content}
          </p>
        </DialogContent>
      </Dialog>
    </section>
  );
}

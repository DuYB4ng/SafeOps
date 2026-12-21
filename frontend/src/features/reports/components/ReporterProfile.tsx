'use client';

import Link from 'next/link';
import { ArrowLeft, ArrowUpRight, Bell, ClipboardList, ShieldCheck, UserRound } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RouteGuard } from '@/components/common/RouteGuard';
import { ErrorState } from '@/components/common/ErrorState';
import { useReporterProfile } from '../hooks/useReporterProfile';

export function ReporterProfile() {
  return (
    <RouteGuard allowedRoles={['REPORTER']}>
      <ProfileContent />
    </RouteGuard>
  );
}

function ProfileContent() {
  const profile = useReporterProfile();
  if (profile.isPending)
    return (
      <div className="reporter-profile" role="status">
        Đang tải thông tin tài khoản...
      </div>
    );
  if (profile.isError)
    return (
      <ErrorState
        code={500}
        title="Không thể tải hồ sơ"
        description={profile.error.message}
        onRetry={() => {
          void profile.refetch();
        }}
      />
    );
  const user = profile.data;
  const initials = user.fullName
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
  return (
    <div className="reporter-profile">
      <nav className="reporter-breadcrumb" aria-label="Đường dẫn">
        <Link href="/" className="safeops-back-control">
          <ArrowLeft aria-hidden="true" /> Báo cáo của tôi
        </Link>
        <span>/ Cá nhân & tài khoản</span>
      </nav>
      <div className="profile-page-heading">
        <div>
          <h1>Cá nhân & tài khoản</h1>
          <p>Thông tin tài khoản của bạn.</p>
        </div>
      </div>
      <section className="profile-card profile-identity">
        <div className="profile-avatar" aria-hidden="true">
          {initials || <UserRound size={28} />}
        </div>
        <div className="min-w-0">
          <h2 className="break-words">{user.fullName}</h2>
          <p className="break-all">{user.email}</p>
          <div className="profile-account-row">
            <span>Người báo cáo · REPORTER</span>
            {typeof user.isActive === 'boolean' && (
              <span>{user.isActive ? 'Đang hoạt động' : 'Đã vô hiệu hóa'}</span>
            )}
          </div>
        </div>
      </section>
      <div className="profile-columns">
        <section className="profile-card" id="personal-info">
          <div className="profile-card-heading">
            <span className="profile-section-icon">
              <UserRound size={18} />
            </span>
            <div>
              <h2>Thông tin cá nhân</h2>
              <p>Thông tin liên hệ trên tài khoản của bạn.</p>
            </div>
          </div>
          <div className="profile-fields">
            <div className="profile-field profile-full">
              <Label htmlFor="profile-name">Họ và tên</Label>
              <Input id="profile-name" value={user.fullName} readOnly autoComplete="name" />
            </div>
            <div className="profile-field profile-full">
              <Label htmlFor="profile-email">Email tài khoản</Label>
              <Input id="profile-email" type="email" value={user.email} readOnly />
            </div>
            <div className="profile-field profile-full">
              <Label htmlFor="profile-phone">Số điện thoại liên hệ</Label>
              <Input
                id="profile-phone"
                type="tel"
                value={user.phone ?? ''}
                placeholder="Chưa cập nhật số điện thoại"
                readOnly
                autoComplete="tel"
              />
            </div>
          </div>
          <p className="profile-inline-note">
            <ShieldCheck size={14} /> Chỉ bạn và người có quyền truy cập được xem thông tin liên hệ
            này.
          </p>
        </section>
        <section className="profile-card self-start">
          <div className="profile-card-heading">
            <span className="profile-section-icon">
              <ClipboardList size={18} />
            </span>
            <div>
              <h2>Truy cập nhanh</h2>
              <p>Theo dõi các phản ánh của bạn.</p>
            </div>
          </div>
          <div className="grid gap-3">
            <Link
              href="/"
              className="flex min-h-12 items-center gap-3 rounded-lg border p-3 text-sm font-medium text-primary hover:bg-accent"
            >
              <ClipboardList className="size-5 shrink-0" aria-hidden="true" /> Báo cáo của tôi{' '}
              <ArrowUpRight className="ml-auto size-4 shrink-0" aria-hidden="true" />
            </Link>
            <Link
              href="/notifications"
              className="flex min-h-12 items-center gap-3 rounded-lg border p-3 text-sm font-medium text-primary hover:bg-accent"
            >
              <Bell className="size-5 shrink-0" aria-hidden="true" /> Thông báo{' '}
              <ArrowUpRight className="ml-auto size-4 shrink-0" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}

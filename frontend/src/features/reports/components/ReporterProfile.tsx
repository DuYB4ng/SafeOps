'use client';

import Link from 'next/link';
import { ArrowLeft, UserRound } from 'lucide-react';
import { RouteGuard } from '@/components/common/RouteGuard';
import { ErrorState } from '@/components/common/ErrorState';
import { useReporterProfile } from '../hooks/useReporterProfile';
import { ReporterPasswordCard } from './ReporterPasswordCard';
import { ReporterPersonalInfoCard } from './ReporterPersonalInfoCard';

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
        <ReporterPersonalInfoCard key={user.id} user={user} />
        <ReporterPasswordCard />
      </div>
    </div>
  );
}

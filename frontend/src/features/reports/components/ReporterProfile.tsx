'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowUpRight,
  Bell,
  Building2,
  Camera,
  Check,
  ChevronRight,
  ClipboardList,
  House,
  Info,
  KeyRound,
  LockKeyhole,
  LogOut,
  Mail,
  MapPin,
  Save,
  ShieldCheck,
  UserRound,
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
import { useAuth } from '@/hooks/useAuth';
import type { AuthUser } from '@/types/auth';
import { RouteGuard } from '@/components/common/RouteGuard';
import { ErrorState } from '@/components/common/ErrorState';
import { useReporterProfile } from '../hooks/useReporterProfile';
import { reporterReports } from '../fixtures';

const initialResidence = { building: '', floor: '', room: '' };
const notificationOptions = [
  {
    id: 'received',
    title: 'Tiếp nhận & xác minh',
    description: 'Khi Ban Quản lý tiếp nhận phản ánh của bạn.',
  },
  {
    id: 'information',
    title: 'Yêu cầu bổ sung thông tin',
    description: 'Khi cần thêm mô tả hoặc hình ảnh minh chứng.',
  },
  { id: 'resolved', title: 'Hoàn tất xử lý', description: 'Khi có kết quả xử lý báo cáo của bạn.' },
] as const;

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
  return (
    <ProfileForm
      key={JSON.stringify([user.id, user.fullName, user.email, user.phone, user.isActive])}
      user={user}
    />
  );
}

function ProfileForm({ user }: { user: AuthUser }) {
  const { logout, status } = useAuth();
  const router = useRouter();
  const initial = {
    fullName: user.fullName,
    email: user.email,
    phone: user.phone ?? '',
    ...initialResidence,
  };
  const [values, setValues] = useState(initial);
  const [notifications, setNotifications] = useState({
    received: true,
    information: true,
    resolved: true,
  });
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [dialog, setDialog] = useState<'password' | 'logout' | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const initials =
    values.fullName
      .trim()
      .split(/\s+/)
      .slice(-2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || 'NA';
  const stats = [
    { label: 'Báo cáo đã gửi', value: reporterReports.length, tone: 'all' },
    {
      label: 'Chờ xác minh',
      value: reporterReports.filter((report) => ['NEW', 'CONFIRMED'].includes(report.status))
        .length,
      tone: 'pending',
    },
    {
      label: 'Đang xử lý',
      value: reporterReports.filter((report) =>
        ['DISPATCHED', 'IN_PROGRESS'].includes(report.status),
      ).length,
      tone: 'processing',
    },
    {
      label: 'Đã giải quyết',
      value: reporterReports.filter((report) => ['RESOLVED', 'CLOSED'].includes(report.status))
        .length,
      tone: 'resolved',
    },
  ];

  function reset() {
    setValues(initial);
    setNotifications({ received: true, information: true, resolved: true });
    setError('');
    setSaved(false);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSaved(true);
  }

  return (
    <div className="reporter-profile">
      <nav className="reporter-breadcrumb" aria-label="Đường dẫn">
        <Link href="/">
          <House size={13} />
          Trang chủ cư dân
        </Link>
        <ChevronRight size={12} />
        <span>Cá nhân & tài khoản</span>
      </nav>
      <div className="profile-page-heading">
        <div>
          <span className="profile-eyebrow">KHÔNG GIAN CÁ NHÂN</span>
          <h1>Cá nhân & tài khoản</h1>
          <p>Thông tin của bạn, kết nối an toàn hơn.</p>
        </div>
        <Link href="/" className="profile-back">
          <ArrowLeft size={14} />
          Về báo cáo của tôi
        </Link>
      </div>

      <section className="profile-identity" aria-label="Tổng quan hồ sơ">
        <div className="profile-avatar" aria-label={`Ảnh đại diện bằng chữ ${initials}`}>
          {initials}
          <span>
            <UserRound size={16} />
          </span>
        </div>
        <div className="profile-identity-copy">
          <span className="profile-role">
            <ShieldCheck size={12} />
            {user?.role ?? 'REPORTER'}
          </span>
          <h2>{values.fullName || 'Họ tên của bạn'}</h2>
          <p>
            <MapPin size={14} />
            {values.building || 'Chưa có thông tin cư dân'}
            {values.room ? ` · Căn hộ ${values.room}` : ''}
          </p>
        </div>
        <div className="profile-identity-note">
          <ShieldCheck size={25} />
          <div>
            <strong>Cùng giữ gìn cộng đồng an toàn</strong>
            <p>Mỗi phản ánh của bạn đều có ý nghĩa.</p>
          </div>
        </div>
      </section>

      <div className="profile-preview-note">
        <Info size={16} />
        <p>
          <strong>Thông tin tài khoản từ máy chủ.</strong> Họ tên, email, số điện thoại và vai trò
          chỉ được xem trên trang này. Thông tin cư dân, thống kê và tùy chọn thông báo chưa được
          kết nối.
        </p>
      </div>

      <form onSubmit={submit} noValidate onChange={() => setSaved(false)}>
        <div className="profile-columns">
          <div className="profile-stack">
            <section className="profile-card" id="personal-info">
              <div className="profile-card-heading">
                <span className="profile-section-icon">
                  <UserRound size={18} />
                </span>
                <div>
                  <h2>Thông tin cá nhân</h2>
                  <p>Giúp Ban Quản lý liên hệ đúng người khi cần.</p>
                </div>
                <span className="profile-section-number">01</span>
              </div>
              <div className="profile-fields">
                <div className="profile-field profile-full">
                  <Label htmlFor="profile-name">
                    Họ và tên <LockKeyhole size={12} />
                  </Label>
                  <Input
                    id="profile-name"
                    autoComplete="name"
                    maxLength={100}
                    value={values.fullName}
                    readOnly
                  />
                </div>
                <div className="profile-field">
                  <Label htmlFor="profile-email">
                    Email tài khoản <LockKeyhole size={12} />
                  </Label>
                  <div className="profile-input-icon">
                    <Mail size={15} />
                    <Input id="profile-email" type="email" value={values.email} readOnly />
                  </div>
                  <small>Email dùng để đăng nhập, chỉ hiển thị trên trang này.</small>
                </div>
                <div className="profile-field">
                  <Label htmlFor="profile-phone">Số điện thoại liên hệ</Label>
                  <Input
                    id="profile-phone"
                    type="tel"
                    autoComplete="tel"
                    placeholder="Chưa cập nhật số điện thoại"
                    maxLength={20}
                    value={values.phone}
                    readOnly
                  />
                  <small>Dùng khi cần trao đổi về phản ánh của bạn.</small>
                </div>
              </div>
              <p className="profile-inline-note">
                <ShieldCheck size={14} />
                Thông tin liên hệ cần được kiểm soát theo quyền truy cập.
              </p>
            </section>

            <section className="profile-card" id="residence">
              <div className="profile-card-heading">
                <span className="profile-section-icon">
                  <Building2 size={18} />
                </span>
                <div>
                  <h2>Thông tin cư dân</h2>
                  <p>Vị trí quen thuộc để bạn gửi phản ánh thuận tiện hơn.</p>
                </div>
                <span className="profile-section-number">02</span>
              </div>
              <div className="profile-fields">
                <div className="profile-field profile-full">
                  <Label htmlFor="profile-building">Tòa nhà / Phân khu</Label>
                  <Input
                    id="profile-building"
                    value={values.building}
                    maxLength={100}
                    onChange={(event) => setValues({ ...values, building: event.target.value })}
                  />
                </div>
                <div className="profile-field">
                  <Label htmlFor="profile-floor">Tầng</Label>
                  <Input
                    id="profile-floor"
                    value={values.floor}
                    maxLength={20}
                    onChange={(event) => setValues({ ...values, floor: event.target.value })}
                  />
                </div>
                <div className="profile-field">
                  <Label htmlFor="profile-room">Căn hộ / Phòng</Label>
                  <Input
                    id="profile-room"
                    value={values.room}
                    maxLength={30}
                    onChange={(event) => setValues({ ...values, room: event.target.value })}
                  />
                </div>
              </div>
              <div className="profile-location-note">
                <MapPin size={20} />
                <p>
                  <strong>Luôn xác nhận vị trí xảy ra sự cố</strong>Thông tin cư dân hiện là bản xem
                  thử, chưa được tự điền vào báo cáo mới.
                </p>
              </div>
            </section>

            <section className="profile-card">
              <div className="profile-card-heading">
                <span className="profile-section-icon">
                  <Bell size={18} />
                </span>
                <div>
                  <h2>Tùy chọn thông báo</h2>
                  <p>Theo dõi các cập nhật quan trọng về phản ánh.</p>
                </div>
                <span className="profile-section-number">03</span>
              </div>
              <div className="profile-notifications">
                {notificationOptions.map((option) => (
                  <label className="profile-notification" key={option.id}>
                    <span>
                      <strong>{option.title}</strong>
                      <small>{option.description}</small>
                    </span>
                    <input
                      type="checkbox"
                      role="switch"
                      aria-label={option.title}
                      checked={notifications[option.id]}
                      onChange={(event) => {
                        setNotifications({ ...notifications, [option.id]: event.target.checked });
                        setSaved(false);
                      }}
                    />
                    <span className="profile-switch" aria-hidden="true" />
                  </label>
                ))}
              </div>
              <small className="profile-footnote">
                Tùy chọn chỉ áp dụng cho bản xem thử, chưa thay đổi cách nhận thông báo thực tế.
              </small>
            </section>
          </div>

          <div className="profile-stack">
            <section className="profile-card profile-activity">
              <div className="profile-card-heading">
                <span className="profile-section-icon">
                  <ClipboardList size={18} />
                </span>
                <div>
                  <h2>Hoạt động của tôi</h2>
                  <p>Những đóng góp cho cộng đồng.</p>
                </div>
              </div>
              <span className="profile-data-label">Thống kê minh họa</span>
              <div className="profile-stat-grid">
                {stats.map((stat) => (
                  <div key={stat.tone} data-tone={stat.tone}>
                    <strong>{String(stat.value).padStart(2, '0')}</strong>
                    <span>{stat.label}</span>
                  </div>
                ))}
              </div>
              <Link href="/" className="profile-reports-link">
                Xem tất cả báo cáo
                <ArrowUpRight size={16} />
              </Link>
            </section>

            <section className="profile-card">
              <div className="profile-card-heading">
                <span className="profile-section-icon">
                  <LockKeyhole size={18} />
                </span>
                <div>
                  <h2>Tài khoản & bảo mật</h2>
                  <p>Quản lý quyền truy cập của bạn.</p>
                </div>
              </div>
              <div className="profile-account-row">
                <span>Vai trò tài khoản</span>
                <strong>{user?.role ?? 'REPORTER'}</strong>
              </div>
              <p className="profile-footnote">Vai trò do quản trị viên quản lý.</p>
              <div className="profile-account-row">
                <span>Trạng thái tài khoản</span>
                <strong>
                  {user.isActive === true
                    ? 'Đang hoạt động'
                    : user.isActive === false
                      ? 'Ngừng hoạt động'
                      : 'Chưa có thông tin'}
                </strong>
              </div>
              <button
                type="button"
                className="profile-security-action"
                onClick={() => setDialog('password')}
              >
                <KeyRound size={17} />
                <span>
                  <strong>Đổi mật khẩu</strong>
                  <small>Bảo vệ tài khoản của bạn</small>
                </span>
                <ChevronRight size={15} />
              </button>
              <button
                type="button"
                className="profile-security-action profile-logout"
                onClick={() => {
                  setLogoutError('');
                  setDialog('logout');
                }}
              >
                <LogOut size={17} />
                <span>
                  <strong>{status === 'authenticated' ? 'Đăng xuất' : 'Về trang đăng nhập'}</strong>
                  <small>
                    {status === 'authenticated'
                      ? 'Kết thúc phiên trên thiết bị này'
                      : 'Sử dụng tài khoản SafeOps của bạn'}
                  </small>
                </span>
                <ChevronRight size={15} />
              </button>
            </section>

            <aside className="profile-community-note">
              <ShieldCheck size={32} />
              <h2>An toàn bắt đầu từ kết nối</h2>
              <p>
                Cập nhật thông tin rõ ràng giúp Ban Quản lý tiếp nhận và hỗ trợ bạn thuận tiện hơn.
              </p>
              <Link href="/new">
                <Camera size={15} />
                Gửi phản ánh mới
                <ArrowUpRight size={15} />
              </Link>
            </aside>
          </div>
        </div>
        <div className="profile-save-bar">
          <p>
            <LockKeyhole size={14} />
            Bản xem thử không lưu dữ liệu khi tải lại trang.
          </p>
          <div>
            <Button type="button" variant="outline" onClick={reset}>
              Khôi phục ban đầu
            </Button>
            <Button type="submit">
              <Save size={15} />
              Lưu bản xem thử
            </Button>
          </div>
        </div>
        {error && (
          <p className="profile-error" role="alert">
            {error}
          </p>
        )}
        {saved && (
          <p className="profile-saved" role="status">
            <Check size={16} />
            Đã cập nhật bản xem thử. Thông tin chưa được lưu vào tài khoản.
          </p>
        )}
      </form>

      <Dialog
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!loggingOut && !open) setDialog(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialog === 'password' ? 'Đổi mật khẩu' : 'Tài khoản SafeOps'}
            </DialogTitle>
            <DialogDescription>
              {dialog === 'password'
                ? 'Chức năng đổi mật khẩu chưa được kết nối.'
                : status === 'authenticated'
                  ? 'Bạn muốn đăng xuất khỏi thiết bị này?'
                  : 'Bạn đang xem hồ sơ minh họa. Đăng nhập để sử dụng tài khoản của bạn.'}
            </DialogDescription>
          </DialogHeader>
          {dialog === 'password' ? (
            <>
              <p className="text-sm text-muted-foreground">
                Liên hệ quản trị viên nếu bạn cần hỗ trợ thay đổi mật khẩu.
              </p>
              <Button onClick={() => setDialog(null)}>Đã hiểu</Button>
            </>
          ) : (
            <>
              <Button
                disabled={loggingOut}
                onClick={async () => {
                  setLoggingOut(true);
                  try {
                    if (status === 'authenticated') await logout();
                    router.replace('/login');
                  } catch {
                    setLogoutError(
                      'Phiên trên thiết bị đã được xóa. Chưa xác nhận được đăng xuất trên máy chủ.',
                    );
                  } finally {
                    setLoggingOut(false);
                  }
                }}
              >
                {loggingOut
                  ? 'Đang đăng xuất...'
                  : status === 'authenticated'
                    ? 'Xác nhận đăng xuất'
                    : 'Đến trang đăng nhập'}
              </Button>
              {logoutError && (
                <p role="alert" className="text-sm text-destructive">
                  {logoutError}
                </p>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

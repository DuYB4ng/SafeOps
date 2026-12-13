'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  CircleHelp,
  FilePlus2,
  House,
  Map,
  Phone,
  Shield,
  Siren,
  UserRound,
  Bell,
  X,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { toast } from 'sonner';
import { Header } from '@/components/layout/Header';
import { Sidebar, type SidebarItem } from '@/components/layout/Sidebar';
import { ConnectionBanner } from '@/components/common/ConnectionBanner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import type { ConnectionStatus } from '@/types/ui';
import { useAuth } from '@/hooks/useAuth';
import { ReporterAccountMenu } from './ReporterAccountMenu';

const navigation: readonly SidebarItem[] = [
  {
    id: 'home',
    label: 'Trang chủ',
    href: '/',
    icon: <House size={17} />,
    badgeDot: true,
  },
  { id: 'new', label: 'Báo cáo sự cố mới', href: '/new', icon: <FilePlus2 size={17} /> },
  {
    id: 'notifications',
    label: 'Thông báo',
    href: '#notifications',
    icon: <Bell size={17} />,
    badge: '3',
  },
  { id: 'map', label: 'Bản đồ khu vực', href: '/area-map', icon: <Map size={17} /> },
  { id: 'profile', label: 'Cá nhân & tài khoản', href: '/profile', icon: <UserRound size={17} /> },
];

export function ReporterShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const compact = pathname !== '/';
  const [mobileNav, setMobileNav] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const desktop = useMediaQuery('(min-width: 1024px)');
  const wide = useMediaQuery('(min-width: 1280px)');
  const [collapsedChoice, setCollapsedChoice] = useState<boolean | null>(null);
  const collapsed = collapsedChoice ?? !wide;
  const connection: ConnectionStatus = 'reconnecting';
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [topic, setTopic] = useState<'help' | 'hotline' | 'profile' | 'notifications' | null>(null);
  const showTopic = (next: typeof topic) => {
    setMobileNav(false);
    setTopic(next);
  };
  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const closeDrawerOnDesktop = () => {
      if (media.matches) setMobileNav(false);
    };
    media.addEventListener('change', closeDrawerOnDesktop);
    return () => media.removeEventListener('change', closeDrawerOnDesktop);
  }, []);
  const brand = (
    <Link className="reporter-brand" href="/">
      <span>
        <Shield size={22} />
      </span>
      <span>
        SafeOps<small>CỔNG PHẢN ÁNH CƯ DÂN</small>
      </span>
    </Link>
  );
  const info = {
    help: {
      title: 'Hướng dẫn gửi phản ánh',
      description: 'Gửi thông tin rõ ràng để bộ phận phụ trách hỗ trợ nhanh hơn.',
      content:
        'Nhập tiêu đề, mô tả, chọn vị trí và đính kèm ảnh nếu có. Theo dõi báo cáo tại mục Báo cáo của tôi. Giao diện hiện dùng dữ liệu minh họa, chưa gửi đến SOC.',
    },
    hotline: {
      title: 'Liên hệ Ban Quản lý',
      description: 'Danh bạ trực ban và các bộ phận hỗ trợ.',
      content:
        'Sử dụng kênh liên hệ do Ban Quản lý cung cấp tại nơi bạn đang ở. Nút SOS trên giao diện mở form phản ánh, chưa phát cảnh báo khẩn cấp.',
    },
    profile: {
      title: 'Nguyễn Văn An',
      description: 'Người báo cáo · REPORTER',
      content:
        'Hồ sơ minh họa cho cư dân tòa Landmark. Phiên xác thực và thông tin tài khoản chưa được kết nối backend.',
    },
    notifications: {
      title: 'Thông báo của tôi',
      description: '3 thông báo mẫu gần đây',
      content:
        'Báo cáo RPT-20261109-001 cần bổ sung ảnh; tổ An ninh đã được điều phối; báo cáo tủ công tơ đã hoàn tất xử lý.',
    },
  };
  const sidebar = (drawer = false) => (
    <Sidebar
      className={drawer ? 'reporter-sidebar reporter-drawer-sidebar' : 'reporter-sidebar'}
      variant="dashboard"
      collapsed={!drawer && collapsed}
      items={navigation}
      activeId={
        pathname === '/new'
          ? 'new'
          : pathname === '/profile'
            ? 'profile'
            : pathname === '/area-map'
              ? 'map'
              : 'home'
      }
      onNavigate={(id) => {
        setMobileNav(false);
        if (id === 'notifications') {
          setTopic(id);
          return false;
        }
      }}
      header={
        <div className="reporter-sidebar-brand">
          {brand}
          {!drawer && (
            <button
              type="button"
              className="reporter-sidebar-toggle"
              aria-label={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
              aria-expanded={!collapsed}
              onClick={() => setCollapsedChoice(!collapsed)}
            >
              {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            </button>
          )}
        </div>
      }
      footer={
        <div className="reporter-sidebar-bottom">
          <button
            type="button"
            className="reporter-hotline-icon"
            aria-label="Thông tin trực ban Ban Quản lý"
            title="Trực ban Ban Quản lý"
            onClick={() => showTopic('hotline')}
          >
            <Phone size={20} />
          </button>
          <div className="reporter-hotline-card">
            <strong>
              <Phone size={15} />
              Trực ban Ban Quản lý
            </strong>
            <a className="reporter-hotline-number" href="tel:1900113114">
              1900 113 114
            </a>
            <p>Số mẫu theo thiết kế · Chưa xác nhận số trực ban.</p>
            <Button onClick={() => showTopic('hotline')}>Thông tin liên hệ</Button>
          </div>
          <button
            type="button"
            className="reporter-sidebar-help"
            aria-label="Trợ giúp & hướng dẫn"
            title="Trợ giúp & hướng dẫn"
            onClick={() => showTopic('help')}
          >
            <CircleHelp size={15} />
            <span>Trợ giúp & hướng dẫn</span>
          </button>
          <small>SafeOps v0.1.0 · Dữ liệu minh họa</small>
        </div>
      }
    />
  );
  return (
    <div
      className="reporter-shell"
      data-compact={compact}
      data-nav-open={mobileNav}
      data-sidebar-collapsed={collapsed}
    >
      <a href="#reporter-content" className="reporter-skip">
        Đến nội dung chính
      </a>
      <div className="reporter-desktop-sidebar">{sidebar()}</div>
      <Dialog open={mobileNav && !desktop} onOpenChange={setMobileNav}>
        <DialogContent
          className="reporter-shell reporter-drawer"
          placement="left"
          closeButtonLabel="Đóng điều hướng"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (!topic) menuButtonRef.current?.focus();
          }}
        >
          <DialogTitle className="sr-only">Điều hướng cư dân</DialogTitle>
          <DialogDescription className="sr-only">Chọn chức năng của SafeOps.</DialogDescription>
          {sidebar(true)}
        </DialogContent>
      </Dialog>
      <div className="reporter-viewport">
        <Header
          className="reporter-header"
          variant="dashboard"
          connectionStatus={connection}
          userName={user?.fullName ?? (pathname === '/profile' ? 'Tài khoản' : 'Nguyễn Văn An')}
          userSubtitle={user ? `Tài khoản · ${user.role}` : 'Cư dân · REPORTER'}
          notificationCount={3}
          brand={
            compact ? (
              brand
            ) : (
              <div className="reporter-greeting">
                Xin chào, <strong>An!</strong>
                <small>Cùng xây dựng môi trường sống an toàn.</small>
              </div>
            )
          }
          onMenuClick={() => setMobileNav(true)}
          menuButtonRef={menuButtonRef}
          menuExpanded={mobileNav && !desktop}
          onNotificationsClick={() => setTopic('notifications')}
          userMenu={<ReporterAccountMenu onHelp={() => setTopic('help')} />}
          actions={
            compact && (
              <Link className="reporter-sos-link" href="/new?urgency=CRITICAL">
                <Siren size={14} />
                SOS · Phản ánh
              </Link>
            )
          }
        />
        {!compact && !bannerDismissed && (
          <div className="reporter-connection-banner">
            <ConnectionBanner status={connection} />
            <Button
              size="sm"
              onClick={() => {
                toast.info('Chưa thể kết nối lại', {
                  description: 'Kết nối thời gian thực chưa được cấu hình.',
                });
              }}
            >
              Thử kết nối lại
            </Button>
            <button
              type="button"
              className="reporter-dismiss-banner"
              aria-label="Ẩn thông báo kết nối"
              onClick={() => setBannerDismissed(true)}
            >
              <X size={16} />
            </button>
          </div>
        )}
        <main id="reporter-content" className="reporter-content">
          {children}
        </main>
        <footer className="reporter-footer">
          <span>
            <Shield size={12} />
            SafeOps · Cổng phản ánh cư dân
          </span>
          <span>Dữ liệu minh họa · Chưa kết nối hệ thống</span>
          <button type="button" onClick={() => setTopic('help')}>
            Hướng dẫn sử dụng
          </button>
        </footer>
      </div>
      <Dialog
        open={topic !== null}
        onOpenChange={(open) => {
          if (!open) setTopic(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{topic && info[topic].title}</DialogTitle>
            <DialogDescription>{topic && info[topic].description}</DialogDescription>
          </DialogHeader>
          {topic === 'hotline' ? (
            <div className="reporter-contact-directory">
              <div>
                <strong>Trực ban Ban Quản lý</strong>
                <a href="tel:1900113114">1900 113 114</a>
                <small>Số mẫu do thiết kế cung cấp, chưa xác nhận số trực ban của đơn vị.</small>
              </div>
              {[
                'PCCC cơ sở',
                'Bảo vệ tòa Landmark A1',
                'Bảo vệ tòa Riverside B2',
                'Công an khu vực',
              ].map((name) => (
                <div key={name}>
                  <strong>{name}</strong>
                  <span>Chưa cấu hình số liên hệ</span>
                </div>
              ))}
            </div>
          ) : topic === 'help' ? (
            <div className="space-y-3 text-sm leading-6 text-muted-foreground">
              <p>
                <strong className="text-foreground">Mức độ ưu tiên:</strong> Khẩn cấp khi có nguy cơ
                trực tiếp tới tính mạng; cao khi cần can thiệp sớm; trung bình hoặc thấp với tình
                huống ít cấp bách hơn. Trung tâm SOC sẽ thẩm định và phân loại.
              </p>
              <p>
                <strong className="text-foreground">Quy trình:</strong> Gửi phản ánh → Tiếp nhận,
                xác minh → Điều phối lực lượng → Xử lý → Thông báo kết quả. Thời gian phản hồi phụ
                thuộc mức ưu tiên và quy định của đơn vị; chưa có thời gian cam kết được công bố tại
                đây.
              </p>
              <p>
                <strong className="text-foreground">Ảnh minh chứng:</strong> Chụp toàn cảnh để nhận
                biết vị trí, thêm ảnh chi tiết, giữ máy ổn định và đủ sáng. Giữ khoảng cách an toàn,
                tránh tiếp cận đám cháy hoặc thiết bị điện hỏng để chụp ảnh.
              </p>
              <p className="text-xs">Báo cáo hiện là bản xem thử, chưa được gửi đến SOC.</p>
            </div>
          ) : (
            <p className="text-sm leading-6 text-muted-foreground">
              {topic && info[topic].content}
            </p>
          )}
          {topic === 'profile' && (
            <Link href="/login" className="text-sm text-primary underline">
              Về trang đăng nhập
            </Link>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

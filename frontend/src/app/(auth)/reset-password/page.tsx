import { PasswordForm } from '@/features/auth/components/PasswordForm';
export const metadata = { title: 'Đặt lại mật khẩu — SafeOps', referrer: 'no-referrer' };
export default function Page() {
  return <PasswordForm mode="reset" />;
}

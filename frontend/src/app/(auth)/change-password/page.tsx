import { PasswordForm } from '@/features/auth/components/PasswordForm';
export const metadata = { title: 'Đổi mật khẩu — SafeOps' };
export default function Page() {
  return <PasswordForm mode="change" />;
}

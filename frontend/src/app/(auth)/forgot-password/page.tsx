import { PasswordForm } from '@/features/auth/components/PasswordForm';
export const metadata = { title: 'Quên mật khẩu — SafeOps' };
export default function Page() {
  return <PasswordForm mode="forgot" />;
}

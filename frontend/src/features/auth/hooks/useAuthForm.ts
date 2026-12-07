'use client';

import { useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { AuthErrors, AuthMode, AuthValues } from '@/types/auth';
import { validateAuthForm } from '../validation';
import { useAuth } from '@/hooks/useAuth';
import { authService } from '@/services/auth.service';
import { ApiError } from '@/services/api-client';
import { getAuthDestination } from '@/lib/permissions';

export function useAuthForm(mode: AuthMode) {
  const { login } = useAuth();
  const router = useRouter();
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState<AuthValues>({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    terms: false,
  });
  const [errors, setErrors] = useState<AuthErrors>({});
  const [result, setResult] = useState('');
  const [succeeded, setSucceeded] = useState(false);

  function updateValue<K extends keyof AuthValues>(field: K, value: AuthValues[K]) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setResult('');
    setSucceeded(false);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const nextErrors = validateAuthForm(mode, values);
    setErrors(nextErrors);
    setResult('');
    if (Object.keys(nextErrors).length) {
      const fieldOrder: readonly (keyof AuthValues)[] =
        mode === 'register'
          ? ['fullName', 'email', 'phone', 'password', 'terms']
          : ['email', 'password'];
      const firstField = fieldOrder.find((field) => nextErrors[field]);
      formRef.current?.querySelector<HTMLInputElement>(`[name="${firstField}"]`)?.focus();
      return;
    }
    submitting.current = true;
    setPending(true);
    try {
      if (mode === 'register') {
        await authService.register({
          email: values.email.trim(),
          password: values.password,
          fullName: values.fullName.trim(),
          ...(values.phone.trim() ? { phone: values.phone.trim() } : {}),
        });
        setValues((current) => ({ ...current, password: '' }));
        setSucceeded(true);
        setResult('Tạo tài khoản thành công. Bạn có thể đăng nhập bằng email vừa đăng ký.');
        return;
      }
      const user = await login({ email: values.email.trim(), password: values.password });
      setValues((current) => ({ ...current, password: '' }));
      setResult(`Đăng nhập thành công. Xin chào ${user.fullName}.`);
      setSucceeded(true);
      router.replace(
        getAuthDestination(user.role, new URLSearchParams(window.location.search).get('next')),
      );
    } catch (error) {
      setSucceeded(false);
      if (error instanceof ApiError && error.code === 'EMAIL_ALREADY_EXISTS') {
        setErrors((current) => ({ ...current, email: error.message }));
        formRef.current?.querySelector<HTMLInputElement>('[name="email"]')?.focus();
      }
      setResult(
        `${mode === 'register' ? 'Chưa tạo tài khoản.' : 'Chưa đăng nhập.'} ${error instanceof Error ? error.message : 'Vui lòng thử lại.'}`,
      );
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return { formRef, values, errors, result, succeeded, pending, updateValue, handleSubmit };
}

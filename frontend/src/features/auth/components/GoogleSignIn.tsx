'use client';

import Script from 'next/script';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { authService } from '@/services/auth.service';
import { getAuthDestination } from '@/lib/permissions';

type GoogleIdentity = {
  initialize: (options: {
    client_id: string;
    nonce: string;
    auto_select: boolean;
    callback: (response: { credential: string }) => void;
  }) => void;
  renderButton: (element: HTMLElement, options: Record<string, string | number>) => void;
};

export function GoogleSignIn({ disabled = false }: { disabled?: boolean }) {
  const router = useRouter();
  const target = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

  useEffect(() => {
    if (!ready || !clientId) return;
    let active = true;
    const controller = new AbortController();
    const google = (window as Window & { google?: { accounts: { id: GoogleIdentity } } }).google;
    const element = target.current;
    if (!google || !element) return;
    async function initialize() {
      try {
        const response = await fetch('/api/auth/google', {
          cache: 'no-store',
          signal: controller.signal,
        });
        const data: unknown = await response.json();
        if (
          !response.ok ||
          !data ||
          typeof data !== 'object' ||
          !('nonce' in data) ||
          typeof data.nonce !== 'string'
        )
          throw new Error('Chưa thể khởi tạo đăng nhập Google.');
        if (!active || !google || !element) return;
        google.accounts.id.initialize({
          client_id: clientId!,
          nonce: data.nonce,
          auto_select: false,
          callback: ({ credential }) => {
            if (!active || busy.current) return;
            busy.current = true;
            setPending(true);
            setError('');
            void authService
              .loginGoogle(credential)
              .then((user) => {
                if (active)
                  router.replace(
                    getAuthDestination(
                      user.role,
                      new URLSearchParams(window.location.search).get('next'),
                    ),
                  );
              })
              .catch((cause: unknown) => {
                if (active)
                  setError(cause instanceof Error ? cause.message : 'Chưa thể đăng nhập Google.');
              })
              .finally(() => {
                busy.current = false;
                if (active) setPending(false);
              });
          },
        });
        element.replaceChildren();
        google.accounts.id.renderButton(element, {
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          width: Math.min(400, element.clientWidth || 300),
          locale: 'vi',
        });
      } catch (cause) {
        if (active)
          setError(cause instanceof Error ? cause.message : 'Chưa thể khởi tạo đăng nhập Google.');
      }
    }
    void initialize();
    return () => {
      active = false;
      controller.abort();
      element.replaceChildren();
    };
  }, [ready, clientId, router, retry]);

  if (!clientId)
    return (
      <p className="mb-4 text-center text-sm text-muted-foreground">
        Đăng nhập Google chưa được cấu hình.
      </p>
    );
  return (
    <div className="mb-4 space-y-2">
      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
        onReady={() => setReady(true)}
        onError={() =>
          setError('Không tải được Google. Vui lòng tải lại trang hoặc dùng email và mật khẩu.')
        }
      />
      <div
        ref={target}
        className="flex min-h-10 justify-center"
        inert={disabled || pending}
        aria-busy={pending}
      />
      {!ready && (
        <p className="text-center text-sm text-muted-foreground">Đang tải đăng nhập Google...</p>
      )}
      {pending && (
        <p role="status" className="text-center text-sm text-muted-foreground">
          Đang đăng nhập Google...
        </p>
      )}
      {error && (
        <div role="alert" className="text-sm text-destructive">
          <p>{error}</p>
          <button
            type="button"
            className="underline"
            onClick={() => {
              if (!ready) {
                window.location.reload();
                return;
              }
              setError('');
              setRetry((value) => value + 1);
            }}
          >
            Thử lại
          </button>
        </div>
      )}
      <p className="text-center text-xs text-muted-foreground">
        Lần đầu đăng nhập Google sẽ tự tạo tài khoản người báo cáo.
      </p>
    </div>
  );
}

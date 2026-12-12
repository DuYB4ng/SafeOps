'use client';

import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { MyUnitPanel } from '@/components/common/MyUnitPanel';

export function MyTasksLanding() {
  const { user, logout } = useAuth();

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-6 px-4 py-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">SafeOps · {user?.fullName}</p>
          <h1 className="mt-2 text-2xl font-semibold">Nhiệm vụ của tôi</h1>
        </div>
        <Button variant="outline" onClick={() => void logout().catch(() => undefined)}>
          Đăng xuất
        </Button>
      </header>
      {user?.role === 'RESPONDER' && <MyUnitPanel unitId={user.unitId} />}
      <section className="rounded-xl border border-border bg-card p-6">
        <h2 className="text-lg font-medium">Chức năng nhiệm vụ chưa sẵn sàng</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Bạn đã đăng nhập thành công. Danh sách nhiệm vụ và cập nhật tiến độ sẽ được cung cấp khi
          chức năng điều phối được triển khai. Vui lòng liên hệ điều phối viên để nhận nhiệm vụ.
        </p>
      </section>
    </main>
  );
}

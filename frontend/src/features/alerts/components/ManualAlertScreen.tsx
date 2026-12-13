'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { queryKeys } from '@/lib/query-keys';
import { apiClient } from '@/services/auth.service';

type SavedAlert = {
  alertId: string;
  status: 'NEW' | 'CONFIRMED';
  incidentId: string | null;
  incidentCode: string | null;
};
const field = 'mt-1 min-h-9 w-full rounded-md border bg-background px-3 text-sm';

export function ManualAlertScreen() {
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState('');
  const types = useQuery({
    queryKey: queryKeys.incidentTypes.list({ manualAlert: true }),
    queryFn: ({ signal }) =>
      apiClient.request<{ id: string; name: string }[]>('/incident-types', {
        signal,
        notify: false,
      }),
  });
  const save = useMutation({
    mutationFn: (body: object) =>
      apiClient.request<SavedAlert>('/alerts/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        notify: false,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.alerts.all });
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    const form = new FormData(event.currentTarget);
    const get = (key: string) => String(form.get(key) ?? '').trim();
    const confirmImmediately =
      ((event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value ===
      'confirm';
    const incidentTypeId = get('incidentTypeId');
    const priority = get('priority');
    const title = get('title');
    const description = get('description');
    save.reset();
    if (!description || (confirmImmediately && (!incidentTypeId || !priority || !title))) {
      setFormError(
        !description
          ? 'Nhập mô tả cảnh báo.'
          : 'Chọn loại, mức ưu tiên và nhập tiêu đề để xác nhận ngay.',
      );
      return;
    }
    setFormError('');
    save.mutate({
      description,
      latitude: Number(get('latitude')),
      longitude: Number(get('longitude')),
      locationDescription: get('locationDescription') || undefined,
      incidentTypeId: incidentTypeId || undefined,
      priority: priority || undefined,
      title: confirmImmediately ? title : undefined,
      confirmImmediately,
    });
  }

  return (
    <AppShell title="Nhập cảnh báo thủ công">
      <div className="mx-auto w-full max-w-2xl space-y-4">
        <h1 className="text-2xl font-semibold">Nhập cảnh báo thủ công</h1>
        <form className="space-y-4 rounded-lg border bg-card p-5" onSubmit={submit}>
          <label className="block text-sm font-medium">
            Mô tả <Textarea className="mt-1" name="description" required />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium">
              Vĩ độ{' '}
              <Input
                className="mt-1"
                name="latitude"
                type="number"
                step="any"
                min={-90}
                max={90}
                required
              />
            </label>
            <label className="text-sm font-medium">
              Kinh độ{' '}
              <Input
                className="mt-1"
                name="longitude"
                type="number"
                step="any"
                min={-180}
                max={180}
                required
              />
            </label>
          </div>
          <label className="block text-sm font-medium">
            Mô tả vị trí <Input className="mt-1" name="locationDescription" maxLength={500} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium">
              Loại sự cố
              <select className={field} name="incidentTypeId" disabled={!types.isSuccess}>
                <option value="">{types.isPending ? 'Đang tải' : 'Chưa phân loại'}</option>
                {types.data?.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium">
              Mức ưu tiên
              <select className={field} name="priority">
                <option value="">Chưa phân mức</option>
                <option value="CRITICAL">Khẩn cấp</option>
                <option value="HIGH">Cao</option>
                <option value="MEDIUM">Trung bình</option>
                <option value="LOW">Thấp</option>
              </select>
            </label>
          </div>
          {types.isError && (
            <p role="alert">
              Không tải được loại sự cố.{' '}
              <Button type="button" variant="link" onClick={() => void types.refetch()}>
                Thử lại
              </Button>
            </p>
          )}
          <label className="block text-sm font-medium">
            Tiêu đề sự cố khi xác nhận ngay <Input className="mt-1" name="title" maxLength={255} />
          </label>
          {(formError || save.isError) && (
            <p role="alert" className="text-sm text-destructive">
              {formError || save.error?.message}
            </p>
          )}
          {save.data && (
            <p role="status" className="text-sm">
              {save.data.incidentId ? (
                <Link className="underline" href={`/incidents/${save.data.incidentId}`}>
                  {save.data.incidentCode} · Đã xác nhận
                </Link>
              ) : (
                'Đã lưu cảnh báo chờ xử lý.'
              )}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" value="save" variant="outline" disabled={save.isPending}>
              Lưu
            </Button>
            <Button type="submit" value="confirm" disabled={save.isPending || !types.isSuccess}>
              Lưu và xác nhận ngay
            </Button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}

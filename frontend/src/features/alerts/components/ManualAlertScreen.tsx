'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { MapPin } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { LocationPickerMap } from '@/components/common/LocationPickerMap';
import { PlaceSearch } from '@/components/common/PlaceSearch';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { queryKeys } from '@/lib/query-keys';
import { apiClient } from '@/services/auth.service';
import type { GeoPoint } from '@/types/geo';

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
  const [location, setLocation] = useState<GeoPoint | null>(null);
  const [draftLocation, setDraftLocation] = useState<GeoPoint | null>(null);
  const [locationOpen, setLocationOpen] = useState(false);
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
    if (!location) {
      setFormError('Vui lòng chọn vị trí sự cố trên bản đồ.');
      return;
    }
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
      latitude: location.latitude,
      longitude: location.longitude,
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
          <div className="space-y-2">
            <p className="text-sm font-medium">Vị trí sự cố</p>
            <Dialog open={locationOpen} onOpenChange={setLocationOpen}>
              <DialogTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  disabled={save.isPending}
                  onClick={() => setDraftLocation(location)}
                >
                  <MapPin size={16} />
                  {location ? 'Đổi vị trí' : 'Chọn vị trí'}
                </Button>
              </DialogTrigger>
              <DialogContent
                className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl"
                closeButtonLabel="Đóng bản đồ chọn vị trí"
                onEscapeKeyDown={(event) => {
                  const focused = document.activeElement;
                  if (
                    focused?.getAttribute('role') === 'combobox' &&
                    focused.getAttribute('aria-expanded') === 'true'
                  ) {
                    event.preventDefault();
                  }
                }}
              >
                <DialogHeader>
                  <DialogTitle>Chọn vị trí sự cố</DialogTitle>
                  <DialogDescription>
                    Bấm trên bản đồ hoặc kéo ghim đến vị trí sự cố, sau đó xác nhận.
                  </DialogDescription>
                </DialogHeader>
                {locationOpen && <PlaceSearch center={draftLocation} onSelect={setDraftLocation} />}
                {locationOpen && (
                  <LocationPickerMap
                    value={draftLocation}
                    onChange={setDraftLocation}
                    height={300}
                  />
                )}
                <p className="text-sm text-muted-foreground" aria-live="polite">
                  {draftLocation
                    ? `Vĩ độ: ${draftLocation.latitude.toFixed(6)} · Kinh độ: ${draftLocation.longitude.toFixed(6)}`
                    : 'Chưa chọn vị trí. Bấm vào bản đồ để đặt ghim.'}
                </p>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setLocationOpen(false)}>
                    Hủy
                  </Button>
                  <Button
                    type="button"
                    disabled={!draftLocation}
                    onClick={() => {
                      if (!draftLocation) return;
                      setLocation(draftLocation);
                      setFormError('');
                      setLocationOpen(false);
                    }}
                  >
                    Xác nhận vị trí
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            {location ? (
              <output className="block text-sm text-muted-foreground" aria-label="Vị trí đã chọn">
                Vĩ độ: {location.latitude.toFixed(6)} · Kinh độ: {location.longitude.toFixed(6)}
              </output>
            ) : (
              <p className="text-sm text-muted-foreground">
                Chọn vị trí trên bản đồ để ghi nhận sự cố.
              </p>
            )}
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

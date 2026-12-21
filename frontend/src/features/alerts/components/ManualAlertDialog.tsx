'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { type FormEvent, useState } from 'react';
import { MapPin, Plus } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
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
import { placeReverseEndpoint, reversePlaces } from '@/services/place-search.service';
import type { GeoPoint } from '@/types/geo';

type SavedAlert = {
  alertId: string;
  status: 'NEW' | 'CONFIRMED';
  incidentId: string | null;
  incidentCode: string | null;
};
const field = 'mt-1 min-h-9 w-full rounded-md border bg-background px-3 text-sm';

export function ManualAlertDialog() {
  const params = useSearchParams();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formVersion, setFormVersion] = useState(0);
  function closeForm() {
    setOpen(false);
    if (params.has('manual')) {
      const next = new URLSearchParams(params.toString());
      next.delete('manual');
      router.replace(`/alerts${next.size ? `?${next}` : ''}`, { scroll: false });
    }
  }
  function changeOpen(value: boolean) {
    if (busy) return;
    if (value) setOpen(true);
    else closeForm();
  }
  return (
    <Dialog open={open || params.get('manual') === '1'} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button className="h-10 w-full rounded-lg px-4 text-sm sm:w-auto">
          <Plus size={16} />
          Nhập cảnh báo thủ công
        </Button>
      </DialogTrigger>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl"
        closeButtonLabel="Đóng nhập cảnh báo"
        showCloseButton={!busy}
        onEscapeKeyDown={(event) => {
          if (busy) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (busy) event.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>Nhập cảnh báo thủ công</DialogTitle>
          <DialogDescription>
            Ghi nhận thông tin và vị trí để đưa vào hàng đợi hoặc xác nhận ngay thành sự cố.
          </DialogDescription>
        </DialogHeader>
        <ManualAlertForm
          key={formVersion}
          onBusyChange={setBusy}
          onSaved={(result) => {
            setBusy(false);
            setFormVersion((version) => version + 1);
            closeForm();
            toast.success(
              result.incidentId
                ? `${result.incidentCode} · Đã xác nhận`
                : 'Đã lưu cảnh báo chờ xử lý.',
              result.incidentId
                ? {
                    action: {
                      label: 'Xem sự cố',
                      onClick: () => router.push(`/incidents/${result.incidentId}`),
                    },
                  }
                : undefined,
            );
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function ManualAlertForm({
  onBusyChange,
  onSaved,
}: {
  onBusyChange: (busy: boolean) => void;
  onSaved: (result: SavedAlert) => void;
}) {
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState('');
  const [location, setLocation] = useState<GeoPoint | null>(null);
  const [draftLocation, setDraftLocation] = useState<GeoPoint | null>(null);
  const [locationOpen, setLocationOpen] = useState(false);
  const [manualAddress, setManualAddress] = useState<string | null>(null);
  const addressLookup = useQuery({
    queryKey: queryKeys.places.reverse({ endpoint: placeReverseEndpoint, ...location }),
    queryFn: ({ signal }) => reversePlaces(location!, signal),
    enabled: location !== null,
    retry: false,
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  const address = manualAddress ?? addressLookup.data?.[0]?.label ?? '';
  const addressResolving = manualAddress === null && addressLookup.isFetching;
  const types = useQuery({
    queryKey: queryKeys.incidentTypes.list({ manualAlert: true }),
    queryFn: ({ signal }) =>
      apiClient.request<{ id: string; name: string }[]>('/incident-types', {
        signal,
        notify: false,
      }),
  });
  const save = useMutation({
    onMutate: () => onBusyChange(true),
    onSettled: () => onBusyChange(false),
    mutationFn: (body: object) =>
      apiClient.request<SavedAlert>('/alerts/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        notify: false,
      }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.alerts.all });
      if (result.incidentId)
        void queryClient.invalidateQueries({ queryKey: queryKeys.incidents.all });
      onSaved(result);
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
    const locationDescription = [address.trim(), get('locationDescription')]
      .filter(Boolean)
      .join(' · ');
    save.reset();
    if (!location) {
      setFormError('Vui lòng chọn vị trí sự cố trên bản đồ.');
      return;
    }
    if (addressResolving) return;
    if (locationDescription.length > 500) {
      setFormError('Địa chỉ và mô tả vị trí không được vượt quá 500 ký tự.');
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
      locationDescription: locationDescription || undefined,
      incidentTypeId: incidentTypeId || undefined,
      priority: priority || undefined,
      title: confirmImmediately ? title : undefined,
      confirmImmediately,
    });
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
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
              <LocationPickerMap value={draftLocation} onChange={setDraftLocation} height={300} />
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
                  if (
                    draftLocation.latitude !== location?.latitude ||
                    draftLocation.longitude !== location?.longitude
                  )
                    setManualAddress(null);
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
        <label className="block text-sm font-medium">
          Địa chỉ chi tiết
          <Input
            className="mt-1"
            value={address}
            maxLength={500}
            placeholder="Số nhà, tên đường, phường/xã, tỉnh/thành phố"
            aria-describedby="manual-alert-address-status"
            aria-busy={addressResolving}
            onChange={(event) => setManualAddress(event.target.value)}
          />
        </label>
        <div
          id="manual-alert-address-status"
          className="text-xs text-muted-foreground"
          aria-live="polite"
        >
          {addressResolving ? (
            <p>Đang tìm địa chỉ gần vị trí đã chọn…</p>
          ) : manualAddress === null && addressLookup.isError ? (
            <p>
              Chưa tra được địa chỉ. Bạn có thể nhập địa chỉ hoặc{' '}
              <button
                type="button"
                className="underline"
                onClick={() => void addressLookup.refetch()}
              >
                thử lại
              </button>
              .
            </p>
          ) : location && !address ? (
            <p>Chưa tìm thấy địa chỉ. Bạn có thể nhập địa chỉ chi tiết.</p>
          ) : address && manualAddress === null ? (
            <p>Địa chỉ gợi ý gần vị trí đã chọn. Kiểm tra và điều chỉnh nếu cần.</p>
          ) : null}
        </div>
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
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          value="save"
          variant="outline"
          disabled={save.isPending || addressResolving}
        >
          Lưu
        </Button>
        <Button
          type="submit"
          value="confirm"
          disabled={save.isPending || addressResolving || !types.isSuccess}
        >
          Lưu và xác nhận ngay
        </Button>
      </div>
    </form>
  );
}

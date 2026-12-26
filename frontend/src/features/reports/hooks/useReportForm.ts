'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import type { PlaceSearchResult } from '@/types/places';
import type { GeoPoint, ReportDraft, ReportFormErrors } from '@/types/reports';
import type { ImageAttachment } from '@/types/uploads';
import { useAuth } from '@/hooks/useAuth';
import { queryKeys } from '@/lib/query-keys';
import { ApiError } from '@/services/api-client';
import {
  clearReportDraft,
  readReportDraft,
  saveReportDraft,
} from '@/services/report-draft.service';
import { locateReporter } from '@/services/geolocation.service';
import {
  placeReverseEndpoint,
  reversePlaces,
  searchPlacesSmart,
} from '@/services/place-search.service';
import { reportApi } from '../api';
import { DEFAULT_MAP_CENTER } from '@/lib/locations';
import { validateReportDraft } from '../validation';

const ADDRESS_SEARCH_DEBOUNCE_MS = 450;
const MIN_ADDRESS_SEARCH_LENGTH = 4;

export type ForwardAddressState = {
  status: 'idle' | 'searching' | 'matched' | 'not_found' | 'error';
  matchedLabel: string | null;
  alternatives: PlaceSearchResult[];
};

const INITIAL_FORWARD_STATE: ForwardAddressState = {
  status: 'idle',
  matchedLabel: null,
  alternatives: [],
};

const INITIAL_GPS_MESSAGE =
  'Nhập địa chỉ bên dưới để bản đồ tự tìm tới nơi, hoặc bấm nút trên để lấy địa chỉ theo GPS.';

export function useReportForm(initialUrgency?: string) {
  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const uploaded = useRef(new Map<string, string>());
  const types = useQuery({
    queryKey: queryKeys.incidentTypes.list({ reporter: user?.id }),
    queryFn: ({ signal }) => reportApi.types(signal),
    enabled: Boolean(user),
  });
  const [draft, setValues] = useState<ReportDraft>({
    title: '',
    description: '',
    category: '',
    priority: initialUrgency === 'CRITICAL' ? 'CRITICAL' : null,
    building: 'custom',
    address: '',
    location: '',
    ...DEFAULT_MAP_CENTER,
    locationSelected: false,
  });
  const [lookupPoint, setLookupPoint] = useState<GeoPoint | null>(null);
  const [addressSource, setAddressSource] = useState<'manual' | 'lookup'>('manual');
  const [pinOrigin, setPinOrigin] = useState<'none' | 'gps' | 'map' | 'search'>('none');
  const [forwardState, setForwardState] = useState<ForwardAddressState>(INITIAL_FORWARD_STATE);
  const locationRequest = useRef(0);
  const forwardRequestId = useRef(0);
  const forwardTimerRef = useRef<number | null>(null);
  const forwardAbortRef = useRef<AbortController | null>(null);
  const latestManualAddressRef = useRef('');

  useEffect(() => {
    return () => {
      if (forwardTimerRef.current !== null) {
        window.clearTimeout(forwardTimerRef.current);
      }
      forwardAbortRef.current?.abort();
    };
  }, []);

  function cancelPendingForwardSearch() {
    if (forwardTimerRef.current !== null) {
      window.clearTimeout(forwardTimerRef.current);
      forwardTimerRef.current = null;
    }
    forwardAbortRef.current?.abort();
    forwardAbortRef.current = null;
    forwardRequestId.current++;
  }

  const addressLookup = useQuery({
    queryKey: queryKeys.places.reverse({ endpoint: placeReverseEndpoint, ...lookupPoint }),
    queryFn: ({ signal }) => reversePlaces(lookupPoint!, signal),
    enabled: lookupPoint !== null,
    retry: false,
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  const values: ReportDraft = {
    ...draft,
    address: addressSource === 'lookup' ? (addressLookup.data?.[0]?.label ?? '') : draft.address,
  };
  const addressResolving = addressSource === 'lookup' && addressLookup.isFetching;
  const [errors, setErrors] = useState<ReportFormErrors>({});
  const [reviewOpen, setReviewOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [gpsMessage, setGpsMessage] = useState(INITIAL_GPS_MESSAGE);
  const [gpsState, setGpsState] = useState<'idle' | 'locating' | 'success' | 'error'>('idle');
  const [result, setResult] = useState('');
  const [uploadProgress, setUploadProgress] = useState<{ completed: number; total: number } | null>(
    null,
  );

  async function performForwardSearch(rawAddress: string): Promise<boolean> {
    const queryText = rawAddress.trim();
    if (queryText.length < MIN_ADDRESS_SEARCH_LENGTH) return false;

    cancelPendingForwardSearch();
    const controller = new AbortController();
    forwardAbortRef.current = controller;
    const requestId = ++forwardRequestId.current;
    const capturedLocationVersion = locationRequest.current;

    setForwardState((prev) => ({ ...prev, status: 'searching' }));
    try {
      const places = await searchPlacesSmart(queryText, null, controller.signal);
      if (
        controller.signal.aborted ||
        requestId !== forwardRequestId.current ||
        capturedLocationVersion !== locationRequest.current
      ) {
        return false;
      }

      if (places.length > 0) {
        const best = places[0];
        setLookupPoint(null);
        setPinOrigin('search');
        setValues((current) => ({
          ...current,
          building: 'custom',
          latitude: best.latitude,
          longitude: best.longitude,
          locationSelected: true,
        }));
        setForwardState({
          status: 'matched',
          matchedLabel: best.label,
          alternatives: places.slice(1, 4),
        });
        setGpsState('success');
        setGpsMessage('Đã tự động tìm vị trí và đặt ghim trên bản đồ theo địa chỉ bạn nhập.');
        setErrors((current) => ({ ...current, location: undefined }));
        return true;
      }

      setForwardState({ status: 'not_found', matchedLabel: null, alternatives: [] });
      return false;
    } catch {
      if (
        controller.signal.aborted ||
        requestId !== forwardRequestId.current ||
        capturedLocationVersion !== locationRequest.current
      ) {
        return false;
      }
      setForwardState({ status: 'error', matchedLabel: null, alternatives: [] });
      return false;
    }
  }

  function scheduleForwardSearch(rawAddress: string) {
    if (forwardTimerRef.current !== null) {
      window.clearTimeout(forwardTimerRef.current);
      forwardTimerRef.current = null;
    }
    forwardAbortRef.current?.abort();
    forwardAbortRef.current = null;

    const trimmed = rawAddress.trim();
    if (trimmed.length < MIN_ADDRESS_SEARCH_LENGTH) {
      forwardRequestId.current++;
      setForwardState(INITIAL_FORWARD_STATE);
      return;
    }

    forwardTimerRef.current = window.setTimeout(() => {
      forwardTimerRef.current = null;
      void performForwardSearch(trimmed);
    }, ADDRESS_SEARCH_DEBOUNCE_MS);
  }

  function flushAddressSearch() {
    if (forwardTimerRef.current === null) return;
    window.clearTimeout(forwardTimerRef.current);
    forwardTimerRef.current = null;
    const trimmed = latestManualAddressRef.current.trim();
    if (trimmed.length >= MIN_ADDRESS_SEARCH_LENGTH) {
      void performForwardSearch(trimmed);
    }
  }

  function retryAddressSearch() {
    const trimmed = (values.address ?? '').trim();
    if (trimmed.length >= MIN_ADDRESS_SEARCH_LENGTH) {
      void performForwardSearch(trimmed);
    }
  }

  function chooseReverseSuggestion(label: string) {
    cancelPendingForwardSearch();
    latestManualAddressRef.current = label;
    setAddressSource('manual');
    setForwardState(INITIAL_FORWARD_STATE);
    setValues((current) => ({ ...current, address: label }));
    setErrors((current) => ({ ...current, location: undefined }));
    setResult('');
  }

  function chooseForwardAlternative(place: PlaceSearchResult) {
    cancelPendingForwardSearch();
    latestManualAddressRef.current = place.label;
    setLookupPoint(null);
    setAddressSource('manual');
    setPinOrigin('search');
    setValues((current) => ({
      ...current,
      building: 'custom',
      address: place.label,
      latitude: place.latitude,
      longitude: place.longitude,
      locationSelected: true,
    }));
    setForwardState((prev) => ({
      status: 'matched',
      matchedLabel: place.label,
      alternatives: prev.alternatives.filter((item) => item.id !== place.id),
    }));
    setGpsState('success');
    setGpsMessage('Đã cập nhật ghim trên bản đồ theo địa điểm bạn chọn.');
    setErrors((current) => ({ ...current, location: undefined }));
    setResult('');
  }

  const submission = useMutation({
    mutationFn: async (images: readonly ImageAttachment[]) => {
      const category = types.data?.find((type) => type.code === values.category);
      if (values.category && !category) throw new Error('Vui lòng chọn lại loại sự cố.');
      const ids: string[] = [];
      setResult('');
      setUploadProgress({ completed: 0, total: images.length });
      for (const image of images) {
        const id = uploaded.current.get(image.id) ?? (await reportApi.upload(image.file));
        uploaded.current.set(image.id, id);
        ids.push(id);
        setUploadProgress({ completed: ids.length, total: images.length });
      }
      return reportApi.create(values, ids, category?.id);
    },
    onSuccess: (report) => {
      setReviewOpen(false);
      uploaded.current.clear();
      try {
        clearReportDraft();
      } catch {
        /* Storage can be disabled. */
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.reports.all });
      toast.success('Đã gửi báo cáo đến SOC.');
      router.push(`/${report.id}`);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.statusCode === 409) uploaded.current.clear();
      setResult(
        error instanceof ApiError && error.statusCode === 429
          ? 'Bạn đã gửi quá nhiều báo cáo. Vui lòng thử lại sau.'
          : error.message,
      );
    },
    onSettled: () => setUploadProgress(null),
  });

  function update<K extends keyof ReportDraft>(
    field: K,
    value: ReportDraft[K],
    options?: { composing?: boolean },
  ) {
    if (field === 'address') {
      const nextAddress = typeof value === 'string' ? value : '';
      latestManualAddressRef.current = nextAddress;
      setAddressSource('manual');
      setErrors((current) => ({ ...current, location: undefined }));
      if (!nextAddress.trim() && pinOrigin === 'search') {
        cancelPendingForwardSearch();
        setPinOrigin('none');
        setForwardState(INITIAL_FORWARD_STATE);
        setGpsState('idle');
        setGpsMessage(INITIAL_GPS_MESSAGE);
        setValues((current) => ({
          ...current,
          address: '',
          ...DEFAULT_MAP_CENTER,
          locationSelected: false,
        }));
        setResult('');
        return;
      }
      if (!options?.composing) {
        scheduleForwardSearch(nextAddress);
      }
    }
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setResult('');
  }

  function selectLocation(point: GeoPoint | null) {
    locationRequest.current++;
    cancelPendingForwardSearch();
    latestManualAddressRef.current = '';
    setLocating(false);
    setForwardState(INITIAL_FORWARD_STATE);
    setLookupPoint(point);
    setAddressSource(point ? 'lookup' : 'manual');
    setPinOrigin(point ? 'map' : 'none');
    setValues((current) => ({
      ...current,
      building: 'custom',
      address: '',
      ...(point ?? DEFAULT_MAP_CENTER),
      locationSelected: point !== null,
    }));
    setGpsMessage(
      point
        ? 'Đã chọn vị trí trên bản đồ. Hãy bổ sung địa chỉ hoặc vị trí chi tiết.'
        : INITIAL_GPS_MESSAGE,
    );
    setErrors((current) => ({ ...current, location: undefined }));
    setGpsState('idle');
    setResult('');
  }

  async function locate() {
    const request = ++locationRequest.current;
    cancelPendingForwardSearch();
    latestManualAddressRef.current = '';
    setForwardState(INITIAL_FORWARD_STATE);
    setLocating(true);
    setGpsState('locating');
    setGpsMessage('Đang yêu cầu vị trí từ trình duyệt...');
    try {
      const point = await locateReporter();
      if (request !== locationRequest.current) return;
      setPinOrigin('gps');
      setValues((current) => ({
        ...current,
        ...point,
        building: 'custom',
        address: '',
        locationSelected: true,
      }));
      setErrors((current) => ({ ...current, location: undefined }));
      setLookupPoint(point);
      setAddressSource('lookup');
      setGpsMessage('Đã lấy địa chỉ & tọa độ GPS hiện tại của bạn.');
      setGpsState('success');
    } catch (cause) {
      if (request !== locationRequest.current) return;
      setGpsMessage(cause instanceof Error ? cause.message : 'Chưa lấy được vị trí.');
      setGpsState('error');
    } finally {
      if (request === locationRequest.current) setLocating(false);
    }
  }

  function saveDraft() {
    try {
      saveReportDraft(values);
      toast.success('Đã lưu nháp trong phiên trình duyệt', {
        description: 'Bản nháp không lưu tệp ảnh và chưa gửi đến SOC.',
      });
    } catch {
      toast.error('Trình duyệt chưa cho phép lưu nháp.');
    }
  }

  function restoreDraft() {
    try {
      const restored = readReportDraft();
      if (!restored) {
        toast.info('Chưa có bản nháp hợp lệ trong phiên này.');
        return;
      }
      locationRequest.current++;
      cancelPendingForwardSearch();
      latestManualAddressRef.current = restored.address ?? '';
      setLocating(false);
      setLookupPoint(null);
      setForwardState(INITIAL_FORWARD_STATE);
      setAddressSource('manual');
      setPinOrigin(restored.locationSelected === false ? 'none' : 'map');
      setValues({
        ...restored,
        address: restored.address ?? '',
        building: 'custom',
      });
      setGpsState('idle');
      setGpsMessage(
        restored.locationSelected === false
          ? 'Bản nháp chưa xác nhận vị trí. Nhập địa chỉ hoặc lấy GPS trước khi gửi.'
          : 'Đã khôi phục tọa độ từ bản nháp. Bấm định vị để cập nhật GPS.',
      );
      setErrors({});
      setResult('');
      toast.info('Đã khôi phục nội dung nháp', {
        description: 'Vui lòng chọn lại ảnh minh chứng nếu cần.',
      });
    } catch {
      toast.error('Không thể đọc bản nháp. Bạn vẫn có thể nhập báo cáo mới.');
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setResult('');

    const textOnlyErrors = validateReportDraft({ ...values, locationSelected: true });
    if (textOnlyErrors.title || textOnlyErrors.description || textOnlyErrors.location) {
      const fullErrors = validateReportDraft(values);
      setErrors(fullErrors);
      const firstField = (['title', 'description', 'location'] as const).find(
        (key) => fullErrors[key],
      );
      if (firstField) {
        formElement.querySelector<HTMLElement>(`[name="${firstField}"]`)?.focus();
      }
      return;
    }

    if (values.locationSelected === false) {
      const typedAddress = (values.address ?? '').trim();
      if (typedAddress.length >= MIN_ADDRESS_SEARCH_LENGTH) {
        const located = await performForwardSearch(typedAddress);
        if (located) {
          setErrors({});
          setReviewOpen(true);
          return;
        }
        setErrors({
          location:
            'Chưa tự tìm thấy tọa độ từ địa chỉ vừa nhập. Hãy ghi rõ hơn tên đường/khu vực, bấm Lấy vị trí hiện tại hoặc chọn vị trí trên bản đồ.',
        });
        formElement.querySelector<HTMLElement>('#report-address')?.focus();
        return;
      }

      const nextErrors = validateReportDraft(values);
      setErrors(nextErrors);
      formElement.querySelector<HTMLElement>('[name="location"]')?.focus();
      return;
    }

    // Nếu người dùng vừa sửa địa chỉ mới và chưa hết 450ms debounce, kích hoạt tìm ngầm luôn.
    flushAddressSearch();
    setErrors({});
    setReviewOpen(true);
  }

  return {
    values,
    errors,
    update,
    selectLocation,
    locate,
    locating,
    gpsMessage,
    gpsState,
    lookupPoint,
    addressLookup,
    addressResolving,
    addressSource,
    forwardState,
    flushAddressSearch,
    retryAddressSearch,
    chooseReverseSuggestion,
    chooseForwardAlternative,
    saveDraft,
    restoreDraft,
    handleSubmit,
    reviewOpen,
    setReviewOpen,
    types,
    submission,
    uploadProgress,
    result,
  };
}

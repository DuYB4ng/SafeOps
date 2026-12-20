'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MapPin, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { queryKeys } from '@/lib/query-keys';
import { placeSearchEndpoint, searchPlaces } from '@/services/place-search.service';
import type { GeoPoint } from '@/types/geo';
import type { PlaceSearchResult } from '@/types/places';

export function PlaceSearch({
  center,
  onSelect,
}: {
  center: GeoPoint | null;
  onSelect: (point: GeoPoint) => void;
}) {
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState(false);
  const [composing, setComposing] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const [submitted, setSubmitted] = useState<{ query: string; center: GeoPoint | null } | null>(
    null,
  );
  const visible = open && !composing && term.trim().length >= 2;
  const active = visible && submitted !== null && submitted.query === term.trim();
  const result = useQuery({
    queryKey: queryKeys.places.search({ endpoint: placeSearchEndpoint, ...submitted }),
    queryFn: ({ signal }) => searchPlaces(submitted!.query, submitted!.center, signal),
    enabled: active,
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: 10 * 60 * 1000,
  });
  useEffect(() => {
    const query = term.trim();
    if (!open || composing || query.length < 2) return;
    const timer = window.setTimeout(() => setSubmitted({ query, center }), 500);
    return () => window.clearTimeout(timer);
  }, [term, open, composing, center]);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !searchRef.current?.contains(event.target))
        setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);

  useEffect(() => {
    if (visible && highlighted >= 0) {
      document.getElementById(`${listId}-${highlighted}`)?.scrollIntoView({ block: 'nearest' });
    }
  }, [visible, highlighted, listId]);

  const places = active && result.isSuccess && !result.isFetching ? result.data : [];

  function select(place: PlaceSearchResult) {
    onSelect({ latitude: place.latitude, longitude: place.longitude });
    setTerm(place.label);
    setSubmitted(null);
    setOpen(false);
    setHighlighted(-1);
  }
  return (
    <div role="search" aria-label="Tìm địa điểm trên bản đồ" className="space-y-2">
      <div
        ref={searchRef}
        className="relative"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
        }}
      >
        <Search
          size={16}
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-3 text-muted-foreground"
        />
        <Input
          ref={inputRef}
          className="h-10 pl-9 pr-10"
          role="combobox"
          aria-label="Tìm địa chỉ hoặc khu vực"
          aria-autocomplete="list"
          aria-expanded={visible}
          aria-controls={visible ? listId : undefined}
          aria-activedescendant={places[highlighted] ? `${listId}-${highlighted}` : undefined}
          autoComplete="off"
          placeholder="Nhập địa chỉ, tên đường, khu vực…"
          maxLength={200}
          value={term}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onCompositionStart={() => setComposing(true)}
          onCompositionEnd={() => setComposing(false)}
          onChange={(event) => {
            setTerm(event.target.value);
            setSubmitted(null);
            setHighlighted(-1);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || composing) return;
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              setOpen(true);
              if (places.length)
                setHighlighted((current) =>
                  event.key === 'ArrowDown'
                    ? (current + 1) % places.length
                    : (current <= 0 ? places.length : current) - 1,
                );
            } else if (event.key === 'Enter') {
              event.preventDefault();
              event.stopPropagation();
              if (places.length) select(places[highlighted >= 0 ? highlighted : 0]);
              else if (term.trim().length >= 2) {
                setOpen(true);
                if (active && result.isError) void result.refetch();
                else setSubmitted({ query: term.trim(), center });
              }
            } else if (event.key === 'Escape' && open) {
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
              setHighlighted(-1);
            }
          }}
        />
        {term && (
          <button
            type="button"
            aria-label="Xóa tìm kiếm địa điểm"
            className="absolute right-2 top-1.5 rounded p-1 text-muted-foreground hover:bg-accent"
            onClick={() => {
              setTerm('');
              setSubmitted(null);
              setHighlighted(-1);
              inputRef.current?.focus();
            }}
          >
            <X size={18} />
          </button>
        )}
        {visible && (
          <div className="absolute inset-x-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-lg border border-border bg-popover text-popover-foreground shadow-lg">
            {(!active || result.isFetching) && (
              <p role="status" className="px-3 py-2 text-sm text-muted-foreground">
                Đang tìm địa điểm…
              </p>
            )}
            {active && result.isError && (
              <div className="px-3 py-2 text-sm">
                <p role="alert" className="text-destructive">
                  Không tải được địa điểm. Bạn có thể thử lại hoặc chọn trực tiếp trên bản đồ.
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void result.refetch()}
                >
                  Thử lại
                </Button>
              </div>
            )}
            <ul id={listId} role="listbox" aria-label="Kết quả tìm địa điểm">
              {places.map((place, index) => (
                <li key={place.id} role="presentation">
                  <button
                    id={`${listId}-${index}`}
                    role="option"
                    aria-selected={highlighted === index}
                    tabIndex={-1}
                    type="button"
                    className="flex w-full items-start gap-2 px-3 py-2 text-left text-sm hover:bg-accent focus-visible:bg-accent aria-selected:bg-accent"
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setHighlighted(index)}
                    onClick={() => select(place)}
                  >
                    <MapPin size={16} className="mt-0.5 shrink-0" />
                    <span className="break-words">{place.label}</span>
                  </button>
                </li>
              ))}
            </ul>
            {active && result.isSuccess && !result.isFetching && !places.length && (
              <p role="status" className="px-3 py-2 text-sm text-muted-foreground">
                Không tìm thấy địa điểm. Thử tên đường hoặc khu vực cụ thể hơn.
              </p>
            )}
          </div>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Tìm kiếm bằng Photon · Dữ liệu ©{' '}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
          className="underline"
        >
          OpenStreetMap
        </a>
      </p>
    </div>
  );
}

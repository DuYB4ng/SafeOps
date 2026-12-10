'use client';

import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowLeft, Info, LocateFixed, MapPin, Navigation, Plus, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SeverityBadge } from '@/components/common/SeverityBadge';
import { IncidentStatusBadge } from '@/components/common/IncidentStatusBadge';
import { UTH_MAIN_CAMPUS } from '@/lib/locations';
import { distanceMeters } from '@/lib/map/geometry';
import { locateReporter } from '@/services/geolocation.service';
import { useReporterAreaMapStore } from '@/stores/reporter-area-map.store';
import type { GeoPoint } from '@/types/geo';
import type { ReportCategory } from '@/types/reports';
import { areaMapExamples } from '../area-map-fixtures';
import { reportCategories } from '../fixtures';
import '../area-map.css';

const Canvas = dynamic(() => import('./ReporterAreaMapCanvas'), {
  ssr: false,
  loading: () => (
    <div className="area-map-loading" role="status">
      Đang tải bản đồ khu vực...
    </div>
  ),
});

export function ReporterAreaMap() {
  const { center, centerLabel, radius, category, onlyActive, showDemo, selectedId, update, reset } =
    useReporterAreaMapStore();
  const [locating, setLocating] = useState(false);
  const [gpsMessage, setGpsMessage] = useState('');
  useEffect(() => () => reset(), [reset]);

  const examples = useMemo(
    () =>
      showDemo
        ? areaMapExamples
            .filter(
              (item) =>
                (category === 'ALL' || item.category === category) &&
                (!onlyActive || !['RESOLVED', 'CLOSED', 'CANCELLED'].includes(item.status)) &&
                distanceMeters(center, item) <= radius,
            )
            .sort((a, b) => distanceMeters(center, a) - distanceMeters(center, b))
        : [],
    [showDemo, category, onlyActive, center, radius],
  );
  const selected = examples.find((item) => item.id === selectedId);

  const chooseCenter = (point: GeoPoint) => {
    update({ center: point, centerLabel: 'Khu vực đã chọn trên bản đồ', selectedId: null });
    setGpsMessage('Đã thay đổi tâm khu vực. Bán kính được tính từ điểm màu xanh.');
  };
  async function locate() {
    setLocating(true);
    setGpsMessage('Đang lấy vị trí hiện tại...');
    try {
      const point = await locateReporter();
      update({ center: point, centerLabel: 'Quanh vị trí hiện tại của bạn', selectedId: null });
      setGpsMessage('Đã cập nhật tâm bản đồ theo GPS.');
    } catch (error) {
      setGpsMessage(error instanceof Error ? error.message : 'Chưa lấy được vị trí hiện tại.');
    } finally {
      setLocating(false);
    }
  }

  return (
    <div className="reporter-area-map">
      <Link href="/" className="area-back">
        <ArrowLeft size={14} />
        Trang chủ cư dân
      </Link>
      <div className="area-page-heading">
        <div>
          <p className="area-eyebrow">KHÔNG GIAN QUANH BẠN</p>
          <h1>Bản đồ khu vực</h1>
          <p>Xem đường phố, chọn khu vực quan tâm và theo dõi thông tin được cung cấp.</p>
        </div>
        <Link href="/new" className="area-new-report">
          <Plus size={17} />
          Báo cáo sự cố mới
        </Link>
      </div>
      <div className="area-data-notice" role="status">
        <Info size={18} />
        <div>
          <strong>
            {showDemo
              ? 'Đang xem lớp sự cố minh họa'
              : 'Bản đồ địa lý · Chưa có dữ liệu cảnh báo cộng đồng'}
          </strong>
          <p>
            {showDemo
              ? 'Tất cả điểm sự cố trên bản đồ là tình huống mẫu, không phản ánh sự việc đang diễn ra.'
              : 'Hiện chưa có nguồn cảnh báo khu vực được kết nối. Không có dữ liệu không đồng nghĩa khu vực không có sự cố.'}
          </p>
        </div>
        <Button variant="outline" onClick={() => update({ showDemo: !showDemo, selectedId: null })}>
          {showDemo ? 'Tắt lớp minh họa' : 'Xem lớp minh họa'}
        </Button>
      </div>
      <div className="area-toolbar">
        <div className="area-center">
          <MapPin size={19} />
          <div>
            <strong>{centerLabel}</strong>
            <small>
              {center.latitude.toFixed(5)}, {center.longitude.toFixed(5)}
            </small>
          </div>
        </div>
        <Button
          variant="outline"
          disabled={locating}
          onClick={() => {
            void locate();
          }}
        >
          <LocateFixed size={16} />
          {locating ? 'Đang định vị...' : 'Dùng vị trí của tôi'}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            update({
              center: { latitude: UTH_MAIN_CAMPUS.latitude, longitude: UTH_MAIN_CAMPUS.longitude },
              centerLabel: 'UTH — Cơ sở chính, số 2 Võ Oanh',
              selectedId: null,
            });
            setGpsMessage('Đã trở về khu vực UTH.');
          }}
        >
          <RotateCcw size={15} />
          Về UTH
        </Button>
      </div>
      {gpsMessage && (
        <p className="area-gps-message" role="status">
          {gpsMessage}
        </p>
      )}
      <div className="area-map-layout">
        <section className="area-map-main" aria-label="Bản đồ khu vực">
          <Canvas
            center={center}
            radius={radius}
            examples={examples}
            selectedId={selected?.id ?? null}
            onSelect={(id) => update({ selectedId: id })}
            onCenterChange={chooseCenter}
          />
          <div className="area-map-legend">
            <span>
              <i className="area-center-dot" />
              Tâm khu vực
            </span>
            <span>Vòng xanh: bán kính {radius < 1000 ? `${radius}m` : `${radius / 1000}km`}</span>
            {showDemo && <strong>Sự cố minh họa</strong>}
          </div>
          <p className="area-map-hint">
            Bấm vào bản đồ để chọn tâm khu vực. Dùng nút + / − để phóng to, thu nhỏ.
          </p>
        </section>
        <aside className="area-map-panel" aria-label="Thông tin xung quanh">
          <h2>Khu vực quan tâm</h2>
          <div className="area-filter">
            <Label htmlFor="area-radius">Bán kính quanh tâm</Label>
            <Select
              value={String(radius)}
              onValueChange={(value) => update({ radius: Number(value), selectedId: null })}
            >
              <SelectTrigger id="area-radius">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[500, 1000, 3000, 5000].map((value) => (
                  <SelectItem key={value} value={String(value)}>
                    {value < 1000 ? `${value} m` : `${value / 1000} km`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="area-filter">
            <Label htmlFor="area-category">Loại sự cố minh họa</Label>
            <Select
              disabled={!showDemo}
              value={category}
              onValueChange={(value) =>
                update({ category: value as ReportCategory | 'ALL', selectedId: null })
              }
            >
              <SelectTrigger id="area-category">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả loại sự cố</SelectItem>
                {reportCategories.map((item) => (
                  <SelectItem key={item.code} value={item.code}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <label className="area-active-filter">
            <input
              type="checkbox"
              checked={onlyActive}
              disabled={!showDemo}
              onChange={(event) => update({ onlyActive: event.target.checked, selectedId: null })}
            />
            Chỉ hiện sự cố mẫu đang xử lý
          </label>
          <div className="area-list-heading">
            <h3>{showDemo ? 'Tình huống minh họa' : 'Thông tin cảnh báo'}</h3>
            {showDemo && <span>{examples.length} điểm mẫu</span>}
          </div>
          {!showDemo ? (
            <div className="area-empty">
              <Navigation size={26} />
              <strong>Chưa có dữ liệu cộng đồng</strong>
              <p>Bạn vẫn có thể xem đường phố, định vị và gửi báo cáo tại khu vực của mình.</p>
            </div>
          ) : examples.length ? (
            <div className="area-example-list">
              {examples.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="area-example-card"
                  aria-pressed={selectedId === item.id}
                  onClick={() => update({ selectedId: item.id })}
                >
                  <small>DỮ LIỆU MẪU · {Math.round(distanceMeters(center, item))} m từ tâm</small>
                  <strong>{item.title}</strong>
                  <span className="area-example-badges">
                    <SeverityBadge priority={item.priority} />
                    <IncidentStatusBadge status={item.status} />
                  </span>
                  {selectedId === item.id && <p>{item.note}</p>}
                </button>
              ))}
            </div>
          ) : (
            <div className="area-empty">
              <MapPin size={25} />
              <strong>Không có điểm mẫu phù hợp</strong>
              <p>Thử tăng bán kính hoặc đổi bộ lọc. Đây không phải đánh giá an toàn của khu vực.</p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

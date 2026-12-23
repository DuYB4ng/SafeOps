'use client';

import { useEffect, useRef, useState } from 'react';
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
import { locateReporter } from '@/services/geolocation.service';
import { useReporterAreaMapStore } from '@/stores/reporter-area-map.store';
import type { GeoPoint } from '@/types/geo';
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
  const { center, centerLabel, radius, update, reset } = useReporterAreaMapStore();
  const [locating, setLocating] = useState(false);
  const [gpsMessage, setGpsMessage] = useState('');
  const locationRequest = useRef(0);
  useEffect(
    () => () => {
      locationRequest.current++;
      reset();
    },
    [reset],
  );
  function chooseCenter(point: GeoPoint) {
    locationRequest.current++;
    setLocating(false);
    update({ center: point, centerLabel: 'Khu vực đã chọn trên bản đồ' });
    setGpsMessage('Đã thay đổi tâm khu vực. Bán kính được tính từ điểm màu xanh.');
  }
  async function locate() {
    const request = ++locationRequest.current;
    setLocating(true);
    setGpsMessage('Đang lấy vị trí hiện tại...');
    try {
      const point = await locateReporter();
      if (request !== locationRequest.current) return;
      update({ center: point, centerLabel: 'Quanh vị trí hiện tại của bạn' });
      setGpsMessage('Đã cập nhật tâm bản đồ theo GPS.');
    } catch (error) {
      if (request !== locationRequest.current) return;
      setGpsMessage(error instanceof Error ? error.message : 'Chưa lấy được vị trí hiện tại.');
    } finally {
      if (request === locationRequest.current) setLocating(false);
    }
  }
  return (
    <div className="reporter-area-map">
      <Link href="/" className="area-back safeops-back-control">
        <ArrowLeft size={14} /> Trang chủ cư dân
      </Link>
      <div className="area-page-heading">
        <div>
          <p className="area-eyebrow">KHÔNG GIAN QUANH BẠN</p>
          <h1>Bản đồ khu vực</h1>
          <p>Xem đường phố và chọn khu vực quan tâm.</p>
        </div>
        <Link href="/new" className="area-new-report">
          <Plus size={17} /> Báo cáo sự cố mới
        </Link>
      </div>
      <div className="area-data-notice" role="status">
        <Info size={18} />
        <div>
          <strong>Bản đồ địa lý · Chưa có dữ liệu cảnh báo cộng đồng</strong>
          <p>Không có dữ liệu không đồng nghĩa khu vực không có sự cố.</p>
        </div>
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
            locationRequest.current++;
            setLocating(false);
            reset();
            setGpsMessage('Đã đặt lại khung nhìn TP.HCM. Dùng GPS hoặc chọn tâm trên bản đồ.');
          }}
        >
          <RotateCcw size={15} /> Đặt lại bản đồ
        </Button>
      </div>
      {gpsMessage && (
        <p className="area-gps-message" role="status">
          {gpsMessage}
        </p>
      )}
      <div className="area-map-layout">
        <section className="area-map-main" aria-label="Bản đồ khu vực">
          <Canvas center={center} radius={radius} onCenterChange={chooseCenter} />
          <div className="area-map-legend">
            <span>
              <i className="area-center-dot" />
              Tâm khu vực
            </span>
            <span>Vòng xanh: bán kính {radius < 1000 ? `${radius}m` : `${radius / 1000}km`}</span>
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
              onValueChange={(value) => update({ radius: Number(value) })}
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
          <div className="area-list-heading">
            <h3>Thông tin cảnh báo</h3>
          </div>
          <div className="area-empty">
            <Navigation size={26} />
            <strong>Chưa có dữ liệu cộng đồng</strong>
            <p>Bạn vẫn có thể xem đường phố, định vị và gửi báo cáo tại khu vực của mình.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}

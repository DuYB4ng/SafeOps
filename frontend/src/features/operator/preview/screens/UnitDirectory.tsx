'use client';

import { useState } from 'react';
import { ChevronRight, MapPin, Plus, Search, Users, Wrench, Clock3 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LocationPickerMap } from '@/components/common/LocationPickerMap';
import { formatDateTimeVN } from '@/lib/datetime';
import { normalizeVietnameseSearch } from '@/lib/search';
import { OpEmpty, OpHeading } from '../../components/OperatorControls';
import { OperatorDialogs, type OperatorDialogAction } from '../../components/OperatorDialogs';
import { previewUnits } from '../fixtures';

export function UnitDirectory() {
  const [filter, setFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(previewUnits[0].id);
  const [dialog, setDialog] = useState<OperatorDialogAction | null>(null);
  const [adding, setAdding] = useState(false);
  const units = previewUnits.filter(
    (item) =>
      (filter === 'ALL' || item.status === filter) &&
      normalizeVietnameseSearch(`${item.name} ${item.area} ${item.specialty}`).includes(
        normalizeVietnameseSearch(search),
      ),
  );
  const unit = units.find((item) => item.id === selected) ?? units[0];
  return (
    <>
      <OpHeading
        title="Danh bạ & Trạng thái lực lượng"
        description="Theo dõi chuyên môn, khu vực trực và vị trí cập nhật gần nhất của từng đơn vị."
      >
        <Button
          onClick={() => {
            setAdding(true);
            setDialog('unit');
          }}
        >
          <Plus size={17} />
          Tạo đơn vị mới
        </Button>
      </OpHeading>
      <div className="op-filter-bar">
        <div className="op-tabs">
          {['ALL', 'AVAILABLE', 'BUSY', 'OFFLINE'].map((status) => (
            <Button
              key={status}
              variant="ghost"
              aria-pressed={filter === status}
              onClick={() => setFilter(status)}
            >
              {status === 'ALL' ? 'Tất cả' : status} (
              {previewUnits.filter((item) => status === 'ALL' || item.status === status).length})
            </Button>
          ))}
        </div>
        <div className="op-search">
          <Search size={16} />
          <Input
            aria-label="Tìm lực lượng"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm đơn vị, chuyên môn…"
          />
        </div>
      </div>
      <div className="op-split op-unit-split">
        <section className="op-record-list" aria-label="Danh bạ lực lượng">
          {units.map((item) => (
            <button
              className="op-unit-card"
              key={item.id}
              aria-pressed={unit?.id === item.id}
              onClick={() => setSelected(item.id)}
            >
              <div className="op-unit-icon">
                <Users size={22} />
              </div>
              <div>
                <div className="op-actions">
                  <h2>{item.name}</h2>
                  <span
                    className={`op-pill ${item.status === 'AVAILABLE' ? 'success' : item.status === 'BUSY' ? 'info' : 'neutral'}`}
                  >
                    {item.status}
                  </span>
                </div>
                <p>
                  Chuyên môn: {item.specialty} · {item.area}
                </p>
                <small>
                  {item.members.length} nhân sự · {formatDateTimeVN(item.updatedAt)}
                </small>
              </div>
              <ChevronRight size={17} />
            </button>
          ))}
          {!units.length && <OpEmpty />}
        </section>
        {unit ? (
          <aside className="op-card">
            <div className="op-card-heading">
              <div className="op-actions">
                <h2>{unit.name}</h2>
                <span
                  className={`op-pill ${unit.status === 'AVAILABLE' ? 'success' : unit.status === 'BUSY' ? 'info' : 'neutral'}`}
                >
                  {unit.status}
                </span>
              </div>
              <p>{unit.id} · Đơn vị minh họa</p>
            </div>
            <div className="op-card-body op-stack">
              <dl className="op-description-grid">
                <div>
                  <dt>
                    <Wrench size={14} />
                    Chuyên môn chính
                  </dt>
                  <dd>{unit.specialty}</dd>
                </div>
                <div>
                  <dt>
                    <MapPin size={14} />
                    Khu vực phụ trách
                  </dt>
                  <dd>{unit.area}</dd>
                </div>
              </dl>
              <section>
                <h3>Nhân sự trong đơn vị ({unit.members.length})</h3>
                <ul className="op-member-list">
                  {unit.members.map((name) => (
                    <li key={name}>
                      <span className="op-member-avatar">{name.slice(-2)}</span>
                      <span>{name}</span>
                    </li>
                  ))}
                </ul>
              </section>
              <section>
                <h3>Vị trí cập nhật gần nhất</h3>
                <LocationPickerMap value={unit} readOnly height={210} />
                <p className="op-muted">
                  <Clock3 size={14} />
                  {formatDateTimeVN(unit.updatedAt)}
                </p>
              </section>
            </div>
            <div className="op-card-footer op-wrap-actions">
              <Button
                variant="outline"
                onClick={() => {
                  setAdding(false);
                  setDialog('unit');
                }}
              >
                Sửa thông tin
              </Button>
              <Button
                variant="outline"
                disabled={unit.status === 'BUSY'}
                title={
                  unit.status === 'BUSY' ? 'Đơn vị có lệnh hoạt động không thể ra ca' : undefined
                }
                onClick={() => setDialog('shift')}
              >
                Đổi ca trực
              </Button>
              <Button onClick={() => setDialog('location')}>Cập nhật vị trí</Button>
            </div>
          </aside>
        ) : (
          <OpEmpty message="Không có đơn vị phù hợp." />
        )}
      </div>
      <OperatorDialogs
        action={dialog}
        unit={adding ? undefined : unit}
        context={adding ? 'Tạo đơn vị mới' : (unit?.name ?? '')}
        onClose={() => {
          setDialog(null);
          setAdding(false);
        }}
      />
    </>
  );
}

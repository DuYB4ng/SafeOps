'use client';

import { useCallback, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Flame,
  ListFilter,
  Map,
  MapPin,
  Menu,
  Search,
  Shield,
  UsersRound,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { buildRoleSidebarItems } from '@/components/layout/AppShell';
import { DashboardSidebar, DashboardSidebarFooter } from '@/components/layout/DashboardSidebar';
import { ConnectionBadge } from '@/components/layout/ConnectionBadge';
import { ConnectionBanner } from '@/components/common/ConnectionBanner';
import { UnitSuggestionsDialog } from '@/components/common/UnitSuggestionsDialog';
import { SeverityBadge } from '@/components/common/SeverityBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAuth } from '@/hooks/useAuth';
import { useUiStore } from '@/stores/ui.store';
import { useKeyboardShortcut } from '@/hooks/useKeyboardShortcut';
import { isImplementedRoute, ROLE_DEFAULT_ROUTE } from '@/lib/permissions';
import { mapCategories } from '../config';
import { mapStatusLabels, mapUnitLabels } from '../presentation';
import { useOperatorMap } from '../hooks/useOperatorMap';
import { MapIncidentSummary } from './MapIncidentSummary';

const LeafletCanvas = dynamic(() => import('./LeafletCanvas'), {
  ssr: false,
  loading: () => (
    <div className="operator-map-loading">
      <Map size={30} />
      <span>Đang tải bản đồ Leaflet...</span>
    </div>
  ),
});
export function OperatorMapScreen() {
  const { user } = useAuth();
  const connectionStatus = useUiStore((store) => store.connectionStatus);
  const router = useRouter();
  const role = user?.role ?? 'OPERATOR';
  const navItems = buildRoleSidebarItems(role);
  const state = useOperatorMap();
  const [navOpen, setNavOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [alarmOpen, setAlarmOpen] = useState(true);
  const [unitDialogMode, setUnitDialogMode] = useState<'suggestions' | 'dispatch' | null>(null);
  const [dispatchTrigger, setDispatchTrigger] = useState<HTMLButtonElement | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [unitId, setUnitId] = useState<string | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const selectedUnit = state.units.find((item) => item.id === unitId);
  const onUnitSelect = useCallback((id: string) => setUnitId(id), []);
  useKeyboardShortcut('Escape', () => setNavOpen(false));
  useKeyboardShortcut(
    'k',
    () => {
      setPanelOpen(true);
      state.setMobileView('list');
      requestAnimationFrame(() => searchInput.current?.focus());
    },
    {
      ctrlOrMeta: true,
      preventDefault: true,
    },
  );

  return (
    <div
      className="operator-map-screen"
      data-mobile-view={state.mobileView}
      data-nav-open={navOpen}
      data-panel-open={panelOpen}
    >
      <a className="operator-map-skip" href="#operator-map-canvas">
        Đến bản đồ
      </a>
      <button
        className="operator-map-nav-backdrop"
        type="button"
        aria-label="Đóng điều hướng"
        onClick={() => setNavOpen(false)}
      />
      <DashboardSidebar
        className="operator-map-sidebar"
        activeId="map"
        items={navItems}
        header={
          <Link href={ROLE_DEFAULT_ROUTE[role]} className="operator-map-brand">
            <Shield size={28} aria-hidden="true" />
            <span>
              SafeOps<small>SECURITY OPERATIONS</small>
            </span>
          </Link>
        }
        onNavigate={(id) => {
          setNavOpen(false);
          const target = navItems.find((item) => item.id === id);
          if (!target) return undefined;
          if (!isImplementedRoute(target.href)) {
            toast.info(`${target.label} · Chưa triển khai`, {
              description: 'Màn hình này thuộc Epic tiếp theo trong lộ trình phát triển.',
            });
            return false;
          }
          router.push(target.href);
          return false;
        }}
        footer={<DashboardSidebarFooter role={role} onHelp={() => setHelpOpen(true)} />}
      />
      <div className="operator-map-mobile-header">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Mở điều hướng"
          onClick={() => setNavOpen((current) => !current)}
        >
          <Menu size={19} />
        </Button>
        <span>
          <Map size={16} />
          Bản đồ điều hành
        </span>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setPanelOpen(true);
            state.setMobileView(state.mobileView === 'map' ? 'list' : 'map');
          }}
        >
          {state.mobileView === 'map' ? `Danh sách (${state.incidents.length})` : 'Xem bản đồ'}
        </Button>
      </div>
      <section
        id="operator-map-monitoring"
        className="operator-map-list-panel"
        aria-label="Danh sách điều hành"
      >
        <header>
          <div>
            <h1>Giám sát sự cố</h1>
            <ConnectionBadge status={connectionStatus} />
            <Button
              variant="ghost"
              size="icon"
              aria-label="Đóng giám sát sự cố"
              aria-expanded={panelOpen}
              aria-controls="operator-map-monitoring"
              onClick={() => {
                setPanelOpen(false);
                state.setMobileView('map');
              }}
            >
              <ChevronLeft size={16} />
            </Button>
          </div>
          <ConnectionBanner status={connectionStatus} />
          <div className="operator-map-search">
            <Search size={14} />
            <Input
              ref={searchInput}
              aria-label="Tìm sự cố hoặc lực lượng"
              value={state.search}
              onChange={(event) => state.updateFilter('search', event.target.value)}
              placeholder="Tìm mã số, tòa nhà, vị trí..."
            />
          </div>
          <div className="operator-map-list-tabs">
            <button
              type="button"
              aria-pressed={state.tab === 'incidents'}
              onClick={() => state.setTab('incidents')}
            >
              <Activity size={13} />
              Sự cố ({state.incidents.length})
            </button>
            <button
              type="button"
              aria-pressed={state.tab === 'units'}
              onClick={() => state.setTab('units')}
            >
              <UsersRound size={13} />
              Lực lượng ({state.units.length})
            </button>
          </div>
        </header>
        <div className="operator-map-list-scroll">
          {state.loading && (
            <p role="status" className="p-4">
              Đang tải dữ liệu bản đồ...
            </p>
          )}
          {state.error && (
            <div role="alert" className="p-4">
              <p>{state.error}</p>
              <Button variant="outline" onClick={state.reload}>
                Thử lại
              </Button>
            </div>
          )}
          {state.tab === 'incidents' ? (
            state.pageItems.length ? (
              state.pageItems.map((incident) => (
                <article
                  className="operator-map-incident-card"
                  data-active={state.selected?.id === incident.id}
                  key={incident.id}
                >
                  <button
                    type="button"
                    className="operator-map-card-select"
                    aria-label={`Định vị ${incident.code}`}
                    onClick={() => state.selectIncident(incident.id)}
                  >
                    <div>
                      <strong>#{incident.code}</strong>
                      <span>
                        <SeverityBadge priority={incident.priority} />
                        <Badge variant={mapStatusLabels[incident.status].variant}>
                          {mapStatusLabels[incident.status].label}
                        </Badge>
                      </span>
                    </div>
                    <h2>{incident.title}</h2>
                    <p>
                      <MapPin size={11} />
                      {incident.location}
                    </p>
                    <small>
                      <Clock3 size={10} />
                      {new Intl.DateTimeFormat('vi-VN', {
                        timeZone: 'Asia/Ho_Chi_Minh',
                        hour: '2-digit',
                        minute: '2-digit',
                        hourCycle: 'h23',
                      }).format(new Date(incident.receivedAt))}{' '}
                      · Sự cố
                    </small>
                  </button>
                  {state.selected?.id === incident.id && (
                    <footer>
                      <span>
                        <MapPin size={11} />
                        Đang ghim trên bản đồ
                      </span>
                      <Button variant="link" size="sm" asChild>
                        <Link href={`/incidents/${encodeURIComponent(incident.id)}`}>
                          Xem chi tiết
                        </Link>
                      </Button>
                    </footer>
                  )}
                </article>
              ))
            ) : (
              <div className="operator-map-empty">
                <Search size={24} />
                <p>Không tìm thấy sự cố phù hợp.</p>
                <Button variant="outline" onClick={state.resetFilters}>
                  Đặt lại bộ lọc
                </Button>
              </div>
            )
          ) : state.units.length ? (
            state.units.map((unit) => (
              <button
                key={unit.id}
                type="button"
                className="operator-map-unit-card"
                onClick={() => setUnitId(unit.id)}
              >
                <span className="operator-map-unit-avatar" data-status={unit.status}>
                  <Shield size={18} />
                </span>
                <div>
                  <strong>{unit.name}</strong>
                  <p>{unit.assignment}</p>
                  <small>
                    {unit.code} · {mapUnitLabels[unit.status]}
                  </small>
                </div>
              </button>
            ))
          ) : (
            <div className="operator-map-empty">
              <p>Không tìm thấy lực lượng phù hợp.</p>
            </div>
          )}
        </div>
        <footer>
          <span>
            {state.tab === 'incidents'
              ? `${state.incidents.length} sự cố · Trang ${state.page}/${state.pageCount}`
              : `${state.units.length} lực lượng có vị trí / ${state.totalUnits}`}
          </span>
          {state.tab === 'incidents' && (
            <div>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Trang sự cố trước"
                disabled={state.page === 1}
                onClick={() => state.setPage((page) => page - 1)}
              >
                <ChevronLeft size={14} />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Trang sự cố sau"
                disabled={state.page === state.pageCount}
                onClick={() => state.setPage((page) => page + 1)}
              >
                <ChevronRight size={14} />
              </Button>
            </div>
          )}
        </footer>
      </section>
      <main
        className="operator-map-stage"
        id="operator-map-canvas"
        data-summary-open={Boolean(state.selected)}
      >
        <LeafletCanvas
          incidents={state.incidents}
          units={state.units}
          showUnits={state.showUnits}
          selectedId={state.selected?.id ?? null}
          onSelect={state.selectIncident}
          onUnitSelect={onUnitSelect}
          enableTraffic
          activeRoute={state.activeRoute}
        />
        <div className="operator-map-toolbar">
          {!panelOpen && (
            <Button
              className="operator-map-open-monitoring"
              variant="outline"
              size="sm"
              aria-label="Mở giám sát sự cố"
              aria-expanded={false}
              aria-controls="operator-map-monitoring"
              onClick={() => setPanelOpen(true)}
            >
              <ChevronRight size={16} />
              Giám sát sự cố
            </Button>
          )}
          <span>
            <ListFilter size={15} />
            BỘ LỌC
          </span>
          <Select
            value={state.priority}
            onValueChange={(value) => state.updateFilter('priority', value)}
          >
            <SelectTrigger aria-label="Lọc ưu tiên bản đồ">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Mọi mức độ</SelectItem>
              {['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((value) => (
                <SelectItem key={value} value={value}>
                  {value}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={state.category}
            onValueChange={(value) => state.updateFilter('category', value)}
          >
            <SelectTrigger aria-label="Lọc loại sự cố bản đồ">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Mọi loại sự cố</SelectItem>
              {mapCategories.map((item) => (
                <SelectItem value={item.code} key={item.code}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={state.status}
            onValueChange={(value) => state.updateFilter('status', value)}
          >
            <SelectTrigger aria-label="Lọc trạng thái bản đồ">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Mọi trạng thái</SelectItem>
              {Object.entries(mapStatusLabels).map(([value, item]) => (
                <SelectItem key={value} value={value}>
                  {value} · {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={state.radius}
            onValueChange={(value) => state.updateFilter('radius', value)}
          >
            <SelectTrigger aria-label="Bán kính quanh tâm khu vực">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Toàn khu vực</SelectItem>
              <SelectItem value="500">Trong 500m</SelectItem>
              <SelectItem value="1000">Trong 1km</SelectItem>
            </SelectContent>
          </Select>
          <Button
            size="sm"
            variant="ghost"
            aria-label="Đặt lại bộ lọc bản đồ"
            onClick={state.resetFilters}
          >
            <X size={14} />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-pressed={state.showUnits}
            onClick={() => state.setShowUnits((current) => !current)}
          >
            <UsersRound size={13} />
            Lực lượng
          </Button>
        </div>
        {alarmOpen && !state.selected && state.incidents.length > 0 && (
          <div className="operator-map-alarm">
            <Flame size={21} />
            <div>
              <strong>Sự cố gần nhất</strong>
              <p>{state.incidents[0].title}</p>
              <Button
                size="sm"
                onClick={() => {
                  state.resetFilters();
                  state.selectIncident(state.incidents[0].id);
                }}
              >
                Định vị sự cố
              </Button>
            </div>
            <button
              type="button"
              aria-label="Đóng cảnh báo gần nhất"
              onClick={() => setAlarmOpen(false)}
            >
              <X size={13} />
            </button>
          </div>
        )}
        {state.selected && (
          <MapIncidentSummary
            incident={state.selected}
            detail={state.selectedDetail}
            loading={state.detailLoading}
            units={state.allUnits}
            routeUnitId={state.routeUnitId}
            onSelectRouteUnit={(unitId) => {
              if (unitId) state.setShowUnits(true);
              state.setRouteUnitId(unitId);
            }}
            activeRoute={state.activeRoute}
            routeLoading={state.routeLoading}
            routeError={state.routeError}
            onRetryRoute={state.retryRoute}
            onClose={() => state.selectIncident(null)}
            onSuggest={(trigger) => {
              setDispatchTrigger(trigger);
              setUnitDialogMode('suggestions');
            }}
            onDispatch={(trigger) => {
              setDispatchTrigger(trigger);
              setUnitDialogMode('dispatch');
            }}
          />
        )}
        <div className="operator-map-legend">
          <strong>CHÚ GIẢI BẢN ĐỒ</strong>
          <div>
            <span>
              <i className="priority-critical" />
              CRITICAL
            </span>
            <span>
              <i className="priority-high" />
              HIGH
            </span>
            <span>
              <i className="priority-medium" />
              MEDIUM
            </span>
            <span>
              <i className="priority-low" />
              LOW
            </span>
            <span>
              <Shield size={11} />
              Lực lượng
            </span>
          </div>
        </div>
        <div className="operator-map-statusbar">
          <span>
            <MapPin size={11} />
            TP.HCM
          </span>
          <span>{state.totalIncidents} sự cố đang mở · Lực lượng có tọa độ</span>
        </div>
      </main>
      {state.selected && (
        <UnitSuggestionsDialog
          key={`${state.selected.id}:${unitDialogMode ?? 'closed'}`}
          mode={unitDialogMode ?? 'suggestions'}
          open={unitDialogMode !== null}
          onOpenChange={(open) => {
            if (!open) setUnitDialogMode(null);
          }}
          incident={state.selected}
          returnFocusTo={dispatchTrigger}
        />
      )}
      <Dialog
        open={Boolean(selectedUnit)}
        onOpenChange={(open) => {
          if (!open) setUnitId(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{selectedUnit?.name}</DialogTitle>
            <DialogDescription>{selectedUnit?.code} · Thông tin lực lượng</DialogDescription>
          </DialogHeader>
          <p className="text-sm leading-6 text-muted-foreground">
            {selectedUnit && mapUnitLabels[selectedUnit.status]} · {selectedUnit?.assignment}
          </p>
          {selectedUnit && state.selected && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                state.setShowUnits(true);
                state.setRouteUnitId(selectedUnit.id);
                setUnitId(null);
              }}
            >
              Xem lộ trình tới #{state.selected.code}
            </Button>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Bản đồ điều hành OPERATOR</DialogTitle>
            <DialogDescription>
              Theo dõi sự cố và lực lượng trong phạm vi của bạn.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 text-sm leading-6">
            <p>
              Chọn card hoặc marker để xem tóm tắt. Bấm cụm để phóng to và tách marker. Ctrl/⌘ + K
              để tìm kiếm.
            </p>
            <p>
              Nền Đường phố và Vệ tinh cần kết nối mạng. Gợi ý lực lượng ưu tiên chuyên môn trước,
              sau đó khoảng cách đường chim bay. Bản đồ hiển thị sự cố chưa đóng hoặc hủy; lực lượng
              thiếu tọa độ vẫn có trong danh bạ.
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

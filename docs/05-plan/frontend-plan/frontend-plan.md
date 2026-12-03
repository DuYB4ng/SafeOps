# SafeOps — Frontend Execution Plan (Next.js App Router + TanStack Query + Socket.IO)

> **Master Plan:** [`../implementation-plan.md`](../implementation-plan.md)  
> **Quy chuẩn bắt buộc:** [`AGENTS.md`](../../../AGENTS.md), [`.agent/rules/20-frontend-nextjs.md`](../../../.agent/rules/20-frontend-nextjs.md), [`.agent/rules/40-realtime-socketio.md`](../../../.agent/rules/40-realtime-socketio.md), [`docs/04-api/api-contract.md`](../../04-api/api-contract.md).

> **Quy tắc cho AI Agent:**
>
> 1. Khi bắt đầu phiên làm việc Frontend, **đọc bảng Progress Tracker** bên dưới để biết màn hình nào mới chỉ là UI fixture và màn hình nào đã nối API thật.
> 2. Khi hoàn thành một đầu việc hoặc Story (đã pass `pnpm lint`, `pnpm typecheck`, `pnpm build`), **bắt buộc đánh dấu `[x]`** vào checklist và cập nhật trạng thái Epic tương ứng.

---

## Progress Tracker (Tổng quan Tiến độ Frontend)

| Epic   | Tên Epic                                         | Trạng thái    | Ghi chú                                                                                                                                                                        |
| ------ | ------------------------------------------------ | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **E0** | Nền móng UI & API Client                         | `DONE`        | Đã xong UI Figma M0-18/M0-19 và toàn bộ hạ tầng `api-client`, `QueryProvider`, `AuthProvider`, `query-keys`, `ui.store`, `types` đồng bộ Backend.                              |
| **E1** | Auth & Bảo vệ Route                              | `IN PROGRESS` | Đã có UI `/login`, `/register`, `auth.service` (PR #10), `permissions.ts`, `RouteGuard`, trang `403`/`404`. Còn gắn `AppShell` lọc menu `Sidebar` và kiểm tra nối `/register`. |
| **E2** | Admin (`/admin/users`, `/admin/incident-types`)  | `TODO`        | Chưa có UI & API hooks                                                                                                                                                         |
| **E3** | Báo cáo Reporter & Hàng đợi Alerts               | `IN PROGRESS` | Đã có UI `/reports/*` (fixture). Chưa nối upload/alert API; chưa có `/alerts`, `/alerts/new`.                                                                                  |
| **E4** | Danh sách & Chi tiết Sự cố (`/incidents`)        | `TODO`        | Chưa có `/incidents`, `/incidents/[id]` (mới có bảng mẫu ở Dashboard)                                                                                                          |
| **E5** | Lực lượng (`/units`) & Gợi ý Điều phối           | `IN PROGRESS` | Đã có `DispatchDialog` mẫu. Chưa có `/units` và API gợi ý                                                                                                                      |
| **E6** | Điều phối & Việc của tôi (`/my-tasks`)           | `TODO`        | Chưa có `/my-tasks`, `/my-tasks/[id]` và mutation hooks                                                                                                                        |
| **E7** | Socket.IO Sync & Bản đồ Trực tuyến               | `IN PROGRESS` | Đã có Leaflet `/map` (fixture), `lib/socket.ts`, `SocketProvider`, `event-handlers.ts` (dedupe 50 + debounce 300ms + reconnect refetch). Còn nối `/map` với API thật.          |
| **E8** | Thông báo (`/notifications`) & SLA UI            | `TODO`        | Chưa có chuông thông báo thật & `/notifications`                                                                                                                               |
| **E9** | Dashboard Thống kê (`/dashboard`, `/statistics`) | `IN PROGRESS` | Đã có UI `/dashboard` (fixture). Chưa nối API thật và trang `/statistics`                                                                                                      |

---

## E0 — Nền móng, Hạ tầng API & State Management (`S0.4`)

### UI Foundation (M0-18 & M0-19) — **DONE**

- [x] Khởi tạo Next.js 16 (App Router, Tailwind CSS v4, shadcn/ui, Font Inter, Playwright tests).
- [x] Route groups `(auth)` (`/login`, `/register`), `(dashboard)` (`/`, `/dashboard`, `/map`, `/reports/*`), `/components`.
- [x] Shared components (`components/ui/`, `components/layout/`, `components/common/` gồm `DispatchDialog`, `IncidentQueueTable`, `EvidenceUploader`, `ConnectionBanner`, `ConnectionBadge`, `SeverityBadge`, `IncidentStatusBadge`).
- [x] Tầng `services/`, `hooks/`, `types/` cơ bản.

### Hạ tầng Kết nối Backend — **DONE**

- [x] Cài đặt `@tanstack/react-query`, `zustand`, `socket.io-client`, `zod`.
- [x] Tạo & đồng bộ `src/services/api-client.ts`: Tự gắn `Authorization: Bearer <token>`, xử lý refresh token khi `401` (có queue/lock tránh gọi refresh lặp), parse chuẩn lỗi `{ success: false, statusCode, message, error, requestId }`.
- [x] Tạo `src/providers/QueryProvider.tsx` và `src/lib/query-keys.ts`.
- [x] Tạo `src/providers/AuthProvider.tsx` và `src/stores/ui.store.ts` (bộ lọc bản đồ, sự cố đang chọn, trạng thái Socket — không lưu server cache vào Zustand).
- [x] Đồng bộ `src/types/` (`api.ts`, `enums.ts`, `socket-events.ts`) với `docs/04-api/api-contract.md` và Backend mới.

---

## E1 — Xác thực & Bảo vệ Route (`features/auth/`)

- [x] Giao diện `/login` và `/register` + validation form (`features/auth/`).
- [ ] Nối `POST /api/v1/auth/register` trên `/register` (bắt buộc role `REPORTER`, hiển thị lỗi từ API).
- [ ] Nối `POST /api/v1/auth/login`, lưu phiên, gọi `GET /api/v1/auth/me` và điều hướng mặc định theo vai trò.
- [ ] Nối `POST /api/v1/auth/logout` (xóa phiên + ngắt Socket).
- [x] Tạo `src/lib/permissions.ts` (phân quyền route, `BR-09`, menu theo 5 vai trò); còn tích hợp `AppShell` cho `Sidebar`.
- [x] Tạo `src/components/common/RouteGuard.tsx` và trang lỗi `403`/`404` (`ErrorState.tsx`, `not-found.tsx`, `forbidden/page.tsx`) bảo vệ route theo phiên Auth.

---

## E2 — Quản trị Hệ thống (`app/(dashboard)/admin/`)

**Backend đã bàn giao 03/12/2026:** S2.1–S2.3 backend DONE. Payload/query/error và unit picker tại [API contract §3.2–3.3](../../04-api/api-contract.md); ví dụ tích hợp tại [backend README](../../../backend/README.md#e2-admin-api-handoff). FE dùng `/users/unit-options` để chọn unit cho RESPONDER và `includeInactive=true` để quản trị danh mục. Các checkbox UI bên dưới vẫn chưa hoàn thành.

- [ ] Trang `/admin/users`: Danh sách người dùng (lọc role/trạng thái), modal tạo user nội bộ (bắt buộc chọn `Unit` khi role là `RESPONDER`), khóa/mở tài khoản, đổi vai trò.
- [ ] Trang `/admin/incident-types`: Danh sách loại sự cố, tạo/sửa loại sự cố và sắp xếp thứ tự `suggestedUnitTypes`, vô hiệu hóa loại sự cố.

---

## E3 — Báo cáo Reporter & Hàng đợi Cảnh báo (`features/reports/`, `features/alerts/`)

- [x] Giao diện `/reports`, `/reports/new`, `/reports/[id]` với dữ liệu fixture.
- [ ] Tích hợp `POST /api/v1/uploads` cho `EvidenceUploader` (validate JPEG/PNG/WebP, ≤ 5 MB, ≤ 5 ảnh).
- [ ] Nối `/reports/new` với `POST /api/v1/alerts` (xử lý lỗi `429 RATE_LIMIT_EXCEEDED`).
- [ ] Nối `/reports` và `/reports/[id]` với API thật (bỏ fixture).
- [ ] Tạo màn hình hàng đợi `/alerts` và nhập tay `/alerts/new` (`OPERATOR`, `COMMANDER`):
  - [ ] Hàng đợi `NEW` hiển thị thời gian chờ SLA.
  - [ ] Modal kiểm tra cảnh báo trùng (`GET /api/v1/alerts/:id/check-duplicate`).
  - [ ] Action `Confirm` (chọn loại, priority, vị trí), `Dismiss` (bắt buộc `ReasonDialog`), `Merge` (chọn Incident mở).

---

## E4 — Quản lý Sự cố & Timeline (`features/incidents/`)

- [ ] Trang `/incidents`: Bảng danh sách phân trang, tìm kiếm theo mã/tiêu đề, bộ lọc trạng thái/loại/ưu tiên.
- [ ] Trang `/incidents/[id]`:
  - [ ] Chi tiết sự cố, bản đồ mini, danh sách ảnh, danh sách `Dispatches`.
  - [ ] Render nút hành động **hoàn toàn theo `incident.allowedActions`** (Xác nhận, Đóng kèm `resolutionNote`, Hủy kèm `ReasonDialog`, Mở lại `COMMANDER`, Đổi ưu tiên kèm `ReasonDialog`).
  - [ ] Khối Timeline đọc từ `GET /api/v1/incidents/:id/logs` (ẩn với `REPORTER`).

---

## E5 & E6 — Lực lượng, Điều phối & Việc của tôi (`features/units/`, `features/dispatch/`, `features/my-tasks/`)

- [x] UI `DispatchDialog` dùng chung (`components/common/DispatchDialog.tsx`).
- [ ] Trang `/units`: Danh bạ lực lượng, trạng thái (`AVAILABLE`/`BUSY`/`OFFLINE`), nút bật/tắt ca trực, cập nhật tọa độ thủ công.
- [ ] Nối `DispatchDialog` trên `/incidents/[id]` và `/map` với `GET /api/v1/units/suggestions?incidentId=...` (nhóm "Phù hợp nhất" + nhóm "Đơn vị sẵn sàng khác") và `POST /api/v1/dispatches`.
- [ ] Hỗ trợ `POST /api/v1/dispatches/:id/cancel` (thu hồi lệnh kèm `ReasonDialog`).
- [ ] Xây dựng màn hình `/my-tasks` và `/my-tasks/[id]` cho `RESPONDER` (mobile-friendly):
  - [ ] Nút to rõ: `CHẤP NHẬN`, `TỪ CHỐI` (kèm `ReasonDialog`), `ĐANG DI CHUYỂN`, `ĐÃ ĐẾN HIỆN TRƯỜNG`, `HOÀN THÀNH` (kèm nhập `resultNote` + upload ≤ 5 ảnh).

---

## E7 — Socket.IO Sync & Bản đồ Trực tuyến (`providers/SocketProvider.tsx`, `features/map/`)

**Nền tảng BE/FE bổ sung 03/12/2026:** S7.1 backend đã xác thực JWT/rooms/expiry và ngắt socket khi E2 thu hồi phiên. `SocketProvider` dùng `session-lifecycle.ts` để refresh E1 khi token hết hạn, logout khi khóa/đổi quyền/unit; không lặp refresh hoặc reconnect sau cleanup. `.env.example` có NEXT_PUBLIC_SOCKET_URL. Frontend lint/typecheck/build và 28 test liên quan auth/socket/realtime PASS. Xem [hợp đồng và hướng dẫn test](../../../backend/postman/SOCKET.md). E7 vẫn IN PROGRESS vì routing nghiệp vụ/backend E3–E6 và `/map` API thật chưa hoàn tất.

- [x] Bản đồ Leaflet `/map` (dynamic `ssr: false`, tâm TP.HCM `[10.7625, 106.6600]`, gom cụm marker, bộ lọc cục bộ).
- [x] Tạo `src/lib/socket.ts` & `src/providers/SocketProvider.tsx` kết nối bằng access token, cập nhật trạng thái kết nối vào `ui.store.ts`.
- [x] Implement `src/lib/realtime/event-handlers.ts`: khử trùng lặp Set 50 `eventId`, debounce 300ms khi `invalidateQueries`, tự động refetch toàn bộ khi reconnect (`NFR-06`).
- [ ] Nối `/map` với dữ liệu thật từ API (`incidents` mở + `units`) và tự cập nhật qua Socket.IO.

---

## E8 — Thông báo & Cảnh báo SLA (`features/notifications/`)

- [ ] Chuông thông báo trên `Header` hiển thị `unread-count`, danh sách thả xuống và phát âm báo/banner đỏ khi nhận `sla.breached` hoặc cảnh báo `CRITICAL`.
- [ ] Trang `/notifications`: Danh sách thông báo phân trang, đánh dấu đã đọc từng mục & đánh dấu tất cả đã đọc.

---

## E9 — Dashboard & Thống kê (`features/statistics/`)

- [x] Giao diện `/dashboard` (và `/`) với KPI cards, bảng sự cố, phân bố khu vực (dữ liệu fixture).
- [ ] Nối `/dashboard` với `GET /api/v1/statistics/overview`, `sla-breached`, `incidents-by-type`.
- [ ] Tạo trang `/statistics`: Biểu đồ theo loại, theo thời gian (ngày/tuần/tháng) và biểu đồ thời gian phản hồi trung bình (`COMMANDER`, `ADMIN`).
- [ ] Hoàn thiện responsive mobile cho `REPORTER` & `RESPONDER` và chạy Playwright E2E tests.

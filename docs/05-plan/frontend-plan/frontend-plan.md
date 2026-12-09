# SafeOps — Frontend Execution Plan (Next.js App Router + TanStack Query + Socket.IO)

> **Master Plan:** [`../implementation-plan.md`](../implementation-plan.md)  
> **Quy chuẩn bắt buộc:** [`AGENTS.md`](../../../AGENTS.md), [`.agent/rules/20-frontend-nextjs.md`](../../../.agent/rules/20-frontend-nextjs.md), [`.agent/rules/40-realtime-socketio.md`](../../../.agent/rules/40-realtime-socketio.md), [`docs/04-api/api-contract.md`](../../04-api/api-contract.md).

> **Quy tắc cho AI Agent:**
>
> 1. Khi bắt đầu phiên làm việc Frontend, **đọc bảng Progress Tracker** bên dưới để biết màn hình nào mới chỉ là UI fixture và màn hình nào đã nối API thật.
> 2. Khi hoàn thành một đầu việc hoặc Story (đã pass `pnpm lint`, `pnpm typecheck`, `pnpm build`), **bắt buộc đánh dấu `[x]`** vào checklist và cập nhật trạng thái Epic tương ứng.

---

## Progress Tracker (Tổng quan Tiến độ Frontend)

| Epic   | Tên Epic                                         | Trạng thái    | Ghi chú                                                                                                                                                                                                                                                                                                    |
| ------ | ------------------------------------------------ | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **E0** | Nền móng UI & API Client                         | `DONE`        | Đã xong UI Figma M0-18/M0-19 và toàn bộ hạ tầng `api-client`, `QueryProvider`, `AuthProvider`, `query-keys`, `ui.store`, `types` đồng bộ Backend.                                                                                                                                                          |
| **E1** | Auth & Bảo vệ Route                              | `DONE`        | 07/12/2026: đã nối login/register/refresh/logout, gắn `RouteGuard` toàn `(dashboard)` và bổ sung `AppShell` lọc menu `Sidebar` theo 5 vai trò.                                                                                                                                                             |
| **E2** | Admin (`/admin/users`, `/admin/incident-types`)  | `DONE`        | Đã hoàn thiện UI + TanStack Query hooks nối đầy đủ API Backend E2 (`/users`, `/users/unit-options`, `/incident-types?includeInactive=true`).                                                                                                                                                               |
| **E3** | Báo cáo Reporter & Hàng đợi Alerts               | `IN PROGRESS` | Đã có UI `/reports/*` và `/profile`. 09/12/2026: sidebar 256/72px + drawer, lưới/danh sách, dropdown có xác nhận đăng xuất. `/new#location` dùng Leaflet/OSM thật, mặc định UTH Võ Oanh; GPS/ghim/nháp đồng bộ, 13 tests reports/layout PASS. Chưa nối upload/alert API; chưa có `/alerts`, `/alerts/new`. |
| **E4** | Danh sách & Chi tiết Sự cố (`/incidents`)        | `TODO`        | Chưa có `/incidents`, `/incidents/[id]` (mới có bảng mẫu ở Dashboard)                                                                                                                                                                                                                                      |
| **E5** | Lực lượng (`/units`) & Gợi ý Điều phối           | `IN PROGRESS` | Đã có `DispatchDialog` mẫu. Chưa có `/units` và API gợi ý                                                                                                                                                                                                                                                  |
| **E6** | Điều phối & Việc của tôi (`/my-tasks`)           | `TODO`        | Đã có landing `/my-tasks` cho RESPONDER để tránh 404; chưa có danh sách nhiệm vụ, `/my-tasks/[id]` và mutation hooks.                                                                                                                                                                                      |
| **E7** | Socket.IO Sync & Bản đồ Trực tuyến               | `IN PROGRESS` | Có `/map` điều hành (fixture) và `/area-map` cư dân dùng OSM thật, GPS/bán kính/bộ lọc + lớp minh họa tùy chọn. 09/12/2026: 30 tests area/reports/layout/guard PASS. Có hạ tầng Socket; còn nối API nghiệp vụ và nguồn cảnh báo cộng đồng theo quyền.                                                      |
| **E8** | Thông báo (`/notifications`) & SLA UI            | `TODO`        | Chưa có chuông thông báo thật & `/notifications`                                                                                                                                                                                                                                                           |
| **E9** | Dashboard Thống kê (`/dashboard`, `/statistics`) | `IN PROGRESS` | Đã có UI `/dashboard` (fixture). Chưa nối API thật và trang `/statistics`                                                                                                                                                                                                                                  |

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

**Phạm vi sửa route 07/12/2026:** Gắn `RouteGuard` ở layout `(dashboard)` để mọi trang ứng dụng kiểm tra phiên trước khi render; nhóm Reporter (`/`, `/new`, `/[id]`, `/profile`) chỉ dành cho REPORTER. Dashboard/map tiếp tục theo quyền trong `permissions.ts`. Bổ sung trang đích `/my-tasks` cho RESPONDER với thông báo chức năng nhiệm vụ chưa sẵn sàng; không hiển thị danh sách rỗng giả hay thao tác điều phối khi E6/API chưa triển khai. Kiểm thử UI cũ phải khởi tạo phiên tương ứng thay vì mở trang bảo vệ khi anonymous.

- [x] Sửa 3 lỗi route được yêu cầu: anonymous về login, REPORTER bị chặn khỏi dashboard/map, RESPONDER vào `/my-tasks` không còn 404. `lint`, `typecheck`, `build` PASS. 13 tests trong `route-guard.spec.ts` và 8 Reporter tests PASS (21/21 trong lượt chạy cuối). Kiểm thử Chromium → Next production → Nest/PostgreSQL tạm với backend `0fc66c4`: 37/37 checks PASS cho đăng ký, 5 vai trò, redirect, guard, refresh/rotation và logout; không có `pageerror`. Kiểm tra trang RESPONDER ở chiều rộng 320px và ảnh chụp desktop.

Lượt hồi quy toàn frontend đạt 88/89, lỗi còn lại ở selector upload ảnh cũ. Đã sửa selector bằng `main` + role `alert` để không trùng Next route announcer; lượt chạy lại toàn bộ Reporter + route guard đạt 21/21 và kết thúc với exit code 0. Test ID không tồn tại kiểm tra màn hình 404; khi layout stream, HTTP response có thể là 200 trước khi Next render not-found boundary. Chạy Playwright với cấu hình tạm dùng Next server riêng để tránh quá trình teardown webServer bị treo trên môi trường hiện tại. Kết quả lịch sử dưới đây mô tả lần kiểm thử trước khi sửa.

**Kiểm thử lại 07/12/2026:** Backend local không có thay đổi source so với commit E1 `0fc66c4`; frontend dùng working tree hiện tại, gồm các chỉnh sửa chưa commit. Backend: lint/build, 26 unit tests và 20 HTTP/PostgreSQL tests PASS. Frontend: lint/typecheck/build PASS. Bộ Playwright hiện có ghi nhận 75 tests PASS, 1 FAIL ở `reports.spec.ts:48` do selector `.reporter-evidence-uploader` không còn trong shared uploader; sau khi đã xuất đủ 76 kết quả, tiến trình không kết thúc và phải ngắt ở giai đoạn kết thúc chạy test. Không coi đây là một lượt full-suite pass.

Kiểm chứng bổ sung bằng Chromium → Next production → Nest → PostgreSQL 16 tạm thời, không mock auth và không dùng DB dev: **31 checks PASS, 6 FAIL**. Đăng ký thật 201; cả 5 vai trò login/me 200, refresh sau reload 200 và xoay cookie HttpOnly, logout proxy 204 và xóa cookie; không có lỗi JavaScript `pageerror`. Các mục FAIL: anonymous vẫn vào `/dashboard`, `/map`, `/`, `/new` (4); REPORTER vẫn vào `/dashboard` (1); RESPONDER được redirect `/my-tasks` nhưng hiển thị 404 (1). `/profile` chặn anonymous đúng. `RouteGuard` chưa gắn vào dashboard layout, hiện chỉ được dùng ở profile. Route Reporter thực tế là `/`, `/new`, `/[id]`, không phải `/reports/*` như một số mục plan ghi.

Phạm vi GitHub: đã fetch `origin/development`, hiện là `a9fde83`, có thêm Epic 2 và thay đổi auth so với `0fc66c4`. Đã tạo bản sao tạm để đối chiếu; chưa chạy bản mới vì thiếu dependency và yêu cầu cài dependency bị từ chối. Kết quả ở trên chỉ xác nhận backend E1 `0fc66c4` với frontend working tree. Chưa sửa lỗi nghiệp vụ/route trong lượt kiểm thử này; giữ E1 ở `IN PROGRESS`.

- [x] Giao diện `/login` và `/register` + validation form (`features/auth/`).
- [x] Nối `POST /api/v1/auth/register` trên `/register` (bắt buộc role `REPORTER`, hiển thị lỗi từ API).
- [x] Nối `POST /api/v1/auth/login`, lưu phiên, gọi `GET /api/v1/auth/me` và điều hướng mặc định theo vai trò.
- [x] Nối `POST /api/v1/auth/logout` (xóa phiên + ngắt Socket).
- [x] Tạo `src/lib/permissions.ts` (phân quyền route, `BR-09`, menu theo 5 vai trò); còn tích hợp `AppShell` cho `Sidebar`.
- [x] Tạo `src/components/common/RouteGuard.tsx` và trang lỗi `403`/`404` (`ErrorState.tsx`, `not-found.tsx`, `forbidden/page.tsx`) bảo vệ route theo phiên Auth.

**Kiểm chứng tích hợp form Auth (03/12/2026):** `corepack pnpm --dir frontend lint`, `typecheck`, `build` PASS; Playwright `auth.spec.ts`, `auth-session.spec.ts`, `auth-proxy.spec.ts`, `auth-client.spec.ts`: **34 passed**. Kiểm tra DTO đăng ký, email trùng và thử lại, validation theo giới hạn bcrypt, `/me` sau login, redirect nội bộ theo quyền, refresh sau reload và logout. Browser tests dùng mock theo contract; proxy tests mô phỏng envelope backend thật (`error`), không phải kiểm chứng với Nest/PostgreSQL đang chạy. Backend `localhost:3001` chưa phản hồi trong lượt này. Reporter chuyển về `/` theo route hiện có; `/my-tasks` của Responder chờ E6. Đồng bộ root lockfile với các dependency Auth backend đã có trong package.json sau khi pull development.

---

## E2 — Quản trị Hệ thống (`app/(dashboard)/admin/`)

**Backend đã bàn giao 03/12/2026:** S2.1–S2.3 backend DONE. Payload/query/error và unit picker tại [API contract §3.2–3.3](../../04-api/api-contract.md); ví dụ tích hợp tại [backend README](../../../backend/README.md#e2-admin-api-handoff). FE dùng `/users/unit-options` để chọn unit cho RESPONDER và `includeInactive=true` để quản trị danh mục.

- [x] Trang `/admin/users`: Danh sách người dùng phân trang (tìm kiếm tên/email, lọc role/trạng thái), modal tạo/sửa user nội bộ (bắt buộc chọn `Unit` từ `/users/unit-options` khi role là `RESPONDER`), khóa/mở tài khoản (chặn tự khóa chính mình), đổi vai trò (`PATCH /users/:id/role`).
- [x] Trang `/admin/incident-types`: Danh sách loại sự cố (`includeInactive=true`), tạo/sửa loại sự cố, thêm/xóa và sắp xếp thứ tự `suggestedUnitTypes` (`BR-15`), vô hiệu hóa mềm (`DELETE`) & kích hoạt lại (`PATCH`).

---

## E3 — Báo cáo Reporter & Hàng đợi Cảnh báo (`features/reports/`, `features/alerts/`)

- [x] 09/12/2026: nhúng Leaflet/OpenStreetMap thật tại `/new#location`, tâm và ghim mặc định tại UTH cơ sở chính số 2 Võ Oanh (10.8046, 106.7165); địa chỉ từ https://iec.ut.edu.vn/vi/ và tọa độ từ https://www.wikidata.org/wiki/Q10829043. Chọn/kéo ghim, GPS, chọn lại UTH và nháp đồng bộ tọa độ. ResizeObserver cập nhật bản đồ khi layout thay đổi; tile lỗi có thông báo/thử lại và giữ tọa độ. Giữ sơ đồ fixture tại trang chi tiết và mặc định bản đồ Operator. Form mới bỏ tòa nhà mẫu, nháp cũ giữ tọa độ và chuyển sang Vị trí khác. `pnpm lint`, `pnpm typecheck`, `pnpm build` PASS; 13/13 tests reports/layout PASS, gồm GPS, nháp, click/drag ghim, reset UTH, responsive 320–1440px và lỗi tile. Auth/tile giả lập trong test; kiểm tra trình duyệt riêng ngoài sandbox đã tải nền OSM thật (6 tile), ảnh desktop/mobile hiển thị ghim trong khuôn viên UTH. Không có thay đổi API gửi phản ánh.

- [x] 09/12/2026: bỏ thao tác và logic đăng xuất khỏi nội dung `/profile`; dropdown tài khoản mở xác nhận với Hủy/Xác nhận đăng xuất. Chỉ gọi logout sau xác nhận; Hủy/Escape giữ phiên và trả focus về avatar, khóa nút trong lúc gửi. Dùng AuthService hiện có để thu hồi phiên, thông báo lỗi máy chủ và chuyển về login. `pnpm lint`, `pnpm typecheck`, `pnpm build` PASS; 10/10 tests menu/profile PASS với Auth giả lập trên Next production cổng 3101, gồm kiểm tra không gửi logout khi hủy/Escape, chỉ một request sau xác nhận, reload vẫn chưa đăng nhập và profile không còn nút logout. Đã xem ảnh xác nhận ở 390px.

- [x] 09/12/2026: đưa nút đóng/mở sidebar lên cùng hàng, căn giữa dọc với logo SafeOps; bỏ hàng nút riêng. Khi thu gọn, hiển thị nút mở rộng ở đầu rail. `pnpm lint`, `pnpm typecheck`, `pnpm build` PASS; 4 tests layout PASS. Đo Chromium desktop: tâm logo và nút lệch 0px, không chồng lấn; đã xem ảnh sidebar sau sửa. Không thêm hoặc sửa file test cho chỉnh sửa CSS này.

- [x] 09/12/2026: Sidebar Reporter mở 256px mặc định từ 1280px, mặc định icon 72px ở 1024–1279px, cho phép đổi trạng thái và giữ khi điều hướng bằng Next Link; dưới 1024px dùng drawer trượt có focus trap/Escape, bấm ngoài đóng và trả focus về hamburger. Drawer tự đóng khi chuyển lên desktop, tôn trọng reduced motion. Thêm tooltip icon, hotline thu gọn mở danh bạ, lưới/danh sách giữ bộ lọc/phân trang và dòng tiến độ lấy từ fixture, ghi thời điểm dữ liệu mẫu. Số `1900 113 114` do người dùng cung cấp là số mẫu thiết kế có `tel:1900113114`, không khẳng định là hotline của đơn vị; danh bạ PCCC/bảo vệ từng tòa/công an khu vực ghi chưa cấu hình khi chưa có số. `pnpm lint`, `pnpm typecheck`, `pnpm build` PASS; 35/35 tests layout/menu/profile/reports/components/dashboard PASS trên Chromium → Next production 3101 với Auth giả lập. Kiểm tra responsive 320–1920px, ảnh desktop mở/thu gọn + danh sách và drawer 390px; giữ kiểm thử chống xê dịch dropdown.

- [x] 09/12/2026: sửa xê dịch khi mở dropdown tài khoản bằng `modal={false}` tại menu Reporter. Đã quan sát bản cũ ẩn scrollbar 15px, đổi clientWidth 1425→1440 và thêm margin-right 15px vào body. Menu mới không khóa cuộn hoặc thay đổi khoảng bù scrollbar. Kiểm thử Chromium với scrollbar hiện: so sánh chính xác tọa độ/kích thước header, sidebar, lời chào, avatar, thống kê và bộ lọc trước/trong/sau hai vòng mở/đóng ở 1920/1440/1024/390/320px; Escape trả focus, bấm ngoài đóng menu. `pnpm lint`, `pnpm typecheck`, `pnpm build` PASS; 10/10 tests menu/profile PASS trên Next production riêng cổng 3101 với Auth giả lập.

- [x] 09/12/2026: Dropdown avatar Reporter gồm tóm tắt định danh, tài khoản, tùy chỉnh, trợ giúp và đăng xuất. Dùng tên/phone từ Auth; chưa có phoneVerified/căn hộ trong contract nên không hiển thị xác thực hoặc địa chỉ mẫu. Liên kết đến các phần hồ sơ hiện có; Sáng/Tối lưu trên thiết bị bằng next-themes. English hiển thị Sắp có; API avatar/SOS/đổi mật khẩu/thiết bị/kênh thông báo và lưu căn hộ vẫn ngoài phạm vi menu. `pnpm lint`, `pnpm typecheck`, `pnpm build` PASS; Chromium desktop/mobile (320px), Escape/focus, liên kết 4 phần hồ sơ, hướng dẫn, theme sau reload và logout sau reload: 17/17 tests menu/profile/reports PASS với Auth giả lập. Dùng Next production riêng cổng 3101 và cấu hình Playwright tạm không quản lý webServer để tránh teardown treo trên Windows. Lượt toàn bộ trước đó đã xuất 99 kết quả với 3 lỗi kiểm thử do thay đổi menu/selector; sau khi sửa, đã chạy lại 17 ca liên quan và kết thúc exit code 0, không coi lượt toàn bộ là pass.

- [x] 09/12/2026: bỏ ô tìm kiếm trên header Reporter, thay số đếm mục Trang chủ bằng chấm đỏ 8px; giữ bộ lọc báo cáo và số đếm Thông báo. `pnpm lint`, `pnpm typecheck`, `pnpm build` PASS; kiểm tra Chromium trên bản production cổng 3100 với phiên REPORTER giả lập, desktop 1440px và mobile 390px PASS.

- [x] Thiết kế UI `/profile` cho REPORTER: hồ sơ, thông tin cư dân, tùy chọn thông báo, bảo mật và hoạt động cá nhân. Bản xem thử chỉ giữ dữ liệu trong bộ nhớ trang; họ tên/email từ Auth khi có phiên. Chưa có API cập nhật hồ sơ, avatar, mật khẩu hoặc tùy chọn thông báo, không thông báo lưu tài khoản thành công. Đăng xuất dùng Auth hiện có. Thống kê vẫn ghi rõ fixture. Giữ `folder-structure.md` theo yêu cầu người dùng. Kiểm chứng 03/12/2026: lint/typecheck/build PASS; 3 profile tests PASS (validation, reset, thông báo, điều hướng, responsive 1280/390/320). Chạy thêm 8 tests Reporter: 7 PASS, 1 FAIL do selector `.reporter-evidence-uploader` cũ không còn trong shared uploader từ trước, chưa sửa ngoài phạm vi trang profile.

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

- [x] 09/12/2026: bản đồ cư dân `/area-map` dùng Leaflet/OSM thật, mặc định UTH Võ Oanh, GPS/chọn tâm, bán kính 500m/1/3/5km; lớp minh họa lọc loại/trạng thái và đồng bộ danh sách/ghim. Lớp mẫu mặc định tắt; trạng thái chưa có cảnh báo cộng đồng không diễn giải là khu vực an toàn. Sidebar trỏ đúng trang riêng, quyền REPORTER; giữ `/map` dành cho điều hành. Không gọi API incidents/units/users hoặc hiển thị định danh/liên hệ người khác. UI state dùng Zustand, reset khi rời trang để không giữ GPS qua phiên khác. `pnpm lint`, `pnpm typecheck`, `pnpm build` PASS; 30/30 tests area/reports/layout/guard PASS (Auth/tile giả lập). Kiểm tra riêng ngoài sandbox tải 12 tile OSM thật, đã xem ảnh desktop 1440px/mobile 390px; kiểm thử responsive 320–1440px, GPS, chọn tâm, lọc bán kính, chọn ghim, tile lỗi và anonymous/OPERATOR bị chặn.
- [ ] Cung cấp nguồn cảnh báo cộng đồng thực tế đã được duyệt/anonymize cho cư dân; hiện backend chỉ cho REPORTER xem sự cố của chính mình, chưa có API cộng đồng. Không mở rộng quyền hoặc dùng dữ liệu điều hành cho màn hình cư dân.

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

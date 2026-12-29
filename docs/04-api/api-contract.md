# Hợp đồng API (API Contract) — SafeOps REST API

## Số điện thoại tài khoản (29/12/2026)

Khi đăng ký, cập nhật hồ sơ hoặc quản trị tài khoản, số điện thoại nếu cung cấp phải có đúng 10 chữ số ASCII, giữ số 0 đầu. Sai định dạng trả 400 VALIDATION_FAILED. Giữ quy định bỏ trống và xóa bằng null của từng endpoint.

## Mở rộng S1.2 — Google Sign-In (người dùng duyệt 28/12/2026)

- `POST /api/v1/auth/google` public, rate limit chung, body `{ credential: string (1–8192), nonce: string (32–128) }`; không nhận role/userId/email từ client.
- Google SDK backend xác minh signature, aud=`GOOGLE_CLIENT_ID`, iss, exp; bắt buộc sub, email hợp lệ, email_verified=true, nonce khớp. Đăng ký mới chỉ nhận Gmail hoặc Workspace có hd (Google authoritative cho email); email bên thứ ba cần xác minh riêng, trả 401 trong phạm vi này.
- Tìm bằng `users.google_subject`, bao gồm xóa mềm để từ chối khôi phục ngầm. Nếu chưa có subject: email trùng (không phân biệt hoa/thường, kể cả xóa mềm) trả `409 GOOGLE_ACCOUNT_NOT_LINKED`, không tự liên kết; email mới tạo REPORTER/unitId=null trong transaction cùng refresh token. Lần sau giữ role từ DB, không cập nhật email/name theo claim mới.
- `200`: envelope và data `{ accessToken, refreshToken, expiresIn, user }` giống login. `400 VALIDATION_FAILED`, `401 UNAUTHORIZED`, `409 GOOGLE_ACCOUNT_NOT_LINKED`, `503 GOOGLE_AUTH_NOT_CONFIGURED`. Không trả subject/passwordHash/credential.
- Next proxy `GET /api/auth/google`: trả `{ nonce }`, lưu nonce ngẫu nhiên vào HttpOnly SameSite=Lax cookie, TTL 10 phút, no-store. `POST /api/auth/google`: kiểm Origin, nhận `{credential}`, lấy nonce từ cookie đưa upstream; thành công xóa nonce và lưu safeops_refresh, chỉ trả accessToken/expiresIn/user. Refresh token không lộ cho browser JS. Không có redirect callback; giữ nguyên refresh/logout/me.
- Tài khoản Google mới có bcrypt hash của bí mật ngẫu nhiên 256 bit, không trả/gửi/lưu plaintext. Có thể đặt mật khẩu qua forgot/reset email hiện có khi SMTP sẵn sàng; không có mật khẩu mặc định. Liên kết tài khoản cũ không thuộc thay đổi này.

## Nền bản đồ ổn định & Dẫn đường giao thông thời gian thực — S7.5 (người dùng duyệt 24/12/2026)

- **Phạm vi triển khai (`/map` & `/my-tasks/[id]`):** Khắc phục tình trạng một số mạng/trình duyệt bị `tile.openstreetmap.org` chặn nền Đường phố, đồng thời bổ sung lớp phủ mật độ giao thông trực tuyến (Live Traffic Flow) và dẫn đường theo giao thông thời gian thực giữa Lực lượng (`Unit` / GPS thiết bị) và Sự cố (`Incident`) trên trang điều hành `/map` lẫn trang nhiệm vụ hiện trường `/my-tasks/[id]` (`RESPONDER`) thông qua **TomTom API**. Không thay đổi schema CSDL (giữ nguyên các bảng hiện hữu), không thay đổi thuật toán gợi ý Haversine `GET /api/v1/units/suggestions` (`S5.3`).
- **Nền bản đồ Đường phố (`streets`):** Frontend giữ **OpenStreetMap** (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`) làm nguồn Đường phố chính để có dữ liệu đường phố TP.HCM mới nhất, đồng thời **tự động fallback sang Esri World Street Map** (`https://services.arcgisonline.com/arcgis/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}`) khi nguồn chính báo `tileerror` (hiển thị nhãn `Map chính · OpenStreetMap` / `Map dự phòng · Esri`); giữ nguyên tùy chọn chuyển sang nền **Vệ tinh** (`Esri World Imagery`). Nền Đường phố không phụ thuộc `TOMTOM_API_KEY`.
- **Bảo mật khóa TomTom qua Backend Proxy (`/api/v1/routing`):** Khóa `TOMTOM_API_KEY` chỉ khai báo ở `backend/.env` (tuyệt đối không đặt ở `NEXT_PUBLIC_*`, không ghi vào log hoặc thông điệp lỗi trả về client). Toàn bộ 3 endpoint yêu cầu Bearer JWT với vai trò `OPERATOR`, `COMMANDER`, `ADMIN` hoặc `RESPONDER` (chỉ `REPORTER` nhận `403 FORBIDDEN_ROLE`):
  - `GET /api/v1/routing/status`: Trả `200 OK` `{ provider: "TOMTOM", enabled: boolean }` để giao diện bản đồ biết trạng thái cấu hình dịch vụ giao thông mà không phát sinh lỗi 503 hàng loạt khi chưa cấu hình khóa.
  - `GET /api/v1/routing/directions`: Query strict `{ originLat, originLng, destinationLat, destinationLng }`; gọi TomTom Calculate Route (`traffic=true`, `travelMode=car`, `routeType=fastest`, `computeTravelTimeFor=all`), cache bộ nhớ ngắn hạn 45 giây (làm tròn 5 chữ số thập phân `~1.1m`, giới hạn tối đa 200 mục). Trả lộ trình `coordinates` (`[lat, lng][]`), `distanceMeters`, `travelTimeSeconds`, `noTrafficTravelTimeSeconds`, `trafficDelaySeconds`, `congestionLevel` (`CLEAR` | `MODERATE` | `HEAVY`), `departureTime`, `arrivalTime`.
  - `GET /api/v1/routing/traffic-tiles/:z/:x/:y`: Proxy ảnh PNG `256x256` lớp mật độ giao thông TomTom (`relative0`) với kiểm định số nguyên `z` (`6..19`), `x` và `y` (`0..2^z - 1`), cache bộ nhớ 60 giây (tối đa 500 tile), trả `Content-Type: image/png` và `Cache-Control: private, max-age=60`. Frontend tải tile qua `apiClient.requestBlob` kèm Bearer JWT và tự hủy request khi kéo/đóng lớp.
- **Trải nghiệm dẫn đường trên `/map` & `/my-tasks/[id]`:**
  - Trên `/map` (`OPERATOR`, `COMMANDER`, `ADMIN`): Khi chọn một Sự cố, có thể bấm xem lộ trình thực tế của lực lượng đã nhận lệnh điều phối hoặc chọn thử lực lượng sẵn sàng có tọa độ để ước lượng ETA trước khi giao lệnh.
  - Trên `/my-tasks/[id]` (`RESPONDER`): Tại khối _Vị trí hiện trường_, lực lượng hiện trường có thể xem nền Đường phố (kèm fallback Esri) / Vệ tinh, bật lớp phủ `Giao thông`, bấm tính lộ trình & ETA kẹt xe từ **GPS thiết bị hiện tại** hoặc từ **tọa độ ca trực của đơn vị mình** (`GET /api/v1/units/:unitId`) tới tọa độ sự cố, kèm liên kết mở nhanh Google Maps dẫn đường giọng nói trên di động. Khi chưa cấu hình `TOMTOM_API_KEY` hoặc TomTom lỗi (`503 TRAFFIC_ROUTING_UNAVAILABLE`), giao diện hiển thị trạng thái lỗi rõ ràng kèm nút thử lại, tuyệt đối không bịa tuyến đường hoặc ETA giả.

## Cập nhật hồ sơ Reporter — S1.4 / S3.2 (người dùng duyệt 23/12/2026)

- `PATCH /api/v1/auth/me`: JWT, chỉ REPORTER, cập nhật chính tài khoản từ phiên xác thực; không nhận ID từ client. Request chỉ có `fullName?`, `phone?`; ít nhất một trường. `fullName` trim, 1–255 ký tự, không nhận null. `phone` trim, đúng 10 chữ số theo regex `^[0-9]{10}$`; null để xóa. Field lạ (email, role, isActive, unitId, password, id) trả 400 `VALIDATION_FAILED`.
- 200 trả cùng safe profile với `GET /auth/me` (id, email, fullName, phone, role, unitId, isActive), không passwordHash/passwordVersion. Thiếu/sai/hết hạn JWT hoặc tài khoản khóa/xóa trả 401; role khác trả 403 `FORBIDDEN_ROLE`. Kiểm lại active/role dưới khóa User trong transaction, chỉ update hai cột liên hệ. Không thay schema, quyền Admin hoặc thu hồi phiên khi đổi tên/SĐT; các trường định danh/quyền giữ nguyên.
- `/profile`: nút Chỉnh sửa thông tin mở họ tên/SĐT; email readonly, mật khẩu qua form riêng. Lưu/Hủy, validation, pending/chống submit lặp; lỗi giữ dữ liệu để thử lại, thành công đồng bộ profile và tên menu/header từ response máy chủ. Hủy bỏ nội dung chưa lưu. Proxy PATCH cùng origin, strict allowlist, Bearer JWT và response allowlist, `Cache-Control: no-store`.

## Mở rộng mật khẩu — S1.6 / S2.4 (yêu cầu người dùng 22/12/2026)

**Follow-up UI 23/12/2026:** `/change-password` nhận thành công từ API thì hiển thị Sonner “Đã đổi mật khẩu. Vui lòng đăng nhập lại.” và tự chuyển `/login` bằng replace, không dừng ở màn thành công có link Về đăng nhập. Chỉ chuyển khi API thành công; lỗi giữ form để thử lại. Không thay đổi endpoint, payload hoặc cơ chế thu hồi phiên.

**UI cập nhật theo yêu cầu người dùng:** `/profile` (Cá nhân & tài khoản) bỏ thẻ Truy cập nhanh, giữ thông tin cá nhân và form đổi mật khẩu dùng lại `POST /auth/change-password` qua proxy cùng origin. Form nhập mật khẩu hiện tại/mới/xác nhận, hiển thị pending/lỗi; thành công thông báo và yêu cầu đăng nhập lại vì backend thu hồi mọi phiên. Không thêm endpoint hoặc quyền.

**Vị trí Reporter:** `/new` không tự chọn tọa độ/địa chỉ UTH hoặc vị trí sự cố bất kỳ. Người dùng phải chọn ghim/GPS trước khi gửi; các tọa độ gửi REST vẫn theo DTO hiện hành. Nháp cũ có preset UTH phải xác nhận lại vị trí. TP.HCM chỉ là tâm xem ban đầu của bản đồ, không được âm thầm gửi làm địa điểm sự cố. `/area-map` bỏ preset UTH, dùng khung nhìn TP.HCM và GPS/chọn tâm thủ công. Không thay đổi dữ liệu các báo cáo đã gửi.

- `POST /auth/change-password`: JWT, cả 5 role; `{currentPassword,newPassword}`. Thành công 200 `{changed:true}`; sai mật khẩu hiện tại trả 422 `CURRENT_PASSWORD_INVALID`; mật khẩu mới trùng trả 422 `PASSWORD_UNCHANGED`.
- `POST /auth/forgot-password`: public, `{email}`. Trả 202 `{accepted:true}` giống nhau cho email không tồn tại, khóa, đã xóa và email hợp lệ. Khi SMTP chưa cấu hình, luôn trả 503 `PASSWORD_EMAIL_UNAVAILABLE` trước khi tra email; không giả báo gửi mail. Không trả token/link. Cooldown mỗi tài khoản 60 giây; giới hạn IP 3 request/phút.
- `POST /auth/reset-password`: public, `{token,newPassword}`; 200 `{changed:true}`. Token ngẫu nhiên 32 byte, chỉ lưu SHA-256, hạn 15 phút, dùng một lần; yêu cầu mới thay token cũ. Sai/hết hạn/đã dùng hoặc tài khoản bị khóa/xóa trả cùng 422 `PASSWORD_RESET_INVALID`. Token nằm trong fragment `/reset-password#token=...`, được client gỡ khỏi URL ngay và chỉ gửi bằng POST body.
- `POST /users/:id/reset-password`: chỉ ADMIN, `{currentPassword,newPassword}`; currentPassword là mật khẩu của Admin đang thao tác. Target phải tồn tại và active; 404 nếu không có/soft-delete, 422 `ACCOUNT_INACTIVE` nếu khóa. Thành công 200 `{changed:true}`. Không trả hoặc gửi mật khẩu qua email.
- Mật khẩu mới giữ quy tắc hiện hành: ít nhất 8 ký tự, tối đa 72 byte UTF-8, không trim; DTO strict. Change/reset/admin-reset giới hạn IP 5 request/phút. Các response `Cache-Control: no-store`.
- Thay mật khẩu + tăng `users.password_version` + thu hồi mọi refresh token + vô hiệu reset token nằm trong một transaction; khóa User trước ResetToken/RefreshToken, nhiều User theo ID tăng dần. JWT mới có `pv`; token cũ không pv chỉ hợp lệ khi password_version=0. Login kiểm lại phiên bản mật khẩu dưới khóa User để tránh login bằng mật khẩu cũ sau reset.
- Sau commit phát sự kiện nội bộ hiện hữu `user.sessions-invalidated` với reason `PASSWORD_CHANGED`; Socket `session.invalidated` dùng reason này. Không tự đăng nhập sau reset; frontend xóa cookie/phiên và yêu cầu đăng nhập lại. Không thêm sự kiện nghiệp vụ mới.
- SMTP là dependency tích hợp: cấu hình host/port/user/password/from và PUBLIC_APP_URL; bắt buộc TLS/STARTTLS và HTTPS ở production. Gửi sau commit, lỗi gửi ghi log tổng quát không chứa token/email/password. Không cam kết delivery/retry bền vững; người dùng có thể yêu cầu lại sau cooldown.

**Đọc file này khi:** phát triển Controller/DTO ở backend, viết API client/hooks ở frontend, hoặc kiểm thử API.

**Nguồn yêu cầu:** [`overview.md`](../00-requirements/overview.md), [`roles-permissions.md`](../00-requirements/roles-permissions.md), [`user-stories.md`](../00-requirements/user-stories.md), [`incident-state-machine.md`](../02-architecture/incident-state-machine.md), [`erd.md`](../03-database/erd.md).

---

## 1. Nguyên tắc thiết kế chung

1. **Giao thức & Tiền tố:**
   - Mọi endpoint có tiền tố: `/api/v1`
   - Chuẩn dữ liệu trao đổi: `application/json` (trừ upload file dùng `multipart/form-data`).
   - Múi giờ: Tất cả timestamp gửi và nhận đều theo định dạng **ISO 8601 UTC** (ví dụ: `2026-11-24T08:00:00.000Z`).
2. **Xác thực & Ủy quyền:**
   - Người dùng đăng nhập gửi Header: `Authorization: Bearer <access_token>`.
   - Nguồn tự động gửi Header: `x-api-key: <ALERT_API_KEY>`.
   - Mọi phân quyền được kiểm tra chặt chẽ ở backend (FR-AUTH-05).
3. **Quy chuẩn mã HTTP:**
   - `200 OK`: Thành công với phương thức GET, PUT, PATCH.
   - `201 Created`: Tạo mới thành công (POST).
   - `204 No Content`: Xóa thành công hoặc không có dữ liệu trả về.
   - `400 Bad Request`: Sai định dạng đầu vào (DTO validation lỗi).
   - `401 Unauthorized`: Chưa xác thực hoặc token không hợp lệ / hết hạn.
   - `403 Forbidden`: Không có quyền truy cập (`FORBIDDEN_ROLE` hoặc `FORBIDDEN_SCOPE`).
   - `404 Not Found`: Không tìm thấy tài nguyên.
   - `409 Conflict`: Vi phạm nghiệp vụ chuyển trạng thái hoặc tranh chấp phiên bản (`INVALID_TRANSITION`, `CONCURRENT_MODIFICATION`, ...).
   - `422 Unprocessable Entity`: Dữ liệu vi phạm ràng buộc nghiệp vụ (thiếu lý do bắt buộc, chưa nhập giải pháp khi đóng...).
   - `429 Too Many Requests`: Vượt quá giới hạn tần suất gọi API (Rate limit).
   - `500 Internal Server Error`: Lỗi máy chủ không mong muốn.

---

## 2. Định dạng phản hồi chuẩn

> Đồng bộ trực tiếp với `TransformInterceptor` (`backend/src/common/interceptors/transform.interceptor.ts`) và `AllExceptionsFilter` (`backend/src/common/filters/all-exceptions.filter.ts`).

### 2.1 Phản hồi đơn lẻ thành công (Single Response)

```json
{
  "success": true,
  "statusCode": 200,
  "data": { ... },
  "timestamp": "2026-11-24T08:00:00.000Z",
  "requestId": "c1f3d2a4-5e6f-47a8-9b0c-1d2e3f4a5b6c"
}
```

### 2.2 Phản hồi danh sách có phân trang (Paginated Response)

Áp dụng cho mọi danh sách hỗ trợ query `page` (mặc định 1) và `limit` (mặc định 20, tối đa 100).

```json
{
  "success": true,
  "statusCode": 200,
  "data": [ ... ],
  "meta": {
    "total": 120,
    "page": 1,
    "limit": 20,
    "totalPages": 6
  },
  "timestamp": "2026-11-24T08:00:00.000Z",
  "requestId": "c1f3d2a4-5e6f-47a8-9b0c-1d2e3f4a5b6c"
}
```

### 2.3 Phản hồi lỗi chuẩn (Error Response)

- Trường `error` chứa mã lỗi dạng chuỗi chuẩn hóa (ví dụ: `VALIDATION_FAILED`, `UNAUTHORIZED`, `FORBIDDEN_ROLE`, `NOT_FOUND`, `INVALID_TRANSITION`, `CONCURRENT_MODIFICATION`).
- Trường `message` có thể là `string` hoặc `string[]` (khi `ValidationPipe` trả về danh sách lỗi kiểm tra DTO).

```json
{
  "success": false,
  "statusCode": 409,
  "message": "Không thể chuyển trạng thái sự cố từ RESOLVED sang DISPATCHED.",
  "error": "INVALID_TRANSITION",
  "requestId": "c1f3d2a4-5e6f-47a8-9b0c-1d2e3f4a5b6c",
  "timestamp": "2026-11-24T08:00:00.000Z",
  "path": "/api/v1/incidents/a1b2c3d4/status"
}
```

---

## 3. Danh mục Endpoint

### 3.1 Xác thực (`/api/v1/auth`)

| Phương thức | Đường dẫn               | Vai trò       | Mô tả                                       |
| ----------- | ----------------------- | ------------- | ------------------------------------------- |
| `POST`      | `/api/v1/auth/register` | Public        | Đăng ký tài khoản người báo cáo (REPORTER)  |
| `POST`      | `/api/v1/auth/login`    | Public        | Đăng nhập tài khoản & nhận JWT token        |
| `POST`      | `/api/v1/auth/refresh`  | Public        | Làm mới access token bằng refresh token     |
| `POST`      | `/api/v1/auth/logout`   | Authenticated | Đăng xuất và thu hồi refresh token hiện tại |
| `GET`       | `/api/v1/auth/me`       | Authenticated | Lấy thông tin tài khoản đang đăng nhập      |

---

### 3.2 Quản trị người dùng (`/api/v1/users`)

**E2 payload/handoff:** `GET /users?page=1&limit=20&role=RESPONDER&isActive=false&search=...` trả envelope phân trang §2.2; tìm tên/email không phân biệt hoa thường. `POST /users` nhận `email`, `password` (8 ký tự, tối đa 72 byte UTF-8), `fullName`, `phone?`, `role`, `unitId?`. Email trim/lowercase qua UsersService; trùng trả `409 EMAIL_ALREADY_EXISTS`. `PATCH /users/:id` chỉ nhận `fullName?`, `phone?` (null để xóa), `unitId?`; email/password/role/status phải bị từ chối ở endpoint này. `PATCH /users/:id/role` nhận `role`, `unitId?`; RESPONDER phải thuộc unit tồn tại, chưa xóa mềm, vai trò khác phải có unitId null/không gửi. `PATCH /users/:id/status` nhận boolean thật `isActive`; tự khóa trả `422 SELF_LOCK_FORBIDDEN`. UUID sai trả 400, user chưa tồn tại/đã xóa trả 404. Response user là allowlist hồ sơ E1 + createdAt/updatedAt, không password/hash/token; ADMIN được quản lý phone trong danh bạ nội bộ, BR-09 vẫn áp dụng khi trả liên hệ Reporter trong nghiệp vụ sự cố.

Role, khóa tài khoản hoặc đổi unit của RESPONDER được lưu cùng việc revoke mọi refresh token trong một transaction; sau commit phát `user.sessions-invalidated` (`eventId`, `occurredAt`, `userId`, `reason`: ROLE_CHANGED/ACCOUNT_LOCKED/UNIT_CHANGED). RealtimeModule/S7.1 hiện lắng nghe, gửi control event `session.invalidated` rồi ngắt room `user:{userId}`; FE logout theo E1. JWT REST đọc trạng thái/role/unit hiện tại từ DB theo E1. Mở khóa không phục hồi token đã revoke. `GET /users/unit-options` (ADMIN) trả danh sách `{id,name,type}` chưa xóa để FE chọn unit, không triển khai CRUD units của E5. Hợp đồng socket và cách kiểm thử tại [realtime events](../02-architecture/realtime-events.md#21-nền-tảng-socket-phục-vụ-nghiệm-thu-e2) và [socket acceptance](../../backend/postman/SOCKET.md).

**S2.2 — Định danh UUID:** UUID trong URL và `unitId` không phân biệt chữ hoa/thường. Kiểm tra tự khóa dựa trên ID của tài khoản đã đọc và khóa trong transaction; mọi biến thể của UUID chính mình đều trả `422 SELF_LOCK_FORBIDDEN`, không sửa dữ liệu, thu hồi phiên hoặc phát sự kiện. Payload sự kiện và room dùng ID chuẩn từ database. Gửi lại cùng role/unit (kể cả `unitId` khác cách viết hoa/thường) không phải thay đổi quyền và không thu hồi phiên; đặt lại `isActive: true` cho tài khoản đang hoạt động cũng không thu hồi phiên.

| Phương thức | Đường dẫn                    | Vai trò | Mô tả                                                    |
| ----------- | ---------------------------- | ------- | -------------------------------------------------------- |
| `GET`       | `/api/v1/users`              | ADMIN   | Lấy danh sách người dùng (lọc theo role, status)         |
| `GET`       | `/api/v1/users/unit-options` | ADMIN   | Danh sách đơn vị để gán RESPONDER (`id`, `name`, `type`) |
| `POST`      | `/api/v1/users`              | ADMIN   | Tạo tài khoản người dùng nội bộ                          |
| `GET`       | `/api/v1/users/:id`          | ADMIN   | Xem chi tiết thông tin người dùng                        |
| `PATCH`     | `/api/v1/users/:id`          | ADMIN   | Cập nhật thông tin (tên, sđt, đơn vị)                    |
| `PATCH`     | `/api/v1/users/:id/role`     | ADMIN   | Phân lại vai trò người dùng                              |
| `PATCH`     | `/api/v1/users/:id/status`   | ADMIN   | Khóa / Kích hoạt tài khoản (`is_active`)                 |

---

### 3.3 Danh mục loại sự cố (`/api/v1/incident-types`)

**E2 payload/handoff:** mặc định `GET /incident-types` trả mảng đang hoạt động, thứ tự `displayOrder`, `code`, `id`; ADMIN có thể gửi `isActive=false` hoặc `includeInactive=true` để quản trị, vai trò khác bị 403 khi xin dữ liệu không hoạt động. GET chi tiết loại không hoạt động chỉ ADMIN xem. POST nhận `code` (1–50 ký tự A–Z/0–9/_), `name` (1–100), `description?`, `suggestedUnitTypes` (mảng enum UnitType không trùng, giữ nguyên thứ tự), `displayOrder?` (số nguyên ≥0), `isActive?` (boolean). PATCH nhận các trường tương tự, đều optional; `description: null` xóa mô tả. Trùng code trả `409 INCIDENT_TYPE_CODE_EXISTS`. DELETE là alias vô hiệu hóa, trả 204 và giữ nguyên bản ghi/liên kết lịch sử; PATCH `{isActive:false}` trả bản ghi. UUID/DTO sai trả 400; không tồn tại trả 404.

**S2.3 — Ràng buộc dữ liệu:** `code` và `name` được trim; tên/mô tả chứa ký tự NUL (`U+0000`, PostgreSQL không lưu được) bị từ chối bằng `400 VALIDATION_FAILED` ở cả POST và PATCH. `description: null` vẫn hợp lệ để xóa mô tả. Mã loại sự cố duy nhất trên cả danh mục đang hoạt động và đã vô hiệu hóa; tạo/sửa đồng thời trùng mã trả `409 INCIDENT_TYPE_CODE_EXISTS` cho request xung đột, không ghi một phần các trường còn lại. DELETE lặp lại trên loại đã vô hiệu hóa vẫn trả 204; các cảnh báo/sự cố đang tham chiếu giữ nguyên liên kết. Kích hoạt lại dùng cùng ID. Mảng `suggestedUnitTypes: []` hợp lệ khi không có chuyên môn gợi ý.

| Phương thức | Đường dẫn                    | Vai trò       | Mô tả                                      |
| ----------- | ---------------------------- | ------------- | ------------------------------------------ |
| `GET`       | `/api/v1/incident-types`     | Authenticated | Lấy danh sách loại sự cố đang hoạt động    |
| `GET`       | `/api/v1/incident-types/:id` | Authenticated | Chi tiết loại sự cố                        |
| `POST`      | `/api/v1/incident-types`     | ADMIN         | Tạo mới loại sự cố                         |
| `PATCH`     | `/api/v1/incident-types/:id` | ADMIN         | Sửa loại sự cố (tên, nhóm lực lượng gợi ý) |
| `DELETE`    | `/api/v1/incident-types/:id` | ADMIN         | Vô hiệu hóa (is_active = false)            |

---

### 3.4 Tiếp nhận cảnh báo (`/api/v1/alerts`)

**Bổ sung phục vụ kiểm tra ảnh cảnh báo (15/12/2026, theo yêu cầu người dùng):** `GET /alerts/:id` thực thi quyền đã nêu trong bảng: OPERATOR/COMMANDER đọc cảnh báo chưa xóa mềm; REPORTER chỉ đọc cảnh báo của mình. Chi tiết trả metadata `attachments` (id, filePath, originalName, fileSize, mimeType), không trả thông tin liên hệ nội bộ. `GET /uploads/:id` bổ sung đọc ảnh Reporter đã liên kết với Alert chưa xóa mềm cho OPERATOR/COMMANDER; backend tra chủ sở hữu từ quan hệ Alert–Attachment, không nhận owner từ client. Không mở quyền này cho ADMIN, RESPONDER hoặc REPORTER khác; upload chưa liên kết vẫn chỉ người tải được đọc. Ảnh trả `Cache-Control: private, no-store`; các quyền ảnh Dispatch hiện hữu giữ nguyên. Không thêm endpoint hoặc schema.

| Phương thức | Đường dẫn                            | Vai trò                                          | Mô tả                                         |
| ----------- | ------------------------------------ | ------------------------------------------------ | --------------------------------------------- |
| `POST`      | `/api/v1/alerts`                     | REPORTER                                         | Gửi báo cáo của chính mình                    |
| `POST`      | `/api/v1/alerts/manual`              | OPERATOR, COMMANDER                              | Nhập tay, có thể xác nhận ngay                |
| `POST`      | `/api/v1/alerts/automated`           | API Key (`x-api-key`)                            | Nguồn tự động (cảm biến, camera) gửi cảnh báo |
| `GET`       | `/api/v1/alerts`                     | OPERATOR, COMMANDER                              | Lấy hàng đợi cảnh báo (chờ xác nhận)          |
| `GET`       | `/api/v1/alerts/my-reports`          | REPORTER                                         | Lấy danh sách báo cáo do tài khoản tự gửi     |
| `GET`       | `/api/v1/alerts/:id`                 | OPERATOR, COMMANDER, REPORTER (chỉ xem của mình) | Chi tiết cảnh báo                             |
| `POST`      | `/api/v1/alerts/:id/confirm`         | OPERATOR                                         | Xác nhận cảnh báo -> Tạo sự cố (Incident)     |
| `POST`      | `/api/v1/alerts/:id/dismiss`         | OPERATOR                                         | Loại bỏ cảnh báo (bắt buộc kèm lý do)         |
| `POST`      | `/api/v1/alerts/:id/merge`           | OPERATOR                                         | Gộp cảnh báo vào sự cố đang hoạt động         |
| `GET`       | `/api/v1/alerts/:id/check-duplicate` | OPERATOR, COMMANDER                              | Kiểm tra các sự cố tương đồng lân cận         |

---

### 3.5 Quản lý sự cố (`/api/v1/incidents`)

| Phương thức | Đường dẫn                        | Vai trò                                                                            | Mô tả                                            |
| ----------- | -------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------ |
| `GET`       | `/api/v1/incidents`              | OPERATOR, COMMANDER, ADMIN; RESPONDER (giao cho mình); REPORTER (báo cáo của mình) | Danh sách sự cố (lọc, phân trang)                |
| `POST`      | `/api/v1/incidents`              | OPERATOR, COMMANDER                                                                | Tạo sự cố trực tiếp (không qua cảnh báo)         |
| `GET`       | `/api/v1/incidents/:id`          | Theo quyền xem sự cố                                                               | Chi tiết sự cố kèm dispatches, allowedActions    |
| `PATCH`     | `/api/v1/incidents/:id`          | OPERATOR, COMMANDER                                                                | Cập nhật thông tin cơ bản (tiêu đề, loại, mô tả) |
| `PATCH`     | `/api/v1/incidents/:id/priority` | OPERATOR, COMMANDER                                                                | Thay đổi mức ưu tiên (bắt buộc lý do)            |
| `POST`      | `/api/v1/incidents/:id/confirm`  | OPERATOR, COMMANDER                                                                | Xác nhận sự cố (nếu tạo trực tiếp ở `NEW`)       |
| `POST`      | `/api/v1/incidents/:id/close`    | OPERATOR, COMMANDER                                                                | Đóng sự cố (bắt buộc ghi nhận kết quả xử lý)     |
| `POST`      | `/api/v1/incidents/:id/cancel`   | OPERATOR, COMMANDER                                                                | Hủy sự cố (bắt buộc kèm lý do)                   |
| `POST`      | `/api/v1/incidents/:id/reopen`   | COMMANDER                                                                          | Mở lại sự cố đã hoàn thành/đóng                  |
| `GET`       | `/api/v1/incidents/:id/logs`     | OPERATOR, COMMANDER, ADMIN; RESPONDER (được giao); không REPORTER                  | Lấy toàn bộ timeline/nhật ký nội bộ              |

---

### 3.6 Quản lý lực lượng (`/api/v1/units`)

**E5 — contract triển khai (13/12/2026):** `GET /units?page=1&limit=20&type=SECURITY&status=AVAILABLE&search=...` dùng envelope phân trang §2.2, sắp xếp tên rồi ID; `search` tìm tên/khu vực không phân biệt hoa thường. POST nhận `name`, `type`, `area?`, `contactInfo?`, `latitude?`, `longitude?`; trạng thái ban đầu luôn OFFLINE, không nhận `status`, `id` hoặc `version`. PATCH thông tin chỉ nhận `name?`, `type?`, `area?`, `contactInfo?` và `version` bắt buộc; không nhận trạng thái hoặc tọa độ. Tên trim, dài 1–255; chuỗi không chứa NUL; tọa độ JSON number, tối đa 7 chữ số thập phân, latitude [-90,90], longitude [-180,180]. Tọa độ phải có đủ cặp, hoặc cả hai null để xóa. PATCH rỗng (chỉ version) trả 400. Không có DELETE; bản ghi đã xóa mềm trả 404.

Mỗi bản ghi trả `id`, `name`, `type`, `status`, `area`, `contactInfo`, `latitude`, `longitude`, `version`, `createdAt`, `updatedAt`, `allowedActions`. Detail bổ sung `members` chỉ gồm ID/tên/trạng thái hoạt động của RESPONDER thuộc đơn vị; không trả password/hash/token. Frontend chỉ render nút từ `allowedActions`; metadata danh sách có `allowedActions` cho thao tác CREATE ngay cả khi danh sách rỗng. Mutation kiểm tra expected `version` dưới khóa Unit và UPDATE có điều kiện id+version; version lệch trả `409 CONCURRENT_MODIFICATION`. Sự kiện `unit.updated` chỉ phát sau commit và chỉ có payload tối thiểu theo realtime contract.

`GET /units/suggestions?incidentId=<UUID>` trả `{incidentId, data:[...]}` trong envelope chuẩn. Incident lấy qua service E4, kiểm tra quyền đọc. Chỉ lấy Unit AVAILABLE, chưa xóa mềm; ưu tiên thứ tự `incidentType.suggestedUnitTypes`, sau đó Haversine mét, rồi tên/ID để ổn định. Mỗi dòng có Unit fields, `distanceMeters` (number hoặc null), `recommended`, `groupLabel` ("Phù hợp nhất" / "Đơn vị sẵn sàng khác"). Đơn vị thiếu một trong hai tọa độ vẫn được liệt kê với khoảng cách null, xếp cuối trong cùng nhóm chuyên môn; không bịa vị trí. Incident không có/đã xóa trả 404; UUID sai trả 400. Gợi ý là snapshot, không tạo Dispatch hoặc đặt BUSY; E6 phải kiểm tra lại Unit dưới khóa khi giao lệnh. FE hiển thị gợi ý chỉ đọc ở E5; giao lệnh được tích hợp khi producer E6 sẵn sàng.

| Phương thức | Đường dẫn                    | Vai trò                                             | Mô tả                                       |
| ----------- | ---------------------------- | --------------------------------------------------- | ------------------------------------------- |
| `GET`       | `/api/v1/units`              | OPERATOR, COMMANDER, ADMIN                          | Danh sách lực lượng & trạng thái            |
| `GET`       | `/api/v1/units/suggestions`  | OPERATOR, COMMANDER                                 | Gợi ý lực lượng sẵn sàng theo vị trí sự cố  |
| `GET`       | `/api/v1/units/:id`          | OPERATOR, COMMANDER, ADMIN; RESPONDER (đơn vị mình) | Chi tiết lực lượng                          |
| `POST`      | `/api/v1/units`              | ADMIN, OPERATOR                                     | Thêm mới lực lượng                          |
| `PATCH`     | `/api/v1/units/:id`          | ADMIN, OPERATOR                                     | Cập nhật thông tin lực lượng                |
| `PATCH`     | `/api/v1/units/:id/status`   | RESPONDER (đơn vị mình), OPERATOR, COMMANDER        | Cập nhật trạng thái `AVAILABLE` / `OFFLINE` |
| `PATCH`     | `/api/v1/units/:id/location` | RESPONDER (đơn vị mình), OPERATOR                   | Cập nhật vị trí thủ công                    |

**Quyền chốt E5 — 13/12/2026:** theo quyết định người dùng, giữ quyền status/location trong bảng trên; mở GET detail cho RESPONDER đúng `unitId` (không mở danh bạ/suggestions cho RESPONDER). ADMIN không đổi ca trực/vị trí; COMMANDER không tạo/sửa danh bạ hoặc cập nhật vị trí. PATCH thông tin **không nhận latitude/longitude** để tránh đi vòng quyền location; POST có thể đặt vị trí ban đầu. Status/location yêu cầu `version` như PATCH thông tin; location bắt buộc đủ cặp hoặc cả hai null. BUSY hoặc tồn tại Dispatch ASSIGNED/ACCEPTED/EN_ROUTE/ON_SCENE chặn đổi ca với `409 UNIT_HAS_ACTIVE_DISPATCH`; không khóa ngược Dispatch sau Unit. Kiểm tra Dispatch qua service sở hữu, transaction ca trực khóa Unit; producer E6 phải khóa Unit trước khi ghi lệnh/thay đổi tính khả dụng. GET list meta `allowedActions` chỉ chứa CREATE cho ADMIN/OPERATOR. Mỗi Unit trả UPDATE cho ADMIN/OPERATOR, UPDATE_LOCATION theo quyền; SET_AVAILABLE/SET_OFFLINE chỉ khi đúng quyền, trạng thái và không có lệnh active. Sự kiện emit sau commit; listener lỗi được ghi log, không biến một transaction đã commit thành HTTP rollback giả.

---

### 3.7 Điều phối lực lượng (`/api/v1/dispatches`)

**E6 — contract triển khai (13/12/2026):** theo lựa chọn của người dùng, version là tùy chọn để tương thích payload hiện có. `POST /dispatches` nhận `incidentId`, `unitId`, `instruction?` (tối đa 10.000 ký tự), `incidentVersion?`, `unitVersion?`; trả 201. Mỗi request tạo đúng một lệnh. Các action nhận `version?` của Dispatch; decline/cancel bắt buộc `reason` không rỗng (thiếu trả 422 REASON_REQUIRED), done nhận `resultNote?` và `attachmentIds?` (tối đa 5 UUIDv7 không trùng). Sai kiểu/field dư trả 400. Không gửi version vẫn được bảo vệ bằng row lock và UPDATE có điều kiện id+version; version được gửi mà lệch trả 409 CONCURRENT_MODIFICATION.

`GET /dispatches/my-tasks?page=1&limit=20&status=...` phân trang trong phạm vi Unit hiện tại của RESPONDER, mới nhất trước (assignedAt rồi id); không nhận unitId từ client. GET detail và các action trả allowlist: id, incidentId, unitId, status, instruction, các mốc thời gian, version, resultNote/declineReason/cancelReason, attachments, allowedActions; tóm tắt Incident chỉ gồm mã/tiêu đề/loại/priority/trạng thái/vị trí và Unit chỉ gồm id/name/type/status. Không trả raw User/Unit, số điện thoại Reporter hoặc nhật ký nội bộ. RESPONDER xem được cả lệnh đã kết thúc của Unit mình; role sai trả 403 FORBIDDEN_ROLE, Unit khác trả 403 FORBIDDEN_SCOPE, bản ghi không có/đã xóa mềm trả 404. allowedActions của RESPONDER đúng Unit là ACCEPT/DECLINE, EN_ROUTE, ON_SCENE hoặc DONE theo trạng thái; OPERATOR/COMMANDER chỉ có CANCEL khi lệnh active.

Giao lệnh chỉ cho Incident CONFIRMED/DISPATCHED/IN_PROGRESS và Unit AVAILABLE chưa có lệnh active; gợi ý E5 là snapshot nên kiểm tra lại dưới khóa. Mọi mutation dùng cùng transaction và thứ tự INCIDENT → DISPATCH → UNIT; không khóa ngược Dispatch từ thao tác ca trực E5. Kết thúc lệnh chỉ giải phóng Unit khi hết active; Incident suy diễn bằng hàm dùng chung trên toàn bộ lệnh chưa xóa mềm, giữ mốc lần đầu/SLA và không tự CLOSED. Ghi audit cùng manager; lỗi audit rollback mọi dữ liệu/version, không emit. Domain events và thông báo giao/từ chối/hoàn tất/thu hồi chỉ phát sau commit; notification.created chỉ sau khi lưu notification.

Ảnh DONE phải là upload R2 của chính người gửi; backend tra metadata từ storage, không tin metadata/đường dẫn client. Liên kết dispatch_attachments nằm trong transaction DONE. GET /uploads/:id giữ quyền người tải và bổ sung đọc ảnh đã liên kết cho OPERATOR/COMMANDER hoặc RESPONDER đúng Unit của Dispatch chưa xóa mềm; vai trò khác không được mở rộng quyền. Không thêm bảng, endpoint hoặc quyền quản trị mới. Bucket chưa cấu hình/lỗi trả 503, upload không thuộc người gửi/không có trả 404; transaction DONE không ghi một phần nếu ảnh không hợp lệ.

| Phương thức | Đường dẫn                         | Vai trò                                           | Mô tả                                   |
| ----------- | --------------------------------- | ------------------------------------------------- | --------------------------------------- |
| `POST`      | `/api/v1/dispatches`              | OPERATOR, COMMANDER                               | Giao lệnh điều phối cho một lực lượng   |
| `GET`       | `/api/v1/dispatches/my-tasks`     | RESPONDER                                         | Lấy danh sách lệnh giao cho đơn vị mình |
| `GET`       | `/api/v1/dispatches/:id`          | OPERATOR, COMMANDER, RESPONDER (đơn vị nhận lệnh) | Chi tiết lệnh điều phối                 |
| `POST`      | `/api/v1/dispatches/:id/accept`   | RESPONDER (đơn vị nhận lệnh)                      | Chấp nhận lệnh điều phối                |
| `POST`      | `/api/v1/dispatches/:id/decline`  | RESPONDER (đơn vị nhận lệnh)                      | Từ chối lệnh (bắt buộc kèm lý do)       |
| `POST`      | `/api/v1/dispatches/:id/en-route` | RESPONDER (đơn vị nhận lệnh)                      | Báo đang di chuyển đến hiện trường      |
| `POST`      | `/api/v1/dispatches/:id/on-scene` | RESPONDER (đơn vị nhận lệnh)                      | Báo đã tới hiện trường                  |
| `POST`      | `/api/v1/dispatches/:id/done`     | RESPONDER (đơn vị nhận lệnh)                      | Báo hoàn thành xử lý                    |
| `POST`      | `/api/v1/dispatches/:id/cancel`   | OPERATOR, COMMANDER                               | Thu hồi / hủy lệnh điều phối            |

---

### 3.8 Đính kèm & Tải file (`/api/v1/uploads`)

| Phương thức | Đường dẫn             | Vai trò                                   | Mô tả                                    |
| ----------- | --------------------- | ----------------------------------------- | ---------------------------------------- |
| `POST`      | `/api/v1/uploads`     | Authenticated                             | Tải lên 1 ảnh hiện trường (giới hạn 5MB) |
| `GET`       | `/api/v1/uploads/:id` | Authenticated (theo phạm vi ảnh tại §4.5) | Đọc ảnh đã tải qua backend               |

---

### 3.9 Thông báo (`/api/v1/notifications`)

| Phương thức | Đường dẫn                             | Vai trò       | Mô tả                               |
| ----------- | ------------------------------------- | ------------- | ----------------------------------- |
| `GET`       | `/api/v1/notifications`               | Authenticated | Danh sách thông báo của cá nhân     |
| `GET`       | `/api/v1/notifications/unread-count`  | Authenticated | Đếm số thông báo chưa đọc           |
| `PATCH`     | `/api/v1/notifications/:id/read`      | Authenticated | Đánh dấu một thông báo là đã đọc    |
| `POST`      | `/api/v1/notifications/mark-all-read` | Authenticated | Đánh dấu tất cả thông báo là đã đọc |

---

### 3.10 Thống kê & Dashboard (`/api/v1/statistics`)

| Phương thức | Đường dẫn                               | Vai trò                    | Mô tả                                      |
| ----------- | --------------------------------------- | -------------------------- | ------------------------------------------ |
| `GET`       | `/api/v1/statistics/overview`           | OPERATOR, COMMANDER, ADMIN | Số liệu tổng quan (thẻ card dashboard)     |
| `GET`       | `/api/v1/statistics/incidents-by-type`  | OPERATOR, COMMANDER, ADMIN | Biểu đồ sự cố theo phân loại               |
| `GET`       | `/api/v1/statistics/incidents-timeline` | OPERATOR, COMMANDER, ADMIN | Số sự cố theo ngày trong kỳ                |
| `GET`       | `/api/v1/statistics/response-times`     | COMMANDER, ADMIN           | Chỉ số thời gian phản hồi trung bình & SLA |
| `GET`       | `/api/v1/statistics/sla-breached`       | OPERATOR, COMMANDER, ADMIN | Danh sách các sự cố / cảnh báo vi phạm SLA |

---

### 3.11 Health Check (`/api/v1/health`)

| Phương thức | Đường dẫn        | Vai trò | Mô tả                               |
| ----------- | ---------------- | ------- | ----------------------------------- |
| `GET`       | `/api/v1/health` | Public  | Kiểm tra kết nối dịch vụ & Database |

---

### 3.12 Dẫn đường & Giao thông thời gian thực (`/api/v1/routing`)

| Phương thức | Đường dẫn                                | Vai trò                               | Mô tả                                                         |
| ----------- | ---------------------------------------- | ------------------------------------- | ------------------------------------------------------------- |
| `GET`       | `/api/v1/routing/status`                 | OPERATOR, COMMANDER, ADMIN, RESPONDER | Kiểm tra trạng thái cấu hình dịch vụ giao thông TomTom        |
| `GET`       | `/api/v1/routing/directions`             | OPERATOR, COMMANDER, ADMIN, RESPONDER | Tính lộ trình đường bộ, ETA và độ trễ kẹt xe thời gian thực   |
| `GET`       | `/api/v1/routing/traffic-tiles/:z/:x/:y` | OPERATOR, COMMANDER, ADMIN, RESPONDER | Proxy ảnh tile lớp phủ mật độ giao thông thời gian thực (PNG) |

---

## 4. Chi tiết Schema Request / Response

### 4.1 Module Auth

#### Tích hợp frontend M1-13

Backend vẫn dùng hợp đồng JSON bên dưới. Trình duyệt gọi các route cùng origin của Next.js: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/me`. Next.js chuyển tiếp đến `/api/v1/auth/*` tại `API_URL` (biến môi trường chỉ phía server).

Lớp trung gian giữ `refreshToken` trong cookie `safeops_refresh`, HttpOnly, SameSite=Lax, Secure khi production, Path=/api/auth, thời hạn tối đa 7 ngày. Refresh token không xuất hiện trong response gửi về trình duyệt. Khi refresh thành công, cookie được thay bằng token mới. Logout xóa cookie kể cả khi backend không phản hồi thành công; frontend báo lỗi nếu chưa xác nhận được thu hồi token phía backend. POST yêu cầu Origin trùng origin ứng dụng để chống yêu cầu từ website khác. Backend cần thu hồi token khi logout và triển khai rotation theo hợp đồng.

Access token chỉ giữ trong bộ nhớ tab. Khi F5, AuthProvider gọi refresh rồi `/me`; không dùng dữ liệu user lưu trong browser storage để coi là đã đăng nhập. Request nghiệp vụ gọi `NEXT_PUBLIC_API_URL` (mặc định `/api/v1`) với Bearer token, retry tối đa một lần sau 401; các request đồng thời dùng chung một lần refresh. 403 không kích hoạt refresh. Lỗi mạng không bị coi là phiên bị thu hồi. Các route auth không dùng interceptor refresh đệ quy.

Backend E1 đã có Auth. Form đăng ký gửi đúng DTO, trả 201 và mời đăng nhập, không tự tạo phiên. Validation mật khẩu đăng ký theo backend: tối thiểu 8 ký tự, tối đa 72 byte UTF-8; không bắt buộc số/ký tự đặc biệt. Sau login, client gọi `/me` trước khi xác nhận phiên và chuyển tới trang mặc định theo vai trò (REPORTER `/`, OPERATOR/COMMANDER/ADMIN `/dashboard`, RESPONDER `/my-tasks`). Tham số `next` chỉ được dùng nếu là đường dẫn nội bộ và vai trò có quyền truy cập; `/my-tasks` vẫn chờ triển khai E6. Với phiên đang có, trang login cho phép tiếp tục hoặc đăng xuất. AppShell và menu theo vai trò vẫn là phần việc riêng.

Mỗi request cần xác thực gắn với revision của phiên khi gửi. Client kiểm tra lại revision sau response đầu tiên, sau refresh, sau response retry và sau khi đọc JSON. Nếu phiên đã thay đổi do logout hoặc đăng nhập tài khoản khác, request kết thúc bằng `SESSION_CHANGED`, không trả dữ liệu, không xóa phiên mới và không hiển thị Toast. Chỉ response retry 401 còn thuộc phiên hiện tại mới được xóa phiên và báo lỗi xác thực.

#### `POST /api/v1/auth/login`

- **Request Body:**

```json
{
  "email": "operator1@safeops.local",
  "password": "Operator@123"
}
```

- **Response `200 OK`:**

```json
{
  "statusCode": 200,
  "data": {
    "accessToken": "eyJhbGciOi...",
    "refreshToken": "d7a8e2...",
    "expiresIn": 900,
    "user": {
      "id": "e6a0fd62-b7e2-45e1-89e5-9d3fa6b510a1",
      "email": "operator1@safeops.local",
      "fullName": "Nguyễn Văn Điều Phối",
      "role": "OPERATOR",
      "unitId": null
    }
  }
}
```

#### `POST /api/v1/auth/refresh`

- **Request Body:**

```json
{
  "refreshToken": "d7a8e2..."
}
```

- **Response `200 OK`:**

```json
{
  "statusCode": 200,
  "data": {
    "accessToken": "eyJhbGciOi...",
    "refreshToken": "f8b9e1...",
    "expiresIn": 900
  }
}
```

---

#### Quyết định triển khai E1 (03/12/2026)

- `POST /auth/register` (đầy đủ prefix `/api/v1`): body chỉ `email`, `password`, `fullName`, `phone?`; trả 201 với `data` là hồ sơ an toàn `{id,email,fullName,role,unitId,phone,isActive}`. Luôn REPORTER, không tự đăng nhập. Field lạ bị từ chối 400. Mật khẩu 8 ký tự trở lên và tối đa 72 byte UTF-8 (giới hạn bcrypt), không trim password.
- Email được trim/lowercase khi ghi, lookup dùng so sánh không phân biệt hoa thường để hỗ trợ dữ liệu cũ. `UQ_users_email` hiện chỉ unique theo chuỗi trên user chưa xóa; mọi writer (kể cả E2) phải dùng UsersService với email chuẩn hóa. Index chuẩn hóa email toàn DB cho writer ngoài service cần phối hợp BE1; E1 không sửa initial migration.
- Email trùng trả 409 `EMAIL_ALREADY_EXISTS`, bao gồm cạnh tranh đăng ký cùng email qua E1.
- Login sai credentials, user khóa hoặc soft-delete đều trả 401 `UNAUTHORIZED` với cùng thông báo. Access JWT HS256 lấy TTL từ `JWT_ACCESS_TTL` (mặc định 15m); `expiresIn` là số giây. Strategy đọc user hiện tại từ DB, không tin role/unitId cũ trong JWT.
- Refresh token là opaque token ngẫu nhiên 32 byte mã hóa hex, TTL từ `JWT_REFRESH_TTL` (mặc định 7d); chỉ SHA-256 hash lưu DB. `JWT_REFRESH_SECRET` giữ để tương thích cấu hình nền, chưa dùng cho opaque token. `refresh_tokens.is_revoked` (`isRevoked`) là cờ thu hồi, không thêm `revoked_at`.
- `POST /auth/refresh`: body `{refreshToken}`; khóa record trong transaction, thu hồi cũ + tạo mới nguyên tử. Trả 200 `{accessToken,refreshToken,expiresIn}` trong `data`. Token sai/hết hạn/đã thu hồi hoặc user không hoạt động trả 401. Hai request cùng token: chỉ một thành công; lỗi tạo token mới rollback việc thu hồi cũ.
- `POST /auth/logout`: Bearer JWT và body `{refreshToken}` bắt buộc. Thu hồi đúng token của user hiện tại; trả 200 `data:{loggedOut:true}`. Lặp lại với token đã thu hồi/hết hạn của chính user vẫn 200; token không tồn tại 401, token thuộc user khác 403 `FORBIDDEN_SCOPE`, body thiếu/sai 400. Không logout mọi thiết bị. Access token đã cấp còn hiệu lực tới exp nếu user vẫn hoạt động; chưa có denylist/session revocation cho access token.
- `GET /auth/me`: hồ sơ allowlist như register, không có passwordHash. Đây là hồ sơ own; quyền xem phone người báo cáo trên dữ liệu nghiệp vụ vẫn theo BR-09.
- Backend nhận refresh token qua JSON; Next proxy giữ cookie HttpOnly `safeops_refresh` và không đưa refresh token vào browser JSON. Backend không chuyển sang cookie-only. Next proxy hỗ trợ register và đọc mã lỗi từ `error` (tương thích `code` cũ); thông báo tiếng Việt cho email trùng, dữ liệu không hợp lệ, sai thông tin đăng nhập và giới hạn tần suất, không chuyển tiếp chẩn đoán nội bộ. Socket.IO thuộc task khác.
- Envelope success/error giữ mục 2; không bọc data hai lần, không trả raw entity/hash/token trong lỗi. Health và Swagger vẫn public; `@Public()` chỉ miễn JWT, không miễn throttling hoặc ApiKeyGuard.

### 4.2 Module Alerts

#### `GET /api/v1/alerts`

Hàng đợi dành cho `OPERATOR` và `COMMANDER` dùng Bearer JWT. Thiếu phiên hợp lệ trả `401`, sai vai trò trả `403 FORBIDDEN_ROLE`.

- Query nhận `status` (`NEW` mặc định, `CONFIRMED`, `DISMISSED`, `MERGED`) và `page`, `limit` theo §2.2. Query không hợp lệ trả `400 VALIDATION_FAILED`.
- Kết quả `200` dùng envelope phân trang §2.2. Mỗi phần tử gồm `id`, `source`, `description`, `status`, `priority`, `incidentType` (`{ id, code, name }`), `locationDescription`, `receivedAt`, `handledAt`. Phân loại, ưu tiên, mô tả vị trí và thời điểm xử lý có thể là `null`. Thời điểm dùng ISO 8601. Danh sách bỏ qua cảnh báo đã xóa mềm và không trả thông tin liên hệ.
- Thứ tự là `CRITICAL`, `HIGH`, `MEDIUM`, `LOW` rồi chưa phân mức. Trong cùng mức, cảnh báo nhận trước đứng trước. Khi trùng thời điểm, sắp theo `id` tăng dần để phân trang ổn định. FE tính thời gian chờ từ `receivedAt` đến thời điểm hiện tại hoặc `handledAt` nếu đã xử lý.
- Mỗi phần tử trả `allowedActions`. Với OPERATOR và cảnh báo `NEW`, mảng gồm `CONFIRM`, `DISMISS`, `MERGE`. Với COMMANDER hoặc cảnh báo đã xử lý, mảng rỗng. UI dùng trường này để hiển thị nút xử lý. Quyền xem hàng đợi và kiểm tra trùng vẫn dành cho cả hai vai trò.

#### `GET /api/v1/alerts/:id/check-duplicate`

JWT bắt buộc cho `OPERATOR` và `COMMANDER`. Kết quả chỉ gợi ý các bản ghi cùng loại trong bán kính tối đa 100 m và lệch tối đa 10 phút so với thời điểm nhận Alert đang kiểm tra. Với Incident, dùng thời điểm tạo. Alert ứng viên phải là `NEW`; Incident ứng viên phải ở `NEW`, `CONFIRMED`, `DISPATCHED` hoặc `IN_PROGRESS`.

- `200 OK` trả `data.alerts` gồm `id`, `description`, `receivedAt`, `distanceMeters`; `data.incidents` gồm `id`, `code`, `title`, `status`, `createdAt`, `distanceMeters`. Mỗi mảng sắp theo khoảng cách rồi ID. Cảnh báo chưa có loại trả hai mảng rỗng.
- UUID sai trả `400`, thiếu phiên trả `401`, sai vai trò trả `403`. Alert không tồn tại hoặc đã xóa mềm trả `404`. Bản ghi đã xóa mềm và Alert đang kiểm tra bị loại khỏi kết quả.

#### `POST /api/v1/alerts`

- **Request Body:**

```json
{
  "description": "Phát hiện mùi khét và khói tại tầng hầm khu B",
  "incidentTypeId": "b1a134a4-5690-4822-a548-8dfc437fef12",
  "latitude": 10.7635,
  "longitude": 106.662,
  "locationDescription": "Tầng hầm B, gần trụ B08",
  "priority": "HIGH",
  "attachmentIds": ["c8a14b09-fae2-484d-b941-8e01f63dc4e9"]
}
```

_(Ghi chú: Đối với REPORTER thì `incidentTypeId` và `priority` là tùy chọn)_.

Với REPORTER, backend lấy người gửi từ phiên hiện tại và tạo cảnh báo `NEW`. Loại và mức ưu tiên có thể để trống cho tới khi SOC phân loại. Mỗi tài khoản gửi tối đa 5 báo cáo trong 60 giây, vượt giới hạn trả `429 RATE_LIMIT_EXCEEDED`. Mỗi báo cáo nhận tối đa 5 ID tải lên khác nhau, thuộc đúng người gửi. ID đã gắn vào cảnh báo khác trả `409 ATTACHMENT_ALREADY_LINKED`.

- **Response `201 Created`:**

```json
{
  "success": true,
  "statusCode": 201,
  "data": {
    "id": "7fae98f0-1c09-41e9-92c2-b5e09f7a77e3",
    "source": "REPORTER",
    "description": "Phát hiện mùi khét và khói tại tầng hầm khu B",
    "status": "NEW",
    "latitude": 10.7635,
    "longitude": 106.662,
    "receivedAt": "2026-11-24T08:15:00.000Z"
  },
  "timestamp": "2026-11-24T08:00:00.000Z",
  "requestId": "c1f3d2a4-5e6f-47a8-9b0c-1d2e3f4a5b6c"
}
```

#### `POST /api/v1/alerts/manual`

JWT bắt buộc. Backend lấy `operatorId` từ phiên và lưu `source = OPERATOR` cho cả hai vai trò. Thiếu JWT trả `401`, sai vai trò trả `403 FORBIDDEN_ROLE`.

- Request bắt buộc có `description`, `latitude`, `longitude`. `locationDescription` là tùy chọn. `confirmImmediately` là boolean và mặc định `false`.
- Khi `confirmImmediately = false`, `incidentTypeId` và `priority` là đề xuất tùy chọn. Backend lưu Alert `NEW`.
- Khi `confirmImmediately = true`, cần `incidentTypeId`, `priority` và `title`. Tạo Alert, xác nhận, tạo Incident và ghi nhật ký trong cùng transaction. Thiếu loại hoặc mức ưu tiên trả `422 MISSING_CLASSIFICATION`. Thiếu tiêu đề hoặc DTO sai trả `400 VALIDATION_FAILED`. Loại không khả dụng trả `404 NOT_FOUND`.
- Thành công trả `201` với `data` gồm `alertId`, `status`, `incidentId` và `incidentCode`. Hai trường Incident là `null` khi lưu `NEW`. Khi xác nhận ngay thành công, trả `status = CONFIRMED`, ID và mã Incident.

Xác nhận ngay dùng cổng nội bộ `createFromManualIntake(...)` cho Alert `NEW` do chính actor vừa nhập. Hai bước tạo và xác nhận Alert được ghi trong `metadata.transitions` của nhật ký `ALERT_CONFIRMED`. Sự kiện `alert.resolved` và `incident.created` được phát sau commit.

#### `GET /api/v1/alerts/my-reports` và `GET /api/v1/alerts/:id`

Danh sách của REPORTER hỗ trợ `page` và `limit` theo §2. Bộ lọc tùy chọn gồm `status`, `incidentTypeId`, `q` (tìm theo ID, mô tả hoặc vị trí), `from` (từ thời điểm này) và `before` (trước thời điểm này). Hai mốc thời gian dùng ISO 8601. Chi tiết trả 404 nếu cảnh báo không tồn tại trong phạm vi của tài khoản. Dữ liệu sử dụng các trường trong response tạo cảnh báo và bổ sung `locationDescription`, `incidentType` (gồm `id`, `code`, `name`, hoặc `null`), `priority`, `incidentId`, `dismissReason`, `handledAt` và `attachments`. Các ảnh dùng metadata theo §4.5. Response cho REPORTER chỉ chứa dữ liệu của cảnh báo và không chứa thông tin liên hệ nội bộ.

#### `POST /api/v1/alerts/automated`

- **Headers:** `x-api-key: <ALERT_API_KEY>`. Thiếu hoặc sai key trả `401 UNAUTHORIZED`.
- **Request Body:**

```json
{
  "description": "Cảm biến khói FS-01 kích hoạt báo động mức 2",
  "incidentTypeCode": "FIRE",
  "priority": "HIGH",
  "latitude": 10.764,
  "longitude": 106.661,
  "locationDescription": "Kho hóa chất tầng trệt"
}
```

`description`, `latitude` và `longitude` là bắt buộc. `incidentTypeCode`, `priority` và `locationDescription` là tùy chọn. Dữ liệu không hợp lệ trả `400 VALIDATION_FAILED`. Nếu gửi mã loại không tồn tại hoặc đã vô hiệu hóa, API trả `404 NOT_FOUND` như khi tra cứu loại không khả dụng.

Thành công trả `201 Created` theo định dạng §2 với `data` gồm `id`, `source`, `status`, `receivedAt`. Cảnh báo có nguồn `AUTOMATED` và trạng thái `NEW`. Loại và mức ưu tiên chỉ là đề xuất. Backend phát sự kiện nội bộ `alert.created` sau khi lưu thành công.

#### `POST /api/v1/alerts/:id/confirm`

JWT bắt buộc. OPERATOR xác nhận Alert `NEW` thành Incident `CONFIRMED`. Request yêu cầu `title`. Loại, ưu tiên và vị trí mặc định lấy từ Alert. Muốn sửa tọa độ phải gửi cả `latitude` và `longitude`. Backend tạo Incident, liên kết Alert, sao chép metadata ảnh và ghi audit trong một transaction rồi phát sự kiện sau commit.

- **Request Body:**

```json
{
  "incidentTypeId": "b1a134a4-5690-4822-a548-8dfc437fef12",
  "priority": "CRITICAL",
  "title": "Cháy tại kho hóa chất tầng trệt",
  "latitude": 10.764,
  "longitude": 106.661,
  "locationDescription": "Kho hóa chất tầng trệt"
}
```

- **Response `200 OK`:**

```json
{
  "statusCode": 200,
  "data": {
    "alertId": "7fae98f0-1c09-41e9-92c2-b5e09f7a77e3",
    "incidentId": "a87901fb-9cf9-42b7-a870-13f56e9c20a1",
    "incidentCode": "INC-20261124-0001",
    "status": "CONFIRMED"
  }
}
```

#### `POST /api/v1/alerts/:id/dismiss`

JWT bắt buộc và chỉ `OPERATOR` được gọi. Chuyển Alert từ `NEW` sang `DISMISSED`, lưu lý do đã bỏ khoảng trắng đầu/cuối và thời điểm xử lý. Backend phát sự kiện nội bộ `alert.resolved` sau commit.

- **Request Body:**

```json
{
  "reason": "Báo nhầm, khói do công nhân hàn xì có giấy phép."
}
```

Thành công trả `200 OK` với `data` gồm `alertId`, `status: "DISMISSED"`, `dismissReason` và `handledAt` (ISO 8601).

| Tình huống                                    | Phản hồi                                     |
| --------------------------------------------- | -------------------------------------------- |
| Thiếu phiên hoặc sai vai trò                  | `401 UNAUTHORIZED` hoặc `403 FORBIDDEN_ROLE` |
| UUID hoặc DTO không hợp lệ                    | `400 VALIDATION_FAILED`                      |
| Alert không tồn tại hoặc đã xóa mềm           | `404 NOT_FOUND`                              |
| Alert đã rời trạng thái `NEW`                 | `409 INVALID_TRANSITION`                     |
| Thiếu lý do, `null`, hoặc chỉ có khoảng trắng | `422 REASON_REQUIRED`                        |

#### `POST /api/v1/alerts/:id/merge`

JWT bắt buộc. OPERATOR gửi `{ "targetIncidentId": "UUID" }` để gộp Alert `NEW` vào Incident ở `NEW`, `CONFIRMED`, `DISPATCHED` hoặc `IN_PROGRESS`. Backend liên kết Alert và ghi audit trong một transaction rồi phát sự kiện sau commit. Thành công trả `200` với `data` gồm `alertId`, `incidentId`, `incidentCode` và `status: "MERGED"`.

Confirm và Merge trả `401` khi thiếu phiên hợp lệ, `403 FORBIDDEN_ROLE` khi sai vai trò, `400 VALIDATION_FAILED` khi UUID hoặc DTO sai, `404 NOT_FOUND` khi không tìm thấy bản ghi hoặc bản ghi đã xóa mềm, và `409 INVALID_TRANSITION` nếu Alert đã xử lý hoặc sự cố đích đã rời nhóm trạng thái mở. Confirm trả `422 MISSING_CLASSIFICATION` khi Alert vẫn thiếu loại hoặc ưu tiên sau khi áp dụng dữ liệu request.

Quyền xử lý Alert đã có chốt ngày 14/12/2026 theo FR-ALERT-06 và TR-AL-01/02/03. COMMANDER vẫn có thể xác nhận ngay khi tạo cảnh báo nhập tay theo `POST /api/v1/alerts/manual`.

---

### 4.3 Module Incidents

#### Quyết định triển khai E4 (12/12/2026)

- Triển khai toàn bộ backend E4 theo yêu cầu người giao việc; bám state machine §4 khi diễn đạt master plan cũ chưa rõ. Tạo trực tiếp luôn `NEW`; xác nhận bằng request riêng. Core fields chỉ được sửa ở `NEW`, `CONFIRMED`, `DISPATCHED`, `IN_PROGRESS`; không sửa khi `RESOLVED`. REPORTER không được xem logs nội bộ.
- `POST /api/v1/incidents`: body `{title, incidentTypeId, priority, latitude, longitude, description?, locationDescription?}`; loại phải active; trả `201` chi tiết an toàn với `version`. Client không được truyền `status`, `code`, `reporterId`, timestamps hoặc creator. Phân loại/vị trí bắt buộc theo schema hiện có; xác nhận kiểm tra lại và ghi `confirmedAt`/`confirmedById`.
- `PATCH /api/v1/incidents/:id`: body gồm `version` bắt buộc và ít nhất một core field ở trên, **không** nhận `priority`. `PATCH /:id/priority`: `{version, priority, reason}`. Mọi mutation dùng transaction; kiểm tra expected version dưới row lock và UPDATE có điều kiện `id + version`. Sai version trả `409 CONCURRENT_MODIFICATION`, không chỉ dựa vào `@VersionColumn` tự tăng.
- Confirm nhận `{version?}`; close nhận `{resolutionNote, version?}`; cancel/reopen nhận `{reason, version?}`. Row lock ngăn chuyển đồng thời kể cả khi không gửi version. Các action trả `200` chi tiết an toàn, `allowedActions` và version mới. Thiếu/blank lý do hoặc kết quả xử lý trả `422 REASON_REQUIRED`/`RESOLUTION_REQUIRED`; sai kiểu/field dư trả `400 VALIDATION_FAILED`. Chuyển sai trạng thái trả `409 INVALID_TRANSITION`.
- Scope REPORTER gồm `incident.reporterId` hoặc Alert CONFIRMED/MERGED chưa soft-delete do mình gửi. Scope RESPONDER yêu cầu Dispatch active, chưa soft-delete thuộc `user.unitId`; hết lệnh active thì mất quyền xem. ADMIN chỉ đọc; scope sai `403 FORBIDDEN_SCOPE`, không tìm thấy/soft-deleted `404 NOT_FOUND`. List luôn áp scope trước phân trang; `startDate <= endDate`, search là chuỗi literal không mở wildcard.
- Detail có attachments và tóm tắt dispatches; không trả raw User/Unit. `reporter.phone` chỉ cho OPERATOR/COMMANDER, không trả trên list. Timeline trả mảng tăng dần `createdAt`, rồi `id`; actor chỉ `id/fullName`. Các route logs sửa/xóa không tồn tại.
- Số Incident theo ngày `Asia/Ho_Chi_Minh`, cấp trong transaction qua advisory lock theo ngày, lấy MAX cả bản ghi soft-delete; không thêm bảng thứ 13. Các producer tương lai dùng chung allocator. Hết 9999 số/ngày trả `409 INCIDENT_CODE_EXHAUSTED`.
- Contract nội bộ A4 cho E3 có đầu vào `IncidentsService.createFromAlert(manager, dto, actor, {alertId, reporterId, attachments?})` dành cho OPERATOR trong transaction của caller. E3 khóa và cập nhật Alert NEW, cung cấp metadata ảnh và ghi audit liên kết. E4 tạo Incident CONFIRMED, audit tạo sự cố và metadata ảnh cùng manager rồi trả `{item,event}`. E3 phát sự kiện sau commit.
- Hủy là workflow E4: lock INCIDENT trước, tất cả Dispatch active theo id, sau đó Unit theo id; thu hồi cả ON_SCENE, giữ lệnh terminal và Unit còn lệnh active khác. Notification tối thiểu phục vụ E4: CLOSED → REPORT_UPDATED cho reporter liên quan; Dispatch bị hủy → DISPATCH_CANCELLED cho responder liên quan. Lưu notification trước emit `notification.created`; domain/socket chỉ sau commit. Không bổ sung CRUD E6/E8, SLA cron hoặc frontend.
- Reopen xóa `resolvedAt`/`closedAt` nhưng giữ `confirmedAt`, các mốc lần đầu, cờ SLA và Dispatch cũ; không gọi derive ngay khi reopen. Socket là tín hiệu làm mới; không có outbox/replay bền vững trong phạm vi này. Lỗi listener sau commit không làm HTTP báo rollback một giao dịch đã commit; ghi log tổng quát để vận hành phát hiện và client đồng bộ lại bằng REST.

#### `GET /api/v1/incidents`

- **Query Params:**
  - `page`: số trang (mặc định 1)
  - `limit`: số dòng (mặc định 20)
  - `status`: `NEW`, `CONFIRMED`, `DISPATCHED`, `IN_PROGRESS`, `RESOLVED`, `CLOSED`, `CANCELLED`
  - `priority`: `CRITICAL`, `HIGH`, `MEDIUM`, `LOW`
  - `typeId`: UUID
  - `search`: tìm theo mã hoặc tiêu đề
  - `startDate`, `endDate`: khoảng thời gian tạo
- **Response `200 OK`:**

```json
{
  "statusCode": 200,
  "data": [
    {
      "id": "a87901fb-9cf9-42b7-a870-13f56e9c20a1",
      "code": "INC-20261124-0001",
      "title": "Cháy tại kho hóa chất tầng trệt",
      "priority": "CRITICAL",
      "status": "DISPATCHED",
      "latitude": 10.764,
      "longitude": 106.661,
      "locationDescription": "Kho hóa chất tầng trệt",
      "incidentType": {
        "id": "b1a134a4-5690-4822-a548-8dfc437fef12",
        "code": "FIRE",
        "name": "Cháy nổ (PCCC)"
      },
      "activeDispatchesCount": 1,
      "createdAt": "2026-11-24T08:16:00.000Z"
    }
  ],
  "meta": {
    "total": 1,
    "page": 1,
    "limit": 20,
    "totalPages": 1
  }
}
```

#### `GET /api/v1/incidents/:id`

- **Response `200 OK`:**

```json
{
  "statusCode": 200,
  "data": {
    "id": "a87901fb-9cf9-42b7-a870-13f56e9c20a1",
    "code": "INC-20261124-0001",
    "title": "Cháy tại kho hóa chất tầng trệt",
    "description": "Báo cháy diện tích khoảng 20m2",
    "priority": "CRITICAL",
    "status": "DISPATCHED",
    "latitude": 10.764,
    "longitude": 106.661,
    "locationDescription": "Kho hóa chất tầng trệt",
    "incidentType": {
      "id": "b1a134a4-5690-4822-a548-8dfc437fef12",
      "code": "FIRE",
      "name": "Cháy nổ (PCCC)"
    },
    "reporter": {
      "id": "u1...",
      "fullName": "Trần Nhân Viên",
      "phone": "0901234567"
    },
    "dispatches": [
      {
        "id": "d1...",
        "unit": {
          "id": "un1...",
          "name": "Xe PCCC 1",
          "type": "FIRE_FIGHTING"
        },
        "status": "ASSIGNED",
        "assignedAt": "2026-11-24T08:18:00.000Z"
      }
    ],
    "attachments": [
      {
        "id": "att1...",
        "filePath": "/uploads/2026/11/fire1.jpg",
        "originalName": "fire1.jpg",
        "fileSize": 1048576,
        "mimeType": "image/jpeg"
      }
    ],
    "allowedActions": ["DISPATCH", "CANCEL", "CHANGE_PRIORITY"],
    "version": 1,
    "createdAt": "2026-11-24T08:16:00.000Z"
  }
}
```

_(Lưu ý: Đối với vai trò `RESPONDER` hoặc `REPORTER`, thông tin số điện thoại của người báo cáo sẽ được ẩn tự động theo BR-09)_.

#### `POST /api/v1/incidents/:id/close`

- **Request Body:**

```json
{
  "resolutionNote": "Đám cháy đã được dập tắt hoàn toàn lúc 08:45, không thiệt hại về người."
}
```

#### `POST /api/v1/incidents/:id/cancel`

- **Request Body:**

```json
{
  "reason": "Xác minh lại đây là sự cố thử nghiệm hệ thống báo cháy nội bộ."
}
```

#### `POST /api/v1/incidents/:id/reopen`

- **Request Body:**

```json
{
  "reason": "Phát hiện tàn tro còn âm ỉ có nguy cơ bùng phát lại."
}
```

- **Response `200 OK`:**

```json
{
  "statusCode": 200,
  "data": {
    "id": "a87901fb-9cf9-42b7-a870-13f56e9c20a1",
    "code": "INC-20261124-0001",
    "status": "CONFIRMED",
    "allowedActions": ["DISPATCH", "CANCEL", "CHANGE_PRIORITY"]
  }
}
```

---

### 4.4 Module Units & Dispatch

#### `GET /api/v1/units/suggestions?incidentId=...`

Lấy danh sách lực lượng phù hợp (đúng loại, đang `AVAILABLE`, sắp xếp theo khoảng cách Haversine):

- **Response `200 OK`:**

```json
{
  "statusCode": 200,
  "data": [
    {
      "id": "un1...",
      "name": "Xe PCCC 1",
      "type": "FIRE_FIGHTING",
      "status": "AVAILABLE",
      "area": "Trạm PCCC",
      "distanceMeters": 120,
      "latitude": 10.764,
      "longitude": 106.661
    },
    {
      "id": "un2...",
      "name": "Tổ bảo vệ A",
      "type": "SECURITY",
      "status": "AVAILABLE",
      "area": "Khu A — Cổng chính",
      "distanceMeters": 210,
      "latitude": 10.7625,
      "longitude": 106.66
    }
  ]
}
```

#### `POST /api/v1/dispatches`

- **Request Body:**

```json
{
  "incidentId": "a87901fb-9cf9-42b7-a870-13f56e9c20a1",
  "unitId": "un1...",
  "instruction": "Tiếp cận cửa thoát hiểm số 2, mang theo bình bọt CO2"
}
```

- **Response `201 Created`:**

```json
{
  "statusCode": 201,
  "data": {
    "id": "d1...",
    "incidentId": "a87901fb-9cf9-42b7-a870-13f56e9c20a1",
    "unitId": "un1...",
    "status": "ASSIGNED",
    "assignedAt": "2026-11-24T08:20:00.000Z"
  }
}
```

#### `POST /api/v1/dispatches/:id/decline`

- **Request Body:**

```json
{
  "reason": "Xe chữa cháy đang gặp sự cố hỏng bơm áp lực"
}
```

#### `POST /api/v1/dispatches/:id/done`

- **Request Body:**

```json
{
  "resultNote": "Đã dập tắt điểm phát lửa và thông gió hoàn tất",
  "attachmentIds": ["att_scene_done_1..."]
}
```

---

### 4.5 Module Uploads

#### `POST /api/v1/uploads`

- **Content-Type:** `multipart/form-data`
- **Body:** Một trường nhị phân `file` chứa ảnh JPEG/PNG/WebP, tối đa 5 MiB (5.242.880 byte). Gửi nhiều ảnh bằng các request riêng. Báo cáo hoặc cập nhật nhận tối đa 5 ID ảnh.
- **Response `201 Created`:**

```json
{
  "statusCode": 201,
  "data": {
    "id": "0193b515-7a00-7000-8000-000000000001",
    "filePath": "/api/v1/uploads/0193b515-7a00-7000-8000-000000000001",
    "originalName": "hien_truong.jpg",
    "fileSize": 2048123,
    "mimeType": "image/jpeg"
  }
}
```

MIME khai báo phải khớp chữ ký của ảnh. Dữ liệu multipart không hợp lệ trả `400 VALIDATION_FAILED`. Khi R2 chưa cấu hình hoặc không phục vụ được yêu cầu, API trả `503 SERVICE_UNAVAILABLE`.

#### `GET /api/v1/uploads/:id`

Ngoài người tải, OPERATOR/COMMANDER đọc được ảnh Reporter đã liên kết với Alert chưa xóa mềm theo §3.4. Quyền đọc ảnh Dispatch theo §3.7 giữ nguyên. Upload chưa liên kết không được mở cho người khác. Việc xác định người sở hữu ảnh thực hiện hoàn toàn tại backend; client chỉ gửi ID ảnh.

Gửi Access Token qua `Authorization: Bearer ...`. Thành công trả `200` và nội dung ảnh với `Content-Type` tương ứng. Nếu ID không tồn tại trong phạm vi người tải, trả `404 NOT_FOUND`. `filePath` trỏ về API này. Backend đọc từ bucket R2 riêng tư và trả `Cache-Control: private, no-store`. Các Story gắn ảnh vào tài nguyên nghiệp vụ chịu trách nhiệm cấp quyền đọc cho người được phép xem tài nguyên.

---

### 4.6 Module Statistics

#### Quy ước E9 (16/12/2026)

- Module chỉ đọc, không ghi cờ SLA/audit/notification và không emit socket. Mỗi request đọc trên một snapshot PostgreSQL `REPEATABLE READ`, read-only; loại bản ghi nghiệp vụ soft-delete, không join User hoặc trả SĐT.
- Bốn endpoint ngoài overview nhận `period=day|week|month`, mặc định `week`. Đây là cửa sổ **1/7/30 ngày lịch gồm hôm nay**, bắt đầu 00:00 `Asia/Ho_Chi_Minh` và kết thúc tại thời điểm request (bao gồm). Query khác, period sai/rỗng/lặp trả 400. Overview không nhận filter: KPI là trạng thái hiện tại trên toàn bộ dữ liệu chưa soft-delete.
- Overview: `activeIncidentsCount` gồm NEW/CONFIRMED/DISPATCHED/IN_PROGRESS/RESOLVED (chưa CLOSED/CANCELLED); `criticalIncidentsCount` là phần CRITICAL trong tập đang mở. Alert chờ là NEW, Unit đếm AVAILABLE/BUSY. `slaBreachedCount` là tổng ca cần chú ý: Alert NEW đã có `confirmSlaBreachedAt`, Incident CONFIRMED chưa có `firstDispatchedAt` đã có `dispatchSlaBreachedAt`. Cờ tồn tại sau close/reopen không có nghĩa vẫn là backlog; không đếm terminal. Danh sách/counter dùng cờ E8 đã commit nên có thể chậm tối đa một chu kỳ cron.
- `incidents-by-type`: cohort Incident `createdAt` trong kỳ, trả `data: [{typeId,typeCode,typeName,count}]`, count là JSON number. Giữ loại cũ kể cả inactive để không mất thống kê lịch sử (catalog không có deleted_at); sort count giảm rồi typeCode/typeId. Không nhân số Incident theo số Alert/Dispatch.
- `incidents-timeline`: cùng cohort, đếm theo ngày Việt Nam; trả `data: [{date,count}]`, `date` dạng `YYYY-MM-DD`, tăng dần, có đủ 1/7/30 ngày kể cả count 0. Không phải chuỗi thời gian của sự kiện cập nhật status.
- `sla-breached`: cùng điều kiện backlog như overview, thêm receivedAt (Alert) / confirmedAt (Incident) trong kỳ. Trả `data: [{kind,alertId?,incidentId?,dueAt,overdueMinutes}]`; kind CONFIRM/DISPATCH; dueAt ISO UTC = mốc bắt đầu + ngưỡng theo priority hiện tại (Alert null → MEDIUM). Sort dueAt tăng rồi kind/id; không trả nội dung báo cáo, reporter hoặc lý do nội bộ.
- `response-times` chỉ COMMANDER/ADMIN; OPERATOR luôn 403. Thời gian phút: confirm = handledAt − receivedAt của Alert CONFIRMED (cohort receivedAt); dispatch = firstDispatchedAt − confirmedAt; on-scene = firstOnSceneAt − firstDispatchedAt; resolution = resolvedAt − firstOnSceneAt (ba cohort theo confirmedAt). Incident CANCELLED bị loại; chỉ lấy cặp mốc đủ, không âm, không ở tương lai; không có mẫu → `null`, không giả thành 0. Là mốc đầu tiên đang lưu, không dựng thêm đồng hồ cho từng vòng reopen.
- `slaComplianceRatePercent`: đánh giá từng đồng hồ CONFIRM và DISPATCH, không đếm theo số notification. Cohort theo receivedAt/confirmedAt trong kỳ. Mẫu gồm đồng hồ đã hoàn tất hợp lệ hoặc đang chờ đã quá hạn; chưa hết hạn và chưa hoàn tất không tính đạt. Alert đã handled (kể cả dismiss/merge) kết thúc đồng hồ; Incident CANCELLED loại khỏi mẫu. Breach nếu có cờ E8 hoặc elapsed > ngưỡng (đúng hạn vẫn đạt). Compliance = 100 × (eligible − breached)/eligible; mẫu rỗng → null. Bổ sung `slaBreachRatePercent` là tỷ lệ ngược và `falseAlarmRatePercent` = 100 × Alert DISMISSED / Alert đã xử lý (CONFIRMED/DISMISSED/MERGED có handledAt hợp lệ); mẫu rỗng → null. Tỷ lệ báo nhầm là proxy của DISMISSED, không tự kết luận REPORTER gian lận.
- Số phút/tỷ lệ làm tròn 2 chữ số thập phân; không đổi envelope §2. Không bổ sung schema, cache cố định hoặc endpoint dùng để chuẩn bị test.

#### `GET /api/v1/statistics/overview`

- **Response `200 OK`:**

```json
{
  "statusCode": 200,
  "data": {
    "activeIncidentsCount": 4,
    "pendingAlertsCount": 2,
    "availableUnitsCount": 3,
    "busyUnitsCount": 2,
    "criticalIncidentsCount": 1,
    "slaBreachedCount": 0
  }
}
```

#### `GET /api/v1/statistics/response-times`

- **Response `200 OK`:**

```json
{
  "statusCode": 200,
  "data": {
    "averageConfirmMinutes": 1.5,
    "averageDispatchMinutes": 3.8,
    "averageOnSceneMinutes": 6.2,
    "averageResolutionMinutes": 24.5,
    "slaComplianceRatePercent": 96.5
  }
}
```

---

### 4.7 Module Notifications (E8 — 15/12/2026)

Mọi endpoint §3.9 yêu cầu JWT của một trong 5 role, scope cá nhân lấy từ phiên Backend; không nhận `userId` do client truyền.

- `GET /notifications`: `page=1`, `limit=20` (1–100); `isRead=true|false` tùy chọn, bỏ qua nghĩa là cả hai. Chỉ chấp nhận chuỗi boolean chính xác, query lạ/giá trị sai trả 400 `VALIDATION_FAILED`. Sắp xếp `createdAt DESC, id DESC`; trả envelope phân trang §2.2. Item có `id`, `type`, `title`, `body`, `link`, `isRead`, `createdAt`; không trả `userId` hay quan hệ User.
- `GET /notifications/unread-count`: `data: { count: number }`, chỉ đếm thông báo chưa đọc của người hiện tại.
- `PATCH /notifications/:id/read`: không cần body; UUID sai trả 400; không tồn tại trả 404 `NOT_FOUND`, của người khác trả 403 `FORBIDDEN_SCOPE`. Thành công 200, `data` là item đã đọc; gọi lại vẫn 200, không tạo thông báo/socket event mới.
- `POST /notifications/mark-all-read`: không cần body; trả 200, `data: { updatedCount: number }`. UPDATE chỉ thông báo chưa đọc của phiên hiện tại; gọi lại trả 0 nếu không có bản ghi mới.
- `link` là đường dẫn nội bộ: báo cáo Reporter dùng `/{alertId}`; sự cố liên quan dùng ID Alert của Reporter thay vì ID Incident, Operator dùng `/incidents/{id}`, nhiệm vụ dùng `/my-tasks/{dispatchId}`. FE vẫn kiểm tra route/role trước điều hướng.

SLA dùng hai đồng hồ theo SRS/ERD: Alert NEW từ `receivedAt` (priority null dùng MEDIUM); Incident CONFIRMED từ `confirmedAt` tới `firstDispatchedAt`. Thời hạn phút CRITICAL 2/5, HIGH 5/10, MEDIUM 15/30, LOW 60/120. Chỉ breach khi thời gian hiện tại **lớn hơn** hạn; loại soft-delete/terminal, không reset cờ hoặc mốc đầu khi reopen. Cờ và notification ghi nguyên tử, có khóa row/SKIP LOCKED và kiểm lại trạng thái; không ghi audit vì không chuyển trạng thái nghiệp vụ. Không thêm endpoint cron/statistics hoặc schema. `sla.breached` theo role OPERATOR/COMMANDER, `notification.created` riêng từng user; đã được người dùng xác nhận 15/12/2026.

Để badge tồn tại sau reload, `GET /alerts` bổ sung `confirmSlaBreachedAt: ISO8601|null`, `GET /incidents` bổ sung `dispatchSlaBreachedAt: ISO8601|null` (detail đã có). Giữ nguyên RBAC/scope và các trường hiện có. Scheduler đánh thức mỗi giây, chỉ quét DB khi đủ `SLA_CHECK_INTERVAL_SECONDS`; không chạy chồng một tick đang xử lý.

### 4.8 Module Routing & Live Traffic (S7.5 — 24/12/2026)

Module chỉ đọc, không ghi cơ sở dữ liệu và không phát sự kiện Socket.IO. Mọi endpoint yêu cầu Bearer JWT của `OPERATOR`, `COMMANDER`, `ADMIN` hoặc `RESPONDER` (`REPORTER` nhận `403 FORBIDDEN_ROLE`). Biến môi trường cấu hình tại `backend/.env`:

- `TOMTOM_API_KEY` (tùy chọn khi khởi động dev/test, bắt buộc khi sử dụng tính năng giao thông thật): khóa API TomTom, chỉ lưu ở máy chủ Backend.
- `TOMTOM_TIMEOUT_MS` (tùy chọn, mặc định `8000`, khoảng hợp lệ `1000..30000`): thời gian chờ tối đa khi gọi upstream TomTom.

#### `GET /api/v1/routing/status`

Không nhận query parameter (gửi query lạ trả `400 VALIDATION_FAILED`). Trả trạng thái sẵn sàng của khóa cấu hình mà không tiêu tốn hạn ngạch upstream.

- **Response `200 OK`:**

```json
{
  "statusCode": 200,
  "data": {
    "provider": "TOMTOM",
    "enabled": true
  }
}
```

#### `GET /api/v1/routing/directions`

- **Query Params (bắt buộc cả 4 tham số, strict DTO):**
  - `originLat`: số thực trong `[-90, 90]` (vĩ độ xuất phát — ví dụ vị trí Lực lượng).
  - `originLng`: số thực trong `[-180, 180]` (kinh độ xuất phát).
  - `destinationLat`: số thực trong `[-90, 90]` (vĩ độ đích — ví dụ vị trí Sự cố).
  - `destinationLng`: số thực trong `[-180, 180]` (kinh độ đích).
- **Quy tắc xử lý & Phân mức kẹt xe:**
  - Nếu khoảng cách Haversine giữa điểm đầu và điểm cuối nhỏ hơn `10` mét, trả `422 INVALID_ROUTE_POINTS` (không gọi upstream).
  - Giới hạn tần suất: tối đa `30` yêu cầu / phút / IP cho endpoint `directions`; vượt ngưỡng trả `429 RATE_LIMIT_EXCEEDED`.
  - Kết quả thành công được lưu cache ngắn hạn trong bộ nhớ `45` giây theo cặp tọa độ làm tròn 5 chữ số thập phân (`~1.1m`), giới hạn tối đa `200` bản ghi để bảo vệ bộ nhớ và hạn ngạch.
  - `trafficDelaySeconds = max(0, rawTrafficDelaySeconds)`; `noTrafficTravelTimeSeconds = max(0, travelTimeSeconds - trafficDelaySeconds)` nếu upstream không trả riêng trường không kẹt xe.
  - Phân mức `congestionLevel`:
    - `HEAVY`: `trafficDelaySeconds >= 300` hoặc (`noTrafficTravelTimeSeconds > 0` và `trafficDelaySeconds / noTrafficTravelTimeSeconds >= 0.5`).
    - `MODERATE`: chưa tới `HEAVY`, và (`trafficDelaySeconds >= 60` hoặc (`noTrafficTravelTimeSeconds > 0` và `trafficDelaySeconds / noTrafficTravelTimeSeconds >= 0.2`)).
    - `CLEAR`: các trường hợp còn lại.
- **Response `200 OK`:**

```json
{
  "statusCode": 200,
  "data": {
    "provider": "TOMTOM",
    "distanceMeters": 3420,
    "travelTimeSeconds": 540,
    "noTrafficTravelTimeSeconds": 390,
    "trafficDelaySeconds": 150,
    "congestionLevel": "MODERATE",
    "departureTime": "2026-12-24T04:50:00.000Z",
    "arrivalTime": "2026-12-24T04:59:00.000Z",
    "coordinates": [
      [10.7625, 106.66],
      [10.7631, 106.6608],
      [10.764, 106.661]
    ]
  }
}
```

- **Bảng lỗi `GET /api/v1/routing/directions`:**

| Tình huống                                                       | Phản hồi                                     |
| ---------------------------------------------------------------- | -------------------------------------------- |
| Thiếu JWT hoặc sai vai trò (`REPORTER`)                          | `401 UNAUTHORIZED` hoặc `403 FORBIDDEN_ROLE` |
| Thiếu tọa độ, ngoài biên `[-90..90]`/`[-180..180]` hoặc query lạ | `400 VALIDATION_FAILED`                      |
| Hai điểm trùng nhau hoặc cách nhau `< 10m`                       | `422 INVALID_ROUTE_POINTS`                   |
| TomTom báo không tìm được tuyến đường bộ giữa hai điểm           | `422 ROUTE_NOT_FOUND`                        |
| Vượt ngưỡng gọi API hoặc upstream trả `429`                      | `429 RATE_LIMIT_EXCEEDED`                    |
| Chưa cấu hình `TOMTOM_API_KEY`, upstream lỗi xác thực/mạng/`5xx` | `503 TRAFFIC_ROUTING_UNAVAILABLE`            |

#### `GET /api/v1/routing/traffic-tiles/:z/:x/:y`

- **Path Params:**
  - `z`: số nguyên mức thu phóng trong đoạn `[6, 19]`.
  - `x`, `y`: số nguyên không âm trong đoạn `[0, 2^z - 1]`.
  - Giá trị ngoài phạm vi, không phải số nguyên hoặc kèm query lạ trả `400 VALIDATION_FAILED`.
- **Response thành công:** `200 OK`, nội dung nhị phân ảnh `image/png` (`256x256`, kiểu `relative0` của TomTom Traffic Flow), kèm header `Cache-Control: private, max-age=60`. Backend giữ cache ngắn hạn `60` giây trong bộ nhớ (tối đa `500` tile).
- **Response lỗi:** `401`/`403` theo RBAC; `503 TRAFFIC_ROUTING_UNAVAILABLE` (JSON chuẩn §2.3, không rò rỉ khóa/URL upstream) khi chưa cấu hình `TOMTOM_API_KEY` hoặc upstream lỗi.

---

## 5. Danh mục mã lỗi nghiệp vụ

| HTTP Code | Error Code                    | Ý nghĩa                                                                      |
| --------- | ----------------------------- | ---------------------------------------------------------------------------- |
| `400`     | `VALIDATION_FAILED`           | Dữ liệu gửi lên sai định dạng hoặc thiếu trường bắt buộc                     |
| `401`     | `UNAUTHORIZED`                | Token không hợp lệ hoặc đã hết hạn                                           |
| `403`     | `FORBIDDEN_ROLE`              | Vai trò người dùng không được phép gọi endpoint này                          |
| `403`     | `FORBIDDEN_SCOPE`             | Không có quyền thao tác trên tài nguyên của người khác / đơn vị khác         |
| `404`     | `NOT_FOUND`                   | Không tìm thấy thực thể tương ứng                                            |
| `409`     | `INVALID_TRANSITION`          | Trạng thái chuyển đổi không hợp lệ theo máy trạng thái                       |
| `409`     | `UNIT_NOT_AVAILABLE`          | Lực lượng được giao hiện không ở trạng thái sẵn sàng (đang bận/ngoại tuyến)  |
| `409`     | `UNIT_HAS_ACTIVE_DISPATCH`    | Lực lượng đang có lệnh điều phối hoạt động, không thể chuyển `OFFLINE`       |
| `409`     | `INCIDENT_NOT_DISPATCHABLE`   | Sự cố không ở trạng thái được phép giao lệnh điều phối                       |
| `409`     | `CONCURRENT_MODIFICATION`     | Dữ liệu bị thay đổi bởi người khác trong cùng thời điểm (xung đột version)   |
| `422`     | `REASON_REQUIRED`             | Bắt buộc phải nhập lý do khi thực hiện hành động này                         |
| `422`     | `RESOLUTION_REQUIRED`         | Bắt buộc phải có kết quả xử lý (`resolutionNote`) khi đóng sự cố             |
| `422`     | `MISSING_CLASSIFICATION`      | Thiếu thông tin phân loại (loại, mức ưu tiên, vị trí) khi xác nhận           |
| `422`     | `INVALID_ROUTE_POINTS`        | Điểm xuất phát và điểm đích quá gần nhau (`< 10m`), không cần tính lộ trình  |
| `422`     | `ROUTE_NOT_FOUND`             | Không tìm thấy tuyến đường bộ khả dụng giữa điểm xuất phát và điểm đích      |
| `429`     | `RATE_LIMIT_EXCEEDED`         | Thao tác gửi quá nhanh (chống spam báo cáo/cảnh báo/dẫn đường)               |
| `503`     | `TRAFFIC_ROUTING_UNAVAILABLE` | Dịch vụ dẫn đường/giao thông thời gian thực chưa cấu hình hoặc tạm gián đoạn |

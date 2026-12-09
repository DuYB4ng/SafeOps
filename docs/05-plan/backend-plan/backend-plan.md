# SafeOps — Backend Execution Plan (NestJS + TypeORM + Socket.IO)

> **Master Plan:** [`../implementation-plan.md`](../implementation-plan.md)  
> **Quy chuẩn bắt buộc:** [`AGENTS.md`](../../../AGENTS.md), [`.agent/rules/10-backend-nestjs.md`](../../../.agent/rules/10-backend-nestjs.md), [`.agent/rules/30-database-typeorm.md`](../../../.agent/rules/30-database-typeorm.md), [`.agent/rules/40-realtime-socketio.md`](../../../.agent/rules/40-realtime-socketio.md), [`.agent/rules/50-security-rbac.md`](../../../.agent/rules/50-security-rbac.md).

> **Quy tắc cho AI Agent:**
>
> 1. Khi bắt đầu phiên làm việc Backend, **đọc bảng Progress Tracker** bên dưới để biết đang ở Epic/Story nào.
> 2. Khi hoàn thành một đầu việc hoặc Story (đã pass `pnpm lint`, `pnpm test`, `pnpm build`), **bắt buộc đánh dấu `[x]`** vào checklist và cập nhật trạng thái Epic tương ứng.

---

## Progress Tracker (Tổng quan Tiến độ Backend)

| Epic   | Tên Epic                       | Stories                                                        | Trạng thái    | Ghi chú                                                                                                                   |
| ------ | ------------------------------ | -------------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **E0** | Nền móng & Core Foundation     | S0.1 `[x]` · S0.2 `[x]` · S0.3 `[x]`                           | `DONE`        | Đã kiểm tra migration, rollback, seed lặp và bộ kiểm thử core                                                             |
| **E1** | Auth & RBAC Guards             | S1.1 `[x]` · S1.2 `[x]` · S1.3 `[x]` · S1.4 `[x]`              | `DONE`        | 03/12/2026: lint/build, 26 unit tests, 20 HTTP/PostgreSQL E2E tests, Docker dev/prod và Linux bcrypt runtime pass         |
| **E2** | Admin: Users & Incident Types  | S2.1 `[x]` · S2.2 `[x]` · S2.3 `[x]`                           | `DONE`        | 04/12/2026: rà soát S2.2–S2.3; 53 E2E PASS. 09/12/2026: gỡ runner test theo yêu cầu; lint/build và 26 unit tests PASS     |
| **E3** | Uploads & Alerts               | S3.1 `[ ]` · S3.2 `[ ]` · S3.3 `[ ]` · S3.4 `[ ]` · S3.5 `[ ]` | `TODO`        | Chờ E1, E2                                                                                                                |
| **E4** | Incidents & Incident Logs      | S4.1 `[ ]` · S4.2 `[ ]` · S4.3 `[ ]` · S4.4 `[ ]` · S4.5 `[ ]` | `TODO`        | Chờ E3                                                                                                                    |
| **E5** | Units & Gợi ý Điều phối        | S5.1 `[ ]` · S5.2 `[ ]` · S5.3 `[ ]`                           | `TODO`        | Chờ E2                                                                                                                    |
| **E6** | Dispatch Engine & Transactions | S6.1 `[ ]` · S6.2 `[ ]` · S6.3 `[ ]` · S6.4 `[ ]`              | `TODO`        | Chờ E4, E5                                                                                                                |
| **E7** | Realtime Socket.IO & Listeners | S7.1 `[x]` · S7.2 `[ ]`                                        | `IN PROGRESS` | S7.1 triển khai sớm theo yêu cầu nghiệm thu E2: JWT/rooms/expiry/disconnect đã test socket thật; S7.2 chờ nghiệp vụ E3–E6 |
| **E8** | Notifications & SLA Cron       | S8.1 `[ ]` · S8.2 `[ ]` · S8.3 `[ ]`                           | `TODO`        | Chờ E7                                                                                                                    |
| **E9** | Statistics, Simulator & E2E    | S9.1 `[ ]` · S9.2 `[ ]` · S9.3 `[ ]`                           | `TODO`        | Chờ E6, E8                                                                                                                |

---

### Bảo trì công cụ kiểm thử — 09/12/2026

- [x] Xóa `test-e1-isolated.cjs` và `e2-postman.mjs` trong `backend/scripts/`, gỡ các lệnh gọi runner và cập nhật hướng dẫn E2E/Postman; giữ `watch-socket.mjs` và các bộ test trong `src/`, `test/`. Backend `pnpm lint`, `pnpm test` (**7 suites / 26 tests**) và `pnpm build` PASS.

## E0 — Nền móng, Hạ tầng & Core Foundation

### S0.1 — Core Foundation & Docker Environment (`P0`, Enabler) — **DONE**

- [x] Khung thư mục `bootstrap/`, `config/`, `common/`, `shared/`, `database/`, `modules/health/`.
- [x] Validate biến môi trường bằng Zod (`src/config/env.validation.ts` + `env-file.ts` hỗ trợ `.env.dev`/`.env.prod`).
- [x] Cấu hình TypeORM driver `pg`, `SnakeNamingStrategy`, `synchronize: false`, Connection Pool (`src/config/database.config.ts`, `src/database/data-source.ts`).
- [x] `BaseUuidEntity` với khóa chính UUIDv7 (`src/shared/entities/base-uuid.entity.ts`).
- [x] Logging `nestjs-pino` + `pino-pretty` (dev) + redact trường nhạy cảm (`src/config/logger.config.ts`).
- [x] `CorrelationIdMiddleware` (`x-request-id`), `AllExceptionsFilter`, `TransformInterceptor`.
- [x] `setup-app.ts`: Helmet, Cookie Parser, CORS động, `ValidationPipe`, `/api/v1`, Swagger `/api/docs`, Throttler Global Guard.
- [x] Pass `pnpm lint`, `pnpm test` (7 tests), `pnpm build`.

### S0.2 — Schema 12 bảng, TypeORM Entities, Migration đầu tiên & Seed (`P0`, Enabler) — **DONE**

- [x] Khai báo entity cho toàn bộ 12 bảng theo [`erd.md`](../../03-database/erd.md), dùng các lớp cơ sở UUIDv7 tương ứng với cột thời gian của từng bảng:
  - [x] `users`, `refresh_tokens`
  - [x] `incident_types`, `alerts`, `alert_attachments`
  - [x] `incidents` (`@VersionColumn`), `incident_attachments`
  - [x] `units`, `dispatches` (cả hai có `@VersionColumn`), `dispatch_attachments`
  - [x] `incident_logs`, `notifications`
- [x] Sinh migration đầu tiên (`pnpm migration:generate`) gồm đầy đủ FK `ON DELETE RESTRICT`, composite indexes và partial index `IDX_alerts_new_location`.
- [x] Chạy `pnpm migration:run` và kiểm tra `pnpm migration:revert` hoạt động sạch.
- [x] Viết `src/database/seeds/seed.ts` (idempotent): 5 loại sự cố, 5 đội lực lượng tại TP.HCM, 11 tài khoản mẫu `{Role}@123`.
- [x] Xác nhận entity khớp schema sau migration, chạy seed hai lần và pass 4 bài kiểm thử HTTP trên PostgreSQL 16.

### S0.3 — Tầng `common/` dùng chung: Enums, Errors, State Machine & Utils (`P0`, Enabler) — **DONE**

- [x] `src/common/enums/`: `UserRole`, `AlertSource`, `AlertStatus`, `IncidentPriority`, `IncidentStatus`, `DispatchStatus`, `UnitType`, `UnitStatus`, `NotificationType`, `LogAction`.
- [x] `src/common/errors/`: Các class lỗi nghiệp vụ chuẩn (`InvalidTransitionError`, `ReasonRequiredError`, `ResolutionRequiredError`, `MissingClassificationError`, `UnitNotAvailableError`, `UnitHasActiveDispatchError`, `IncidentNotDispatchableError`, `ForbiddenScopeError`).
- [x] `src/common/state-machine/`: Interface `TransitionRule` và hàm thuần `findTransition()`.
- [x] `src/common/events/domain-events.ts`: Hằng số tên sự kiện nội bộ `EventEmitter2` và payload interfaces.
- [x] `src/common/utils/geo.util.ts` (Haversine distance in meters + bounding box) và `code-generator.util.ts` (`INC-YYYYMMDD-NNNN`).
- [x] Unit test đạt 100% cho `geo.util.ts` và `findTransition()`.
- [x] Pass `pnpm lint`, `pnpm test` (20 tests) và `pnpm build` với Node.js 24.

---

## E1 — Xác thực, Phiên làm việc & Phân quyền (`auth`)

### S1.1 — Đăng ký tài khoản `REPORTER` (`POST /api/v1/auth/register`) (`P0`) — **DONE**

- [x] Tạo `RegisterDto` (email, password min 8 và tối đa 72 byte UTF-8, fullName, phone optional); field lạ hoặc sai kiểu trả 400.
- [x] Implement `AuthService.register()`: chuẩn hóa email, kiểm tra trùng và unique violation (`409 EMAIL_ALREADY_EXISTS`), hash `bcrypt` (salt 10), ép `role = REPORTER`.
- [x] Đánh dấu `@Public()`.

### S1.2 — Đăng nhập JWT (`POST /api/v1/auth/login`) (`P0`) — **DONE**

- [x] Tạo `LoginDto` và `JwtStrategy` (`passport-jwt`); kiểm tra HS256/exp và đọc role/unitId/isActive hiện tại từ DB.
- [x] Implement `AuthService.login()`: kiểm tra `isActive`, đối chiếu `bcrypt`, cấp `accessToken` (15m) + opaque `refreshToken` (7d), lưu hash SHA-256 vào `refresh_tokens`. Sai/khóa/xóa mềm cùng trả 401.

### S1.3 — Làm mới phiên & Đăng xuất (`P0`) — **DONE**

- [x] `POST /api/v1/auth/refresh`: Rotation trong transaction với khóa bản ghi, đặt `isRevoked=true` / `is_revoked` cho token cũ theo ERD, cấp cặp mới. Tái sử dụng trả 401; race chỉ một thành công; INSERT lỗi rollback revoke cũ.
- [x] `POST /api/v1/auth/logout`: Bearer + body refreshToken; thu hồi đúng phiên thuộc user, idempotent với token đã thu hồi/hết hạn của chính user, không thu hồi thiết bị khác.

### S1.4 — `/auth/me` & Hệ thống Guards/Decorators (`P0`) — **DONE**

- [x] `src/common/decorators/`: `@Public()`, `@Roles(...)`, `@CurrentUser()`.
- [x] `src/common/guards/`: `JwtAuthGuard` và `RolesGuard` qua `APP_GUARD`, `ApiKeyGuard` (`x-api-key`); giữ ThrottlerGuard, Health và Swagger public.
- [x] `GET /api/v1/auth/me`: Trả hồ sơ user hiện tại dạng allowlist (unitId null hoặc UUID), không trả passwordHash.
- [x] Unit tests cho `AuthService` và `RolesGuard`; E2E kiểm chứng 5 role, validation, scope logout, replay/race, rollback thật, token lỗi và Health/Swagger/429.

**Bàn giao E1:** `backend/README.md` và API contract §4.1 ghi rõ payload/giới hạn. Runner nghiệm thu trước đây tự tạo PostgreSQL 16 riêng, apply migration thật, mở HTTP ngẫu nhiên, rồi dọn container test. Từ 09/12/2026, các runner kiểm thử trong `backend/scripts/` đã được gỡ; xem README backend để chạy bộ Jest với database kiểm thử tự chuẩn bị. Các kết quả nghiệm thu bên dưới là lịch sử trước khi gỡ runner. Không đổi schema E0 hoặc frontend. Access JWT còn hiệu lực đến exp sau logout; email index E0 vẫn case-sensitive nên mọi writer phải chuẩn hóa qua UsersService. Ghép register/proxy lỗi là FE; Socket.IO Gateway là E7. Không đánh hoàn thành S1.5 frontend.

---

### Checklist nghiệm thu E1 — kiểm tra lại ngày 03/12/2026

Đã đối chiếu checklist với `AuthService`, `AuthController`, `UsersService`, `JwtStrategy`, DTO/Guards/Decorators và các test hiện có. Kết quả chạy lại từ `backend/`:

- [x] `pnpm lint`: PASS, không lỗi ESLint.
- [x] `pnpm test`: PASS, **7 suites / 26 tests**.
- [x] `pnpm build`: PASS, TypeScript strict biên dịch thành công.
- [x] `pnpm test:e2e`: PASS, **2 suites / 20 tests**, PostgreSQL 16 riêng và HTTP thật; migration được áp dụng, container test được dọn sau chạy.
- [x] Chuỗi Auth đã quan sát: **register 201 → login 200 → me 200 → refresh 200 → logout 200 → refresh 401**.
- [x] Race register chỉ một 201, request còn lại 409; race refresh chỉ một 200, request còn lại 401.
- [x] Rollback refresh khi PostgreSQL từ chối INSERT: token cũ chưa bị thu hồi; lỗi 500 không lộ lỗi DB riêng tư.
- [x] Guard/validation: 5 role, JWT sai/hết hạn/sai thuật toán, trạng thái tài khoản hiện tại, scope logout, API key và throttling được kiểm chứng.
- [x] Health public, Swagger và response envelope không regression; log 500/503 trong test là nhánh lỗi được chủ động tạo và assert.

**Phạm vi xác nhận:** DONE cho backend S1.1–S1.4. Không xác nhận thay S1.5 frontend/E7, không thay trạng thái các Epic chưa triển khai. Lượt kiểm tra lại này không sửa code nghiệp vụ hoặc commit/push. Docker dev/prod và Linux bcrypt runtime đã được kiểm chứng ở lượt triển khai E1 trước đó, không tính là lệnh vừa chạy lại trong checklist này.

---

## E2 — Quản trị Hệ thống (`users`, `incident-types`)

### S2.1 — Quản lý tài khoản nội bộ (`ADMIN`) (`P0`) — **DONE**

- [x] `GET /api/v1/users`: Phân trang, lọc theo `role`, `isActive`, tìm kiếm; không lộ `passwordHash`.
- [x] `POST /api/v1/users`: Tạo tài khoản nội bộ; bắt buộc `unitId` hợp lệ nếu `role === RESPONDER` (`FR-UNIT-05`).
- [x] `GET /api/v1/users/:id`, `PATCH /api/v1/users/:id`.
- [x] `GET /api/v1/users/unit-options` (`ADMIN`): danh sách `{id,name,type}` cho FE chọn đơn vị chưa xóa; không triển khai CRUD units của E5.

### S2.2 — Phân lại vai trò & Khóa/Mở tài khoản (`P0`) — **DONE**

- [x] `PATCH /api/v1/users/:id/role`: Đổi vai trò, thu hồi `refresh_tokens`, phát sự kiện nội bộ ngắt socket user.
- [x] `PATCH /api/v1/users/:id/status`: Khóa/mở `isActive`, chặn tự khóa chính mình, phát sự kiện ngắt socket khi `isActive = false`.
- [x] Transaction khóa account trước refresh token; login/refresh E1 dùng cùng thứ tự để không lọt phiên mới khi E2 thu hồi; đổi unit RESPONDER cũng thu hồi phiên.

#### Rà soát S2.2 — 04/12/2026

- [x] Tái hiện lỗi bằng test trước khi sửa: UUID viết hoa vượt kiểm tra tự khóa; khóa/đổi role bằng UUID viết hoa bỏ sót ngắt socket; cùng unit khác cách viết hoa/thường bị coi là thay đổi quyền.
- [x] Kiểm tra tự khóa trên tài khoản đã khóa trong transaction, trả `422 SELF_LOCK_FORBIDDEN` với cả UUID thường/hoa; dữ liệu, refresh token và socket được giữ nguyên khi bị từ chối.
- [x] Dùng ID chuẩn từ database để thu hồi phiên và phát `user.sessions-invalidated`; kiểm chứng ngắt mọi thiết bị đúng user sau commit, không ngắt user khác.
- [x] Chuẩn hóa `unitId` từ bản ghi Unit đã kiểm tra; gửi lại cùng role/unit hoặc trạng thái đang active không thu hồi phiên hay phát sự kiện đổi quyền.
- [x] `pnpm lint`, `pnpm test` (**7 suites / 26 tests**), `pnpm build` và `pnpm test:e2e` (**4 suites / 49 tests**, gồm **19 E2 Admin + 20 E0/E1 + 10 Socket.IO**) PASS. E2E dùng PostgreSQL 16 tạm, migration thật và HTTP/Socket.IO thật; runner đã dọn container kiểm thử.
- [x] Cập nhật API contract §3.2, backend README và hướng dẫn socket. Phạm vi xác nhận là backend S2.2; frontend E2 vẫn thuộc checklist riêng.

### S2.3 — Quản trị danh mục loại sự cố (`incident-types`) (`P0`) — **DONE**

- [x] `GET /api/v1/incident-types` (mọi role đã đăng nhập).
- [x] `POST /api/v1/incident-types`, `PATCH /api/v1/incident-types/:id` (`ADMIN`): giữ nguyên thứ tự mảng `suggestedUnitTypes` (`BR-15`), hỗ trợ vô hiệu hóa `isActive = false` (không xóa cứng).
- [x] GET chi tiết, DELETE alias vô hiệu hóa trả 204; ADMIN xem danh mục không hoạt động và kích hoạt lại; PATCH đồng thời không ghi đè trường không gửi.

#### Rà soát S2.3 — 04/12/2026

- [x] Tái hiện lỗi POST tên/mô tả chứa NUL trả 500 từ PostgreSQL; bổ sung validation cho cả POST/PATCH để trả `400 VALIDATION_FAILED`, không ghi dữ liệu lỗi. `description: null` vẫn xóa mô tả hợp lệ.
- [x] Kiểm chứng tạo đồng thời trùng mã chỉ một request trả 201, request còn lại trả `409 INCIDENT_TYPE_CODE_EXISTS`; sửa đồng thời về cùng mã chỉ một request thành công, request xung đột không ghi dở các trường khác. Mã của loại đã vô hiệu hóa vẫn được giữ.
- [x] Kiểm chứng DELETE lặp lại trả 204, cảnh báo/sự cố đang tham chiếu giữ nguyên dữ liệu và liên kết; kích hoạt lại cùng ID, hỗ trợ `displayOrder: 0` và `suggestedUnitTypes: []`.
- [x] Cả bốn vai trò không phải ADMIN chỉ thấy danh mục hoạt động; yêu cầu danh mục không hoạt động trả 403, đọc chi tiết loại không hoạt động trả 404. Thứ tự chuyên môn BR-15 và cập nhật PATCH đồng thời tiếp tục PASS.
- [x] `pnpm lint`, `pnpm test` (**7 suites / 26 tests**), `pnpm build` và `pnpm test:e2e` (**4 suites / 53 tests**, gồm **23 E2 Admin + 20 E0/E1 + 10 Socket.IO**) PASS. Dùng PostgreSQL 16 tạm, migration thật và HTTP/Socket.IO thật; runner đã dọn container.
- [x] Đồng bộ API contract §3.3, giới hạn/ý nghĩa trường trong Swagger, backend README và số lượng test trong hướng dẫn socket. Phạm vi hoàn thành là backend S2.3.

### Checklist nghiệm thu & bàn giao E2 — 03/12/2026

- [x] `pnpm lint`, `pnpm test` (**7 suites / 26 tests**) và `pnpm build`: PASS.
- [x] `pnpm test:e2e` / `pnpm test:e2:isolated`: **3 suites / 37 tests**, trong đó **17 bài E2**, chạy với HTTP thật và PostgreSQL 16 riêng, apply migration E0 và dọn container do runner tạo.
- [x] RBAC cả 5 role, DTO strict, phân trang/lọc/tìm kiếm, email chuẩn hóa/tranh chấp, bcrypt 10, không lộ mật khẩu/hash và bỏ qua user/unit xóa mềm.
- [x] Role/unit/status, self-lock, thu hồi mọi thiết bị, rollback thực khi revoke lỗi, chỉ phát event sau commit, refresh đồng thời với khóa/đổi role và cập nhật profile đồng thời.
- [x] Danh mục active/inactive, thứ tự gợi ý BR-15, code trùng, vô hiệu hóa không xóa, kích hoạt lại và PATCH rỗng/đồng thời.
- [x] Docker `production` build PASS với `backend/pnpm-lock.yaml`; không thay schema/migration E0, không bật synchronize.
- [x] `backend/README.md` và API contract §3.2–3.3 ghi payload, mã lỗi, query và sự kiện bàn giao cho FE/E7.
- [x] Đối chiếu lại S2.1–S2.3 và thêm [Postman acceptance](../../../backend/postman/README.md): **71/71 request, 283/283 assertion PASS** bằng Newman 6.2.1 trên AppModule thật, migration/seed E0 và Auth E1; chạy lại **37/37 E2E PASS**. Môi trường Postman tách database/cổng, không sửa `.env`/volume phát triển; chế độ thủ công và Ctrl+C dọn container đã kiểm chứng. Không dùng kết quả Postman để xác nhận Gateway của E7.

**Phạm vi DONE:** backend S2.1–S2.3. Frontend `/admin/users`, `/admin/incident-types` chưa thực hiện. `user.sessions-invalidated` là sự kiện nội bộ EventEmitter2 sau commit; S7.1 bổ sung bên dưới đã lắng nghe và kiểm chứng ngắt socket thật, không tính thay bằng assertion REST của collection. JWT REST tiếp tục đọc role/unit/isActive hiện tại theo E1. Log 500/503 trong bộ test là lỗi chủ động tạo để kiểm chứng rollback và error contract. Chưa commit/push.

---

## E3 — Tải tệp & Tiếp nhận Cảnh báo (`uploads`, `alerts`)

### S3.1 — Upload ảnh an toàn (`POST /api/v1/uploads`) (`P0`)

- [ ] Validate tối đa 5 ảnh, mỗi file ≤ 5 MB (`5,242,880` bytes), whitelist `image/jpeg`, `image/png`, `image/webp`.
- [ ] Kiểm tra magic bytes (không chỉ tin `mimetype`/đuôi file), đổi tên bằng UUIDv7, lưu vào `UPLOAD_DIR`.
- [ ] Endpoint phục vụ ảnh an toàn, chống Path Traversal.

### S3.2 — Gửi báo cáo `REPORTER` (`POST /api/v1/alerts`) (`P0`)

- [ ] Tạo Alert `source = REPORTER`, `status = NEW`, gắn tối đa 5 ảnh vào `alert_attachments`.
- [ ] Áp dụng rate limit chống spam cho Reporter (`429 RATE_LIMIT_EXCEEDED`, `FR-ALERT-08`).
- [ ] Emit `alert.created` sau commit.

### S3.3 — Nhập cảnh báo thủ công & Webhook tự động (`P0`)

- [ ] `POST /api/v1/alerts/manual` (`OPERATOR`): hỗ trợ cờ "Lưu và xác nhận ngay" (`NEW → CONFIRMED` trong 1 transaction).
- [ ] `POST /api/v1/alerts/automated` (`@Public()` + `ApiKeyGuard`): kiểm tra `x-api-key`, lưu `source = AUTOMATED`, `status = NEW` (`BR-14`).

### S3.4 — Hàng đợi `NEW` & Kiểm tra trùng lặp (`P0`)

- [ ] `GET /api/v1/alerts`: Sắp xếp theo ưu tiên và `receivedAt`, lọc theo `status`.
- [ ] `GET /api/v1/alerts/:id/check-duplicate`: Bounding box + Haversine ≤ 100m, lệch ≤ 10 phút (`FR-ALERT-07`, `BR-11`).

### S3.5 — Xử lý Alert: Confirm, Dismiss, Merge (`P0`)

- [ ] Tạo `alerts/alert-transitions.ts`.
- [ ] `POST /api/v1/alerts/:id/confirm` (`TR-AL-01`): Transaction tạo `Incident` (`CONFIRMED`, mã `INC-YYYYMMDD-NNNN`), cập nhật Alert, ghi `incident_logs`, emit `alert.resolved` + `incident.created`.
- [ ] `POST /api/v1/alerts/:id/dismiss` (`TR-AL-02`): Bắt buộc `reason` (`422 REASON_REQUIRED`), ghi `handledAt`, emit `alert.resolved`.
- [ ] `POST /api/v1/alerts/:id/merge` (`TR-AL-03`): Gắn vào Incident đang mở, ghi log trên Incident đích, emit `alert.resolved` + `incident.updated`.

---

## E4 — Quản lý Sự cố & Nhật ký Bất biến (`incidents`, `incident-logs`)

### S4.1 — Tạo sự cố trực tiếp & Xác nhận `NEW → CONFIRMED` (`P0`)

- [ ] `POST /api/v1/incidents` (`OPERATOR`, `COMMANDER`): sinh mã duy nhất `INC-YYYYMMDD-NNNN` (`BR-01`).
- [ ] `POST /api/v1/incidents/:id/confirm` (`TR-IN-01`): kiểm tra đủ loại, priority, tọa độ.

### S4.2 — Danh sách, Chi tiết (`allowedActions`) & Che SĐT (`P0`)

- [ ] `GET /api/v1/incidents`: Phân trang, lọc đa tiêu chí, tìm kiếm theo mã/tiêu đề; áp dụng Data Scope (`REPORTER` own, `RESPONDER` được giao, `OPERATOR`/`COMMANDER`/`ADMIN` toàn bộ).
- [ ] `GET /api/v1/incidents/:id`: Trả về kèm `allowedActions` tính từ `incident-transitions.ts` + role.
- [ ] Che `reporter.phone` với mọi role không phải `OPERATOR`/`COMMANDER` (`BR-09`).

### S4.3 — Cập nhật thông tin & Đổi mức ưu tiên (`P0`)

- [ ] `PATCH /api/v1/incidents/:id`: Kiểm tra `@VersionColumn`, ghi log giá trị cũ/mới.
- [ ] `PATCH /api/v1/incidents/:id/priority`: Bắt buộc `reason` (`BR-12`), ghi log, emit `incident.updated`.

### S4.4 — Đóng, Hủy & Mở lại sự cố (`P0`)

- [ ] `POST /api/v1/incidents/:id/close` (`TR-IN-07`): `RESOLVED → CLOSED`, bắt buộc `resolutionNote` (`422 RESOLUTION_REQUIRED`).
- [ ] `POST /api/v1/incidents/:id/cancel` (`TR-IN-08`): Bắt buộc `reason`; transaction lock `INCIDENT → DISPATCH → UNIT`, thu hồi mọi lệnh active, giải phóng Unit.
- [ ] `POST /api/v1/incidents/:id/reopen` (`TR-IN-09`, chỉ `COMMANDER`): `RESOLVED/CLOSED → CONFIRMED`, bắt buộc `reason`, giữ lệnh cũ, không reset SLA.

### S4.5 — Nhật ký bất biến `incident-logs` (`P0`)

- [ ] `IncidentLogsService.record(...)` chạy trong cùng transaction của nghiệp vụ.
- [ ] `GET /api/v1/incidents/:id/logs`: Timeline theo thời gian (chặn `REPORTER`).
- [ ] Đảm bảo bảng `incident_logs` không có API sửa/xóa (`FR-LOG-02`).

---

## E5 — Quản lý Lực lượng & Gợi ý Điều phối (`units`)

### S5.1 — Danh bạ lực lượng (`P0`)

- [ ] `GET /api/v1/units`, `POST /api/v1/units`, `PATCH /api/v1/units/:id` (`ADMIN`, `OPERATOR`). Chặn đặt tay `BUSY`.

### S5.2 — Ca trực & Vị trí lực lượng (`P0`)

- [ ] `units/unit-transitions.ts`.
- [ ] `PATCH /api/v1/units/:id/status`: `AVAILABLE ↔ OFFLINE` (chặn `BUSY → OFFLINE` bằng `409 UNIT_HAS_ACTIVE_DISPATCH`, kiểm tra scope `unitId` cho `RESPONDER`).
- [ ] `PATCH /api/v1/units/:id/location`: Cập nhật tọa độ thủ công, emit `unit.updated`.

### S5.3 — Gợi ý lực lượng điều phối (`P0`)

- [ ] `GET /api/v1/units/suggestions?incidentId=...`: Lọc `AVAILABLE`, sắp xếp theo thứ tự `suggestedUnitTypes` trước (`BR-15`), khoảng cách Haversine (mét) tăng dần sau.

---

## E6 — Động cơ Điều phối Hiện trường (`dispatch`)

### S6.1 — Giao lệnh điều phối thủ công (`POST /api/v1/dispatches`) (`P0`)

- [ ] Lock bi quan theo đúng thứ tự **`INCIDENT → DISPATCH → UNIT`** trong 1 transaction.
- [ ] Kiểm tra Incident dispatchable, kiểm tra Unit `AVAILABLE` (`409 UNIT_NOT_AVAILABLE`), kiểm tra `@VersionColumn`.
- [ ] Tạo Dispatch `ASSIGNED`, Unit → `BUSY`, recompute `deriveIncidentStatus`, ghi `incident_logs`.
- [ ] Emit `dispatch.assigned`, `dispatch.updated`, `unit.updated`, `incident.updated` sau commit.

### S6.2 — Thu hồi lệnh điều phối (`POST /api/v1/dispatches/:id/cancel`) (`P0`)

- [ ] Bắt buộc `reason`; transaction đặt Dispatch `CANCELLED`, giải phóng Unit nếu hết lệnh active, recompute `deriveIncidentStatus`, ghi log.

### S6.3 — Việc của tôi & Chấp nhận/Từ chối (`RESPONDER`) (`P0`)

- [ ] `GET /api/v1/dispatches/my-tasks` (lọc `unitId === user.unitId`).
- [ ] `POST /api/v1/dispatches/:id/accept`: Kiểm tra scope `unitId`, `ASSIGNED → ACCEPTED`.
- [ ] `POST /api/v1/dispatches/:id/decline`: Bắt buộc `reason`; `ASSIGNED → DECLINED`, Unit → `AVAILABLE`, `deriveIncidentStatus` về `CONFIRMED` nếu hết lệnh active (`BR-08`), không tự giao lại.

### S6.4 — Cập nhật tiến độ & Hàm suy diễn trạng thái (`P0`)

- [ ] `POST /api/v1/dispatches/:id/en-route` (`ACCEPTED → EN_ROUTE`).
- [ ] `POST /api/v1/dispatches/:id/on-scene` (`EN_ROUTE → ON_SCENE` → Incident `IN_PROGRESS`, ghi `firstOnSceneAt`).
- [ ] `POST /api/v1/dispatches/:id/done` (`ON_SCENE → DONE` + `resultNote` + ≤ 5 ảnh `dispatch_attachments` → Unit `AVAILABLE` → Incident `RESOLVED` nếu hết lệnh active và có ≥ 1 `DONE`).
- [ ] Unit test bắt buộc 100% cho `deriveIncidentStatus`, `dispatch-transitions`, và transaction rollback/locking.

---

## E7 — Thời gian thực Socket.IO (`realtime`)

### S7.1 — `RealtimeGateway`, JWT Handshake & Rooms (`P0`) — **DONE**

- [x] Middleware handshake xác thực JWT HS256 qua E1 JwtService/JwtStrategy (từ chối `UNAUTHORIZED` nếu lỗi, user bị khóa hoặc xóa mềm).
- [x] Tự động join phòng `Rooms.user(id)`, `Rooms.role(role)`, `Rooms.unit(unitId)` theo DB hiện tại; không nhận room/scope từ client.
- [x] Hẹn giờ ngắt kết nối theo `exp` của token và lắng nghe lệnh ngắt socket khi Admin khóa/đổi role/đổi unit user sau commit E2.
- [x] RealtimeModule riêng, không inject Gateway vào module nghiệp vụ; CORS và Origin WebSocket cùng dùng CORS_ORIGIN; dọn timer/registry, chặn handshake đang chờ khi E2 thu hồi.
- [x] Frontend tái sử dụng SocketProvider/AuthService: expiry refresh một lần; invalidated logout; server disconnect thiếu control event có fallback; network reconnect giữ backoff/refetch có sẵn.
- [x] 03/12/2026: backend lint/build và **26 unit tests PASS**; **47 HTTP/PostgreSQL/Socket.IO tests PASS** (37 hồi quy E0–E2 + 10 socket thật); frontend lint/typecheck/build và **28 test socket/auth/realtime PASS**.
- [x] Bàn giao [socket setup/acceptance](../../../backend/postman/SOCKET.md), `socket:watch` và `test:socket:isolated`; giữ API E2/schema E0 và token policy E1.
- [x] Sau tích hợp Gateway: collection Postman vẫn **71 request / 283 assertion PASS**; Docker production image với Socket.IO/lockfile mới build PASS.

**Ranh giới:** triển khai sớm S7.1 theo yêu cầu kiểm thử BE/E2. S7.2 (routing 9 sự kiện nghiệp vụ), Notification/SLA và bản đồ dữ liệu thật chưa hoàn thành. Kiểm thử socket gồm handshake 5 role, CORS cả hai transport, expiry/refresh, nhiều thiết bị, đổi role/unit, rollback và handshake race; không dùng kết quả REST để xác nhận socket.

### S7.2 — `RealtimeListener` & Event Routing (`P0`)

- [ ] `events/socket-events.ts`: Định nghĩa đủ 9 sự kiện chuẩn kèm `BaseEventPayload` (`eventId`, `occurredAt`).
- [ ] `realtime.listener.ts`: Lắng nghe `@OnEvent(...)` sau commit, phát payload tối giản (không SĐT/mô tả dài/ảnh) bằng `.to(...).emit(...)`.

---

## E8 — Thông báo Cá nhân & Giám sát SLA (`notifications`, `sla`)

### S8.1 — `NotificationsListener` lưu DB trước khi emit (`P1`)

- [ ] Lắng nghe domain events → `INSERT` bảng `notifications` → emit `notification.created` tới `user:{userId}`.

### S8.2 — API Thông báo cá nhân (`P1`)

- [ ] `GET /api/v1/notifications`, `GET /api/v1/notifications/unread-count`, `PATCH /api/v1/notifications/:id/read` (kiểm tra scope `own`), `POST /api/v1/notifications/mark-all-read`.

### S8.3 — Cron quét vi phạm SLA (`P1`)

- [ ] Cài `@nestjs/schedule`, tạo `sla.constants.ts` và `@Cron` theo `SLA_CHECK_INTERVAL_SECONDS` (30s).
- [ ] Đánh dấu breach một lần (không reset khi reopen), lưu notification và emit `sla.breached` tới `role:OPERATOR`, `role:COMMANDER`.

---

## E9 — Thống kê, Giả lập & Kiểm thử E2E (`statistics`, `scripts`, `test`)

### S9.1 — API KPI Tổng quan & SLA Breached (`P1`)

- [ ] `GET /api/v1/statistics/overview` & `GET /api/v1/statistics/sla-breached` (`OPERATOR`, `COMMANDER`, `ADMIN`).

### S9.2 — API Biểu đồ & Thời gian phản hồi (`P1`)

- [ ] `GET /api/v1/statistics/incidents-by-type` & `GET /api/v1/statistics/incidents-timeline` (`OPERATOR`, `COMMANDER`, `ADMIN`).
- [ ] `GET /api/v1/statistics/response-times` (chỉ `COMMANDER`, `ADMIN`; trả `403` với `OPERATOR`).

### S9.3 — Script Giả lập & E2E Golden Flow (`P0`)

- [ ] `scripts/simulate-alerts.ts` (`pnpm simulate`): Bắn cảnh báo tự động qua `POST /api/v1/alerts/automated` kèm `x-api-key`.
- [ ] E2E Test (`test/`): Kiểm thử toàn bộ **Luồng Vàng MVP** (Alert → Confirm → Suggest & Dispatch → Accept → En-route → On-scene → Done → Close), kiểm tra che SĐT (`BR-09`) và Soft Delete (`BR-03`).

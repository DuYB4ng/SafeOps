# SafeOps — Backend Execution Plan (NestJS + TypeORM + Socket.IO)

## S7.5-BE — Proxy Dẫn đường & Giao thông Thời gian thực TomTom (24/12/2026)

Assignee: DuYB4ng (AI hỗ trợ). Status: IN_PROGRESS. Branch: `feature/map-live-traffic-routing`. Commit/PR: —.
Scope: Module chỉ đọc `src/modules/routing/` (`GET /api/v1/routing/status`, `GET /api/v1/routing/directions`, `GET /api/v1/routing/traffic-tiles/:z/:x/:y`), biến môi trường `TOMTOM_API_KEY` / `TOMTOM_TIMEOUT_MS` trong `env.validation.ts` và `.env.example`. Không sửa schema/migration, không sửa `GET /units/suggestions` (`S5.3`).
Contract: [`docs/04-api/api-contract.md`](../../04-api/api-contract.md) mục Nền bản đồ ổn định & Dẫn đường giao thông thời gian thực (`§3.12`, `§4.8`, `§5`).
Development dependency: Foundation E0/E1 (`JwtAuthGuard`, `RolesGuard`, `ThrottlerGuard`, `geo.util` Haversine) đã sẵn sàng trên `development`. Integration dependency: `TOMTOM_API_KEY` thật khi nghiệm thu kết nối TomTom live. Handoff: PARTIAL (code & unit/HTTP contract tests đã PASS local, chờ cấu hình `TOMTOM_API_KEY` nghiệm thu live và review/merge PR).

- [x] Khai báo `TOMTOM_API_KEY` (optional string) và `TOMTOM_TIMEOUT_MS` (optional number, mặc định `8000`) trong cấu hình môi trường Backend + `.env.example`.
- [x] Tạo `RoutingModule`, `RoutingController`, `RoutingService` và DTO kiểm định strict cho `status`, `directions` (tọa độ hợp lệ, chặn `< 10m` với `422 INVALID_ROUTE_POINTS`, throttle `30 req/phút`, cache bộ nhớ 45s tối đa 200 mục, phân mức `CLEAR`/`MODERATE`/`HEAVY`) và `traffic-tiles/:z/:x/:y` (`z` trong `6..19`, `x/y` trong `0..2^z-1`, cache 60s tối đa 500 tile, `image/png`).
- [x] Thực thi RBAC `@Roles(OPERATOR, COMMANDER, ADMIN, RESPONDER)` (chặn `REPORTER` với `403 FORBIDDEN_ROLE`) và chuẩn hóa lỗi `400`/`401`/`403`/`422`/`429`/`503 TRAFFIC_ROUTING_UNAVAILABLE`, tuyệt đối không lộ `TOMTOM_API_KEY` hoặc URL upstream.
- [x] Viết unit test `routing.service.spec.ts` + HTTP contract test `routing.controller.spec.ts` kiểm tra đủ happy/error paths, RBAC 5 vai trò, validation strict, binary `StreamableFile` PNG, cache và fallback `503` khi thiếu khóa; PASS `pnpm --dir SafeOps/backend lint`, `test` (19/19 suites, 102/102 tests), `build` ngày 24/12/2026.
- [ ] Cấu hình `TOMTOM_API_KEY` nghiệm thu tích hợp thật cùng Frontend `/map`, review/merge PR và chuyển handoff AVAILABLE.

## S1.4-BE follow-up — Hồ sơ Reporter (23/12/2026)

**29/12/2026 · Codex · feature/google-oauth · IN_PROGRESS** Áp dụng đúng 10 chữ số cho phone khi đăng ký, sửa hồ sơ và quản trị user theo API Contract. Giữ nullable theo endpoint. PASS pnpm test:e4:isolated 238/238 trên PostgreSQL 16, gồm kiểm tra 9/10/11 chữ số. Chưa commit/PR.

Assignee: Người dùng / Codex hỗ trợ. Status: IN_PROGRESS. Branch: `feature/password-management`. Commit/PR: —. Người dùng duyệt phương án sửa họ tên/SĐT; checkout chưa có API self-update, chỉ có PATCH users dành ADMIN. Scope: bổ sung PATCH auth/me, DTO strict, UsersService cập nhật own trong transaction, không schema/migration/revoke/event mới. Contract: API Contract mục Cập nhật hồ sơ Reporter. Development dependency: Auth/JWT/Roles/Users hiện hữu đã kiểm tra; PostgreSQL thật và FE đã nghiệm thu local, evidence bên dưới. Handoff PARTIAL vì chưa review/merge; không nâng Story/Epic DONE.

- [x] `PATCH /api/v1/auth/me` giới hạn REPORTER/own, DTO strict, trim tên/SĐT và xóa SĐT bằng null; role/active kiểm lại dưới khóa User, response allowlist.
- [x] PASS `pnpm.cmd lint`, `pnpm.cmd test` (17 suites / 90 tests), `pnpm.cmd build`. Lượt đầu lỗi TypeScript do spread entity làm mất prototype; sửa bằng Object.assign trên entity đã khóa. Lint test được sửa kiểu body response rồi chạy lại PASS.
- [x] Jest qua `pnpm.cmd test:e9:isolated` báo 16 suites / 233 tests PASS, gồm hai ca HTTP mới cho cập nhật/lưu DB/xóa SĐT/giữ phiên và 401/403/field bảo vệ/input sai/không mutation. PostgreSQL 16 riêng có migration thật; runner đã dọn container test. [Log local](../../../output/password-management/profile-backend-e2e.log) ignored; wrapper PowerShell chuyển stderr cảnh báo vào file trả exit 1 dù Jest báo toàn bộ PASS, không suy diễn CI.
- [x] Browser ↔ proxy ↔ Nest ↔ PostgreSQL development thật: 1/1 PASS cùng form đổi mật khẩu; profile lưu, header đổi tên, reload còn dữ liệu, GET với access token cũ vẫn 200; không mock API/Socket. Tài khoản test riêng được soft-delete/vô hiệu hóa và thu hồi refresh token sau test, không sửa tài khoản hiện có.
- [ ] Commit/review/merge và handoff AVAILABLE. Chưa xác minh CI hoặc nghiệm thu trên nhánh tích hợp, giữ IN_PROGRESS/PARTIAL.

## S1.6-BE / S2.4-BE — Mở rộng mật khẩu (22/12/2026)

Assignee: Người dùng / Codex hỗ trợ. Status: IN_PROGRESS. Branch: `feature/password-management`. PR/commit: —.
Scope: Auth/Users password workflows, SMTP adapter, migration và session invalidation; contract: API Contract mục Mở rộng mật khẩu, ERD extension. Foundation E1/E2 hiện diện trong code; SMTP chưa có dịch vụ theo xác nhận người dùng.

**Follow-up Docker local 22/12/2026:** sửa lỗi 503 do container vẫn giữ node_modules cũ, Nest watch lỗi TS2307 thiếu Nodemailer dù container Up. Đã chạy `docker exec backend-backend-1 pnpm install --frozen-lockfile`, restart riêng backend; xác minh NODE_ENV=development, DB host=db, database=safeops_db trước khi áp dụng migration PasswordManagement1797897600000. Migration đã COMMIT, `migration:show` cả hai mục [X], không reset/seed/xóa volume. Health qua localhost và 127.0.0.1 cổng 3001 đều 200; frontend `/api/auth/refresh` với cookie giả trả 401 đúng contract, không còn 503. Chưa kiểm SMTP thật hoặc nâng trạng thái DONE.

- [x] Endpoint change/forgot/reset/admin-reset, DTO, RBAC, throttle và che dữ liệu; 17 ca password E2E trên PostgreSQL/HTTP/JWT/Socket thật.
- [x] Migration lên/xuống và giữ tài khoản cũ, single-use/expiry/cooldown/concurrency, thu hồi JWT/refresh/Socket; kiểm rollback khi DB từ chối ghi, không emit khi rollback.
- [x] `pnpm.cmd lint`, `pnpm.cmd test` (17 suites / 90 tests), `pnpm.cmd build`; `pnpm.cmd test:e9:isolated` (16 suites / 231 tests) PASS ngày 22/12/2026.
- [ ] SMTP thật, consumer FE, review/merge/handoff. Không tự đánh dấu DONE.

Handoff: PARTIAL. Consumer: FE Auth/Admin. Bốn endpoint theo API Contract mục Mở rộng mật khẩu, reason `PASSWORD_CHANGED`; chưa commit/PR/merge, chưa chuyển AVAILABLE. Test SMTP thay transport, không gửi email ra ngoài; các lớp DB/HTTP/JWT/Socket giữ thật. [Log E2E local](../../../output/password-management/backend-e2e.log) là artifact ignored, chưa thuộc Git/CI. Lượt đầu phát hiện 5 assertion E1 chưa có claim `pv`, đã cập nhật theo contract rồi chạy lại toàn bộ đạt 231/231. Docker test container được dọn; không migrate/reset database phát triển. Còn cấu hình SMTP và nghiệm thu email thật, consumer end-to-end/review/merge. Không nâng gate/Epic hoặc sửa tiến độ Story khác.

> **Master Plan:** [`../implementation-plan.md`](../implementation-plan.md)  
> **Quy chuẩn bắt buộc:** [`AGENTS.md`](../../../AGENTS.md), [`.agent/rules/10-backend-nestjs.md`](../../../.agent/rules/10-backend-nestjs.md), [`.agent/rules/30-database-typeorm.md`](../../../.agent/rules/30-database-typeorm.md), [`.agent/rules/40-realtime-socketio.md`](../../../.agent/rules/40-realtime-socketio.md), [`.agent/rules/50-security-rbac.md`](../../../.agent/rules/50-security-rbac.md).

> **Bản đề xuất v2 — chờ team review.** Đồng bộ với Master Plan v2, không thay đổi phạm vi MVP. E0–E9 là mã nhóm nghiệp vụ, không phải lịch bắt đầu tuần tự.
> **Nguồn tiến độ:** checklist của plan này; đối chiếu mã nguồn, lịch sử merge và bằng chứng kiểm thử được ghi cho từng Story. Owner là vai trò tham chiếu, chưa phải phân công cá nhân. `—` ở Branch/PR/Evidence nghĩa là chưa có thông tin, không phải đã kiểm tra.

## 0. Execution Rules

### 0.1. Quy trình nhận và thực hiện Story

1. Đọc AGENTS.md, rule liên quan, Master Plan §0.4–0.9, AC và checklist của Story được giao. Kiểm tra nhánh, code thật, contract và dependency; không tự nhận toàn Epic.
2. Xác nhận owner thực tế, phạm vi file, dependency phát triển và dependency tích hợp. Mặc định sau E0 cần foundation của team đã merge, contract liên quan đã thống nhất. Có thể làm phần độc lập bằng mock/test trước khi dependency tích hợp sẵn sàng.
3. Mỗi người ưu tiên một Story chính; nếu BLOCKED, ghi rõ phần bị chặn, người cần hỗ trợ và việc độc lập có thể chuyển sang. Không tự tạo lại service, enum hoặc contract của đồng đội.
4. Cập nhật tài liệu liên quan trước khi thay đổi contract/schema/permission; trao đổi owner và không tự giải quyết mâu thuẫn SRS/ERD/API bằng giả định.
5. Chỉ đánh dấu `[x]` cho đầu việc có bằng chứng kiểm tra phù hợp; không đánh dấu Story DONE chỉ vì build pass. Cập nhật metadata tại Story của mình trong PR; người tổng hợp tiến độ của team cập nhật bảng Epic sau merge. Không sửa trạng thái của người khác.

### 0.2. Status và readiness

| Status      | Ý nghĩa                                                        |
| ----------- | -------------------------------------------------------------- |
| TODO        | Chưa bắt đầu; chưa xác nhận điều kiện thực thi                 |
| READY       | Đủ điều kiện phát triển phần việc được chọn                    |
| IN_PROGRESS | Đang thực hiện hoặc đã có một phần triển khai                  |
| BLOCKED     | Không thể tiếp tục phần việc đã chọn; ghi blocker + owner      |
| IN_REVIEW   | PR đang review                                                 |
| MERGED      | Đã merge nhưng còn kiểm thử/AC tích hợp                        |
| DONE        | Đạt DoD; E0 kế thừa DONE từ plan cũ, cần xác minh merge tại G0 |

Readiness là điều kiện bắt đầu, khác status thực tế. `Có thể bắt đầu` bên dưới luôn có điều kiện xác nhận foundation và contract; không tự nâng TODO thành READY. Dependency tích hợp có thể chỉ cần một lát cắt của Story khác. Xem Master Plan §0.9 để tra dependency và các Story bị ảnh hưởng (Blocks).

### 0.3. Git workflow

Tuân thủ [60-git-testing.md](../../../.agent/rules/60-git-testing.md): `main` ổn định/demo, `develop` tích hợp, `feature/<tên-tính-năng>` tách từ develop, `fix/<tên-lỗi>` sửa lỗi. Đề xuất đặt tên feature theo team + Story như bên dưới; tên gợi ý không phải nhánh đã tạo. Conventional Commits: `feat`, `fix`, `docs`, `refactor`, `test`, `chore` với scope.

```bash
git switch develop
git pull --ff-only origin develop
git switch -c feature/<team>-<story>-<scope>
```

Khi PR đồng đội đã merge, lưu công việc hiện tại bằng commit hoặc stash, đứng trên feature của mình rồi:

```bash
git status
git fetch origin
git merge origin/develop
```

Nếu conflict, phối hợp owner, resolve và test lại; có thể `git merge --abort` khi merge đang diễn ra nếu chưa xử lý được. Không reset hard hoặc force push nhánh chung. Không tự merge feature chưa review của đồng đội; đề nghị PR enabler nhỏ. Đề xuất PR nhỏ vào develop, tối thiểu một reviewer khác tác giả, CI và branch protection nếu team xác nhận. Không commit secrets. Không push trực tiếp nhánh chung.

### 0.4. Definition of Ready / Done và handoff

- Ready: có owner, AC, contract, dependency phát triển và phạm vi rõ; biết dependency tích hợp còn thiếu.
- Done: checklist kỹ thuật và AC/error paths đạt; test phù hợp, đồng bộ develop, PR review/merge, kiểm tra tích hợp thật và cập nhật evidence. Epic DONE khi mọi Story thuộc team đạt DoD. Master Story DONE khi các phần BE/FE liên quan và AC tích hợp đạt.
- Evidence ghi commit/PR, lệnh test + kết quả, môi trường kiểm tra, AC còn thiếu. Không suy diễn kết quả test từ checklist hoặc PR đã tồn tại.
- Handoff ghi Story ID, endpoint/event, commit/PR đã merge, môi trường, contract/version, role, test happy/error paths, giới hạn và consumer. Nếu chỉ một phần API sẵn sàng, ghi rõ phần nào; không thông báo toàn Story đã DONE.

### 0.5. Backend verification và migration

- Chạy `pnpm lint`, `pnpm test`, `pnpm build` trong backend trước PR theo Rule 60. Kiểm tra RBAC/scope, lỗi, transaction/rollback, lock order và post-commit events khi liên quan. Không merge route chưa được bảo vệ; mock guard chỉ trong test.
- Mỗi dev dùng DB phát triển riêng; BE1 điều phối migration, giữ `synchronize: false`, không sửa migration đã chia sẻ tùy tiện. Sau sync nếu dependency/schema thay đổi, chạy `pnpm install`, migration/seed phù hợp trên DB dev đã xác nhận cấu hình.
- Rule 60 yêu cầu 100% pass cho `deriveIncidentStatus`, Haversine, `findTransition`; test BUSY/OFFLINE, decline (không tự giao lại), rollback khi audit lỗi và Golden Flow E2E. Không nhầm 100% pass với coverage; giữ yêu cầu coverage nếu checklist gốc quy định.

### 0.6. Developer Workstreams (ưu tiên đề xuất)

| Owner | Việc ưu tiên                            | Việc tiếp theo                                    |
| ----- | --------------------------------------- | ------------------------------------------------- |
| BE1   | Xác minh E0/G0, A5, review A4           | Review schema/lock, S9.3 điều phối E2E và release |
| BE2   | A1, Auth S1.1–S1.4, A3 sớm, A2 cùng BE4 | S2.1–S2.3, S4.5 timeline, S8.1–S8.2               |
| BE3   | S3.1, A4, Alert CRUD                    | S3.2–S3.5, S4.1–S4.4, phối hợp cancel/close       |
| BE4   | S5.1, A5 cùng BE1, S7.2 contract        | S5.2–S5.3, E6, S7.1–S7.2, S8.3, S9.1–S9.2         |

Không phải lịch bắt buộc; BE2/BE4 có nhiều việc, ưu tiên enabler trước và điều chỉnh assignment nếu quá tải.

### 0.7. Shared Enablers (subtask, không tính thêm Story)

#### A1 — S1.4 / BE2

**Status:** DONE · **Branch/PR/Evidence:** `0fc66c4`; Auth guards/contract đã merge và được FE dùng tại PR #16. · **Unlocks:** S2–S6, S7.1

- [x] Thống nhất contract với consumer, kiểm tra E0 và rule liên quan.
- [x] Current user contract, decorators, JWT/Roles/ApiKey guards; phối hợp JWT strategy S1.2; fail closed.
- [x] Review, merge lát cắt an toàn và handoff; đối chiếu checklist Story cha, không tự đánh dấu Story cha DONE.

#### A2 — S2.2 + S7.1 / BE2, BE4

**Status:** DONE · **Branch/PR/Evidence:** `b0b5de1`, `a9fde83`; admin E2E và Socket.IO E2E trên PostgreSQL 16. · **Unlocks:** S2.2, S7.1

- [x] Thống nhất contract với consumer, kiểm tra E0 và rule liên quan.
- [x] Chốt internal event khóa/đổi role, thu hồi refresh token, chặn tài khoản khóa, kiểm tra role/unit hiện tại và ngắt socket sau commit.
- [x] Review, merge lát cắt an toàn và handoff; đối chiếu checklist Story cha, không tự đánh dấu Story cha DONE.

#### A3 — S4.5 / BE2

**Status:** IN_PROGRESS · **Branch/PR/Evidence:** working tree `development` trên nền `5217440` (12/12/2026), chưa commit/PR. `pnpm lint`, `pnpm build`, `pnpm test` PASS (49 test); `pnpm test:e4:isolated` PASS (96 test trên PostgreSQL 16, gồm 5 audit + 38 test Incident mới). · **Unlocks:** S3.3, S3.5, E4, E6

- [ ] Thống nhất contract với consumer, kiểm tra E0 và rule liên quan.
- [x] Export IncidentLogsService.record nhận transaction context; test INSERT/rollback.
- [ ] Review, merge lát cắt an toàn và handoff; đối chiếu checklist Story cha, không tự đánh dấu Story cha DONE.

**Contract writer hiện thực:** `IncidentLogsModule` export `IncidentLogsService.record(manager, input)`; bắt buộc `manager.queryRunner.isTransactionActive`. Input dùng `incidentId`, `actorId` (null = SYSTEM), `action`, `fromValue`, `toValue`, `reason`, `metadata` theo entity/ERD. Writer chỉ INSERT với UUIDv7 mới, không mở API sửa/xóa. E4 dùng chung manager và đã test rollback thật; producer E3/E6 đầy đủ, consumer review và merge vẫn là bước bàn giao tiếp theo.

#### A4 — S4.1 + S4.2 / BE3, BE1 review

**Status:** IN_PROGRESS · **Branch/PR/Evidence:** working tree `development` (12/12/2026); HTTP Incident/read scope/atomic version, allocator cạnh tranh và E3 creator transaction port đã kiểm chứng trong 96 E2E/integration test PASS. Chưa commit/PR/consumer review. · **Unlocks:** S3.5, S5.3, E6

- [ ] Thống nhất contract với consumer, kiểm tra E0 và rule liên quan.
- [x] Contract tạo/đọc Incident, transition/allowedActions, mã duy nhất, transaction context.
- [ ] Review, merge lát cắt an toàn và handoff; đối chiếu checklist Story cha, không tự đánh dấu Story cha DONE.

#### A5 — S6.1–S6.4 + S4.4 / BE1, BE4

**Status:** IN_PROGRESS · **Branch/PR/Evidence:** `development` trên nền `d957879`, sửa trực tiếp theo yêu cầu người dùng; chưa commit/PR. E6 tái sử dụng deriveIncidentStatus/audit writer, bổ sung transaction ports tại IncidentsService/UnitIncidentService; 74 unit và 160 HTTP/PostgreSQL/Socket.IO tests PASS trên Node.js 24.24.0, pnpm 10.34.9. Chưa xác minh review/merge/consumer handoff. · **Unlocks:** E6, S4.4, S5.2

- [ ] Thống nhất contract với consumer, kiểm tra E0 và rule liên quan.
- [x] Lock INCIDENT → DISPATCH → UNIT, deriveIncidentStatus, transition, giải phóng Unit; test hàm thuần và transaction.
- [ ] Review, merge lát cắt an toàn và handoff; đối chiếu checklist Story cha, không tự đánh dấu Story cha DONE.

### 0.8. API Handoff Tracker — nguồn trạng thái API chính

`PENDING`: chưa có bằng chứng API chạy thật; `PARTIAL`: chỉ một phần endpoint đã bàn giao; `AVAILABLE`: endpoint cụ thể đã merge và kiểm thử trên môi trường được ghi; `CHANGED`: cần consumer xác nhận lại contract. Đây là trạng thái bàn giao, không phải DONE của Story. FE đọc bảng này, không duy trì bản sao API status.

| Story BE | API / capability (prefix `/api/v1`)                                                                 | Consumer                 | Handoff status | PR / môi trường / evidence                                                                                                                                                         |
| -------- | --------------------------------------------------------------------------------------------------- | ------------------------ | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1.1     | POST /auth/register                                                                                 | FE1                      | AVAILABLE      | `0fc66c4`; HTTP/PostgreSQL 16 (20 test E0/E1)                                                                                                                                      |
| S1.2     | POST /auth/login                                                                                    | FE1                      | AVAILABLE      | `0fc66c4`; HTTP/PostgreSQL 16 (20 test E0/E1)                                                                                                                                      |
| S1.3     | POST /auth/refresh, /auth/logout                                                                    | FE1                      | AVAILABLE      | `0fc66c4`; HTTP/PostgreSQL 16 (20 test E0/E1)                                                                                                                                      |
| S1.4     | GET /auth/me; guards                                                                                | BE/FE liên quan          | AVAILABLE      | `0fc66c4`; HTTP/PostgreSQL 16 (20 test E0/E1)                                                                                                                                      |
| S2.1     | GET/POST /users; GET/PATCH /users/:id; GET /users/unit-options                                      | FE1                      | AVAILABLE      | `b0b5de1`, `a9fde83`; HTTP/PostgreSQL 16 (23 test Admin)                                                                                                                           |
| S2.2     | PATCH /users/:id/role, /status                                                                      | FE1                      | AVAILABLE      | `b0b5de1`, `a9fde83`; HTTP/PostgreSQL 16 (23 test Admin)                                                                                                                           |
| S2.3     | GET/POST /incident-types; PATCH/DELETE /incident-types/:id                                          | FE1                      | AVAILABLE      | `b0b5de1`, `a9fde83`; HTTP/PostgreSQL 16 (23 test Admin)                                                                                                                           |
| S3.1     | POST /uploads. GET /uploads/:id trong phạm vi người tải                                             | FE1                      | PENDING        | Đã kiểm thử HTTP với R2 giả lập trên `feature/be-s3.1-uploads`. Còn kiểm thử bucket riêng tư và merge.                                                                             |
| S3.2     | POST /alerts. GET /alerts/my-reports và /alerts/:id theo tài khoản Reporter                         | FE1                      | PENDING        | Đã đồng bộ development, 3 HTTP E2E trên PostgreSQL 16 với R2 giả lập. Chờ R2 thật và S7.2.                                                                                         |
| S3.3     | POST /alerts/manual, /alerts/automated                                                              | FE1                      | PENDING        | API Contract §4.2. 10 HTTP E2E và 2 luồng nhập tay trên Chrome với API thật PASS, chờ review và bàn giao.                                                                          |
| S3.4     | GET /alerts; /alerts/:id/check-duplicate                                                            | FE1                      | PENDING        | API Contract §4.2. 4 HTTP E2E S3.4, Chrome với API thật và kiểm thử frontend của người dùng PASS. Chờ merge và bàn giao.                                                           |
| S3.5     | POST /alerts/:id/confirm, /dismiss, /merge. GET /alerts có `allowedActions`                         | FE1                      | PENDING        | API Contract §4.2. 7 ca E2E S3.5 và 4 luồng Chrome với API thật PASS. Chờ review, merge và bàn giao.                                                                               |
| S4.1     | POST /incidents; /incidents/:id/confirm                                                             | FE1                      | PARTIAL        | working tree development; 96 test PostgreSQL/HTTP/Socket PASS, chưa merge                                                                                                          |
| S4.2     | GET /incidents, /incidents/:id                                                                      | FE2 (list), FE1 (detail) | PARTIAL        | working tree development; 96 test PostgreSQL/HTTP/Socket PASS, chưa merge                                                                                                          |
| S4.3     | PATCH /incidents/:id, /priority                                                                     | FE1                      | PARTIAL        | working tree development; 96 test PostgreSQL/HTTP/Socket PASS, chưa merge                                                                                                          |
| S4.4     | POST /incidents/:id/close, /cancel, /reopen                                                         | FE1                      | PARTIAL        | working tree development; 96 test PostgreSQL/HTTP/Socket PASS, chưa merge                                                                                                          |
| S4.5     | GET /incidents/:id/logs; audit writer                                                               | FE1                      | PARTIAL        | working tree development; 96 test PostgreSQL/HTTP/Socket PASS, chưa merge                                                                                                          |
| S5.1     | GET/POST /units; PATCH /units/:id                                                                   | FE2 (đề xuất)            | PARTIAL        | `development`, gói E5 chờ người dùng kiểm tra/tự commit; 13/12: 121 E2E + browser/API/DB thật PASS; chưa merge                                                                     |
| S5.2     | PATCH /units/:id/status, /location                                                                  | FE2 (đề xuất)            | PARTIAL        | `development`, gói E5 chờ người dùng kiểm tra/tự commit; 13/12: 121 E2E + browser/API/DB thật PASS; chưa merge                                                                     |
| S5.3     | GET /units/suggestions                                                                              | FE1 (modal), FE2 (map)   | PARTIAL        | `development`, gói E5 chờ người dùng kiểm tra/tự commit; 13/12: 121 E2E + browser/API/DB thật PASS; chưa merge                                                                     |
| S6.1     | POST /dispatches                                                                                    | FE1                      | PARTIAL        | development; bàn giao Git 14/12: 77 unit / 184 E2E local PASS; version tùy chọn theo API §3.7                                                                                      |
| S6.2     | POST /dispatches/:id/cancel                                                                         | FE1                      | PARTIAL        | development; bàn giao Git 14/12; thu hồi 4 trạng thái active, audit/rollback/giải phóng Unit đã test                                                                               |
| S6.3     | GET /dispatches/my-tasks; POST /dispatches/:id/accept, /decline                                     | FE2                      | PARTIAL        | development; bàn giao Git 14/12; scope Unit, lịch sử, nhận/từ chối và notification đã test                                                                                         |
| S6.4     | POST /dispatches/:id/en-route, /on-scene, /done                                                     | FE2                      | PARTIAL        | development; bàn giao Git 14/12; tiến độ/derive, ảnh R2 giả lập, quyền đọc/rollback đã test; chờ bucket thật/FE                                                                    |
| S7.1     | Socket handshake, rooms, expiry và ngắt phiên                                                       | BE/FE liên quan          | AVAILABLE      | `b0b5de1`, `a9fde83`; Socket.IO/PostgreSQL 16 (10 test)                                                                                                                            |
| S7.2     | 9 realtime events                                                                                   | BE/FE liên quan          | PARTIAL        | Local `development`, 15/12/2026: 11 routing tests Socket thật; 148 HTTP/Socket/PostgreSQL E2E PASS. Chưa commit/review/merge; SLA producer S8.3 chưa nghiệm thu.                   |
| S7.5     | GET /routing/status, /routing/directions, /routing/traffic-tiles/:z/:x/:y                           | FE2 (map), RESPONDER     | PARTIAL        | `feature/map-live-traffic-routing` 24/12/2026: lint/build + 19 suites (102 tests, gồm routing service & HTTP RBAC/DTO/PNG spec) PASS; chờ nghiệm thu TomTom live & merge.          |
| S8.1     | Notification producer / notification.created                                                        | BE/FE liên quan          | PARTIAL        | Local development 15/12/2026; đủ 7 loại notification, lưu trước emit; 216 PostgreSQL/HTTP/Socket E2E PASS. Chờ review/merge, FE nghiệm thu.                                        |
| S8.2     | GET /notifications, /unread-count; PATCH /notifications/:id/read; POST /notifications/mark-all-read | FE2 (đề xuất)            | PARTIAL        | Local development; API Contract §4.7, JWT 5 role, own scope/400/401/403/404, pagination/isRead/idempotency đã test. Chưa review/merge.                                             |
| S8.3     | SLA cron / sla.breached                                                                             | FE2 (đề xuất)            | PARTIAL        | Local development; 2 đồng hồ, cron thật, flag+notification atomic, SKIP LOCKED/concurrency/rollback/reopen/batch đã test; cờ SLA trong REST list. Chờ review/merge, FE nghiệm thu. |
| S9.1     | GET /statistics/overview, /sla-breached                                                             | FE2                      | PARTIAL        | Local development 16/12/2026; §4.6, 213 E2E PostgreSQL PASS; KPI/backlog/role/soft-delete đã kiểm thật. Chưa commit/PR/review/merge hoặc nghiệm thu FE.                            |
| S9.2     | GET /statistics/incidents-by-type, /incidents-timeline, /response-times                             | FE2                      | PARTIAL        | Local development 16/12/2026; §4.6 period/null/rate, 29 statistics E2E PASS; OPERATOR response-times 403. Chờ review/merge và FE consumer nghiệm thu.                              |

Reporter dùng `GET /alerts/my-reports` và `GET /alerts/:id` theo API Contract §3.4 và §4.2.

## Progress Tracker (tổng hợp sau merge)

| Epic | Owner tham chiếu | Status      | Việc có thể bắt đầu / ưu tiên                                                                             |
| ---- | ---------------- | ----------- | --------------------------------------------------------------------------------------------------------- |
| E0   | BE1              | DONE        | PR #15; schema 12 bảng, migrate/revert và seed đã kiểm chứng.                                             |
| E1   | BE2              | DONE        | S1.1–S1.4; Auth và RBAC có bằng chứng HTTP/PostgreSQL.                                                    |
| E2   | BE2              | DONE        | S2.1–S2.3; Admin APIs đã bàn giao tại §0.8.                                                               |
| E3   | BE3              | TODO        | Upload, Alert CRUD, duplicate                                                                             |
| E4   | BE3 + BE2        | TODO        | A3/A4, query/service độc lập                                                                              |
| E5   | BE4              | IN_PROGRESS | S5.1–S5.3 đã sửa review F1/F2/F3; 52 unit / 121 E2E PASS; chờ người dùng kiểm tra/commit và review/merge. |
| E6   | BE4 + BE1        | TODO        | A5, pure logic/test                                                                                       |
| E7   | BE4              | IN_PROGRESS | S7.1 DONE; S7.2 còn routing sự kiện nghiệp vụ.                                                            |
| E8   | BE2 + BE4        | TODO        | Query, listener, cron trên fixture                                                                        |
| E9   | BE4 + BE1        | TODO        | Query, simulator/test chuẩn bị sớm                                                                        |

**Đối chiếu v2 (09/12/2026, `f1d5556`):** Node.js 24, `pnpm lint`, `pnpm test` (7 suite, 26 test) và `pnpm build` đều PASS trên checkout hiện tại. Bằng chứng migration/seed và 53 test HTTP/Socket.IO dùng PostgreSQL 16 là kết quả đã ghi nhận trước đây. E2E PostgreSQL/Socket.IO chưa chạy lại trong lượt này vì script `test:e2e` đã được gỡ ở `904d7bb`.

Dependency chi tiết ở từng Story và Master Plan §0.9; không có quy định chờ toàn Epic.

---

## E0 — Nền móng, Hạ tầng & Core Foundation

### S0.1 — Core Foundation & Docker Environment (`P0`, Enabler) — **DONE**

**Owner tham chiếu:** BE1 · **Assignee thực tế:** — · **Status:** DONE (kế thừa)

**Branch thực tế / PR / Evidence:** nền tảng tại `d0af820`, được dùng ở PR #15; kiểm thử Health/PostgreSQL theo plan trước. · **Branch gợi ý:** `feature/be-s0.1-core`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** —.

**Blocker / owner / handoff:** Đã đối chiếu trên nhánh tích hợp; xem bằng chứng của Story.

- [x] Khung thư mục `bootstrap/`, `config/`, `common/`, `shared/`, `database/`, `modules/health/`.
- [x] Validate biến môi trường bằng Zod (`src/config/env.validation.ts` + `env-file.ts` hỗ trợ `.env.dev`/`.env.prod`).
- [x] Cấu hình TypeORM driver `pg`, `SnakeNamingStrategy`, `synchronize: false`, Connection Pool (`src/config/database.config.ts`, `src/database/data-source.ts`).
- [x] `BaseUuidEntity` với khóa chính UUIDv7 (`src/shared/entities/base-uuid.entity.ts`).
- [x] Logging `nestjs-pino` + `pino-pretty` (dev) + redact trường nhạy cảm (`src/config/logger.config.ts`).
- [x] `CorrelationIdMiddleware` (`x-request-id`), `AllExceptionsFilter`, `TransformInterceptor`.
- [x] `setup-app.ts`: Helmet, Cookie Parser, CORS động, `ValidationPipe`, `/api/v1`, Swagger `/api/docs`, Throttler Global Guard.
- [x] Pass `pnpm lint`, `pnpm test` (7 tests), `pnpm build`.

**Xác minh bổ sung G0:** [ ] commit/PR đã merge và chạy trên môi trường dev; giữ checklist cũ.

### S0.2 — Schema 12 bảng, TypeORM Entities, Migration đầu tiên & Seed (`P0`, Enabler) — **DONE**

**Owner tham chiếu:** BE1 · **Assignee thực tế:** — · **Status:** DONE (kế thừa)

**Branch thực tế / PR / Evidence:** PR #15 / `269549d`; kiểm tra migration, revert, schema và seed lặp trên PostgreSQL 16. · **Branch gợi ý:** `feature/be-s0.2-schema`

**Development dependency:** S0.1 (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** S0.1.

**Blocker / owner / handoff:** Đã đối chiếu trên nhánh tích hợp; xem bằng chứng của Story.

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

**Xác minh bổ sung G0:** [ ] commit/PR đã merge và chạy trên môi trường dev; giữ checklist cũ.

### S0.3 — Tầng `common/` dùng chung: Enums, Errors, State Machine & Utils (`P0`, Enabler) — **DONE**

**Owner tham chiếu:** BE1 · **Assignee thực tế:** — · **Status:** DONE (kế thừa)

**Branch thực tế / PR / Evidence:** PR #15 / `269549d`; 100% coverage cho Haversine và findTransition theo kết quả Epic 0. · **Branch gợi ý:** `feature/be-s0.3-common`

**Development dependency:** S0.1 (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** S0.1.

**Blocker / owner / handoff:** Đã đối chiếu trên nhánh tích hợp; xem bằng chứng của Story.

- [x] `src/common/enums/`: `UserRole`, `AlertSource`, `AlertStatus`, `IncidentPriority`, `IncidentStatus`, `DispatchStatus`, `UnitType`, `UnitStatus`, `NotificationType`, `LogAction`.
- [x] `src/common/errors/`: Các class lỗi nghiệp vụ chuẩn (`InvalidTransitionError`, `ReasonRequiredError`, `ResolutionRequiredError`, `MissingClassificationError`, `UnitNotAvailableError`, `UnitHasActiveDispatchError`, `IncidentNotDispatchableError`, `ForbiddenScopeError`).
- [x] `src/common/state-machine/`: Interface `TransitionRule` và hàm thuần `findTransition()`.
- [x] `src/common/events/domain-events.ts`: Hằng số tên sự kiện nội bộ `EventEmitter2` và payload interfaces.
- [x] `src/common/utils/geo.util.ts` (Haversine distance in meters + bounding box) và `code-generator.util.ts` (`INC-YYYYMMDD-NNNN`).
- [x] Unit test đạt 100% cho `geo.util.ts` và `findTransition()`.
- [x] Pass `pnpm lint`, `pnpm test` (20 tests) và `pnpm build` với Node.js 24.

**Xác minh bổ sung G0:** [ ] commit/PR đã merge và chạy trên môi trường dev; giữ checklist cũ.

---

## E1 — Xác thực, Phiên làm việc & Phân quyền (`auth`)

### S1.1 — Đăng ký tài khoản `REPORTER` (`POST /api/v1/auth/register`) (`P0`)

**Owner tham chiếu:** BE2 · **Assignee thực tế:** — · **Status:** DONE

**Branch thực tế / PR / Evidence:** commit `0fc66c4` (đã vào `origin/development`); 20 test HTTP trên PostgreSQL 16 cho E0/E1 theo plan trước. · **Branch gợi ý:** `feature/be-s1.1-register`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1.

**Blocker / owner / handoff:** API đã bàn giao tại §0.8.

- [x] Tạo `RegisterDto` (email, password min 8, fullName, phone optional).
- [x] Implement `AuthService.register()`: kiểm tra trùng email (`409`), hash `bcrypt` (salt 10), ép `role = REPORTER`.
- [x] Đánh dấu `@Public()`.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; RBAC/scope, transaction/event khi liên quan.
- [x] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S1.2 — Đăng nhập JWT (`POST /api/v1/auth/login`) (`P0`)

**Follow-up Google Sign-In — 28/12/2026, Codex, branch `development`, IN_PROGRESS:** người dùng duyệt tự tạo REPORTER cho danh tính Google mới. Bổ sung `/auth/google`, verifier Google SDK, nonce, google_subject unique và migration `1798502400000`; giữ JWT/rotation/RBAC, không tự liên kết email trùng/khôi phục tài khoản xóa mềm. Đặc tả đã ghi ở SRS/API/ERD/Master S1.2. PASS `pnpm --filter safeops-backend lint`, `build`, `test` (116/116 unit); `test:e4:isolated` (238/238 HTTP/PostgreSQL 16, gồm 5 Google cases: concurrent signup, current role, lock/soft delete, email collision, rollback, DTO role injection; external Google verifier mocked). Cập nhật test rollback mật khẩu để hoàn tác migration mới trước PasswordManagement; down/up thật PASS. Docker Desktop và PostgreSQL development đã bật; `migration:run` PASS trên `localhost/safeops_db` (chỉ migration Google mới). Handoff PARTIAL vì chưa đăng nhập Google thật/chưa commit/PR/merge; không đổi trạng thái nghiệm thu Story gốc. Remaining AC/owner: người dùng chọn Gmail/Workspace thật ở browser; consumer FE S1.2. Test sources: `google-identity.service.spec.ts`, `google-login.spec.ts`, `test/google-auth.e2e-spec.ts`.

**Owner tham chiếu:** BE2 · **Assignee thực tế:** — · **Status:** DONE

**Branch thực tế / PR / Evidence:** commit `0fc66c4` (đã vào `origin/development`); 20 test HTTP trên PostgreSQL 16 cho E0/E1 theo plan trước. · **Branch gợi ý:** `feature/be-s1.2-login`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1.

**Blocker / owner / handoff:** API đã bàn giao tại §0.8.

- [x] Tạo `LoginDto` và `JwtStrategy` (`passport-jwt`).
- [x] Implement `AuthService.login()`: kiểm tra `isActive`, đối chiếu `bcrypt`, cấp `accessToken` (15m) + `refreshToken` (7d), lưu hash SHA-256 vào `refresh_tokens`.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; RBAC/scope, transaction/event khi liên quan.
- [x] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S1.3 — Làm mới phiên & Đăng xuất (`P0`)

**Owner tham chiếu:** BE2 · **Assignee thực tế:** — · **Status:** DONE

**Branch thực tế / PR / Evidence:** commit `0fc66c4` (đã vào `origin/development`); 20 test HTTP trên PostgreSQL 16 cho E0/E1 theo plan trước. · **Branch gợi ý:** `feature/be-s1.3-refresh-logout`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** S1.2-BE, A1; S7.1-BE cho socket logout FE.

**Blocker / owner / handoff:** API đã bàn giao tại §0.8.

- [x] `POST /api/v1/auth/refresh`: Rotation (đặt `isRevoked = true` cho token cũ, cấp cặp token mới). Chặn tái sử dụng token đã thu hồi (`401`).
- [x] `POST /api/v1/auth/logout`: Thu hồi `refreshToken` hiện tại.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; RBAC/scope, transaction/event khi liên quan.
- [x] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S1.4 — `/auth/me` & Hệ thống Guards/Decorators (`P0`)

**Owner tham chiếu:** BE2 · **Assignee thực tế:** — · **Status:** DONE

**Branch thực tế / PR / Evidence:** commit `0fc66c4` (đã vào `origin/development`); 20 test HTTP trên PostgreSQL 16 cho E0/E1 theo plan trước. · **Branch gợi ý:** `feature/be-s1.4-auth-guards`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** S1.2-BE (JWT thật).

**Blocker / owner / handoff:** API đã bàn giao tại §0.8.

- [x] `src/common/decorators/`: `@Public()`, `@Roles(...)`, `@CurrentUser()`.
- [x] `src/common/guards/`: `JwtAuthGuard` (đăng ký `APP_GUARD` toàn cục), `RolesGuard`, `ApiKeyGuard` (`x-api-key`).
- [x] `GET /api/v1/auth/me`: Trả hồ sơ user (kèm `unitId` nếu `RESPONDER`), loại bỏ `passwordHash`.
- [x] Unit tests cho `AuthService` và `RolesGuard`.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; RBAC/scope, transaction/event khi liên quan.
- [x] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

---

## E2 — Quản trị Hệ thống (`users`, `incident-types`)

### S2.1 — Quản lý tài khoản nội bộ (`ADMIN`) (`P0`)

**Owner tham chiếu:** BE2 · **Assignee thực tế:** — · **Status:** DONE

**Branch thực tế / PR / Evidence:** commits `b0b5de1`, `a9fde83` (đã vào `origin/development`); 23 test Admin trên PostgreSQL 16 theo plan trước. · **Branch gợi ý:** `feature/be-s2.1-users`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1; S5.1-BE cho danh sách Unit trên FE.

**Blocker / owner / handoff:** API đã bàn giao tại §0.8.

- [x] `GET /api/v1/users`: Phân trang, lọc theo `role`, `isActive`, tìm kiếm; không lộ `passwordHash`.
- [x] `POST /api/v1/users`: Tạo tài khoản nội bộ; bắt buộc `unitId` hợp lệ nếu `role === RESPONDER` (`FR-UNIT-05`).
- [x] `GET /api/v1/users/:id`, `PATCH /api/v1/users/:id` và `GET /api/v1/users/unit-options` (ADMIN).

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; RBAC/scope, transaction/event khi liên quan.
- [x] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S2.2 — Phân lại vai trò & Khóa/Mở tài khoản (`P0`)

**Owner tham chiếu:** BE2 · **Assignee thực tế:** — · **Status:** DONE

**Branch thực tế / PR / Evidence:** commits `b0b5de1`, `a9fde83` (đã vào `origin/development`); 23 test Admin trên PostgreSQL 16 theo plan trước. · **Branch gợi ý:** `feature/be-s2.2-user-role-status`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, S2.1-BE, A2, S7.1-BE.

**Blocker / owner / handoff:** Đã bàn giao §0.8. Khi tài khoản bị khóa, REST và handshake từ chối truy cập. Sau đổi role/unit, JWT còn hạn chỉ được dùng theo quyền hiện tại đọc từ DB; refresh token cũ bị thu hồi.

- [x] `PATCH /api/v1/users/:id/role`: Đổi vai trò, thu hồi `refresh_tokens`, phát sự kiện nội bộ ngắt socket user.
- [x] `PATCH /api/v1/users/:id/status`: Khóa/mở `isActive`, chặn tự khóa chính mình, phát sự kiện ngắt socket khi `isActive = false`.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; RBAC/scope, transaction/event khi liên quan.
- [x] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S2.3 — Quản trị danh mục loại sự cố (`incident-types`) (`P0`)

**Owner tham chiếu:** BE2 · **Assignee thực tế:** — · **Status:** DONE

**Branch thực tế / PR / Evidence:** commits `b0b5de1`, `a9fde83` (đã vào `origin/development`); 23 test Admin trên PostgreSQL 16 theo plan trước. · **Branch gợi ý:** `feature/be-s2.3-incident-types`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1.

**Blocker / owner / handoff:** API đã bàn giao tại §0.8.

- [x] `GET /api/v1/incident-types` (mọi role đã đăng nhập).
- [x] `POST /api/v1/incident-types`, `PATCH /api/v1/incident-types/:id` (`ADMIN`): giữ nguyên thứ tự mảng `suggestedUnitTypes` (`BR-15`), hỗ trợ `DELETE /api/v1/incident-types/:id` để đặt `isActive = false` (không xóa cứng).

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; RBAC/scope, transaction/event khi liên quan.
- [x] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

---

## E3 — Tải tệp & Tiếp nhận Cảnh báo (`uploads`, `alerts`)

### S3.1 — Upload ảnh an toàn (`POST /api/v1/uploads`) (`P0`)

**Owner tham chiếu:** BE3 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/be-s3.1-uploads`. Ngày 10/12/2026, Node.js 24 và pnpm 10.34.9: lint, build và 31 test PASS, gồm 4 test HTTP upload/đọc ảnh với AWS SDK giả lập.

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1.

**Blocker / owner / handoff:** R2 thật chưa kiểm thử. Cần khóa mới thay khóa đã lộ và xác nhận bucket đã tắt quyền đọc công khai. Chưa bàn giao API cho FE.

- [x] Validate một ảnh mỗi request, tối đa 5 MiB và whitelist `image/jpeg`, `image/png`, `image/webp`. S3.2 kiểm tra tối đa 5 ID ảnh khi gắn vào báo cáo.
- [x] Kiểm tra magic bytes, sinh khóa bằng UUIDv7 và ghi ảnh qua client R2.
- [x] `GET /api/v1/uploads/:id` trả ảnh từ backend theo phạm vi người tải và chống path traversal.

**Verification / integration (bổ sung):**

- [ ] Kiểm thử upload, đọc ảnh và nhánh lỗi với bucket R2 thật.
- [x] `pnpm lint`, `pnpm test`, `pnpm build` và kiểm thử HTTP phạm vi người tải với R2 giả lập.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S3.2 — Gửi báo cáo `REPORTER` (`POST /api/v1/alerts`) (`P0`)

**Follow-up ảnh phục vụ Operator — 15/12/2026:** Theo yêu cầu người dùng trên `fix/fe-operator-ui`, chưa commit/PR/handoff merged. `GET /alerts/:id` bổ sung thực thi quyền OPERATOR/COMMANDER đã có trong API Contract, REPORTER vẫn chỉ xem own. `AlertEvidenceAccessService` trong domain Alerts xác định chủ ảnh qua AlertAttachment → Alert chưa xóa mềm; Uploads gọi service này để đọc ảnh Reporter đã liên kết cho OPERATOR/COMMANDER. Không cấp quyền upload chưa liên kết hoặc mở scope cho ADMIN/RESPONDER/REPORTER khác; giữ quyền Dispatch hiện hữu, không đổi schema. API Contract §3.4/§4.5 cập nhật trước code. PASS backend lint/build, 12 suites / 55 unit/HTTP tests; `pnpm --dir backend test:e4:isolated`: 11 suites / 146 HTTP/JWT/PostgreSQL 16 integration/E2E tests, gồm ca Operator/Commander detail + ảnh, chặn Reporter khác/Admin/upload chưa liên kết/Alert xóa mềm và vẫn cho uploader đọc ảnh của mình. Storage giả lập; container test đã dọn. FE 7 Alert Queue tests PASS, chưa nghiệm thu chuỗi trình duyệt → backend → R2 thật. Handoff chưa AVAILABLE và Story chưa DONE.

**Owner tham chiếu:** BE3 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/be-s3.2-reporter-alert` đồng bộ `development` tại `d75c5c0`. Lint, build, 52 test Jest và 3 HTTP E2E S3.2 trên PostgreSQL 16 tạm với R2 giả lập PASS. Môi trường Node.js 22.22.2. Chưa mở PR.

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, S3.1-BE (ảnh), S2.3-BE (FE chọn loại), S7.2-BE (realtime).

**Blocker / owner / handoff:** Người dùng đã thử gửi báo cáo có và không có ảnh bằng Reporter 2 trên frontend và xác nhận danh sách của Reporter 1 không hiển thị các báo cáo đó. Còn xác minh mở lại ảnh từ bucket riêng tư và phân phối `alert.created` qua Socket.IO với S7.2. Chưa merge.

- [x] Tạo Alert `source = REPORTER`, `status = NEW`, gắn tối đa 5 ảnh vào `alert_attachments`.
- [x] Áp dụng rate limit chống spam cho Reporter (`429 RATE_LIMIT_EXCEEDED`, `FR-ALERT-08`).
- [x] Emit domain event `alert.created` sau commit.
- [x] Đọc danh sách/chi tiết báo cáo theo tài khoản qua `GET /alerts/my-reports` và `GET /alerts/:id`.
- [x] Trả `409 ATTACHMENT_ALREADY_LINKED` khi dùng lại ảnh đã gắn; E2E xác minh không tạo thêm Alert hoặc phát thêm event.
- [x] Smoke test frontend do người dùng thực hiện: gửi báo cáo có và không có ảnh, xác minh danh sách theo tài khoản Reporter.
- [ ] Xác nhận phân phối Socket.IO với listener S7.2.

**Verification / integration (bổ sung):**

- [ ] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm test`, `pnpm build` và kiểm thử HTTP trên PostgreSQL 16 với R2 giả lập.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S3.3 — Nhập cảnh báo thủ công & Webhook tự động (`P0`)

**Owner tham chiếu:** BE3 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/be-s3.3-manual-webhook`, kiểm thử mã tại `dc14745` trên nền commit merge S3.2 `1954b74`. Backend lint, build, 52 test Jest và 51 HTTP E2E S3.2/S3.3/E4 trên PostgreSQL 16 cô lập PASS. 10 ca của S3.3 bao gồm xác thực webhook, phân quyền nhập tay, rollback và sự kiện nội bộ sau commit. Kiểm thử trên Node.js 22.22.2, chưa xác minh lại trên Node.js 24. Chưa mở PR.

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A4; S7.2-BE nếu phát event.

**Blocker / owner / handoff:** Đã tích hợp A3/A4 vào xác nhận ngay cho OPERATOR/COMMANDER. FE1 dùng API Contract §4.2. Còn review và nghiệm thu trên môi trường chung. Phân phối `alert.created` và `alert.resolved` qua Socket.IO chờ S7.2 (BE4).

- [x] `POST /api/v1/alerts/manual` (`OPERATOR`, `COMMANDER`): lưu `NEW`, lấy `operatorId` từ phiên và phát event nội bộ sau khi lưu.
- [x] Manual xác nhận ngay cho OPERATOR/COMMANDER. Alert, Incident và audit dùng một transaction; E2E xác minh rollback nếu audit lỗi.
- [x] `POST /api/v1/alerts/automated` (`@Public()` + `ApiKeyGuard`): kiểm tra `x-api-key`, lưu `source = AUTOMATED`, `status = NEW` (`BR-14`).

**Handoff xác nhận ngay:** Bản ghi `ALERT_CONFIRMED` ghi hai bước tạo và xác nhận trong `metadata.transitions` cùng `incidentId`. Cổng nội bộ A4 dùng riêng cho Alert mới do chính actor nhập.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC và lỗi theo API Contract §4.2. Kiểm thử luồng webhook và nhập tay với JWT, danh mục, audit và Incident từ A1/A3/A4 trên PostgreSQL 16.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; HTTP E2E xác minh RBAC, rollback và sự kiện nội bộ sau commit.
- [x] Chrome với Next.js, NestJS và PostgreSQL 16 cô lập. OPERATOR lưu cảnh báo `NEW` qua `/alerts/new`. COMMANDER xác nhận ngay, nhận mã Incident và mở được trang chi tiết.
- [x] Người dùng xác nhận thử trên frontend: OPERATOR lưu chờ xử lý, COMMANDER kiểm tra dữ liệu bắt buộc và xác nhận ngay, REPORTER không truy cập được form nhập tay.
- [ ] Review và merge PR, nghiệm thu trên môi trường chung, xác minh phân phối Socket.IO khi S7.2 sẵn sàng và bàn giao FE1.

### S3.4 — Hàng đợi `NEW` & Kiểm tra trùng lặp (`P0`)

**Owner tham chiếu:** BE3 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/be-s3.4-alert-queue` đã đồng bộ `origin/development` tại `7a4e23e` (merge local `0f79d51`). `pnpm lint`, `pnpm test` (55 ca), `pnpm build` và 55 ca HTTP E2E S3.2–S3.4/E4 (4 ca S3.4) PASS trên PostgreSQL 16 cô lập và Node.js 22.22.2. Chưa mở PR.

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, S3.2-BE/S3.3-BE (nguồn dữ liệu thật), A4.

**Blocker / owner / handoff:** Hai endpoint và modal dùng API Contract §4.2, đã kiểm thử với Intake S3.3 và Incident từ A4 ở local. Người dùng đã xác nhận kết quả trên frontend. Còn review/merge PR, nghiệm thu trên môi trường chung và bàn giao FE1.

- [x] `GET /api/v1/alerts`: Phân quyền OPERATOR/COMMANDER, phân trang, sắp xếp theo ưu tiên và `receivedAt`, lọc theo `status`.
- [x] Kiểm thử quy tắc gợi ý trùng Alert cùng loại trên dữ liệu kiểm thử, gồm biên thời gian và ứng viên nằm trong bounding box nhưng ngoài 100 m.
- [x] `GET /api/v1/alerts/:id/check-duplicate`: Gợi ý Alert/Incident mở cùng loại, lọc bounding box trên PostgreSQL rồi dùng Haversine ≤ 100 m và lệch ≤ 10 phút (`FR-ALERT-07`). Đã kiểm thử cả vùng giao kinh tuyến ±180°.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC và API Contract §4.2. HTTP E2E trên PostgreSQL 16 xác minh quyền, lọc trạng thái, phân trang, bỏ qua dữ liệu xóa mềm và gợi ý trùng với Incident từ A4.
- [x] `pnpm lint`, `pnpm test` và `pnpm build` pass. Test hồi quy S3.2, S3.3 và E4 pass sau đồng bộ nhánh.
- [x] Chrome với API thật và PostgreSQL 16 cô lập. OPERATOR nhập cảnh báo, xem thứ tự ưu tiên và thời gian chờ, lọc trạng thái, kiểm tra trùng với cả Alert và Incident và mở được chi tiết Incident. REPORTER thấy màn hình 403 khi mở `/alerts`.
- [x] Người dùng xác nhận kiểm thử frontend ngày 14/12/2026. Hàng đợi, bộ lọc trạng thái, gợi ý trùng, link tới sự cố và phân quyền hiển thị đúng theo hướng dẫn.
- [ ] Review và merge PR, nghiệm thu trên môi trường chung và bàn giao FE1.

### S3.5 — Xử lý Alert: Confirm, Dismiss, Merge (`P0`)

**Owner tham chiếu:** BE3 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/be-s3.5-alert-actions` đã đồng bộ `origin/development` tại `f1640a4` (PR #28, merge local `b55484c`). `pnpm lint`, `pnpm build`, 55 ca Jest và `pnpm test:e4:isolated` (145 ca E2E gồm 7 ca S3.5) PASS trên PostgreSQL 16 cô lập và Node.js 22.22.2. Chưa mở PR.

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A4, S3.2-BE, S7.2-BE; S2.3-BE (FE danh mục).

**Blocker / owner / handoff:** Đã chốt OPERATOR xử lý Alert `NEW` qua ba action và hàng đợi trả `allowedActions` cho FE1. Chờ người dùng review, PR/merge và nghiệm thu môi trường chung. Phân phối `alert.resolved` qua Socket.IO chờ S7.2 (BE4). Confirm đã xác minh sao chép metadata ảnh bằng E2E, chưa nghiệm thu tải ảnh R2 bằng tài khoản xử lý sự cố.

- [x] `alerts/alert-transitions.ts` khai báo TR-AL-01, TR-AL-02 và TR-AL-03. Đã kiểm thử với vai trò OPERATOR theo bảng chuyển trạng thái.
- [x] `POST /api/v1/alerts/:id/confirm` (`TR-AL-01`): Transaction tạo `Incident` (`CONFIRMED`, mã `INC-YYYYMMDD-NNNN`), cập nhật Alert, sao chép metadata ảnh và ghi `incident_logs`; phát `alert.resolved` + `incident.created` sau commit.
- [x] `POST /api/v1/alerts/:id/dismiss` (`TR-AL-02`): Chỉ OPERATOR, bắt buộc `reason` (`422 REASON_REQUIRED`), ghi `handledAt` và phát event nội bộ `alert.resolved` sau commit.
- [x] `POST /api/v1/alerts/:id/merge` (`TR-AL-03`): Gắn vào Incident đang mở, ghi log trên Incident đích, phát `alert.resolved` + `incident.updated` sau commit.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC và API Contract §4.2. Kiểm thử guard, `allowedActions` theo role/trạng thái, lý do bắt buộc, phân loại, trạng thái Incident đích, rollback, request đồng thời và sự kiện nội bộ sau commit.
- [x] `pnpm lint`, `pnpm test`, `pnpm build` và `pnpm test:e4:isolated` pass.
- [x] Chrome với API thật. OPERATOR xác nhận, loại bỏ và gộp thành công. Nhật ký Incident hiện mục gộp. COMMANDER chỉ thấy thao tác kiểm tra trùng.
- [ ] Review và merge PR, nghiệm thu trên môi trường chung, kiểm tra phân phối Socket.IO khi S7.2 sẵn sàng và bàn giao FE1.

---

## E4 — Quản lý Sự cố & Nhật ký Bất biến (`incidents`, `incident-logs`)

**Evidence cục bộ 12/12/2026:** người giao việc yêu cầu triển khai toàn bộ backend E4; bám state machine, đồng bộ API §4.3 trước code. 10 endpoint E4 đã nối AppModule. `pnpm lint`, `pnpm build`, `pnpm test` (49/49) và `pnpm test:e4:isolated` (96/96, PostgreSQL 16/HTTP/Socket thật) PASS. Không thêm entity/schema/dependency, không sửa frontend. File test `backend/test/incidents.e2e-spec.ts` có 38 test, audit DB có 5 test; phần còn lại là regression E0/E1/E2/S7.1. Các fixture Dispatch không đồng nghĩa E6 API hoặc Golden Flow đầy đủ đã xong. Chưa commit/PR/review/merge hoặc nghiệm thu FE, nên Story giữ IN_PROGRESS và bảng Epic tổng hợp chưa nâng DONE.

### S4.1 — Tạo sự cố trực tiếp & Xác nhận `NEW → CONFIRMED` (`P0`)

**Owner tham chiếu:** BE3 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** working tree `development`, chưa commit/PR; xem evidence E4 ở trên. · **Branch gợi ý:** `feature/be-s4.1-incident-create`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A4.

**Blocker / owner / handoff:** code/test cục bộ đã kiểm chứng; chờ review/merge và consumer tích hợp FE/E3/E6. Không tự xác nhận PR/consumer đã nghiệm thu.

- [x] `POST /api/v1/incidents` (`OPERATOR`, `COMMANDER`): sinh mã duy nhất `INC-YYYYMMDD-NNNN` (`BR-01`).
- [x] `POST /api/v1/incidents/:id/confirm` (`TR-IN-01`): kiểm tra đủ loại, priority, tọa độ.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; RBAC/scope, transaction/event khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S4.2 — Danh sách, Chi tiết (`allowedActions`) & Che SĐT (`P0`)

**Owner tham chiếu:** BE3 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** working tree `development`, chưa commit/PR; xem evidence E4 ở trên. · **Branch gợi ý:** `feature/be-s4.2-incident-read`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A4; A5/S6.1-BE (scope RESPONDER thật).

**Blocker / owner / handoff:** code/test cục bộ đã kiểm chứng; chờ review/merge và consumer tích hợp FE/E3/E6. Không tự xác nhận PR/consumer đã nghiệm thu.

- [x] `GET /api/v1/incidents`: Phân trang, lọc đa tiêu chí, tìm kiếm theo mã/tiêu đề; áp dụng Data Scope (`REPORTER` own, `RESPONDER` được giao, `OPERATOR`/`COMMANDER`/`ADMIN` toàn bộ).
- [x] `GET /api/v1/incidents/:id`: Trả về kèm `allowedActions` tính từ `incident-transitions.ts` + role.
- [x] Che `reporter.phone` với mọi role không phải `OPERATOR`/`COMMANDER` (`BR-09`).

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; RBAC/scope, transaction/event khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S4.3 — Cập nhật thông tin & Đổi mức ưu tiên (`P0`)

**Owner tham chiếu:** BE3 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** working tree `development`, chưa commit/PR; xem evidence E4 ở trên. · **Branch gợi ý:** `feature/be-s4.3-incident-update`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A4, S7.2-BE.

**Blocker / owner / handoff:** code/test cục bộ đã kiểm chứng; chờ review/merge và consumer tích hợp FE/E3/E6. Không tự xác nhận PR/consumer đã nghiệm thu.

- [x] `PATCH /api/v1/incidents/:id`: Kiểm tra expected version dưới row lock + UPDATE có điều kiện `id + version`, ghi log giá trị cũ/mới.
- [x] `PATCH /api/v1/incidents/:id/priority`: Bắt buộc `reason` (`BR-12`), ghi log, emit `incident.updated`.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; RBAC/scope, transaction/event khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S4.4 — Đóng, Hủy & Mở lại sự cố (`P0`)

**Owner tham chiếu:** BE3 + BE1/BE4 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** working tree `development`, chưa commit/PR; xem evidence E4 ở trên. · **Branch gợi ý:** `feature/be-s4.4-incident-lifecycle`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A4, A5, S6.1-BE, S6.2-BE, S7.2-BE; S8.1-BE (thông báo đóng).

**Blocker / owner / handoff:** code/test cục bộ đã kiểm chứng; chờ review/merge và consumer tích hợp FE/E3/E6. Không tự xác nhận PR/consumer đã nghiệm thu.

- [x] `POST /api/v1/incidents/:id/close` (`TR-IN-07`): `RESOLVED → CLOSED`, bắt buộc `resolutionNote` (`422 RESOLUTION_REQUIRED`).
- [x] `POST /api/v1/incidents/:id/cancel` (`TR-IN-08`): Bắt buộc `reason`; transaction lock `INCIDENT → DISPATCH → UNIT`, thu hồi mọi lệnh active, giải phóng Unit.
- [x] `POST /api/v1/incidents/:id/reopen` (`TR-IN-09`, chỉ `COMMANDER`): `RESOLVED/CLOSED → CONFIRMED`, bắt buộc `reason`, giữ lệnh cũ, không reset SLA.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; RBAC/scope, transaction/event khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S4.5 — Nhật ký bất biến `incident-logs` (`P0`)

**Owner tham chiếu:** BE2 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** working tree `development` trên nền `5217440` (12/12/2026), chưa commit/PR; A3 có 3 unit test và 5 integration test PostgreSQL thật, cộng test role/scope/Timeline HTTP E4. Tổng regression: 49 unit/HTTP-mock test, 96 E2E/integration test PASS. · **Branch gợi ý:** `feature/be-s4.5-incident-logs`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A4; S6.1-BE (scope RESPONDER thật).

**Blocker / owner / handoff:** code/test cục bộ đã kiểm chứng; chờ review/merge và consumer tích hợp FE/E3/E6. Không tự xác nhận PR/consumer đã nghiệm thu.

- [x] `IncidentLogsService.record(...)` chạy trong cùng transaction của nghiệp vụ.
- [x] `GET /api/v1/incidents/:id/logs`: Timeline theo thời gian (chặn `REPORTER`).
- [x] Đảm bảo bảng `incident_logs` không có API sửa/xóa (`FR-LOG-02`).

**Phạm vi đã làm:** audit writer dùng chung, Timeline HTTP có role/scope và actor allowlist. Các mutation E4 và workflow hủy ghi audit cùng transaction; lỗi audit cuối workflow rollback cả Incident/Dispatch/Unit/version/log, không emit. Các endpoint sửa/xóa logs trả 404. Review/merge và tích hợp producer E3/E6 đầy đủ chưa thực hiện; không coi S4.5/E4 DONE.

**Contract E4 đã triển khai theo yêu cầu toàn bộ:** xem API §4.3 (12/12/2026). Tạo trực tiếp NEW, chặn core edit ở RESOLVED, Timeline chặn REPORTER. Narrow adapters và workflow riêng hỗ trợ hủy/release; listener notification/realtime chỉ phục vụ các event E4, không đánh E6/E8/S7.2 đầy đủ đã xong. `createFromAlert(manager, dto, actor, source)` cung cấp transaction port cho E3, không tự update Alert/copy ảnh/emit trước commit. Hàm derive dùng chung vẫn dành cho producer Dispatch tương lai, không gọi khi REOPEN/CANCEL.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; RBAC/scope, transaction/event khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

---

## E5 — Quản lý Lực lượng & Gợi ý Điều phối (`units`)

### S5.1 — Danh bạ lực lượng (`P0`)

**Owner tham chiếu:** BE4 · **Assignee thực tế:** Người dùng / Codex hỗ trợ · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `development` (gói E5 từ feature/e5-units, chờ người dùng kiểm tra/tự commit); 13/12/2026: lint/build, 52 unit tests và 121 HTTP/PostgreSQL/Socket.IO tests PASS; F1/F2/F3 đã sửa và có regression; xem [nghiệm thu E5](../../07-testing/epic5.md) · **Branch gợi ý:** `feature/be-s5.1-units`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1.

**Blocker / owner / handoff:** Đã triển khai local theo contract đã chốt; chờ review/commit/merge để handoff AVAILABLE. Dùng adapter Dispatch của E4 để kiểm tra lệnh active; không triển khai producer E6 hoặc đánh DONE A5/S7.2.

- [x] `GET /api/v1/units`, `POST /api/v1/units`, `PATCH /api/v1/units/:id` (GET: ADMIN/OPERATOR/COMMANDER; POST/PATCH: ADMIN/OPERATOR). Chặn đặt tay `BUSY`.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; RBAC/scope, transaction/event khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S5.2 — Ca trực & Vị trí lực lượng (`P0`)

**Owner tham chiếu:** BE4 · **Assignee thực tế:** Người dùng / Codex hỗ trợ · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `development` (gói E5 từ feature/e5-units, chờ người dùng kiểm tra/tự commit); 13/12/2026: lint/build, 52 unit tests và 121 HTTP/PostgreSQL/Socket.IO tests PASS; F1/F2/F3 đã sửa và có regression; xem [nghiệm thu E5](../../07-testing/epic5.md) · **Branch gợi ý:** `feature/be-s5.2-unit-status-location`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, S5.1-BE, A5, S7.2-BE.

**Blocker / owner / handoff:** Đã triển khai local theo contract đã chốt; chờ review/commit/merge để handoff AVAILABLE. Dùng adapter Dispatch của E4 để kiểm tra lệnh active; không triển khai producer E6 hoặc đánh DONE A5/S7.2.

- [x] `units/unit-transitions.ts`.
- [x] `PATCH /api/v1/units/:id/status`: `AVAILABLE ↔ OFFLINE` (chặn `BUSY → OFFLINE` bằng `409 UNIT_HAS_ACTIVE_DISPATCH`, kiểm tra scope `unitId` cho `RESPONDER`).
- [x] `PATCH /api/v1/units/:id/location`: Cập nhật tọa độ thủ công, emit `unit.updated`.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; RBAC/scope, transaction/event khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S5.3 — Gợi ý lực lượng điều phối (`P0`)

**Owner tham chiếu:** BE4 · **Assignee thực tế:** Người dùng / Codex hỗ trợ · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `development` (gói E5 từ feature/e5-units, chờ người dùng kiểm tra/tự commit); 13/12/2026: lint/build, 52 unit tests và 121 HTTP/PostgreSQL/Socket.IO tests PASS; F1/F2/F3 đã sửa và có regression; xem [nghiệm thu E5](../../07-testing/epic5.md) · **Branch gợi ý:** `feature/be-s5.3-unit-suggestions`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, S5.1-BE, A4; S2.3-BE (danh mục cập nhật thật).

**Blocker / owner / handoff:** Đã triển khai local theo contract đã chốt; chờ review/commit/merge để handoff AVAILABLE. Dùng adapter Dispatch của E4 để kiểm tra lệnh active; không triển khai producer E6 hoặc đánh DONE A5/S7.2.

- [x] `GET /api/v1/units/suggestions?incidentId=...`: Lọc `AVAILABLE`, sắp xếp theo thứ tự `suggestedUnitTypes` trước (`BR-15`), khoảng cách Haversine (mét) tăng dần sau.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; RBAC/scope, transaction/event khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

---

## E6 — Động cơ Điều phối Hiện trường (`dispatch`)

**Phạm vi bàn giao Git 14/12/2026:** người dùng yêu cầu commit/push trực tiếp lên `development`; đã đồng bộ nền `a50c05e` và xử lý giao nhau với E3 trong các service dùng chung. Commit gồm mã nguồn và tài liệu E6, kèm bản sửa mock cho test uploads hiện hữu theo xác nhận của người dùng. Ba tệp test mới và script `test:e6:isolated` chỉ giữ cục bộ. Không tạo PR; review, bucket R2 thật và nghiệm thu FE/consumer chưa xác minh, nên các Story giữ IN_PROGRESS.

**Evidence 13/12/2026:** thực hiện backend S6.1–S6.4 theo yêu cầu người dùng, trực tiếp trên `development` nền `d957879`; không commit/push/PR. Người dùng chọn version tùy chọn, contract ghi tại API §3.7 trước code. Có 9 endpoint Dispatch; tích hợp tối thiểu E4/E5, dispatch.assigned và notifications phục vụ E6. Không sửa frontend, schema hoặc migration, không đánh DONE E7/E8/S9.3.

**Kiểm thử local 13/12/2026:** Node.js 24.24.0, pnpm 10.34.9; lint/build PASS, 13 suites / 74 unit tests PASS; `pnpm test:e6:isolated` PASS 8 suites / 160 tests (39 E6 + 121 hồi quy). Cũng đạt cùng bộ kiểm tra trên Node.js 26.13.0 của máy; Node 24 dùng runtime tạm đã kiểm tra SHA-256, không đổi Node toàn máy. PostgreSQL 16 tạm, HTTP/JWT/Socket.IO thật; R2 dùng SDK transport giả lập. Đã test cạnh tranh cùng Unit/cùng Incident, E5 đổi ca vs giao lệnh, E4 cancel vs accept, optional version, lock order, FK/audit rollback toàn bộ, notification sau persist, privacy và quyền ảnh. Container của lượt chạy đã dọn. Bucket R2 thật, frontend, review/merge và handoff consumer chưa xác minh. Flow đã test bắt đầu từ Incident tạo trực tiếp, không coi Alert-origin Golden Flow đã hoàn tất.

**Kiểm tra trước push 14/12/2026:** sau đồng bộ `a50c05e`, Node.js 26.13.0; `pnpm lint`, `pnpm build` PASS; `pnpm test` PASS 14 suites / 77 tests; `pnpm test:e6:isolated` PASS 12 suites / 184 tests, gồm E6 và hồi quy E3 vừa tích hợp. PostgreSQL 16 tạm, HTTP/JWT/Socket.IO thật, R2 giả lập; container đã dọn. Kết quả bao gồm các test E6 giữ cục bộ theo phạm vi bàn giao nêu trên. Chưa nghiệm thu frontend hoặc bucket R2 thật.

### S6.1 — Giao lệnh điều phối thủ công (`POST /api/v1/dispatches`) (`P0`)

**Owner tham chiếu:** BE4 + BE1 · **Assignee thực tế:** Người dùng / Codex hỗ trợ · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** development; bàn giao Git theo yêu cầu 14/12/2026, không có PR; xem evidence E6. · **Branch gợi ý:** `feature/be-s6.1-dispatch-create`

**Development dependency:** A5 contract (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A4, A5, S5.1-BE, S7.2-BE.

**Blocker / owner / handoff:** Code/test E6 local đã có; cần review BE1/E4/E5 cho A5, consumer FE tích hợp và review/merge. Không tự xác nhận handoff AVAILABLE.

- [x] Lock bi quan theo đúng thứ tự **`INCIDENT → DISPATCH → UNIT`** trong 1 transaction.
- [x] Kiểm tra Incident dispatchable, kiểm tra Unit `AVAILABLE` (`409 UNIT_NOT_AVAILABLE`), kiểm tra `@VersionColumn`.
- [x] Tạo Dispatch `ASSIGNED`, Unit → `BUSY`, recompute `deriveIncidentStatus`, ghi `incident_logs`.
- [x] Emit `dispatch.assigned`, `dispatch.updated`, `unit.updated`, `incident.updated` sau commit.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; RBAC/scope, transaction/event khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S6.2 — Thu hồi lệnh điều phối (`POST /api/v1/dispatches/:id/cancel`) (`P0`)

**Owner tham chiếu:** BE4 + BE1 · **Assignee thực tế:** Người dùng / Codex hỗ trợ · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** development; bàn giao Git theo yêu cầu 14/12/2026, không có PR; xem evidence E6. · **Branch gợi ý:** `feature/be-s6.2-dispatch-cancel`

**Development dependency:** A5 contract (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A5, S6.1-BE, S7.2-BE.

**Blocker / owner / handoff:** Còn review/merge, FE consumer và bàn giao A5; chưa nghiệm thu frontend.

- [x] Bắt buộc `reason`; transaction đặt Dispatch `CANCELLED`, giải phóng Unit nếu hết lệnh active, recompute `deriveIncidentStatus`, ghi log.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; RBAC/scope, transaction/event khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S6.3 — Việc của tôi & Chấp nhận/Từ chối (`RESPONDER`) (`P0`)

**Owner tham chiếu:** BE4 · **Assignee thực tế:** Người dùng / Codex hỗ trợ · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** development; bàn giao Git theo yêu cầu 14/12/2026, không có PR; xem evidence E6. · **Branch gợi ý:** `feature/be-s6.3-my-tasks`

**Development dependency:** A5 contract (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A5, S6.1-BE, S7.2-BE; S8.1-BE (thông báo từ chối).

**Blocker / owner / handoff:** Notification giao/từ chối tối thiểu đã nối và test trong E6; E8 đầy đủ/FE consumer/review/merge còn riêng.

- [x] `GET /api/v1/dispatches/my-tasks` (lọc `unitId === user.unitId`).
- [x] `POST /api/v1/dispatches/:id/accept`: Kiểm tra scope `unitId`, `ASSIGNED → ACCEPTED`.
- [x] `POST /api/v1/dispatches/:id/decline`: Bắt buộc `reason`; `ASSIGNED → DECLINED`, Unit → `AVAILABLE`, `deriveIncidentStatus` về `CONFIRMED` nếu hết lệnh active (`BR-08`), không tự giao lại.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; RBAC/scope, transaction/event khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S6.4 — Cập nhật tiến độ & Hàm suy diễn trạng thái (`P0`)

**Owner tham chiếu:** BE4 + BE1 · **Assignee thực tế:** Người dùng / Codex hỗ trợ · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** development; bàn giao Git theo yêu cầu 14/12/2026, không có PR; xem evidence E6. · **Branch gợi ý:** `feature/be-s6.4-dispatch-progress`

**Development dependency:** A5 contract (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A5, S6.1-BE, S6.3-BE, S3.1-BE, S7.2-BE.

**Blocker / owner / handoff:** DONE ảnh/ownership/quyền đọc đã test với R2 giả lập; cần bucket riêng tư thật, FE consumer và review/merge. Chưa coi full Golden Flow S9.3 DONE.

- [x] `POST /api/v1/dispatches/:id/en-route` (`ACCEPTED → EN_ROUTE`).
- [x] `POST /api/v1/dispatches/:id/on-scene` (`EN_ROUTE → ON_SCENE` → Incident `IN_PROGRESS`, ghi `firstOnSceneAt`).
- [x] `POST /api/v1/dispatches/:id/done` (`ON_SCENE → DONE` + `resultNote` + ≤ 5 ảnh `dispatch_attachments` → Unit `AVAILABLE` → Incident `RESOLVED` nếu hết lệnh active và có ≥ 1 `DONE`).
- [x] Unit test bắt buộc 100% cho `deriveIncidentStatus`, `dispatch-transitions`, và transaction rollback/locking.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; RBAC/scope, transaction/event khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

---

## E7 — Thời gian thực Socket.IO (`realtime`)

### S7.1 — `RealtimeGateway`, JWT Handshake & Rooms (`P0`)

**Owner tham chiếu:** BE4 · **Assignee thực tế:** — · **Status:** DONE

**Branch thực tế / PR / Evidence:** commits `b0b5de1`, `a9fde83` (đã vào `origin/development`); 10 test Socket.IO thật trên PostgreSQL 16 theo plan trước. · **Branch gợi ý:** `feature/be-s7.1-socket-gateway`

**Development dependency:** A1 contract (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** S1.2-BE, A1, A2.

**Blocker / owner / handoff:** API đã bàn giao tại §0.8.

- [x] Middleware handshake xác thực JWT (từ chối `UNAUTHORIZED` nếu lỗi hoặc user bị khóa).
- [x] Tự động join phòng `Rooms.user(id)`, `Rooms.role(role)`, `Rooms.unit(unitId)`.
- [x] Hẹn giờ ngắt kết nối theo `exp` của token và lắng nghe lệnh ngắt socket khi Admin khóa/đổi role user.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; RBAC/scope, transaction/event khi liên quan.
- [x] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S7.2 — `RealtimeListener` & Event Routing (`P0`)

**Owner tham chiếu:** BE4 · **Assignee thực tế:** Người dùng / Codex hỗ trợ · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `development` / PR: —; tiếp tục Epic 7 theo yêu cầu 15/12/2026, chưa commit/review/merge. Nền S7.1: `b0b5de1`, `a9fde83`. · **Branch gợi ý:** `feature/be-s7.2-realtime-listener`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** S7.1-BE; producer tương ứng cho test E2E.

**Blocker / owner / handoff:** Routing đủ 9 sự kiện theo architecture realtime §4; không đổi schema/API/quyền. Handoff PARTIAL vì chưa review/merge. Producer Alert/Incident/Dispatch/Unit/Notification đã kiểm chứng qua HTTP thật; `sla.breached` kiểm bằng domain event với Socket.IO thật, còn producer cron S8.3 (BE4). Listener phiên vẫn thuộc S7.1. FE cần nghiệm thu browser ↔ backend thật cùng môi trường; không tính test transport giả lập FE là tích hợp thật.

- [x] `events/socket-events.ts`: Định nghĩa đủ 9 sự kiện chuẩn, tái sử dụng `BaseEventPayload` (`eventId`, `occurredAt`) và domain types sẵn có; giữ alias cho consumer E4.
- [x] `realtime.listener.ts`: Bổ sung `alert.created`, `alert.resolved`, `sla.breached`; giữ các handler hiện có, whitelist payload và giữ routing metadata nội bộ. Phát một lần cho hợp các room; chỉ producer phát sau commit.

**Evidence 15/12/2026:** Node.js 24.12.0, pnpm 10.34.9. PASS `pnpm lint`, `pnpm build`, `pnpm test` (13 suites / 66 tests, gồm 11 ca `realtime.listener.spec.ts` dùng Socket.IO thật, event giả lập; không dùng DB/handshake thật ở suite này). PASS `pnpm test:e4:isolated` (12 suites / 148 tests): migration thật, PostgreSQL 16 tạm, JWT/HTTP/Socket thật; container đã dọn. `test/realtime-workflow.e2e-spec.ts` thêm 3 ca: luồng Alert → Confirm → Dispatch → Accept → En-route → On-scene → Done → Close; scope/reporters/units, notification đã lưu; audit lỗi rollback không có socket event; dismiss không lộ lý do. Các suite E4/E5/S7.1 hiện có tiếp tục kiểm post-commit, rollback và JWT/rooms/expiry/revoke. Không dùng bucket R2 thật, không coi đây là nghiệm thu UI/cron SLA hoặc toàn bộ gate G3/G4. Môi trường ban đầu thiếu dependency, Docker Engine và Chromium; đã cài theo lockfile/khởi động Docker để chạy các kiểm tra trên.

**Bàn giao Git 15/12/2026:** Người dùng yêu cầu commit/push trực tiếp lên `development`. Đã đồng bộ `origin/development` tại `fbcd000` (PR #31); chạy lại `pnpm lint`, `pnpm test` (66/66), `pnpm build` PASS trước push. Commit bàn giao: xem Git log `feat(realtime): complete E7 event routing and map synchronization`; không tạo PR riêng, chưa có review/nghiệm thu đầy đủ nên giữ IN_PROGRESS và handoff PARTIAL.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; phần SLA kiểm riêng theo contract, chưa nghiệm thu producer S8.3.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; RBAC/scope, transaction/event theo evidence ở trên.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

---

## E8 — Thông báo Cá nhân & Giám sát SLA (`notifications`, `sla`)

**Phạm vi / quyết định 15/12/2026:** Người dùng giao toàn bộ backend S8.1–S8.3 trên working tree `development` nền `bb91d5e`; giữ các thay đổi E6 chưa commit có sẵn, không đổi nhánh/commit/push/PR. Người dùng xác nhận chỉ hai SLA xác nhận Alert và điều phối đầu tiên của Incident; `sla.breached` theo role OPERATOR/COMMANDER, `notification.created` theo từng user. Master S8.3, API §4.7 và realtime §5.4 được đồng bộ trước code. Tái sử dụng listener E4/E6, một NotificationsService writer; SLA ghi cờ + notification cùng transaction để rollback/retry, không thêm listener ghi SLA lần hai. Thêm @nestjs/schedule 6.1.3 và đồng bộ hai lockfile; không đổi schema/migration, FE hoặc E9.

**Evidence chung S8.1–S8.3 — 15/12/2026:** Windows, Node.js 26.13.0, pnpm 10.34.9, PostgreSQL 16 Docker tạm. PASS `pnpm lint`, `pnpm build`, `pnpm test` (16 suites / 91 tests). PASS `pnpm test:e8:isolated` (14 suites / 216 tests), gồm 29 ca E8 mới ở `backend/test/notifications-sla.e2e-spec.ts` và regression E0–E7. HTTP/JWT/Socket thật, không bypass guard; migration thật, container đã dọn. Kiểm JWT 5 role/khóa/xóa mềm, own scope/validation/pagination/isRead=false/read idempotent, Alert ưu tiên cao/dismiss/merge và link Reporter, các mức SLA/ranh giới/null MEDIUM, terminal/soft-delete/clock dừng, quét đồng thời, rollback sau INSERT/retry, reopen, khóa đồng thời với dispatch, 101 breach qua hai batch. Cron Nest tự chạy với interval 1s trên DB thật; unit test kiểm interval 30/90s và phục hồi sau lỗi. REST list trả cờ breach đã lưu. Các test E6 có sẵn chưa commit cũng nằm trong tổng số; không coi đó là phần bàn giao Git mới. Môi trường hiện tại dùng Node 26, chưa chạy lại trên Node 24.x của root workspace. Không nghiệm thu browser/FE E8, production hoặc CI/review/merge; giữ Story IN_PROGRESS/handoff PARTIAL.

**Bàn giao Git S8.1–S8.3:** Người dùng yêu cầu commit/push trực tiếp lên `development` sau phiên triển khai. Commit bàn giao tra Git log theo subject `feat(backend): implement E8 notifications and SLA monitoring`; không tạo PR riêng, chưa có review/nghiệm thu FE, giữ IN_PROGRESS và handoff PARTIAL. Chỉ đưa code, test và tài liệu E8 vào commit; ba file test E6 và script `test:e6:isolated` có sẵn vẫn ở local.

### S8.1 — `NotificationsListener` lưu DB trước khi emit (`P1`)

**Owner tham chiếu:** BE2 · **Assignee thực tế:** Người dùng / Codex hỗ trợ · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `development` / PR: —; xem evidence và bàn giao Git E8 ở trên; còn review/nghiệm thu FE. · **Branch gợi ý:** `feature/be-s8.1-notification-listener`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** S7.2-BE; producer tương ứng cho test thật.

**Blocker / owner / handoff:** Code/test local đã có; chờ người dùng/team review, merge và FE2 nghiệm thu. Dùng lại routing S7.2 và writer chung để tránh notification trùng; lỗi phát sau commit được log, không có outbox trong MVP.

- [x] Lắng nghe domain events → `INSERT` bảng `notifications` → emit `notification.created` tới `user:{userId}`; đủ 7 loại trong ERD/realtime §5.3, SLA đi qua writer chung cùng transaction cờ breach.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; xem quyết định và evidence E8.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; transaction/event/HTTP/Socket thật theo evidence E8.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S8.2 — API Thông báo cá nhân (`P1`)

**Owner tham chiếu:** BE2 · **Assignee thực tế:** Người dùng / Codex hỗ trợ · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `development` / PR: —; API §4.7, evidence và bàn giao Git E8; còn review/nghiệm thu FE. · **Branch gợi ý:** `feature/be-s8.2-notifications`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1; S8.1-BE (notification thật).

**Blocker / owner / handoff:** 4 API đã kiểm thật; FE consumer dùng envelope phân trang, isRead=false, data.count và data.updatedCount theo §4.7. Chờ review/merge và browser/API thật; không cập nhật trạng thái team FE thay consumer.

- [x] `GET /api/v1/notifications`, `GET /api/v1/notifications/unread-count`, `PATCH /api/v1/notifications/:id/read` (kiểm tra scope `own`), `POST /api/v1/notifications/mark-all-read`.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; API §4.7 và evidence E8.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; JWT/role/own scope/validation/idempotency theo evidence E8.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S8.3 — Cron quét vi phạm SLA (`P1`)

**Owner tham chiếu:** BE4 · **Assignee thực tế:** Người dùng / Codex hỗ trợ · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `development` / PR: —; evidence và bàn giao Git E8; còn review/nghiệm thu FE. · **Branch gợi ý:** `feature/be-s8.3-sla`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A3 nếu nghiệp vụ yêu cầu log, S8.1-BE, S7.2-BE; dữ liệu Alert/Incident thật.

**Blocker / owner / handoff:** Cron/DB/Socket đã kiểm thật; không có REST test endpoint. FE2 đọc confirmSlaBreachedAt/dispatchSlaBreachedAt từ list và refetch qua sự kiện chuẩn. Chờ review/merge và nghiệm thu badge/banner/âm báo FE trong scope riêng.

- [x] Cài `@nestjs/schedule`, tạo `sla.constants.ts` và `@Cron` theo `SLA_CHECK_INTERVAL_SECONDS` (30s); hỗ trợ interval >60s, chặn tick chồng nhau.
- [x] Đánh dấu breach một lần (không reset khi reopen), lưu notification nguyên tử và emit `sla.breached` tới `role:OPERATOR`, `role:COMMANDER`; notification.created theo user sau commit.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; SRS/ERD hai đồng hồ, quyết định E8 và evidence ở trên.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; cron thật/concurrency/rollback/retry/reopen/batch/Socket theo evidence E8.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

---

## E9 — Thống kê, Giả lập & Kiểm thử E2E (`statistics`, `scripts`, `test`)

### Evidence backend E9 — 16/12/2026

- Phạm vi được giao: S9.1–S9.3 backend trên `development`, base `5ff3cdf`; chưa commit/PR, không tự push/merge. Không sửa frontend hoặc schema/migration; không nâng bảng tổng hợp Epic hay gate G3/G4 thành DONE.
- Đã đối chiếu các API/producer E3–E8 hiện có. API §3.10 bổ sung endpoint timeline đã có trong Master Plan; §4.6 ghi rõ period 1/7/30 ngày Việt Nam, cohorts, mẫu số hai SLA clock, null/zero và false-alarm proxy trước code.
- PASS: `pnpm lint`, `pnpm test` (16 suites / 86 tests; 17 mới E9), `pnpm build`, `pnpm exec tsc --project scripts/tsconfig.json`, `pnpm simulate --help`.
- PASS: `pnpm test:e9:isolated` — 15 suites / 213 tests; 29 statistics + 7 Golden Flow/simulator E9, 177 hồi quy. PostgreSQL 16/migration/HTTP/JWT/Socket thật; container test được dọn, không xóa volume/data dev.
- Golden Flow: API report → confirm → suggestions (không auto-dispatch) → dispatch → accept → en-route → on-scene → done → close; vào ca Unit qua API thật. Kiểm BR-09, BR-03, audit, scope unit, cạnh tranh cùng Unit và rollback khi audit lỗi. Actual simulator CLI chạy sequential/random với key đúng, 401 với key sai và không ghi/retry.
- Lượt đầu sửa fixture theo schema/contract thật (catalog không có deleted_at; RESPONDER cần Unit; Unit tạo OFFLINE và suggestions data lồng), không sửa các epic khác để ép test pass. Kết quả trên là lượt chạy lại đầy đủ sau sửa.

### S9.1 — API KPI Tổng quan & SLA Breached (`P1`)

**Owner tham chiếu:** BE4 · **Assignee thực tế:** Người dùng / Codex hỗ trợ · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `development` / PR: —; evidence E9 ở trên và API §4.6. · **Branch gợi ý:** `feature/be-s9.1-statistics-overview`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, S3.2-BE, S4.2-BE, S5.1-BE; S8.3-BE (SLA thật).

**Blocker / owner / handoff:** Backend đã kiểm thật; FE2 nhận snapshot KPI/backlog và schema §4.6. Còn review/merge và nghiệm thu consumer, không tự đổi trạng thái FE.

- [x] `GET /api/v1/statistics/overview` & `GET /api/v1/statistics/sla-breached` (`OPERATOR`, `COMMANDER`, `ADMIN`).

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; §4.6, KPI/read-only snapshot/empty/soft-delete/backlog.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; 5 role/JWT/query validation/DB error đã kiểm qua HTTP/PostgreSQL.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S9.2 — API Biểu đồ & Thời gian phản hồi (`P1`)

**Owner tham chiếu:** BE4 · **Assignee thực tế:** Người dùng / Codex hỗ trợ · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `development` / PR: —; evidence E9 ở trên và API §4.6. · **Branch gợi ý:** `feature/be-s9.2-statistics-charts`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, S4.2-BE, S6.4-BE; S8.3-BE (SLA metrics).

**Blocker / owner / handoff:** FE2 đối chiếu period=day|week|month, timeline zero-fill, null không có mẫu và schema tỷ lệ §4.6. Chưa nghiệm thu browser/review/merge.

- [x] `GET /api/v1/statistics/incidents-by-type` & `GET /api/v1/statistics/incidents-timeline` (`OPERATOR`, `COMMANDER`, `ADMIN`).
- [x] `GET /api/v1/statistics/response-times` (chỉ `COMMANDER`, `ADMIN`; trả `403` với `OPERATOR`).

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; §4.6, ngày Việt Nam, mốc thiếu/âm/tương lai, đúng hạn và hai SLA clock.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; role matrix/403 OPERATOR, SQL aggregate thật, no-PII và null/zero đã kiểm.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S9.3 — Script Giả lập & E2E Golden Flow (`P0`)

**Owner tham chiếu:** BE1 (đề xuất điều phối), BE3+BE4 (hỗ trợ) · **Assignee thực tế:** Người dùng / Codex hỗ trợ · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `development` / PR: —; evidence E9 ở trên, `golden-flow.e2e-spec.ts` và CLI thật. · **Branch gợi ý:** `feature/be-s9.3-golden-flow`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** S3.3-BE (simulator); G3 (Golden Flow).

**Blocker / owner / handoff:** Backend Golden Flow đã kiểm thật với identity/catalog/unit qua API; review/merge và nghiệm thu liên team G3/G4 còn riêng. Không coi các flag gate chung đã được xác nhận thay team.

- [x] `scripts/simulate-alerts.ts` (`pnpm simulate`): Bắn cảnh báo tự động qua `POST /api/v1/alerts/automated` kèm `x-api-key`; count/interval/mode giới hạn, không log key, không retry POST.
- [x] E2E Test (`test/`): Kiểm thử toàn bộ **Luồng Vàng MVP** (Alert → Confirm → Suggest & Dispatch → Accept → En-route → On-scene → Done → Close), kiểm tra che SĐT (`BR-09`) và Soft Delete (`BR-03`).

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; source/API E3–E8 đã có, không mock bước tiến độ nghiệp vụ của Golden Flow.
- [x] `pnpm lint`, `pnpm test`, `pnpm build`; 213 E2E gồm actual simulator, cạnh tranh Unit/rollback, BR-09/BR-03 và hồi quy Socket/E8.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

## 10. Integration gates & open decisions

- [ ] G0: Foundation đã merge, local setup/migration/seed.
- [ ] G1: JWT, rotation, RBAC và scope.
- [ ] G2: Intake → Alert → Incident, audit và read scope.
- [ ] G3: Golden Flow, locking/rollback, realtime và privacy.
- [ ] G4: toàn bộ P0 AC, simulator/E2E, regression, P1 đã thống nhất.

Xem Master Plan §0.6 và §0.10; đặc biệt chốt A2 token cũ/internal event, notification SLA không ghi trùng, optimistic concurrency và mã Incident duy nhất. Không chờ toàn E8 để viết S9.3; AC P0 cần lát cắt P1 thì ưu tiên lát cắt đó.

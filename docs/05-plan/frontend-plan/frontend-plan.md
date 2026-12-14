# SafeOps — Frontend Execution Plan (Next.js App Router + TanStack Query + Socket.IO)

> **Master Plan:** [`../implementation-plan.md`](../implementation-plan.md)  
> **Quy chuẩn bắt buộc:** [`AGENTS.md`](../../../AGENTS.md), [`.agent/rules/20-frontend-nextjs.md`](../../../.agent/rules/20-frontend-nextjs.md), [`.agent/rules/40-realtime-socketio.md`](../../../.agent/rules/40-realtime-socketio.md), [`docs/04-api/api-contract.md`](../../04-api/api-contract.md).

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

### 0.5. Frontend execution & API integration

- UI có thể làm với fixture/mock theo API contract; tách mock khỏi production path, không âm thầm fallback sang dữ liệu giả khi API lỗi. Không tự viết luật chuyển trạng thái; render `allowedActions` từ BE. RouteGuard/menu chỉ hỗ trợ UX; bảo mật thật ở BE.
- `UI Status`: TODO / PARTIAL / DONE_FIXTURE / DONE (UI đã thực hiện, không hàm ý API thật). `Integration Status`: PENDING / IN_PROGRESS / VERIFIED / N/A. Hạ tầng E0 không đồng nghĩa đã kiểm thử API thật. `DONE` của Story cần DoD, không chỉ DONE_FIXTURE.
- BE quản lý API Handoff Tracker tại [Backend Plan §0.8](../backend-plan/backend-plan.md). FE chỉ quản lý trạng thái tích hợp, không sao chép trạng thái API. Khi endpoint chưa bàn giao, làm UI/mock/test độc lập; khi handoff, xác nhận commit/môi trường, role, request/response, error paths; bỏ fixture và kiểm tra invalidate/refetch.
- Chạy `pnpm lint`, `pnpm typecheck`, `pnpm build` theo FE plan gốc; Rule 60 còn yêu cầu `pnpm test`. Kiểm tra scripts thực tế trong package.json; nếu thiếu script, báo blocker và thống nhất cách bổ sung/chạy test, không ghi pass giả. Playwright E2E khi liên quan. Kiểm tra loading/error/empty/success, responsive, quyền và dữ liệu nhạy cảm.

### 0.6. Developer Workstreams (ưu tiên đề xuất)

| Owner | Việc ưu tiên                                             | Việc tiếp theo                                                            |
| ----- | -------------------------------------------------------- | ------------------------------------------------------------------------- |
| FE1   | Auth, AppShell/Sidebar, Admin/Reports UI                 | Alert queue, Incident detail/actions/timeline, DispatchDialog, regression |
| FE2   | API/Socket providers, Incidents list, Units UI (đề xuất) | Map sync, My Tasks, notifications/SLA (đề xuất), dashboard/statistics     |

FE1/FE2 phối hợp ở S0.4, S4.2, S5.3, S7.4. Mỗi PR một owner; xác nhận người phụ trách Units/Notifications/SLA trước khi nhận việc.

### 0.7. API Dependency & Integration Tracker

Xem API readiness tại Backend Plan §0.8. Bảng này chỉ là bản đồ consumer và Story cần bàn giao, không phải trạng thái API thứ hai. Prefix REST `/api/v1`.

| FE Story | BE handoff cần lấy                                 | Consumer / mục đích      |
| -------- | -------------------------------------------------- | ------------------------ |
| S0.4     | API contract; không yêu cầu mọi API thật           | FE1+FE2                  |
| S1.1     | S1.1                                               | FE1                      |
| S1.2     | S1.2, S1.4                                         | FE1                      |
| S1.3     | S1.3, S7.1 (socket logout test)                    | FE1                      |
| S1.5     | S1.2, S1.3, S1.4                                   | FE1                      |
| S2.1     | S2.1, S5.1                                         | FE1                      |
| S2.2     | S2.2, S7.1                                         | FE1                      |
| S2.3     | S2.3                                               | FE1                      |
| S3.1     | S3.1                                               | FE1                      |
| S3.2     | S3.2, S3.1, S2.3; endpoint đọc report cần xác nhận | FE1                      |
| S3.3     | S3.3, S2.3                                         | FE1                      |
| S3.4     | S3.4                                               | FE1                      |
| S3.5     | S3.5, S2.3, S4.2                                   | FE1                      |
| S4.1     | S4.1, S2.3                                         | FE1                      |
| S4.2     | S4.2                                               | FE2 (list), FE1 (detail) |
| S4.3     | S4.3, S2.3                                         | FE1                      |
| S4.4     | S4.4                                               | FE1                      |
| S4.5     | S4.5                                               | FE1                      |
| S5.1     | S5.1                                               | FE2 (đề xuất)            |
| S5.2     | S5.2                                               | FE2 (đề xuất)            |
| S5.3     | S5.3, S4.2                                         | FE1 (modal), FE2 (map)   |
| S6.1     | S6.1, S5.3                                         | FE1                      |
| S6.2     | S6.2                                               | FE1                      |
| S6.3     | S6.3                                               | FE2                      |
| S6.4     | S6.4, S3.1                                         | FE2                      |
| S7.3     | S7.1, S7.2, S1.2, S1.3                             | FE2                      |
| S7.4     | S4.2, S5.1, S7.1, S7.2                             | FE2 (map), FE1 (report)  |
| S8.2     | S8.2, S8.1                                         | FE2 (đề xuất)            |
| S8.3     | S8.3, S7.2                                         | FE2 (đề xuất)            |
| S9.1     | S9.1, S8.3; S9.2 cho chart dashboard               | FE2                      |
| S9.2     | S9.2                                               | FE2                      |

## Progress Tracker (tổng hợp sau merge)

| Epic | Status      | UI / hạ tầng                                 | Tích hợp thật / việc còn lại                                                                                                                  |
| ---- | ----------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| E0   | DONE        | Hạ tầng FE đã merge                          | Next.js, API client, Query/Auth providers, Zustand và types.                                                                                  |
| E1   | MERGED      | Auth, RouteGuard và AppShell đã merge        | Đăng ký/đăng nhập đã kiểm tra qua API thật; còn kiểm tra ngắt Socket khi logout và menu theo phiên thật trên bản đã merge.                    |
| E2   | MERGED      | UI Admin users và incident types đã merge    | Đã nối API tại PR #17; còn nghiệm thu trình duyệt với BE thật.                                                                                |
| E3   | IN_PROGRESS | Reports DONE_FIXTURE; Alerts TODO            | Reporter dùng `/`, `/new`, `/[id]`; upload/alerts/report read chưa nối.                                                                       |
| E4   | IN_PROGRESS | UI danh sách, chi tiết, dialogs & timeline   | Đã nối đầy đủ API E4 (`/incidents`, workflows theo `allowedActions`, khóa `version`, che SĐT `BR-09`, timeline `/logs`); chờ review/merge PR. |
| E5   | IN_PROGRESS | Units/gợi ý nối API thật; F1/F3 đã sửa       | 119 Playwright PASS; chờ người dùng kiểm tra/commit và review/merge.                                                                          |
| E6   | IN_PROGRESS | Landing `/my-tasks` đã merge                 | Còn danh sách/chi tiết nhiệm vụ và các thao tác điều phối.                                                                                    |
| E7   | IN_PROGRESS | Map DONE_FIXTURE; provider/handlers đã merge | Đã kiểm tra riêng socket backend và lifecycle FE; còn kiểm tra sự kiện nghiệp vụ và dữ liệu map thật.                                         |
| E8   | TODO        | TODO                                         | Notifications/SLA chưa nối                                                                                                                    |
| E9   | IN_PROGRESS | Dashboard DONE_FIXTURE; Statistics TODO      | KPI/charts thật chưa nối                                                                                                                      |

**Đối chiếu v2 (09/12/2026, `f1d5556`):** Node.js 24, `pnpm lint`, `pnpm typecheck` và `pnpm build` đều PASS. Chạy 36 test Playwright chọn lọc cho Admin schemas, Auth client/proxy, permissions, realtime handlers và socket session. Cả 36 test PASS với cấu hình tạm dùng cho test không mở trình duyệt. Bộ Playwright trình duyệt và nghiệm thu UI Admin với API thật chưa chạy lại trong lượt này.

---

---

## E0 — Foundation

### S0.4 — Nền móng UI & API Client

**Owner tham chiếu:** FE1+FE2 · **Assignee thực tế:** — · **Status:** DONE

**Branch thực tế / PR / Evidence:** nền tảng từ `2b385d9`, đã có trên `origin/development`. · **Branch gợi ý:** `feature/fe-s0.4-execution`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** API contract.

**Blocker / owner / handoff:** Hạ tầng đã merge; kiểm tra nền tảng xem mục tổng hợp.

**UI Status:** DONE · **Integration Status:** N/A — hạ tầng; G0 cần xác minh

**BE handoff cần kiểm tra:** API contract; không yêu cầu mọi API thật (Backend Plan §0.8).

**Technical / UI / API Checklist:**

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

**Xác minh bổ sung G0:** [ ] commit/PR đã merge và chạy trên môi trường dev; giữ checklist cũ.

---

## E1 — Auth & RBAC

### S1.1 — Đăng ký REPORTER

**Owner tham chiếu:** FE1 · **Assignee thực tế:** — · **Status:** DONE

**Branch thực tế / PR / Evidence:** PR #16 / `8c89491`; lượt 37/37 checks với Next/Chromium + backend `0fc66c4` trên PostgreSQL 16 (plan trước). · **Branch gợi ý:** `feature/fe-s1.1-register`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1.

**Blocker / owner / handoff:** Đã nối proxy /auth/register và xác nhận từ validation FE tới API thật.

**UI Status:** DONE · **Integration Status:** VERIFIED

**BE handoff cần kiểm tra:** S1.1 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] UI `/register` + validation form (theo checklist gốc).
- [x] Nối `POST /api/v1/auth/register` trên `/register` (bắt buộc role `REPORTER`, hiển thị lỗi từ API).

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [x] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S1.2 — Đăng nhập & hồ sơ phiên

**Owner tham chiếu:** FE1 · **Assignee thực tế:** — · **Status:** DONE

**Branch thực tế / PR / Evidence:** PR #16 / `8c89491`; lượt 37/37 checks với Next/Chromium + backend `0fc66c4` trên PostgreSQL 16 (plan trước). · **Branch gợi ý:** `feature/fe-s1.2-login`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1.

**Blocker / owner / handoff:** Đã xác nhận đăng nhập, /me và điều hướng theo phiên thật của 5 vai trò.

**UI Status:** DONE · **Integration Status:** VERIFIED

**BE handoff cần kiểm tra:** S1.2, S1.4 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] UI `/login` + validation form (theo checklist gốc).
- [x] Nối `POST /api/v1/auth/login`, lưu phiên, gọi `GET /api/v1/auth/me` và điều hướng mặc định theo vai trò.
- [x] Xác minh auth.service (PR #10 theo plan gốc) và tích hợp thực tế; không coi PR là merge.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [x] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S1.3 — Refresh & logout

**Owner tham chiếu:** FE1 · **Assignee thực tế:** — · **Status:** MERGED

**Branch thực tế / PR / Evidence:** PR #16; refresh rotation và logout HTTP trong lượt 37/37 với backend `0fc66c4`; Socket lifecycle có test riêng. · **Branch gợi ý:** `feature/fe-s1.3-refresh-logout`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** S1.2-BE, A1; S7.1-BE cho socket logout FE.

**Blocker / owner / handoff:** HTTP đã xác nhận với API thật; còn xác nhận logout ngắt socket trong cùng phiên trình duyệt trên bản tích hợp.

**UI Status:** N/A · **Integration Status:** IN_PROGRESS

**BE handoff cần kiểm tra:** S1.3, S7.1 (socket logout test) (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Nối `POST /api/v1/auth/logout` (xóa phiên + ngắt Socket).
- [ ] Kiểm tra refresh rotation/401, phiên hết hạn và ngắt socket client.

**Verification / integration (bổ sung):**

- [ ] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S1.5 — RouteGuard & Navigation

**Owner tham chiếu:** FE1 · **Assignee thực tế:** — · **Status:** MERGED

**Branch thực tế / PR / Evidence:** PR #16 và #17 / `94b7ae3`; route-guard và các lượt kiểm thử Auth theo plan trước. · **Branch gợi ý:** `feature/fe-s1.5-execution`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** S1.2-BE, S1.3-BE, S1.4-BE.

**Blocker / owner / handoff:** Guard/redirect đã kiểm tra với Auth thật trước PR #17; còn nghiệm thu AppShell/Sidebar theo vai trò với phiên thật trên bản đã merge.

**UI Status:** DONE · **Integration Status:** IN_PROGRESS

**BE handoff cần kiểm tra:** S1.2, S1.3, S1.4 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Tạo `src/lib/permissions.ts` (phân quyền route, `BR-09`, menu theo 5 vai trò).
- [x] Tạo `src/components/common/RouteGuard.tsx` và trang lỗi `403`/`404` (`ErrorState.tsx`, `not-found.tsx`, `forbidden/page.tsx`) bảo vệ route theo phiên Auth.
- [x] Tích hợp `AppShell` lọc menu `Sidebar` theo role.

**Verification / integration (bổ sung):**

- [ ] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

---

## E2 — Admin

### S2.1 — Quản lý tài khoản nội bộ

**Owner tham chiếu:** FE1 · **Assignee thực tế:** — · **Status:** MERGED

**Branch thực tế / PR / Evidence:** PR #17 / `94b7ae3`; có `admin-e2-schemas.spec.ts` và API BE đã bàn giao. · **Branch gợi ý:** `feature/fe-s2.1-users`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1; S5.1-BE cho danh sách Unit trên FE.

**Blocker / owner / handoff:** Dùng `GET /users/unit-options` của E2 cho bộ chọn đơn vị. Còn nghiệm thu CRUD/validation trình duyệt với BE thật.

**UI Status:** DONE · **Integration Status:** IN_PROGRESS

**BE handoff cần kiểm tra:** S2.1, S5.1 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Trang `/admin/users`: danh sách, lọc role/trạng thái, tìm kiếm, phân trang; modal tạo/sửa tài khoản, bắt buộc chọn Unit khi RESPONDER.
- [x] Nối API users và danh sách Unit theo contract.

**Verification / integration (bổ sung):**

- [ ] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S2.2 — Đổi vai trò & khóa/mở tài khoản

**Owner tham chiếu:** FE1 · **Assignee thực tế:** — · **Status:** MERGED

**Branch thực tế / PR / Evidence:** PR #17 / `94b7ae3`; backend Admin/Socket.IO có bằng chứng E2E, FE có test lifecycle riêng. · **Branch gợi ý:** `feature/fe-s2.2-user-role-status`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, S2.1-BE, A2, S7.1-BE.

**Blocker / owner / handoff:** Còn nghiệm thu FE thao tác khóa/đổi role và phiên người bị ảnh hưởng qua socket thật.

**UI Status:** DONE · **Integration Status:** IN_PROGRESS

**BE handoff cần kiểm tra:** S2.2, S7.1 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] UI khóa/mở tài khoản, đổi vai trò; xử lý lỗi tự khóa và thiếu unitId.
- [x] Nối API role/status.
- [ ] Xác minh phiên bị thu hồi và lỗi quyền qua trình duyệt nối BE thật.

**Verification / integration (bổ sung):**

- [ ] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S2.3 — Danh mục loại sự cố

**Owner tham chiếu:** FE1 · **Assignee thực tế:** — · **Status:** MERGED

**Branch thực tế / PR / Evidence:** PR #17 / `94b7ae3`; test schema FE có kiểm tra thứ tự `suggestedUnitTypes`. · **Branch gợi ý:** `feature/fe-s2.3-incident-types`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1.

**Blocker / owner / handoff:** Còn nghiệm thu trình duyệt với API thật: danh mục, cập nhật thứ tự và vô hiệu hóa.

**UI Status:** DONE · **Integration Status:** IN_PROGRESS

**BE handoff cần kiểm tra:** S2.3 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Trang `/admin/incident-types`: Danh sách loại sự cố, tạo/sửa loại sự cố và sắp xếp thứ tự `suggestedUnitTypes`, vô hiệu hóa loại sự cố.
- [x] Nối API danh mục, giữ thứ tự `suggestedUnitTypes` và xử lý lỗi.

**Verification / integration (bổ sung):**

- [ ] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

---

## E3 — Uploads & Alerts

### S3.1 — Upload ảnh

**Owner tham chiếu:** FE1 · **Assignee thực tế:** — · **Status:** TODO

**Branch thực tế / PR / Evidence:** — · **Branch gợi ý:** `feature/fe-s3.1-uploads`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1.

**Blocker / owner / handoff:** — (chưa xác minh).

**UI Status:** PARTIAL — component shared có sẵn · **Integration Status:** PENDING

**BE handoff cần kiểm tra:** S3.1 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [ ] Tích hợp `POST /api/v1/uploads` cho `EvidenceUploader` (validate JPEG/PNG/WebP, ≤ 5 MB, ≤ 5 ảnh).
- [ ] Kiểm tra metadata/URL theo contract, hiển thị lỗi upload.

**Verification / integration (bổ sung):**

- [ ] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S3.2 — Báo cáo Reporter

**Owner tham chiếu:** FE1 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/be-s3.2-reporter-alert` đồng bộ `development` tại `d75c5c0`. Lint, typecheck, build và 20 test Playwright Reporter/RouteGuard trên Chrome với API giả lập PASS.

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, S3.1-BE (ảnh), S2.3-BE (FE chọn loại), S7.2-BE (realtime).

**Blocker / owner / handoff:** Còn kiểm thử trình duyệt với Nest/PostgreSQL và R2 thật trên cùng môi trường. Chưa merge.

**UI Status:** DONE · **Integration Status:** IN_PROGRESS

**BE handoff cần kiểm tra:** S3.2, S3.1, S2.3 (Backend Plan §0.8). Đọc dữ liệu qua `/alerts/my-reports` và `/alerts/:id` theo API Contract §4.2.

**Technical / UI / API Checklist:**

- [x] Giao diện `/`, `/new`, `/[id]` dùng dữ liệu REST.
- [x] Nối `/new` với `POST /api/v1/alerts` (xử lý lỗi `429 RATE_LIMIT_EXCEEDED`).
- [x] Nối `/` và `/[id]` với API thật (bỏ fixture).
- [x] Xác nhận endpoint đọc report và scope REPORTER từ API contract; không tự suy diễn endpoint.
- [x] Đối chiếu form và loại sự cố; invalidate query sau mutation.

**Verification / integration (bổ sung):**

- [ ] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] Lint, typecheck, build và Playwright chọn lọc (Reporter/Auth client) với API giả lập.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S3.3 — Nhập cảnh báo thủ công

**Owner tham chiếu:** FE1 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/be-s3.3-manual-webhook` · Lint, build, typecheck và Playwright luồng COMMANDER với API giả lập PASS.

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A4; S7.2-BE nếu phát event.

**Blocker / owner / handoff:** Đã nối API manual theo §4.2, còn kiểm thử trình duyệt trên môi trường chung và handoff.

**UI Status:** DONE · **Integration Status:** IN_PROGRESS

**BE handoff cần kiểm tra:** S3.3, S2.3 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Tạo `/alerts/new`, nối manual API và tùy chọn lưu/xác nhận ngay theo contract.
- [x] SRS và API Contract quy định OPERATOR/COMMANDER được nhập tay và xác nhận ngay trong cùng request. Việc tích hợp và kiểm thử UI theo quyền vẫn chờ API handoff. Webhook automated thuộc BE.

**Verification / integration (bổ sung):**

- [ ] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S3.4 — Hàng đợi và kiểm tra trùng

**Owner tham chiếu:** FE1 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/be-s3.4-alert-queue` · Chưa mở PR. `pnpm lint`, `pnpm build`, `pnpm typecheck` và 24 ca Playwright liên quan (3 ca hàng đợi với API giả lập) PASS sau đồng bộ `development` đến `7a4e23e`.

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, S3.2-BE/S3.3-BE (nguồn dữ liệu thật), A4.

**Blocker / owner / handoff:** Hàng đợi và modal dùng REST theo API Contract §4.2; còn nghiệm thu trên môi trường chung sau handoff.

**UI Status:** DONE · **Integration Status:** IN_PROGRESS

**BE handoff cần kiểm tra:** S3.4 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Tạo `/alerts`, hiển thị thời gian chờ và nối API danh sách, lọc trạng thái, phân trang. Kiểm thử UI với API giả lập.
- [x] Modal kiểm tra cảnh báo trùng (`GET /api/v1/alerts/:id/check-duplicate`); hiển thị Alert, Incident và khoảng cách. Kiểm thử Playwright với API giả lập.

**Verification / integration (bổ sung):**

- [x] Kiểm thử Chrome với API thật và PostgreSQL 16 cô lập. Cảnh báo nhập tay xuất hiện đúng thứ tự, lọc được trạng thái và modal hiện các gợi ý trong phạm vi. Link mở đúng Incident. REPORTER thấy màn hình 403.
- [x] Người dùng xác nhận các luồng hàng đợi và kiểm tra trùng hoạt động như mô tả trên frontend ngày 14/12/2026.
- [x] Lint, typecheck, build và Playwright trên Chrome. Ba ca hàng đợi bao phủ gợi ý trùng, phân trang, lọc trạng thái, lỗi tải và thử lại.
- [ ] Review và merge PR, nghiệm thu trên môi trường chung và xác nhận handoff.

### S3.5 — Confirm / Dismiss / Merge

**Owner tham chiếu:** FE1 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/be-s3.5-alert-actions`. Lint, typecheck, build, 5 ca Playwright hồi quy và 4 luồng Chrome với Next.js, NestJS và PostgreSQL 16 cô lập PASS.

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A4, S3.2-BE, S7.2-BE; S2.3-BE (FE danh mục).

**Blocker / owner / handoff:** Hàng đợi đã hiển thị nút theo `allowedActions` từ API §4.2 và làm mới dữ liệu sau khi xử lý. Chờ review, merge và nghiệm thu trên môi trường chung.

**UI Status:** DONE · **Integration Status:** IN_PROGRESS

**BE handoff cần kiểm tra:** S3.5, S2.3, S4.2 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Action `Confirm` (chọn loại, priority, vị trí), `Dismiss` (bắt buộc `ReasonDialog`), `Merge` (chọn Incident mở).
- [x] Nối mutations và hiển thị lỗi transition/reason/classification. `allowedActions` quyết định nút nào hiển thị. Việc gộp yêu cầu người dùng chọn sự cố và xác nhận.

**Verification / integration (bổ sung):**

- [x] Chrome với API thật xác minh ba thao tác, link và nhật ký Incident, cùng giao diện COMMANDER.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm build` và 5 ca Playwright liên quan pass.
- [ ] Review và merge PR, nghiệm thu trên môi trường chung và xác nhận handoff.

---

## E4 — Incidents & Logs

### S4.1 — Tạo và xác nhận sự cố

**Owner tham chiếu:** FE1 · **Assignee thực tế:** DuYB4ng · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/fe-e4-incidents` (13/12/2026); `lint`, `typecheck` và unit/schema tests PASS. · **Branch gợi ý:** `feature/fe-s4.1-incident-create`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A4.

**Blocker / owner / handoff:** Đã nối `POST /incidents` và `POST /incidents/:id/confirm` với Backend E4 (`7668af9`).

**UI Status:** DONE · **Integration Status:** IN_PROGRESS

**BE handoff cần kiểm tra:** S4.1, S2.3 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] UI tạo trực tiếp và xác nhận Incident theo AC Master Plan; xác nhận màn hình/route với owner.
- [x] Nối API create/confirm, kiểm tra loại, priority, tọa độ.

**Verification / integration (bổ sung):**

- [ ] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S4.2 — Danh sách & chi tiết sự cố

**Owner tham chiếu:** FE2 (list), FE1 (detail) · **Assignee thực tế:** DuYB4ng · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/fe-e4-incidents` (13/12/2026); `IncidentsListScreen` & `IncidentDetailScreen`. · **Branch gợi ý:** `feature/fe-s4.2-incident-read`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A4; A5/S6.1-BE (scope RESPONDER thật).

**Blocker / owner / handoff:** Đã nối `GET /incidents` (phân trang, lọc đa tiêu chí, xuất CSV; `ADMIN` chỉ đọc) và `GET /incidents/:id` (kèm `UnitSuggestionsDialog` E5, che SĐT `BR-09`, xem ảnh minh chứng có Bearer auth).

**UI Status:** DONE · **Integration Status:** IN_PROGRESS

**BE handoff cần kiểm tra:** S4.2 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Trang `/incidents`: Bảng danh sách phân trang, tìm kiếm theo mã/tiêu đề, bộ lọc trạng thái/loại/ưu tiên.
- [x] Trang `/incidents/[id]`:
  - [x] Chi tiết sự cố, bản đồ mini, danh sách ảnh, danh sách `Dispatches`.
- [x] Nối list/detail theo scope; render `allowedActions`, che SĐT theo response BE. FE2 list, FE1 detail.

**Verification / integration (bổ sung):**

- [ ] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S4.3 — Cập nhật thông tin & priority

**Owner tham chiếu:** FE1 · **Assignee thực tế:** DuYB4ng · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/fe-e4-incidents` (13/12/2026); `IncidentFormDialog` (edit) & `ChangePriorityDialog`. · **Branch gợi ý:** `feature/fe-s4.3-incident-update`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A4, S7.2-BE.

**Blocker / owner / handoff:** Đã nối `PATCH /incidents/:id` và `PATCH /incidents/:id/priority` kèm khóa lạc quan `version` và bắt lỗi `409 CONCURRENT_MODIFICATION`.

**UI Status:** DONE · **Integration Status:** IN_PROGRESS

**BE handoff cần kiểm tra:** S4.3, S2.3 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] UI cập nhật thông tin và đổi ưu tiên theo `allowedActions`, `ReasonDialog` / `ChangePriorityDialog` khi đổi priority.
- [x] Nối PATCH tương ứng; xử lý 409 concurrent modification theo contract.

**Verification / integration (bổ sung):**

- [ ] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S4.4 — Đóng, hủy, mở lại

**Owner tham chiếu:** FE1 · **Assignee thực tế:** DuYB4ng · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/fe-e4-incidents` (13/12/2026); `CloseIncidentDialog` + `ReasonDialog`. · **Branch gợi ý:** `feature/fe-s4.4-incident-lifecycle`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A4, A5, S6.1-BE, S6.2-BE, S7.2-BE; S8.1-BE (thông báo đóng).

**Blocker / owner / handoff:** Đã nối `POST /incidents/:id/close`, `/cancel`, `/reopen` (`COMMANDER`) kèm invalidate cache `incidents`, `units`, `map`, `dashboard`, `my-tasks`.

**UI Status:** DONE · **Integration Status:** IN_PROGRESS

**BE handoff cần kiểm tra:** S4.4 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Render nút theo `incident.allowedActions`: đóng kèm `resolutionNote`, hủy kèm `ReasonDialog`, mở lại COMMANDER; xác nhận cũng theo allowedActions (S4.1).
- [x] Nối mutations và kiểm tra lỗi nghiệp vụ; refetch trạng thái Incident/Dispatch/Unit.

**Verification / integration (bổ sung):**

- [ ] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S4.5 — Timeline

**Owner tham chiếu:** FE1 · **Assignee thực tế:** DuYB4ng · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/fe-e4-incidents` (13/12/2026); `IncidentTimeline.tsx`. · **Branch gợi ý:** `feature/fe-s4.5-incident-logs`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A4; S6.1-BE (scope RESPONDER thật).

**Blocker / owner / handoff:** Đã nối `GET /api/v1/incidents/:id/logs` vào `IncidentTimeline`, tự động ẩn khi `role === 'REPORTER'`.

**UI Status:** DONE · **Integration Status:** IN_PROGRESS

**BE handoff cần kiểm tra:** S4.5 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Khối Timeline đọc từ `GET /api/v1/incidents/:id/logs` (ẩn với `REPORTER`).
- [x] Xác minh scope thật, không hiển thị timeline nội bộ cho REPORTER.

**Verification / integration (bổ sung):**

- [ ] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

---

## E5 — Units

### S5.1 — Danh bạ lực lượng

**Owner tham chiếu:** FE2 (đề xuất) · **Assignee thực tế:** Người dùng / Codex hỗ trợ · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `development` (gói E5 từ feature/e5-units, chờ người dùng kiểm tra/tự commit); 13/12/2026: lint/typecheck/build, 119 Playwright tests và browser→NestJS→PostgreSQL thật PASS; xem [nghiệm thu E5](../../07-testing/epic5.md) · **Branch gợi ý:** `feature/fe-s5.1-units`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1.

**Blocker / owner / handoff:** Đã sửa F1/F3, batch Dispatch F2; nối API thật đã nghiệm thu local; chờ review/merge và bàn giao. Dialog gợi ý chỉ đọc; giao lệnh là E6.

**UI Status:** DONE · **Integration Status:** VERIFIED (local)

**BE handoff cần kiểm tra:** S5.1 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Trang `/units`: danh bạ, AVAILABLE/BUSY/OFFLINE, filter và tạo/sửa theo quyền/API contract.
- [x] Nối API units, không cho đặt BUSY thủ công.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S5.2 — Ca trực & tọa độ

**Owner tham chiếu:** FE2 (đề xuất) · **Assignee thực tế:** Người dùng / Codex hỗ trợ · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `development` (gói E5 từ feature/e5-units, chờ người dùng kiểm tra/tự commit); 13/12/2026: lint/typecheck/build, 119 Playwright tests và browser→NestJS→PostgreSQL thật PASS; xem [nghiệm thu E5](../../07-testing/epic5.md) · **Branch gợi ý:** `feature/fe-s5.2-unit-status-location`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, S5.1-BE, A5, S7.2-BE.

**Blocker / owner / handoff:** Đã sửa F1/F3, batch Dispatch F2; nối API thật đã nghiệm thu local; chờ review/merge và bàn giao. Dialog gợi ý chỉ đọc; giao lệnh là E6.

**UI Status:** DONE · **Integration Status:** VERIFIED (local)

**BE handoff cần kiểm tra:** S5.2 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Nút bật/tắt ca trực, cập nhật tọa độ thủ công trên `/units`.
- [x] Nối status/location, xử lý UNIT_HAS_ACTIVE_DISPATCH và scope.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S5.3 — Gợi ý điều phối

**Owner tham chiếu:** FE1 (modal), FE2 (map) · **Assignee thực tế:** Người dùng / Codex hỗ trợ · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `development` (gói E5 từ feature/e5-units, chờ người dùng kiểm tra/tự commit); 13/12/2026: lint/typecheck/build, 119 Playwright tests và browser→NestJS→PostgreSQL thật PASS; xem [nghiệm thu E5](../../07-testing/epic5.md) · **Branch gợi ý:** `feature/fe-s5.3-unit-suggestions`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, S5.1-BE, A4; S2.3-BE (danh mục cập nhật thật).

**Blocker / owner / handoff:** Đã sửa F1/F3, batch Dispatch F2; nối API thật đã nghiệm thu local; chờ review/merge và bàn giao. Dialog gợi ý chỉ đọc; giao lệnh là E6.

**UI Status:** DONE · **Integration Status:** VERIFIED (local)

**BE handoff cần kiểm tra:** S5.3, S4.2 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] UI `DispatchDialog` dùng chung (`components/common/DispatchDialog.tsx`).
- [x] Nối `DispatchDialog` trên `/incidents/[id]` và `/map` với `GET /api/v1/units/suggestions?incidentId=...` (nhóm Phù hợp nhất / Đơn vị sẵn sàng khác).

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

---

## E6 — Dispatch & My Tasks

### S6.1 — Giao lệnh

**Owner tham chiếu:** FE1 · **Assignee thực tế:** — · **Status:** TODO

**Branch thực tế / PR / Evidence:** — · **Branch gợi ý:** `feature/fe-s6.1-dispatch-create`

**Development dependency:** A5 contract (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A4, A5, S5.1-BE, S7.2-BE.

**Blocker / owner / handoff:** — (chưa xác minh).

**UI Status:** PARTIAL — dùng DispatchDialog có sẵn · **Integration Status:** PENDING

**BE handoff cần kiểm tra:** S6.1, S5.3 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [ ] Nối `DispatchDialog` trên Incident detail/map với `POST /api/v1/dispatches`; kiểm tra lỗi UNIT_NOT_AVAILABLE, INCIDENT_NOT_DISPATCHABLE.

**Verification / integration (bổ sung):**

- [ ] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S6.2 — Thu hồi lệnh

**Owner tham chiếu:** FE1 · **Assignee thực tế:** — · **Status:** TODO

**Branch thực tế / PR / Evidence:** — · **Branch gợi ý:** `feature/fe-s6.2-dispatch-cancel`

**Development dependency:** A5 contract (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A5, S6.1-BE, S7.2-BE.

**Blocker / owner / handoff:** — (chưa xác minh).

**UI Status:** TODO · **Integration Status:** PENDING

**BE handoff cần kiểm tra:** S6.2 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [ ] Hỗ trợ `POST /api/v1/dispatches/:id/cancel` (thu hồi lệnh kèm `ReasonDialog`).
- [ ] Refetch Incident/Unit/Dispatch sau mutation.

**Verification / integration (bổ sung):**

- [ ] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S6.3 — My Tasks, chấp nhận/từ chối

**Owner tham chiếu:** FE2 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/fe-e6-my-tasks`; `route-guard.spec.ts` và `e6-e8-e9.spec.ts` kiểm tra landing, lọc, chi tiết và chấp nhận lệnh.

**Development dependency:** A5 contract (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A5, S6.1-BE, S7.2-BE; S8.1-BE (thông báo từ chối).

**Blocker / owner / handoff:** Chờ handoff S6.3 BE để xác minh cấu trúc list/detail, `allowedActions` và scope đơn vị trên API thật. Giao diện được kiểm thử bằng phản hồi mô phỏng trên `feature/fe-e6-my-tasks`.

**UI Status:** DONE · **Integration Status:** PENDING

**BE handoff cần kiểm tra:** S6.3 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Có landing `/my-tasks` cho `RESPONDER`.
- [x] Xây dựng danh sách nhiệm vụ trên `/my-tasks` và chi tiết `/my-tasks/[id]` (mobile-friendly).
- [ ] Nút CHẤP NHẬN, TỪ CHỐI (kèm ReasonDialog); nối list/accept/decline, kiểm tra scope và responsive.

**Verification / integration (bổ sung):**

- [ ] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S6.4 — Tiến độ & hoàn thành

**Owner tham chiếu:** FE2 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/fe-e6-my-tasks`; `e6-e8-e9.spec.ts` kiểm tra tiến độ và gửi ảnh minh chứng với API mô phỏng.

**Development dependency:** A5 contract (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A5, S6.1-BE, S6.3-BE, S3.1-BE, S7.2-BE.

**Blocker / owner / handoff:** — (chưa xác minh).

**UI Status:** DONE · **Integration Status:** PENDING

**BE handoff cần kiểm tra:** S6.4, S3.1 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Nút ĐANG DI CHUYỂN, ĐÃ ĐẾN HIỆN TRƯỜNG, HOÀN THÀNH (kèm `resultNote` + upload ≤ 5 ảnh). Kiểm thử Playwright với API mô phỏng trên `feature/fe-e6-my-tasks`. Chờ handoff S6.4 để nghiệm thu tích hợp.
- [ ] Nối en-route/on-scene/done; kiểm tra upload và refresh trạng thái thật.

**Verification / integration (bổ sung):**

- [ ] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

---

## E7 — Realtime & Map

### S7.3 — SocketProvider & đồng bộ

**Owner tham chiếu:** FE2 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `2b385d9`, `b0b5de1`; test event handlers, session lifecycle FE và Socket.IO E2E của BE. · **Branch gợi ý:** `feature/fe-s7.3-execution`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** S7.1-BE, S7.2-BE; S1.2-BE, S1.3-BE.

**Blocker / owner / handoff:** Còn nghiệm thu browser ↔ Socket.IO thật với các sự kiện nghiệp vụ từ S7.2.

**UI Status:** DONE — code provider/handler theo plan · **Integration Status:** IN_PROGRESS

**BE handoff cần kiểm tra:** S7.1, S7.2, S1.2, S1.3 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Tạo `src/lib/socket.ts` & `src/providers/SocketProvider.tsx` kết nối bằng access token, cập nhật trạng thái kết nối vào `ui.store.ts`.
- [x] Implement `src/lib/realtime/event-handlers.ts`: khử trùng lặp Set 50 `eventId`, debounce 300ms khi `invalidateQueries`, tự động refetch toàn bộ khi reconnect (`NFR-06`).
- [ ] Kiểm tra handshake, reconnect, dedupe/debounce, refetch và disconnect với BE thật; không coi code provider là nghiệm thu.

**Verification / integration (bổ sung):**

- [ ] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S7.4 — Leaflet Map

**Owner tham chiếu:** FE2 (map), FE1 (report) · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** — · **Branch gợi ý:** `feature/fe-s7.4-execution`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** S4.2-BE, S5.1-BE, S7.3, S7.2-BE.

**Blocker / owner / handoff:** — (chưa xác minh).

**UI Status:** DONE_FIXTURE · **Integration Status:** PENDING

**BE handoff cần kiểm tra:** S4.2, S5.1, S7.1, S7.2 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Bản đồ Leaflet `/map` (dynamic `ssr: false`, tâm TP.HCM `[10.7625, 106.6600]`, gom cụm marker, bộ lọc cục bộ).
- [ ] Nối `/map` với dữ liệu thật từ API (`incidents` mở + `units`) và tự cập nhật qua Socket.IO.
- [ ] Kiểm tra scope, marker/popup/link chi tiết; xác minh chọn vị trí/GPS trên report theo AC.

**Verification / integration (bổ sung):**

- [ ] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

---

## E8 — Notifications & SLA

### S8.2 — Thông báo cá nhân

**Owner tham chiếu:** FE2 (đề xuất) · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/fe-e6-my-tasks`; `e6-e8-e9.spec.ts` kiểm tra lọc, đánh dấu đã đọc và cập nhật chuông.

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1; S8.1-BE (notification thật).

**Blocker / owner / handoff:** — (chưa xác minh).

**UI Status:** PARTIAL — chuông và trang thông báo đã có · **Integration Status:** PENDING

**BE handoff cần kiểm tra:** S8.2, S8.1 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [ ] Chuông Header, unread-count và danh sách thả xuống.
- [x] Trang `/notifications`: Danh sách thông báo phân trang, đánh dấu đã đọc từng mục & đánh dấu tất cả đã đọc. Chuông hiển thị số chưa đọc và mở trang thông báo theo handoff.
- Kiểm thử Playwright trên `feature/fe-e6-my-tasks` dùng phản hồi mô phỏng. Cần xác nhận bộ lọc `isRead=false` và payload `{ count }` khi Backend bàn giao S8.2.
- [ ] Nối notifications API, kiểm tra scope own và refetch.

**Verification / integration (bổ sung):**

- [ ] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S8.3 — Cảnh báo SLA

**Owner tham chiếu:** FE2 (đề xuất) · **Assignee thực tế:** — · **Status:** TODO

**Branch thực tế / PR / Evidence:** — · **Branch gợi ý:** `feature/fe-s8.3-sla`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A3 nếu nghiệp vụ yêu cầu log, S8.1-BE, S7.2-BE; dữ liệu Alert/Incident thật.

**Blocker / owner / handoff:** — (chưa xác minh).

**UI Status:** TODO · **Integration Status:** PENDING

**BE handoff cần kiểm tra:** S8.3, S7.2 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [ ] Phát âm báo/banner đỏ khi nhận `sla.breached` hoặc cảnh báo `CRITICAL` theo plan gốc; xác nhận nguồn event với BE.
- [ ] Hiển thị badge/cảnh báo SLA trên danh sách và Dashboard.

**Verification / integration (bổ sung):**

- [ ] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

---

## E9 — Dashboard & Statistics

### S9.1 — Dashboard KPI

**Owner tham chiếu:** FE2 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** — · **Branch gợi ý:** `feature/fe-s9.1-statistics-overview`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, S3.2-BE, S4.2-BE, S5.1-BE; S8.3-BE (SLA thật).

**Blocker / owner / handoff:** — (chưa xác minh).

**UI Status:** DONE_FIXTURE · **Integration Status:** PENDING

**BE handoff cần kiểm tra:** S9.1, S8.3; S9.2 cho chart dashboard (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Giao diện `/dashboard` (và `/`) với KPI cards, bảng sự cố, phân bố khu vực (dữ liệu fixture).
- [ ] Nối `/dashboard` với `GET /api/v1/statistics/overview`, `sla-breached`, `incidents-by-type` sau khi Backend bàn giao S9.1/S9.2.
- [ ] Bỏ fixture, giữ layout; xác nhận dữ liệu theo role.

**Verification / integration (bổ sung):**

- [ ] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S9.2 — Statistics

**Owner tham chiếu:** FE2 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/fe-e6-my-tasks`; `e6-e8-e9.spec.ts` kiểm tra lọc khoảng thời gian và phân quyền chỉ số phản hồi.

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, S4.2-BE, S6.4-BE; S8.3-BE (SLA metrics).

**Blocker / owner / handoff:** — (chưa xác minh).

**UI Status:** DONE · **Integration Status:** PENDING

**BE handoff cần kiểm tra:** S9.2 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Tạo trang `/statistics`: Biểu đồ theo loại, theo thời gian (ngày/tuần/tháng) và khối thời gian phản hồi trung bình (`COMMANDER`, `ADMIN`).
- Kiểm thử Playwright trên `feature/fe-e6-my-tasks` dùng phản hồi mô phỏng. Cần xác nhận tham số `period` và schema phản hồi của charts/SLA khi bàn giao S9.1/S9.2.
- [ ] Nối API charts/response-times theo role; kiểm tra filter và dữ liệu rỗng.

**Verification / integration (bổ sung):**

- [ ] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

## 10. Cross-story verification & Integration Gates

- [ ] Hoàn thiện responsive mobile cho `REPORTER` & `RESPONDER` và chạy Playwright E2E tests (checklist gốc E9, không phải Story FE mới).
- [ ] G0: xác minh foundation trên develop, local setup.
- [ ] G1: register/login/refresh/logout/me, route/menu và 401/403 thật.
- [ ] G2: report/upload → Alert → Incident, timeline, scope và danh mục.
- [ ] G3: Golden Flow xuyên FE/BE, Map/Socket sync, privacy, error states.
- [ ] G4: toàn bộ P0 AC, regression, P1 đã thống nhất; không còn fixture trong luồng nghiệm thu.

### Open decisions / blockers cần xác nhận

- Quyền `/alerts/new` OPERATOR hay COMMANDER: đối chiếu SRS/API/RBAC; chưa sửa quy định nghiệp vụ.
- Endpoint đọc `/reports/*` và scope REPORTER chưa đủ rõ trong Master Plan; xác nhận contract.
- Xác minh PR #10, E0 đã merge, các script test trong package.json và API thật; không suy diễn trạng thái từ snapshot.
- Xác nhận owner Units/Notifications/SLA và cách phối hợp FE1/FE2; đối chiếu AGENTS.md về checklist vs DONE và người cập nhật tổng hợp.
- Xác nhận nguồn event cho cảnh báo CRITICAL/SLA, không tự thêm public socket event ngoài contract.

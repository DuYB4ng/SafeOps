# SafeOps — Frontend Execution Plan (Next.js App Router + TanStack Query + Socket.IO)

## S7.5-FE — Sửa Nền Đường phố & Dẫn đường Giao thông Thời gian thực trên `/map` và `/my-tasks/[id]` (24/12/2026)

Assignee: DuYB4ng (AI hỗ trợ). Status: IN_PROGRESS. UI Status: DONE. Integration Status: IN_PROGRESS. Branch: `feature/map-live-traffic-routing`. Commit/PR: —.
Scope: Cập nhật nguồn tile Đường phố ổn định (OpenStreetMap chính + tự động fallback Esri World Street Map kèm huy hiệu `Map chính` / `Map dự phòng`); bổ sung dịch vụ `src/services/routing.service.ts`, lớp phủ mật độ giao thông `Giao thông` (tải qua `apiClient.requestBlob` kèm Bearer JWT + `AbortController`), luồng xem/vẽ lộ trình `Unit → Incident` trên `/map`, và khối dẫn đường hiện trường trên `/my-tasks/[id]` cho `RESPONDER` (từ GPS thiết bị hoặc tọa độ đơn vị `GET /units/:unitId` + mở nhanh Google Maps).
Contract: [`docs/04-api/api-contract.md`](../../04-api/api-contract.md) mục Nền bản đồ ổn định & Dẫn đường giao thông thời gian thực (`§3.12`, `§4.8`, `§5`).
Development dependency: `/map` (`S7.4`), `/my-tasks/[id]` (`S6.3`–`S6.4`), `apiClient.requestBlob` (`S0.4`) đã sẵn sàng. Integration dependency: `S7.5-BE` (`/api/v1/routing/*`) và `TOMTOM_API_KEY` khi kiểm thử giao thông live.

- [x] Giữ OpenStreetMap làm nguồn Đường phố chính kèm tự động chuyển sang Esri World Street Map khi lỗi tải tile, hiển thị huy hiệu `Map chính · OpenStreetMap` / `Map dự phòng · Esri` (có nút `Thử map chính`); giữ nút chuyển sang nền Vệ tinh.
- [x] Tạo types & `routingApi` (`status`, `directions`, `trafficTileBlob`) tại `src/types/routing.ts` và `src/services/routing.service.ts` (không import chéo `features/*`).
- [x] Bổ sung nút bật/tắt lớp `Giao thông` trên `OperationalMapCanvas` (dùng custom `L.GridLayer` gọi `routingApi.trafficTileBlob`, tự hủy request và `URL.revokeObjectURL` khi kéo/tắt lớp) và vẽ `L.polyline` lộ trình theo màu mức độ kẹt xe (`CLEAR` / `MODERATE` / `HEAVY`) kèm nút xóa lộ trình.
- [x] Trên `MapIncidentSummary` / `OperatorMapScreen`: cho phép bấm xem lộ trình từ đơn vị đã được điều phối tới sự cố đang chọn, từ hộp thoại chi tiết đơn vị trên bản đồ, HOẶC chọn thử một đơn vị có tọa độ để xem quãng đường đường bộ, ETA thực tế và độ trễ kẹt xe; hiển thị lỗi/trạng thái chưa cấu hình rõ ràng kèm nút `Thử lại`, không fallback dữ liệu giả.
- [x] Bổ sung khối bản đồ & dẫn đường giao thông thời gian thực cho `RESPONDER` trên `/my-tasks/[id]` (`TaskRouteNavigation` + `TaskRouteMapClient`: tính đường từ GPS thiết bị hoặc tọa độ đơn vị `GET /units/:unitId`, bật/tắt lớp `Giao thông` / `Đường phố` / `Vệ tinh` kèm huy hiệu `Map chính`/`Map dự phòng`, hiển thị quãng đường + ETA + độ trễ kẹt xe + nút mở Google Maps, xử lý lỗi GPS/503/422 không fallback giả).
- [x] PASS `pnpm --dir SafeOps/frontend lint` (0 warning), `typecheck`, `build` và toàn bộ Playwright liên quan (**21/21 PASS** trong `e6-e8-e9.spec.ts` + `operator-map.spec.ts`, cộng **16/16 PASS** `dashboard.spec.ts` + `map-realtime.spec.ts` + `incident-responder-evidence.spec.ts`) trên Next production `3100` ngày 24/12/2026, bao gồm responsive `320px`/`390px`/`1440px`.
- [ ] Nghiệm thu live với Backend Docker + `TOMTOM_API_KEY` thật và review/merge PR.

## S1.2/S1.4/S3.2-FE — Nhắc bổ sung số điện thoại (29/12/2026)

**29/12/2026 · Codex · feature/google-oauth · IN_PROGRESS** Hộp thoại sau đăng nhập Google từng mất 10 chữ số khi giá trị trình duyệt chưa đồng bộ với React. Đã tái hiện trên build cũ với SDK và hồ sơ giả lập. Sau sửa, build và Playwright PASS 45/45, gồm giữ số và focus, Backspace, nhập lại từ bàn phím số và bật nút lưu. Chưa xác minh bộ gõ thật của người dùng, chưa commit/PR.

**29/12/2026 · Codex · feature/google-oauth · IN_PROGRESS** Sửa lỗi ô chỉnh sửa hiển thị rỗng với số cũ dài hơn 10 chữ số. Giữ số khi gõ thêm, cho xóa từng chữ số và nhập lại. Tái hiện lỗi với hồ sơ giả lập 13 chữ số trước sửa. Sau sửa build PASS, Playwright 45/45 PASS (reporter-profile, reports, auth, google-auth, admin-e2-schemas). Chưa commit/PR.

**29/12/2026 · Codex · feature/google-oauth · IN_PROGRESS** Dùng chung PhoneInput cho các ô SĐT gồm cả bản xem thử điều phối. Chặn gõ/dán quá 10 số, giữ giá trị cũ và hiện lỗi tại ô. Build và 57/57 Playwright PASS (thêm operator-workspace và kiểm thử gõ, chọn thay thế, dán tại /profile#personal-info). Hồ sơ dùng API mô phỏng. Chưa commit/PR.

**29/12/2026 · Codex · feature/google-oauth · IN_PROGRESS** Giới hạn số điện thoại tài khoản đúng 10 chữ số ở đăng ký, hồ sơ, nhắc bổ sung và quản trị. Build PASS, Playwright PASS 43/43 (auth, google-auth, reports, reporter-profile, admin-e2-schemas). Integration PENDING, chưa commit/PR.

Codex hỗ trợ trên `feature/google-oauth`. IN_PROGRESS, UI DONE_FIXTURE, Integration PENDING. Chưa commit/PR. REPORTER thiếu số được nhắc sau đăng nhập Google hoặc mật khẩu, chọn Để sau được giữ khi tải lại. /new cho phép bổ sung tại chỗ hoặc gửi ngay. /profile hiển thị trạng thái thiếu số. Dùng PATCH /auth/me hiện có.

PASS local Windows với pnpm frontend lint, typecheck, build và 40/40 Playwright (google-auth, auth-session, reporter-profile, reports, auth-profile-client), gồm kiểm tra giữ bản nháp trên mobile. API hồ sơ trong test được mô phỏng. Backend health connected, /new HTTP 200. Còn xác nhận lưu và đọc lại số với tài khoản Reporter thật, review và merge.

## S3.2-FE follow-up — Chỉnh sửa hồ sơ Reporter (23/12/2026)

Assignee: Người dùng / Codex hỗ trợ. Status: IN_PROGRESS. Branch: `feature/password-management`. Commit/PR: —. Scope: nút Chỉnh sửa thông tin trong profile, chỉ sửa họ tên/SĐT, Lưu/Hủy, lỗi/pending/thành công và đồng bộ phiên/header; email readonly, giữ form mật khẩu. API: PATCH auth/me theo extension đã được người dùng duyệt; bổ sung BE cùng phạm vi vì checkout chỉ có API admin-update. Foundation profile/Auth/Query/proxy đã kiểm tra; dependency endpoint BE/PostgreSQL thật đã nghiệm thu local. UI Status: DONE; Integration Status: VERIFIED local cho riêng follow-up này. Giữ nguyên metadata/Epic khác và thay đổi chưa commit; evidence bên dưới, chưa đủ review/merge/DoD.

- [x] Nút Chỉnh sửa thông tin, Lưu/Hủy; chỉ mở họ tên/SĐT, email readonly có giải thích. Validation/pending/chống submit lặp, giữ input khi lỗi/thử lại, xóa SĐT bằng null, Hủy khôi phục dữ liệu. Dùng TanStack mutation/query và AuthService đồng bộ tên header/menu từ response thật, không fixture fallback.
- [x] Proxy hỗ trợ PATCH me, kiểm Origin và allowlist request/response; giữ cookie/phiên khi sửa liên hệ. Password card riêng giữ nguyên.
- [x] PASS lint/typecheck/build và 55/55 Playwright profile/proxy/auth-client/auth-proxy/account-menu/password-proxy/socket-session trên Chromium/Next production 3100, API giả lập; không skip/retry. Lượt log qua PowerShell trả exit 1 do stderr warning, chạy lại lệnh trực tiếp với explicit LASTEXITCODE đạt exit 0 / 55 PASS. [Log lượt đầu](../../../output/password-management/profile-frontend-tests.log) ignored.
- [x] `E2E_PROFILE_PASSWORD_LIVE=1 pnpm.cmd test --config=playwright.live.config.ts profile-password.spec.ts --output=../output/password-management/profile-live-results`: 1/1 PASS, exit 0, 0 skip (5.7s), browser/HTTP/JWT/Socket/PostgreSQL thật, Next localhost:3000 và Docker backend localhost:3001. Tạo Reporter riêng sau xác minh DB development local safeops_db; sửa tên/SĐT, header, reload/GET còn dữ liệu, email không sửa, xóa SĐT và đổi mật khẩu/thu hồi phiên đạt; cleanup chỉ tài khoản test theo ID+email+tên+role. Không phụ thuộc SMTP.
- [ ] Commit/review/merge và nghiệm thu trên nhánh tích hợp. Integration Status của riêng follow-up hồ sơ: VERIFIED local; không nâng Story/Epic DONE hoặc trạng thái các phần khác.

**Rà soát ảnh mobile:** viewport 320px ban đầu tiêu đề bị ép hẹp cạnh nút; đưa nút xuống một hàng riêng dưới tiêu đề ở mobile. Sau điều chỉnh: lint/build PASS (build kiểm TypeScript); `pnpm.cmd test test/reporter-profile.spec.ts` 12/12 PASS, exit 0 (17.4s), 0 skip/retry. Đã xem screenshot 320px và kiểm desktop/390px/320px, tiêu đề/nút không ép hẹp hoặc tràn ngang; screenshot ignored tại `frontend/test-results/profile-{1280,390,320}.png`.

## S1.6-FE / S2.4-FE — Mở rộng mật khẩu (22/12/2026)

**Gỡ lỗi pre-commit 23/12/2026:** người dùng báo Husky/lint-staged chặn commit do import ROLE_DEFAULT_ROUTE không dùng sau khi bỏ khối tiếp tục phiên trong AuthForm. Đã bỏ đúng import thừa, giữ các thay đổi staged hiện có và hook strict. PASS `pnpm.cmd lint` tại repository root (exit 0), `git diff --check`; không chạy lại test/build vì chỉ xóa import không dùng. Không tự commit/push; cần stage lại AuthForm và ghi chú này trước khi người dùng commit. Cảnh báo lint AuthForm ghi trong các follow-up trước đã được giải quyết.

**Follow-up hiện/ẩn mật khẩu 23/12/2026 — đã kiểm thử local:** người dùng yêu cầu nút mắt ở cả PasswordForm `/change-password` và ReporterPasswordCard `/profile`. Dùng PasswordInput chung, mỗi ô bật/tắt độc lập, mặc định che, có accessible label/pressed và type=button để không submit; disabled khi form pending. Ref/autocomplete/validation/payload/luồng Sonner và redirect giữ nguyên. PasswordForm reset dùng chung các ô nên nhận cùng khả năng hiện/ẩn. Branch `feature/password-management`, assignee Người dùng / Codex hỗ trợ, IN_PROGRESS, chưa commit/PR. PASS ESLint sáu file liên quan, `pnpm.cmd typecheck`, `pnpm.cmd build`; `pnpm.cmd test test/password.spec.ts test/reporter-profile.spec.ts` 18/18 PASS, exit 0 (21.1s), không skip/retry. Kiểm hiện/ẩn ba ô, giữ giá trị, bấm mắt không submit, bàn phím Space, disabled khi pending và luồng đổi mật khẩu/Sonner/redirect; desktop/390px/320px không tràn, đã xem screenshot 320px. Lượt đầu 7 test FAIL vì getByLabel khớp cả nút mắt mới; sửa selector exact cho input trong regression và live test, rồi chạy lại đạt toàn bộ. Browser/API fixtures; NOT RUN nghiệm thu lại backend/DB thật vì chỉ đổi UI. Lint toàn dự án chưa chạy lại do cảnh báo AuthForm ngoài scope đã ghi ở follow-up trước. Giữ nguyên status/DoD Story/Epic.

**Follow-up đổi mật khẩu 23/12/2026 — đã kiểm thử local:** người dùng yêu cầu `/change-password` thành công thì hiện Sonner và tự `router.replace('/login')`, bỏ bước bấm Về đăng nhập. Scope PasswordForm và hồi quy password; branch `feature/password-management`, assignee Người dùng / Codex hỗ trợ, chưa commit/PR. API/session invalidation giữ nguyên; lỗi không redirect, xóa trường mật khẩu theo luồng hiện có. PASS `pnpm.cmd typecheck`, `pnpm.cmd build`, ESLint riêng PasswordForm/password.spec; `pnpm.cmd test test/password.spec.ts test/reporter-profile.spec.ts` 18/18 PASS, exit 0 (20.2s), 0 skip/retry, Chromium/Next production 3100 với HTTP fixtures; kiểm toast Sonner success còn hiển thị trên login, không có link Về đăng nhập, lỗi vẫn ở form. `pnpm.cmd lint` toàn frontend FAIL do warning có sẵn ngoài phạm vi: AuthForm.tsx:30 import ROLE_DEFAULT_ROUTE chưa dùng (max-warnings=0); giữ nguyên thay đổi của người dùng tại file đó. NOT RUN: nghiệm thu API/PostgreSQL thật riêng cho follow-up điều hướng này (không thay backend/service). Giữ IN_PROGRESS, không nâng Story/Epic DONE.

**Yêu cầu UI tiếp theo — đã triển khai và kiểm thử local, chờ review/merge:** bỏ Truy cập nhanh khỏi `/profile`, giữ form đổi mật khẩu/API thật. S3.2/S7.4 follow-up: bỏ preset UTH khỏi form báo cáo mới/bản đồ cư dân/các fallback, vị trí sự cố ban đầu chưa chọn, xác nhận lại nháp legacy. TP.HCM chỉ là khung nhìn ban đầu; gửi report bị chặn khi chưa chọn ghim/GPS. Xóa vị trí hủy lookup/GPS cũ và gỡ marker; bản đồ khu vực dùng nút Đặt lại bản đồ, không còn nút về UTH. Yêu cầu mới này thay thế các ghi chú lịch sử về mặc định UTH và Truy cập nhanh bên dưới. Giữ branch `feature/password-management` và thay đổi chưa commit, không đổi trạng thái Epic.

**Evidence lượt bỏ preset:** PASS `pnpm.cmd lint`, `pnpm.cmd typecheck`, `pnpm.cmd build`; `pnpm.cmd test test/reports.spec.ts test/reporter-area-map.spec.ts test/reporter-profile.spec.ts test/reporter-layout.spec.ts test/manual-alert.spec.ts test/incidents-e4.spec.ts` — 41/41 PASS (1.2 phút), không skip/retry. Kiểm validation chưa chọn vị trí, upload → POST theo tọa độ người chọn, GPS/địa chỉ/lỗi provider, nháp mới/legacy UTH, bỏ Truy cập nhanh nhưng giữ đổi mật khẩu, clearing pin/late lookup, responsive và consumer dùng chung LocationPicker. Browser/API/geocoder dùng fixtures; không nghiệm thu lại PostgreSQL/R2/GPS vật lý hoặc live password trong lượt này vì không đổi backend. Rà soát src/public không còn campus constant/tọa độ UTH hoặc preset UTH; chỉ giữ mã `uth` trong parser để vô hiệu preset của nháp cũ. Không thay dữ liệu báo cáo đã gửi. Chưa commit/PR/review/merge.

**Follow-up trang cá nhân — 22/12/2026:** đã đặt form Đổi mật khẩu dưới Truy cập nhanh trong `/profile`; phạm vi ReporterProfile/ReporterPasswordCard, gọi passwordApi.change hiện có qua proxy, không đổi backend/payload. Branch giữ `feature/password-management`, bảo toàn thay đổi chưa commit trước đó. PASS lint/typecheck/build; 19/19 hồi quy `reporter-profile`, `password`, `reporter-account-menu` trên Chromium/Next production, gồm validation, pending/chống submit lặp, 422, xóa trường nhạy cảm và redirect đăng nhập. Test layout chờ form tải xong trước khi đo/chụp ở 1280/390/320px.

**Nghiệm thu API thật riêng cho form profile: VERIFIED local**, không nâng trạng thái toàn S1.6/S2.4 hoặc các Epic. Lệnh `$env:E2E_PROFILE_PASSWORD_LIVE='1'; pnpm.cmd test --config=playwright.live.config.ts profile-password.spec.ts`: 1/1 PASS, 0 skip, backend Docker/PostgreSQL 16 thật, Next dev localhost:3000. Không mock API hoặc Socket. Test xác minh DB development/local safeops_db trước khi tạo Reporter riêng; sai mật khẩu 422, đúng 200, xóa cookie/đăng nhập lại, access/refresh cũ 401, mật khẩu cũ 401/mới 200. Cleanup chỉ soft-delete/vô hiệu hóa đúng tài khoản vừa tạo theo ID+email+tên+role và thu hồi token của nó, không đổi mật khẩu tài khoản người dùng. Chưa commit/review/merge; SMTP thật và các phần khác vẫn theo giới hạn bên dưới.

Assignee: Người dùng / Codex hỗ trợ. Status: IN_PROGRESS. UI Status: DONE_FIXTURE. Integration Status: IN_PROGRESS. Branch: `feature/password-management`. PR/commit: —.
Scope: quên/khôi phục/đổi mật khẩu và Admin reset; API theo phần Mở rộng mật khẩu của API Contract. SMTP thật chưa có dịch vụ, chuẩn bị cấu hình theo yêu cầu người dùng.

- [x] UI nối đủ endpoint, loading/error/success; browser test dùng HTTP fixtures, không lưu token/password vào storage. Link quên ở login, đổi ở menu của mọi role, Admin reset ở bảng users.
- [x] UI thu hồi phiên/đăng nhập lại và Admin reauthentication; proxy kiểm Origin/allowlist và xóa cookie, callback PASSWORD_CHANGED không báo lỗi logout giả. Backend RBAC/JWT/Socket được kiểm thật trong bộ BE; chưa coi browser fixture là nghiệm thu liên thông.
- [x] `pnpm.cmd lint`, `pnpm.cmd typecheck`, `pnpm.cmd build` PASS; regression Auth/password/proxy/Socket/account menu 57/57, 0 skip/retry/flaky ngày 22/12/2026.
- [ ] Nghiệm thu frontend với backend và SMTP thật, review/merge và handoff.

Evidence: `pnpm.cmd test test/password.spec.ts test/password-proxy.spec.ts test/auth.spec.ts test/auth-proxy.spec.ts test/socket-session.spec.ts test/auth-session.spec.ts test/auth-client.spec.ts test/reporter-account-menu.spec.ts --reporter=json`; [report local](../../../output/password-management/frontend-tests.json) là artifact ignored, chưa thuộc Git/CI. Lượt đầu sửa selector lỗi để tránh Next route announcer và sửa product xử lý hashchange khi mở link reset mới trong tab đang ở trang reset; giữ assertion kiểm token không nằm trong URL/storage và chỉ gửi POST. Không claim đã gửi SMTP thật hoặc nghiệm thu chung G0–G4; chưa commit/PR/merge.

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
| S7.5     | S7.5, S4.2, S5.1                                   | FE2 (map)                |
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

## Nghiệm thu E2E — 22/12/2026

**Phạm vi được giao:** chạy nghiệm thu toàn frontend với backend thật và tick checklist có bằng chứng. Branch `feat/fe-ui`, HEAD `66a22b7`; có thay đổi UI chưa commit của người dùng, được giữ nguyên. Assignee nghiệm thu: Codex hỗ trợ người dùng; không đổi owner triển khai. Phần dưới và ghi chú ngày 22/12 ở từng Story là kết quả hiện tại; các đoạn ngày cũ giữ làm lịch sử. Bảng Epic là tổng hợp sau merge, chưa cập nhật DONE.

**Môi trường:** Windows/Chromium, Next production `http://localhost:3000`, Nest Docker `http://localhost:3001/api/v1`, PostgreSQL 16, upload R2 thật. Browser nghiệp vụ dùng tài khoản/bản ghi riêng có tiền tố `LIVEAC-`. Test backend E2E dùng PostgreSQL 16 trong container tạm riêng, không trỏ vào database phát triển hiện hữu. Không sửa contract/schema/permission, không seed/reset DB đang dùng, không thay đồng hồ/TTL và không bỏ guard.

| Lớp kiểm tra                   | Kết quả cuối                     | Evidence / lệnh                                                                                                                                                                                                                                                                                                           |
| ------------------------------ | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FE lint, typecheck, build      | PASS                             | `corepack pnpm --dir frontend lint`, `typecheck`, `build`; build production thành công                                                                                                                                                                                                                                    |
| BE lint, build, unit           | PASS; 86/86 test, 16 suites      | Chạy `corepack pnpm lint`, `build`, `test --runInBand` trong thư mục backend                                                                                                                                                                                                                                              |
| Toàn bộ BE E2E                 | PASS 214/214, 15 suites          | `node backend/scripts/test-e4-isolated.mjs`, shim pnpm qua corepack; [log](../../../output/live-acceptance/backend-e2e.log). Container tạm đã dọn                                                                                                                                                                         |
| Toàn bộ FE regression          | PASS 218/218, 0 skip/retry/flaky | `corepack pnpm --dir frontend test --config ../output/live-acceptance/regression.config.cjs`; [report](../../../output/live-acceptance/regression-report.json). Suite có Auth/API/Socket fixture theo từng test; không tính là 218 ca backend live                                                                        |
| Browser nghiệp vụ backend thật | PASS 14/14, 0 skip/retry/flaky   | `node output/live-acceptance/run-business.cjs`; [report](../../../output/live-acceptance/business-report.json), [37 bước PASS](../../../output/live-acceptance/business-steps.json), [manifest](../../../output/live-acceptance/business-manifest.passed.json). Có thao tác UI và đối chiếu API; phân biệt tại từng Story |
| Browser bổ sung backend thật   | PASS 4/4, 0 skip/retry/flaky     | `node output/live-acceptance/run-supplemental.cjs`; [report](../../../output/live-acceptance/supplemental-report.json): khóa phiên browser, map/link, cancel UI, SLA event/âm báo                                                                                                                                         |
| Browser auth backend thật      | **2/3 PASS, 1 FAIL**, không skip | `node output/live-acceptance/run-auth.cjs`; [report](../../../output/live-acceptance/auth-report.json). Natural JWT expiry không quan sát được frame `session.expired` sau exp + 45 giây; chưa kết luận lỗi sản phẩm hay observer/transport                                                                               |

**Cách tick:** tick đầu việc kỹ thuật đã đạt bằng chứng tương ứng; happy path chạy live, error paths còn có FE regression/backend E2E, được ghi rõ thay vì gọi mọi ca là live. Giữ chưa tick review/merge/handoff đầy đủ, G0–G4 và phần session.expired chưa đạt. Không coi bộ 14 ca là bao phủ mọi tổ hợp P0/error paths của 31 Story. UI/Integration metadata cũ không được dùng để suy diễn DONE.

**Thay đổi checklist:** thêm 56 tick, mở lại 1 mục JWT; ghi chú nghiệm thu tại đủ 31 Story. [Chi tiết từng mục](../../../output/live-acceptance/checklist-changes.json). Giữ nguyên owner triển khai và bảng tổng hợp Epic; riêng S3.1 cập nhật TODO → IN_PROGRESS vì upload thật đã có bằng chứng.

**Các giới hạn còn mở:** S1.3/S7.3 cần tái nghiệm thu natural JWT expiry; S8.3 cần nghe/âm lượng trên thiết bị vật lý. Các thao tác live đang kiểm bằng API thay vì bấm UI được ghi ở S2.3, S3.3, S4.1, S4.3, S4.4 và đường map S5.3/S6.1. Chưa nghiệm thu mọi lỗi mạng R2/Photon/OSM thực, GPS vật lý, mọi tổ hợp phân trang/lọc, CI/GitHub/review/merge hoặc môi trường dùng chung. REPORTER community incidents cần scope/contract duyệt, không mở quyền vận hành để lấp chỗ trống.

**An toàn dữ liệu:** cleanup chỉ vô hiệu hóa tài khoản/loại thử, đưa lực lượng thử về OFFLINE và cancel/dismiss bản ghi thử còn mở qua API thật sau khi kiểm đúng ID/tiền tố; giữ hàng dữ liệu, ảnh và audit logs, không hard delete. Các lần đầu lỗi selector/payload/observer của harness được giữ trong report `*.initial.json`, sửa rồi chạy lại toàn bộ bộ liên quan. Ca âm báo hồi quy được sửa chờ đồng hồ AudioContext thay vì sleep 1,1 giây; không bỏ assertion hoặc thay product code. File output là artifact local, chưa được review/merge cùng code.

---

## E0 — Foundation

### S0.4 — Nền móng UI & API Client

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS lint/typecheck/build và hồi quy 218/218; nền tảng hoạt động trên Next production 3000 + Nest 3001. Chưa xác minh đồng bộ remote develop/CI, không tick G0. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Follow-up nút quay lại toàn FE — 21/12/2026, `feat/fe-ui`, Codex:** Người dùng giao làm nổi bật và dễ thao tác các nút quay lại. Bổ sung style dùng chung `.safeops-back-control` tại `globals.css`: nền/viền theo token primary, chữ 14px/600, vùng bấm tối thiểu 44px, icon 18px, hover và outline focus bàn phím 3px; cho phép xuống dòng. Áp dụng cho breadcrumb và link quay lại Reporter (S3.2, tạo báo cáo, bản đồ, tài khoản, preview), danh sách sự cố (S4.2), nhiệm vụ (S6.3), ErrorState, quay lại báo cáo từ ảnh phóng to và nút quay lại trong preview Operator. Breadcrumb Reporter tăng cỡ chữ và khoảng cách với nội dung. Giữ nguyên href, điều hướng, API và nghiệp vụ; không đổi trạng thái Story hoặc DoD.

**Evidence UI nút quay lại:** PASS lint/typecheck/build và `git diff --check`. Đăng nhập seed REPORTER bình thường trên Next production `localhost:3000`, đọc API Docker thật; 24 tổ hợp detail/create/map/profile × light/dark × 1440/390/320px đều đạt: vùng bấm ≥44px, chữ ≥14px, focus outline ≥3px, không tràn ngang, Enter trên nút detail về đúng danh sách. [`live-report.json`](../../../output/back-navigation/live-report.json), ảnh `report-{light,dark}-{1440,390,320}.png` cùng thư mục. PASS 58/58 Playwright hiện có bằng `corepack pnpm --dir frontend exec playwright test --config ../output/back-navigation/tests.config.cjs reports.spec.ts reporter-profile.spec.ts reporter-area-map.spec.ts reporter-notifications.spec.ts incidents-e4.spec.ts e6-e8-e9.spec.ts operator-workspace.spec.ts alert-queue.spec.ts` (Auth/API/tile giả lập), [`test-report.json`](../../../output/back-navigation/test-report.json). Chưa commit/PR/merge.

**Follow-up GitHub Dark — 21/12/2026:** Người dùng giao đổi nền tối toàn hệ thống theo GitHub; Codex thực hiện trên `feat/fe-ui`, chưa commit/PR. Bảng màu chung: canvas `#0d1117`, surface `#151b23`, secondary `#212830`, inset `#010409`, border `#3d444d`, chữ `#f0f6fc`/`#9198a1`. CSS Auth/Dashboard/sidebar/Reporter/Operator/map dùng alias dark với fallback giữ nguyên giá trị light cũ; các màu cảnh báo và banner nghiệp vụ vẫn giữ ý nghĩa. PASS frontend lint/typecheck/build, 46/46 Playwright liên quan (1.4 phút, không skip/retry). Kiểm tra browser/API thật trên 14 route của Reporter/Operator/Admin/Responder ở 1440/390px: nền/surface đúng token, không thấy page error/tràn ngang hoặc mảng panel trắng lớn; thêm kiểm tra Auth dark và nền login light cũ. Đã xem ảnh Reporter desktop và login dark. Evidence local: [`output/github-dark/report.json`](../../../output/github-dark/report.json), [`tests-report.json`](../../../output/github-dark/tests-report.json). Chỉ xác nhận phạm vi màu/giao diện; không thay đổi trạng thái Story/Epic/DoD hoặc logic nghiệp vụ.

**Follow-up Sonner — 15/12/2026:** Người dùng yêu cầu cải thiện màu sắc thông báo; phạm vi Toaster dùng chung, CSS và nút minh họa `/components`, nhánh `fix/fe-operator-ui`, chưa commit/PR. Bật `richColors`, đồng bộ theme sáng/tối, icon, typography, viền màu, khoảng cách và nút đóng; giữ các lời gọi toast nghiệp vụ hiện có. PASS: `corepack pnpm --dir frontend lint`, `typecheck`, `build`; Chromium kiểm tra 4 loại success/info/warning/error có màu nền riêng trên cả light/dark, đóng được và không tràn viewport 390px. 8/8 ca `components.spec.ts` đạt từng ca nhưng Playwright chưa thoát ở teardown trên Windows; không ghi toàn lệnh test PASS. Screenshot tại `output/sonner-*.png` (local). Chưa nghiệm thu lại API/Socket thật; không thay đổi trạng thái Story/G0 hoặc evidence cũ.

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
- [x] Route groups `(auth)` (`/login`, `/register`), `(dashboard)` và `/components`. Route Reporter thực tế là `/`, `/new`, `/[id]`, `/area-map`, `/profile`; checkout không có `/reports/*`.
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

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS đăng ký REPORTER qua form thật (201), trùng email 409; validation phía FE có hồi quy. Tài khoản nghiệm thu được vô hiệu hóa sau chạy. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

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

**Follow-up Google Sign-In — 28/12/2026, Codex, branch `development`, IN_PROGRESS:** thay nút SSO thông báo bằng nút Google Identity Services thật; proxy GET nonce/POST credential, HttpOnly refresh cookie, tái sử dụng auth session và điều hướng theo role. Hiển thị pending/error/retry và xử lý email trùng không tự liên kết; kiểm thử SDK giả lập tách khỏi production. PASS `pnpm --filter @safeops/frontend lint`, `typecheck`, `build`; `test google-auth.spec.ts auth.spec.ts auth-client.spec.ts auth-proxy.spec.ts auth-session.spec.ts` (41/41): proxy nonce/Origin/HttpOnly, Google signup→Reporter home→reload, collision, phiên/password login/logout và mobile. Cập nhật test phiên cũ sang menu tài khoản hiện có; không thêm UI phiên minh họa. Hai file env local đã có Client ID khớp, migration local BE đã áp dụng; không ghi secrets vào evidence. UI Status PARTIAL / Integration Status PENDING vì chưa người dùng chọn tài khoản Google thật; chưa commit/PR/merge, không đổi trạng thái nghiệm thu Story gốc. Next: chạy BE/FE dev, dùng `http://localhost:3000/login` và Gmail/Workspace chưa có tài khoản SafeOps, xác nhận tạo REPORTER và reload/logout.

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS đăng nhập trình duyệt đủ năm role, /me và điều hướng theo phiên thật; refresh/reload và HttpOnly cookie được kiểm trong auth live. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Follow-up bỏ UI mẫu REPORTER — 21/12/2026, `feat/fe-ui`, Codex:** Người dùng yêu cầu bỏ hotline mẫu và toàn bộ giao diện mẫu/minh họa của REPORTER. Gỡ khung/danh bạ `1900 113 114`, nút gọi trong sidebar và liên hệ BQL chưa cấu hình ở form. Hồ sơ chỉ đọc thông tin thật từ `/auth/me`; bỏ thống kê fixture, địa chỉ cư dân/switch thông báo/lưu local, avatar và đổi mật khẩu chưa hỗ trợ. Menu bỏ các liên kết tới mục mẫu và lựa chọn ngôn ngữ chưa có; Thông báo mở inbox thật, theme/logout/help vẫn hoạt động. Bỏ nội dung hướng dẫn cũ nói báo cáo chưa được gửi SOC. Không đổi API, dữ liệu tài khoản hoặc số điện thoại cá nhân thật; chưa commit/PR/merge hoặc nâng Story DONE. Evidence kiểm chứng chung tại follow-up S3.2 bên dưới.

**Follow-up 21/12/2026 — `feat/fe-ui`, Codex:** Lời chào/header Reporter lấy `user.fullName`, bỏ tên và số thông báo cố định; notifications dùng API như S8.2. Nền tảng Story DONE không chứng nhận follow-up chưa commit/review/merge. Evidence chung: mục “Sửa 6 mục ưu tiên — 21/12/2026” bên dưới.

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

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** Auth live 2/3 PASS: refresh rotation, replay 401, logout xóa cookie/ngắt Socket/thu hồi token, refresh bị thu hồi không khôi phục phiên. FAIL ca chờ JWT tự hết hạn khoảng 15 phút: không quan sát được frame session.expired trong thời hạn exp + 45 giây. Chưa kết luận lỗi sản phẩm hay quan sát transport; cần FE auth/BE Gateway kiểm tra trước khi nghiệm thu lại. Kết quả mới này thay thế kết luận VERIFIED local ngày 18/12 cho checkout hiện tại. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Owner tham chiếu:** FE1 · **Assignee thực tế:** — · **Status:** IN_PROGRESS (follow-up S1.3 ngày 18/12; nền tảng đã MERGED)

**Branch thực tế / PR / Evidence:** Follow-up `feat/fe-e1`, Codex thực hiện theo yêu cầu người dùng, chưa commit/PR. Evidence nền tảng: PR #16; refresh rotation và logout HTTP trong lượt 37/37 với backend `0fc66c4`; Socket lifecycle có test riêng. · **Branch gợi ý:** `feature/fe-s1.3-refresh-logout`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** S1.2-BE, A1; S7.1-BE cho socket logout FE.

**Blocker / owner / handoff:** FE auth/BE Gateway cần kiểm ca natural JWT expiry FAIL; rotation/logout/revoked refresh PASS. Kết luận VERIFIED local cũ chưa được tái xác nhận trên checkout hiện tại.

**UI Status:** N/A · **Integration Status:** IN_PROGRESS — cần xác minh lại natural JWT expiry trên môi trường hiện tại.

**BE handoff cần kiểm tra:** S1.3, S7.1 (socket logout test) (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Nối `POST /api/v1/auth/logout` (xóa phiên + ngắt Socket).
- [x] Kiểm tra phía client: refresh/401, phục hồi phiên sau reload, logout, hết hạn/ngắt Socket với fetch/socket giả lập; `auth-client`, `auth-session`, `socket-session` PASS ngày 14/12/2026.
- [ ] Nghiệm thu lại refresh rotation/401, JWT hết hạn tự nhiên và ngắt Socket trên checkout hiện tại: rotation/logout PASS, ca session.expired FAIL ngày 22/12/2026; xem evidence mới.
- [x] Follow-up 18/12: ReporterShell dùng trạng thái thật từ SocketProvider/Zustand; bỏ `reconnecting` cố định và Toast báo chưa cấu hình. Nút thử kết nối lại dùng `useSocket().reconnect()`; banner ẩn khi đã kết nối.
- [x] Follow-up 18/12: ngắt transport ngay khi AuthSession bị xóa, không chờ React render hoặc HTTP logout hoàn tất. Hủy listener/timer/reconnect của phiên đã kết thúc; refresh tạm lỗi mạng/429/5xx thử lại với backoff 1–10 giây, không coi là token bị thu hồi. Refresh bị từ chối hoặc `session.invalidated` kết thúc phiên.
- Evidence follow-up: frontend lint/typecheck PASS; production build `corepack pnpm build --webpack` PASS trên bản sao cô lập, giữ nguyên `.next`/dev server người dùng. 52/52 test liên quan Auth/Socket/account menu PASS, 30.0s, Chromium/Next production 3108. API/Auth/Socket giả lập theo từng ca, trình duyệt chặn DNS localhost để token giả không chạm backend thật; không thay assertions test cũ. Không chạy lại toàn bộ suite ngoài scope có lỗi selector/mock đã ghi ở audit.
- Live follow-up: `frontend/playwright.live.config.ts` + `frontend/test-live/auth-socket.spec.ts`; chạy `corepack pnpm test --config=playwright.live.config.ts` trong frontend, nhận `E2E_AUTH_EMAIL`, `E2E_AUTH_PASSWORD` từ môi trường cho REPORTER local; `E2E_WAIT_FOR_EXPIRY=1` bật ca chờ TTL. Không lưu credential trong test, không trace/video/screenshot mạng Auth. **3 ca live PASS** (chạy riêng theo ca): rotation/logout (4.4s), refresh bị thu hồi (2.5s), JWT hết hạn tự nhiên (15.0 phút). Cookie HttpOnly thay sau reload, replay refresh cũ 401, logout proxy 204, transport đóng, token refresh sau rotation bị revoke 401; thu hồi refresh thật từ backend rồi reload nhận 401/xóa cookie/về login. Với JWT hết hạn: backend phát `session.expired`, đúng một refresh thành công sau sự kiện, Socket kết nối lại, giữ phiên trên `/`, cuối ca logout thật. Giữ nguyên TTL/backend/Docker/frontend, không chỉnh clock hay dữ liệu nghiệp vụ.
- Giới hạn lượt đầu: ca chờ JWT đã nhận sự kiện thật và snapshot đã kết nối lại, nhưng FAIL vì đếm 2 refresh trong cả khoảng có dev reload khi đang sửa code. Đã đổi phép đo thành số refresh sau sự kiện hết hạn và chạy lại đủ TTL khi code ổn định; ca mới PASS 15.1 phút cả runner. Không coi lượt FAIL đầu là PASS hoặc khẳng định mọi lần refresh trong lượt đó là do hết hạn. Hồi quy 52 ca mô phỏng và ba ca live trên không thay thế CI/review/merge hay chứng nhận toàn bộ G1.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập, browser và backend thật theo evidence S1.3 ngày 18/12.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` (52 ca liên quan + 3 ca live), `pnpm build --webpack`; xem môi trường và giới hạn ở evidence follow-up.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S1.5 — RouteGuard & Navigation

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS mở trang thật theo năm role và RBAC HTTP 403; menu/redirect/403/404/responsive có hồi quy. Không nâng status MERGED thành DONE vì chưa đủ review/handoff follow-up. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Follow-up 21/12/2026 — `feat/fe-ui`, Codex:** Dashboard chỉ hiển thị SOS khi role được mở `/alerts`; ADMIN không còn điều hướng vào trang bị cấm. Giữ backend guard và quyền hiện có. Evidence chung: mục “Sửa 6 mục ưu tiên — 21/12/2026”; chưa commit/review/merge.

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
- [x] Follow-up khoảng trống đáy sidebar 10/12/2026: sửa giới hạn chiều cao cố định của lượt trước bằng chiều cao phần workspace thực tế đang hiển thị; cập nhật khi cuộn, resize hoặc nội dung đổi. Sidebar lấp đầy vùng nhìn thấy khi header/banner cuộn khỏi màn hình và dừng trước footer. Áp dụng cho Dashboard/AppShell và workspace Operator, giữ drawer mobile. Evidence: build/TypeScript, lint và 19/19 ca Dashboard/Operator PASS trên Chromium/Next production 3101 với Auth/tile giả lập; có regression đo cạnh trên/dưới sidebar tại đầu/giữa/cuối trang ở 1440×1000 và 1440×600, kiểm tra responsive 320/768/1440px. Nhánh `feature/fe-operator-ui`, chưa commit/PR, chưa nghiệm thu phiên thật; không nâng Story DONE.
- [x] Follow-up chiều cao sidebar Dashboard 10/12/2026: giới hạn theo viewport sau header/banner, `align-self: flex-start` để không kéo dài theo `.dashboard-body`; sticky và cuộn nội bộ khi màn hình thấp. Chỉ áp dụng desktop từ 768px, giữ drawer mobile. Build/TypeScript và 5/5 Dashboard tests PASS; đo Chromium ở 1440×1000, 1440×600, 768×900 xác nhận chiều cao không theo nội dung, footer truy cập được qua cuộn và sidebar sticky. Auth giả lập, nhánh `feature/fe-operator-ui`, chưa commit/PR; không nâng Story DONE.
- [x] Follow-up header 10/12/2026: khôi phục `Header variant="dashboard"` bị mất ở Dashboard/AppShell; các trang Operator dùng lại Header gốc với logo, chuông và tài khoản, trải ngang phía trên. Giữ sidebar vừa đồng bộ và giới hạn theme Dashboard trong vùng header để không đổi màu nội dung Operator. Nhánh `feature/fe-operator-ui`, chưa commit/PR. Lint và build/TypeScript PASS; 26 ca components/Dashboard/Operator PASS, chạy lại 3 ca responsive 320/768/1440px sau chỉnh phạm vi CSS. Auth/tile giả lập, chưa nghiệm thu API thật.
- [x] Follow-up UI 10/12/2026 theo yêu cầu người dùng: dùng chung `DashboardSidebar` / `DashboardSidebarFooter` cho Dashboard, AppShell, map cũ và toàn bộ màn hình Operator; thống nhất ô SAFEOPS SOC, icon/nhãn từ menu role, chiều rộng 256px (224px ở laptop nhỏ), màu hover/active và chấm trạng thái. Bỏ sidebar riêng/logo phụ/thu gọn trên UI Operator; giữ điều hướng xem thử và drawer mobile. Nhánh `feature/fe-operator-ui`, chưa commit/PR; follow-up IN_PROGRESS chờ review/merge, không thay đổi status MERGED của phần nền tảng cũ.
- Evidence follow-up sidebar: lint và production build (kèm TypeScript) PASS. So sánh computed styles trên 11 URL desktop khớp Dashboard về chiều rộng/padding/font/icon/màu chọn/chấm active. Lượt 48 ca liên quan có 46 PASS, phát hiện drawer Dashboard mobile bị CSS ghi đè và kỳ vọng cũ map 240px; đã sửa CSS và cập nhật test theo chuẩn Dashboard 256px, chạy lại toàn bộ 13 ca Dashboard/map đều PASS. 35 ca còn lại (Operator/components/route guards) đã PASS trong lượt đầu. Chromium/Next production 3101, Auth/tile giả lập; chưa nghiệm thu phiên thật hoặc merge.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

---

## E2 — Admin

### S2.1 — Quản lý tài khoản nội bộ

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS tạo/sửa tài khoản qua UI Admin thật; tìm kiếm đọc đúng tài khoản vừa tạo. Validation, unit-options, bộ lọc/phân trang/error/retry có hồi quy và E2E backend. Không đổi assignee triển khai. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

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

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S2.2 — Đổi vai trò & khóa/mở tài khoản

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS khóa/mở qua UI, token cũ trả 401, chặn tự khóa 422. Bộ bổ sung xác minh khóa tài khoản thử làm trình duyệt của tài khoản đó tự về login qua Socket thật. Đổi role qua UI và các error paths có hồi quy; chưa chạy riêng đổi role khi người bị đổi đang thao tác trong browser thật. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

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
- [x] Xác minh phiên bị thu hồi và lỗi quyền qua trình duyệt nối BE thật.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S2.3 — Danh mục loại sự cố

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS tạo loại sự cố qua UI; PATCH thật kiểm thứ tự suggestedUnitTypes, vô hiệu hóa khiến REPORTER đọc detail trả 404, bật lại thành công. UI sắp xếp/sửa/vô hiệu hóa có hồi quy; không ghi các PATCH API này thành thao tác browser. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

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

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

---

## E3 — Uploads & Alerts

### S3.1 — Upload ảnh

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS upload multipart PNG thật lên R2 trong form Reporter và form hoàn thành Responder; attachment ID được lưu và ảnh private hiển thị ở detail. Client validation, metadata/URL và lỗi upload có hồi quy; JPEG/WebP/giới hạn file được kiểm ở các lớp FE/backend, không khẳng định đã upload R2 mọi định dạng trong browser. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Owner tham chiếu:** FE1 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** — · **Branch gợi ý:** `feature/fe-s3.1-uploads`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1.

**Blocker / owner / handoff:** Xem nghiệm thu local 22/12/2026 bên trên; giữ giới hạn AC còn lại và review/merge. Không thay đổi owner triển khai.

**UI Status:** DONE · **Integration Status:** IN_PROGRESS — phạm vi PASS local và giới hạn xem nghiệm thu 22/12/2026; chưa đủ DoD/review/merge.

**BE handoff cần kiểm tra:** S3.1 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Tích hợp `POST /api/v1/uploads` cho `EvidenceUploader` (validate JPEG/PNG/WebP, ≤ 5 MB, ≤ 5 ảnh).
- [x] UI chọn/kéo thả ảnh, camera, xem trước/xóa ảnh và validation JPEG/PNG/WebP, ≤ 5 MB/ảnh, ≤ 5 ảnh phía client; `reports.spec.ts` PASS ngày 14/12/2026. Chưa upload lên máy chủ.
- [x] Kiểm tra metadata/URL theo contract, hiển thị lỗi upload.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S3.2 — Báo cáo Reporter

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS gửi report qua UI với ảnh thật, đọc đúng /{alertId}, xử lý/đóng và đọc kết quả của chính Reporter. Scope/error/429/loading/empty có hồi quy và E2E backend; luồng thật không fallback fixture. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Follow-up loại giao diện minh họa — 21/12/2026, `feat/fe-ui`, Codex:** Xóa `ReportDetail` fixture cũ, `CampusMap`, `ReportIllustration`, `ReporterContact`, `fixtures.ts`, `area-map-fixtures.ts` sau khi kiểm tra consumer. `ReportDetailScreen`/Home/create/upload/private photos/notifications giữ luồng API hiện hành. Bản đồ cư dân gỡ nút bật demo, danh sách/bộ lọc/marker sự cố mẫu và state tương ứng; giữ Leaflet đường phố, tâm UTH, GPS, chọn tâm, bán kính, lỗi tile/thử lại và thông báo trung thực khi chưa có dữ liệu cộng đồng. Không tự dùng API vận hành/đổi permission để dựng cảnh báo khu vực. Không xóa báo cáo hoặc dữ liệu DB.

**Evidence loại UI mẫu REPORTER:** PASS lint/typecheck/build và `git diff --check`; rà soát `features/reports` không còn hotline mẫu, fixture/import demo hoặc nội dung mẫu/minh họa. Kiểm browser đăng nhập seed REPORTER bình thường, đọc API Nest/PostgreSQL thật tại `localhost:3000`: 6 trang Home/create/profile/area-map/notifications/detail × sáng/tối × 1440/320px đạt (24 tổ hợp), không lỗi JS/tràn ngang, không hotline/thống kê/lớp mẫu; profile có `?preview=1` vẫn chỉ hiện dữ liệu thật. [`live-report.json`](../../../output/reporter-cleanup/live-report.json), screenshots cùng thư mục. Giữ nguyên trạng thái Story/DoD; chưa commit/PR/merge.

**Kiểm thử loại UI mẫu REPORTER:** Chạy `corepack pnpm --dir frontend exec playwright test --config ../output/reporter-cleanup/tests.config.cjs reports.spec.ts reporter-profile.spec.ts reporter-area-map.spec.ts reporter-layout.spec.ts reporter-account-menu.spec.ts reporter-notifications.spec.ts notifications-inbox.spec.ts frontend-priorities.spec.ts`: lượt đầu 52/54 PASS; hai test còn kỳ vọng cấu trúc hai dòng trạng thái hồ sơ và mục ngôn ngữ disabled cũ. Cập nhật kỳ vọng theo UI mới (vẫn kiểm role/trạng thái thật và xác nhận mục ngôn ngữ đã bị gỡ), chạy lại toàn bộ profile 6/6 PASS với `retry.config.cjs` và account-menu 4/4 PASS với `menu-retry.config.cjs`; không skip/disable test. Evidence: [`test-report.json`](../../../output/reporter-cleanup/test-report.json), [`retry-report.json`](../../../output/reporter-cleanup/retry-report.json), [`menu-retry-report.json`](../../../output/reporter-cleanup/menu-retry-report.json). Lượt lint/typecheck cuối PASS. Không coi bằng chứng này là PR/review/merge hoặc DoD Story.

**Follow-up liên kết lịch sử — 21/12/2026, `feat/fe-ui`, Codex:** Tái sử dụng read API Reports qua service chung để phần thông báo tra cứu báo cáo của chính tài khoản, kể cả khi liên kết cũ chứa `incidentId`. Chi tiết vẫn mở bằng `/{alertId}`; không đổi Reports contract hoặc dữ liệu DB. Evidence và giới hạn kiểm chứng tại follow-up liên kết lịch sử S8.2 bên dưới; chưa commit/PR/merge hoặc nâng Story DONE.

**Follow-up chi tiết từ thông báo — 21/12/2026, `feat/fe-ui`, Codex:** Bấm notification Reporter mở đúng `/{alertId}`. Chi tiết giữ nội dung/ảnh/vị trí và bổ sung panel tiến độ/kết quả bằng `GET /incidents/:id` hiện có khi Alert có `incidentId`; hiển thị trạng thái tiếng Việt, mốc xử lý, resolution/cancel reason, loading/error/retry, không hiển thị liên hệ nội bộ. Backend vẫn kiểm scope own; không sửa endpoint/permission. PASS lint/typecheck/build và 37/37 ca liên quan, gồm 5 ca mới về navigation, link safety, sidebar mobile, đã/chưa đọc và lỗi scope. Live Reporter đã mở thông báo xử lý cũ, đọc chi tiết/ảnh private/kết quả và kiểm mobile; xem `output/reporter-inbox/`. Chưa commit/PR/merge hoặc nâng Story DONE.

**Follow-up 21/12/2026 — `feat/fe-ui`, Codex:** Sửa các selector Reporter layout theo `.reporter-live-card` hiện hành; giữ kiểm tra lọc, grid/list, phân trang và responsive. Thông tin phiên Reporter theo follow-up S1.2. Evidence chung: mục “Sửa 6 mục ưu tiên — 21/12/2026”; không thay đổi contract Reports.

**Follow-up GPS → địa chỉ và cân bố cục — 15/12/2026:** Người dùng yêu cầu gợi ý địa chỉ theo GPS/ghim và chỉnh detail; nhánh `fix/fe-operator-ui`, chưa commit/PR. Dùng Photon `/reverse` theo tài liệu provider; endpoint `NEXT_PUBLIC_PLACE_REVERSE_URL` mặc định cùng instance với place search. TanStack Query cache theo endpoint/tọa độ, timeout 10s, hủy request cũ; tự điền địa chỉ gần đúng và gợi ý thay thế, giữ chỉnh sửa tay khi kết quả về chậm/refetch, giữ GPS nếu lỗi/rỗng, có retry. Tránh GPS cũ ghi đè ghim/UTH/bản nháp mới. Không đổi endpoint/schema nghiệp vụ; vẫn lưu `locationDescription` hiện hữu. Detail giới hạn 1120px, gộp nội dung/ảnh bên trái và bản đồ readonly/địa chỉ bên phải trong một khung; mobile một cột, ảnh rỗng có empty state. PASS: lint, typecheck, production build; 12/12 Playwright Reporter (12.3s, exit 0) bằng cấu hình tạm `output/reporter-review.config.cjs` không quản lý webServer, Next production 3107; gồm GPS → địa chỉ, chọn gợi ý không đổi tọa độ, manual vs slow response, lỗi/retry, đổi ghim → UTH không nhận địa chỉ cũ và regression upload/list/detail ở 1440/390px. Đã xem screenshot `output/reporter-detail-{1440,390}.png`; API/Auth/geocoder giả lập, tile thật không tải trong môi trường kiểm tra và fallback giữ ghim/tọa độ. NOT RUN: reverse provider trực tiếp và Nest/PostgreSQL/R2 thật; không nâng Story DONE. Config/server tạm được dọn.

**Follow-up địa chỉ, ảnh và bố cục — 15/12/2026:** Theo yêu cầu người dùng trên `fix/fe-operator-ui`, chưa commit/PR. Form bổ sung địa chỉ đường/khu vực (mặc định địa chỉ UTH; xóa khi đổi ghim/GPS, cho người dùng xác nhận lại), lưu cùng vị trí chi tiết vào `locationDescription` hiện hữu, tối đa 500 ký tự; bản nháp cũ vẫn đọc được. Review hiển thị ảnh local và tiến độ tải ảnh khi gửi; giữ upload trước create và giữ ảnh khi upload lỗi. Detail/list dùng panel/card riêng, bỏ ảnh hưởng min-height 489/520px và grid của fixture cũ; thêm breadcrumb, metadata, vị trí/bản đồ và ảnh riêng. PASS: lint, typecheck, build; 8/8 Playwright Reporter với Auth/API/upload giả lập, gồm multipart → attachmentIds → đọc ảnh riêng tư, địa chỉ được gửi/hiển thị, upload lỗi không tạo report, detail → home và viewport 1440/390px. Lệnh chuẩn đạt 8 ca nhưng treo teardown webServer trên Windows; chạy lại `corepack pnpm --dir frontend test --config=../output/reporter-review.config.cjs test/reports.spec.ts` với cấu hình tạm không quản lý webServer và Next production cổng 3107: exit 0, 8 passed (10.1s). Config/server tạm được dọn; screenshot `output/reporter-{detail,home}-{1440,390}.png` local. NOT RUN: nghiệm thu lại Nest/PostgreSQL/R2 thật; không nâng Story DONE hoặc thay đổi contract/tiến độ Story khác.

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

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] Lint, typecheck, build và Playwright chọn lọc (Reporter/Auth client) với API giả lập.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S3.3 — Nhập cảnh báo thủ công

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS OPERATOR và COMMANDER lưu cảnh báo nhập tay từ dialog thật; xác nhận ngay cùng request được kiểm qua API thật và UI bằng hồi quy. Không gộp hai lớp thành bằng chứng đã bấm xác nhận ngay qua browser live. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Follow-up cân bố cục hàng đợi — 21/12/2026, `feat/fe-ui`, Codex:** Nút Nhập cảnh báo thủ công dùng chiều cao 40px, cỡ chữ và bo góc đồng bộ ô Trạng thái. Nhóm điều khiển dùng grid căn đáy trên desktop; mobile xếp dọc và cùng chiều rộng. Chỉ sửa trình bày trigger và nhóm điều khiển S3.4, giữ hành vi dialog/API. PASS lint/typecheck/build, `git diff --check`; kiểm UI với đăng nhập seed OPERATOR/API thật trên Next production `localhost:3000`, light/dark tại 1440/900/390/320px: cùng cao 40px, desktop thẳng hàng, mobile không tràn ngang, dialog mở/đóng bình thường và không gửi dữ liệu nghiệp vụ. Evidence: [`live-report.json`](../../../output/map-alert-layout/live-report.json), screenshots cùng thư mục. Chưa commit/PR/merge, không nâng Story DONE.

**Follow-up đóng/reset khi lưu và địa chỉ — 17/12/2026:** Theo phản hồi người dùng, trên `fix/fe-operator-ui` Codex sửa cả Lưu/Lưu và xác nhận ngay để đóng dialog khi thành công, reset toàn bộ form bằng key phiên mới và thông báo toast tại hàng đợi; xác nhận ngay có nút mở hồ sơ sự cố. Xóa query `manual=1` khi lưu từ đường dẫn cũ; lưu lỗi giữ nội dung và tọa độ để thử lại. Dưới nút chọn vị trí, thêm Địa chỉ chi tiết trước tọa độ; dùng service `reversePlaces`/query key hiện hữu sau khi xác nhận ghim, có loading/empty/error/thử lại và nhập tay. Kết quả tra chậm không ghi đè địa chỉ đã nhập tay; xác nhận tọa độ mới xóa địa chỉ cũ, hủy chỉnh ghim giữ địa chỉ. Địa chỉ là gợi ý cần kiểm tra; ghép với mô tả vị trí trong `locationDescription` hiện hữu, kiểm tra tổng tối đa 500 ký tự. Không đổi API/event/permission hoặc status/owner Story. PASS: lint/typecheck/build và `git diff --check`; 16/16 ca Manual Alert + Alert Queue (48.1s), gồm reset mọi field, redirect, giữ dữ liệu khi lỗi, payload địa chỉ và vị trí thứ tự trước tọa độ, COMMANDER/OPERATOR, mobile. Ca reverse lỗi/trả chậm được bổ sung chờ response thực sự hoàn tất và chạy lại riêng PASS (4.5s). Chromium/Next production cổng 3108, Auth/API/Photon/tile mock; config tạm `output/manual-save-review.config.cjs` và server đã dọn. NOT RUN: API/Socket thật, dịch vụ địa chỉ qua mạng thật, review/merge; chưa commit/PR.

**Follow-up chuyển form vào hàng đợi — 17/12/2026:** Theo yêu cầu người dùng trên `fix/fe-operator-ui`, Codex chuyển điểm nhập thủ công sang nút mở dialog tại `/alerts`, bỏ mục Nhập cảnh báo riêng trong sidebar. `/alerts/new` chỉ chuyển hướng tương thích về `/alerts?manual=1`; cập nhật liên kết SOS và điểm nhập từ preview. Tách `ManualAlertScreen` thành `ManualAlertDialog`/form, giữ hai luồng lưu/xác nhận ngay, API, quyền OPERATOR/COMMANDER, chọn vị trí/autocomplete và invalidation hàng đợi. Giữ filter/page nền khi mở/đóng, giữ input khi lỗi, chặn đóng dialog khi đang gửi. Scope S3.3-FE và điểm mở form ở S3.4-FE; không thay đổi trạng thái/owner Story. PASS: lint/typecheck/build, `git diff --check`; bộ `manual-alert.spec.ts`, `alert-queue.spec.ts`, `operator-workspace.spec.ts` đạt 26/27 lượt đầu (1.8m), ca mới lỗi selector `getByLabel` cho select trạng thái; đổi sang role/name và chạy riêng ca đó PASS (6.4s). Bao phủ lưu/xác nhận ngay OPERATOR/COMMANDER, giữ input khi API lỗi/thử lại, pending, refresh hàng đợi, filter/focus, redirect đường dẫn cũ và mobile/chọn vị trí lồng dialog. Chromium/Next production cổng 3108, Auth/API/Photon/tile giả lập; config tạm `output/alert-intake-review.config.cjs` và server đã dọn. NOT RUN: API/Socket thật, review/merge; chưa commit/PR.

**Owner tham chiếu:** FE1 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/be-s3.3-manual-webhook` · Lint, build, typecheck và Playwright luồng COMMANDER với API giả lập PASS.

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A4; S7.2-BE nếu phát event.

**Blocker / owner / handoff:** Đã nối API manual theo §4.2, còn kiểm thử trình duyệt trên môi trường chung và handoff.

**UI Status:** DONE · **Integration Status:** IN_PROGRESS

**Evidence preview trước đồng bộ — 10/12/2026:** Form /alerts/new: nội dung cuộc gọi, địa điểm, phân loại, liên hệ và chọn tọa độ Leaflet; validation trước khi xác nhận. Nhánh `feature/fe-operator-ui`; PR: —; assignee cá nhân chưa xác nhận. Chỉ tải fixture khi chủ động chọn `?preview=1` với phiên OPERATOR, không fallback khi API lỗi. Kiểm chứng chung: xem mục “Evidence UI Operator” ở cuối plan. API/integration và DoD vẫn chưa hoàn tất.

**BE handoff cần kiểm tra:** S3.3, S2.3 (Backend Plan §0.8).

**Gợi ý địa điểm khi gõ — 14/12/2026:** Theo phản hồi người dùng, thay thao tác bấm Tìm kiếm bằng autocomplete: từ 2 ký tự, debounce 500ms rồi hiển thị tối đa 5 gợi ý trong dropdown phía dưới input, không đẩy bản đồ xuống. Chọn bằng click hoặc ↑/↓ và Enter; Escape đóng dropdown trước khi đóng dialog, bấm ngoài đóng gợi ý, nút xóa trả focus về input. Hỗ trợ nhập qua IME, hủy request cũ bằng signal/query key và không hiển thị kết quả của từ khóa trước. Chọn gợi ý chỉ thay tọa độ nháp; vẫn cần Xác nhận vị trí trước khi gửi cảnh báo. Có combobox/listbox/option và active descendant cho bàn phím.

- [x] `manual-alert.spec.ts`: 5/5 PASS trên Chromium/Next production port 3109, Auth/API/Photon/tile giả lập; bao phủ tự gợi ý không Enter, không gọi từng phím liên tiếp, chọn bằng bàn phím/chuột, request cũ trả chậm, Escape không đóng dialog, xóa/bấm ngoài, empty/error/retry, payload tọa độ và hồi quy chọn/kéo ghim/mobile. Đã xem ảnh dropdown có nhiều gợi ý. Lượt đầu 4/5: phát hiện Escape bị Radix bắt trước input và đóng dialog; đã sửa `onEscapeKeyDown`, chạy lại đủ 5/5 PASS.
- Lint/typecheck/build PASS; chưa commit/PR trên nhánh `development`. Giữ trạng thái Story và giới hạn dịch vụ Photon đã ghi bên dưới; chưa chạy toàn bộ E2E hoặc nghiệm thu mạng thật trong lượt autocomplete. Cấu hình kiểm thử tạm được dọn sau kiểm tra.

**Tìm địa điểm trong bản đồ — 14/12/2026:** Thêm thanh tìm địa chỉ/tên đường/khu vực vào dialog chọn vị trí `/alerts/new`. Nhập tối thiểu 2 ký tự, bấm Enter/Tìm kiếm và chọn kết quả để di chuyển ghim/tọa độ nháp; vẫn cần Xác nhận vị trí trước khi lưu. Enter trong ô tìm kiếm không submit form cảnh báo. Có loading/empty/error/thử lại, chọn ghim trực tiếp khi dịch vụ lỗi; giữ tọa độ đã xác nhận nếu hủy. Component chung `PlaceSearch`, service I/O/type riêng và query key tập trung; kiểm tra tọa độ hợp lệ, không gửi Bearer/cookie ra ngoài, timeout 10 giây, không tự retry, cache query 10 phút và chỉ tìm theo thao tác người dùng.

- [x] `manual-alert.spec.ts` và `units.spec.ts`: 13/13 PASS, gồm 4 ca manual location/search và 9 ca hồi quy Units; Chromium/Next production port 3108, Auth/API/tile/tìm kiếm giả lập. Lint/typecheck/build PASS. Truy vấn HTTP thật tới Photon với địa điểm công khai Bến Thành trả 200, tọa độ hợp lệ và CORS `*`; chưa nghiệm thu browser qua mạng thật hoặc API nghiệp vụ trong lượt này.
- Nguồn: [Photon](https://github.com/komoot/photon), dữ liệu OpenStreetMap. `NEXT_PUBLIC_PLACE_SEARCH_URL` trong `frontend/.env.example` cấu hình endpoint tương thích Photon. Demo mặc định chỉ dành cho truy vấn thỉnh thoảng, không bảo đảm khả dụng theo tài liệu nhà cung cấp; vận hành thường xuyên cần dịch vụ tự quản lý/nhà cung cấp phù hợp. Không dùng Google Maps API hoặc thay đổi REST contract SafeOps.
- Chưa commit/PR trên nhánh `development`; giữ thay đổi chọn vị trí của lượt trước, không nâng Story DONE. Cấu hình kiểm thử tạm được dọn sau kiểm tra.

**Chọn vị trí trên bản đồ — 14/12/2026:** Theo yêu cầu người dùng, thay ô nhập vĩ độ/kinh độ trên màn hình thường `/alerts/new` bằng nút Chọn vị trí/Đổi vị trí. Dialog dùng `LocationPickerMap` có sẵn (Leaflet dynamic, tâm mặc định TP.HCM), chọn bằng click/kéo ghim và xác nhận rõ ràng; Hủy/đóng dialog giữ vị trí đã xác nhận trước đó. Chặn submit khi chưa chọn vị trí, gửi đúng cặp `latitude`/`longitude` dạng number theo contract hiện tại; không tự lấy tâm bản đồ làm vị trí sự cố. Thay đổi trên nhánh `development` theo workspace hiện tại; người thực hiện phần UI: Codex; chưa commit/PR, không thay đổi status Story hoặc metadata owner.

- [x] Nút chọn/đổi vị trí, dialog bản đồ, hiển thị tọa độ đã chọn và validation thiếu vị trí; giữ form nhập mô tả vị trí và hai luồng Lưu/Lưu và xác nhận ngay.
- [x] `manual-alert.spec.ts`: 2/2 Playwright PASS trên Chromium/Next production port 3107, Auth/API/tile giả lập; kiểm tra chọn và kéo ghim, payload tọa độ khi xác nhận ngay (COMMANDER), chặn submit thiếu vị trí, dialog vừa màn hình 390px, hủy chỉnh sửa giữ tọa độ/focus và lưu thường (OPERATOR). Lượt đầu test chưa chờ animation Leaflet và selector alert trùng route announcer; đã sửa test và chạy lại cả hai PASS.
- [x] Lint, typecheck và production build PASS. Chưa nghiệm thu API/backend hoặc tile mạng thực trong lượt này; không nâng Story DONE. Cấu hình test tạm được dọn sau kiểm tra.

**Technical / UI / API Checklist:**

- [x] Tạo `/alerts/new`, nối manual API và tùy chọn lưu/xác nhận ngay theo contract.
- [x] SRS và API Contract quy định OPERATOR/COMMANDER được nhập tay và xác nhận ngay trong cùng request. Việc tích hợp và kiểm thử UI theo quyền vẫn chờ API handoff. Webhook automated thuộc BE.

**Bổ sung UI preview (bằng chứng trước đồng bộ):**

- [x] UI `/alerts/new?preview=1`: nội dung cuộc gọi, vị trí Leaflet, phân loại/ưu tiên và validation trước khi lưu/xác nhận mô phỏng; `operator-workspace.spec.ts` PASS ngày 14/12/2026.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S3.4 — Hàng đợi và kiểm tra trùng

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS danh sách cảnh báo thật, check-duplicate trả Incident gần cùng loại, mở dialog gợi ý; lọc/phân trang/error/retry có hồi quy. Không nâng status trước review/merge. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Follow-up chữ nút khó đọc — 21/12/2026, `feat/fe-ui`, Codex:** Người dùng cung cấp ảnh chữ trắng trên nền nhạt. Đổi Xác nhận sang chữ xanh đậm/nền xanh nhạt, Gộp sang tím đậm/nền tím nhạt, Kiểm tra trùng sang nâu đậm/nền vàng nhạt. Gom cặp chữ/nền trong `alerts/alert-actions.css` với selector riêng để thắng style outline/dark của Button, giữ màu chữ khi hover/focus; áp dụng cả submit Xác nhận/Gộp. Không sửa Button chung, quyền hoặc nghiệp vụ. PASS lint/typecheck/build, `git diff --check`, 8/8 `alert-queue.spec.ts`. Kiểm độ tương phản bằng màu computed từ browser cho 3 nút × normal/hover/focus × light/dark × 1440/320px (36 tổ hợp): PASS, thấp nhất 5.10:1. Lần đo đầu Xác nhận đạt 4.24:1, đã làm đậm chữ thêm và build/đo lại đạt. Evidence [`contrast-report.json`](../../../output/alert-text-contrast/contrast-report.json), [`test-report.json`](../../../output/alert-text-contrast/test-report.json), screenshots cùng thư mục; normal seed Operator login, chỉ response hàng đợi giả lập trong browser để đủ nút, không gửi action. Chưa commit/PR/merge hoặc nâng Story DONE.

**Follow-up màu nút — 21/12/2026, `feat/fe-ui`, Codex:** Người dùng yêu cầu làm nổi bật Gộp/Xác nhận/Kiểm tra trùng. Xác nhận dùng nền primary, Gộp dùng nền processing tím, Kiểm tra trùng dùng nền amber đậm/chữ trắng; icon riêng, vùng bấm ≥40px, nhãn/allowedActions/API giữ nguyên. Style Xác nhận/Gộp được dùng chung cho trigger và submit dialog. PASS lint/typecheck/build, `git diff --check`, 8/8 `alert-queue.spec.ts` qua `output/alert-action-colors/tests.config.cjs`; visual light/dark tại 1440/320px đạt (đăng nhập seed Operator thật, response hàng đợi giả lập riêng ở browser để thấy đủ nút, không gửi action). Evidence [`test-report.json`](../../../output/alert-action-colors/test-report.json), [`visual-report.json`](../../../output/alert-action-colors/visual-report.json). Chưa commit/PR/merge hoặc thay trạng thái Story.

**Evidence bố cục S3.3/S3.4 và logo S7.4 — 21/12/2026, `feat/fe-ui`, Codex:** PASS 30/30 Playwright hiện có (`operator-map.spec.ts`, `manual-alert.spec.ts`, `alert-queue.spec.ts`), lệnh `corepack pnpm --dir frontend exec playwright test --config ../output/map-alert-layout/tests.config.cjs operator-map.spec.ts manual-alert.spec.ts alert-queue.spec.ts`, production build cổng 3000, Auth/API/tile giả lập trong suite. Kiểm UI/API thật và screenshots riêng tại [`live-report.json`](../../../output/map-alert-layout/live-report.json); suite tại [`test-report.json`](../../../output/map-alert-layout/test-report.json). Không đổi contract/trạng thái Story hoặc đánh dấu DoD hoàn tất.

**Follow-up màu sắc hàng đợi — 15/12/2026:** Theo yêu cầu người dùng trên `fix/fe-operator-ui`, chưa commit/PR. Header nền primary, badge ưu tiên dùng semantic tokens, viền dòng theo ưu tiên, nguồn/thời gian có icon; nút xác nhận/loại bỏ/gộp có màu riêng và vẫn chỉ render từ `allowedActions`. Tổng kết quả dùng `meta.total`; số cao/khẩn cấp ghi rõ chỉ trong trang. PASS lint/typecheck/build; bộ Alert Queue 7/7 Playwright đạt trên Next production 3107, Auth/API giả lập; ảnh kiểm tra `output/alert-queue-{1440,390}.png`. Không thay đổi trạng thái Story/gate hoặc evidence cũ.

**Owner tham chiếu:** FE1 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/be-s3.4-alert-queue` · Chưa mở PR. `pnpm lint`, `pnpm build`, `pnpm typecheck` và 24 ca Playwright liên quan (3 ca hàng đợi với API giả lập) PASS sau đồng bộ `development` đến `7a4e23e`.

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, S3.2-BE/S3.3-BE (nguồn dữ liệu thật), A4.

**Blocker / owner / handoff:** Hàng đợi và modal dùng REST theo API Contract §4.2; còn nghiệm thu trên môi trường chung sau handoff.

**UI Status:** DONE · **Integration Status:** IN_PROGRESS

**Evidence preview trước đồng bộ — 10/12/2026:** /alerts: chọn cảnh báo, lọc nguồn, trạng thái xem thử và panel gợi ý trùng; không thêm điểm tương đồng phần trăm. Nhánh `feature/fe-operator-ui`; PR: —; assignee cá nhân chưa xác nhận. Chỉ tải fixture khi chủ động chọn `?preview=1` với phiên OPERATOR, không fallback khi API lỗi. Kiểm chứng chung: xem mục “Evidence UI Operator” ở cuối plan. API/integration và DoD vẫn chưa hoàn tất.

**BE handoff cần kiểm tra:** S3.4 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Tạo `/alerts`, hiển thị thời gian chờ và nối API danh sách, lọc trạng thái, phân trang. Kiểm thử UI với API giả lập.
- [x] Modal kiểm tra cảnh báo trùng (`GET /api/v1/alerts/:id/check-duplicate`); hiển thị Alert, Incident và khoảng cách. Kiểm thử Playwright với API giả lập.

**Bổ sung UI preview (bằng chứng trước đồng bộ):**

- [x] UI `/alerts?preview=1`: hàng đợi chờ xác minh, thời gian chờ fixture, lọc nguồn/gợi ý trùng, chọn cảnh báo đồng bộ panel xác minh; `operator-workspace.spec.ts` PASS ngày 14/12/2026.

**Verification / integration (bổ sung):**

- [x] Kiểm thử Chrome với API thật và PostgreSQL 16 cô lập. Cảnh báo nhập tay xuất hiện đúng thứ tự, lọc được trạng thái và modal hiện các gợi ý trong phạm vi. Link mở đúng Incident. REPORTER thấy màn hình 403.
- [x] Người dùng xác nhận các luồng hàng đợi và kiểm tra trùng hoạt động như mô tả trên frontend ngày 14/12/2026.
- [x] Lint, typecheck, build và Playwright trên Chrome. Ba ca hàng đợi bao phủ gợi ý trùng, phân trang, lọc trạng thái, lỗi tải và thử lại.
- [ ] Review và merge PR, nghiệm thu trên môi trường chung và xác nhận handoff.

### S3.5 — Confirm / Dismiss / Merge

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS xác nhận, gộp vào Incident được chọn và loại bỏ với lý do qua UI/API thật; chuyển trạng thái và logs được đối chiếu. Error transition/permission có backend E2E và FE regression. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Follow-up ghim vị trí trong modal xác nhận — 15/12/2026:** Theo yêu cầu người dùng trên `fix/fe-operator-ui`, chưa commit/PR. Thêm `LocationPickerMap` 260px dưới phần phân loại; lấy vị trí gốc từ query chi tiết dùng chung với review/ảnh, không hiển thị lại ô kinh/vĩ độ. Operator bấm/kéo ghim và khôi phục vị trí gốc; chỉ gửi cặp latitude/longitude khi đã chỉnh ghim, dùng DTO confirm hiện hữu, không thay đổi contract/backend. Ghim được giữ trong state của modal khi xem ảnh phóng to, map readonly lúc mutation pending. PASS frontend lint/typecheck/build; 8/8 Alert Queue Playwright (19.4s, exit 0) với cấu hình tạm không quản lý webServer, Next production 3107 và Auth/API giả lập. Ca mới kiểm tra ghim ban đầu, chọn ghim → payload có cặp tọa độ mới, reset → payload không override; các ca review ảnh/responsive/Esc/allowedActions vẫn đạt. Đã xem `output/alert-confirm-map.png`; tile thật không tải trong môi trường kiểm tra, fallback giữ ghim và thao tác chọn vị trí. Config/server tạm được dọn. Chưa nghiệm thu API/tile thật; không nâng Story DONE.

**Follow-up kiểm tra ảnh Reporter — 15/12/2026:** Người dùng yêu cầu modal rộng và ảnh thật; nhánh `fix/fe-operator-ui`, chưa commit/PR. Confirm rộng tối đa 1120px, review/ảnh và form phân loại chia cột ở desktop, một cột trên mobile. Bỏ trường kinh/vĩ độ khỏi UI/request confirm để backend dùng vị trí gốc. Đọc `GET /alerts/:id` rồi ảnh blob qua `GET /uploads/:id` với Bearer JWT; query có scope user, có loading/error/empty/retry. Phóng to trong cùng dialog, Esc/quay lại giữ field đang sửa và trả focus về ảnh. PASS FE lint/typecheck/build, 7/7 Alert Queue Playwright (10.7s), chạy bổ sung ca preview/giữ field/focus ở 1440/390px PASS (5.6s); trước chỉnh preview có 19/19 Alert Queue + Reporter regression PASS. Sử dụng cấu hình tạm `output/operator-review.config.cjs` không quản lý webServer để tránh teardown Windows; config/server được dọn. BE access đã kiểm thử HTTP/JWT/PostgreSQL 16, storage giả lập; R2 thật chưa nghiệm thu. API Contract §3.4/§4.5 cập nhật trước code. Không nâng Story DONE.

**Bổ sung ngày 14/12/2026 trên `development` (chưa commit):** Hộp thoại xác nhận hiển thị lại nội dung, mô tả vị trí, nguồn, thời gian tiếp nhận, phân loại và mức ưu tiên từ dữ liệu hàng đợi trước khi gửi xác nhận. API hàng đợi hiện chưa cung cấp tọa độ, ảnh và thông tin người báo cáo; cần thống nhất contract/quyền đọc với BE trước khi bổ sung các trường này. Không gọi endpoint own-report bằng phiên Operator.

**Kiểm chứng bổ sung:** `pnpm lint`, `pnpm typecheck`, `pnpm build` PASS; 17 ca Playwright thuộc `alert-queue.spec.ts` và `units.spec.ts` PASS với API giả lập. Ca mới xác minh không gửi confirm khi chỉ mở hộp thoại; chỉ gửi sau bước xem báo cáo và bấm xác nhận. Chưa nghiệm thu dữ liệu báo cáo đầy đủ với backend thật.

**Owner tham chiếu:** FE1 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/be-s3.5-alert-actions`. Lint, typecheck, build, 5 ca Playwright hồi quy và 4 luồng Chrome với Next.js, NestJS và PostgreSQL 16 cô lập PASS.

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A4, S3.2-BE, S7.2-BE; S2.3-BE (FE danh mục).

**Blocker / owner / handoff:** Hàng đợi đã hiển thị nút theo `allowedActions` từ API §4.2 và làm mới dữ liệu sau khi xử lý. Chờ review, merge và nghiệm thu trên môi trường chung.

**UI Status:** DONE · **Integration Status:** IN_PROGRESS

**Evidence preview trước đồng bộ — 10/12/2026:** Hộp thoại xác nhận/gộp/loại bỏ; phân loại bắt buộc và lý do khi loại bỏ; chỉ xem thử, không mutation thật. Nhánh `feature/fe-operator-ui`; PR: —; assignee cá nhân chưa xác nhận. Chỉ tải fixture khi chủ động chọn `?preview=1` với phiên OPERATOR, không fallback khi API lỗi. Kiểm chứng chung: xem mục “Evidence UI Operator” ở cuối plan. API/integration và DoD vẫn chưa hoàn tất.

**BE handoff cần kiểm tra:** S3.5, S2.3, S4.2 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Action `Confirm` (chọn loại, priority, vị trí), `Dismiss` (bắt buộc `ReasonDialog`), `Merge` (chọn Incident mở).
- [x] Nối mutations và hiển thị lỗi transition/reason/classification. `allowedActions` quyết định nút nào hiển thị. Việc gộp yêu cầu người dùng chọn sự cố và xác nhận.

**Bổ sung UI preview (bằng chứng trước đồng bộ):**

- [x] UI preview có xác nhận/gộp/loại bỏ theo `allowedActions` fixture, phân loại/ưu tiên, gợi ý trùng và lý do loại bỏ bắt buộc; source `AlertQueue.tsx`, ca alert filters PASS ngày 14/12/2026. Hộp thoại dùng `OperatorDialogs`, chưa hoàn tất yêu cầu dùng chung `ReasonDialog` hoặc dữ liệu BE.

**Verification / integration (bổ sung):**

- [x] Chrome với API thật xác minh ba thao tác, link và nhật ký Incident, cùng giao diện COMMANDER.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm build` và 5 ca Playwright liên quan pass.
- [ ] Review và merge PR, nghiệm thu trên môi trường chung và xác nhận handoff.

---

## E4 — Incidents & Logs

### S4.1 — Tạo và xác nhận sự cố

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS tạo Incident qua API thật, mở detail và bấm xác nhận theo allowedActions trên UI thật. Form tạo trực tiếp và validation có hồi quy; chưa chạy submit form tạo Incident trực tiếp riêng trong browser live. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Owner tham chiếu:** FE1 · **Assignee thực tế:** DuYB4ng · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/fe-e4-incidents` (13/12/2026); `lint`, `typecheck` và unit/schema tests PASS. · **Branch gợi ý:** `feature/fe-s4.1-incident-create`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A4.

**Blocker / owner / handoff:** Đã nối `POST /incidents` và `POST /incidents/:id/confirm` với Backend E4 (`7668af9`).

**UI Status:** DONE · **Integration Status:** IN_PROGRESS

**Evidence preview trước đồng bộ — 10/12/2026:** /incidents/new: form tạo trực tiếp, chọn vị trí và kiểm tra thông tin bắt buộc. Nhánh `feature/fe-operator-ui`; PR: —; assignee cá nhân chưa xác nhận. Chỉ tải fixture khi chủ động chọn `?preview=1` với phiên OPERATOR, không fallback khi API lỗi. Kiểm chứng chung: xem mục “Evidence UI Operator” ở cuối plan. API/integration và DoD vẫn chưa hoàn tất.

**BE handoff cần kiểm tra:** S4.1, S2.3 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] UI tạo trực tiếp và xác nhận Incident theo AC Master Plan; xác nhận màn hình/route với owner.
- [x] Nối API create/confirm, kiểm tra loại, priority, tọa độ.

**Bổ sung UI preview (bằng chứng trước đồng bộ):**

- [x] Có form `/incidents/new?preview=1`, chọn vị trí, loại/ưu tiên và validation phía client; source `OperatorForms.tsx`, responsive 320/768/1440px PASS ngày 14/12/2026. Chưa có luồng confirm Incident thật.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S4.2 — Danh sách & chi tiết sự cố

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS list/detail thật trong Golden Flow, ảnh/dispatch/trạng thái được đọc từ API. Phân trang, tìm kiếm, bộ lọc, loading/error/empty, privacy và UI responsive có hồi quy; không khẳng định mọi tổ hợp lọc đã chạy live. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Follow-up ảnh hoàn thành từ Responder — 17/12/2026:** Người dùng giao bổ sung trên `fix/fe-operator-ui`, Codex thực hiện phần FE. Chi tiết Incident cho OPERATOR/COMMANDER đọc các lệnh DONE qua `GET /dispatches/:id` hiện hữu và tải ảnh riêng tư qua `GET /uploads/:id`, nhóm theo lực lượng, có thời gian hoàn thành/resultNote, thumbnail/phóng to và loading/error/retry/empty. Dùng upload ID từ filePath (khác ID dispatch_attachments), chỉ chấp nhận path private API, tải blob qua API client có Bearer; query có scope user và nằm dưới khóa chi tiết Incident để nhận invalidation hiện hữu. Giữ ảnh Incident ban đầu; không sửa BE/schema/API/permission hoặc status/owner Story. API Contract §3.7/§4.7 đã cho phép hai vai trò đọc Dispatch và ảnh hoàn thành; implementation BE tương ứng đã được đọc. PASS: lint/typecheck/build, `git diff --check`; 7/8 ca `incident-responder-evidence.spec.ts` + `incidents-e4.spec.ts` đạt lượt đầu (13.6s); ca loading gặp selector trùng do hai lực lượng cùng tải, sửa selector và chạy riêng PASS (3.2s). Bao phủ Operator/Commander, hai lực lượng hoàn thành, giữ ảnh Incident, đúng upload path/Bearer, phóng to desktop/mobile 1440/390px, lỗi detail/ảnh và thử lại/empty, ADMIN/REPORTER/RESPONDER không phát sinh request Dispatch/ảnh mới. Chromium/Next production cổng 3108, Auth/API/tile/ảnh mock; config tạm `output/responder-evidence-review.config.cjs` và server đã dọn. NOT RUN: API/R2/Socket thật, review/merge; chưa commit/PR.

**Owner tham chiếu:** FE2 (list), FE1 (detail) · **Assignee thực tế:** DuYB4ng · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/fe-e4-incidents` (13/12/2026); `IncidentsListScreen` & `IncidentDetailScreen`. · **Branch gợi ý:** `feature/fe-s4.2-incident-read`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A4; A5/S6.1-BE (scope RESPONDER thật).

**Blocker / owner / handoff:** Đã nối `GET /incidents` (phân trang, lọc đa tiêu chí, xuất CSV; `ADMIN` chỉ đọc) và `GET /incidents/:id` (kèm `UnitSuggestionsDialog` E5, che SĐT `BR-09`, xem ảnh minh chứng có Bearer auth).

**UI Status:** DONE · **Integration Status:** IN_PROGRESS

**Evidence preview trước đồng bộ — 10/12/2026:** /incidents và /incidents/[id]: bảng tìm kiếm/lọc/phân trang, hồ sơ chia cột, bản đồ mini và minh chứng mô phỏng. Nhánh `feature/fe-operator-ui`; PR: —; assignee cá nhân chưa xác nhận. Chỉ tải fixture khi chủ động chọn `?preview=1` với phiên OPERATOR, không fallback khi API lỗi. Kiểm chứng chung: xem mục “Evidence UI Operator” ở cuối plan. API/integration và DoD vẫn chưa hoàn tất.

**BE handoff cần kiểm tra:** S4.2 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Trang `/incidents`: Bảng danh sách phân trang, tìm kiếm theo mã/tiêu đề, bộ lọc trạng thái/loại/ưu tiên.
- [x] Trang `/incidents/[id]`:
  - [x] Chi tiết sự cố, bản đồ mini, danh sách ảnh, danh sách `Dispatches`.
- [x] Nối list/detail theo scope; render `allowedActions`, che SĐT theo response BE. FE2 list, FE1 detail.

**Bổ sung UI preview (bằng chứng trước đồng bộ):**

- [x] UI `/incidents?preview=1`: bảng phân trang, tìm kiếm mã/tiêu đề/địa điểm, lọc trạng thái/loại/ưu tiên/ngày và empty state bằng fixture; `operator-workspace.spec.ts` PASS ngày 14/12/2026.
- [x] UI `/incidents/[id]?preview=1`: chi tiết, bản đồ mini, khối minh chứng, lệnh điều phối/timeline mẫu; source và ca detail/responsive ngày 14/12/2026. Ảnh chỉ minh họa bố cục.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S4.3 — Cập nhật thông tin & priority

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS PATCH thông tin/priority thật và stale version 409. Form và cách hiển thị lỗi 409 có hồi quy; hai PATCH trong bộ business do API client kiểm thử gửi, chưa chạy riêng thao tác đổi priority bằng UI live. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Owner tham chiếu:** FE1 · **Assignee thực tế:** DuYB4ng · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/fe-e4-incidents` (13/12/2026); `IncidentFormDialog` (edit) & `ChangePriorityDialog`. · **Branch gợi ý:** `feature/fe-s4.3-incident-update`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A4, S7.2-BE.

**Blocker / owner / handoff:** Đã nối `PATCH /incidents/:id` và `PATCH /incidents/:id/priority` kèm khóa lạc quan `version` và bắt lỗi `409 CONCURRENT_MODIFICATION`.

**UI Status:** DONE · **Integration Status:** IN_PROGRESS

**Evidence preview trước đồng bộ — 10/12/2026:** Form chỉnh sửa đúng hồ sơ đang chọn (loại, mô tả, địa điểm, tọa độ); đổi ưu tiên kèm lý do. Nhánh `feature/fe-operator-ui`; PR: —; assignee cá nhân chưa xác nhận. Chỉ tải fixture khi chủ động chọn `?preview=1` với phiên OPERATOR, không fallback khi API lỗi. Kiểm chứng chung: xem mục “Evidence UI Operator” ở cuối plan. API/integration và DoD vẫn chưa hoàn tất.

**BE handoff cần kiểm tra:** S4.3, S2.3 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] UI cập nhật thông tin và đổi ưu tiên theo `allowedActions`, `ReasonDialog` / `ChangePriorityDialog` khi đổi priority.
- [x] Nối PATCH tương ứng; xử lý 409 concurrent modification theo contract.

**Bổ sung UI preview (bằng chứng trước đồng bộ):**

- [x] Có form sửa thông tin/tọa độ hồ sơ đang chọn, đổi ưu tiên kèm lý do theo `allowedActions` fixture; đối chiếu `IncidentScreens.tsx`, `OperatorDialogs.tsx` ngày 14/12/2026. Chưa nghiệm thu mutation, lỗi 409 hoặc dùng chung `ReasonDialog`.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S4.4 — Đóng, hủy, mở lại

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS đóng kèm resolutionNote và hủy kèm lý do qua UI thật; COMMANDER mở lại bằng API thật, trạng thái được đối chiếu. Reopen UI/error/allowedActions có hồi quy, chưa bấm reopen trong browser live riêng. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Owner tham chiếu:** FE1 · **Assignee thực tế:** DuYB4ng · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/fe-e4-incidents` (13/12/2026); `CloseIncidentDialog` + `ReasonDialog`. · **Branch gợi ý:** `feature/fe-s4.4-incident-lifecycle`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A4, A5, S6.1-BE, S6.2-BE, S7.2-BE; S8.1-BE (thông báo đóng).

**Blocker / owner / handoff:** Đã nối `POST /incidents/:id/close`, `/cancel`, `/reopen` (`COMMANDER`) kèm invalidate cache `incidents`, `units`, `map`, `dashboard`, `my-tasks`.

**UI Status:** DONE · **Integration Status:** IN_PROGRESS

**Evidence preview trước đồng bộ — 10/12/2026:** Hộp thoại đóng có kết quả xử lý và hủy có lý do/ảnh hưởng lệnh. Không triển khai REOPEN cho Operator. Nhánh `feature/fe-operator-ui`; PR: —; assignee cá nhân chưa xác nhận. Chỉ tải fixture khi chủ động chọn `?preview=1` với phiên OPERATOR, không fallback khi API lỗi. Kiểm chứng chung: xem mục “Evidence UI Operator” ở cuối plan. API/integration và DoD vẫn chưa hoàn tất.

**BE handoff cần kiểm tra:** S4.4 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Render nút theo `incident.allowedActions`: đóng kèm `resolutionNote`, hủy kèm `ReasonDialog`, mở lại COMMANDER; xác nhận cũng theo allowedActions (S4.1).
- [x] Nối mutations và kiểm tra lỗi nghiệp vụ; refetch trạng thái Incident/Dispatch/Unit.

**Bổ sung UI preview (bằng chứng trước đồng bộ):**

- [x] Preview OPERATOR có đóng kèm kết quả/hủy kèm lý do theo `allowedActions` fixture; ca detail xác minh kết quả đóng bắt buộc PASS ngày 14/12/2026. REOPEN cho COMMANDER chưa có; hộp thoại dùng `OperatorDialogs`.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S4.5 — Timeline

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS timeline đọc logs thật sau close/cancel; REPORTER bị API logs từ chối 403 và không thấy timeline nội bộ. Không sửa/xóa audit logs. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Owner tham chiếu:** FE1 · **Assignee thực tế:** DuYB4ng · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/fe-e4-incidents` (13/12/2026); `IncidentTimeline.tsx`. · **Branch gợi ý:** `feature/fe-s4.5-incident-logs`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A4; S6.1-BE (scope RESPONDER thật).

**Blocker / owner / handoff:** Đã nối `GET /api/v1/incidents/:id/logs` vào `IncidentTimeline`, tự động ẩn khi `role === 'REPORTER'`.

**UI Status:** DONE · **Integration Status:** IN_PROGRESS

**Evidence preview trước đồng bộ — 10/12/2026:** Timeline chỉ đọc trong hồ sơ Operator với dữ liệu minh họa; chưa nối logs API. Nhánh `feature/fe-operator-ui`; PR: —; assignee cá nhân chưa xác nhận. Chỉ tải fixture khi chủ động chọn `?preview=1` với phiên OPERATOR, không fallback khi API lỗi. Kiểm chứng chung: xem mục “Evidence UI Operator” ở cuối plan. API/integration và DoD vẫn chưa hoàn tất.

**BE handoff cần kiểm tra:** S4.5 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Khối Timeline đọc từ `GET /api/v1/incidents/:id/logs` (ẩn với `REPORTER`).
- [x] Xác minh scope thật, không hiển thị timeline nội bộ cho REPORTER.

**Bổ sung UI preview (bằng chứng trước đồng bộ):**

- [x] Có timeline chỉ đọc trong hồ sơ Operator bằng dữ liệu mẫu; source `IncidentScreens.tsx`, ca detail/responsive và chặn preview với vai trò khác PASS ngày 14/12/2026.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

---

## E5 — Units

### S5.1 — Danh bạ lực lượng

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS tạo/sửa Unit bằng UI thật, đọc lại metadata; trạng thái không gán BUSY bằng form metadata. Danh bạ/bộ lọc/phân trang/quyền có hồi quy. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Owner tham chiếu:** FE2 (đề xuất) · **Assignee thực tế:** Người dùng / Codex hỗ trợ · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `development` (gói E5 từ feature/e5-units, chờ người dùng kiểm tra/tự commit); 13/12/2026: lint/typecheck/build, 119 Playwright tests và browser→NestJS→PostgreSQL thật PASS; xem [nghiệm thu E5](../../07-testing/epic5.md) · **Branch gợi ý:** `feature/fe-s5.1-units`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1.

**Blocker / owner / handoff:** Đã sửa F1/F3, batch Dispatch F2; nối API thật đã nghiệm thu local; chờ review/merge và bàn giao. Dialog gợi ý chỉ đọc; giao lệnh là E6.

**UI Status:** DONE · **Integration Status:** VERIFIED (local)

**Evidence preview trước đồng bộ — 10/12/2026:** /units: danh bạ, tìm kiếm/lọc trạng thái, chọn đơn vị, thành viên, form tạo/sửa và bản đồ vị trí gần nhất. Nhánh `feature/fe-operator-ui`; PR: —; assignee cá nhân chưa xác nhận. Chỉ tải fixture khi chủ động chọn `?preview=1` với phiên OPERATOR, không fallback khi API lỗi. Kiểm chứng chung: xem mục “Evidence UI Operator” ở cuối plan. API/integration và DoD vẫn chưa hoàn tất.

**BE handoff cần kiểm tra:** S5.1 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Trang `/units`: danh bạ, AVAILABLE/BUSY/OFFLINE, filter và tạo/sửa theo quyền/API contract.
- [x] Nối API units, không cho đặt BUSY thủ công.

**Bổ sung UI preview (bằng chứng trước đồng bộ):**

- [x] UI `/units?preview=1`: danh bạ AVAILABLE/BUSY/OFFLINE, tìm kiếm/lọc/empty, chọn đơn vị, nhân sự/vị trí, form tạo/sửa mẫu; source `UnitDirectory.tsx`, ca units/responsive PASS ngày 14/12/2026.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S5.2 — Ca trực & tọa độ

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS vào ca, cập nhật GPS thủ công, kết thúc ca qua UI thật; Golden Flow xác minh BUSY khi giao lệnh và AVAILABLE khi hoàn thành. UNIT_HAS_ACTIVE_DISPATCH/scope có hồi quy và backend E2E. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Owner tham chiếu:** FE2 (đề xuất) · **Assignee thực tế:** Người dùng / Codex hỗ trợ · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `development` (gói E5 từ feature/e5-units, chờ người dùng kiểm tra/tự commit); 13/12/2026: lint/typecheck/build, 119 Playwright tests và browser→NestJS→PostgreSQL thật PASS; xem [nghiệm thu E5](../../07-testing/epic5.md) · **Branch gợi ý:** `feature/fe-s5.2-unit-status-location`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, S5.1-BE, A5, S7.2-BE.

**Blocker / owner / handoff:** Đã sửa F1/F3, batch Dispatch F2; nối API thật đã nghiệm thu local; chờ review/merge và bàn giao. Dialog gợi ý chỉ đọc; giao lệnh là E6.

**UI Status:** DONE · **Integration Status:** VERIFIED (local)

**Evidence preview trước đồng bộ — 10/12/2026:** Hộp thoại ca trực AVAILABLE/OFFLINE và tọa độ; vô hiệu hóa ra ca cho mẫu đơn vị BUSY. Nhánh `feature/fe-operator-ui`; PR: —; assignee cá nhân chưa xác nhận. Chỉ tải fixture khi chủ động chọn `?preview=1` với phiên OPERATOR, không fallback khi API lỗi. Kiểm chứng chung: xem mục “Evidence UI Operator” ở cuối plan. API/integration và DoD vẫn chưa hoàn tất.

**BE handoff cần kiểm tra:** S5.2 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Nút bật/tắt ca trực, cập nhật tọa độ thủ công trên `/units`.
- [x] Nối status/location, xử lý UNIT_HAS_ACTIVE_DISPATCH và scope.

**Bổ sung UI preview (bằng chứng trước đồng bộ):**

- [x] Preview có nút/hộp thoại AVAILABLE/OFFLINE và nhập tọa độ, khóa đổi ca cho fixture BUSY; source `OperatorDialogs.tsx`, ca units PASS ngày 14/12/2026. Chưa lưu thay đổi lên BE.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S5.3 — Gợi ý điều phối

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS gợi ý thật trên Incident detail, chọn đúng đơn vị nghiệm thu và giao lệnh; danh sách lấy REST. Nhóm gợi ý, lỗi và đường map có hồi quy; chưa submit dispatch từ map trong browser live riêng. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Owner tham chiếu:** FE1 (modal), FE2 (map) · **Assignee thực tế:** Người dùng / Codex hỗ trợ · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `development` (gói E5 từ feature/e5-units, chờ người dùng kiểm tra/tự commit); 13/12/2026: lint/typecheck/build, 119 Playwright tests và browser→NestJS→PostgreSQL thật PASS; xem [nghiệm thu E5](../../07-testing/epic5.md) · **Branch gợi ý:** `feature/fe-s5.3-unit-suggestions`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, S5.1-BE, A4; S2.3-BE (danh mục cập nhật thật).

**Blocker / owner / handoff:** Đã sửa F1/F3, batch Dispatch F2; nối API thật đã nghiệm thu local; chờ review/merge và bàn giao. Dialog gợi ý chỉ đọc; giao lệnh là E6.

**UI Status:** DONE · **Integration Status:** VERIFIED (local)

**UI Operator — 10/12/2026:** Tái sử dụng DispatchDialog: nhóm gợi ý, khoảng cách, nhiều đơn vị và chỉ dẫn; chưa nối suggestions API. Nhánh `feature/fe-operator-ui`; PR: —; assignee cá nhân chưa xác nhận. Chỉ tải fixture khi chủ động chọn `?preview=1` với phiên OPERATOR, không fallback khi API lỗi. Kiểm chứng chung: xem mục “Evidence UI Operator” ở cuối plan. API/integration và DoD vẫn chưa hoàn tất.

**BE handoff cần kiểm tra:** S5.3, S4.2 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] UI `DispatchDialog` dùng chung (`components/common/DispatchDialog.tsx`).
- [x] Nối `DispatchDialog` trên `/incidents/[id]` và `/map` với `GET /api/v1/units/suggestions?incidentId=...` (nhóm Phù hợp nhất / Đơn vị sẵn sàng khác).

**Bổ sung UI preview (bằng chứng trước đồng bộ):**

- [x] Incident detail preview có gợi ý khoảng cách/chuyên môn từ fixture, chọn nhiều đơn vị và khóa đơn vị không sẵn sàng; ca detail PASS ngày 14/12/2026. Map thường còn chọn một đơn vị kiểu cũ, chưa đồng nhất với detail preview.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

---

## E6 — Dispatch & My Tasks

### S6.1 — Giao lệnh

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS DispatchDialog thật trên Incident detail tạo lệnh 201, Unit BUSY, Responder đọc được đúng task. UNIT_NOT_AVAILABLE/INCIDENT_NOT_DISPATCHABLE có FE hồi quy và backend E2E; đường map dùng cùng dialog nhưng chưa bấm submit live riêng. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Bổ sung ngày 14/12/2026 trên `development` (chưa commit):** Incident detail có nút điều phối theo `allowedActions`, chọn một lực lượng, nhập chỉ dẫn và gọi `POST /dispatches` theo API Contract §3.7. Thành công làm mới incident/logs, lực lượng, map, dashboard và nhiệm vụ; lỗi `UNIT_NOT_AVAILABLE` / `INCIDENT_NOT_DISPATCHABLE` giữ hộp thoại và tải lại dữ liệu. Backend S6.1 chưa có controller tạo lệnh trong repository, nên tích hợp thật đang bị chặn (owner tham chiếu BE4 + BE1); chưa đánh dấu checklist nối cả detail/map hoàn tất.

**Kiểm chứng bổ sung:** Lint, typecheck, build PASS; hai suite `units.spec.ts` và `alert-queue.spec.ts`: 17 ca PASS với API giả lập, bao gồm payload giao một đơn vị/chỉ dẫn, refetch hồ sơ sau thành công và hai lỗi xung đột nghiệp vụ. Chưa xác minh transaction, realtime hoặc giao lệnh với backend thật.

**Owner tham chiếu:** FE1 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/fe-operator-ui` / PR: —; xem Evidence UI Operator. · **Branch gợi ý:** `feature/fe-s6.1-dispatch-create`

**Development dependency:** A5 contract (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A4, A5, S5.1-BE, S7.2-BE.

**Blocker / owner / handoff:** Xem nghiệm thu local 22/12/2026 bên trên; giữ giới hạn AC còn lại và review/merge. Không thay đổi owner triển khai.

**UI Status:** DONE · **Integration Status:** IN_PROGRESS — phạm vi PASS local và giới hạn xem nghiệm thu 22/12/2026; chưa đủ DoD/review/merge.

**UI Operator — 10/12/2026:** Tái sử dụng DispatchDialog trên hồ sơ/map; chọn nhiều đơn vị AVAILABLE, không đổi priority trong modal giao lệnh. Nhánh `feature/fe-operator-ui`; PR: —; assignee cá nhân chưa xác nhận. Chỉ tải fixture khi chủ động chọn `?preview=1` với phiên OPERATOR, không fallback khi API lỗi. Kiểm chứng chung: xem mục “Evidence UI Operator” ở cuối plan. API/integration và DoD vẫn chưa hoàn tất.

**BE handoff cần kiểm tra:** S6.1, S5.3 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Nối `DispatchDialog` trên Incident detail/map với `POST /api/v1/dispatches`; kiểm tra lỗi UNIT_NOT_AVAILABLE, INCIDENT_NOT_DISPATCHABLE.
- [x] Incident detail preview mở `DispatchDialog` chọn nhiều đơn vị/chỉ dẫn và giữ priority; `operator-workspace.spec.ts` PASS ngày 14/12/2026. Chưa tạo lệnh thật; map thường còn chọn một đơn vị.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S6.2 — Thu hồi lệnh

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS cancel dispatch thật kèm lý do, Unit AVAILABLE; bộ bổ sung thực hiện qua dialog Thu hồi của COMMANDER và xác minh detail refetch. Giữ review/merge chưa tick. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Owner tham chiếu:** FE1 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/fe-operator-ui` / PR: —; xem Evidence UI Operator. · **Branch gợi ý:** `feature/fe-s6.2-dispatch-cancel`

**Development dependency:** A5 contract (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A5, S6.1-BE, S7.2-BE.

**Blocker / owner / handoff:** Xem nghiệm thu local 22/12/2026 bên trên; giữ giới hạn AC còn lại và review/merge. Không thay đổi owner triển khai.

**UI Status:** DONE · **Integration Status:** IN_PROGRESS — phạm vi PASS local và giới hạn xem nghiệm thu 22/12/2026; chưa đủ DoD/review/merge.

**UI Operator — 10/12/2026:** Hộp thoại thu hồi riêng theo đơn vị/lệnh được chọn, bắt buộc lý do; chưa gọi API hoặc suy diễn trạng thái. Nhánh `feature/fe-operator-ui`; PR: —; assignee cá nhân chưa xác nhận. Chỉ tải fixture khi chủ động chọn `?preview=1` với phiên OPERATOR, không fallback khi API lỗi. Kiểm chứng chung: xem mục “Evidence UI Operator” ở cuối plan. API/integration và DoD vẫn chưa hoàn tất.

**BE handoff cần kiểm tra:** S6.2 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Hỗ trợ `POST /api/v1/dispatches/:id/cancel` (thu hồi lệnh kèm `ReasonDialog`).
- [x] Preview có nút/hộp thoại thu hồi theo đơn vị/lệnh đang chọn, lý do bắt buộc; source `OperatorDialogs.tsx`, ca detail PASS ngày 14/12/2026. Chưa gọi cancel API/refetch.
- [x] Refetch Incident/Unit/Dispatch sau mutation.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S6.3 — My Tasks, chấp nhận/từ chối

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS list/detail đúng scope, accept và decline kèm lý do qua UI thật; Responder khác đơn vị đọc task trả 403. Responsive/mobile có hồi quy; không dùng fixture trong luồng nghiệm thu. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Owner tham chiếu:** FE2 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/fe-e6-my-tasks`; `route-guard.spec.ts` và `e6-e8-e9.spec.ts` kiểm tra landing, lọc, chi tiết và chấp nhận lệnh.

**Development dependency:** A5 contract (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A5, S6.1-BE, S7.2-BE; S8.1-BE (thông báo từ chối).

**Blocker / owner / handoff:** Xem nghiệm thu local 22/12/2026 bên trên; giữ giới hạn AC còn lại và review/merge. Không thay đổi owner triển khai.

**UI Status:** DONE · **Integration Status:** IN_PROGRESS — phạm vi PASS local và giới hạn xem nghiệm thu 22/12/2026; chưa đủ DoD/review/merge.

**BE handoff cần kiểm tra:** S6.3 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Có landing `/my-tasks` cho `RESPONDER`.
- [x] Xây dựng danh sách nhiệm vụ trên `/my-tasks` và chi tiết `/my-tasks/[id]` (mobile-friendly).
- [x] Nút CHẤP NHẬN, TỪ CHỐI (kèm ReasonDialog); nối list/accept/decline, kiểm tra scope và responsive.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S6.4 — Tiến độ & hoàn thành

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS accept → en-route → on-scene → done qua UI thật kèm resultNote/ảnh R2; Incident IN_PROGRESS → RESOLVED, Unit AVAILABLE, sau đó Operator đóng hồ sơ. Validation/error/retry có hồi quy. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Owner tham chiếu:** FE2 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/fe-e6-my-tasks`; `e6-e8-e9.spec.ts` kiểm tra tiến độ và gửi ảnh minh chứng với API mô phỏng.

**Development dependency:** A5 contract (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, A3, A5, S6.1-BE, S6.3-BE, S3.1-BE, S7.2-BE.

**Blocker / owner / handoff:** Xem nghiệm thu local 22/12/2026 bên trên; giữ giới hạn AC còn lại và review/merge. Không thay đổi owner triển khai.

**UI Status:** DONE · **Integration Status:** IN_PROGRESS — phạm vi PASS local và giới hạn xem nghiệm thu 22/12/2026; chưa đủ DoD/review/merge.

**BE handoff cần kiểm tra:** S6.4, S3.1 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Nút ĐANG DI CHUYỂN, ĐÃ ĐẾN HIỆN TRƯỜNG, HOÀN THÀNH (kèm `resultNote` + upload ≤ 5 ảnh). Kiểm thử Playwright với API mô phỏng trên `feature/fe-e6-my-tasks`. Chờ handoff S6.4 để nghiệm thu tích hợp.
- [x] Nối en-route/on-scene/done; kiểm tra upload và refresh trạng thái thật.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

---

## E7 — Realtime & Map

### S7.3 — SocketProvider & đồng bộ

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS handshake thật năm role, transport WebSocket bị đóng có chủ đích rồi nối lại server thật; khóa phiên/logout làm ngắt kết nối. Transport proxy connectToServer chuyển tiếp dữ liệu server, không phát event nghiệp vụ giả. Dedupe/debounce/refetch burst có hồi quy; ca JWT expiry thật còn FAIL ở S1.3, vì vậy giữ Integration IN_PROGRESS và checkbox tích hợp tổng chưa tick. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Owner tham chiếu:** FE2 · **Assignee thực tế:** Người dùng / Codex hỗ trợ · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `development` / PR: —; tiếp tục Epic 7 ngày 15/12/2026, chưa commit/review/merge; nền provider `2b385d9`, `b0b5de1`. · **Branch gợi ý:** `feature/fe-s7.3-execution`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** S7.1-BE, S7.2-BE; S1.2-BE, S1.3-BE.

**Blocker / owner / handoff:** Backend S7.2 đã có routing/test local, handoff PARTIAL. Browser đã kiểm bằng API và frame Engine.IO/Socket.IO giả lập qua Playwright; backend kiểm JWT/HTTP/Socket/PostgreSQL thật riêng. Còn nghiệm thu browser ↔ backend thật trên cùng môi trường và review/merge; không nâng Integration Status VERIFIED.

**UI Status:** DONE — code provider/handler theo plan · **Integration Status:** IN_PROGRESS

**BE handoff cần kiểm tra:** S7.1, S7.2, S1.2, S1.3 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Tạo `src/lib/socket.ts` & `src/providers/SocketProvider.tsx` kết nối bằng access token, cập nhật trạng thái kết nối vào `ui.store.ts`.
- [x] Implement `src/lib/realtime/event-handlers.ts`: khử trùng lặp Set 50 `eventId`, debounce 300ms khi `invalidateQueries`, tự động refetch toàn bộ khi reconnect (`NFR-06`).
- [x] Gộp khóa cha/con để detail không refetch hai lần trong cùng đợt, giữ timer theo từng nhóm dữ liệu để sự kiện Unit liên tục không trì hoãn Alert; invalidate danh sách Dispatch liên quan, xóa invalidation chờ khi connect trước refetch toàn bộ.
- [ ] Kiểm tra handshake, reconnect, dedupe/debounce, refetch và disconnect với BE thật; không coi code provider là nghiệm thu.

**Evidence 15/12/2026 (chung S7.3/S7.4):** Windows, Node.js 24.12.0, pnpm 10.34.9; production Next build, Chromium Playwright, port 3100. PASS `pnpm lint`, `pnpm typecheck`, `pnpm build`. `pnpm test` toàn bộ PASS 150/150; sau hoàn thiện timer theo từng nhóm và thêm ca Unit stream, chạy lại lint/typecheck/build và `pnpm exec playwright test test/map-realtime.spec.ts test/realtime-and-permissions.spec.ts test/socket-session.spec.ts` PASS 15/15. `map-realtime` kiểm 101 bản ghi qua 2 trang, loading/error/empty/retry không fallback fixture, link hồ sơ, nhận trùng 10 lần chỉ tải lại một đợt, bỏ marker CLOSED, reconnect refetch cập nhật bị lỡ và `unit.updated`. Toàn bộ 150 ca gồm map Operator, report/GPS, area map Reporter, responsive và route guard. API/phiên/tile/frame socket giả lập ở browser; không khẳng định đã nối browser với DB thật. Các lần đầu không khởi chạy được Chromium do thiếu browser; đã cài browser đúng phiên bản và chạy lại. Backend độc lập: 148/148 E2E PostgreSQL/HTTP/Socket thật, tham chiếu S7.2-BE.

**Bàn giao Git 15/12/2026 (chung S7.3/S7.4):** Người dùng yêu cầu commit/push lên `development`. Đã đồng bộ `origin/development` tại `fbcd000` (PR #31); chạy lại `pnpm lint`, `pnpm typecheck`, `pnpm build` và toàn bộ `pnpm test` PASS 156/156 trên production build port 3100. Commit bàn giao: xem Git log `feat(realtime): complete E7 event routing and map synchronization`; không có PR riêng hoặc review/nghiệm thu tích hợp thật, giữ Story/Integration Status IN_PROGRESS. File `frontend/package-lock.json` ngoài phạm vi không đưa vào commit.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency; kiểm phần độc lập, giới hạn tích hợp thật ghi ở evidence.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`; Playwright theo evidence 15/12/2026.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S7.4 — Leaflet Map

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS map Leaflet đọc API thật; bộ bổ sung chọn Incident nghiệm thu từ danh sách, mở tóm tắt và link đúng hồ sơ. Reporter dùng browser GPS giả lập tọa độ thiết bị và area-map không vượt scope vận hành; kiểm responsive 1440/390/320px. Không khẳng định GPS thiết bị vật lý hoặc tile bên ngoài luôn ổn định. Yêu cầu community incidents cho REPORTER vẫn cần contract/scope được duyệt, không mở rộng quyền ở lượt này. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Yêu cầu vị trí sự cố gần REPORTER — 21/12/2026, `feat/fe-ui`, Codex:** Người dùng giao hiển thị địa điểm có sự cố và khoảng cách so với vị trí mình. Đã đối chiếu API Contract §3.5 và roles-permissions §2/§4: REPORTER hiện chỉ đọc Incident liên quan báo cáo của mình; chưa có contract bản đồ cộng đồng. Đang chờ người dùng chốt phạm vi: (1) sự cố cộng đồng lân cận, chỉ công khai vị trí/loại/mức độ/trạng thái, cần thống nhất và cập nhật contract/quyền theo AGENTS trước khi triển khai; hoặc (2) chỉ sự cố own, giữ hợp đồng hiện hữu. Màn hình dự kiến hiển thị ghim thật, danh sách khoảng cách đường chim bay, lọc bán kính, phân biệt vị trí GPS với tâm do người dùng chọn. Chưa mở thêm quyền, endpoint hoặc dùng dữ liệu giả để hoàn tất yêu cầu này. Đây là blocker phạm vi của follow-up, không tự đổi trạng thái/owner Story.

**Follow-up logo — 21/12/2026, `feat/fe-ui`, Codex:** Bổ sung header cho `DashboardSidebar` tại `/map`, hiển thị Shield/SafeOps/SECURITY OPERATIONS bằng style map hiện có, liên kết về trang mặc định theo role. Shared Sidebar nhận header tùy chọn; các màn hình khác giữ cấu hình hiện hữu. PASS lint/typecheck/build và kiểm UI/API thật light/dark tại 1440/900/390/320px: logo trong sidebar desktop và drawer mobile, không tràn ngang/lỗi JS. Evidence chung với follow-up S3.3: [`live-report.json`](../../../output/map-alert-layout/live-report.json). Chưa commit/PR/merge hoặc thay trạng thái Story.

**Follow-up 21/12/2026 — `feat/fe-ui`, Codex:** DashboardMap tái sử dụng `mapDataApi` và query key của `/map`, đọc đủ trang Incident/Unit, nhận AbortSignal và loại CLOSED/CANCELLED. Không còn giới hạn trang đầu 100 bản ghi; giữ scope từ backend và bỏ mô tả giới hạn cũ. Evidence chung với S9.1 tại mục “Sửa 6 mục ưu tiên — 21/12/2026”; chưa commit/review/merge.

**Xử lý conflict PR — 17/12/2026:** Người dùng yêu cầu đồng bộ `origin/development` (`6c32e38`) vào `fix/fe-operator-ui` (`3cca861` trước merge). Giải quyết ba file conflict: plan FE giữ follow-up UI cùng metadata/evidence hợp lệ từ development; `LeafletCanvas` giữ wrapper tới canvas chung đã cải tiến; `useOperatorMap` kết hợp mapping chung/thẻ chi tiết mới với service tải đủ trang dữ liệu, loại CLOSED/CANCELLED và page clamp của development. Giữ link hồ sơ thật và realtime từ development, cụm trùng tọa độ/chấm ngoài khung hình và cải tiến các màn hình trên nhánh fix. Điều chỉnh CSS footer áp dụng cho cả link/button, test Xem chi tiết theo role link. Cài bốn package theo frozen lockfile (có `@nestjs/schedule` mới); không sửa contract/schema/permission/status/owner. PASS: frontend lint/typecheck/build; backend lint/build, 16 suite/86 test sau đồng bộ dependency; frontend hồi quy 58/59 ca đạt lượt đầu (1.8m), ca còn lại dùng selector button cũ cho link hồ sơ, sửa selector và chạy lại toàn bộ 17 ca Map + Map realtime PASS (26.8s). Các ca khác gồm hàng đợi, form manual/address, ảnh Responder, preview và realtime/RBAC với API/Socket/tile giả lập. Config/server kiểm thử tạm cổng 3108 đã dọn. NOT RUN: DB/R2/API/Socket thật, CI/review/merge PR; source PR do người dùng tạo, không suy diễn số PR hoặc trạng thái CI.

**Follow-up thẻ chi tiết và chấm ngoài khung hình — 17/12/2026:** Người dùng giao tiếp trên `fix/fe-operator-ui`, Codex thực hiện; chưa commit/PR. Thẻ tóm tắt rộng tối đa 440px trên desktop, chữ/nút lớn hơn, nội dung cuộn và footer cố định trong thẻ; mobile giữ kích thước trong viewport. Thay ảnh minh họa bằng mô tả thật, loại sự cố, tọa độ, người báo cáo, cập nhật gần nhất, lệnh/lực lượng và trạng thái điều phối, kết quả/lý do hủy nếu API trả về; thời gian theo Asia/Ho_Chi_Minh, giữ allowedActions và báo đang tải chi tiết. Bản đồ chung thêm chấm chỉ hướng cho sự cố nằm ngoài khung nhìn, màu theo ưu tiên, gộp các chấm gần nhau và hiển thị số lượng; bấm chấm đơn định vị/mở tóm tắt, chấm nhóm định vị/mở danh sách. Tính lại khi kéo/zoom/resize và theo bộ lọc hiện tại, tránh vùng thẻ đang mở. PASS: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm build`, `git diff --check`; 14/14 ca `operator-map.spec.ts` (29.4s), có nội dung chi tiết API giả lập, định vị từ ngoài viewport và filter tại 1440/390px, regression cụm/zoom/units/basemap/mobile. Production build cổng 3108, Auth/API/tile mock; config tạm `output/map-review.config.cjs` và server đã dọn. NOT RUN: nghiệm thu API/Socket thật, review/merge; không nâng status Story hoặc sửa owner tham chiếu.

**Follow-up sự cố trùng địa điểm — 17/12/2026:** Người dùng giao sửa trên `fix/fe-operator-ui`; người thực hiện phần này: Codex, chưa commit/PR. Bấm cụm mở dialog liệt kê đồng thời các sự cố trong cụm (mã, tiêu đề, mức ưu tiên, trạng thái, vị trí), chọn từng mục mở tóm tắt hiện hữu. Giữ các sự cố trùng tọa độ thành cụm có thể chọn ngay cả ở zoom 19, tắt Gom cụm hoặc chọn một sự cố. Danh sách dựa trên dữ liệu/bộ lọc hiện tại, dùng badge chung; không đổi API/event/permission. PASS: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm build`, `git diff --check`; 11/12 ca `operator-map.spec.ts` đạt lượt đầu, ca mới trùng tọa độ lỗi thao tác test bấm zoom sau khi đã chạm giới hạn. Sửa test chờ từng mức zoom, chạy lại riêng ca đó PASS (7.6s), gồm desktop 1440/mobile 390px, zoom tối đa, tắt gom cụm và chọn cả hai sự cố. Playwright chạy production build cổng 3108, Auth/API/tile giả lập với config tạm `output/cluster-review.config.cjs` để tránh teardown Windows; config/server được dọn sau kiểm tra. NOT RUN: nghiệm thu API/Socket thật, review/merge. Giữ nguyên trạng thái Story và owner tham chiếu.

**Follow-up dùng chung với Dashboard — 15/12/2026:** Theo yêu cầu tái sử dụng bản đồ thật ở S9.1, chuyển LeafletCanvas implementation/styles sang `components/common/OperationalMapCanvas.*`; wrapper cũ vẫn export component cho `/map`. Mapping Incident/Unit chuyển sang `lib/map/live-map.ts`, tâm bản đồ sang `lib/map/config.ts`; common không import fixture/feature CSS. Dashboard mới dùng cùng implementation với tùy chọn fitOnLoad, `/map` giữ hành vi cũ. Evidence: lint/typecheck/build và các ca Map regression (10/11 lượt chung + ca geometry chạy lại PASS), marker/cluster/units/basemap/fallback/mobile. Không đổi hợp đồng realtime hoặc trạng thái nghiệm thu Story.

**Owner tham chiếu:** FE2 (map), FE1 (report) · **Assignee thực tế:** Người dùng / Codex hỗ trợ · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `development` / PR: —; tiếp tục Epic 7 ngày 15/12/2026, chưa commit/review/merge; xem evidence S7.3 và lịch sử UI bên dưới. · **Branch gợi ý:** `feature/fe-s7.4-execution`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** S4.2-BE, S5.1-BE, S7.3, S7.2-BE.

**Blocker / owner / handoff:** Code `/map` dùng các API scoped hiện có, không tạo endpoint hoặc thay quyền. Còn nghiệm thu browser ↔ backend thật cùng môi trường, tile qua mạng thực và review/merge; phụ thuộc handoff S7.2/S4.2/S5.1. Không sửa luồng fixture `/map?preview=1`.

**UI Status:** DONE — luồng thường gọi API, có loading/error/empty/success · **Integration Status:** IN_PROGRESS

**UI Operator — 10/12/2026:** /map?preview=1: Leaflet/OSM, marker sự cố/lực lượng, lọc và đồng bộ chọn ghim/danh sách; map cũ giữ ở chế độ thường. Nhánh `feature/fe-operator-ui`; PR: —; assignee cá nhân chưa xác nhận. Chỉ tải fixture khi chủ động chọn `?preview=1` với phiên OPERATOR, không fallback khi API lỗi. Kiểm chứng chung: xem mục “Evidence UI Operator” ở cuối plan. API/integration và DoD vẫn chưa hoàn tất.

**BE handoff cần kiểm tra:** S4.2, S5.1, S7.1, S7.2 (Backend Plan §0.8).

**Điều chỉnh điều hướng và bảng giám sát — 14/12/2026:** Theo yêu cầu người dùng, mục Lực lượng ở sidebar `/map` mở `/units`, không đổi tab trong bản đồ. Thêm nút Đóng/Mở giám sát sự cố; desktop/tablet giãn bản đồ khi ẩn bảng, giữ bộ lọc/tab/ghim; mobile đóng về bản đồ, mở lại qua nút Danh sách; Ctrl+K mở bảng và focus ô tìm kiếm. Nhánh `feature/fe-operator-ui`, chưa commit/PR. PASS: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm build`; 4 ca Playwright chọn lọc PASS (điều hướng `/units`, đóng/mở giữ trạng thái tại 1440/900px, ghim/danh sách, mobile 320/390px) trên production build port 3104, phiên và tile mock. Chưa chạy toàn bộ E2E hoặc nghiệm thu API thật; giữ nguyên trạng thái Story.

**Điều chỉnh nền bản đồ — 14/12/2026:** Theo yêu cầu người dùng, `/map` chỉ còn hai lựa chọn Đường phố (mặc định, OpenStreetMap) và Vệ tinh (Esri World Imagery); bỏ Chiến thuật/Tối giản và CSS liên quan. Khi tải tile lỗi, hiển thị thông báo và nút chuyển sang nền còn lại. Nhánh `feature/fe-operator-ui`, chưa commit/PR. PASS: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm build`; 4/4 Playwright chọn lọc (chuyển nền, lỗi tile, chọn ghim/danh sách, mobile 320/390px) trên production build port 3103, phiên OPERATOR và tile mock. Lượt đầu 3/4 do ảnh đường phố đã tải được tái sử dụng; sửa test lỗi tile để reload sau khi chặn mạng, chạy lại 4/4 PASS. Chưa nghiệm thu ảnh vệ tinh qua mạng thực hoặc API nghiệp vụ; giữ nguyên trạng thái Story.

**Tích hợp Epic 7 — 15/12/2026:** `/map` tải đủ các trang `GET /incidents` và `GET /units`, loại CLOSED/CANCELLED và Unit thiếu tọa độ, truyền AbortSignal, giữ bộ lọc/ghim khi dữ liệu cập nhật; phân trang hiển thị co về trang hợp lệ khi danh sách giảm. Dùng query keys thuộc Incidents/Units để nhận invalidation hiện có; lấy `allowedActions` từ detail Backend, giữ summary theo list mới để không hiện trạng thái cũ. Bổ sung link `/incidents/[id]` và ConnectionBanner; tách cấu hình map khỏi fixture. Không đổi tâm mặc định TP.HCM và ngoại lệ UTH của Reporter. Evidence chung tại S7.3; browser dùng API/transport giả lập, chưa nghiệm thu browser–backend thật.

**Technical / UI / API Checklist:**

- [x] Bản đồ Leaflet `/map` (dynamic `ssr: false`, tâm TP.HCM `[10.7625, 106.6600]`, gom cụm marker, bộ lọc cục bộ).
- [x] `/map` thường: chọn ghim/danh sách, gom/tách cụm, zoom/fit, bật/tắt lực lượng; Đường phố/Vệ tinh và lỗi tile; đóng/mở giám sát giữ bộ lọc, sidebar Lực lượng mở `/units`. 11 ca `operator-map.spec.ts` PASS ngày 14/12/2026 với Auth/tile giả lập.
- [x] `/map?preview=1` lọc/chọn ghim đồng bộ danh sách; Reporter `/area-map` GPS/chọn vùng/về UTH và lỗi tile; ca responsive và `reporter-area-map` PASS ngày 14/12/2026.
- [x] Nối code `/map` với API `incidents` mở + `units`, tự refetch qua SocketProvider; kiểm ở browser bằng API/transport giả lập theo evidence S7.3.
- [x] Marker/popup có link hồ sơ thật; kiểm Reporter GPS/chọn vị trí, responsive và route guards bằng Playwright.
- [x] Nghiệm thu scope, marker/popup/link chi tiết và report/GPS trên browser nối backend thật trong cùng môi trường theo AC.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency; kiểm phần độc lập, còn scope/API/Socket thật ở cùng môi trường.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`; Playwright theo evidence S7.3 ngày 15/12/2026.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

---

## E8 — Notifications & SLA

### S8.2 — Thông báo cá nhân

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS notification hoàn thành thật của Reporter mở đúng report/kết quả xử lý; inbox mark-all-read lưu DB, count về 0, đọc thông báo role khác trả 403. Bộ bổ sung mở inbox đủ năm role; dropdown/phân trang/chọn nhiều/lỗi/retry có hồi quy. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Follow-up bố cục theo GitHub — 21/12/2026, `feat/fe-ui`, Codex:** Theo ảnh tham chiếu người dùng, thiết kế lại inbox cho cả REPORTER/OPERATOR/RESPONDER/COMMANDER/ADMIN bằng cùng `NotificationsContent`, giữ shell/menu theo role. Cột thư mục Hộp thư/Chưa đọc/Đã đọc, thanh lọc/tìm kiếm/sắp xếp/nhóm ngày, danh sách dạng hàng trong một khung, dấu chưa đọc, checkbox và ngày giờ bên phải trên desktop. Mobile đưa thư mục lên trên, các thanh công cụ xuống hàng và ngày giờ vào nội dung; hỗ trợ light/dark. Reporter giữ tên/mã/vị trí báo cáo bằng preview gọn và resolver link lịch sử, role khác giữ link được kiểm tra quyền. Lọc đã đọc dùng `isRead=true` đã có trong API Contract §4.7; tìm tiêu đề/nội dung/link và đổi thứ tự áp dụng cho trang hiện tại, có nhãn rõ. Chọn nhiều mục chỉ gọi PATCH read cho các mục chưa đọc đang hiện; lỗi một phần vẫn invalidate/count/refetch, giữ các mục chưa thành công để thử lại. Mark-all dùng endpoint hiện có; không thêm Saved/Done giả, endpoint/schema/permission hoặc fixture trong production.

**Evidence bố cục GitHub:** PASS `corepack pnpm --dir frontend lint`, `typecheck`, `build`, `git diff --check`. PASS 29/29 Playwright bằng `corepack pnpm --dir frontend exec playwright test --config ../output/github-inbox/tests.config.cjs notifications-inbox.spec.ts reporter-notifications.spec.ts frontend-priorities.spec.ts e6-e8-e9.spec.ts` (Auth/API giả lập): 5 role × sáng/tối × 1440/320px, bộ lọc thật theo contract, nhóm ngày theo Asia/Ho_Chi_Minh, tìm/sắp xếp trong trang, chọn theo kết quả đang hiển thị, partial failure/retry, mark-all, hồi quy dropdown và mở report/legacy link. PASS kiểm UI với đăng nhập seed bình thường cho cả 5 role, API Nest/PostgreSQL thật tại `localhost:3000`, sáng/tối và 1440/390px (20 tổ hợp), lấy danh sách và lọc `isRead=true` thành công, không lỗi JS/tràn ngang; không ghi notification trong lượt live. Evidence: [`test-report.json`](../../../output/github-inbox/test-report.json), [`live-report.json`](../../../output/github-inbox/live-report.json), screenshots theo role/theme/width cùng thư mục. Chưa commit/PR/merge, không nâng Story/DoD DONE.

**Follow-up liên kết lịch sử — 21/12/2026, `feat/fe-ui`, Codex:** Người dùng báo vẫn chỉ thấy ngày giờ. SELECT chỉ đọc trên DB local xác nhận hai thông báo cũ của tài khoản được báo có `body = null`, link dạng `/reports/{incidentId}`, mỗi Incident liên kết đúng một Alert thuộc tài khoản. Lượt kiểm trước chỉ bao phủ link `/{alertId}`, chưa xử lý dạng này. Inbox và dropdown hiện hiển thị tên, mã, vị trí báo cáo; resolver dùng `/alerts/my-reports` theo scope own và phân trang đủ để tìm theo Alert ID hoặc Incident ID trong link lịch sử. Một kết quả mở đúng `/{alertId}`; nhiều kết quả mở dialog chọn; không tìm thấy/lỗi có phản hồi rõ và có thể thử lại. Không sửa DB, endpoint, quyền hoặc fallback fixture.

**Evidence follow-up liên kết lịch sử:** PASS `corepack pnpm --dir frontend lint`, `typecheck`, `build`, `git diff --check`; PASS 37/37 ca liên quan bằng `corepack pnpm --dir frontend exec playwright test --config ../output/notification-legacy/tests.config.cjs reporter-notifications.spec.ts reports.spec.ts reporter-layout.spec.ts frontend-priorities.spec.ts e6-e8-e9.spec.ts`. Bao phủ thông báo đã/chưa đọc, root Alert link, legacy Incident link, preview, sidebar/mobile, dropdown, tra trang tiếp theo, nhiều/không có kết quả và lỗi lookup/retry. PASS smoke đăng nhập seed Reporter bình thường, đọc Reports/Incident qua Nest/PostgreSQL thật, xem preview và mở detail desktop/mobile; riêng link thông báo được chuyển thành `/reports/{incidentId}` trong response browser để tái hiện lịch sử, không ghi DB. Chưa đăng nhập browser bằng tài khoản riêng của người dùng. Evidence: [`test-report.json`](../../../output/notification-legacy/test-report.json), [`live-report.json`](../../../output/notification-legacy/live-report.json), screenshots cùng thư mục. Giữ trạng thái Story/DoD; chưa commit/PR/merge.

**Follow-up sidebar và mở chi tiết — 21/12/2026, `feat/fe-ui`, Codex:** Route `/notifications` ghép shell tại app: REPORTER dùng `ReporterShell` đầy đủ mục điều hướng, active Thông báo, collapse/drawer như các trang Reporter; role khác giữ AppShell. Tách `NotificationsContent` để không import chéo feature. Sửa bộ kiểm tra link chặn nhầm `/{alertId}`: chỉ REPORTER được mở root UUID hợp lệ, vẫn chặn external/encoded slash/đường dẫn không hỗ trợ; áp dụng cho inbox và dropdown. Bấm thông báo đã đọc vẫn mở chi tiết; chưa đọc được mark read trước khi mở. PASS 37/37 Playwright, lint/typecheck/build và kiểm UI/API thật trên desktop/mobile. Evidence: [`test-report.json`](../../../output/reporter-inbox/test-report.json), [`live-report.json`](../../../output/reporter-inbox/live-report.json). Giữ Story/DoD chưa nghiệm thu đầy đủ, chưa commit/PR/merge.

**Follow-up 21/12/2026 — `feat/fe-ui`, Codex:** ReporterShell dùng `useNotificationCount(user.id)` và `NotificationDropdown` chung; chuông dùng unread thật, mục Thông báo mở `/notifications`, bỏ dialog hướng dẫn thay inbox. Dropdown có loading/error/retry/empty/list, đọc thông báo và làm mới count theo API hiện có. Evidence chung: mục “Sửa 6 mục ưu tiên — 21/12/2026”; chưa commit/review/merge, không nâng Story DONE.

**Owner tham chiếu:** FE2 (đề xuất) · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/fe-e6-my-tasks`; `e6-e8-e9.spec.ts` kiểm tra lọc, đánh dấu đã đọc và cập nhật chuông.

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1; S8.1-BE (notification thật).

**Blocker / owner / handoff:** Xem nghiệm thu local 22/12/2026 bên trên; giữ giới hạn AC còn lại và review/merge. Không thay đổi owner triển khai.

**UI Status:** DONE · **Integration Status:** IN_PROGRESS — phạm vi PASS local và giới hạn xem nghiệm thu 22/12/2026; chưa đủ DoD/review/merge.

**Evidence preview trước đồng bộ — 10/12/2026:** /notifications: lọc chưa đọc, phân trang, đánh dấu từng mục/tất cả trong bộ xem thử; chưa lưu DB. Nhánh `feature/fe-operator-ui`; PR: —; assignee cá nhân chưa xác nhận. Chỉ tải fixture khi chủ động chọn `?preview=1` với phiên OPERATOR, không fallback khi API lỗi. Kiểm chứng chung: xem mục “Evidence UI Operator” ở cuối plan. API/integration và DoD vẫn chưa hoàn tất.

**BE handoff cần kiểm tra:** S8.2, S8.1 (Backend Plan §0.8).

**Điều chỉnh UI — 14/12/2026:** Theo yêu cầu người dùng, bỏ mục “Thông báo” khỏi sidebar OPERATOR; mở `/notifications` bằng chuông Header, giữ `?preview=1` trong bản xem thử. Nhánh `feature/fe-operator-ui`, chưa commit/PR. PASS: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm build`; Playwright `notifications paginate and mark read locally` 1/1 với phiên OPERATOR mock trên production build tại port 3100 (cấu hình tạm không khởi động lại server). Lượt test đầu FAIL do selector tên chuông thiếu số đếm; đã sửa selector và chạy lại PASS. Chưa chạy toàn bộ E2E hoặc nghiệm thu API thật; giữ nguyên trạng thái Story.

**Technical / UI / API Checklist:**

- [x] Chuông Header, unread-count và danh sách thả xuống.
- [x] Trang `/notifications`: Danh sách thông báo phân trang, đánh dấu đã đọc từng mục & đánh dấu tất cả đã đọc. Chuông hiển thị số chưa đọc và mở trang thông báo theo handoff.
- Kiểm thử Playwright trên `feature/fe-e6-my-tasks` dùng phản hồi mô phỏng. Cần xác nhận bộ lọc `isRead=false` và payload `{ count }` khi Backend bàn giao S8.2.

**Bổ sung UI preview (bằng chứng trước đồng bộ):**

- [x] Chuông Header Operator mở `/notifications`, giữ `?preview=1`, bỏ mục Thông báo trùng trong sidebar; ca notifications PASS ngày 14/12/2026. Chưa có unread-count API/dropdown thật.
- [x] UI `/notifications?preview=1`: phân trang, lọc chưa đọc, đánh dấu từng mục/tất cả bằng state local; source `OperatorNotifications.tsx`, ca notifications PASS ngày 14/12/2026. Chưa lưu DB.
- [x] Nối notifications API, kiểm tra scope own và refetch.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S8.3 — Cảnh báo SLA

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS cron thật cho Alert CRITICAL: chờ đủ hạn tự nhiên, confirmSlaBreachedAt được lưu và UI hiện Quá hạn SLA. Bộ bổ sung kiểm event thật tự cập nhật badge/banner và gọi Web Audio sau user gesture. Test đếm oscillator gọi API âm thanh, không chứng minh loa vật lý nghe được; nghe/âm lượng thiết bị cần kiểm tay. Không sửa đồng hồ, TTL, cron hay timestamp dữ liệu. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Follow-up 21/12/2026 — `feat/fe-ui`, Codex:** AlertQueue hiển thị badge từ `confirmSlaBreachedAt` của REST cho Alert NEW, không tự suy diễn breach từ thời gian chờ. Thêm nút bật/tắt âm báo cho OPERATOR/COMMANDER qua thao tác người dùng; Web Audio phát khi nhận SLA/CRITICAL, hạn chế âm chồng khi burst. CRITICAL có banner, tự bỏ khi Alert được xử lý; banner/âm báo được dọn khi kết thúc phiên. Toast được đặt dưới header sau khi live review phát hiện che nút âm báo. Evidence chung: mục “Sửa 6 mục ưu tiên — 21/12/2026”; nghiệm thu cron SLA thật và khả năng nghe trên thiết bị vẫn cần riêng, chưa nâng Story DONE.

**Owner tham chiếu:** FE2 (đề xuất) · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/fe-operator-ui` / PR: —; xem Evidence UI Operator. · **Branch gợi ý:** `feature/fe-s8.3-sla`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A3 nếu nghiệp vụ yêu cầu log, S8.1-BE, S7.2-BE; dữ liệu Alert/Incident thật.

**Blocker / owner / handoff:** Xem nghiệm thu local 22/12/2026 bên trên; giữ giới hạn AC còn lại và review/merge. Không thay đổi owner triển khai.

**UI Status:** DONE · **Integration Status:** IN_PROGRESS — phạm vi PASS local và giới hạn xem nghiệm thu 22/12/2026; chưa đủ DoD/review/merge.

**UI Operator — 10/12/2026:** Hiển thị mẫu vi phạm SLA ở danh sách/hồ sơ/map và thông báo (Statistics đã gỡ theo follow-up 13/12/2026); chưa nghiệm thu sự kiện SLA thật. Nhánh `feature/fe-operator-ui`; PR: —; assignee cá nhân chưa xác nhận. Chỉ tải fixture khi chủ động chọn `?preview=1` với phiên OPERATOR, không fallback khi API lỗi. Kiểm chứng chung: xem mục “Evidence UI Operator” ở cuối plan. API/integration và DoD vẫn chưa hoàn tất.

**BE handoff cần kiểm tra:** S8.3, S7.2 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Phát âm báo/banner đỏ khi nhận `sla.breached` hoặc cảnh báo `CRITICAL` theo plan gốc; xác nhận nguồn event với BE.
- [x] Có badge/cảnh báo SLA trên danh sách/hồ sơ Operator, Dashboard và thông báo bằng fixture; đối chiếu source và ca Dashboard/Operator ngày 14/12/2026.
- [x] Cập nhật badge/cảnh báo SLA bằng API/sự kiện thật; nghiệm thu âm báo/banner theo yêu cầu.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

---

## E9 — Dashboard & Statistics

### S9.1 — Dashboard KPI

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS Dashboard thật cho ADMIN/COMMANDER/OPERATOR: bốn KPI hiển thị và overview trả số thật, không dữ liệu mẫu. List/map đọc cùng API; loading/error/empty và responsive có hồi quy. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Follow-up 21/12/2026 — `feat/fe-ui`, Codex:** Sửa SOS theo role (S1.5), đồng bộ Dashboard map với dữ liệu đủ trang của `/map` (S7.4). KPI hiện đã gọi `/statistics/overview` từ code merge trước; mô tả KPI fixture ngày 15/12 bên dưới là lịch sử. Evidence chung: mục “Sửa 6 mục ưu tiên — 21/12/2026”; không đổi API hoặc đánh dấu toàn bộ Story DONE.

**Follow-up bảng/bản đồ dữ liệu thật — 15/12/2026:** Người dùng giao thay luồng sự cố mẫu, bỏ phân bố khu vực và dùng bản đồ đã tích hợp tại `/map`; nhánh `fix/fe-operator-ui`, chưa commit/PR. Bảng gọi `/incidents` theo page/limit/search/priority, count và pagination từ meta, trạng thái dùng enum thật, số lệnh hoạt động theo API (không dựng tên đơn vị khi list không trả), CSV chỉ xuất trang hiện tại và mở `/incidents/:id` thay dialog/action mẫu. `AreaSummary`/`TacticalMap`/dashboard fixture không còn trong production path của bảng/bản đồ. DashboardMap dùng cùng Leaflet canvas, mapping DTO và styles tự chủ đã tách lên common/lib; đọc tối đa 100 Incident/Unit theo scope API, gom cụm, bật/tắt lực lượng, fit lần đầu, click Incident mở tóm tắt/link chi tiết và chuyển `/map`. Không đổi endpoint/schema/event/permission. Bốn KPI vẫn là mẫu chờ BE S9.1/S9.2, đã gắn nhãn rõ trên UI; không tự tính SLA hoặc giả số tổng từ một trang dữ liệu.

**Evidence follow-up:** PASS FE lint/typecheck/build; Playwright Next production 3107 với Auth/API/tile giả lập: 8 Dashboard + 11 Map scenarios. Lượt chung 18/19 đạt, ca geometry vướng timeout beforeEach khi tải tile; chạy lại riêng ca đó PASS (3.6s), không sửa/disable test hoặc tăng timeout. Chạy bổ sung 2 ca Dashboard desktop/mobile PASS (5.8s) và mobile sau chờ Leaflet PASS (3.8s); screenshot `output/dashboard-live-{desktop,mobile}.png`. Cấu hình tạm `output/dashboard-review.config.cjs` không quản lý webServer để tránh teardown Windows; config/server được dọn. Chưa nghiệm thu browser → Nest/PostgreSQL/Socket/tile thật; KPI/statistics còn dependency BE4. Không đánh dấu Story/gate DONE.

**Owner tham chiếu:** FE2 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** — · **Branch gợi ý:** `feature/fe-s9.1-statistics-overview`

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, S3.2-BE, S4.2-BE, S5.1-BE; S8.3-BE (SLA thật).

**Blocker / owner / handoff:** Xem nghiệm thu local 22/12/2026 bên trên; giữ giới hạn AC còn lại và review/merge. Không thay đổi owner triển khai.

**UI Status:** DONE · **Integration Status:** IN_PROGRESS — phạm vi PASS local và giới hạn xem nghiệm thu 22/12/2026; chưa đủ DoD/review/merge.

**BE handoff cần kiểm tra:** S9.1, S8.3; S9.2 cho chart dashboard (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] UI `/dashboard`: KPI cards, bảng sự cố, phân bố khu vực, lọc/tìm kiếm/xuất dữ liệu và hộp thoại mẫu; 6 ca `dashboard.spec.ts` PASS ngày 14/12/2026. Route `/` là Reporter.
- [x] Nối `/dashboard` với `GET /api/v1/statistics/overview`, `sla-breached`, `incidents-by-type` sau khi Backend bàn giao S9.1/S9.2.
- [x] Bỏ fixture, giữ layout; xác nhận dữ liệu theo role.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

### S9.2 — Statistics

**Nghiệm thu 22/12/2026 — `feat/fe-ui`, Codex:** PASS /statistics render màn Thống kê & SLA trên checkout hiện tại, ba khoảng Ngày/Tuần/Tháng ở ADMIN/COMMANDER/OPERATOR. Response-times ẩn với OPERATOR (API 403), hiện với ADMIN/COMMANDER; responsive 1440/390/320px. Mô tả route 404 ngày 13/12 là lịch sử, không còn phản ánh bản đang chạy. Evidence/lệnh/môi trường: [nghiệm thu E2E](#nghiệm-thu-e2e--22122026), [bước nghiệp vụ](../../../output/live-acceptance/business-steps.json). Đây là bằng chứng checklist, không tự nâng Story/Epic DONE.

**Owner tham chiếu:** FE2 · **Assignee thực tế:** — · **Status:** IN_PROGRESS

**Branch thực tế / PR / Evidence:** `feature/fe-e6-my-tasks`; `e6-e8-e9.spec.ts` kiểm tra lọc khoảng thời gian và phân quyền chỉ số phản hồi.

**Development dependency:** — (cộng foundation/contract mặc định §0.2).

**Integration dependency (Master §0.9, lấy phần liên quan):** A1, S4.2-BE, S6.4-BE; S8.3-BE (SLA metrics).

**Blocker / owner / handoff:** Xem nghiệm thu local 22/12/2026 bên trên; giữ giới hạn AC còn lại và review/merge. Không thay đổi owner triển khai.

**UI Status:** DONE · **Integration Status:** IN_PROGRESS — phạm vi PASS local và giới hạn xem nghiệm thu 22/12/2026; chưa đủ DoD/review/merge.

**Follow-up — 13/12/2026:** Theo yêu cầu người dùng, gỡ giao diện `/statistics`, bản xem thử biểu đồ/SLA và mục menu “Thống kê & SLA”. Đường dẫn cũ trả trang không tìm thấy, tránh rơi vào dynamic route Reporter. Giữ Dashboard, API và quyền backend. Assignee phần gỡ UI: Codex; branch `feature/fe-operator-ui`, chưa commit/PR; IN_PROGRESS, chưa review/merge. PASS: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm build`, `git diff --check`. Regression Operator/Dashboard: 18/19 PASS; một bài đo sidebar chạy trước khi DOM sẵn sàng, đã bổ sung chờ sidebar hiện và chạy lại 1/1 PASS. Có kiểm tra menu không chứa Statistics và URL cũ hiện not-found; Chromium/Next production 3102, auth/tiles giả lập, config cục bộ `output/statistics-removal.config.ts`. Không đánh dấu Story DONE.

**Đồng bộ checkout hiện tại — 22/12/2026:** Route/menu Statistics đã tồn tại và chạy với API thật; không còn trả 404 như ghi nhận cũ. Chưa xác minh CI hoặc review/merge follow-up.

**BE handoff cần kiểm tra:** S9.2 (Backend Plan §0.8).

**Technical / UI / API Checklist:**

- [x] Trang `/statistics` hiện render `StatisticsScreen` và menu theo role; xác minh browser nối API thật ngày 22/12/2026. Ghi nhận gỡ UI/404 trước đó được giữ dưới dạng lịch sử.
- Kiểm thử Playwright trên `feature/fe-e6-my-tasks` dùng phản hồi mô phỏng. Cần xác nhận tham số `period` và schema phản hồi của charts/SLA khi bàn giao S9.1/S9.2.
- [x] Nối API charts/response-times theo role; kiểm tra filter và dữ liệu rỗng.

**Verification / integration (bổ sung):**

- [x] Đối chiếu AC/error paths, contract và dependency thật; kiểm thử phần độc lập trước nếu cần.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` theo Rule 60 (xác nhận script), `pnpm build`; Playwright khi liên quan.
- [ ] Review/merge PR, kiểm tra tích hợp thật, cập nhật evidence và handoff.

## 10. Cross-story verification & Integration Gates

### Sửa 6 mục ưu tiên — 21/12/2026

**Scope / thực hiện:** Người dùng giao sửa sáu phát hiện từ audit theo thứ tự ưu tiên và review lại. Codex triển khai trên `feat/fe-ui`, nền `66a22b7`; chưa commit/PR/review/merge. Phạm vi S8.2, S1.5/S9.1 (SOS), S8.3, S7.4/S9.1 (Dashboard map), S1.2/S3.2 (Reporter), test Reporter layout. Không sửa contract/schema/permission hoặc bảng tổng hợp Epic.

- [x] Reporter dùng count/dropdown thật, mục Thông báo mở inbox và lời chào lấy tên phiên; bỏ thông tin cố định.
- [x] SOS Dashboard chỉ hiện với OPERATOR/COMMANDER theo quyền mở `/alerts`.
- [x] Badge Alert NEW lấy `confirmSlaBreachedAt` từ REST; âm báo SLA/CRITICAL có bật/tắt qua user gesture, giới hạn burst, dọn khi logout. CRITICAL có banner, được bỏ khi Alert resolved.
- [x] Dashboard map dùng `mapDataApi`/query key chung với `/map`, đọc đủ trang và loại CLOSED/CANCELLED; kiểm tra 101 Incident/Unit qua hai trang bằng API giả lập.
- [x] Sửa selector `.reporter-live-card`, giữ các kiểm tra hành vi của Reporter layout.
- [x] Review phát hiện toast top-right che nút âm báo khi hover; sửa offset desktop/mobile để toast nằm dưới header. Không dùng force-click để bỏ qua lỗi.
- [x] Chốt evidence hồi quy và live sau sửa toast: frontend lint/typecheck/build PASS; toàn bộ 201/201 test PASS, không skip/retry, 4.4 phút. Lệnh: `corepack pnpm --dir frontend test --config=../output/priority-fixes/review.config.cjs`; production Next/Chromium cổng 3108, Auth/API/Socket/tile được mô phỏng theo test. Báo cáo local: [`output/priority-fixes/report.json`](../../../output/priority-fixes/report.json).

**Kiểm tra thật sau sửa:** Next production `http://localhost:3000`, Docker Nest/PostgreSQL đang chạy. Bốn ca live PASS: tên/unread/dropdown/inbox Reporter; SOS ADMIN ẩn và OPERATOR giữ; Dashboard map đọc dữ liệu thật và không tràn ở 1440/768/390/320px; bật âm báo, tạo Alert CRITICAL bằng API thật, nhận Socket thật/phát oscillator, bỏ banner sau dismiss và bấm tắt âm báo khi toast đang hiện. Không có page error trong ba phiên ADMIN/OPERATOR/REPORTER. Bộ dữ liệu `AUDIT-PRIORITY-*` đã DISMISSED, không xóa lịch sử. Báo cáo local: [`live-report.json`](../../../output/priority-fixes/live-report.json).

**Review / giới hạn các lượt đầu:** Ca map bổ sung ban đầu dùng nhầm tên accessible của nút marker; đã sửa đúng tên và kiểm lại. Review live và hồi quy sau đó tái hiện toast che nút âm báo; đã sửa offset. Ca đo vị trí toast ban đầu đọc giữa animation, đã chuyển sang đợi điều kiện hình học đạt; hai ca audio chạy lại PASS, rồi toàn bộ 201 ca PASS trên bản build cuối. Không force-click, skip test hoặc bỏ assertion. Sửa thêm chú thích KPI “PENDING” thành “Chờ xác minh và phân loại”, không đưa trạng thái không tồn tại vào giao diện.

**Giới hạn nghiệm thu:** Browser headless kiểm Web Audio oscillator và UI, không chứng nhận âm thanh phát ra loa vật lý. SLA REST/event mô phỏng không thay thế cron thật. Chưa đủ DoD/CI/review/merge hoặc G0–G4; không nâng Story DONE từ kết quả local.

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

### Giải quyết conflict PR #30 — 14/12/2026

- Phạm vi người dùng giao: giải quyết các file còn conflict khi gộp `origin/development` (`f5dffb2`) vào `feature/fe-operator-ui` (HEAD trước merge `e31860f`). Giữ các file route `app` người dùng đã sửa; không commit/push hoặc hoàn tất merge commit trong lượt này.
- Gộp `DispatchDialog` với đầy đủ `className`/`title` và `readOnly`/`notice`; map dùng API/trạng thái Socket từ development, giữ sidebar chung, Đường phố/Vệ tinh, đóng/mở giám sát và điều hướng `/units`. Dashboard dùng AppShell; permissions giữ quyền từ development và danh sách route không trùng.
- Plan: giữ tiến độ API/evidence từ development, bổ sung bằng chứng preview có nhãn trước đồng bộ. Statistics tiếp tục trả 404 theo yêu cầu gỡ của người dùng; không nâng trạng thái Story/Epic DONE.
- Kiểm thử đầu: 140/146 PASS, 6 FAIL do kỳ vọng trước đồng bộ (Statistics còn biểu đồ, trang thường còn placeholder, chặn preview bằng placeholder và Reporter còn card/progress fixture). Cập nhật kiểm thử theo hành vi đã thống nhất: Statistics 404 và không gọi API; trang thường dùng màn hình/API, preview chỉ opt-in, vai trò khác nhận lỗi scope từ backend; Reporter grid/list giữ bộ lọc/phân trang trên response API giả lập. Không tắt hoặc skip test.
- PASS: `corepack pnpm --dir frontend lint`, `corepack pnpm --dir frontend typecheck`, `corepack pnpm --dir frontend build`; chạy lại toàn bộ Playwright **146/146 PASS** (khoảng 2 phút 36 giây), không retry. Chromium/Next production tại port 3106; Auth/API/Socket/GPS/tile giả lập theo test. Dùng cấu hình tạm tương đương `frontend/playwright.config.ts`, chỉ đổi port và quản lý server bên ngoài; cấu hình đã được dọn sau kiểm tra.
- PASS: không còn marker conflict; `git diff --name-only --diff-filter=U` rỗng và `git diff --cached --check` sạch sau stage các file đã giải quyết. Chưa nghiệm thu BE/R2/Socket thật, chưa xác nhận CI/GitHub và chưa có merge commit mới. Giữ nguyên bằng chứng nghiệm thu lịch sử của các Story.

### Kiểm tra hệ thống thật — 18/12/2026, development sau PR #32

**Phạm vi / môi trường:** Người dùng đã chạy Docker/frontend và yêu cầu kiểm tra lại toàn dự án, đối chiếu Story/Epic FE. Codex kiểm tra `development` tại `9236832`, giữ nguyên phần audit 17/12 chưa commit. Docker `backend-backend-1`/`backend-db-1` là môi trường local, PostgreSQL 16, frontend dev `http://localhost:3000`, API `http://localhost:3001/api/v1`. Không mock trong các kiểm tra live dưới đây; không sửa code sản phẩm, `.env`, contract/schema/permission, owner/status Story, commit hoặc push.

**Sự cố môi trường đã xử lý:** Container backend đang Up nhưng TypeScript lỗi thiếu `@nestjs/schedule`, API đóng kết nối. Đã được phép chạy `docker exec -e CI=true backend-backend-1 pnpm install --frozen-lockfile --ignore-scripts` và restart riêng backend. Cài đúng bốn package từ lockfile, health sau đó HTTP 200. Không migration/seed/reset volume hoặc xóa dữ liệu.

**Kết quả live, evidence quan sát trực tiếp:**

- Đăng nhập UI thật đủ ADMIN/COMMANDER/OPERATOR/RESPONDER/REPORTER bằng tài khoản seed; reload khôi phục phiên, logout qua proxy thật. Socket.IO nhận handshake thật ở cả năm vai trò. 35 lượt đi trang (30 lượt trang chức năng + 5 kiểm tra Statistics/quyền) trên desktop 1440/mobile 390px; không thấy lỗi JavaScript hoặc tràn ngang. Một lượt tile OSM không tải được và UI hiển thị thử lại/giữ ghim; không coi tile mạng ngoài đã được nghiệm thu ổn định.
- 35 lượt đọc REST theo role: 34 HTTP 200; OPERATOR đọc `/statistics/response-times` trả 403 đúng contract, COMMANDER/ADMIN trả 200. Đọc Incident/Unit/User/danh mục/nhiệm vụ/inbox/unread/KPI thật, không fallback fixture.
- Golden Flow hoàn toàn qua UI, bộ dữ liệu `AUDIT-20261218-993640`: Reporter chọn ảnh/gửi báo cáo (upload R2 và create đều 201) → Operator thấy Alert xuất hiện qua Socket không reload → confirm (200) → giao một lực lượng đang AVAILABLE (201) → Responder thấy lệnh không reload, accept/en-route/on-scene (200) → DONE với ảnh R2 (200, 1 ảnh) → Operator thấy thumbnail/ghi chú ảnh Responder tự cập nhật, phóng to được → close Incident (200). Incident kiểm thử `01a287a4-0570-74e0-8023-0975b84e302f` kết thúc CLOSED, Dispatch DONE, Unit trở lại AVAILABLE. Không đổi trạng thái sự cố/lệnh cũ để chạy thử.
- Ảnh private đọc bằng OPERATOR trả 200 `image/png`; REPORTER khác đọc ảnh trên trả 404. Incident DTO của ADMIN không có SĐT Reporter, OPERATOR/COMMANDER có khi dữ liệu hiện hữu cung cấp; Responder trong luồng thử không nhận SĐT. Notification đóng sự cố được tạo cho Reporter; mở notification qua UI gọi PATCH read 200.
- Admin live, bộ dữ liệu `AUDIT-20261218-2130595`: tạo tài khoản từ form (201), sửa thông tin từ form (200), đổi role tài khoản thử qua REST (200), khóa từ UI (200); token cũ và đăng nhập mới của tài khoản thử đều 401 sau khóa. Tạo loại sự cố từ form (201), vô hiệu hóa từ UI (204). Tài khoản/loại thử đã để không hoạt động; giữ lịch sử theo quy chuẩn, không hard delete.
- PASS: frontend lint/typecheck, backend lint và unit test 16 suites/86 tests. Không chạy production build đè `.next` của dev server người dùng đang dùng.
- Hồi quy UI trên Next dev: **178/184 PASS, 6 FAIL, 6 phút**, không retry/skip. Chạy bản sao tạm của 184 test, giữ nguyên assertions, thêm fixture chặn Socket và trả 503 cho API chưa được từng test mock để token giả không chạm backend thật; đây không phải suite gốc chạy nguyên trạng hay kiểm thử tích hợp thật. Lượt chạy nguyên trạng trước đó đã dừng vì token mock gặp API/Socket thật và bị logout. Bốn lỗi selector/mock cũ vẫn tồn tại: `reporter-layout.spec.ts:76` dùng `.reporter-report-card`, ba role trong `route-guard.spec.ts:63` thiếu Incident/Unit mock. Hai lỗi còn lại ở `incident-responder-evidence.spec.ts:141,177`: test mong thấy lỗi của request 503 đầu tiên nhưng snapshot đã hiển thị response thành công/empty của lần đọc sau; cần kiểm tra vòng đời request trên dev và tính ổn định của test, chưa kết luận là lỗi ảnh production. Luồng ảnh R2 thực tế ở trên đã PASS. Không sửa test gốc hoặc ghi toàn bộ suite PASS; test/config/output tạm được dọn sau kiểm tra.

**Khoảng thiếu đã xác nhận / cần thực hiện tiếp:**

| Story      | Hiện trạng sau kiểm tra thật                                                                                                                                                  | Phần còn lại                                                                                                                                                                                            |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S6.2       | Backend có cancel, nhưng UI production và service FE chưa có thu hồi từng lệnh; recall chỉ nằm trong preview.                                                                 | Nút theo quyền/action, ReasonDialog, gọi cancel, xử lý lỗi và refetch. Hủy Incident không thay thế thu hồi một Dispatch.                                                                                |
| S6.3       | Đọc/accept/progress thật hoạt động. FE vẫn lấy một trang `/dispatches/my-tasks`, bỏ meta, lọc trạng thái client.                                                              | Nối phân trang và status query; giới hạn 20 bản ghi/trang có thể bỏ sót nhiệm vụ. Chưa tạo 21 lệnh trên DB thật; vấn đề pagination đã được tái hiện bằng API giả lập ngày 17/12 và code hiện không đổi. |
| S8.2, S1.2 | Inbox và read API thật hoạt động, notification từ Golden Flow được tạo. ReporterShell vẫn hiện chuông 3 dù API unread=0, lời chào An!, chuông/mục Thông báo chỉ mở hướng dẫn. | Dùng user/count thật và nối điểm mở inbox của Reporter, thay thông tin cố định.                                                                                                                         |
| S9.1       | `/statistics/overview` HTTP 200 trả 2 Incident active trong lượt đo, Dashboard hiển thị cố định 24; các KPI/trend khác cũng là mẫu.                                           | Nối KPI thật, phân quyền chỉ số; Dashboard map còn giới hạn trang đầu 100 Incident/Unit và khác `/map` về lọc terminal.                                                                                 |
| S1.5/S9.1  | Đã bấm thử SOS ở Dashboard ADMIN: dẫn tới `/alerts?manual=1` rồi hiện không có quyền.                                                                                         | Ẩn/điều chỉnh action theo quyền ADMIN; không mở quyền tạo Alert backend cho ADMIN để hợp thức hóa UI.                                                                                                   |
| S8.3       | Toast/banner có code và sự kiện thật hoạt động trong hệ thống; chưa chủ động tạo breach trong lượt live. Không có âm báo, AlertQueue chưa render cờ SLA REST.                 | Âm báo/badge/breach REST; nghiệm thu cron, reconnect và mở lại trang khi có breach. Không tự backdate DB hoặc đổi clock để ép SLA trong môi trường người dùng.                                          |
| S9.2       | UI Statistics vẫn chủ động hiển thị not-found theo yêu cầu gỡ trước đây; API thống kê backend hoạt động.                                                                      | Chỉ khôi phục UI khi người dùng đổi quyết định; không tính trang đã gỡ là regression mới hoặc tự nhận triển khai.                                                                                       |

**Story/Epic, giữ nguyên metadata và không tự nâng DONE:** 31 Story FE trong plan vẫn gồm 3 DONE, 5 MERGED, 1 TODO, 22 IN_PROGRESS (28 chưa DONE). Các status/handoff cũ không phản ánh đầy đủ code sau PR #32; nhiều mục không còn bị chặn vì thiếu API.

| Epic | Story chưa DONE theo plan | Kết luận sau lần live này                                                                                                                                                                                        |
| ---- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E1   | S1.3, S1.5                | Login/refresh/reload/logout và role routes đã chạy thật; còn hoàn thiện UX tên Reporter/SOS ADMIN và các error paths/DoD chưa kiểm hết. S1.1 register giữ evidence cũ, chưa đăng ký Reporter mới trong lượt này. |
| E2   | S2.1–S2.3                 | Tạo/sửa/đổi role/khóa tài khoản, tạo/vô hiệu hóa danh mục đã kiểm thật. Không còn là chưa nối API; còn các nhánh lỗi, sắp xếp gợi ý, mở khóa/kích hoạt lại và DoD/review.                                        |
| E3   | S3.1–S3.5                 | Upload R2, Reporter submit/read, queue/confirm và đọc ảnh private đã kiểm thật. S3.1 TODO/chưa upload là cũ; còn manual/dismiss/merge/duplicate và các giới hạn/error paths chưa thử đủ trên live.               |
| E4   | S4.1–S4.5                 | List/detail/timeline, scope, close và ảnh hoàn thành Responder đã có dữ liệu thật. Còn nghiệm thu riêng tạo trực tiếp/confirm NEW, update/priority, cancel/reopen, concurrency và error paths đầy đủ.            |
| E5   | S5.1–S5.3                 | Đọc directory/ca trực/vị trí/gợi ý và giao đúng Unit thật đạt; Unit được giải phóng sau DONE. Còn CRUD/đổi ca–tọa độ từ UI live và error paths chưa thử hết.                                                     |
| E6   | S6.1–S6.4                 | Giao/nhận/tiến độ/DONE + ảnh đã chạy xuyên UI/API/DB/Socket/R2. Còn chức năng thu hồi và pagination/filter; decline/cancel/concurrency/rollback cần nghiệm thu riêng.                                            |
| E7   | S7.3, S7.4                | Browser–Socket–REST thật nhận Alert/lệnh/hoàn thành và tự làm mới ảnh, không reload. Còn reconnect/missed updates/scope/expired sessions với BE thật và độ ổn định tile ngoài.                                   |
| E8   | S8.2, S8.3                | Notification được tạo/đọc thật; còn Reporter entry, SLA/audio và các nhánh lỗi/đánh dấu tất cả/phân trang thực tế.                                                                                               |
| E9   | S9.1, S9.2                | API statistics đã có và đọc thật được; KPI frontend chưa nối. Statistics giữ quyết định gỡ UI.                                                                                                                   |

**Giới hạn / bàn giao:** Đây là kiểm tra local theo các case nêu rõ, không phải chứng nhận mọi AC/DoD/G0–G4, production hoặc CI/review. Dữ liệu thử đã CLOSED hoặc bị khóa/vô hiệu hóa; ảnh và audit log của bộ AUDIT được giữ cùng lịch sử, không xóa bảng/log. Giữ Docker/backend/frontend người dùng đang chạy. Không tự sửa Epic tracker/owner/status; cần người tổng hợp đồng bộ metadata/evidence sau review thay vì tiếp tục dùng blocker API đã cũ.

### Rà soát toàn bộ frontend — 17/12/2026, sau PR #32

**Phạm vi / checkout:** Người dùng giao chạy thử toàn bộ UI `development`, kiểm kê màn hình còn thiếu, lỗi giao diện và điểm chưa nối API. Codex kiểm tra tại HEAD `9236832` (Merge PR #32); local/remote trùng nhau, working tree ban đầu sạch. Không sửa code sản phẩm, owner/status Story, commit hoặc push; không coi test giả lập là nghiệm thu tích hợp thật.

**Kết quả kiểm tra:** PASS `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm build`. Toàn bộ Playwright: **180/184 PASS, 4 FAIL, 4.4 phút**, không retry/skip. Một ca `reporter-layout.spec.ts:76` dùng class `.reporter-report-card` cũ, trong khi code/card đã đổi thành `.reporter-live-card`; screenshot vẫn có đủ ba card. Ba ca `route-guard.spec.ts:63` cho OPERATOR/COMMANDER/ADMIN chỉ mock Auth nhưng kỳ vọng bảng Dashboard, không cấp mock Incident/Unit, nên UI hiện đúng lỗi mạng. Không sửa hoặc che lỗi bốn test gốc.

**Kiểm tra bổ sung:** 8/8 ca kiểm chứng độc lập PASS (19.7s): bản sao Reporter layout đổi đúng selector và chạy lọc/grid-list/pagination/mobile; Dashboard guard với API mock riêng cho ba role; Admin users/incident types đọc danh sách/mở form ở 1440/390/320px, không tràn viewport/lỗi JavaScript; tái hiện thiếu trang My Tasks và dữ liệu cố định ở Reporter header. Đã xem ảnh Admin mobile và Reporter notification. Ca tái hiện vấn đề PASS chỉ chứng minh vấn đề tồn tại. Config/test tạm được dọn. Auth/API/Socket/GPS/upload/tile được giả lập theo từng ca. Backend `http://127.0.0.1:3001/api/v1/health` không truy cập được lúc kiểm tra. **NOT RUN:** browser ↔ Nest/PostgreSQL/R2/Socket thật, CRUD Admin trên DB thật, Golden Flow xuyên hệ thống, CI/review/merge.

**Phát hiện cụ thể:**

| Ưu tiên         | Story     | Kết quả / việc còn lại                                                                                                                                                                                                                                                           |
| --------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0              | S6.2      | Chưa có thu hồi từng Dispatch trên production qua `POST /dispatches/:id/cancel`; FE service không có cancel, hộp thoại recall chỉ ở preview. Hủy Incident không thay thế thu hồi một lệnh.                                                                                       |
| P0              | S6.3      | My Tasks chỉ gọi `/dispatches/my-tasks` một lần, bỏ meta phân trang và lọc trạng thái trên mảng trang đầu. Đã tái hiện 21 nhiệm vụ/hai trang: chỉ hiện 20, chọn DONE báo rỗng dù trang sau có DONE; không gửi query status/page.                                                 |
| P1              | S8.2/S1.2 | ReporterShell gán `notificationCount={3}`, lời chào `An!`, chuông/mục Thông báo mở dialog hướng dẫn. Tái hiện với user UI REPORTER và unread mock 0: vẫn hiện 3, không gọi notification API. Các trang AppShell đã có API count/list/read/mark-all-read; còn nối luồng Reporter. |
| P1              | S9.1      | Bốn KPI/trend Dashboard hardcode (24, 08, 18, 04:32), đã gắn nhãn minh họa; chưa gọi `/statistics/overview` dù BE đã có implementation trên development. Bảng Incident và bản đồ đã gọi API.                                                                                     |
| P1              | S8.3      | Đã có toast/event, banner SLA ở AppShell, badge `dispatchSlaBreachedAt` trong Incident detail. Chưa có âm báo; AlertQueue chưa render cờ breach REST. Còn nghiệm thu cron thật và hiển thị khi mở lại trang sau sự kiện.                                                         |
| Giới hạn        | S9.1/S7.4 | DashboardMap chỉ tải trang đầu tối đa 100 Incident/Unit, không lọc CLOSED/CANCELLED như `/map`; `/map` đã tải đủ trang và lọc terminal. Cần thống nhất phạm vi hai bản đồ.                                                                                                       |
| Theo yêu cầu cũ | S9.2      | `/statistics` chủ động trả 404, không render StatisticsScreen/gọi API. Đây là yêu cầu gỡ UI trước đây; không tự khôi phục hoặc tính là regression mới.                                                                                                                           |
| Kiểm thử        | S1.5/S3.2 | Cần sửa selector/mock của bốn test gốc và chạy lại suite. Suite gốc hiện vẫn FAIL; không ghi toàn bộ test PASS.                                                                                                                                                                  |

**Story/Epic còn lại theo metadata, không thay đổi trạng thái:** Có 31 Story FE: 3 DONE (`S0.4`, `S1.1`, `S1.2`), 5 MERGED (`S1.3`, `S1.5`, `S2.1`–`S2.3`), 1 TODO (`S3.1`), 22 IN_PROGRESS. Còn 28 Story chưa DONE, không đồng nghĩa chưa có 28 giao diện. Chỉ E0 ghi DONE; E1–E9 còn phần thực hiện hoặc nghiệm thu. Bảng Epic E8 ghi TODO trong khi hai Story E8 đã IN_PROGRESS.

| Epic | Story chưa DONE | Hiện trạng và phần còn lại                                                                                                                                                                           |
| ---- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E1   | S1.3, S1.5      | Code phiên/refresh/logout/guard đã có và test FE chạy; còn phiên–Socket/backend thật, sửa lời chào Reporter cố định.                                                                                 |
| E2   | S2.1–S2.3       | Trang, form và API client có; đọc/mở form desktop/mobile đạt, còn CRUD/RBAC/khóa–thu hồi phiên với BE thật.                                                                                          |
| E3   | S3.1–S3.5       | Reporter/manual/queue/action, multipart upload, ảnh private và chọn/tra địa chỉ đã có production API calls. Còn R2 thật và chuỗi Report → Alert → Incident. S3.1 ghi TODO/chưa upload máy chủ là cũ. |
| E4   | S4.1–S4.5       | List/detail/workflows/timeline/API và ảnh Responder đã có; còn nghiệm thu permission/error paths/chuyển trạng thái trên hệ thống thật.                                                               |
| E5   | S5.1–S5.3       | Directory/ca trực/tọa độ/gợi ý có API và evidence VERIFIED local; còn DoD/handoff/nghiệm thu liên module.                                                                                            |
| E6   | S6.1–S6.4       | Giao lệnh từ detail, nhận/từ chối, tiến độ/DONE + upload đã gọi API. Còn thu hồi production, pagination/filter My Tasks và Golden Flow thật. Blocker S6.1 nói BE chưa có controller đã cũ.           |
| E7   | S7.3, S7.4      | Map API và đồng bộ Engine.IO/Socket.IO giả lập đạt; còn browser–backend thật, reconnect/missed update/scope cùng môi trường.                                                                         |
| E8   | S8.2, S8.3      | Inbox/count/read API có ngoài ReporterShell; còn notification entry Reporter, âm báo/SLA REST và nghiệm thu thật.                                                                                    |
| E9   | S9.1, S9.2      | Còn KPI thật, thống nhất giới hạn Dashboard map; Statistics giữ 404 theo quyết định cũ, chỉ triển khai lại khi có yêu cầu mới.                                                                       |

**Plan cần đồng bộ ở lượt tổng hợp tiến độ:** bảng Epic E3 vẫn ghi Alerts TODO/chưa nối report-upload; E6 ghi chỉ có landing; E7 ghi DONE_FIXTURE; E8 ghi TODO/chưa nối. Checklist S3.1/S6.3/S6.4/S8.2 nói chưa gọi API trong khi code/test đã có. Bảng evidence ngày 14/12 là lịch sử, không dùng làm mô tả sau PR #32. Không tự sửa bảng tổng hợp/owner hoặc nâng DONE khi chưa đủ nghiệm thu thật.

### Rà soát toàn bộ frontend — 14/12/2026

> Kết quả dưới đây được ghi nhận trước khi đồng bộ development. Các nhận xét về chức năng còn thiếu không thay thế trạng thái mới tại từng Story. Kết quả kiểm thử trước merge chưa xác nhận bản gộp.

**Phạm vi / người thực hiện:** Người dùng giao rà soát toàn bộ UI frontend và cập nhật checklist; Codex thực hiện kiểm kê code, chạy kiểm tra và cập nhật plan. Không thay đổi assignee Story, contract hoặc code sản phẩm trong lượt rà soát này.

**Checkout:** `feature/fe-operator-ui`, HEAD `5217440`; working tree có thay đổi chưa commit từ các lượt trước. Không đổi nhánh, commit, push hoặc xác nhận PR/merge mới. Bảng Epic phía trên giữ snapshot sau merge; bảng dưới phản ánh code local đã kiểm tra.

**Quy ước tích:** `[x]` bổ sung ở từng Story chỉ xác nhận phần UI/client nêu rõ, kèm source hoặc test. `PARTIAL` vẫn được giữ khi thiếu hành động/vai trò/error paths; fixture không thay thế API thật. Các checkbox AC/integration/review/merge và G0–G4 chưa đủ bằng chứng tiếp tục để trống. Sửa nhãn nhầm ở S3.3 (form manual đã có), S9.2 (Statistics đã gỡ), route Reporter ở S0.4 và route Dashboard ở S9.1.

**Kiểm tra chung:** Windows, Node.js 24, pnpm qua Corepack, Chromium, Next.js production tại `http://127.0.0.1:3105`; Auth/API/Socket/GPS/tile được giả lập trong những ca tương ứng. Không khởi động BE/DB hoặc dùng dữ liệu production.

- [x] `corepack pnpm --dir frontend lint` — PASS.
- [x] `corepack pnpm --dir frontend typecheck` — PASS.
- [x] `corepack pnpm --dir frontend build` — PASS; xác nhận route từ production build.
- [x] `corepack pnpm --dir frontend test --config ../output/frontend-audit.config.ts` — **126/126 PASS**, 0 skip, 0 flaky; khoảng 2 phút 40 giây. Báo cáo: [`output/frontend-audit-results/report.json`](../../../output/frontend-audit-results/report.json).
- [x] `corepack pnpm --dir frontend test --config ../output/frontend-review.config.ts` — **2/2 PASS** bổ sung cho Admin users/incident types: mở form, loading/empty/error/retry/success, không tràn trang ở 1440/768/390/320px. Báo cáo: [`output/frontend-review-results/report.json`](../../../output/frontend-review-results/report.json). Lượt đầu selector cell khớp quá chặt và lượt sau regex empty state sai; sửa script rà soát, chạy lại cả hai PASS; không sửa UI để vượt test.
- [x] Xem ảnh Admin tại 320px: [Users](../../../output/frontend-review-results/users-320.png), [Incident types](../../../output/frontend-review-results/types-320.png). Bảng rộng cuộn trong khung, trang không tràn ngang. Bộ test hiện có còn kiểm tra hình học/sidebar, modal, bàn phím, responsive và lỗi JavaScript cho Reporter/Operator.

**Đối chiếu toàn bộ 31 Story FE:**

| Story     | UI/client hiện có và bằng chứng                                                                                                                         | Phần chưa xác nhận / còn thiếu                                                                                                                                                                 |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S0.4      | Routes/layout, UI dùng chung, providers, API client; lint/typecheck/build và `components.spec.ts`.                                                      | G0, nền tảng dev và merge/CI cần bằng chứng riêng; không suy từ build.                                                                                                                         |
| S1.1–S1.2 | Register/login, validation, lỗi API, phiên/redirect; `auth`, `auth-session`, `auth-client`, `auth-proxy`. Giữ bằng chứng thật lịch sử đã ghi tại Story. | Lượt này chỉ kiểm thử giả lập; không tái xác nhận BE thật hoặc trạng thái PR trên GitHub.                                                                                                      |
| S1.3      | Refresh/401, reload/logout, chống race/stale response, lifecycle Socket; `auth-client`, `auth-session`, `socket-session`.                               | Rotation/expiry/logout xuyên browser–BE–Socket thật.                                                                                                                                           |
| S1.5      | Guard, menu, 403/404, sidebar/header/drawer và các vai trò; `route-guard`, `realtime-and-permissions`, `dashboard`, `operator-workspace`.               | Backend scope/RBAC và menu với phiên thật trên bản đã merge.                                                                                                                                   |
| S2.1      | `/admin/users`: list, filters/pagination, form, query/mutation hooks; schemas test và kiểm tra Admin bổ sung.                                           | Tạo/sửa với BE thật, lỗi nghiệp vụ/scope; kiểm tra bổ sung chưa gửi mutation.                                                                                                                  |
| S2.2      | Nút khóa/mở, form role/unit, bảo vệ tự khóa trong UI; source `AdminUsersScreen.tsx`, `UserFormDialog.tsx`, schema tests.                                | Đổi role/khóa thật, thu hồi phiên đang mở và Socket; chưa có browser test mutation trong lượt này.                                                                                             |
| S2.3      | `/admin/incident-types`, form danh mục/thứ tự gợi ý; schema và kiểm tra Admin bổ sung.                                                                  | Tạo/sửa/vô hiệu hóa, lỗi/scope với BE thật; lượt này chỉ mock GET.                                                                                                                             |
| S3.1      | Chọn/camera/preview/xóa ảnh, format/size/count phía client; `reports.spec.ts`.                                                                          | Upload/private R2/metadata/URL thật. Git local có merge PR #21 (`319b668`), trong khi BE Handoff Tracker vẫn PENDING: owner BE cần đối chiếu cập nhật; không tự nâng handoff từ lịch sử merge. |
| S3.2      | Home/create/detail Reporter, filter/grid/list, draft/GPS/evidence, area map, profile/theme/menu; `reports` và các suite `reporter-*`.                   | Reports/alerts/upload chưa nối, bổ sung/đánh giá chỉ preview; profile đọc `/auth/me` có API client nhưng không đồng nghĩa report đã tích hợp.                                                  |
| S3.3      | `/alerts/new?preview=1`, form/vị trí/phân loại và validation; ca manual form.                                                                           | Manual API, lưu/xác nhận thật và quyết định quyền COMMANDER còn mở.                                                                                                                            |
| S3.4      | `/alerts?preview=1`, lọc nguồn/trùng, thời gian chờ mẫu, chọn panel; ca alert filters.                                                                  | API list/check-duplicate, phân trang/SLA thật; gợi ý trùng hiện là panel, chưa nghiệm thu modal theo checklist.                                                                                |
| S3.5      | Action theo `allowedActions` fixture, dialog confirm/dismiss/merge; source và ca dismiss yêu cầu lý do.                                                 | Mutation thật, ReasonDialog dùng chung, error paths; chưa nghiệm thu toàn bộ confirm/merge bằng browser.                                                                                       |
| S4.1      | `/incidents/new?preview=1`, form vị trí/phân loại; source và responsive route.                                                                          | Create/confirm thật; ca responsive không xác nhận toàn bộ submit/error paths.                                                                                                                  |
| S4.2      | Preview list/detail, filter/pagination/empty, mini map, minh chứng/lệnh mẫu; ca incident list/detail.                                                   | Dữ liệu ảnh/dispatch thật, scope/BR-09 và allowedActions từ BE.                                                                                                                                |
| S4.3      | Có dialog sửa hồ sơ/priority/lý do theo fixture; đối chiếu source.                                                                                      | Browser submit/error paths chưa được kiểm tra riêng; PATCH/409 và ReasonDialog chưa nghiệm thu.                                                                                                |
| S4.4      | Có close/cancel Operator preview; ca close bắt buộc kết quả.                                                                                            | REOPEN cho COMMANDER chưa có; close/cancel/reopen thật, refetch liên module và ReasonDialog.                                                                                                   |
| S4.5      | Timeline chỉ đọc bằng fixture trong detail; source/detail/responsive.                                                                                   | Logs API và scope thật.                                                                                                                                                                        |
| S5.1      | `/units?preview=1`: danh bạ/lọc/search/empty/chọn, nhân sự/vị trí, form mẫu; ca units.                                                                  | CRUD API và tạo/sửa theo quyền; role khác Operator hiện chỉ có thông báo đang chuẩn bị.                                                                                                        |
| S5.2      | Shift/location dialog và khóa đổi ca cho BUSY fixture; source và ca units.                                                                              | Mutation status/location, scope và UNIT_HAS_ACTIVE_DISPATCH thật.                                                                                                                              |
| S5.3      | Dialog chung; detail preview chọn nhiều đơn vị/gợi ý mẫu; ca detail, map và components.                                                                 | Suggestions API, khoảng cách/chuyên môn thật; map thường vẫn chọn một đơn vị.                                                                                                                  |
| S6.1      | Detail preview chọn nhiều đơn vị, chỉ dẫn, giữ priority; ca detail.                                                                                     | POST dispatches, lỗi UNIT_NOT_AVAILABLE/INCIDENT_NOT_DISPATCHABLE và transaction thật.                                                                                                         |
| S6.2      | Dialog recall theo đơn vị/lệnh đang chọn, lý do bắt buộc trong source; ca detail mở đúng dialog.                                                        | API cancel, ReasonDialog dùng chung và refetch; chưa nghiệm thu toàn bộ submit qua browser.                                                                                                    |
| S6.3      | `/my-tasks` chỉ có landing báo chưa sẵn sàng và logout; `route-guard.spec.ts`.                                                                          | Chưa có list/detail nhiệm vụ, accept/decline và scope unit.                                                                                                                                    |
| S6.4      | Chưa có UI thực thi tiến độ/hoàn thành.                                                                                                                 | En-route/on-scene/done, resultNote/upload ảnh và refresh trạng thái đều chưa triển khai.                                                                                                       |
| S7.3      | Provider/session/dedupe và debounce theo nhóm, refetch khi reconnect; browser `map-realtime`, handler/session tests PASS 15/12/2026, xem S7.3.          | Browser ↔ backend thật trên cùng môi trường và review/merge; browser transport giả lập, backend Socket thật kiểm riêng.                                                                        |
| S7.4      | Map thường gọi API đủ trang, marker/popup/link hồ sơ, trạng thái Socket thật từ store; 101 bản ghi, report/GPS/responsive; xem evidence S7.3/S7.4.      | Scope/API/Socket ở cùng môi trường browser–backend và tile mạng thực chưa nghiệm thu; preview opt-in có UI riêng.                                                                              |
| S8.2      | Chuông mở trang, notifications preview có unread filter/pagination/mark read local; ca notifications.                                                   | Header count mặc định 0, chưa dropdown/API/persistence/scope own. Các vai trò khác Operator chưa có UI notifications đầy đủ.                                                                   |
| S8.3      | Badge/SLA mẫu, source handler toast/store và banner trong AppShell.                                                                                     | Chưa có âm báo; chưa nghiệm thu event SLA thật hoặc dữ liệu quá hạn thật. Statistics đã gỡ.                                                                                                    |
| S9.1      | `/dashboard` fixture, KPI/list/map/filter/export/modal; 6 ca dashboard PASS.                                                                            | API KPI/charts/SLA theo role và bỏ fixture.                                                                                                                                                    |
| S9.2      | `/statistics` gọi `notFound()`, không còn menu; ca removed statistics PASS.                                                                             | Charts/response-time UI hiện không có theo yêu cầu gỡ trước đó; không đánh dấu đã hoàn thành Story.                                                                                            |

**Giới hạn và việc còn lại:** 126 test hiện có không bao phủ mọi AC của 31 Story. Kiểm tra Admin bổ sung chỉ đọc response giả lập và mở form, không tạo/sửa dữ liệu. Các tick dựa trên source được ghi rõ, không đổi thành nghiệm thu browser hoặc API. Chưa chạy API/R2/Socket thật, Golden Flow, scope dữ liệu thật, G0–G4, CI/GitHub hoặc review/merge. Những khác biệt giữa map thường và preview, dialog dùng chung, các màn hình còn thiếu và tracker upload cần owner tương ứng xử lý; lượt này chỉ cập nhật tài liệu theo yêu cầu.

### Evidence UI Operator — 10/12/2026

- Phạm vi được người dùng giao: chuyển 9 màn hình và các hộp thoại từ HTML đính kèm sang Next.js, tương tác xem thử; không mở rộng API/event/schema/quyền. Không thay đổi UI Reporter/Admin hoặc bảng tổng hợp Epic.
- Branch: `feature/fe-operator-ui`; commit/PR: chưa tạo. Cá nhân assignee: chưa xác nhận. Các Story liên quan vẫn IN_PROGRESS/PARTIAL; chưa đủ điều kiện DONE.
- Preview: đăng nhập OPERATOR, mở `/alerts?preview=1`; điều hướng giữ tham số xem thử. Chế độ thường không tự tải bộ fixture; tài khoản vai trò khác không thấy bộ dữ liệu xem thử hoặc liên hệ minh họa.
- PASS: `corepack pnpm --dir frontend lint`; production `corepack pnpm --dir frontend build` (có kiểm tra TypeScript). `corepack pnpm --dir frontend typecheck` cũng PASS trong lượt đầu; kiểm tra TypeScript cuối cùng nằm trong build.
- PASS: `corepack pnpm --dir frontend test --config=../output/operator-check.config.cjs` — 122/122 Playwright tests, gồm 13 ca Operator mới và regression Auth, components, Dashboard/map cũ, Reporter và route guards. Chromium chạy trên Next production cổng 3101 với Auth và tile OSM giả lập; config tạm không quản lý webServer để tránh teardown treo trên Windows. Lượt đầu config chuẩn có 26/27 ca qua, một selector test bị trùng Next route announcer đã sửa; kết quả 122/122 là lượt chạy lại đầy đủ sau sửa.
- Responsive: kiểm tra 9 route ở 320/768/1440px, không tràn trang, không lỗi JavaScript; đã xem ảnh chụp hàng đợi desktop/mobile. Kiểm tra bộ lọc, phân trang, empty state, form vị trí/phân loại, lý do/kết quả bắt buộc, modal điều phối, thông báo đã đọc và không gửi business mutation trong preview.
- NOT RUN: nghiệm thu các API nghiệp vụ, ảnh từ R2 và room/event thật, dữ liệu scope thật, Golden Flow qua BE, tải tile OSM thật trong lượt kiểm thử này. Ảnh minh chứng là mô phỏng bố cục; chưa nối upload/ảnh tài nguyên.
- Remaining: BE handoff và contract còn mở; nối query/mutation, loading/error theo API thật, logs, SLA và kiểm thử tích hợp. Không coi UI xem thử, build hoặc tests Auth giả lập là Story DONE.

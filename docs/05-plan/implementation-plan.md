# SafeOps — Kế hoạch Thực thi & Backlog Plan Toàn Dự án

**Dự án:** SafeOps — Hệ thống Quản lý và Điều phối Sự cố An ninh theo Thời gian thực (Đề tài G1.1)  
**Tham chiếu kỹ thuật:** [`docs/01-srs/srs.md`](../01-srs/srs.md), [`docs/functional-requirements-summary.md`](../functional-requirements-summary.md), [`docs/02-architecture/`](../02-architecture/), [`docs/03-database/erd.md`](../03-database/erd.md), [`docs/04-api/api-contract.md`](../04-api/api-contract.md), [`.agent/rules/`](../../.agent/rules/).

> **Bản đề xuất v2 — chờ team review.** E0–E9 là mã định danh và thứ tự trình bày nghiệp vụ, không phải lịch bắt đầu tuần tự. Phát triển song song theo Story và dependency thực tế; tích hợp theo các gate bên dưới. Không thay đổi phạm vi MVP, AC hay hợp đồng kỹ thuật chỉ vì thay đổi lịch thực thi.
>
> **Nguồn tiến độ:** [Backend Execution Plan](backend-plan/backend-plan.md) và [Frontend Execution Plan](frontend-plan/frontend-plan.md). Master Plan quản lý phạm vi, dependency và điều kiện nghiệm thu; hai plan con quản lý checklist, PR và tiến độ thực tế. Snapshot bên dưới lấy từ các file được cung cấp, chưa đối chiếu repository.

---

## Quy ước

| Field                     | Ý nghĩa                                                            |
| ------------------------- | ------------------------------------------------------------------ |
| **Type**                  | Epic / Story / Enabler (task hạ tầng)                              |
| **[FE] / [BE] / [FE+BE]** | Story thuộc frontend (Next.js) / backend (NestJS) / cả hai         |
| **AC**                    | Acceptance Criteria — viết theo format Given/When/Then             |
| **Happy path**            | Luồng thành công                                                   |
| **Error paths**           | Nhánh lỗi + hành vi mong đợi                                       |
| **Tech note**             | Bảng DB / endpoint / cơ chế kỹ thuật gợi ý                         |
| **Priority**              | P0 (phải có cho MVP) · P1 (quan trọng) · P2 (có thì tốt / mở rộng) |

**Glossary:**

- **Backend-driven (`allowedActions`):** Backend tính toán và trả về danh sách hành động hợp lệ theo vai trò + trạng thái hiện tại; Frontend chỉ render nút theo mảng này, không tự viết luật chuyển trạng thái.
- **4 State Machines:** Máy trạng thái cốt lõi gồm `Alert` (`NEW → CONFIRMED/DISMISSED/MERGED`), `Incident` (`NEW → CONFIRMED → DISPATCHED → IN_PROGRESS → RESOLVED → CLOSED` + `CANCELLED`/`REOPEN`), `Dispatch` (`ASSIGNED → ACCEPTED → EN_ROUTE → ON_SCENE → DONE` + `DECLINED`/`CANCELLED`), `Unit` (`AVAILABLE ↔ BUSY`, `AVAILABLE ↔ OFFLINE`).
- **5 Roles:** `REPORTER`, `OPERATOR`, `RESPONDER` (bắt buộc thuộc 1 `unitId`), `COMMANDER`, `ADMIN`.
- **Immutable Audit Log (`incident_logs`):** Nhật ký chỉ cho phép `INSERT`, tuyệt đối không `UPDATE`/`DELETE`.
- **2-Tier Sync (REST + Socket.IO):** REST là nguồn sự thật ghi dữ liệu và kiểm tra RBAC; Socket.IO chỉ phát tín hiệu payload tối giản **sau khi transaction commit** để client gọi REST làm mới dữ liệu.
- **Soft Delete (`deleted_at`):** Không xóa cứng các thực thể nghiệp vụ cốt lõi.

**Phân công đội ngũ tham chiếu:**

- **Backend (4):** **BE1 (Lead)** — Core, DB/Migrations, State Machine, Dispatch Lock; **BE2** — Auth, Users, Incident Types, Incident Logs, Notifications; **BE3** — Uploads, Alerts, Duplicate Check, Incidents; **BE4** — Units, Dispatch, Realtime Socket.IO, SLA, Statistics.
- **Frontend (2):** **FE1** — Layout, Auth, Reports, Alerts, Incident Detail/Dispatch Modal, Admin; **FE2** — API/Socket Providers, Map Leaflet, Incidents List, My Tasks, Dashboard/Statistics.

---

## 0. Điều hành thực thi song song (đề xuất)

### 0.1. Vai trò của từng tài liệu và cập nhật tiến độ

- Master Plan: phạm vi, Story ID, AC, dependency, ownership và integration gates.
- Backend/Frontend Plan: checklist kỹ thuật, assignee thực tế, status, branch, PR, blocker và bằng chứng test. Không nhân bản trạng thái động ở cả ba file.
- `AGENTS.md`: đọc plan tương ứng trước khi làm việc; dùng `pnpm`; cập nhật checklist sau khi kiểm tra thành công. Đề xuất thêm điều kiện merge và tích hợp vào quy tắc đánh dấu DONE; cần đồng bộ quy tắc này sau khi team duyệt.
- Khi thay đổi schema/API/event/permission: trao đổi với owner và cập nhật tài liệu liên quan trước code; không tự suy diễn nếu SRS, ERD, API contract và plan mâu thuẫn.

### 0.2. Tra cứu tiến độ hiện tại

- [Backend Execution Plan](backend-plan/backend-plan.md) theo dõi checklist BE, bằng chứng và API Handoff Tracker (§0.8).
- [Frontend Execution Plan](frontend-plan/frontend-plan.md) theo dõi checklist FE, trạng thái UI và mức kiểm chứng API thật.

Xem tracker của từng team để tra trạng thái Story/Epic. Mục §0.6 của Master Plan quy định điều kiện nghiệm thu gate.

### 0.3. Quy ước dependency và trạng thái

- `Development depends on`: điều kiện để bắt đầu phần code dự kiến; với Story sau E0, mặc định cần foundation tương ứng (BE: S0.1–S0.3; FE: S0.4), tài liệu/contract liên quan và nhánh tích hợp có nền tảng. Dấu `—` nghĩa là không có blocker bổ sung ngoài điều kiện mặc định.
- `Integration depends on`: cần khi nối module thật hoặc nghiệm thu phần liên quan; không có nghĩa phải đợi cả Story/Epic đó DONE mới viết code. Hậu tố `-BE` chỉ phần Backend của Story. Với Story FE+BE, FE cần API BE tương ứng chạy thật để nghiệm thu, dù không lặp lại dependency đó ở từng hàng.
- `Blocks`: tra ngược cột dependency; chỉ phần chức năng phụ thuộc bị chặn. Nếu có vòng phụ thuộc nghiệm thu giữa producer/listener, tách contract và test riêng rồi kiểm tra tại gate chung, không đợi hai PR đầy đủ lẫn nhau.
- `TODO` chưa bắt đầu; `READY` đủ điều kiện; `IN_PROGRESS` đang làm; `BLOCKED` không thể tiếp tục phần việc đã chọn (ghi blocker và owner); `IN_REVIEW` PR đang review; `MERGED` code đã tích hợp nhưng còn AC liên module; `DONE` đủ DoD. `IN PROGRESS` trong plan cũ tương đương `IN_PROGRESS`. UI fixture hoàn thành không đồng nghĩa Story FE DONE.
- Assignee bên dưới là vai trò tham chiếu từ Master Plan, không phải phân công cá nhân đã duyệt. Các mục ghi đề xuất cần team xác nhận. Mỗi PR có một owner chịu trách nhiệm, các owner hỗ trợ review phần liên quan.

### 0.4. Enabler nhỏ để gỡ phụ thuộc chéo

Các mã A1–A5 là subtask đề xuất của Story hiện có, không phải Epic mới hay thay đổi nghiệp vụ. Không đánh dấu DONE cho Story cha chỉ vì enabler hoàn thành.

| ID  | Story cha / Owner             | Deliverable để merge sớm                                                                                         | Điều kiện                                                                                                        |
| --- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| A1  | S1.4 / BE2                    | Contract current user, decorators, JWT/Roles/ApiKey guards và test; JWT strategy phối hợp S1.2                   | E0; thống nhất token claims; guard phải fail closed. Nếu chưa có JWT thật, chỉ test mock, không mở route bảo vệ. |
| A2  | S2.2 + S7.1 / BE2, BE4        | Contract sự kiện khóa/đổi role và xử lý thu hồi phiên; listener ngắt socket                                      | E0; thống nhất payload và cơ chế từ chối token cũ; test thật ở S2.2/S7.1.                                        |
| A3  | S4.5 / BE2                    | `IncidentLogsService.record(...)` nhận transaction context từ caller, export contract, test INSERT/rollback      | E0 schema; không cần API timeline trước.                                                                         |
| A4  | S4.1 + S4.2 / BE3, BE1 review | Contract tạo/đọc Incident và transition/allowedActions dùng chung; quy ước sinh mã duy nhất, transaction context | E0, state-machine docs; phối hợp A3 khi ghi log.                                                                 |
| A5  | S6.1–S6.4 + S4.4 / BE1, BE4   | Contract lock order, `deriveIncidentStatus`, transition và giải phóng Unit; test hàm thuần + transaction         | E0; phối hợp BE3 về Incident, BE2 về log.                                                                        |

A1–A5 có thể chuẩn bị đồng thời. Khi contract chưa ổn định, chỉ viết phần độc lập hoặc unit test; không tạo duplicate service/enum để thay thế code dùng chung. Với dependency nghiệm thu, PR nhỏ có thể merge trước nếu không làm hỏng build hoặc lộ endpoint chưa bảo vệ.

### 0.5. Workstream và đợt triển khai

| Đợt (không phải deadline) | BE1                     | BE2                              | BE3                            | BE4                           | FE1                                  | FE2                                    |
| ------------------------- | ----------------------- | -------------------------------- | ------------------------------ | ----------------------------- | ------------------------------------ | -------------------------------------- |
| W0 — xác nhận foundation  | Kiểm tra E0, Git/CI     | Kiểm tra schema User             | Kiểm tra schema Alert/Incident | Kiểm tra schema Unit/Dispatch | Xác nhận E0 FE                       | Xác nhận API types/provider            |
| W1 — mở khóa song song    | A5, review A4           | A1 + Auth, A3 sớm                | S3.1, A4, Alert CRUD           | S5.1, S7.2 contract, A5       | Auth, Admin/Reports UI               | Units/Incidents list, Socket mock      |
| W2 — module nghiệp vụ     | Review lock/migration   | E2, timeline S4.5                | E3, E4                         | E5, S7.1–S7.2, E6 từng phần   | Nối Auth/Admin/Reports/Alerts/Detail | Nối Units/list/map, My Tasks UI        |
| W3 — tích hợp luồng vàng  | Kiểm thử lock, E2E S9.3 | RBAC, log, notification producer | Confirm/Cancel/Close           | Dispatch, realtime            | DispatchDialog và actions            | My Tasks, map sync                     |
| W4 — hoàn thiện           | Regression, release     | E8 notification                  | Sửa lỗi luồng nghiệp vụ        | SLA, E9 thống kê              | Regression FE                        | Notification/SLA, dashboard/statistics |

Đây là thứ tự ưu tiên đề xuất, không phải tất cả cột phải xong mới sang đợt tiếp. BE2/BE4 có nhiều việc; ưu tiên enabler mở khóa đồng đội trước, giới hạn một Story chính mỗi người và điều chỉnh assignment nếu quá tải. FE có thể phát triển UI/fixture trước API nhưng phải giữ cùng contract.

### 0.6. Integration gates

| Gate                | Điều kiện nghiệm thu                                                                                                                                                                                                      | Không cần chờ                                                                             |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| G0 — Foundation     | E0 hai team đã merge, local setup, migration/seed, lint/test/build đạt                                                                                                                                                    | Các Epic nghiệp vụ                                                                        |
| G1 — Identity       | S1.1–S1.5 phần liên quan; JWT/rotation/RBAC/scope và FE phiên thật; test 401/403                                                                                                                                          | E2–E9 đầy đủ                                                                              |
| G2 — Intake & Read  | S2.3, S3.1–S3.5, S4.1–S4.2, A3, S4.5 phần cần thiết, S5.1, realtime producer tương ứng; test báo cáo → Alert → Incident, log, scope                                                                                       | Toàn bộ dispatch/notification/statistics                                                  |
| G3 — Golden Flow P0 | G1/G2 phần liên quan; S5.2–S5.3, S6.1–S6.4, S4.4 phần close/cancel, S7.1–S7.4 phần luồng vàng; test Alert → Confirm → Suggest/Dispatch → Accept → En-route → On-scene → Done → Close, lock/rollback, che SĐT, soft delete | E8/E9 P1; nếu thông báo là AC của Story P0, kiểm tra riêng ở G4 trước nghiệm thu Story đó |
| G4 — MVP acceptance | Toàn bộ P0 AC (kể cả S2.2, nhánh lỗi, revoke/socket, reopen và notification bắt buộc), S9.3 simulator + E2E; hoàn thiện P1 theo phạm vi đã thống nhất, regression FE/BE                                                   | Out-of-scope                                                                              |

Gate là mốc xác minh tích hợp, không phải dependency cứng để bắt đầu code. Nếu P0 AC cần một thành phần P1, ưu tiên lát cắt tối thiểu của P1 đó để hoàn thành AC; không âm thầm bỏ yêu cầu.

### 0.7. Git workflow (đề xuất; đối chiếu `.agent/rules/60-git-testing.md` trước khi áp dụng)

- `main`: bản ổn định/demo; `develop`: nhánh tích hợp; `feature/be-s2.1-users`, `feature/fe-s2.1-users`: nhánh theo team + Story. Enabler ví dụ `feature/be-s4.5-audit-writer`.
- Không push trực tiếp hoặc force push nhánh chung. PR nhỏ, ít nhất một reviewer khác tác giả; thay đổi schema/lock/security cần owner liên quan review. Branch protection và CI là đề xuất thiết lập, chưa xác nhận đã có.
- Mỗi dev dùng DB local riêng; BE1 điều phối migration, không sửa migration đã chia sẻ tùy tiện; tạo migration tiếp theo khi cần. Giữ `synchronize: false`, không commit `.env`/credentials.

Bắt đầu Story (giả định `develop` đã được tạo và có local tracking branch):

```bash
git switch develop
git pull --ff-only origin develop
git switch -c feature/be-s2.1-users
```

Khi đồng đội push feature riêng: nhánh mình không thay đổi. Khi PR đồng đội merge vào `develop`, lưu thay đổi của mình (commit các file đã review hoặc stash), rồi đồng bộ **trên feature hiện tại**:

```bash
git status
git fetch origin
git merge origin/develop
```

Nếu conflict: đọc cả hai thay đổi, trao đổi owner, resolve, stage file đã sửa rồi commit merge; nếu chưa thể xử lý, `git merge --abort` khi merge đang diễn ra. Không merge nhánh feature chưa review của người khác một cách tùy tiện. Khi cần dependency sớm, đề nghị PR enabler nhỏ vào develop.

Sau merge, nếu lockfile/schema/env mẫu thay đổi, cài dependency và chạy migration trên DB dev đúng cấu hình; chạy lại test. Push feature và mở PR vào `develop`. Không dùng `git reset --hard` để xử lý conflict thông thường.

### 0.8. Definition of Ready, Done và AI handoff

**Ready:** rõ AC, owner, contract/fixture, dependency phát triển đã có, biết phần nào chờ tích hợp.

**Done:**

- [ ] Hoàn thành AC và error paths của phần việc; không còn mock/fixture ở luồng nghiệm thu thật.
- [ ] BE: `pnpm lint`, `pnpm test`, `pnpm build`; migration/rollback, RBAC/scope, transaction/locking, event post-commit khi liên quan.
- [ ] FE: `pnpm lint`, `pnpm typecheck`, `pnpm build`; kiểm tra UI với API thật, loading/error, role, Playwright khi liên quan.
- [ ] Sync nhánh tích hợp, PR review và CI đạt, merge; kiểm thử liên module tương ứng. Nếu mới merge mà còn thiếu dependency nghiệm thu, ghi `MERGED`, không DONE.
- [ ] Cập nhật checklist và Progress Tracker trong plan con; Epic DONE khi toàn bộ phần Story thuộc team đạt DoD, Master Story DONE khi cả BE/FE liên quan và AC tích hợp đạt.

Mẫu tracking trong plan con (ví dụ, không phải trạng thái thật):

```markdown
- Story: S2.1-BE
- Assignee: BE2 (xác nhận tên người thực tế)
- Status: READY
- Branch: feature/be-s2.1-users
- PR: —
- Development dependency: E0-BE
- Integration dependency: A1
- Blocks: S2.2-BE phần account workflow
- Blocker / owner: —
- Evidence: commit / test result / PR / integration result
```

Khi giao AI Agent: cung cấp Story ID, nhánh, plan con, AC, file contract liên quan, dependency đã merge/chưa merge, phạm vi file được sửa, lệnh test. Yêu cầu agent báo blocker thay vì tự viết lại module của đồng đội, không tự đánh dấu DONE nếu thiếu bằng chứng.

### 0.9. Story dependency map

Bảng dưới là dependency tối thiểu dự kiến dựa trên backlog, không thay cho kiểm tra code. Mọi phần FE cần API contract; phần BE cần E0. Các dependency integration có thể là một lát cắt của Story được tham chiếu. Event producer và consumer nghiệm thu chung tại gate tương ứng, không bắt buộc merge cùng lúc.

| Story | BE owner                                  | FE owner                 | Development depends on (bổ sung) | Integration depends on (bổ sung)                                            | Ghi chú                                                                                        |
| ----- | ----------------------------------------- | ------------------------ | -------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| S0.1  | BE1                                       | —                        | —                                | —                                                                           | Foundation backend.                                                                            |
| S0.2  | BE1                                       | —                        | S0.1                             | S0.1                                                                        | Schema, entity, migration và seed.                                                             |
| S0.3  | BE1                                       | —                        | S0.1                             | S0.1                                                                        | Common, enums, event contracts.                                                                |
| S0.4  | —                                         | FE1+FE2                  | —                                | API contract                                                                | Hạ tầng FE, chưa đồng nghĩa mọi API đã nối.                                                    |
| S1.1  | BE2                                       | FE1                      | —                                | A1                                                                          | Register public; test ép REPORTER.                                                             |
| S1.2  | BE2                                       | FE1                      | —                                | A1                                                                          | JWT issuance và strategy dùng chung.                                                           |
| S1.3  | BE2                                       | FE1                      | —                                | S1.2-BE, A1; S7.1-BE cho socket logout FE                                   | Rotation và logout; FE ngắt socket client.                                                     |
| S1.4  | BE2                                       | —                        | —                                | S1.2-BE (JWT thật)                                                          | A1 là phần contract/guard tách ra từ Story này, không cần chờ /me.                             |
| S1.5  | —                                         | FE1                      | —                                | S1.2-BE, S1.3-BE, S1.4-BE                                                   | RouteGuard, menu và phiên thật.                                                                |
| S2.1  | BE2                                       | FE1                      | —                                | A1; S5.1-BE cho danh sách Unit trên FE                                      | BE kiểm tra Unit qua entity/contract; dùng seed để test, không chờ toàn E5.                    |
| S2.2  | BE2                                       | FE1                      | —                                | A1, S2.1-BE, A2, S7.1-BE                                                    | Thu hồi phiên, kiểm tra access token sau khóa/đổi role và ngắt socket thật.                    |
| S2.3  | BE2                                       | FE1                      | —                                | A1                                                                          | Danh mục dùng seed; không chờ toàn Auth để viết service.                                       |
| S3.1  | BE3                                       | FE1                      | —                                | A1                                                                          | Upload an toàn; chốt contract metadata/URL.                                                    |
| S3.2  | BE3                                       | FE1                      | —                                | A1, S3.1-BE (ảnh), S2.3-BE (FE chọn loại), S7.2-BE (realtime)               | Có thể viết/test Alert không ảnh trước; kiểm tra event sau commit.                             |
| S3.3  | BE3                                       | FE1                      | —                                | A1, A3, A4; S7.2-BE nếu phát event                                          | Nhập tay xác nhận ngay cần cùng transaction; webhook dùng ApiKeyGuard.                         |
| S3.4  | BE3                                       | FE1                      | —                                | A1, S3.2-BE/S3.3-BE (nguồn dữ liệu thật), A4                                | Thuật toán độc lập trên fixture; duplicate query cần Incident schema.                          |
| S3.5  | BE3                                       | FE1                      | —                                | A1, A3, A4, S3.2-BE, S7.2-BE; S2.3-BE (FE danh mục)                         | Confirm/Merge dùng contract Incident và log; dismiss có thể làm trước.                         |
| S4.1  | BE3                                       | FE1                      | —                                | A1, A3, A4                                                                  | Direct incident không cần chờ toàn E3.                                                         |
| S4.2  | BE3                                       | FE2 (list), FE1 (detail) | —                                | A1, A4; A5/S6.1-BE (scope RESPONDER thật)                                   | Test own/unit scope, allowedActions, che SĐT.                                                  |
| S4.3  | BE3                                       | FE1                      | —                                | A1, A3, A4, S7.2-BE                                                         | Update/priority, version và log.                                                               |
| S4.4  | BE3 + BE1/BE4                             | FE1                      | —                                | A1, A3, A4, A5, S6.1-BE, S6.2-BE, S7.2-BE; S8.1-BE (thông báo đóng)         | Close/Reopen có thể làm sớm; cancel tích hợp dispatch lock; không chờ toàn S6.4 để viết logic. |
| S4.5  | BE2                                       | FE1                      | —                                | A1, A3, A4; S6.1-BE (scope RESPONDER thật)                                  | Tách record() làm enabler A3 trước API timeline; tránh vòng phụ thuộc.                         |
| S5.1  | BE4                                       | FE2 (đề xuất)            | —                                | A1                                                                          | Danh bạ độc lập E2; seed Unit đã có.                                                           |
| S5.2  | BE4                                       | FE2 (đề xuất)            | —                                | A1, S5.1-BE, A5, S7.2-BE                                                    | Ca trực và vị trí; test lệnh active thật khi Dispatch sẵn sàng.                                |
| S5.3  | BE4                                       | FE1 (modal), FE2 (map)   | —                                | A1, S5.1-BE, A4; S2.3-BE (danh mục cập nhật thật)                           | Haversine và thứ tự chuyên môn có thể test trên fixture.                                       |
| S6.1  | BE4 + BE1                                 | FE1                      | A5 contract                      | A1, A3, A4, A5, S5.1-BE, S7.2-BE                                            | Lock và derive dùng chung; FE gợi ý cần S5.3-BE.                                               |
| S6.2  | BE4 + BE1                                 | FE1                      | A5 contract                      | A1, A3, A5, S6.1-BE, S7.2-BE                                                | Thu hồi lệnh và giải phóng Unit.                                                               |
| S6.3  | BE4                                       | FE2                      | A5 contract                      | A1, A3, A5, S6.1-BE, S7.2-BE; S8.1-BE (thông báo từ chối)                   | My tasks có thể phát triển bằng fixture; decline không tự giao lại.                            |
| S6.4  | BE4 + BE1                                 | FE2                      | A5 contract                      | A1, A3, A5, S6.1-BE, S6.3-BE, S3.1-BE, S7.2-BE                              | Test chuỗi trạng thái, upload kết quả và rollback.                                             |
| S7.1  | BE4                                       | —                        | A1 contract                      | S1.2-BE, A1, A2                                                             | Gateway không cần chờ E6; test token hết hạn/khóa tài khoản.                                   |
| S7.2  | BE4                                       | —                        | —                                | S7.1-BE; producer tương ứng cho test E2E                                    | Listener có thể test event giả lập trước; không cần chờ E6.                                    |
| S7.3  | —                                         | FE2                      | —                                | S7.1-BE, S7.2-BE; S1.2-BE, S1.3-BE                                          | Provider/handler đã có; xác nhận kết nối thật.                                                 |
| S7.4  | —                                         | FE2 (map), FE1 (report)  | —                                | S4.2-BE, S5.1-BE, S7.3, S7.2-BE                                             | Map fixture đã có; tích hợp scope và realtime.                                                 |
| S8.1  | BE2                                       | —                        | —                                | S7.2-BE; producer tương ứng cho test thật                                   | Listener không chờ toàn E6; test riêng từng event; S8.3 phát SLA.                              |
| S8.2  | BE2                                       | FE2 (đề xuất)            | —                                | A1; S8.1-BE (notification thật)                                             | API đọc có thể dùng seed/fixture trước.                                                        |
| S8.3  | BE4                                       | FE2 (đề xuất)            | —                                | A3 nếu nghiệp vụ yêu cầu log, S8.1-BE, S7.2-BE; dữ liệu Alert/Incident thật | Chốt một nơi lưu notification SLA, tránh INSERT hai lần.                                       |
| S9.1  | BE4                                       | FE2                      | —                                | A1, S3.2-BE, S4.2-BE, S5.1-BE; S8.3-BE (SLA thật)                           | Query read-only có thể viết trước; dashboard fixture đã có.                                    |
| S9.2  | BE4                                       | FE2                      | —                                | A1, S4.2-BE, S6.4-BE; S8.3-BE (SLA metrics)                                 | Test query trên dữ liệu mẫu; phân quyền response-times.                                        |
| S9.3  | BE1 (đề xuất điều phối), BE3+BE4 (hỗ trợ) | —                        | —                                | S3.3-BE (simulator); G3 (Golden Flow)                                       | Viết test sớm; P0 không chờ toàn E8/E9.                                                        |

### 0.10. Các điểm cần team xác nhận trước khi áp dụng

- [ ] Team review workflow đã cập nhật trong bản đề xuất `60-git-testing.md` v2.
- [x] Chuyển dependency sang cấp Story trong Backend Plan và đồng bộ quy ước DONE/fixture/integration trong `AGENTS.md` và Frontend Plan v2.
- [ ] Xác nhận owner FE của Units/Notifications/SLA, owner S9.3 và cách chia tải BE2/BE4.
- [x] Đối chiếu A2 với API Contract §3.2 và Realtime Events §2.1. `user.sessions-invalidated` là sự kiện nội bộ. `session.invalidated` và `session.expired` là sự kiện điều khiển phiên ngoài danh mục 9 sự kiện nghiệp vụ.
- [x] Thống nhất quyền nhập Alert với SRS, API và RBAC: OPERATOR/COMMANDER được nhập tay và xác nhận ngay trong cùng request.
- [x] Đối chiếu route Reporter `/`, `/new`, `/[id]` với luồng `GET /alerts/my-reports` và `GET /alerts/:id` theo API Contract §4.2. S3.2 đã kiểm thử phạm vi tài khoản.
- [ ] Xác nhận với team có cần vô hiệu hóa toàn bộ access JWT cũ sau đổi vai trò hay không. Hiện REST/Socket từ chối tài khoản khóa và đọc role/unit hiện tại từ DB; đổi role không thu hồi mọi access JWT còn hạn.
- [ ] Xác nhận nơi chịu trách nhiệm tạo notification SLA để S8.1/S8.3 không ghi trùng; kiểm tra contract thông báo đóng sự cố/từ chối lệnh ở các Story P0.
- [ ] Xác nhận cách thực thi optimistic concurrency, unique incident code và transaction context bằng code/test thực tế; không thay đổi AC trong tài liệu này.

---

## Backlog Overview (thứ tự nghiệp vụ, không phải thứ tự bắt đầu)

| Epic                                                         | Stories                                                                                                                                          | Priority |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ | -------- |
| **E0 — Nền móng, Hạ tầng & Core Foundation**                 | S0.1 Core Foundation Backend (DONE theo Backend Plan) · S0.2 Schema 12 bảng, Migration & Seed · S0.3 Core Common Backend · S0.4 Hạ tầng Frontend | P0       |
| **E1 — Xác thực, Phiên làm việc & Phân quyền (Auth & RBAC)** | S1.1 Đăng ký REPORTER · S1.2 Đăng nhập JWT · S1.3 Làm mới phiên & Đăng xuất · S1.4 Nhận diện user & Guard RBAC/Scope · S1.5 Bảo vệ route         | P0       |
| **E2 — Quản trị Hệ thống (Admin: Users & Incident Types)**   | S2.1 Quản lý tài khoản nội bộ · S2.2 Phân lại vai trò & Khóa tài khoản · S2.3 Danh mục loại sự cố & `suggested_unit_types`                       | P0       |
| **E3 — Tải tệp & Tiếp nhận Cảnh báo (Uploads & Alerts)**     | S3.1 Upload ảnh an toàn · S3.2 Gửi báo cáo REPORTER · S3.3 Nhập tay & Webhook tự động · S3.4 Hàng đợi & Kiểm tra trùng · S3.5 Xử lý Alert        | P0       |
| **E4 — Quản lý Sự cố & Nhật ký Bất biến**                    | S4.1 Tạo & Xác nhận sự cố · S4.2 Danh sách, Chi tiết & Che SĐT · S4.3 Cập nhật thông tin & Đổi ưu tiên · S4.4 Đóng/Hủy/Mở lại · S4.5 Logs        | P0       |
| **E5 — Quản lý Lực lượng & Gợi ý Điều phối (Units)**         | S5.1 Quản lý danh bạ lực lượng · S5.2 Ca trực & Vị trí lực lượng · S5.3 Thuật toán gợi ý lực lượng (Haversine)                                   | P0       |
| **E6 — Động cơ Điều phối Hiện trường (Dispatch Engine)**     | S6.1 Giao lệnh điều phối (Locking) · S6.2 Thu hồi lệnh · S6.3 Việc của tôi & Nhận/Từ chối · S6.4 Cập nhật tiến độ & Suy diễn trạng thái          | P0       |
| **E7 — Bản đồ Số & Đồng bộ Thời gian thực (Map & Socket)**   | S7.1 Socket.IO Gateway & Rooms · S7.2 Domain Events & Listener · S7.3 Frontend Socket Sync · S7.4 Bản đồ Leaflet trực tuyến                      | P0       |
| **E8 — Thông báo Cá nhân & Giám sát SLA**                    | S8.1 Lưu & phát thông báo cá nhân · S8.2 Xem & đánh dấu đã đọc · S8.3 Cron quét vi phạm SLA                                                      | P1       |
| **E9 — Dashboard Phân tích, Thống kê & Demo Tải**            | S9.1 KPI & Sự cố cần chú ý · S9.2 Thống kê theo loại, thời gian & SLA · S9.3 Script giả lập & E2E Golden Flow                                    | P1       |

---

## E0 — Nền móng, Hạ tầng & Core Foundation

> **Mục tiêu:** Dựng khung ứng dụng, cấu hình môi trường, cơ sở dữ liệu và hạ tầng kết nối để mọi module nghiệp vụ phát triển song song. _(Theo hai Execution Plan, E0 đã DONE ở cả BE và FE; cần xác nhận các commit nền tảng đã có trên nhánh tích hợp chung trước khi mở Story mới)._

### S0.1 — [BE] Core Foundation & Docker Environment (P0, Enabler — DONE theo Backend Plan)

**Execution:** BE: BE1 · FE: — · Dependency: xem bảng §0.9 (`S0.1`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ dev, _tôi cần_ khung NestJS chuẩn hóa (env validation, logger, exception filter, response interceptor, security middlewares, Docker), _để_ toàn đội phát triển trên nền tảng thống nhất.

**AC:**

- Given cấu hình `.env` hợp lệ, When khởi động app, Then validate qua Zod (fail-fast nếu thiếu biến), kết nối PostgreSQL qua driver `pg` (`synchronize: false`, `SnakeNamingStrategy`), bật Helmet, CORS whitelist, ValidationPipe, URI versioning `/api/v1` và Swagger tại `/api/docs`.
- Given request thành công hoặc lỗi, When trả về client, Then đi qua `TransformInterceptor` / `AllExceptionsFilter` kèm `x-request-id`.

**Error paths:**

| Tình huống                                             | Hành vi mong đợi                                                        |
| ------------------------------------------------------ | ----------------------------------------------------------------------- |
| Thiếu biến môi trường hoặc `POSTGRES_SYNCHRONIZE=true` | App dừng khởi động ngay (fail-fast) với thông báo lỗi rõ ràng           |
| Database không sẵn sàng                                | `GET /api/v1/health` trả `503 SERVICE_UNAVAILABLE` không lộ credentials |

**Tech note:** `src/bootstrap/setup-app.ts`, `src/config/*`, `src/common/filters/`, `src/common/interceptors/`, `src/common/middlewares/correlation-id.middleware.ts`, `src/shared/entities/base-uuid.entity.ts`.

---

### S0.2 — [BE] Schema 12 bảng, Migration đầu tiên & Seed Data (P0, Enabler)

**Execution:** BE: BE1 · FE: — · Dependency: xem bảng §0.9 (`S0.2`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ dev, _tôi cần_ toàn bộ 12 bảng trong ERD được tạo qua Migration và có dữ liệu mẫu chuẩn, _để_ mọi môi trường có DB giống hệt nhau.

**AC:**

- Có đủ 12 bảng theo [`erd.md`](../03-database/erd.md): `users`, `refresh_tokens`, `incident_types`, `alerts`, `alert_attachments`, `incidents`, `incident_attachments`, `units`, `dispatches`, `dispatch_attachments`, `incident_logs`, `notifications`.
- Các bảng nghiệp vụ chính có `deleted_at`; `incidents`, `dispatches`, `units` có `version` (`@VersionColumn`); có composite index và partial index `IDX_alerts_new_location`.
- Chạy `pnpm migration:run` tạo schema sạch; chạy `pnpm seed` nạp đủ 5 loại sự cố, 5 đội lực lượng, 11 tài khoản mẫu (`{Role}@123`).

**Error paths:**

| Tình huống                         | Hành vi mong đợi                                                        |
| ---------------------------------- | ----------------------------------------------------------------------- |
| Chạy `pnpm seed` lặp lại nhiều lần | Seed phải idempotent (upsert/kiểm tra tồn tại), không lỗi duplicate key |
| Chạy `migration:revert`            | Rollback sạch sẽ các bảng và index đã tạo                               |

**Tech note:** `src/database/migrations/`, `src/database/seeds/seed.ts`, `src/database/data-source.ts`. Thống nhất kiểu khóa chính UUIDv7 sinh tại ứng dụng qua `BaseUuidEntity`.

---

### S0.3 — [BE] Tầng `common/` dùng chung: Enums, Errors, State Machine & Utils (P0, Enabler)

**Execution:** BE: BE1 · FE: — · Dependency: xem bảng §0.9 (`S0.3`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ dev backend, _tôi cần_ các enum, mã lỗi nghiệp vụ, engine máy trạng thái và hàm tiện ích địa lý dùng chung, _để_ tránh trùng lặp logic giữa các module.

**AC:**

- Có đầy đủ enum chuẩn: `UserRole`, `AlertSource`, `AlertStatus`, `IncidentPriority`, `IncidentStatus`, `DispatchStatus`, `UnitType`, `UnitStatus`, `NotificationType`, `LogAction`.
- Có `TransitionRule` + hàm `findTransition()` dùng chung cho máy trạng thái và các lỗi nghiệp vụ chuẩn (`InvalidTransitionError`, `ReasonRequiredError`, `UnitNotAvailableError`, `ForbiddenScopeError`, `ConcurrentModificationError`, ...).
- Có `geo.util.ts` (Haversine tính khoảng cách theo mét & bounding box) và `code-generator.util.ts` (`INC-YYYYMMDD-NNNN`).

**Tech note:** `src/common/enums/`, `src/common/errors/`, `src/common/state-machine/`, `src/common/events/domain-events.ts`, `src/common/utils/`. Unit test bắt buộc 100% cho `geo.util.ts` và `findTransition()`.

---

### S0.4 — [FE] Hạ tầng API Client, TanStack Query, Zustand & Types (P0, Enabler)

**Execution:** BE: — · FE: FE1+FE2 · Dependency: xem bảng §0.9 (`S0.4`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ dev frontend, _tôi cần_ `api-client` tự động gắn token/refresh, `QueryProvider`, `AuthProvider` và bộ `types/` đồng bộ API contract, _để_ ghép các màn hình Figma với Backend thật.

**AC:**

- `services/api-client.ts` tự gắn `Authorization: Bearer <accessToken>` và hỗ trợ refresh token khi nhận `401` (có khóa tránh gọi refresh song song).
- `providers/QueryProvider.tsx` và `lib/query-keys.ts` quản lý cache tập trung.
- `src/types/` phản ánh đúng response format `{ success, statusCode, data, meta?, timestamp, requestId }` và enum từ Backend.

**Error paths:**

| Tình huống                          | Hành vi mong đợi                                                         |
| ----------------------------------- | ------------------------------------------------------------------------ |
| Refresh token thất bại hoặc hết hạn | Xóa phiên ở client, điều hướng về `/login`                               |
| Backend trả lỗi theo format chuẩn   | Parse được `statusCode`, `error`, `message` để hiển thị Toast/Form error |

**Tech note:** `src/services/api-client.ts`, `src/providers/QueryProvider.tsx`, `src/providers/AuthProvider.tsx`, `src/lib/query-keys.ts`, `src/stores/`.

---

## E1 — Xác thực, Phiên làm việc & Phân quyền (Auth & RBAC)

> **Business requirement:** Chỉ cấp quyền truy cập đúng vai trò và phạm vi dữ liệu; đăng ký công khai chỉ tạo tài khoản `REPORTER`; mọi kiểm tra bảo mật thực hiện ở Backend (`FR-AUTH-01` → `FR-AUTH-05`).

### S1.1 — [FE+BE] Đăng ký tài khoản công khai (`REPORTER`) (P0)

**Execution:** BE: BE2 · FE: FE1 · Dependency: xem bảng §0.9 (`S1.1`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ cư dân/nhân viên, _tôi muốn_ tự đăng ký tài khoản, _để_ gửi và theo dõi báo cáo sự cố của mình.

**AC:**

- Given form hợp lệ (email, họ tên, mật khẩu ≥ 8 ký tự, SĐT tùy chọn), When `POST /api/v1/auth/register`, Then tạo user với `role = REPORTER`, `isActive = true`, băm mật khẩu bằng `bcrypt` (salt rounds = 10) và không trả `passwordHash`.
- Given client gửi kèm field `role: 'ADMIN'`, When gửi request, Then `ValidationPipe` (`forbidNonWhitelisted`) từ chối `400` hoặc server bỏ qua và luôn ép `REPORTER`.

**Happy path:**

1. Nhập thông tin đăng ký trên `/register`.
2. Backend kiểm tra trùng email, băm mật khẩu, lưu vào `users`.
3. Trả `201 Created`, Frontend thông báo thành công và chuyển về `/login`.

**Error paths:**

| Tình huống                                  | Hành vi mong đợi                                |
| ------------------------------------------- | ----------------------------------------------- |
| Email đã tồn tại                            | Trả `409` / thông báo email đã được sử dụng     |
| Mật khẩu < 8 ký tự hoặc email sai định dạng | Chặn ở Zod form + DTO (`400 VALIDATION_FAILED`) |

**Tech note:** `POST /api/v1/auth/register` (`@Public()`) · bảng `users` · `FR-AUTH-04`.

---

### S1.2 — [FE+BE] Đăng nhập hệ thống (JWT Access + Refresh) (P0)

**Execution:** BE: BE2 · FE: FE1 · Dependency: xem bảng §0.9 (`S1.2`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ người dùng, _tôi muốn_ đăng nhập bằng email và mật khẩu, _để_ sử dụng hệ thống theo vai trò của mình.

**AC:**

- Given email/mật khẩu đúng và `isActive = true`, When `POST /api/v1/auth/login`, Then cấp `accessToken` (15m) + `refreshToken` (7d), lưu hash SHA-256 của refresh token vào `refresh_tokens` và trả thông tin user (không có `passwordHash`).
- Given tài khoản bị khóa (`isActive = false`) hoặc sai mật khẩu, When đăng nhập, Then trả `401`/`403` với thông báo an toàn.

**Happy path:**

1. Nhập email + password trên `/login`.
2. Backend đối chiếu `bcrypt.compare`, kiểm tra `isActive`.
3. Sinh cặp token, lưu bản ghi `refresh_tokens` (`expiresAt`).
4. Frontend lưu phiên và điều hướng về trang mặc định theo role (`/reports` cho REPORTER, `/my-tasks` cho RESPONDER, `/dashboard` hoặc `/map` cho SOC/ADMIN).

**Error paths:**

| Tình huống                                    | Hành vi mong đợi                                          |
| --------------------------------------------- | --------------------------------------------------------- |
| Sai email hoặc mật khẩu                       | Trả `401 UNAUTHORIZED` ("Email hoặc mật khẩu không đúng") |
| Tài khoản bị vô hiệu hóa (`isActive = false`) | Trả `403` ("Tài khoản đã bị khóa")                        |

**Tech note:** `POST /api/v1/auth/login` (`@Public()`) · bảng `refresh_tokens` · `FR-AUTH-01`.

---

### S1.3 — [FE+BE] Làm mới phiên (Rotation) & Đăng xuất (P0)

**Execution:** BE: BE2 · FE: FE1 · Dependency: xem bảng §0.9 (`S1.3`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ người dùng đang đăng nhập, _tôi muốn_ phiên được làm mới tự động và kết thúc an toàn khi đăng xuất, _để_ vừa tiện dụng vừa bảo mật.

**AC:**

- Given `refreshToken` hợp lệ chưa thu hồi và chưa hết hạn, When `POST /api/v1/auth/refresh`, Then thu hồi token cũ (`revokedAt`), cấp cặp `accessToken` + `refreshToken` mới (token rotation).
- Given người dùng bấm đăng xuất, When `POST /api/v1/auth/logout`, Then thu hồi `refreshToken` hiện tại, xóa token phía client và ngắt kết nối Socket.IO.

**Error paths:**

| Tình huống                                          | Hành vi mong đợi                                            |
| --------------------------------------------------- | ----------------------------------------------------------- |
| Refresh token đã thu hồi / hết hạn / bị tái sử dụng | Trả `401 UNAUTHORIZED`, client xóa phiên và chuyển `/login` |
| Logout khi access token sắp hết hạn                 | Vẫn xóa phiên ở client sạch sẽ                              |

**Tech note:** `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout` · `FR-AUTH-02`.

---

### S1.4 — [BE] Nhận diện user hiện tại (`/auth/me`) & Guards RBAC/Scope (P0)

**Execution:** BE: BE2 · FE: — · Dependency: xem bảng §0.9 (`S1.4`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ backend, _tôi cần_ xác thực mọi endpoint mặc định bằng JWT và kiểm tra vai trò tại Controller, _để_ ngăn chặn truy cập trái phép.

**AC:**

- `JwtAuthGuard` áp dụng toàn cục (`APP_GUARD`), chỉ bỏ qua các route đánh dấu `@Public()`.
- `RolesGuard` đọc metadata từ `@Roles(...)`, trả `403 FORBIDDEN_ROLE` nếu vai trò không hợp lệ.
- `GET /api/v1/auth/me` trả đầy đủ hồ sơ user hiện tại (kèm `unitId` nếu là `RESPONDER`), không trả `passwordHash`.

**Error paths:**

| Tình huống                                             | Mã trả về             |
| ------------------------------------------------------ | --------------------- |
| Thiếu hoặc sai JWT token                               | `401 UNAUTHORIZED`    |
| Đúng JWT nhưng sai vai trò                             | `403 FORBIDDEN_ROLE`  |
| Đúng vai trò nhưng sai phạm vi sở hữu (`own` / `unit`) | `403 FORBIDDEN_SCOPE` |

**Tech note:** `src/common/guards/jwt-auth.guard.ts`, `roles.guard.ts`, `api-key.guard.ts` · `src/common/decorators/` (`@Public`, `@Roles`, `@CurrentUser`) · `FR-AUTH-05`.

---

### S1.5 — [FE] Bảo vệ route & Navigation theo vai trò (P0)

**Execution:** BE: — · FE: FE1 · Dependency: xem bảng §0.9 (`S1.5`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ người dùng, _tôi muốn_ menu điều hướng và route hiển thị đúng quyền hạn của tôi, _để_ tránh truy cập nhầm trang không được phép.

**AC:**

- Given chưa đăng nhập, When truy cập các route trong `(dashboard)`, Then `middleware.ts` / `proxy.ts` hoặc `AuthProvider` điều hướng về `/login`.
- Given đã đăng nhập, When render `Sidebar`, Then chỉ hiện các mục thuộc vai trò của user dựa trên `lib/permissions.ts` (chỉ phục vụ UX, bảo mật thật vẫn ở Backend).

**Tech note:** `frontend/src/lib/permissions.ts`, `frontend/src/middleware.ts` (hoặc `proxy.ts` theo Next.js 16).

---

## E2 — Quản trị Hệ thống (Admin: Users & Incident Types)

> **Business requirement:** Chỉ `ADMIN` được quản lý tài khoản nội bộ, gán vai trò, khóa tài khoản và quản trị danh mục loại sự cố (`FR-ADMIN-01`, `FR-ADMIN-02`).

### S2.1 — [FE+BE] Quản lý tài khoản nội bộ (`ADMIN`) (P0)

**Execution:** BE: BE2 · FE: FE1 · Dependency: xem bảng §0.9 (`S2.1`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ Admin, _tôi muốn_ tạo, xem danh sách và cập nhật thông tin tài khoản nội bộ, _để_ cấp quyền cho nhân sự vận hành SOC và các đội ứng trực.

**AC:**

- Given `ADMIN`, When `POST /api/v1/users` với `role = RESPONDER`, Then bắt buộc có `unitId` hợp lệ; nếu thiếu `unitId` hoặc `unitId` không tồn tại thì từ chối (`400`/`422`).
- Given `GET /api/v1/users`, When lọc theo `role`, `isActive` hoặc tìm kiếm tên/email, Then trả danh sách phân trang, không lộ `passwordHash`.

**Error paths:**

| Tình huống                         | Hành vi mong đợi                                 |
| ---------------------------------- | ------------------------------------------------ |
| Tạo `RESPONDER` không gắn `unitId` | Trả `400/422` yêu cầu chọn đơn vị (`FR-UNIT-05`) |
| Email đã tồn tại                   | Trả `409`                                        |

**Tech note:** `GET/POST /api/v1/users`, `GET/PATCH /api/v1/users/:id` · UI `/admin/users`.

---

### S2.2 — [FE+BE] Phân lại vai trò & Khóa/Mở tài khoản (P0)

**Execution:** BE: BE2 · FE: FE1 · Dependency: xem bảng §0.9 (`S2.2`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ Admin, _tôi muốn_ đổi vai trò hoặc khóa/mở tài khoản người dùng, _để_ kiểm soát an ninh khi nhân sự thay đổi nhiệm vụ hoặc nghỉ việc.

**AC:**

- Given `ADMIN` đổi vai trò (`PATCH /api/v1/users/:id/role`) hoặc khóa tài khoản (`PATCH /api/v1/users/:id/status` với `isActive: false`), When lưu thành công, Then thu hồi `refresh_tokens` đang hoạt động và phát sự kiện nội bộ để `RealtimeGateway` ngắt socket của `user:{id}`.
- Given tài khoản bị khóa, When người dùng đó gọi API hoặc handshake Socket.IO, Then bị từ chối.

**Error paths:**

| Tình huống                                                              | Hành vi mong đợi       |
| ----------------------------------------------------------------------- | ---------------------- |
| Admin tự khóa chính mình hoặc đổi role thành `RESPONDER` thiếu `unitId` | Chặn với lỗi `400/422` |

**Tech note:** `PATCH /api/v1/users/:id/role`, `PATCH /api/v1/users/:id/status` · `io.in(Rooms.user(id)).disconnectSockets()`.

---

### S2.3 — [FE+BE] Quản trị danh mục loại sự cố (`incident-types`) (P0)

**Execution:** BE: BE2 · FE: FE1 · Dependency: xem bảng §0.9 (`S2.3`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ Admin, _tôi muốn_ thêm, sửa, vô hiệu hóa loại sự cố và cấu hình `suggested_unit_types`, _để_ hệ thống phân loại và gợi ý điều phối chính xác.

**AC:**

- Mọi vai trò đã xác thực có thể gọi `GET /api/v1/incident-types` để lấy danh mục đang hoạt động (`isActive = true`).
- Chỉ `ADMIN` được `POST /api/v1/incident-types`, `PATCH /api/v1/incident-types/:id`, và vô hiệu hóa (`isActive = false`, không xóa cứng).
- Cập nhật `suggested_unit_types` giữ nguyên thứ tự ưu tiên chuyên môn (`BR-15`).

**Tech note:** Bảng `incident_types` · UI `/admin/incident-types` · `FR-ADMIN-02`.

---

## E3 — Tải tệp & Tiếp nhận Cảnh báo (Uploads & Alerts)

> **Business requirement:** Tiếp nhận cảnh báo từ 3 nguồn (`REPORTER`, `OPERATOR`, `AUTOMATED`); chống spam Reporter; hỗ trợ phát hiện trùng lặp ≤100m & ≤10 phút và chỉ cho phép Operator xác nhận/loại bỏ/gộp (`FR-ALERT-01` → `FR-ALERT-08`).

### S3.1 — [FE+BE] Upload ảnh hiện trường an toàn (P0)

**Execution:** BE: BE3 · FE: FE1 · Dependency: xem bảng §0.9 (`S3.1`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ người báo cáo / lực lượng ứng trực, _tôi muốn_ tải ảnh minh chứng lên hệ thống, _để_ Operator và đội hiện trường đánh giá trực quan.

**AC:**

- Given một ảnh JPEG, PNG hoặc WebP không quá 5 MiB, When gọi `POST /api/v1/uploads` bằng multipart, Then backend đối chiếu MIME và magic bytes, lưu ảnh dưới khóa UUIDv7 trong Cloudflare R2 riêng tư và trả metadata. Mỗi báo cáo hoặc cập nhật nhận tối đa 5 ID ảnh.
- Backend trả ảnh qua endpoint xác thực. Trong S3.1, ảnh mới tải chỉ người tải được đọc. Quyền xem ảnh gắn với báo cáo, sự cố hoặc lệnh điều phối được kiểm tra qua tài nguyên nghiệp vụ tương ứng.

**Error paths:**

| Tình huống                                                        | Hành vi mong đợi                          |
| ----------------------------------------------------------------- | ----------------------------------------- |
| File > 5 MiB, nhiều hơn một file/request hoặc báo cáo gắn > 5 ảnh | Từ chối `400 VALIDATION_FAILED` (`BR-10`) |
| File giả mạo đuôi (magic bytes không phải ảnh)                    | Từ chối `400`                             |

**Tech note:** `POST /api/v1/uploads` và `GET /api/v1/uploads/:id` qua backend · `NFR-02`, `50-security-rbac.md`.

---

### S3.2 — [FE+BE] Người báo cáo gửi cảnh báo (`REPORTER`) (P0)

**Execution:** BE: BE3 · FE: FE1 · Dependency: xem bảng §0.9 (`S3.2`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ Reporter, _tôi muốn_ gửi báo cáo sự cố kèm vị trí và ảnh, _để_ trung tâm SOC tiếp nhận xử lý kịp thời.

**AC:**

- Given mô tả hợp lệ, tọa độ (`latitude`, `longitude`), loại đề xuất (tùy chọn) và danh sách ảnh (tùy chọn, ≤ 5), When `POST /api/v1/alerts`, Then tạo Alert với `source = REPORTER`, `status = NEW`, `reporterId = user.id`, `receivedAt = now()`.
- Given Reporter gửi vượt ngưỡng chống spam (`FR-ALERT-08`), When gọi API, Then trả `429 RATE_LIMIT_EXCEEDED`.
- Sau khi commit transaction, phát `alert.created` tới `role:OPERATOR`, `role:COMMANDER`.

**Tech note:** `POST /api/v1/alerts` · bảng `alerts`, `alert_attachments` · UI `/reports/new` (`BR-13`).

---

### S3.3 — [FE+BE] Nhập cảnh báo thủ công & Webhook tự động (`AUTOMATED`) (P0)

**Execution:** BE: BE3 · FE: FE1 · Dependency: xem bảng §0.9 (`S3.3`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ Operator, Commander hoặc hệ thống cảm biến, _tôi muốn_ đẩy cảnh báo vào hàng đợi SOC qua nhập tay hoặc webhook, _để_ không bỏ sót nguồn tin nào.

**AC:**

- **Thủ công (`OPERATOR`, `COMMANDER`):** `POST /api/v1/alerts/manual` ghi nhận `source = OPERATOR`, hỗ trợ tùy chọn "Lưu và xác nhận ngay" (chạy `NEW → CONFIRMED` tạo Incident trong cùng 1 transaction).
- **Tự động (`AUTOMATED`):** `POST /api/v1/alerts/automated` bảo vệ bằng `ApiKeyGuard` (`x-api-key = ALERT_API_KEY`); loại sự cố và priority từ cảm biến chỉ là đề xuất (`BR-14`), Alert luôn khởi tạo ở `NEW`.

**Error paths:**

| Tình huống                         | Hành vi mong đợi       |
| ---------------------------------- | ---------------------- |
| Webhook thiếu hoặc sai `x-api-key` | Trả `401 UNAUTHORIZED` |

**Tech note:** `ApiKeyGuard` · UI `/alerts/new` · `FR-ALERT-02`, `FR-ALERT-03`.

---

### S3.4 — [FE+BE] Hàng đợi cảnh báo `NEW` & Phát hiện trùng lặp (P0)

**Execution:** BE: BE3 · FE: FE1 · Dependency: xem bảng §0.9 (`S3.4`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ Operator, _tôi muốn_ xem hàng đợi cảnh báo mới và được gợi ý các cảnh báo/sự cố trùng lân cận, _để_ ưu tiên xử lý nhanh và tránh tạo trùng sự cố.

**AC:**

- `GET /api/v1/alerts` trả danh sách Alert `NEW` (hoặc lọc theo `status`), sắp xếp theo mức ưu tiên và `receivedAt` (hiển thị thời gian chờ SLA).
- `GET /api/v1/alerts/:id/check-duplicate` lọc các Alert/Incident mở trong bán kính ≤ 100m (bounding box + Haversine) và lệch thời gian ≤ 10 phút (`FR-ALERT-07`). Chỉ **gợi ý**, không tự động gộp (`BR-11`).

**Tech note:** Partial index `IDX_alerts_new_location` · `geo.util.ts` · UI `/alerts`.

---

### S3.5 — [FE+BE] Xử lý cảnh báo: Xác nhận, Loại bỏ, Gộp (P0)

**Execution:** BE: BE3 · FE: FE1 · Dependency: xem bảng §0.9 (`S3.5`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ Operator, _tôi muốn_ xác nhận cảnh báo thành sự cố, loại bỏ cảnh báo giả hoặc gộp vào sự cố đang mở, _để_ chuyển giao sang quy trình điều phối.

**AC:**

- **Xác nhận (`POST /api/v1/alerts/:id/confirm`, `TR-AL-01`):** Yêu cầu đủ `incidentTypeId`, `priority`, tọa độ; trong **1 transaction**, chuyển Alert `NEW → CONFIRMED`, tạo mới `Incident` ở trạng thái **`CONFIRMED`** với mã `INC-YYYYMMDD-NNNN`, gán `alert.incidentId`, ghi `incident_logs`. Sau commit phát `alert.resolved`, `incident.created`.
- **Loại bỏ (`POST /api/v1/alerts/:id/dismiss`, `TR-AL-02`):** Bắt buộc có `reason` (`BR-02`, thiếu trả `422 REASON_REQUIRED`); chuyển `NEW → DISMISSED`, lưu `handledAt`, `dismissReason`; phát `alert.resolved` (kèm phòng `user:{reporterId}` để Reporter biết kết quả).
- **Gộp (`POST /api/v1/alerts/:id/merge`, `TR-AL-03`):** Chọn `targetIncidentId` đang mở (`NEW`, `CONFIRMED`, `DISPATCHED`, `IN_PROGRESS`); chuyển `NEW → MERGED`, gán `alert.incidentId`, ghi `incident_logs` trên sự cố đích; phát `alert.resolved`, `incident.updated`.

**Error paths:**

| Tình huống                            | Hành vi mong đợi                 |
| ------------------------------------- | -------------------------------- |
| Thao tác trên Alert không còn ở `NEW` | Trả `409 INVALID_TRANSITION`     |
| Xác nhận thiếu loại hoặc mức ưu tiên  | Trả `422 MISSING_CLASSIFICATION` |
| Loại bỏ thiếu lý do                   | Trả `422 REASON_REQUIRED`        |

**Tech note:** `alerts/alert-transitions.ts` · `incidents.service.ts` · `incident-logs.service.ts`.

---

## E4 — Quản lý Sự cố & Nhật ký Bất biến

> **Business requirement:** Toàn bộ vòng đời sự cố do Backend kiểm soát qua máy trạng thái và `allowedActions`; mọi thay đổi được lưu vết bất biến vào `incident_logs`; bảo vệ SĐT người báo cáo (`BR-09`).

### S4.1 — [FE+BE] Tạo sự cố trực tiếp & Xác nhận `NEW → CONFIRMED` (P0)

**Execution:** BE: BE3 · FE: FE1 · Dependency: xem bảng §0.9 (`S4.1`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ Operator/Commander, _tôi muốn_ tạo trực tiếp một sự cố hoặc xác nhận sự cố từ trạng thái `NEW`, _để_ xử lý các tình huống phát sinh không qua hàng đợi cảnh báo.

**AC:**

- `POST /api/v1/incidents` luôn tạo sự cố trực tiếp ở `NEW`, kể cả khi đủ thông tin. Xác nhận qua endpoint riêng theo TR-IN-01; tạo từ Alert đã duyệt ở `CONFIRMED` thuộc E3. Mã duy nhất `INC-YYYYMMDD-NNNN` (`BR-01`) và log khởi tạo là bắt buộc.
- `POST /api/v1/incidents/:id/confirm` (`TR-IN-01`) kiểm tra đủ loại, mức ưu tiên, vị trí → chuyển `NEW → CONFIRMED`, ghi `confirmedAt` và `incident_logs`.

**Tech note:** `code-generator.util.ts` · `incident-transitions.ts`.

---

### S4.2 — [FE+BE] Xem danh sách, Chi tiết sự cố (`allowedActions`) & Che SĐT (`BR-09`) (P0)

**Execution:** BE: BE3 · FE: FE2 (list), FE1 (detail) · Dependency: xem bảng §0.9 (`S4.2`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ người dùng có thẩm quyền, _tôi muốn_ xem danh sách và chi tiết sự cố trong phạm vi quyền của mình, _để_ nắm rõ hiện trạng và các hành động được phép thực hiện.

**AC:**

- **Phạm vi dữ liệu (`FR-INC-06`, `FR-AUTH-05`):**
  - `OPERATOR`, `COMMANDER`, `ADMIN`: xem tất cả (ADMIN chỉ đọc, `allowedActions = []`).
  - `RESPONDER`: chỉ xem sự cố đang được giao cho `user.unitId`.
  - `REPORTER`: chỉ xem sự cố/báo cáo do mình gửi (`own`).
- **Bảo mật dữ liệu (`BR-09`):** Trường `reporter.phone` **chỉ** trả về cho `OPERATOR` và `COMMANDER`; bị ẩn (`null`/loại bỏ) với `RESPONDER`, `ADMIN` và danh sách chung.
- Chi tiết sự cố trả về mảng `allowedActions` tính từ trạng thái hiện tại + vai trò người gọi (`FR-INC-07`).

**Tech note:** `GET /api/v1/incidents`, `GET /api/v1/incidents/:id` · UI `/incidents`, `/incidents/[id]`, `/reports`, `/reports/[id]`.

---

### S4.3 — [FE+BE] Cập nhật thông tin sự cố & Thay đổi mức ưu tiên (P0)

**Execution:** BE: BE3 · FE: FE1 · Dependency: xem bảng §0.9 (`S4.3`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ Operator/Commander, _tôi muốn_ chỉnh sửa thông tin, vị trí hoặc nâng/hạ mức ưu tiên sự cố, _để_ hồ sơ phản ánh đúng thực tế hiện trường.

**AC:**

- `PATCH /api/v1/incidents/:id` cho phép sửa tiêu đề, loại, mô tả, vị trí chỉ ở `NEW`/`CONFIRMED`/`DISPATCHED`/`IN_PROGRESS` theo state machine §4.4; chặn core fields ở `RESOLVED`/`CLOSED`/`CANCELLED`. Client gửi `version`, server kiểm tra nguyên tử chống ghi đè và ghi `fromValue`/`toValue` vào `incident_logs`. Đổi priority qua endpoint riêng để không bỏ qua lý do BR-12.
- `PATCH /api/v1/incidents/:id/priority` bắt buộc có `reason` (`BR-12`), ghi log thay đổi mức ưu tiên và phát `incident.updated`.

**Error paths:**

| Tình huống                        | Hành vi mong đợi                  |
| --------------------------------- | --------------------------------- |
| Đổi ưu tiên không nhập lý do      | Trả `422 REASON_REQUIRED`         |
| Xung đột version do sửa đồng thời | Trả `409 CONCURRENT_MODIFICATION` |

**Tech note:** `incidents.service.ts` · `incident_logs` (`oldValue`, `newValue`, `reason`).

---

### S4.4 — [FE+BE] Đóng, Hủy và Mở lại sự cố (P0)

**Execution:** BE: BE3 + BE1/BE4 · FE: FE1 · Dependency: xem bảng §0.9 (`S4.4`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ Operator/Commander, _tôi muốn_ đóng sự cố đã xử lý xong, hủy sự cố không còn hợp lệ hoặc mở lại sự cố nếu phát sinh lại, _để_ quản lý vòng đời sự cố khép kín.

**AC:**

- **Đóng (`POST /api/v1/incidents/:id/close`, `TR-IN-07`):** `OPERATOR`/`COMMANDER`; chỉ từ `RESOLVED → CLOSED`; bắt buộc `resolutionNote` (`422 RESOLUTION_REQUIRED`); ghi `closedAt`, thông báo người báo cáo.
- **Hủy (`POST /api/v1/incidents/:id/cancel`, `TR-IN-08`):** `OPERATOR`/`COMMANDER`; chỉ trước `RESOLVED`; bắt buộc `reason`; trong **1 transaction** (lock `INCIDENT → DISPATCH → UNIT`), thu hồi toàn bộ lệnh active (`CANCELLED`), giải phóng các `Unit` về `AVAILABLE`, ghi `cancelledAt` và `incident_logs`. Sau commit phát `incident.updated`, `dispatch.updated`, `unit.updated`.
- **Mở lại (`POST /api/v1/incidents/:id/reopen`, `TR-IN-09`):** Chỉ **`COMMANDER`**; từ `RESOLVED`/`CLOSED → CONFIRMED`; bắt buộc `reason`; xóa `resolvedAt`/`closedAt`, giữ nguyên lịch sử lệnh cũ, không reset đồng hồ SLA; ghi log và phát `incident.updated`.

**Tech note:** `incident-transitions.ts` · `dispatch.service.ts` (khi hủy sự cố có lệnh active).

---

### S4.5 — [FE+BE] Nhật ký bất biến (`incident-logs`) & Timeline (P0)

**Execution:** BE: BE2 · FE: FE1 · Dependency: xem bảng §0.9 (`S4.5`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ người dùng vận hành, _tôi muốn_ xem dòng thời gian mọi biến động của sự cố, _để_ truy vết trách nhiệm và phục vụ hậu kiểm.

**AC:**

- Mọi thay đổi trạng thái/thông tin sự cố và lệnh điều phối đều gọi `IncidentLogsService.record(...)` trong cùng transaction.
- `incident_logs` chỉ có `INSERT`, không có `updated_at`/`deleted_at` và không có endpoint sửa/xóa (`FR-LOG-02`).
- `GET /api/v1/incidents/:id/logs` trả timeline theo thời gian cho `OPERATOR`, `COMMANDER`, `ADMIN` và `RESPONDER` (nếu thuộc sự cố được giao); không mở timeline nội bộ cho `REPORTER` (`BR-09`).

**Tech note:** `modules/incident-logs/` · UI Timeline trên `/incidents/[id]`.

---

## E5 — Quản lý Lực lượng & Gợi ý Điều phối (Units)

> **Business requirement:** Quản lý danh bạ 4 nhóm lực lượng (`SECURITY`, `FIRE_FIGHTING`, `MEDICAL`, `TECHNICAL`); lực lượng chỉ `OFFLINE` khi không có lệnh hoạt động; gợi ý điều phối ưu tiên chuyên môn trước, cự ly Haversine sau (`BR-07`, `BR-15`).

### S5.1 — [FE+BE] Quản lý danh bạ lực lượng (`units`) (P0)

**Execution:** BE: BE4 · FE: FE2 (đề xuất) · Dependency: xem bảng §0.9 (`S5.1`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ Admin/Operator, _tôi muốn_ xem và quản trị danh sách các đội lực lượng, _để_ nắm rõ năng lực ứng trực hiện có.

**AC:**

- `GET /api/v1/units` trả danh sách lực lượng kèm trạng thái (`AVAILABLE`, `BUSY`, `OFFLINE`), tọa độ hiện tại và bộ lọc cho `OPERATOR`, `COMMANDER`, `ADMIN`.
- `POST /api/v1/units` và `PATCH /api/v1/units/:id` (`ADMIN`, `OPERATOR`) tạo/sửa thông tin danh bạ; không cho phép đặt tay trạng thái `BUSY` (`BR-07`).

**Tech note:** Bảng `units` · UI `/units`.

---

### S5.2 — [FE+BE] Cập nhật ca trực (`AVAILABLE ↔ OFFLINE`) & Vị trí lực lượng (P0)

**Execution:** BE: BE4 · FE: FE2 (đề xuất) · Dependency: xem bảng §0.9 (`S5.2`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ Responder hoặc điều phối viên, _tôi muốn_ bật/tắt ca trực và cập nhật tọa độ hiện tại của đội mình, _để_ hệ thống điều phối chính xác.

**AC:**

- `PATCH /api/v1/units/:id/status`: cho phép `AVAILABLE ↔ OFFLINE` (`RESPONDER` đúng `unitId` của mình, hoặc `OPERATOR`/`COMMANDER`; ADMIN không đổi ca trực). Nếu đơn vị đang `BUSY` hoặc còn lệnh hoạt động, chặn ngay với `409 UNIT_HAS_ACTIVE_DISPATCH`.
- `PATCH /api/v1/units/:id/location`: cập nhật tọa độ thủ công (`latitude`, `longitude`) độc lập với trạng thái ca trực (`FR-UNIT-03`); chỉ OPERATOR hoặc RESPONDER đúng đơn vị. GET `/units/:id` bổ sung RESPONDER đúng đơn vị để hiển thị ca trực. Quyền đã được người dùng chốt ngày 13/12/2026 theo API Contract.
- Sau commit, phát `unit.updated` tới `role:OPERATOR`, `role:COMMANDER`.

**Tech note:** `units/unit-transitions.ts` · kiểm tra scope `unitId` với `RESPONDER`.

---

### S5.3 — [FE+BE] Thuật toán gợi ý lực lượng điều phối (P0)

**Execution:** BE: BE4 · FE: FE1 (modal), FE2 (map) · Dependency: xem bảng §0.9 (`S5.3`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ Operator/Commander, _tôi muốn_ hệ thống gợi ý danh sách các đội sẵn sàng xếp hạng theo chuyên môn và khoảng cách gần nhất, _để_ ra quyết định giao lệnh nhanh chóng.

**AC:**

- `GET /api/v1/units/suggestions?incidentId=...` chỉ lấy các đơn vị `status = AVAILABLE`.
- Sắp xếp theo: (1) Thứ tự ưu tiên chuyên môn trong `incidentType.suggestedUnitTypes` (nhóm phù hợp nhất lên đầu, các đội khác xếp sau), (2) Khoảng cách Haversine (mét) từ vị trí `Unit` đến vị trí `Incident` tăng dần (`FR-DISP-01`, `BR-11`, `BR-15`).
- Trả kèm khoảng cách tính bằng mét và nhãn nhóm gợi ý ("Phù hợp nhất" / "Đơn vị sẵn sàng khác").

**Tech note:** `geo.util.ts` (`haversineDistanceMeters`) · tích hợp vào `DispatchDialog` trên FE.

---

## E6 — Động cơ Điều phối Hiện trường (Dispatch Engine)

> **Business requirement:** Xương sống tác chiến của SafeOps: giao lệnh thủ công cho đơn vị `AVAILABLE`; chống deadlock bằng thứ tự khóa `INCIDENT → DISPATCH → UNIT`; tự động suy diễn trạng thái sự cố qua hàm thuần `deriveIncidentStatus` (`BR-05`, `BR-06`, `BR-07`, `BR-08`).

### S6.1 — [FE+BE] Giao lệnh điều phối thủ công (`POST /api/v1/dispatches`) (P0)

**Execution:** BE: BE4 + BE1 · FE: FE1 · Dependency: xem bảng §0.9 (`S6.1`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ Operator/Commander, _tôi muốn_ giao lệnh điều phối cho một hoặc nhiều đơn vị sẵn sàng (kể cả ngoài gợi ý chuyên môn), _để_ xử lý sự cố kịp thời.

**AC:**

- Sự cố phải ở trạng thái cho phép giao lệnh (`CONFIRMED`, `DISPATCHED`, `IN_PROGRESS`), nếu không trả `409 INCIDENT_NOT_DISPATCHABLE`.
- Thực thi trong **1 transaction** với khóa bi quan theo đúng thứ tự **`INCIDENT → DISPATCH → UNIT`** (`pessimistic_write`) và kiểm tra `@VersionColumn`.
- Đơn vị được chọn phải ở `AVAILABLE`; nếu đang `BUSY` hoặc `OFFLINE` thì rollback và trả `409 UNIT_NOT_AVAILABLE` (`BR-07`).
- Tạo `Dispatch` ở `ASSIGNED`, chuyển `Unit` sang `BUSY` (`TR-UN-01`), suy diễn lại `Incident` (`CONFIRMED → DISPATCHED` nếu là lệnh đầu), ghi `incident_logs`.
- Sau commit phát `dispatch.assigned` (tới `unit:{unitId}`), `dispatch.updated`, `unit.updated`, `incident.updated`.

**Tech note:** `modules/dispatch/dispatch.service.ts` · `derive-incident-status.ts` · UI `DispatchDialog` tại `/incidents/[id]`.

---

### S6.2 — [FE+BE] Thu hồi lệnh điều phối (`CANCELLED`) (P0)

**Execution:** BE: BE4 + BE1 · FE: FE1 · Dependency: xem bảng §0.9 (`S6.2`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ Operator/Commander, _tôi muốn_ thu hồi một lệnh đang hoạt động kèm lý do, _để_ điều chuyển lực lượng khác khi cần.

**AC:**

- `POST /api/v1/dispatches/:id/cancel` chỉ áp dụng cho lệnh đang hoạt động (`ASSIGNED`, `ACCEPTED`, `EN_ROUTE`, `ON_SCENE`), bắt buộc `reason` (`422 REASON_REQUIRED`).
- Trong 1 transaction (`INCIDENT → DISPATCH → UNIT`): đặt `Dispatch` thành `CANCELLED`, giải phóng `Unit` về `AVAILABLE` nếu hết lệnh hoạt động (`TR-UN-02`), chạy `deriveIncidentStatus` để cập nhật lại `Incident` (ví dụ `IN_PROGRESS → DISPATCHED` hoặc `→ CONFIRMED`), ghi `incident_logs`.
- Sau commit phát `dispatch.updated`, `unit.updated`, `incident.updated`.

**Tech note:** `dispatch-transitions.ts` · `derive-incident-status.ts`.

---

### S6.3 — [FE+BE] Danh sách "Việc của tôi" & Chấp nhận/Từ chối lệnh (`RESPONDER`) (P0)

**Execution:** BE: BE4 · FE: FE2 · Dependency: xem bảng §0.9 (`S6.3`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ Responder, _tôi muốn_ xem các lệnh giao cho đội mình và bấm Chấp nhận hoặc Từ chối (có lý do), _để_ xác nhận nhận nhiệm vụ hoặc báo lại nếu không thể thực hiện.

**AC:**

- `GET /api/v1/dispatches/my-tasks`: chỉ trả các lệnh có `dispatch.unitId === user.unitId`.
- **Chấp nhận (`POST /api/v1/dispatches/:id/accept`):** Kiểm tra scope `unitId`, chuyển `ASSIGNED → ACCEPTED`, ghi `acceptedAt` và `incident_logs`.
- **Từ chối (`POST /api/v1/dispatches/:id/decline`):** Bắt buộc `reason` (`422 REASON_REQUIRED`); trong 1 transaction chuyển `ASSIGNED → DECLINED`, trả `Unit` về `AVAILABLE`, suy diễn lại `Incident` (về `CONFIRMED` nếu không còn lệnh hoạt động, **không tự động giao lại** theo `BR-08`), ghi log và tạo thông báo cho Operator.

**Error paths:**

| Tình huống                                      | Hành vi mong đợi          |
| ----------------------------------------------- | ------------------------- |
| Responder của Đội B thao tác lên lệnh của Đội A | Trả `403 FORBIDDEN_SCOPE` |
| Từ chối không nhập lý do                        | Trả `422 REASON_REQUIRED` |

**Tech note:** UI `/my-tasks` và `/my-tasks/[id]`.

---

### S6.4 — [FE+BE] Cập nhật tiến độ hiện trường & Suy diễn trạng thái Sự cố (P0)

**Execution:** BE: BE4 + BE1 · FE: FE2 · Dependency: xem bảng §0.9 (`S6.4`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ Responder, _tôi muốn_ cập nhật tiến độ `Đang đến → Đã đến → Hoàn thành` kèm ghi chú/ảnh kết quả, _để_ SOC theo dõi trực tiếp và hệ thống tự động cập nhật trạng thái sự cố.

**AC:**

- **Đang đến (`POST /api/v1/dispatches/:id/en-route`):** `ACCEPTED → EN_ROUTE`, ghi `enRouteAt`.
- **Đã đến (`POST /api/v1/dispatches/:id/on-scene`):** `EN_ROUTE → ON_SCENE`, ghi `onSceneAt` (và `firstOnSceneAt` của Incident nếu là lần đầu); `deriveIncidentStatus` tự động chuyển Incident sang **`IN_PROGRESS`** (`BR-05`).
- **Hoàn thành (`POST /api/v1/dispatches/:id/done`):** `ON_SCENE → DONE`, lưu `resultNote` + tối đa 5 ảnh vào `dispatch_attachments` (`BR-10`), giải phóng `Unit` về `AVAILABLE`; nếu không còn lệnh hoạt động nào khác và có ít nhất 1 lệnh `DONE`, `deriveIncidentStatus` tự chuyển Incident sang **`RESOLVED`** (không tự chuyển `CLOSED`, `BR-05`).
- Toàn bộ trường hợp của `deriveIncidentStatus` và `dispatch-transitions` phải có Unit Test 100% pass.

**Tech note:** `src/modules/incidents/derive-incident-status.ts` · bảng `dispatch_attachments` · `60-git-testing.md`.

---

## E7 — Bản đồ Số & Đồng bộ Thời gian thực (Leaflet Map & Socket.IO)

> **Business requirement:** Mọi cập nhật trạng thái phát sinh sau commit phải đồng bộ tức thì tới đúng phòng (Room) mà không làm lộ dữ liệu nhạy cảm (`BR-09`, `NFR-06`).

### S7.1 — [BE] Socket.IO Gateway, JWT Handshake & Room Routing (P0)

**Execution:** BE: BE4 · FE: — · Dependency: xem bảng §0.9 (`S7.1`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ backend, _tôi cần_ cổng WebSocket xác thực JWT và tự động phân phòng theo user/role/unit, _để_ truyền phát sự kiện đúng đối tượng.

**AC:**

- Client kết nối qua `auth: { token }`; Gateway xác thực JWT lúc handshake, từ chối `UNAUTHORIZED` nếu sai/hết hạn hoặc user bị khóa.
- Kết nối thành công tự join vào `user:{userId}`, `role:{ROLE}`, và `unit:{unitId}` (nếu `RESPONDER`) thông qua helper `Rooms.*`.
- Tự động ngắt kết nối khi JWT hết hạn (`exp`) hoặc khi nhận tín hiệu khóa/đổi role tài khoản từ Admin.

**Tech note:** `src/modules/realtime/realtime.gateway.ts`, `rooms.ts` · `docs/02-architecture/realtime-events.md`.

---

### S7.2 — [BE] Domain Events & `RealtimeListener` (Post-Commit) (P0)

**Execution:** BE: BE4 · FE: — · Dependency: xem bảng §0.9 (`S7.2`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ backend, _tôi cần_ tách biệt module nghiệp vụ khỏi Socket.IO thông qua `EventEmitter2`, _để_ không có phụ thuộc vòng và đảm bảo chỉ phát sự kiện sau khi transaction commit.

**AC:**

- Các service nghiệp vụ chỉ gọi `eventEmitter.emit(...)` **sau khi** `queryRunner.commitTransaction()` thành công.
- `RealtimeListener` lắng nghe toàn bộ 9 sự kiện chuẩn (`alert.created`, `alert.resolved`, `incident.created`, `incident.updated`, `dispatch.assigned`, `dispatch.updated`, `unit.updated`, `sla.breached`, `notification.created`) và định tuyến payload tối giản (kèm `eventId`, `occurredAt`, không chứa SĐT/mô tả dài/ảnh) đến đúng phòng bằng `.to(...).emit(...)`.

**Tech note:** `src/modules/realtime/realtime.listener.ts`, `events/socket-events.ts`.

---

### S7.3 — [FE] `SocketProvider`, Dedupe, Debounce & ConnectionBadge (P0)

**Execution:** BE: — · FE: FE2 · Dependency: xem bảng §0.9 (`S7.3`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ người dùng web, _tôi muốn_ giao diện tự động làm mới dữ liệu khi có biến động và hiển thị rõ trạng thái kết nối, _để_ không cần F5 trang.

**AC:**

- `providers/SocketProvider.tsx` kết nối với access token hiện tại; cập nhật trạng thái lên `ConnectionBadge` & `ConnectionBanner` (Xanh: Đã kết nối / Vàng: Đang kết nối lại / Đỏ: Mất kết nối).
- Khử trùng lặp bằng Set 50 `eventId` gần nhất; gộp tần suất `invalidateQueries` trong ~300ms khi nhận hàng loạt sự kiện.
- Khi socket `connect` lại sau khi mất mạng, tự động gọi `queryClient.invalidateQueries()` để đồng bộ lại toàn bộ dữ liệu từ REST (`NFR-06`).

**Tech note:** `src/providers/SocketProvider.tsx`, `src/lib/realtime/event-handlers.ts`, `src/lib/realtime/notify.ts`.

---

### S7.4 — [FE] Bản đồ Leaflet Trực tuyến (Operator / Reporter) (P0)

**Execution:** BE: — · FE: FE2 (map), FE1 (report) · Dependency: xem bảng §0.9 (`S7.4`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ Operator/Commander (và Reporter khi gửi báo cáo), _tôi muốn_ quan sát sự cố, lực lượng trên bản đồ số Leaflet và lọc theo lớp/mức độ, _để_ điều phối trực quan theo vị trí thực tế.

**AC:**

- Import Leaflet bằng `next/dynamic` với `ssr: false`; tâm mặc định TP.HCM `[10.7625, 106.6600]`.
- Trên `/map`: hiển thị marker sự cố (theo màu ưu tiên) và lực lượng (theo trạng thái) từ dữ liệu API thật theo đúng phạm vi vai trò (`FR-MAP-01` → `FR-MAP-05`); bấm marker mở popup tóm tắt và link sang `/incidents/[id]`.
- Trên `/reports/new`: cho phép Reporter bấm chọn vị trí trên bản đồ hoặc lấy GPS trình duyệt (`FR-MAP-04`).

**Tech note:** `src/features/map/` (`LeafletCanvas.tsx`, `OperatorMapScreen.tsx`), `src/features/reports/components/CampusMap.tsx`.

---

## E8 — Thông báo Cá nhân & Giám sát SLA

> **Business requirement:** Lưu trữ thông báo cá nhân vào DB trước khi đẩy realtime để người dùng offline vẫn xem lại được; quét định kỳ vi phạm SLA mỗi 30 giây (`FR-NOTI-01..03`, `FR-INC-10`, `FR-SLA-01..02`).

### S8.1 — [BE] Lưu & Phát thông báo cá nhân (`NotificationsListener`) (P1)

**Execution:** BE: BE2 · FE: — · Dependency: xem bảng §0.9 (`S8.1`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ hệ thống, _tôi cần_ lưu thông báo vào bảng `notifications` trước khi phát `notification.created`, _để_ không mất thông báo khi người dùng ngoại tuyến.

**AC:**

- Lắng nghe các domain event (giao lệnh cho đội, từ chối lệnh, đóng sự cố cho Reporter, vi phạm SLA cho Operator/Commander).
- `INSERT` vào bảng `notifications` thành công rồi mới phát `notification.created` vào phòng `user:{userId}`.

**Tech note:** `src/modules/notifications/listeners/` · bảng `notifications`.

---

### S8.2 — [FE+BE] Xem, Đếm chưa đọc & Đánh dấu đã đọc thông báo (P1)

**Execution:** BE: BE2 · FE: FE2 (đề xuất) · Dependency: xem bảng §0.9 (`S8.2`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ người dùng, _tôi muốn_ xem danh sách thông báo của riêng tôi và đánh dấu đã đọc, _để_ nắm bắt các việc cần xử lý.

**AC:**

- `GET /api/v1/notifications` (phân trang), `GET /api/v1/notifications/unread-count`, `PATCH /api/v1/notifications/:id/read` (kiểm tra sở hữu `userId`), `POST /api/v1/notifications/mark-all-read`.
- Frontend tích hợp chuông thông báo trên `Header` và trang `/notifications`.

**Tech note:** `modules/notifications/` · kiểm tra scope `own` (`403 FORBIDDEN_SCOPE` nếu đánh dấu thông báo của người khác).

---

### S8.3 — [FE+BE] Tác vụ nền quét vi phạm SLA (`@Cron`) (P1)

**Execution:** BE: BE4 · FE: FE2 (đề xuất) · Dependency: xem bảng §0.9 (`S8.3`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ Operator/Commander, _tôi muốn_ nhận cảnh báo đỏ ngay khi cảnh báo chờ xác nhận hoặc sự cố đang xử lý vượt hạn mức SLA, _để_ can thiệp kịp thời.

**AC:**

- Cron job chạy mỗi `SLA_CHECK_INTERVAL_SECONDS` (mặc định 30s) quét `alerts` ở `NEW` quá hạn xác nhận và `incidents` đã xác nhận, chưa điều phối lần đầu, quá hạn điều phối theo `sla.constants.ts`. Phạm vi hai SLA theo SRS/ERD được người dùng xác nhận ngày 15/12/2026; không bổ sung SLA xử lý.
- Đánh dấu mốc breach một lần (không gửi spam lặp lại, không reset SLA khi reopen); lưu notification và phát `sla.breached` tới `role:OPERATOR`, `role:COMMANDER`. `notification.created` chỉ tới `user:{userId}` sau khi lưu thông báo cá nhân, theo quyết định người dùng 15/12/2026 và architecture realtime §4.2.
- Frontend hiển thị badge/cảnh báo vi phạm SLA trên danh sách & Dashboard.

**Tech note:** `@nestjs/schedule` · `src/modules/sla/sla.constants.ts`, `sla.service.ts`.

---

## E9 — Dashboard Phân tích, Thống kê & Demo Tải

> **Business requirement:** Cung cấp số liệu tổng quan theo vai trò (`OPERATOR` cơ bản; `COMMANDER` & `ADMIN` đầy đủ) và công cụ giả lập cảnh báo phục vụ kiểm thử tải & nghiệm thu (`FR-DASH-01..05`, `FR-ADMIN-05`).

### S9.1 — [FE+BE] API & Giao diện KPI Tổng quan + Sự cố cần chú ý (P1)

**Execution:** BE: BE4 · FE: FE2 · Dependency: xem bảng §0.9 (`S9.1`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ Operator/Commander/Admin, _tôi muốn_ xem nhanh các chỉ số KPI vận hành và danh sách sự cố khẩn cấp/quá SLA, _để_ nắm tình hình toàn khu vực ngay khi mở Dashboard.

**AC:**

- `GET /api/v1/statistics/overview` trả: số cảnh báo `NEW`, sự cố đang mở, lực lượng `AVAILABLE`, ca `CRITICAL` / quá hạn SLA.
- `GET /api/v1/statistics/sla-breached` trả danh sách các ca vi phạm SLA.
- Trang `/dashboard` (và `/`) kết nối API thật thay thế fixture, giữ nguyên layout & thiết kế hiện có.

**Tech note:** `modules/statistics/` (chỉ đọc) · `src/features/statistics/`.

---

### S9.2 — [FE+BE] Thống kê theo loại, thời gian & Thời gian phản hồi (P1)

**Execution:** BE: BE4 · FE: FE2 · Dependency: xem bảng §0.9 (`S9.2`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ Commander/Admin, _tôi muốn_ xem biểu đồ cơ cấu sự cố theo loại/thời gian và thời gian phản hồi trung bình, _để_ đánh giá hiệu quả vận hành SOC.

**AC:**

- `GET /api/v1/statistics/incidents-by-type` & `GET /api/v1/statistics/incidents-timeline` (ngày/tuần/tháng) phục vụ `OPERATOR`, `COMMANDER`, `ADMIN`.
- `GET /api/v1/statistics/response-times` (thời gian phản hồi trung bình qua các mốc xác nhận → điều phối → có mặt → xử lý xong) & tỷ lệ vi phạm SLA/báo nhầm: chỉ cấp quyền **`COMMANDER`, `ADMIN`** (`403` với `OPERATOR` theo đúng API contract).

**Tech note:** Trang `/statistics` và biểu đồ trên `/dashboard`.

---

### S9.3 — [BE] Script giả lập cảnh báo & Bộ kiểm thử E2E Golden Flow (P0)

**Execution:** BE: BE1 (đề xuất điều phối), BE3+BE4 (hỗ trợ) · FE: — · Dependency: xem bảng §0.9 (`S9.3`). Status/Branch/PR: theo plan con tương ứng.

**Story:** _Là_ đội phát triển, _tôi cần_ script bắn cảnh báo tự động và bộ E2E test luồng vàng MVP, _để_ nghiệm thu ổn định toàn hệ thống.

**AC:**

- `backend/scripts/simulate-alerts.ts` (`pnpm simulate`) gửi tuần tự/ngẫu nhiên cảnh báo tới `POST /api/v1/alerts/automated` kèm `x-api-key`.
- Bộ E2E test (`backend/test/`) kiểm thử thông suốt **Luồng Vàng MVP**:
  `Tạo Alert -> Operator Xác nhận (tạo Incident CONFIRMED) -> Gợi ý & Giao lệnh (Unit BUSY, Incident DISPATCHED) -> Responder Chấp nhận -> Báo Đang đến -> Báo Đã đến (Incident IN_PROGRESS) -> Báo Hoàn tất (Unit AVAILABLE, Incident RESOLVED) -> Operator Đóng sự cố (Incident CLOSED)`.
- Kiểm tra không rò rỉ SĐT Reporter (`BR-09`) và Soft Delete (`BR-03`).

**Tech note:** `60-git-testing.md` · `backend/test/` · `backend/scripts/simulate-alerts.ts`.

---

## Non-functional requirements (NFR)

| NFR                  | Yêu cầu                                                                                                                       |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **Bảo mật & RBAC**   | Mật khẩu băm `bcrypt` (salt 10); Refresh token lưu hash SHA-256; RBAC & Scope kiểm tra tại Backend Guards; che SĐT (`BR-09`). |
| **Rate limiting**    | `@nestjs/throttler` toàn cục + giới hạn tần suất gửi báo cáo chống spam cho `REPORTER` (`429 RATE_LIMIT_EXCEEDED`).           |
| **Transaction/Lock** | Mọi chuyển trạng thái chạy trong 1 transaction; khóa bi quan `INCIDENT → DISPATCH → UNIT` + `@VersionColumn` chống deadlock.  |
| **Realtime & UTC**   | Socket.IO chỉ đẩy tín hiệu tối giản sau commit; reconnect refetch REST; toàn bộ timestamp DB & API dùng UTC (`TIMESTAMPTZ`).  |
| **File Upload**      | Chỉ nhận `image/jpeg`, `image/png`, `image/webp` (kiểm tra magic bytes), tối đa 5 MB/file và tối đa 5 ảnh/lần gửi.            |
| **Validation**       | Email chuẩn, mật khẩu tối thiểu 8 ký tự, tọa độ hợp lệ (`@IsLatitude`/`@IsLongitude`), `ValidationPipe` whitelist strict.     |

---

## Out of scope (giai đoạn MVP hiện tại)

**Ngoại lệ được người dùng giao ngày 24/12/2026 — mở rộng sau MVP:** S7.5 (BE+FE) khắc phục độ ổn định nền bản đồ Đường phố (OpenStreetMap chính + tự động fallback Esri World Street Map kèm nhãn `Map chính` / `Map dự phòng`) và bổ sung lớp phủ giao thông + dẫn đường giao thông thời gian thực `Unit / GPS → Incident` trên `/map` (SOC) và `/my-tasks/[id]` (`RESPONDER`) qua TomTom API proxy tại Backend (`/api/v1/routing/status`, `/directions`, `/traffic-tiles/:z/:x/:y`). Không thay đổi schema CSDL hoặc thuật toán gợi ý Haversine `S5.3`; `TOMTOM_API_KEY` chỉ lưu ở Backend và là dependency tích hợp cho nghiệm thu giao thông live (không chặn nền bản đồ Đường phố hoặc kiểm thử cô lập với mock upstream). Trạng thái theo dõi tại Execution Plans.

**Ngoại lệ được người dùng giao ngày 22/12/2026 — mở rộng sau MVP:** S1.6 (BE+FE) đổi/quên/khôi phục mật khẩu và S2.4 (BE+FE) ADMIN đặt lại mật khẩu. Dependency phát triển: E1/E2, SMTP adapter, migration password_version/password_reset_tokens. AC: đủ 4 endpoint theo API Contract; không tiết lộ email/token; token một lần/hết hạn; khóa tài khoản/scope/RBAC; thu hồi mọi phiên; UI loading/error/success và đăng nhập lại. SMTP thật là dependency nghiệm thu email, không chặn triển khai/test cô lập. Không thay đổi AC hoặc tiến độ các Story gốc; trạng thái ở Execution Plans.

Các mục thuộc mức `Could` hoặc chưa được đặc tả endpoint/schema chi tiết trong `api-contract.md` và `functional-requirements-summary.md` sẽ tách thành giai đoạn sau:

- Gộp hai sự cố trùng nhau (`FR-INC-08` — chưa có endpoint độc lập, không nhầm với gộp Alert ở S3.5).
- Giao lệnh ghi đè lực lượng đang `BUSY` (`FR-DISP-10` — giữ nguyên chặn `UNIT_NOT_AVAILABLE` trong MVP).
- Admin đặt lại mật khẩu cho người dùng (`UC50B` — chưa có endpoint trong API contract).
- Cấu hình ngưỡng SLA động trên giao diện Admin (`FR-ADMIN-03` / `UC53` — MVP dùng hằng số `sla.constants.ts`).
- Thống kê theo khu vực (`FR-DASH-06`) và xuất báo cáo PDF/Excel (`FR-DASH-07` — FE hiện chỉ giữ xuất CSV cục bộ).
- Tích hợp ảnh/ghi chú ở các bước trung gian trước `DONE` (`UC38C` ngoài payload `POST /dispatches/:id/done`) và action đính kèm ảnh riêng cho Incident (`FR-INC-05`).
- 2FA / OTP và Redis adapter cho triển khai nhiều instance Socket.IO.

**Mở rộng S1.2 được người dùng duyệt ngày 28/12/2026 — Google Sign-In:** Google Identity Services popup; POST `/auth/google` nhận credential + nonce, backend xác minh chữ ký/audience/issuer/expiry, email_verified và nonce. Danh tính mới tự tạo REPORTER, unitId null; nhận diện lần sau bằng Google sub; không tự liên kết email trùng. Khóa/xóa mềm không được đăng nhập. Tái sử dụng JWT/rotation/logout hiện có. Lưu users.google_subject unique kể cả xóa mềm; password_hash giữ NOT NULL bằng bcrypt của bí mật ngẫu nhiên không công bố, có thể đặt mật khẩu qua recovery email. API/ERD cập nhật trước code; trạng thái triển khai ở Execution Plans.

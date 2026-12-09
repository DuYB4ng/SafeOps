# SafeOps — AI Agent Guidelines & Project Map

Chào mừng AI Agent! Đây là hệ thống **SafeOps** (Quản lý và Điều phối Sự cố An ninh theo Thời gian thực - Đề tài G1.1).  
Trước khi thực hiện bất kỳ tác vụ đọc, sửa hoặc viết mã nguồn nào, bạn **bắt buộc** phải tuân thủ các tài liệu quy chuẩn sau:

---

## 1. Bản Đồ Quy Tắc AI Agent (`.agent/rules/`)

| File Rule                                                         | Nội dung cốt lõi                                                                        |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| [`00-project-context.md`](.agent/rules/00-project-context.md)     | Bối cảnh dự án, 5 vai trò hệ thống, 4 máy trạng thái, nguyên tắc bất biến               |
| [`10-backend-nestjs.md`](.agent/rules/10-backend-nestjs.md)       | Kiến trúc NestJS, DTO, ValidationPipe, mã lỗi chuẩn, transaction & locking              |
| [`20-frontend-nextjs.md`](.agent/rules/20-frontend-nextjs.md)     | Next.js App Router, phân tách `app/` vs `features/`, TanStack Query, Leaflet, shadcn/ui |
| [`30-database-typeorm.md`](.agent/rules/30-database-typeorm.md)   | PostgreSQL 16, TypeORM, **cấm synchronize**, quy trình migration với `pnpm`             |
| [`40-realtime-socketio.md`](.agent/rules/40-realtime-socketio.md) | Socket.IO, cấu trúc Room, danh mục sự kiện, payload tinh gọn, bảo mật Socket            |
| [`50-security-rbac.md`](.agent/rules/50-security-rbac.md)         | RBAC tại backend guards, che giấu SĐT người báo cáo (BR-09), an toàn upload file        |
| [`60-git-testing.md`](.agent/rules/60-git-testing.md)             | Git workflow, PR/review, đồng bộ nhánh, migration, kiểm thử và luồng vàng E2E           |

---

## 2. Bản Đồ Tài Liệu Kỹ Thuật (`docs/`)

- **Đặc tả Yêu cầu:**
  - [`docs/01-srs/srs.md`](docs/01-srs/srs.md): Đặc tả yêu cầu phần mềm đầy đủ (SRS chuẩn).
  - [`docs/00-requirements/overview.md`](docs/00-requirements/overview.md): Quy trình nghiệp vụ, phân loại & SLA.
  - [`docs/00-requirements/roles-permissions.md`](docs/00-requirements/roles-permissions.md): Ma trận phân quyền chi tiết.
  - [`docs/00-requirements/user-stories.md`](docs/00-requirements/user-stories.md): Danh mục User Story theo vai trò.
- **Kiến trúc & Kỹ thuật:**
  - [`docs/02-architecture/folder-structure.md`](docs/02-architecture/folder-structure.md): Cây thư mục dự án và quy ước đặt tên.
  - [`docs/02-architecture/incident-state-machine.md`](docs/02-architecture/incident-state-machine.md): Đặc tả chuyển trạng thái chi tiết và hàm suy diễn `deriveIncidentStatus`.
  - [`docs/02-architecture/realtime-events.md`](docs/02-architecture/realtime-events.md): Cơ chế Socket.IO và sự kiện domain.
- **Hợp đồng Dữ liệu & Giao diện:**
  - [`docs/03-database/erd.md`](docs/03-database/erd.md): Lược đồ CSDL vật lý (12 bảng), chỉ mục và dữ liệu mẫu (Seed).
  - [`docs/04-api/api-contract.md`](docs/04-api/api-contract.md): Hợp đồng toàn bộ REST API endpoint và format lỗi chuẩn.
- **Kế hoạch Thực thi & Theo dõi Tiến độ:**
  - [`docs/05-plan/implementation-plan.md`](docs/05-plan/implementation-plan.md): Master Plan: phạm vi, AC, dependency cấp Story, Shared Enablers A1–A5 và Integration Gates G0–G4; E0–E9 không phải lịch bắt đầu tuần tự.
  - [`docs/05-plan/backend-plan/backend-plan.md`](docs/05-plan/backend-plan/backend-plan.md): Kế hoạch thực thi & checklist tiến độ cho team Backend.
  - [`docs/05-plan/frontend-plan/frontend-plan.md`](docs/05-plan/frontend-plan/frontend-plan.md): Kế hoạch thực thi & checklist tiến độ cho team Frontend.

---

## 3. Nguyên Tắc Làm Việc Bắt Buộc Của AI Agent

> Bản đề xuất v2 — áp dụng sau khi team review cùng ba Plan v2. Không thay đổi phạm vi MVP hoặc tự xác nhận tiến độ repository.

1. **Docs First:** Đọc đặc tả trước code. Khi code mâu thuẫn với docs, xác định yêu cầu đã duyệt; nếu cần thay đổi docs, thống nhất với owner và sửa docs trước, sửa code sau. Không sửa đặc tả chỉ để hợp thức hóa code sai. Nếu SRS, ERD, API Contract hoặc rules mâu thuẫn, báo blocker và xin quyết định trước khi thay đổi contract.
2. **Backend Driven:** Frontend hiển thị hành động theo `allowedActions` do Backend trả về. RouteGuard/menu chỉ hỗ trợ UX; RBAC và data scope phải được thực thi tại Backend.
3. **No Hard Delete:** Chỉ dùng Soft Delete (`deleted_at`) cho thực thể nghiệp vụ theo đặc tả, trừ khi người dùng yêu cầu rõ ràng và phù hợp quy chuẩn. `incident_logs` chỉ INSERT.
4. **Tooling:** Luôn dùng `pnpm` thay cho `npm`/`yarn`; kiểm tra scripts thực tế trong `package.json`.
5. **Scope & Ownership:** Chỉ sửa Story/subtask và file liên quan được giao. Không tự nhận Epic khác, đổi owner, tạo lại service/enum dùng chung, thay đổi schema/API/event/permission hoặc mở rộng scope khi chưa thống nhất.
6. **Security & Integrity:** Giữ `synchronize: false`, lock order `INCIDENT → DISPATCH → UNIT`, emit sau commit, che SĐT theo BR-09. Không bypass guard trong luồng thật, không commit secrets, không dùng DB production để test.
7. **Progress Tracking:** Chỉ đánh dấu `[x]` cho đầu việc đã thực hiện và có bằng chứng kiểm tra phù hợp. Story DONE cần đủ DoD, không chỉ lint/test/build pass. Chỉ cập nhật Story/subtask của mình; người tổng hợp tiến độ cập nhật bảng Epic sau merge.

---

## 4. Nguồn thông tin và cách đọc tài liệu

| Tài liệu                                           | Trách nhiệm                                                                                      |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| SRS, requirements, ERD, API Contract, architecture | Đặc tả nghiệp vụ và hợp đồng kỹ thuật đã duyệt                                                   |
| `.agent/rules/`                                    | Quy chuẩn triển khai và kiểm thử                                                                 |
| `implementation-plan.md`                           | Master Plan: Story ID, AC, ownership tham chiếu, dependency (§0.9), enabler (§0.4), gates (§0.6) |
| `backend-plan.md`                                  | Checklist BE, assignee thực tế, status, branch/PR/evidence, API Handoff Tracker (§0.8)           |
| `frontend-plan.md`                                 | Checklist FE, UI status, integration status, API Dependency Tracker (§0.7)                       |
| Git/code/test thực tế                              | Bằng chứng triển khai, merge và nghiệm thu; không suy diễn từ tên branch hoặc checklist          |

Không nhân bản trạng thái động vào Master Plan. BE là nguồn chính của API handoff; FE chỉ ghi trạng thái tích hợp. Owner BE1–BE4, FE1–FE2 là vai trò tham chiếu, không phải phân công cá nhân đã xác nhận. `—` nghĩa là chưa có thông tin.

## 5. AI Agent Execution Workflow

### 5.1. Trước khi sửa code

- Đọc AGENTS.md, Rule 00 và Rule 60, các rule chuyên môn liên quan; đọc Master Plan §0.4–0.9, AC của Story và Execution Plan của team. Với task liên team, đọc cả hai plan và contract liên quan.
- Kiểm tra `git status`, `git branch --show-current`, code hiện hữu, dependency và test scripts. Không ghi đè thay đổi chưa commit của người dùng. Không giả định E0 đã merge chỉ vì plan ghi DONE; xác minh foundation tại G0.
- Xác định Story ID (ví dụ `S2.1-BE`), assignee, phạm vi file, branch, AC/error paths, dependency phát triển và tích hợp, cách kiểm thử. Nếu thiếu thông tin ảnh hưởng triển khai, báo rõ và yêu cầu xác nhận; với phần độc lập đã rõ thì có thể tiếp tục.
- Xác nhận branch làm việc; tuân thủ Rule 60. Không tự push, tạo PR, merge, đổi nhánh khi có thay đổi chưa lưu, hoặc chạy lệnh phá hủy nếu chưa được người dùng cho phép.

### 5.2. Phát triển song song và dependency

- `Development depends on`: điều kiện cần để bắt đầu phần việc. Sau E0 cần foundation tương ứng và contract thống nhất. `Integration depends on`: điều kiện để nối module thật/nghiệm thu, không phải yêu cầu chờ toàn Epic.
- A1–A5 là subtask của Story hiện có. Ưu tiên PR nhỏ để mở khóa dependency; không tính thêm Story và không đánh dấu Story cha DONE khi enabler xong.
- Khi thiếu dependency tích hợp: triển khai phần độc lập bằng unit test/mock theo contract; không tạo service/enum trùng lặp, không mở endpoint chưa được bảo vệ. FE tách fixture khỏi production path; không âm thầm fallback dữ liệu giả khi API lỗi.
- Nếu thực sự BLOCKED, ghi dependency thiếu, owner cần hỗ trợ, phần bị chặn và việc độc lập có thể làm. Không tự sửa module của đồng đội để gỡ blocker. Mỗi người ưu tiên một Story chính.
- Nếu contract chưa rõ (ví dụ API đọc Reports), ghi vấn đề và đối chiếu tài liệu; không tự phát minh endpoint hoặc quyền.

### 5.3. Kiểm thử, bàn giao và cập nhật tiến độ

- Chạy các lệnh và test liên quan theo Rule 60; ghi rõ PASS/FAIL/NOT RUN, lý do và môi trường. Không ghi pass khi thiếu script, dependency hoặc quyền chạy test.
- Cập nhật checklist và metadata Story của mình: assignee, status, branch, PR, blocker, evidence. Không sửa hàng của đồng đội hoặc tự cập nhật bảng tổng hợp Epic trước merge.
- Handoff BE: Story ID, endpoint/event, contract/version, commit/PR đã merge, môi trường, role, happy/error paths, giới hạn, consumer. FE xác nhận dữ liệu thật, loại fixture, test loading/error/empty/success và cập nhật integration status.
- Khi PR đã merge mà còn thiếu nghiệm thu tích hợp, dùng `MERGED`. Chỉ chuyển `DONE` khi đủ DoD. Nếu không có quyền xem GitHub hoặc CI, ghi chưa xác minh; không bịa PR hay merge.

## 6. Status & Definition of Ready / Done

| Status      | Ý nghĩa                                              |
| ----------- | ---------------------------------------------------- |
| TODO        | Chưa bắt đầu / chưa xác nhận readiness               |
| READY       | Đủ điều kiện phát triển phần việc đã chọn            |
| IN_PROGRESS | Đang triển khai hoặc đã có một phần                  |
| BLOCKED     | Không thể tiếp tục phần đã chọn; có blocker và owner |
| IN_REVIEW   | PR đang review                                       |
| MERGED      | Đã merge nhưng còn kiểm thử/AC tích hợp              |
| DONE        | Đủ DoD và có evidence                                |

**Ready:** có owner, scope, AC, contract, dependency phát triển và kế hoạch tích hợp rõ. Không tự nâng TODO thành READY nếu chưa kiểm tra.

**Done:** hoàn thành checklist, AC/error paths, kiểm thử phù hợp, đồng bộ develop, PR review/merge, kiểm thử tích hợp thật và evidence. Epic DONE khi mọi Story thuộc team đạt DoD; Master Story DONE khi các phần BE/FE liên quan và AC tích hợp đạt. E0 DONE kế thừa từ plan cũ vẫn cần xác minh tại G0.

FE dùng `UI Status`: TODO / PARTIAL / DONE_FIXTURE / DONE; `Integration Status`: PENDING / IN_PROGRESS / VERIFIED / N/A. DONE_FIXTURE không phải Story DONE. BE handoff dùng PENDING / PARTIAL / AVAILABLE / CHANGED theo Backend Plan §0.8.

## 7. Mẫu giao việc và báo cáo cho AI Agent

```markdown
Story: S2.1-BE
Assignee: [người thực tế]
Branch: [nhánh thực tế]
Scope: [module/file được giao]
AC / Contract: [tham chiếu Master Plan, API Contract]
Development dependency: [đã xác minh/chưa]
Integration dependency: [đã xác minh/chưa]
Tests: [lệnh phù hợp]
```

Khi kết thúc phiên, báo cáo ngắn:

```markdown
Story / Status:
Changes:
Checklist đã xác minh:
Tests (PASS / FAIL / NOT RUN):
Branch / Commit / PR (nếu có):
Blocker / Owner / Remaining AC:
Handoff / Next action:
Execution Plan updated: [file và mục]
```

Không cần tạo tài liệu mới cho mỗi phiên; cập nhật đúng Story trong plan hiện hữu. Không tự sửa AGENTS.md hoặc rules để né yêu cầu kỹ thuật.

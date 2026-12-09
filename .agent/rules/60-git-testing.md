# Quy tắc 60: Quy Chuẩn Git & Kiểm Thử Tối Thiểu (Git & Testing Rules)

**Áp dụng cho:** Toàn bộ repository SafeOps.  
**Tham chiếu tài liệu:** [`docs/02-architecture/folder-structure.md`](../../docs/02-architecture/folder-structure.md), [`docs/02-architecture/incident-state-machine.md`](../../docs/02-architecture/incident-state-machine.md).

---

> Bản đề xuất v2 — áp dụng sau khi team review cùng ba Plan v2. Branch protection, CI và quyền merge cần xác nhận trên GitHub; tài liệu này không chứng minh chúng đã được bật.

## 1. Chiến Lược Phân Nhánh Git (Branching Strategy)

- **`main`**: Nhánh sản phẩm ổn định, luôn sẵn sàng chạy demo và nghiệm thu.
- **`develop`**: Nhánh tích hợp chính trong quá trình phát triển nhóm.
- **`feature/<tên-tính-năng>`**: Nhánh làm tính năng độc lập, tách từ `develop` (ví dụ: `feature/alert-queue`, `feature/dispatch-service`, `feature/map-view`).
- **`fix/<tên-lỗi>`**: Nhánh sửa lỗi cấp tốc (ví dụ: `fix/socket-reconnect`, `fix/sla-cron-job`).

---

### 1.1. Nhánh theo Story và quyền thao tác

- Đặt tên gợi ý `feature/<team>-<story>-<scope>`: `feature/be-s2.1-users`, `feature/fe-s2.1-users`, `feature/be-s4.5-audit-writer`. Một PR có một owner; ưu tiên PR nhỏ theo Story/subtask.
- Không push trực tiếp hoặc force push vào `main`/`develop`; tích hợp bằng PR. Không tự merge nhánh feature chưa review của đồng đội. `main` nhận bản release đã kiểm tra từ develop.
- Agent không tự commit/push/merge hoặc thực hiện thao tác phá hủy nếu chưa được phép. Kiểm tra working tree và giữ nguyên thay đổi ngoài scope.

### 1.2. Bắt đầu Story

Kiểm tra working tree sạch hoặc lưu công việc có chủ đích. Ví dụ khi local develop đã có tracking branch:

```bash
git status
git switch develop
git pull --ff-only origin develop
git switch -c feature/be-s2.1-users
```

Nếu chưa có local develop, sau `git fetch origin` dùng `git switch --track origin/develop` nếu remote branch tồn tại. Nếu nhánh lệch lịch sử hoặc pull lỗi, dừng để kiểm tra, không reset hard.

### 1.3. Đồng bộ khi đồng đội merge PR

Đồng đội push feature riêng không làm nhánh của bạn thay đổi. Khi dependency đã merge develop, lưu thay đổi của mình bằng commit các file đã kiểm tra hoặc stash có chủ đích. Đứng trên feature của mình rồi:

```bash
git status
git fetch origin
git merge origin/develop
```

Nếu đã stash, khôi phục sau khi merge thành công và kiểm tra conflict nếu có. Nếu merge conflict, đọc cả hai phiên bản, trao đổi owner, sửa kết quả đúng nghiệp vụ, stage file đã sửa và hoàn tất merge. Dùng `git merge --abort` nếu đang merge và chưa thể giải quyết. Không dùng `git reset --hard`, không Accept Both máy móc. Chạy lại test sau khi đồng bộ; nếu lockfile/schema thay đổi, cập nhật dependency/migration theo §6.

Dependency chưa merge: ưu tiên phần độc lập hoặc yêu cầu PR enabler A1–A5 nhỏ vào develop. Không chờ toàn Epic và không tự cherry-pick/merge feature người khác để bỏ qua review.

---

## 2. Quy Chuẩn Thông Điệp Commit (Conventional Commits)

Định dạng chuẩn:

```
<loại>(<phạm vi>): <mô tả ngắn bằng tiếng Việt hoặc tiếng Anh>
```

### Các loại commit chuẩn:

- `feat`: Tính năng mới (ví dụ: `feat(dispatch): bổ sung thuật toán gợi ý lực lượng theo cự ly Haversine`).
- `fix`: Sửa lỗi (ví dụ: `fix(auth): sửa lỗi thu hồi refresh token khi đăng xuất`).
- `docs`: Cập nhật tài liệu (ví dụ: `docs(api): cập nhật hợp đồng endpoint /api/v1/alerts`).
- `refactor`: Tái cấu trúc mã nguồn không thay đổi hành vi nghiệp vụ.
- `test`: Viết thêm hoặc sửa đổi kiểm thử tự động.
- `chore`: Cấu hình Docker, cập nhật thư viện `pnpm`, biến môi trường.

---

## 3. Danh Mục Kiểm Thử Tối Thiểu Bắt Buộc (Testing Checklist)

Để đảm bảo chất lượng hệ thống và kịch bản demo chạy trơn tru, bắt buộc phải hoàn thành các bài test sau:

### 3.1 Kiểm thử Đơn vị (Unit Tests — Bắt buộc 100% Pass)

1. **Hàm thuần máy trạng thái (`deriveIncidentStatus`):**
   - Đảm bảo trả về đúng kết quả cho tất cả các tình huống:
     - Không có lệnh hoạt động và có lệnh `DONE` → `RESOLVED`.
     - Không có lệnh hoạt động và không có ai `DONE` (bị từ chối hết) → `CONFIRMED`.
     - Có ít nhất một lệnh `ON_SCENE` → `IN_PROGRESS`.
     - Chỉ có lệnh `ASSIGNED`/`EN_ROUTE` → `DISPATCHED`.
2. **Thuật toán tính cự ly Haversine (`geo.util.ts`):**
   - Kiểm tra tính toán khoảng cách đường chim bay giữa các cặp tọa độ mẫu chính xác theo mét.
3. **Tra cứu quy tắc chuyển trạng thái (`findTransition`):**
   - Kiểm tra cặp trạng thái hợp lệ và từ chối các bước chuyển nhảy cóc trái phép.

### 3.2 Kiểm thử Tích hợp & Nghiệp vụ (Integration / Service Tests)

1. **Ràng buộc khả dụng của lực lượng:** Giao lệnh cho đơn vị đang `BUSY` hoặc `OFFLINE` phải bị chặn với lỗi `UNIT_NOT_AVAILABLE`.
2. **Từ chối lệnh điều phối (BR-08):** Khi lực lượng từ chối lệnh, đơn vị phải lập tức quay về `AVAILABLE` và sự cố quay về `CONFIRMED` mà không tự phân bổ lại.
3. **Toàn vẹn Transaction:** Giả lập lỗi tại bước cập nhật nhật ký thì toàn bộ giao dịch giao lệnh và cập nhật trạng thái đơn vị phải được rollback hoàn toàn.

### 3.3 Kiểm thử Đầu cuối (E2E Tests — Luồng Vàng MVP)

Kiểm thử chuỗi hành trình liên hoàn không lỗi:

```
Tạo Cảnh báo -> Operator Xác nhận (thành Sự cố) -> Gợi ý & Giao lệnh
-> Responder Chấp nhận -> Báo Đang đến -> Báo Đã đến hiện trường (Incident thành IN_PROGRESS)
-> Responder Hoàn tất (Incident thành RESOLVED) -> Operator Đóng sự cố (Incident thành CLOSED)
```

---

## 4. Lệnh Kiểm Tra Trước Khi Đẩy Code (Pre-push Check)

Chạy trong thư mục team tương ứng, kiểm tra scripts thực tế trong `package.json` trước. Sau khi đồng bộ develop hoặc sửa conflict, chạy lại các kiểm tra bị ảnh hưởng.

**Backend:**

```bash
pnpm lint
pnpm test
pnpm build
```

**Frontend:**

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Chạy Playwright E2E khi Story liên quan (dùng script thực tế của dự án). Nếu thiếu script, dependency, DB hoặc môi trường, ghi NOT RUN và blocker; thống nhất cách bổ sung hoặc kiểm thử thay thế trước khi nghiệm thu, không tự ghi PASS. Không bỏ qua lỗi bằng cách disable lint, test hoặc validation.

### 4.1. Kiểm tra bổ sung theo phạm vi Story

| Phạm vi              | Kiểm tra                                                                                                                              |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Auth/RBAC            | JWT sai/hết hạn, 401/403, scope own/unit, khóa/đổi role và thu hồi phiên theo contract                                                |
| API/data             | Validation, error paths, không lộ passwordHash/SĐT trái quyền, soft delete                                                            |
| Transaction/dispatch | Lock order INCIDENT → DISPATCH → UNIT; rollback khi audit lỗi; cạnh tranh giao cùng Unit; state machine đúng đặc tả                   |
| Realtime             | Emit sau commit, không emit khi rollback, đúng room/payload, reconnect refetch, ngắt socket theo contract                             |
| Upload               | MIME + magic bytes, giới hạn file/số ảnh, path traversal, quyền truy cập                                                              |
| FE                   | Mock tách khỏi luồng thật, loading/error/empty/success, responsive, role, allowedActions, cache invalidation, API thật khi nghiệm thu |

100% pass ở §3 là mọi test bắt buộc đều đạt, không đồng nghĩa 100% coverage. Nếu checklist kỹ thuật quy định coverage riêng, giữ yêu cầu đó. Đối chiếu mọi trường hợp state machine với đặc tả; kịch bản decline về CONFIRMED ở §3.2 áp dụng khi không còn lệnh active và không có lệnh DONE.

## 5. Pull Request, Review & Integration

1. Kiểm tra diff, không đưa `.env`, token, credentials, file sinh tự động ngoài scope vào commit. Commit nhỏ theo §2.
2. Push feature sau khi được phép, mở PR vào develop; cập nhật metadata Story tương ứng. Draft PR được dùng khi cần feedback nhưng không phải IN_REVIEW nếu chưa thực sự yêu cầu review.
3. Ít nhất một reviewer khác tác giả (đề xuất áp dụng sau team duyệt). Shared schema/migration/lock/security/contract cần owner liên quan review. Kiểm tra AC, lỗi, test, diff và ảnh hưởng consumer.
4. CI đạt nếu đã cấu hình; nếu CI chưa có, ghi rõ và cung cấp kết quả kiểm tra local theo quy trình đã duyệt. Không bỏ qua kiểm tra bắt buộc. Chỉ người có quyền merge sau review và giải quyết conflict; không tự approve PR của mình.
5. Sau merge, kiểm tra tích hợp trên develop, cập nhật evidence, thông báo handoff. Dùng MERGED nếu chưa đủ DoD, DONE khi đủ. Xóa branch sau khi không còn cần thiết và được phép.

Đề xuất bật branch protection/rulesets cho main và develop: yêu cầu PR, review và status checks phù hợp, chặn force push/direct push. Kiểm tra khả năng cấu hình thực tế trên repository; không mặc định đã bật. Release từ develop sang main sau khi đạt gate nghiệm thu tương ứng và team duyệt.

### 5.1. Mẫu PR

```markdown
## Story / Scope

S2.1-BE — [mô tả]

## Changes

- ...

## Dependencies / Contract changes

- ...

## Acceptance Criteria / Error paths

- ...

## Verification

- lint/test/build: PASS / FAIL / NOT RUN (lý do)
- Integration / environment: ...

## Migration / Security / Realtime impact

- ... hoặc N/A (lý do)

## Plan update / Handoff / Remaining AC

- ...
```

## 6. Database Migration & Shared Contract

- Mỗi dev có DB phát triển riêng. Xác nhận env/DB trước migration, seed, rollback; không chạy trên production hoặc DB chung khi chưa được phép. Giữ `synchronize: false`.
- BE1 điều phối migration. Thay đổi Entity/schema cần review ERD và thống nhất migration với owner; không sửa migration đã chia sẻ tùy tiện, tạo migration kế tiếp khi cần.
- Sau sync, nếu lockfile đổi chạy `pnpm install` phù hợp; nếu schema đổi chạy migration theo scripts thực tế (`pnpm migration:run`), seed khi cần trên DB dev. Kiểm thử migration/rollback/seed idempotent ở môi trường cô lập theo phạm vi.
- Thay đổi API/event/enum/permission phải thống nhất với producer/consumer, cập nhật docs trước code và thông báo handoff CHANGED nếu contract đã bàn giao bị đổi. Không tự tạo duplicate contract.

## 7. Progress Tracking & Handoff

- Master Plan quản lý dependency và gates; Execution Plan tương ứng quản lý status thực tế. Chỉ sửa Story/subtask mình phụ trách, ghi branch/PR/evidence/blocker. Người tổng hợp tiến độ cập nhật bảng Epic sau merge. Khi conflict plan, giữ các cập nhật hợp lệ của cả hai bên, đối chiếu Git/test, không ghi đè tiến độ đồng đội.
- Status: TODO → READY → IN_PROGRESS → IN_REVIEW → MERGED → DONE; BLOCKED khi phần việc không thể tiếp tục. Có thể quay lại IN_PROGRESS khi review yêu cầu sửa. Không bắt buộc đi qua mọi trạng thái nếu không phù hợp, nhưng DONE luôn cần DoD.
- BE API Handoff Tracker (§0.8): PENDING / PARTIAL / AVAILABLE / CHANGED. AVAILABLE chỉ khi capability cụ thể đã merge và kiểm thử trong môi trường ghi rõ. FE tham chiếu tracker này, không sao chép API status; FE quản lý UI status và integration status riêng.
- Evidence: commit/PR, lệnh + kết quả test, môi trường, AC còn thiếu; không coi build pass, UI fixture hoặc enabler DONE là Story DONE.
- Definition of Done: AC/error paths, checklist kỹ thuật, kiểm tra bắt buộc, PR review/merge, kiểm thử tích hợp thật và evidence. Epic DONE khi các Story thuộc team đạt DoD; Master Story DONE khi các phần liên quan và AC tích hợp đạt.

## 8. Integration Gates & Release

Áp dụng Master Plan §0.6, không biến gate thành thứ tự bắt đầu code cứng.

| Gate | Trọng tâm xác minh                                                                                                 |
| ---- | ------------------------------------------------------------------------------------------------------------------ |
| G0   | Foundation hai team đã merge, môi trường dev, migration/seed, kiểm tra cơ bản                                      |
| G1   | Identity: auth/refresh/RBAC/scope và phiên FE thật                                                                 |
| G2   | Intake & Read: report/Alert → Incident, audit, scope                                                               |
| G3   | Golden Flow P0: suggest/dispatch → accept → en-route → on-scene → done → close, lock/rollback, realtime luồng vàng |
| G4   | MVP acceptance: toàn bộ P0 AC, S9.3 simulator/E2E, security, regression và P1 đã thống nhất                        |

Nếu P0 AC cần một phần P1, ưu tiên lát cắt tối thiểu để đáp ứng AC. Không bỏ yêu cầu chỉ vì priority thấp hơn. G3 không thay thế G4. Ghi evidence và phần còn thiếu tại Execution Plan tương ứng; không tuyên bố gate pass khi chưa kiểm thử thật.

# Epic 5 — Lực lượng và gợi ý điều phối

Phạm vi S5.1–S5.3, nhánh `feature/e5-units`, nền `7668af9`. Xem Master Plan v2, hai execution plan và API Contract §3.6. Quyền chi tiết đã được người dùng chốt ngày 13/12/2026.

| Thao tác              | OPERATOR | COMMANDER | ADMIN | RESPONDER       | REPORTER |
| --------------------- | -------- | --------- | ----- | --------------- | -------- |
| Danh bạ `/units`      | Có       | Có        | Có    | Không           | Không    |
| Đọc chi tiết đơn vị   | Có       | Có        | Có    | Chỉ đơn vị mình | Không    |
| Tạo/sửa danh bạ       | Có       | Không     | Có    | Không           | Không    |
| Đổi AVAILABLE/OFFLINE | Có       | Có        | Không | Chỉ đơn vị mình | Không    |
| Cập nhật vị trí       | Có       | Không     | Không | Chỉ đơn vị mình | Không    |
| Gợi ý theo Incident   | Có       | Có        | Không | Không           | Không    |

Frontend `/units` lấy dữ liệu API, phân trang/tìm kiếm/lọc, tạo/sửa, ca trực, tọa độ và nhân sự. `/my-tasks` có khối ca trực/vị trí đơn vị mình. Detail Incident và `/map` dùng cùng dialog gợi ý, nhóm chuyên môn theo backend và không tạo Dispatch. Hai route Incident đọc chỉ phục vụ truy cập gợi ý E5, không thay thế toàn bộ giao diện E4. Bản đồ đọc tối đa 100 sự cố mới nhất và trang đầu 100 Unit, chỉ đặt marker khi có đủ tọa độ; giới hạn được hiển thị trên giao diện. Khi API lỗi, hiển thị lỗi và thử lại, không fallback fixture.

Tạo Unit bắt đầu OFFLINE. PATCH thông tin không nhận status/tọa độ; status/location là route riêng có RBAC, scope và version. Unit BUSY hoặc có Dispatch ASSIGNED/ACCEPTED/EN_ROUTE/ON_SCENE không đổi ca được. Metadata/location/status đều khóa Unit, kiểm tra expected version và UPDATE có điều kiện id+version. Không có API DELETE hoặc migration mới. Quy tắc của producer Dispatch vẫn là INCIDENT → DISPATCH → UNIT, giữ khóa Unit trong transaction trước khi tạo lệnh/thay tính khả dụng.

## Chạy kiểm thử

`test:e5:isolated` là alias mới của runner dùng chung hiện có `scripts/test-e4-isolated.mjs`; không thêm runner riêng hoặc thay lệnh test của thành viên khác. Gói E5 loại thay đổi cleanup Postman/watcher và không đưa build/test artifact vào commit.

Tại root: `pnpm install --frozen-lockfile`. Node.js 24.x, pnpm 10.34.9. Không dùng database phát triển để chạy E2E.

Tại `backend/`:

```powershell
pnpm lint
pnpm test
pnpm build
pnpm test:e5:isolated
```

`test:e5:isolated` cần Docker Engine. Runner tạo PostgreSQL 16 trên cổng loopback ngẫu nhiên với credentials tạm, apply migration thật và tự xóa đúng container của lượt chạy. E5 dùng JWT/HTTP/Socket.IO thật, dữ liệu Unit/Incident/Dispatch fixture trong DB tạm; không giả vờ đã có API Dispatch E6. `test/units.e2e-spec.ts` kiểm tra RBAC 5 vai trò, scope UUID khác cách viết hoa/thường, DTO strict, tọa độ, soft-delete, tìm kiếm/phân trang, optimistic concurrency/race, active/terminal dispatches, thứ tự chuyên môn/distance và sự kiện sau commit đúng room.

Tại `frontend/`:

```powershell
pnpm exec playwright install chromium
pnpm lint
pnpm typecheck
pnpm build
pnpm test
```

Playwright chạy production Next.js ở cổng 3100 theo cấu hình hiện hữu. `test/units.spec.ts` và `test/operator-map.spec.ts` dùng mock API trong test; production path dùng REST thật. Các test còn lại chạy hồi quy auth, permissions, component, Reporter và socket lifecycle.

## Evidence — 13/12/2026

### Sau khi sửa F1/F2/F3

- **F1:** chỉ validate tọa độ ở form create/location; ADMIN sửa metadata của Unit legacy có tọa độ thiếu một phần vẫn được phép. API quyền location không thay đổi. Regression xác nhận metadata không gửi tọa độ, create/location vẫn chặn cặp thiếu.
- **F2:** list/suggestions gọi `DispatchIncidentService.activeUnitIdsFor` một lần theo tập Unit. Không inject Repository Dispatch chéo; giữ đúng allowedActions. E2E xác nhận số query batch không tăng theo từng dòng; harness thật đo 4 Unit / 1 query Dispatch. Response mutation được dựng trong transaction trước commit.
- **F3:** `incident.updated` invalidates `queryKeys.units.suggestions(incidentId)`; QueryClient/QueryObserver thật refetch active query, thay khoảng cách 100 → 900 khi E4 đổi vị trí/phân loại. Tài liệu realtime và regression đã được cập nhật.
- Sau sửa: backend 52 unit / **121 E2E**, frontend **119 Playwright** và lint/typecheck/build PASS. Có bổ sung kiểm tra active Dispatch xóa mềm. Harness Chromium/API/PostgreSQL thật xác nhận F1/F2 và giữ điểm nối E3/E4 PASS; container tạm đã dọn.

- Backend lint/build PASS, **11 suites / 52 unit tests PASS**; `pnpm test:e5:isolated`: **7 suites / 121 tests PASS**, gồm **25 bài E5** và 96 bài hồi quy E0–E4. PostgreSQL 16 tạm đã được dọn.
- Frontend lint/typecheck/build PASS; **119 Playwright tests PASS**, gồm 9 bài E5, 8 bài hồi quy map/geometry và regression cache realtime F3. Browser Chromium đúng phiên bản của dự án.
- Harness nghiệm thu tạm chạy Chromium → Next.js production → NestJS thật → PostgreSQL 16 riêng: tạo/sửa Unit, đổi ca, cập nhật tọa độ, version tăng đúng, RESPONDER đổi ca đội mình, ADMIN không có nút status/location, dialog gợi ý ở detail/map và mobile 390px đều PASS. Business HTTP được chuyển tiếp tới API thật; bootstrap phiên trình duyệt dùng access token cấp bởi Auth API thật, không nghiệm thu lại refresh-cookie E1. Môi trường/CORS/cổng được cô lập; app/server/container tạm đã được dọn.
- Chưa commit/push/PR. Không đánh dấu Story DONE trước review/merge theo DoD v2. API Handoff giữ PARTIAL cho đến khi bản triển khai được merge và consumer nhận bàn giao. Full Golden Flow E6, API giao lệnh, routing toàn bộ E7 và các giao diện E4 còn lại thuộc phần việc kế tiếp.

# E9 — Thống kê, giả lập và Golden Flow backend

## Phạm vi và hợp đồng

S9.1–S9.3 backend. Không sửa frontend, schema hoặc migration; không tự commit/push/merge. Definition of Done còn bao gồm review/merge và consumer nghiệm thu, không chỉ test local.

Nguồn: [Backend Plan — E9](../05-plan/backend-plan/backend-plan.md), [Master Plan — E9](../05-plan/implementation-plan.md), [API §3.10/§4.6](../04-api/api-contract.md). Công thức, mẫu số và khoảng thời gian được ghi ở API contract trước khi hiện thực.

| Endpoint (prefix `/api/v1`)        | OPERATOR | COMMANDER | ADMIN | REPORTER/RESPONDER |
| ---------------------------------- | -------- | --------- | ----- | ------------------ |
| GET /statistics/overview           | 200      | 200       | 200   | 403                |
| GET /statistics/incidents-by-type  | 200      | 200       | 200   | 403                |
| GET /statistics/incidents-timeline | 200      | 200       | 200   | 403                |
| GET /statistics/sla-breached       | 200      | 200       | 200   | 403                |
| GET /statistics/response-times     | 403      | 200       | 200   | 403                |

Không có JWT: 401. Query sai: 400; không lộ SQL/connection khi aggregate lỗi. Envelope và requestId theo foundation; không thêm payload User/PII.

- Overview là snapshot hiện tại, không nhận filter. Chưa đóng gồm cả RESOLVED; loại CLOSED/CANCELLED và soft-delete.
- Bốn API còn lại nhận period day/week/month, mặc định week: cửa sổ 1/7/30 ngày gồm hôm nay, 00:00 Việt Nam đến thời điểm request. Timeline zero-fill theo ngày Việt Nam.
- Type chart giữ catalog inactive để không mất lịch sử; incident soft-delete bị loại, không nhân count theo Alert/Dispatch.
- Danh sách SLA là backlog có cờ E8: Alert NEW / Incident CONFIRMED chưa dispatch. Cờ trên terminal không còn là backlog; có thể chậm một nhịp cron.
- Averages theo cặp milestone hợp lệ; không có mẫu trả null, thời gian thực bằng 0 vẫn là 0. SLA rate đánh giá hai đồng hồ, không dựa trên notification. False-alarm rate dùng DISMISSED như proxy, không kết luận gian lận.
- StatisticsModule gọi các read service thuộc Alert/Incident/Unit; không inject repository chéo. Một request dùng transaction REPEATABLE READ, READ ONLY với thời điểm từ DB. Không ghi log/SLA flag hoặc emit event từ các API thống kê.

## Chạy kiểm tra

Từ [backend](../../backend), dùng Node 24/pnpm theo workspace:

```powershell
pnpm.cmd lint
pnpm.cmd test
pnpm.cmd build
pnpm.cmd exec tsc --project scripts/tsconfig.json
pnpm.cmd test:e9:isolated
```

Runner dùng PostgreSQL 16 container riêng, random port/password, migration thật và toàn bộ E2E hồi quy. Không dùng/xóa DB hoặc volume dev. `test:e9:isolated` tái sử dụng runner hiện có, không tạo một runner cạnh tranh. Nếu Docker không ở đường dẫn mặc định, đặt DOCKER_BIN là đường dẫn executable đã cài.

Hai suite E9 tự tạo DB con tên random trong container test để số liệu deterministic dù chạy sau suite khác. Harness chỉ chấp nhận NODE_ENV=test, cờ isolated, loopback và DB gốc `safeops_e4_test`. Mỗi DB con chạy migration thật, đóng app/pool rồi drop đúng DB mình tạo. Cron dừng trong harness để fixture milestone không bị thay đổi ngẫu nhiên; kiểm thử cron thật vẫn do suite E8 hồi quy thực hiện.

## Ma trận kiểm thử trọng tâm

| Suite                                                                                       | Nội dung                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [statistics-window.spec.ts](../../backend/src/modules/statistics/statistics-window.spec.ts) | Ranh giới UTC/Việt Nam qua năm mới, số ngày cửa sổ, zero/null và rounding                                                                                                                |
| [simulate-alerts.spec.ts](../../backend/src/modules/statistics/simulate-alerts.spec.ts)     | Giới hạn option/URL, API key, payload, không in key, fail-fast 429, cancellation                                                                                                         |
| [statistics.e2e-spec.ts](../../backend/test/statistics.e2e-spec.ts)                         | 5 endpoint/5 role/401/403/400; empty; số liệu thật; inactive type; soft-delete; ngày zero-fill; backlog; hai đồng hồ; mốc thiếu/âm/tương lai; đúng hạn; lỗi DB; read-only snapshot       |
| [golden-flow.e2e-spec.ts](../../backend/test/golden-flow.e2e-spec.ts)                       | Login thật, chuẩn bị catalog/unit qua API và vào ca; REPORTER report → confirm → suggestions không auto-dispatch → manual dispatch → accept → en-route → on-scene → done → close         |
| Golden Flow — bảo vệ dữ liệu                                                                | OPERATOR/COMMANDER thấy phone; ADMIN/RESPONDER/REPORTER không thấy phone trong Incident detail; responder khác unit bị chặn; audit timeline không mở cho REPORTER                        |
| Golden Flow — transaction                                                                   | Hai điều phối đồng thời cùng unit chỉ một thắng; audit writer lỗi làm rollback dispatch/unit/Incident; soft-delete vẫn còn bản ghi nhưng read API/suggestions loại bỏ, mã không tái dùng |
| Golden Flow — CLI thật                                                                      | Spawn script simulator thật ở cả sequential/random, HTTP thật tới backend, kiểm row AUTOMATED tăng; sai API key 401, không ghi hoặc retry; không in key                                  |

Golden Flow chỉ dùng một Admin bootstrap DB; các thao tác nghiệp vụ chính không ép status bằng SQL hoặc mock repository. Statistics suite dùng fixture DB có milestone cụ thể để kiểm chứng công thức; không gọi fixture đó là tiến độ do public API tạo ra.

## Simulator dùng để demo

Từ backend, với một backend **demo/test** đang chạy và ALERT_API_KEY trong env hoặc env file hiện hành:

```powershell
pnpm.cmd simulate --help
pnpm.cmd simulate --base-url http://localhost:3001 --count 10 --interval-ms 1000 --mode sequential
pnpm.cmd simulate --base-url http://localhost:3001 --count 5 --interval-ms 1000 --mode random
```

- Chỉ gửi POST `/api/v1/alerts/automated` với x-api-key; không kết nối DB, không tự confirm/dispatch, không đưa key trong tham số CLI.
- Count 1–1000, interval 100–60000 ms, mặc định 10/1000; mode sequential xoay vòng loại/ưu tiên, random chọn ngẫu nhiên. Tọa độ tổng hợp quanh TP.HCM, không dùng vị trí cá nhân.
- Base URL phải là HTTP(S) origin không path/query/credentials. Script không theo redirect để tránh chuyển tiếp API key sang đích khác.
- Mỗi request timeout 10s; dừng khi không phải 201, không retry POST để tránh ghi trùng. 401/429 dẫn đến exit khác 0. Ctrl+C hủy request/chờ; các Alert đã commit vẫn tồn tại.
- Script có ghi dữ liệu tổng hợp thật ở đích bạn chọn; không tự xóa sau demo. Runner isolated kết thúc sẽ dọn DB của runner, không giữ DB đó để Postman dùng tiếp.

## Giới hạn bàn giao

- Không thay FE fixtures/UI hoặc tự đánh dấu FE DONE. FE2 cần nghiệm thu schema/period/null và quyền response-times trên browser thật.
- Không có bằng chứng R2 bucket thật, load benchmark production, failover hoặc outbox delivery trong E9.
- Các ca lỗi 500/503 trong test fault-injection là có chủ đích; kết luận theo tổng kết Jest và assertion rollback, không chỉ tìm chữ ERROR trong log.
- Kết quả lệnh, số test và trạng thái review được ghi ở mục E9 của Backend Plan sau lượt chạy đạt; không coi có file test là test đã pass.

## Evidence local — 16/12/2026

- Base commit `5ff3cdf`, nhánh `development`; thay đổi E9 chưa commit/PR, không tự merge hoặc cập nhật Epic DONE.
- Lint, build: PASS; unit: 16 suites / 86 tests PASS (17 test bổ sung E9, 69 hồi quy).
- TypeScript simulator qua `pnpm.cmd exec tsc --project scripts/tsconfig.json`: PASS.
- `pnpm.cmd test:e9:isolated`: 15 suites / 213 tests PASS (29 statistics + 7 Golden Flow/simulator E9, 177 hồi quy). PostgreSQL 16 có migration thật, HTTP/JWT/Socket thật; runner xác nhận đã dọn container riêng và không đụng dữ liệu dev.
- Lượt đầu sửa fixture theo contract E5 (Unit tạo ở OFFLINE, vào ca qua endpoint riêng; suggestions có data lồng) và schema thực (catalog không soft-delete; RESPONDER bắt buộc Unit). Không thay schema/contract E5 để làm test qua. Kết quả trên là lượt chạy lại đầy đủ sau sửa.
- Golden Flow sử dụng API report→close và kiểm row/status/audit. CLI child process gửi thành công hai mode; sai key trả 401 và exit 1, không tăng row. Không in credential/token trong evidence.
- Chưa nghiệm thu browser FE, R2 bucket/network thật, production load hoặc PR review/merge. Các mục đó không được đánh dấu đã hoàn thành.

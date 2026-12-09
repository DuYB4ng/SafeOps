# Kiểm thử socket của Epic 2 và nền tảng BE/FE

Đã triển khai **S7.1 sớm** để nghiệm thu E2: Gateway cùng backend, path
`/socket.io`, namespace `/`, JWT lấy từ `auth.token`. Đây là Socket.IO, không
phải kết nối WebSocket thuần. Room do backend chọn từ user hiện tại trong DB:
`user:{id}`, `role:{ROLE}`, và `unit:{unitId}` cho RESPONDER. Dùng JWT/UsersService
E1 và sự kiện nội bộ sau commit E2; không thêm API cấp token hoặc join room riêng.

## Chạy tự động, database riêng

Chuẩn bị PostgreSQL 16 riêng, cấu hình biến môi trường và chạy migration theo
[README backend](../README.md#e2e-verification-with-a-dedicated-database).
Từ `backend/`, sau khi xác nhận kết nối database kiểm thử:

```powershell
$env:SAFEOPS_E1_TEST_ISOLATED = '1'
pnpm exec jest --config test/jest-e2e.json --runInBand
Remove-Item Env:\SAFEOPS_E1_TEST_ISOLATED
```

Lệnh chạy HTTP + Socket.IO client thật; database được chuẩn bị và dọn thủ công.
Runner tự tạo container đã được xóa. Có **53 tests**:
43 HTTP hồi quy và 10 Socket.IO. Các bài socket kiểm chứng:

- Room đúng cả 5 role; bỏ qua role/unit/room do client cố truyền lên.
- Từ chối token thiếu/sai/refresh/hết hạn/sai thuật toán và user xóa mềm/khóa.
- Origin được kiểm tra ở cả polling và WebSocket; CORS dùng `CORS_ORIGIN` E0.
- Khóa E2 ngắt cả hai thiết bị, không ngắt user khác; handshake mới bị từ chối.
- Đổi role hoặc unit qua API E2 ngắt socket cũ; kết nối mới dùng scope DB mới.
- URL dùng UUID viết hoa vẫn ngắt đúng socket khi khóa/đổi role/đổi unit; tự khóa bằng UUID viết hoa bị chặn và không ngắt socket.
- Token hết hạn ngắt socket; refresh E1 cấp token mới có thể kết nối lại.
- Rollback thu hồi phiên không phát tín hiệu/ngắt socket.
- Handshake đang đọc DB cũng bị hủy nếu E2 thu hồi phiên trong lúc đó.

## Quan sát trực tiếp khi thao tác bằng Postman

1. Khởi động backend kiểm thử như [README Postman](README.md).
   Giữ terminal này mở; import collection và environment template đã sửa `baseUrl`.
2. Trong Postman, chạy folder `00`, folder `01`, rồi `02.01 Fixture device A login`.
   Lấy **data.accessToken của tài khoản fixture** từ response `02.01`.
   Không dùng refreshToken hoặc token ADMIN đang điều khiển.
3. Mở terminal thứ hai tại `SafeOps`:

```powershell
$env:SAFEOPS_SOCKET_ACCESS_TOKEN = Read-Host 'Dan accessToken cua fixture tu 02.01'
pnpm --dir backend socket:watch --url http://127.0.0.1:<cong-backend-kiem-thu>
```

Thay `<cong-backend-kiem-thu>` bằng cổng API đã cấu hình trong environment Postman.
Khi thấy `CONNECTED <socket-id>`, handshake JWT đã thành công. Có thể mở thêm
terminal để quan sát hai thiết bị với cùng accessToken.

4. Trong Postman, gửi `02.05 Change role to RESPONDER through role endpoint`.
   Cả hai terminal phải hiện:

```text
SESSION_INVALIDATED ROLE_CHANGED
DISCONNECTED io server disconnect
```

5. Chạy `02.09 New login after role change`, lấy accessToken mới, chạy watcher
   lại rồi gửi `02.12 Lock fixture user`. Kết quả phải là `ACCOUNT_LOCKED` rồi
   disconnect. Dùng token cũ mở watcher mới sẽ nhận `CONNECT_ERROR UNAUTHORIZED`.
   Các request refresh cũ `02 Device A/B...` và `02.15` phải trả 401.
6. `02.17` mở khóa; `02.18` vẫn 401 cho refresh cũ; `02.19` đăng nhập lại thành
   công. Đây là cùng luồng E1/E2, không có refresh bỏ qua tài khoản bị khóa.
7. Chạy folder `03`/`04` để hoàn tất REST acceptance. Dừng API bằng Ctrl+C và tự dọn database kiểm thử.
   Xóa biến token ở từng terminal sau khi dùng:

```powershell
Remove-Item Env:\SAFEOPS_SOCKET_ACCESS_TOKEN
```

Watcher chỉ quan sát, không tự reconnect/refresh, không phát nghiệp vụ và không
in token. Dùng **collection Runner** theo README để kiểm tra toàn bộ REST tự động;
các bước thủ công trên dành cho việc quan sát socket, nên không chạy song song
Runner đang thay đổi cùng fixture.

## Tích hợp frontend hiện có

Trong `frontend/.env.local`, cấu hình cùng backend host:

```dotenv
API_URL=http://localhost:3001/api/v1
NEXT_PUBLIC_API_URL=http://localhost:3001/api/v1
NEXT_PUBLIC_SOCKET_URL=http://localhost:3001
```

Backend `CORS_ORIGIN` phải chứa origin frontend thực tế (ví dụ
`http://localhost:3000`; `127.0.0.1` là origin khác). Biến `NEXT_PUBLIC_*` phải có
trước lúc build Next.js; không đặt JWT secret hoặc refresh token vào các biến này.
Với môi trường Postman kiểm thử, dùng host/cổng đã cấu hình thay cho 3001.

Root layout đã có QueryProvider → AuthProvider → SocketProvider. Sau đăng nhập
thật E1, `createSafeOpsSocket(accessToken)` gửi token trong `auth`, không tự chọn
room. Trạng thái tiếp tục dùng store/ConnectionBadge có sẵn. `SocketProvider`
lắng nghe tín hiệu lifecycle:

| Tín hiệu / tình huống                                     | Backend                       | Frontend                                                                     |
| --------------------------------------------------------- | ----------------------------- | ---------------------------------------------------------------------------- |
| `session.expired` `{reason:'TOKEN_EXPIRED'}`              | Phát rồi disconnect lúc `exp` | Refresh một lần qua AuthService E1, reconnect bằng token mới; lỗi thì logout |
| `session.invalidated` `{reason:'ROLE_CHANGED'             | 'UNIT_CHANGED'                | 'ACCOUNT_LOCKED'}`                                                           | Sau commit E2, ngắt mọi socket user | Logout qua AuthService hiện có, không refresh token đã revoke |
| `disconnect: io server disconnect` nhưng lỡ control event | Đã ngắt chủ động              | Thử refresh E1 một lần; nếu revoke thì logout                                |
| Mất mạng / transport close                                | Socket.IO nhận mất transport  | Backoff reconnect có sẵn; khi connect thì refetch TanStack Query             |

Đúng nguyên tắc E1: một access JWT cũ chưa hết hạn có thể được xác thực lại
theo role/unit mới trong DB sau đổi quyền. FE chủ động logout khi bị invalidated;
backend không đổi chính sách token E1 hay tạo blacklist/schema mới. Việc logout
E1 một phiên không có nghĩa revoke toàn bộ access JWT; E2 khóa/đổi quyền mới thu
hồi toàn bộ refresh token và ngắt toàn bộ socket user.

**Phạm vi còn lại:** S7.2 routing 9 sự kiện nghiệp vụ và API/map thật thuộc các
Epic tiếp theo. Không có endpoint phát socket test trong production. Bộ test
frontend kiểm tra lifecycle/refresh/logout và hồi quy auth hiện có; bộ backend
kiểm tra socket thật, không chỉ kiểm tra EventEmitter nội bộ.

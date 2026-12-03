# Kiểm thử Epic 2 bằng Postman

Phạm vi: **backend S2.1, S2.2, S2.3**. Collection chạy đúng thứ tự:
**migration/seed Epic 0 → đăng nhập/JWT Epic 1 → API quản trị Epic 2 → logout Epic 1**.
Collection không thay guard, không tạo endpoint test và không giả lập đăng nhập.

## 1. Khởi chạy môi trường riêng

Cần Docker đang chạy và dependencies đã cài theo README của dự án. Từ thư mục
`SafeOps`, chạy trong terminal:

```powershell
corepack pnpm --dir backend postman:e2
```

Nếu PowerShell chặn script, dùng `corepack.cmd pnpm` thay cho `corepack pnpm`.
Lệnh này tự thực hiện:

1. Tạo PostgreSQL 16 **riêng**, tên `safeops-e2-postman-<id>`, dùng bộ nhớ tạm
   và cổng ngẫu nhiên trên `127.0.0.1`.
2. Apply migration và chạy **chính seed E0 hiện có**.
3. Khởi động **AppModule/setupApp thật** trên một cổng loopback ngẫu nhiên,
   với database và JWT secrets riêng trong bộ nhớ của tiến trình.
4. In đường dẫn environment `postman/.local/E2-<id>.postman_environment.json`.

Giữ terminal mở khi dùng Postman. `Ctrl+C` dừng API kiểm thử và dọn đúng container
do lượt chạy tạo. Không đổi `.env`, không dùng cổng 3001/5432 đang chạy của nhóm,
không chạy `docker compose down`, không reset volume dự án, không bật synchronize.
File environment/report tạo ở `.local/` được bỏ qua bởi Git và Docker build.

## 2. Import và Run trong Postman

1. Chọn **Import**, nhập `SafeOps-E2.postman_collection.json` trong thư mục này.
2. Import **environment vừa được terminal in ra** và chọn environment đó.
   Không dùng environment của lượt chạy trước vì cổng API thay đổi mỗi lần.
3. Mở collection **SafeOps - E2 Admin acceptance (E0 -> E1 -> E2)** → **Run**.
4. Giữ đủ các folder `00` đến `04`, đúng thứ tự; chọn **1 iteration** rồi chạy.
   Không cần nhập token/UUID bằng tay: script tự lấy và lưu từ response thật.
5. Xem tab kết quả assertion; các request kiểm tra lỗi phải trả đúng
   `400/401/403/409/422`, không phải tất cả đều trả 200.

Collection tạo email/code riêng cho mỗi iteration để chạy lại không bị trùng.
Hai tài khoản fixture và loại sự cố fixture đều do lượt chạy tạo; folder `04`
khóa các tài khoản này và giữ loại sự cố ở trạng thái không hoạt động. Không sửa
role/status của tài khoản seed của nhóm; request tự khóa admin phải bị từ chối.
Không xóa cứng bản ghi. Khi dừng môi trường riêng, toàn bộ dữ liệu tạm được bỏ.

`SafeOps-E2.local.postman_environment.json` là template cho backend local đã có
seed E0. Cách khuyên dùng là environment riêng được lệnh `postman:e2` tạo ở trên;
template không tự chứng minh server đang trỏ tới database nào. Các mật khẩu có
trong template đều là mật khẩu demo từ seed hiện có, không phải thông tin thật.

## 3. Đối chiếu ba story

| Story / yêu cầu                | Folder / request                     | Kết quả cần quan sát                                                                                                           |
| ------------------------------ | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| E0 nền móng + E1 đăng nhập     | `00`                                 | Health có DB thật; 5 role đăng nhập qua AuthService hiện tại; anonymous 401; 4 role không phải ADMIN bị 403 ở API quản trị     |
| S2.1 tạo tài khoản nội bộ      | `01.02`–`01.06`                      | RESPONDER thiếu unit 422, unit không tồn tại 422; OPERATOR/RESPONDER hợp lệ 201; email trùng 409                               |
| S2.1 GET/PATCH thông tin       | `01.07`–`01.08`                      | Đúng ID được tạo; chỉ sửa profile, không đổi role qua PATCH thường                                                             |
| S2.1 phân trang/lọc/tìm kiếm   | `01.09`                              | Kết hợp role/isActive/search, data đúng tài khoản, meta đúng page/limit/total/totalPages                                       |
| S2.1 không lộ mật khẩu/hash    | Toàn collection                      | Assertion kiểm tra không có field password/passwordHash/password_hash/tokenHash/token_hash trong response                      |
| S2.2 đổi role và thu hồi phiên | `02.01`–`02.09`, `02.20`–`02.21`     | Hai thiết bị cùng bị revoke refresh sau đổi role; JWT đọc role/unit hiện tại từ DB theo E1; rời RESPONDER thì unitId null      |
| S2.2 khóa/mở tài khoản         | `02.10`–`02.19`                      | Boolean thật; tự khóa admin 422; khóa chặn JWT/login/refresh 401; mở khóa không hồi sinh refresh cũ; đăng nhập lại thành công  |
| S2.3 mọi role đọc danh mục     | Folder `03`, 5 request theo tên role | Cả 5 role đọc được loại đang hoạt động                                                                                         |
| S2.3 ADMIN tạo/sửa + BR-15     | `03.01`–`03.09`                      | Tạo 201; code trùng 409; giữ đúng thứ tự suggestedUnitTypes sau tạo/sửa; mảng trùng bị 400                                     |
| S2.3 vô hiệu hóa, không xóa    | `03.10`–`03.17`                      | PATCH false ẩn khỏi danh mục hoạt động; ADMIN vẫn đọc được cùng ID; kích hoạt lại cùng ID; DELETE chỉ là alias vô hiệu hóa 204 |
| E1 logout / đóng fixture       | Folder `04`                          | Chỉ khóa fixture của lượt này; logout đúng phiên admin vừa đăng nhập; refresh phiên đó trả 401                                 |

**Kiểm thử socket bổ sung:** Gateway S7.1 đã được nối với E2. Xem
[SOCKET.md](SOCKET.md) để dùng Postman đổi role/khóa user và quan sát socket thật
bằng `socket:watch`, hoặc chạy `test:socket:isolated` tự động.

**Giới hạn xác nhận:** Collection Postman xác nhận hành vi HTTP/REST. Sự kiện
`user.sessions-invalidated` là tín hiệu **nội bộ EventEmitter2 sau commit**, không
phải socket event trả về Postman. Phát sau commit, rollback khi revoke lỗi và
race refresh/đổi role/khóa được kiểm tra bằng `backend/test/admin.e2e-spec.ts`.
Gateway nhận tín hiệu và ngắt socket/handshake đã được kiểm tra bằng bộ Socket.IO
riêng, không tính thay bằng các assertion REST của collection. Việc đọc lại cùng ID sau vô hiệu hóa kiểm
chứng không xóa qua HTTP; bộ E2E còn kiểm tra bản ghi thật trong PostgreSQL.

## 4. Chạy tự động cùng collection

```powershell
corepack pnpm --dir backend postman:e2:verify
```

Lệnh dùng Newman 6.2.1 qua `pnpm dlx` để chạy **chính file collection được import
vào Postman**, với môi trường tạm giống mục 1; không thêm Newman vào dependencies
của ứng dụng. Có kết nối mạng ở lần tải runner đầu tiên. Assertion sai sẽ khiến
lệnh thất bại; JSON report được lưu ở `postman/.local/` và đường dẫn in trong
terminal. Report có thể chứa token demo của môi trường tạm nên không commit.
Sau khi kết thúc, API và container tạm được dọn.

Để kiểm tra transaction/sự kiện nội bộ cùng hồi quy E0/E1:

```powershell
corepack pnpm --dir backend test:e2:isolated
```

Nguồn tham chiếu: [backend plan](../../docs/05-plan/backend-plan/backend-plan.md),
[implementation plan](../../docs/05-plan/implementation-plan.md),
[API contract §3.2–3.3](../../docs/04-api/api-contract.md).

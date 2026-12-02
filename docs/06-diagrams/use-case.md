# Use Case Diagram — SafeOps

Tài liệu này mô tả use case ở cấp nghiệp vụ dựa trên:

- [overview.md](../00-requirements/overview.md)
- [roles-permissions.md](../00-requirements/roles-permissions.md)
- [user-stories.md](../00-requirements/user-stories.md)
- [SRS](../01-srs/srs.md)
- [API contract](../04-api/api-contract.md)

## 1. Sơ đồ use case theo vai trò

Để dễ đọc, use case được tách thành 5 sơ đồ riêng:

- [Reporter](./use-cases/reporter.md) — gửi và theo dõi báo cáo
- [Operator](./use-cases/operator.md) — xử lý cảnh báo, điều phối và giám sát
- [Responder](./use-cases/responder.md) — nhận và cập nhật lệnh hiện trường
- [Commander](./use-cases/commander.md) — giám sát, can thiệp và thống kê
- [Admin](./use-cases/admin.md) — quản trị tài khoản, danh mục và cấu hình

## 2. Sơ đồ use case tổng quan

```mermaid
flowchart LR
    REP["Reporter<br/>Người báo cáo"]
    OP["Operator<br/>Điều phối viên"]
    RES["Responder<br/>Lực lượng hiện trường"]
    COM["Commander<br/>Chỉ huy"]
    ADM["Admin<br/>Quản trị hệ thống"]
    EXT["Nguồn tự động<br/>Sensor / Camera / Script"]

    subgraph SYS["SafeOps"]
        subgraph AUTH["Xác thực và thông báo"]
            UC01["Đăng ký tài khoản"]
            UC02["Đăng nhập / làm mới phiên"]
            UC03["Đăng xuất"]
            UC04["Xem thông báo cá nhân"]
            UC05["Đánh dấu thông báo đã đọc"]
        end

        subgraph ALERT["Cảnh báo"]
            UC10["Gửi báo cáo kèm vị trí và ảnh"]
            UC11["Nhập cảnh báo thủ công"]
            UC12["Gửi cảnh báo qua API khóa"]
            UC13["Xem hàng đợi cảnh báo"]
            UC14["Kiểm tra cảnh báo trùng"]
            UC15["Xác nhận cảnh báo"]
            UC16["Loại bỏ cảnh báo"]
            UC17["Gộp cảnh báo"]
        end

        subgraph INC["Sự cố"]
            UC20["Xem báo cáo / sự cố của mình"]
            UC21["Tạo sự cố trực tiếp"]
            UC22["Xem danh sách và chi tiết sự cố"]
            UC23["Cập nhật thông tin / mức ưu tiên"]
            UC24["Đóng sự cố"]
            UC25["Hủy sự cố"]
            UC26["Mở lại sự cố"]
            UC27["Xem timeline / nhật ký bất biến"]
        end

        subgraph DISP["Điều phối lực lượng"]
            UC30["Xem bản đồ và lực lượng"]
            UC31["Quản lý lực lượng"]
            UC32["Xem gợi ý lực lượng"]
            UC33["Giao lệnh điều phối"]
            UC34["Thu hồi lệnh điều phối"]
            UC35["Xem việc được giao"]
            UC36["Chấp nhận lệnh"]
            UC37["Từ chối lệnh"]
            UC38["Cập nhật EN_ROUTE / ON_SCENE / DONE"]
            UC39["Cập nhật trạng thái và vị trí lực lượng"]
        end

        subgraph DASH["Giám sát và thống kê"]
            UC40["Xem dashboard tổng quan"]
            UC41["Xem thống kê theo loại / thời gian"]
            UC42["Xem thời gian phản hồi và vi phạm SLA"]
            UC43["Nhận cảnh báo SLA"]
        end

        subgraph ADMIN["Quản trị"]
            UC50["Quản lý tài khoản"]
            UC51["Đổi vai trò / khóa tài khoản"]
            UC52["Quản lý danh mục loại sự cố"]
            UC53["Cấu hình SLA"]
        end
    end

    REP --> UC01
    REP --> UC02
    REP --> UC03
    REP --> UC10
    REP --> UC20
    REP --> UC04
    REP --> UC05

    OP --> UC02
    OP --> UC03
    OP --> UC11
    OP --> UC13
    OP --> UC14
    OP --> UC15
    OP --> UC16
    OP --> UC17
    OP --> UC21
    OP --> UC22
    OP --> UC23
    OP --> UC24
    OP --> UC25
    OP --> UC27
    OP --> UC30
    OP --> UC31
    OP --> UC32
    OP --> UC33
    OP --> UC34
    OP --> UC39
    OP --> UC40
    OP --> UC41
    OP --> UC42
    OP --> UC43
    OP --> UC04
    OP --> UC05

    RES --> UC02
    RES --> UC03
    RES --> UC22
    RES --> UC27
    RES --> UC30
    RES --> UC35
    RES --> UC36
    RES --> UC37
    RES --> UC38
    RES --> UC39
    RES --> UC04
    RES --> UC05

    COM --> UC02
    COM --> UC03
    COM --> UC13
    COM --> UC21
    COM --> UC22
    COM --> UC23
    COM --> UC24
    COM --> UC25
    COM --> UC26
    COM --> UC27
    COM --> UC30
    COM --> UC31
    COM --> UC32
    COM --> UC33
    COM --> UC34
    COM --> UC39
    COM --> UC40
    COM --> UC41
    COM --> UC42
    COM --> UC43
    COM --> UC04
    COM --> UC05

    ADM --> UC02
    ADM --> UC03
    ADM --> UC22
    ADM --> UC27
    ADM --> UC30
    ADM --> UC31
    ADM --> UC40
    ADM --> UC41
    ADM --> UC50
    ADM --> UC51
    ADM --> UC52
    ADM --> UC53
    ADM --> UC04
    ADM --> UC05

    EXT --> UC12

    UC15 -.->|"<<include>>"| UC21
    UC15 -.->|"<<include>>"| UC23
    UC32 -.->|"<<include>>"| UC30
    UC33 -.->|"<<include>>"| UC32
    UC38 -.->|"<<extend>>"| UC24
    UC26 -.->|"<<include>>"| UC23
```

## 3. Danh mục use case tổng hợp

| ID | Use case | Actor chính | Mô tả ngắn | Ràng buộc / yêu cầu |
|---|---|---|---|---|
| UC01 | Đăng ký tài khoản | REPORTER | Tự tạo tài khoản và mặc định vai trò REPORTER | FR-AUTH-04 |
| UC02 | Đăng nhập / làm mới phiên | Tất cả vai trò | Xác thực JWT, refresh token, lấy thông tin người dùng | FR-AUTH-01, FR-AUTH-02 |
| UC03 | Đăng xuất | Tất cả vai trò | Thu hồi phiên đăng nhập hiện tại | FR-AUTH-02 |
| UC04 | Xem thông báo cá nhân | Tất cả vai trò | Xem thông báo đã lưu và thông báo realtime | FR-NOTI-01 → 03 |
| UC05 | Đánh dấu đã đọc | Tất cả vai trò | Cập nhật một thông báo hoặc tất cả thông báo | FR-NOTI-02 |
| UC10 | Gửi báo cáo | REPORTER | Gửi mô tả, vị trí, loại tùy chọn và tối đa 5 ảnh | FR-ALERT-01, BR-10, BR-13 |
| UC11 | Nhập cảnh báo thủ công | OPERATOR | Tiếp nhận cảnh báo khi nhận điện thoại | FR-ALERT-02 |
| UC12 | Gửi cảnh báo tự động | Nguồn tự động | Gọi webhook bằng x-api-key | FR-ALERT-03 |
| UC13 | Xem hàng đợi cảnh báo | OPERATOR, COMMANDER | Xem cảnh báo NEW theo ưu tiên và thời gian nhận | FR-ALERT-05 |
| UC14 | Kiểm tra trùng | OPERATOR, COMMANDER | Tìm sự cố tương đồng theo loại, 100 m và 10 phút | FR-ALERT-07 |
| UC15 | Xác nhận cảnh báo | OPERATOR | Phân loại, đặt ưu tiên, vị trí và tạo sự cố | FR-ALERT-06, BR-14 |
| UC16 | Loại bỏ cảnh báo | OPERATOR | Chuyển DISMISSED và bắt buộc nhập lý do | FR-ALERT-06, BR-02 |
| UC17 | Gộp cảnh báo | OPERATOR | Chuyển cảnh báo sang MERGED và liên kết sự cố có sẵn | FR-ALERT-06, FR-INC-08 |
| UC20 | Theo dõi báo cáo của mình | REPORTER | Xem trạng thái tối thiểu của báo cáo do chính mình tạo | FR-INC-11 |
| UC21 | Tạo sự cố trực tiếp | OPERATOR, COMMANDER | Tạo hồ sơ NEW hoặc xác nhận thành CONFIRMED | FR-INC-02 |
| UC22 | Xem danh sách / chi tiết sự cố | OPERATOR, COMMANDER, REPORTER own, RESPONDER được giao, ADMIN read-only | Lọc, phân trang, xem bản đồ, dispatch và allowedActions | FR-INC-06, FR-INC-07 |
| UC23 | Cập nhật sự cố | OPERATOR, COMMANDER | Sửa loại, mô tả, vị trí, ưu tiên; ghi nhật ký | FR-INC-03, BR-12 |
| UC24 | Đóng sự cố | OPERATOR, COMMANDER | Chuyển RESOLVED → CLOSED sau khi nhập kết quả | FR-INC-04 |
| UC25 | Hủy sự cố | OPERATOR, COMMANDER | Chuyển sang CANCELLED trước RESOLVED, bắt buộc lý do | FR-INC-09, BR-02 |
| UC26 | Mở lại sự cố | COMMANDER | Chuyển RESOLVED/CLOSED → CONFIRMED, bắt buộc lý do | FR-INC-08, BR-02 |
| UC27 | Xem nhật ký sự cố | OPERATOR, COMMANDER, RESPONDER được giao, ADMIN read-only | Xem timeline bất biến theo thời gian | FR-LOG-01 → 03 |
| UC30 | Xem bản đồ điều hành | OPERATOR, COMMANDER, RESPONDER được giao, ADMIN | Hiển thị sự cố, lực lượng và cập nhật realtime | FR-MAP-01 → 06 |
| UC31 | Quản lý lực lượng | OPERATOR, COMMANDER, ADMIN | Thêm, xem và cập nhật thông tin/lực lượng | FR-UNIT-01 |
| UC32 | Xem gợi ý lực lượng | OPERATOR, COMMANDER | Lọc AVAILABLE, ưu tiên chuyên môn, sắp xếp theo Haversine | FR-DISP-01, BR-11, BR-15 |
| UC33 | Giao lệnh điều phối | OPERATOR, COMMANDER | Chọn một hoặc nhiều lực lượng AVAILABLE và nhập chỉ dẫn | FR-DISP-02, FR-DISP-03 |
| UC34 | Thu hồi lệnh điều phối | OPERATOR, COMMANDER | Chuyển dispatch sang CANCELLED, bắt buộc lý do | FR-DISP-07, BR-02 |
| UC35 | Xem việc của tôi | RESPONDER | Chỉ xem lệnh thuộc unit của mình | FR-DISP-04 |
| UC36 | Chấp nhận lệnh | RESPONDER của unit được giao | ASSIGNED → ACCEPTED | FR-DISP-05 |
| UC37 | Từ chối lệnh | RESPONDER của unit được giao | ASSIGNED → DECLINED, bắt buộc lý do | FR-DISP-05, BR-08 |
| UC38 | Cập nhật lộ trình hiện trường | RESPONDER của unit được giao | EN_ROUTE → ON_SCENE → DONE, kèm ghi chú và ảnh | FR-DISP-05, FR-DISP-09 |
| UC39 | Cập nhật ca trực / vị trí | RESPONDER, OPERATOR, COMMANDER | Cập nhật AVAILABLE/OFFLINE và tọa độ thủ công trong phạm vi được phép | FR-UNIT-02 → 04 |
| UC40 | Xem dashboard tổng quan | OPERATOR, COMMANDER, ADMIN | Xem KPI, cảnh báo chờ, sự cố mở, lực lượng sẵn sàng | FR-DASH-01, FR-DASH-02 |
| UC41 | Xem thống kê | OPERATOR, COMMANDER, ADMIN | Thống kê theo loại, thời gian và khu vực | FR-DASH-03, FR-DASH-06 |
| UC42 | Xem thống kê phản hồi / SLA | COMMANDER, ADMIN; OPERATOR cơ bản | Xem thời gian phản hồi, SLA và tỷ lệ vi phạm | FR-DASH-04, FR-DASH-05 |
| UC43 | Nhận cảnh báo vi phạm SLA | OPERATOR, COMMANDER | Nhận realtime khi xác nhận hoặc điều phối quá hạn | FR-INC-10, FR-SLA-01, FR-SLA-02 |
| UC50 | Quản lý tài khoản | ADMIN | Tạo, xem, cập nhật và đặt lại mật khẩu | FR-ADMIN-01 |
| UC51 | Đổi vai trò / khóa tài khoản | ADMIN | Phân vai trò duy nhất hoặc thay đổi trạng thái hoạt động | FR-AUTH-03, FR-ADMIN-01 |
| UC52 | Quản lý loại sự cố | ADMIN | Thêm, sửa, vô hiệu hóa và cấu hình lực lượng gợi ý | FR-ADMIN-02 |
| UC53 | Cấu hình SLA | ADMIN | Cấu hình bảng thời hạn theo mức ưu tiên | FR-ADMIN-03 |

## 4. Luồng use case vàng

```mermaid
sequenceDiagram
    actor R as REPORTER
    actor O as OPERATOR
    actor C as COMMANDER
    actor X as RESPONDER

    R->>O: Gửi báo cáo (UC10)
    O->>O: Xem hàng đợi (UC13)
    O->>O: Kiểm tra trùng (UC14)
    O->>O: Xác nhận cảnh báo (UC15)
    Note over O: Tạo Incident ở trạng thái CONFIRMED
    O->>O: Xem gợi ý lực lượng (UC32)
    O->>X: Giao lệnh điều phối thủ công (UC33)
    X->>O: Chấp nhận (UC36)
    X->>O: Cập nhật EN_ROUTE (UC38)
    X->>O: Cập nhật ON_SCENE (UC38)
    Note over O: Incident tự động chuyển IN_PROGRESS
    X->>O: Cập nhật DONE kèm kết quả (UC38)
    Note over O: Incident tự động chuyển RESOLVED
    O->>C: Xin xác nhận kết quả / đóng
    O->>O: Đóng sự cố (UC24)
    Note over R,O,C,X: Incident CLOSED; nhật ký, dashboard và thông báo được cập nhật
```

## 5. Quy tắc quan hệ use case

- **Include — xác nhận cảnh báo:** UC15 bắt buộc tạo UC21 và có thể cập nhật UC23 để phân loại, ưu tiên và vị trí.
- **Include — điều phối:** UC33 sử dụng UC32 để gợi ý; operator vẫn được chọn thủ công lực lượng AVAILABLE.
- **Extend — mở lại:** UC26 chỉ được COMMANDER thực hiện trên sự cố RESOLVED/CLOSED.
- **Hệ thống suy diễn trạng thái:** UC38 có thể làm thay đổi Incident:
  - Có dispatch `ON_SCENE` → Incident `IN_PROGRESS`.
  - Tất cả dispatch hoạt động `DONE` → Incident `RESOLVED`.
- **Thu hồi/từ chối:** dispatch kết thúc → unit trở lại `AVAILABLE` nếu không còn lệnh hoạt động.
- **Kiểm tra quyền:** vai trò và scope dữ liệu bắt buộc được backend kiểm tra; frontend chỉ render các hành động được phép.

## 6. Ngoài phạm vi use case

- Nhận diện AI từ camera hoặc khuôn mặt.
- Theo dõi GPS liên tục.
- Tích hợp camera/cảm biến vật lý thật.
- Định tuyến hoặc tính thời gian di chuyển thực tế.
- Gọi điện, SMS thật.
- Ứng dụng native.

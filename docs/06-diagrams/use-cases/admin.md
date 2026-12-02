# Use Case — ADMIN

```mermaid
flowchart LR
    A["ADMIN<br/>Quản trị hệ thống"]

    subgraph AUTH["Phiên làm việc"]
        UC02["Đăng nhập / làm mới phiên"]
        UC03["Đăng xuất"]
        UC04["Xem thông báo"]
        UC05["Đánh dấu đã đọc"]
    end

    subgraph USERS["Quản lý người dùng"]
        UC50["Tạo / xem tài khoản"]
        UC50A["Cập nhật thông tin"]
        UC50B["Đặt lại mật khẩu"]
        UC51["Đổi vai trò"]
        UC51A["Khóa / mở tài khoản"]
    end

    subgraph CATALOG["Danh mục và cấu hình"]
        UC52["Quản lý loại sự cố"]
        UC52A["Cấu hình lực lượng gợi ý"]
        UC53["Cấu hình SLA"]
    end

    subgraph VIEW["Quyền xem hệ thống"]
        UC22["Xem danh sách / chi tiết sự cố"]
        UC27["Xem timeline"]
        UC30["Xem bản đồ"]
        UC31["Quản lý danh bạ lực lượng"]
        UC40["Xem dashboard"]
        UC41["Xem thống kê"]
    end

    A --> UC02
    A --> UC03
    A --> UC04
    A --> UC05
    A --> UC50
    A --> UC51
    A --> UC52
    A --> UC53
    A --> UC22
    A --> UC27
    A --> UC30
    A --> UC31
    A --> UC40
    A --> UC41

    UC50 -.->|"include"| UC50A
    UC50 -.->|"include"| UC50B
    UC51 -.->|"include"| UC51A
    UC52 -.->|"include"| UC52A
```

| Use case | Mô tả / ràng buộc | Yêu cầu |
|---|---|---|
| UC50 Quản lý tài khoản | Tạo, xem, cập nhật, đặt lại mật khẩu | FR-ADMIN-01 |
| UC51 Phân quyền | Mỗi tài khoản chỉ có một vai trò; khóa/mở tài khoản | FR-AUTH-03, FR-ADMIN-01 |
| UC52 Loại sự cố | Thêm, sửa, vô hiệu hóa và cấu hình suggested_unit_types | FR-ADMIN-02 |
| UC53 Cấu hình SLA | Cấu hình thời hạn theo mức ưu tiên | FR-ADMIN-03 |
| UC22/UC27/UC30 Quyền xem | Chỉ đọc; không thực hiện nghiệp vụ điều phối hoặc chuyển trạng thái | Ma trận phân quyền |

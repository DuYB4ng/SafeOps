# Use Case — REPORTER

```mermaid
flowchart LR
    R["REPORTER<br/>Người báo cáo"]

    subgraph AUTH["Tài khoản"]
        UC01["Đăng ký tài khoản"]
        UC02["Đăng nhập"]
        UC03["Đăng xuất"]
    end

    subgraph REPORT["Báo cáo sự cố"]
        UC10["Gửi báo cáo"]
        UC10A["Chọn vị trí"]
        UC10B["Đính kèm tối đa 5 ảnh"]
    end

    subgraph TRACK["Theo dõi"]
        UC20["Xem báo cáo của mình"]
        UC04["Xem thông báo"]
        UC05["Đánh dấu đã đọc"]
    end

    R --> UC01
    R --> UC02
    R --> UC03
    R --> UC10
    R --> UC20
    R --> UC04
    R --> UC05

    UC10 -.->|"include"| UC10A
    UC10 -.->|"include"| UC10B
```

| Use case | Mô tả | Yêu cầu |
|---|---|---|
| UC01 Đăng ký tài khoản | Tạo tài khoản mới với vai trò mặc định REPORTER | FR-AUTH-04 |
| UC02/UC03 Phiên đăng nhập | Đăng nhập, làm mới phiên và đăng xuất | FR-AUTH-01, FR-AUTH-02 |
| UC10 Gửi báo cáo | Gửi mô tả, loại tùy chọn, vị trí và ảnh | FR-ALERT-01 |
| UC10A Chọn vị trí | Chọn trên bản đồ hoặc nhập GPS | FR-MAP-04 |
| UC10B Đính kèm ảnh | Tải tối đa 5 ảnh JPEG/PNG/WebP, mỗi ảnh tối đa 5 MB | BR-10 |
| UC20 Theo dõi báo cáo | Chỉ xem trạng thái các báo cáo do chính mình tạo | FR-INC-11 |
| UC04/UC05 Thông báo | Xem và đánh dấu thông báo cá nhân đã đọc | FR-NOTI-01 → 03 |

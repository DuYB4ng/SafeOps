# Use Case — COMMANDER

```mermaid
flowchart LR
    C["COMMANDER<br/>Chỉ huy / Trưởng ca"]

    subgraph AUTH["Phiên làm việc"]
        UC02["Đăng nhập / làm mới phiên"]
        UC03["Đăng xuất"]
        UC04["Xem thông báo"]
        UC05["Đánh dấu đã đọc"]
    end

    subgraph INCIDENT["Quản lý sự cố"]
        UC21["Tạo sự cố trực tiếp"]
        UC22["Xem danh sách / chi tiết"]
        UC23["Cập nhật thông tin / ưu tiên"]
        UC24["Đóng sự cố"]
        UC25["Hủy sự cố"]
        UC26["Mở lại sự cố"]
        UC27["Xem timeline đầy đủ"]
    end

    subgraph DISP["Điều phối"]
        UC30["Xem bản đồ điều hành"]
        UC32["Xem gợi ý lực lượng"]
        UC33["Giao lệnh điều phối"]
        UC34["Thu hồi lệnh"]
        UC39["Cập nhật lực lượng"]
    end

    subgraph DASH["Giám sát và thống kê"]
        UC40["Xem dashboard tổng quan"]
        UC41["Xem thống kê"]
        UC42["Xem thời gian phản hồi"]
        UC43["Nhận cảnh báo SLA"]
    end

    C --> UC02
    C --> UC03
    C --> UC04
    C --> UC05
    C --> UC21
    C --> UC22
    C --> UC23
    C --> UC24
    C --> UC25
    C --> UC26
    C --> UC27
    C --> UC30
    C --> UC32
    C --> UC33
    C --> UC34
    C --> UC39
    C --> UC40
    C --> UC41
    C --> UC42
    C --> UC43

    UC26 -.->|"include"| UC23
    UC33 -.->|"include"| UC32
```

| Use case | Mô tả / điều kiện | Yêu cầu |
|---|---|---|
| UC21 → UC25 | Tạo, xem, sửa, hủy và đóng sự cố | FR-INC-02 → 04 |
| UC26 Mở lại | Chỉ từ RESOLVED/CLOSED → CONFIRMED, bắt buộc lý do | FR-INC-08, BR-02 |
| UC27 Timeline | Xem đầy đủ nhật ký bất biến phục vụ hậu kiểm | FR-LOG-03 |
| UC30 → UC34 | Giám sát bản đồ, gợi ý, giao và thu hồi lệnh | FR-MAP-01 → 06, FR-DISP-01 → 07 |
| UC40 → UC43 | Dashboard, thống kê, thời gian phản hồi và cảnh báo SLA | FR-DASH-01 → 05 |

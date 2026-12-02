# Use Case — OPERATOR

```mermaid
flowchart LR
    O["OPERATOR<br/>Điều phối viên SOC"]

    subgraph AUTH["Phiên làm việc"]
        UC02["Đăng nhập / làm mới phiên"]
        UC03["Đăng xuất"]
        UC04["Xem thông báo"]
        UC05["Đánh dấu đã đọc"]
    end

    subgraph ALERT["Xử lý cảnh báo"]
        UC11["Nhập cảnh báo thủ công"]
        UC13["Xem hàng đợi cảnh báo"]
        UC14["Kiểm tra cảnh báo trùng"]
        UC15["Xác nhận cảnh báo"]
        UC16["Loại bỏ cảnh báo"]
        UC17["Gộp cảnh báo"]
    end

    subgraph INCIDENT["Quản lý sự cố"]
        UC21["Tạo sự cố trực tiếp"]
        UC22["Xem danh sách / chi tiết"]
        UC23["Cập nhật thông tin / ưu tiên"]
        UC24["Đóng sự cố"]
        UC25["Hủy sự cố"]
        UC27["Xem timeline"]
    end

    subgraph DISP["Điều phối lực lượng"]
        UC30["Xem bản đồ điều hành"]
        UC32["Xem gợi ý lực lượng"]
        UC33["Giao lệnh điều phối"]
        UC34["Thu hồi lệnh"]
        UC39["Cập nhật vị trí / ca trực"]
    end

    subgraph MONITOR["Giám sát"]
        UC40["Xem dashboard"]
        UC42["Xem báo vi phạm SLA"]
        UC43["Nhận cảnh báo SLA"]
    end

    O --> UC02
    O --> UC03
    O --> UC04
    O --> UC05
    O --> UC11
    O --> UC13
    O --> UC14
    O --> UC15
    O --> UC16
    O --> UC17
    O --> UC21
    O --> UC22
    O --> UC23
    O --> UC24
    O --> UC25
    O --> UC27
    O --> UC30
    O --> UC32
    O --> UC33
    O --> UC34
    O --> UC39
    O --> UC40
    O --> UC42
    O --> UC43

    UC15 -.->|"include"| UC21
    UC15 -.->|"include"| UC23
    UC33 -.->|"include"| UC32
```

| Nhóm | Use case chính | Yêu cầu |
|---|---|---|
| Cảnh báo | Xem hàng đợi, nhập, kiểm tra trùng, xác nhận, loại bỏ, gộp | FR-ALERT-02, 05 → 07 |
| Sự cố | Tạo, xem, sửa, hủy, đóng và xem timeline | FR-INC-02 → 07, FR-INC-09 |
| Điều phối | Xem bản đồ, gợi ý lực lượng, giao/thu hồi lệnh | FR-DISP-01, 02, 07 |
| Giám sát | Dashboard, SLA, thông báo realtime | FR-DASH-01, 02, FR-INC-10 |

Operator không được phép mở lại sự cố đã đóng hoặc giải quyết; use case này thuộc riêng về Commander.

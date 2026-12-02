# Use Case — RESPONDER

```mermaid
flowchart LR
    R["RESPONDER<br/>Lực lượng hiện trường"]

    subgraph AUTH["Phiên làm việc"]
        UC02["Đăng nhập / làm mới phiên"]
        UC03["Đăng xuất"]
        UC04["Xem thông báo"]
        UC05["Đánh dấu đã đọc"]
    end

    subgraph TASK["Việc của tôi"]
        UC35["Xem lệnh được giao"]
        UC36["Chấp nhận lệnh"]
        UC37["Từ chối lệnh"]
    end

    subgraph FIELD["Cập nhật hiện trường"]
        UC38["EN_ROUTE"]
        UC38A["ON_SCENE"]
        UC38B["DONE"]
        UC38C["Ghi chú / ảnh hiện trường"]
        UC39["Vào / ra ca"]
        UC39A["Cập nhật vị trí"]
    end

    subgraph VIEW["Thông tin được phép"]
        UC22["Xem sự cố được giao"]
        UC27["Xem timeline được giao"]
        UC30["Xem bản đồ được giao"]
    end

    R --> UC02
    R --> UC03
    R --> UC04
    R --> UC05
    R --> UC35
    R --> UC36
    R --> UC37
    R --> UC38
    R --> UC39
    R --> UC22
    R --> UC27
    R --> UC30

    UC38 -.->|"include"| UC38A
    UC38A -.->|"include"| UC38B
    UC38B -.->|"include"| UC38C
    UC39 -.->|"include"| UC39A
```

| Use case | Quy tắc bắt buộc | Yêu cầu |
|---|---|---|
| UC35 Xem việc của tôi | Chỉ xem lệnh thuộc unit của tài khoản | FR-DISP-04 |
| UC36 Chấp nhận | Chuyển ASSIGNED → ACCEPTED | FR-DISP-05 |
| UC37 Từ chối | Bắt buộc nhập lý do; chuyển DECLINED | FR-DISP-05, BR-08 |
| UC38 Cập nhật lộ trình | ACCEPTED → EN_ROUTE → ON_SCENE → DONE | FR-DISP-05 |
| UC38C Báo cáo hiện trường | Ghi chú và tối đa 5 ảnh | FR-DISP-09, BR-10 |
| UC39 Vào / ra ca | Chuyển AVAILABLE ↔ OFFLINE trong đúng unit | FR-UNIT-04 |
| UC22/UC27/UC30 Xem phạm vi được giao | Không xem được sự cố ngoài danh sách dispatch | FR-AUTH-05 |

# Sequence Diagram SafeOps


| Diagram | UC được mô tả | Ghi chú |
|---|---|---|
| 2-1 | UC02 | Login và handshake, không phải đăng ký |
| 2-2 | UC10, UC10A, UC10B | Ảnh tùy chọn, thu thập data.id từ upload |
| 2-3 | UC15 | Tạo Incident CONFIRMED từ Alert, không thay UC21 tạo trực tiếp |
| 2-4a | UC16 | Dismiss có lý do và cập nhật Reporter |
| 2-4b | UC14, UC17 | Kiểm tra trùng rồi gộp Alert, không gộp hai Incident |
| 2-5a | UC32, UC33 | Gợi ý và giao từng lệnh bằng REST, không API batch |
| 2-5b | UC35, UC36, UC37 | Scope Unit, accept/decline |
| 2-5c | UC38, UC38A, UC38B, UC38C | POST tuần tự, ảnh/ghi chú có schema ở DONE |
| 2-6 | UC34 | Thu hồi lệnh, khác hủy cả Incident |
| 2-7 | UC26 | Chỉ COMMANDER, không nhúng vào sửa UC23 |
| 2-8a | UC04 | Lưu thông báo, nhận realtime, xem lại |
| 2-8b | UC05 | Đánh dấu đã đọc theo own scope |
| 2-9 | UC02, UC03 | Rotation, logout, reconnect và REST resync |
| 2-10 | UC12 | Nguồn tự động x-api-key, không vai trò mới |
| 2-11 | UC25 | Hủy Incident, cascade dispatch/unit |
| 2-12 | UC24 | Đóng riêng sau RESOLVED, không tự đóng khi DONE |


## Diagram 2-1 — Đăng nhập & Kết nối Socket.IO

```mermaid
sequenceDiagram
    autonumber
    actor A as Actor
    participant F as Frontend
    participant B as Backend
    participant D as PostgreSQL
    participant S as Socket.IO
    Note over A,F: "Áp dụng cho 5 vai trò, login không cần JWT"
    A->>F: "Nhập email và mật khẩu"
    F->>B: "POST /api/v1/auth/login"
    B->>D: "SELECT users theo email"
    D-->>B: "Thông tin xác thực và is_active"
    B->>B: "bcrypt.verify mật khẩu"
    alt Sai credentials hoặc tài khoản bị khóa
    B-->>F: "401 error(UNAUTHORIZED)"
    F-->>A: "Báo lỗi chung, không tiết lộ email tồn tại hay tài khoản bị khóa"
    else Hợp lệ
    B->>B: "Tạo access JWT 15m và refresh token 7d"
    B->>D: "BEGIN"
    B->>D: "INSERT refresh_tokens với SHA-256 token_hash"
    B->>D: "COMMIT"
    B-->>F: "200 data(accessToken, refreshToken, expiresIn, user)"
    F->>S: "Handshake với auth.token = accessToken"
    S->>S: "Verify JWT và kiểm tra tài khoản hiện tại"
    alt JWT sai hoặc hết hạn
    S-->>F: "connect_error UNAUTHORIZED"
    F-->>A: "Yêu cầu làm mới phiên hoặc đăng nhập"
    else Kết nối hợp lệ
    S->>S: "Join user:{id} và role:{ROLE}"
    opt Vai trò RESPONDER
    S->>S: "Join unit:{unitId}"
    end
    S-->>F: "connect"
    F-->>A: "Hiện giao diện theo vai trò"
    Note over F,S: "Token hết hạn: ngắt socket, refresh rồi reconnect bằng token mới"
    end
    end
```

## Diagram 2-2 — Gửi báo cáo — REPORTER

```mermaid
sequenceDiagram
    autonumber
    actor A as REPORTER
    participant F as Frontend
    participant B as Backend
    participant D as PostgreSQL
    participant S as Socket.IO
    participant O as Frontend_SOC
    A->>F: "Nhập mô tả và vị trí, chọn tối đa 5 ảnh"
    loop Mỗi ảnh trong 0 đến 5 ảnh
    F->>B: "POST /api/v1/uploads"
    Note over F,B: "multipart/form-data và Bearer JWT"
    B->>B: "Kiểm tra JWT, MIME, magic bytes và dung lượng"
    alt Chưa xác thực hoặc file không hợp lệ
    B-->>F: "401 error(UNAUTHORIZED) hoặc 400 error(VALIDATION_FAILED)"
    break Dừng gửi báo cáo khi upload lỗi
    F-->>A: "Yêu cầu đăng nhập hoặc thay ảnh"
    end
    else File hợp lệ
    B->>B: "Lưu file tên UUID và xác định quyền sở hữu upload"
    B-->>F: "201 data(id, filePath, originalName, fileSize, mimeType)"
    F->>F: "Thu thập data.id vào attachmentIds"
    end
    end
    F->>B: "POST /api/v1/alerts"
    Note over F,B: "description, latitude, longitude, locationDescription, attachmentIds"
    B->>B: "Kiểm tra JWT, DTO, ownership ảnh và rate limit"
    alt Token hoặc dữ liệu không hợp lệ
    B-->>F: "401 error(UNAUTHORIZED) hoặc 400 error(VALIDATION_FAILED)"
    else Vượt giới hạn tần suất
    B-->>F: "429 error(RATE_LIMIT_EXCEEDED)"
    else Hợp lệ
    B->>D: "BEGIN"
    B->>D: "INSERT alerts NEW, source REPORTER, received_at"
    B->>D: "INSERT alert_attachments liên kết các ảnh đã xác thực"
    B->>D: "COMMIT"
    B-->>F: "201 data(alert)"
    B->>S: "emit('alert.created', payload) tới role:OPERATOR và role:COMMANDER"
    S-->>O: "alert.created"
    O->>B: "GET /api/v1/alerts"
    B-->>O: "200 data(alerts), meta"
    F-->>A: "Báo gửi thành công"
    end
    Note over B,D: "BR-13: priority Reporter chưa phân loại, rate limit là FR-ALERT-08"
    Note over F,B: "BR-10: tối đa 5 ảnh, mỗi ảnh không quá 5 MB, staging upload cần đặc tả"
```

## Diagram 2-3 — Xác nhận cảnh báo → Tạo Incident — OPERATOR

```mermaid
sequenceDiagram
    autonumber
    actor A as OPERATOR
    participant F as Frontend
    participant B as Backend
    participant D as PostgreSQL
    participant S as Socket.IO
    participant O as Frontend_SOC_khac
    participant R as Frontend_REPORTER
    A->>F: "Chọn loại, priority, tiêu đề và vị trí"
    F->>B: "POST /api/v1/alerts/:id/confirm"
    B->>B: "Kiểm tra JWT, role, DTO và đủ phân loại"
    alt Sai quyền hoặc thiếu phân loại
    B-->>F: "401 hoặc 403 error(FORBIDDEN_ROLE) hoặc 422 error(MISSING_CLASSIFICATION)"
    else Hợp lệ
    B->>D: "BEGIN"
    B->>D: "SELECT alerts FOR UPDATE"
    alt Alert không còn NEW
    B->>D: "ROLLBACK"
    B-->>F: "409 error(INVALID_TRANSITION)"
    else Alert NEW
    B->>D: "INSERT incidents CONFIRMED, mã INC-YYYYMMDD-NNNN, confirmed_at"
    B->>D: "UPDATE alerts CONFIRMED, incident_id, handled_at"
    B->>D: "Link hoặc copy ảnh sang incident_attachments"
    B->>D: "INSERT incident_logs"
    B->>D: "COMMIT"
    B-->>F: "200 data(alertId, incidentId, incidentCode, status)"
    B->>S: "emit('alert.resolved', payload) tới SOC và user:{reporterId}"
    B->>S: "emit('incident.created', payload) tới SOC"
    S-->>O: "alert.resolved và incident.created"
    O->>B: "GET /api/v1/incidents"
    B-->>O: "200 data(incidents), meta"
    S-->>R: "alert.resolved của báo cáo own"
    R->>B: "GET /api/v1/alerts/:id"
    B-->>R: "200 data(báo cáo own tối thiểu)"
    F-->>A: "Mở sự cố đã xác nhận"
    end
    end
    Note over B,S: "Không notification bắt buộc cho confirm trong bảng RT 5.3, tất cả emit sau COMMIT"
```

## Diagram 2-4a — Loại bỏ cảnh báo — OPERATOR

```mermaid
sequenceDiagram
    autonumber
    actor A as OPERATOR
    participant F as Frontend
    participant B as Backend
    participant D as PostgreSQL
    participant S as Socket.IO
    participant R as Frontend_REPORTER
    A->>F: "Nhập reason và chọn loại bỏ"
    F->>B: "POST /api/v1/alerts/:id/dismiss"
    B->>B: "Kiểm tra JWT và quyền, reason bắt buộc"
    alt Thiếu reason
    B-->>F: "422 error(REASON_REQUIRED)"
    else Sai xác thực hoặc quyền
    B-->>F: "401 hoặc 403 error(FORBIDDEN_ROLE)"
    else Hợp lệ
    B->>D: "BEGIN"
    B->>D: "SELECT alerts FOR UPDATE"
    alt Alert không phải NEW
    B->>D: "ROLLBACK"
    B-->>F: "409 error(INVALID_TRANSITION)"
    else Alert NEW
    B->>D: "UPDATE alerts DISMISSED, dismiss_reason, handled_at"
    B->>D: "COMMIT"
    B-->>F: "200 data(alert)"
    B->>D: "BEGIN"
    B->>D: "INSERT notifications REPORT_UPDATED cho Reporter nếu có"
    B->>D: "COMMIT"
    B->>S: "emit('alert.resolved', payload) tới SOC và user:{reporterId}"
    B->>S: "emit('notification.created', payload) tới user:{reporterId} nếu có"
    S-->>R: "Báo cáo own đã thay đổi"
    R->>B: "GET /api/v1/alerts/:id"
    B-->>R: "200 data(báo cáo own)"
    F-->>A: "Cảnh báo rời hàng đợi"
    end
    end
    Note over B,D: "Không INSERT incident_logs cho Alert bị dismiss khi chưa có Incident"
```

## Diagram 2-4b — Gộp cảnh báo vào Incident đã có — OPERATOR

```mermaid
sequenceDiagram
    autonumber
    actor A as OPERATOR
    participant F as Frontend
    participant B as Backend
    participant D as PostgreSQL
    participant S as Socket.IO
    participant R as Frontend_REPORTER
    A->>F: "Mở Alert trong hàng đợi và kiểm tra trùng"
    F->>B: "GET /api/v1/alerts/:id/check-duplicate"
    B->>B: "Kiểm tra JWT và quyền theo API contract"
    alt Sai xác thực hoặc quyền
    B-->>F: "401 error(UNAUTHORIZED) hoặc 403 error(FORBIDDEN_ROLE)"
    break Chưa được phép kiểm tra và gộp
    F-->>A: "Yêu cầu đăng nhập hoặc báo thiếu quyền"
    end
    else Được phép kiểm tra
    B->>D: "SELECT Alert và các Incident đang mở cùng loại trong 10 phút"
    D-->>B: "Alert và ứng viên trong bounding box"
    B->>B: "Haversine chính xác, giữ ứng viên cách không quá 100 m"
    B-->>F: "200 data(duplicateCandidates)"
    F-->>A: "Hiện gợi ý trùng, không tự gộp"
    end
    A->>F: "Chọn Incident đích và xác nhận gộp"
    F->>B: "POST /api/v1/alerts/:id/merge"
    Note over F,B: "targetIncidentId và reason nếu có, schema body merge cần chốt"
    B->>B: "Kiểm tra JWT, role và scope"
    alt Sai xác thực hoặc quyền
    B-->>F: "401 hoặc 403 error(FORBIDDEN_ROLE)"
    else Được phép
    B->>D: "BEGIN"
    B->>D: "Khóa Incident đích trước rồi khóa Alert"
    B->>B: "Kiểm tra Alert NEW và trạng thái Incident đích"
    alt Không tìm thấy hoặc trạng thái không hợp lệ
    B->>D: "ROLLBACK"
    B-->>F: "404 error(NOT_FOUND) hoặc 409 error(INVALID_TRANSITION)"
    else Alert NEW và Incident đích đang mở
    B->>D: "UPDATE alerts MERGED, incident_id, handled_at"
    B->>D: "INSERT incident_logs ALERT_MERGED trên Incident đích"
    B->>D: "COMMIT"
    B-->>F: "200 data(alert, incidentId)"
    B->>D: "BEGIN"
    B->>D: "INSERT notifications REPORT_UPDATED cho Reporter nếu có"
    B->>D: "COMMIT"
    B->>S: "emit('alert.resolved', payload) tới SOC và Reporter"
    B->>S: "emit('incident.updated', payload) tới SOC và người liên quan"
    B->>S: "emit('notification.created', payload) tới Reporter nếu có"
    S-->>R: "Báo cáo own đã gộp"
    R->>B: "GET /api/v1/alerts/:id"
    B-->>R: "200 data(báo cáo own)"
    F-->>A: "Cảnh báo rời hàng đợi, làm mới Incident đích"
    end
    end
    Note over B,D: "Incident đích: NEW, CONFIRMED, DISPATCHED hoặc IN_PROGRESS"
    Note over B,D: "FR-ALERT-07: 100 m và 10 phút là giả định hiện dùng, chưa có loại thì cần phân loại"
    Note over A,B: "Không tự gộp, khác thao tác gộp hai Incident"
```

## Diagram 2-5a — Điều phối: Xem gợi ý & Giao lệnh — OPERATOR/COMMANDER

```mermaid
sequenceDiagram
    autonumber
    actor A as OPERATOR hoặc COMMANDER
    participant F as Frontend
    participant B as Backend
    participant D as PostgreSQL
    participant S as Socket.IO
    participant R as Frontend_RESPONDER
    A->>F: "Mở bảng gợi ý"
    F->>B: "GET /api/v1/units/suggestions?incidentId=..."
    B->>D: "Đọc vị trí Incident, suggested_unit_types và Units AVAILABLE"
    B->>B: "Xếp thứ tự chuyên môn trước, Haversine sau"
    B-->>F: "200 data(suggestedUnits)"
    opt Chọn ngoài danh sách gợi ý
    F->>B: "GET /api/v1/units?status=AVAILABLE"
    B-->>F: "200 data(units), meta"
    end
    A->>F: "Chọn một hoặc nhiều Unit và nhập instruction"
    Note over B: "BR-15 — Smart suggestion only, no auto-dispatch"
    loop Mỗi Unit được chọn là một request độc lập
    F->>B: "POST /api/v1/dispatches"
    Note over F,B: "incidentId, unitId, instruction, không có API batch trong repo"
    B->>B: "Kiểm tra JWT và role OPERATOR hoặc COMMANDER"
    B->>D: "BEGIN"
    B->>D: "Khóa INCIDENT rồi UNIT và kiểm tra version"
    alt Incident ngoài CONFIRMED, DISPATCHED, IN_PROGRESS
    B->>D: "ROLLBACK"
    B-->>F: "409 error(INCIDENT_NOT_DISPATCHABLE)"
    else Unit không AVAILABLE hoặc version cũ
    B->>D: "ROLLBACK"
    B-->>F: "409 error(UNIT_NOT_AVAILABLE hoặc CONCURRENT_MODIFICATION)"
    else Hợp lệ
    B->>D: "INSERT dispatches ASSIGNED, assigned_at"
    B->>D: "UPDATE units BUSY"
    B->>D: "deriveIncidentStatus, first_dispatched_at và INSERT incident_logs"
    B->>D: "COMMIT"
    B-->>F: "201 data(dispatch)"
    B->>D: "BEGIN"
    B->>D: "INSERT notifications DISPATCH_ASSIGNED cho thành viên Unit"
    B->>D: "COMMIT"
    B->>S: "emit('dispatch.assigned', payload) tới unit:{unitId}"
    B->>S: "emit('dispatch.updated', payload) tới SOC và Unit"
    B->>S: "emit('incident.updated', payload) nếu trạng thái đổi"
    B->>S: "emit('unit.updated', payload) tới SOC"
    B->>S: "emit('notification.created', payload) tới các user nhận lệnh"
    S-->>R: "Có lệnh mới thuộc Unit"
    R->>B: "GET /api/v1/dispatches/my-tasks"
    B-->>R: "200 data(dispatches), meta"
    end
    end
```

## Diagram 2-5b — Responder nhận & Chấp nhận / Từ chối lệnh

```mermaid
sequenceDiagram
    autonumber
    actor A as RESPONDER
    participant F as Frontend
    participant B as Backend
    participant D as PostgreSQL
    participant S as Socket.IO
    participant O as Frontend_SOC
    Note over B,S: "Tiền điều kiện: lệnh và notification đã COMMIT ở Diagram 2-5a"
    S-->>F: "dispatch.assigned tới đúng Unit"
    F->>B: "GET /api/v1/dispatches/my-tasks"
    B-->>F: "200 data(dispatches), meta"
    A->>F: "Chọn chấp nhận hoặc từ chối"
    alt Chấp nhận
    F->>B: "POST /api/v1/dispatches/:id/accept"
    else Từ chối
    F->>B: "POST /api/v1/dispatches/:id/decline"
    Note over F,B: "Body có reason bắt buộc khi từ chối"
    end
    B->>B: "Kiểm tra JWT, role RESPONDER và unitId scope"
    alt Sai xác thực hoặc scope
    B-->>F: "401 hoặc 403 error(FORBIDDEN_SCOPE)"
    else Thiếu reason khi decline
    B-->>F: "422 error(REASON_REQUIRED)"
    else Hợp lệ
    B->>D: "BEGIN"
    B->>D: "Khóa INCIDENT, DISPATCH, UNIT theo đúng thứ tự"
    alt Dispatch không ASSIGNED hoặc version cũ
    B->>D: "ROLLBACK"
    B-->>F: "409 error(INVALID_TRANSITION hoặc CONCURRENT_MODIFICATION)"
    else Chấp nhận
    B->>D: "UPDATE dispatches ACCEPTED, accepted_at và INSERT incident_logs"
    B->>D: "COMMIT"
    B-->>F: "200 data(dispatch)"
    B->>S: "emit('dispatch.updated', payload) tới SOC và Unit"
    else Từ chối hợp lệ
    B->>D: "UPDATE dispatches DECLINED, decline_reason, declined_at"
    B->>D: "Giải phóng Unit nếu hết active, derive Incident và ghi log"
    B->>D: "COMMIT"
    B-->>F: "200 data(dispatch)"
    B->>D: "BEGIN"
    B->>D: "INSERT notifications DISPATCH_DECLINED cho OPERATOR"
    B->>D: "COMMIT"
    B->>S: "emit('dispatch.updated', payload) tới SOC và Unit"
    B->>S: "emit('unit.updated', payload) và incident.updated nếu đổi"
    B->>S: "emit('notification.created', payload) tới OPERATOR"
    S-->>O: "Có lệnh bị từ chối"
    O->>B: "GET /api/v1/dispatches/:id"
    B-->>O: "200 data(dispatch và lý do được phép xem)"
    end
    end
    Note over B: "BR-08 — Không tự giao lại, reason chi tiết không đưa vào dispatch.updated"
```

## Diagram 2-5c — Cập nhật lộ trình hiện trường — RESPONDER

```mermaid
sequenceDiagram
    autonumber
    actor A as RESPONDER
    participant F as Frontend
    participant B as Backend
    participant D as PostgreSQL
    participant S as Socket.IO
    participant O as Frontend_SOC
    A->>F: "Chọn trạng thái tiếp theo, ghi chú và ảnh nếu API hỗ trợ"
    opt Chuyển sang DONE theo schema hiện có
    loop Mỗi ảnh trong 0 đến 5 ảnh của lần cập nhật
    F->>B: "POST /api/v1/uploads"
    B->>B: "JWT, MIME, magic bytes và dung lượng không quá 5 MB"
    alt File hoặc xác thực không hợp lệ
    B-->>F: "400 error(VALIDATION_FAILED) hoặc 401 error(UNAUTHORIZED)"
    break Dừng cập nhật nếu upload lỗi
    F-->>A: "Sửa lỗi upload"
    end
    else Hợp lệ
    B-->>F: "201 data(id, filePath, originalName, fileSize, mimeType)"
    F->>F: "Thu thập data.id vào attachmentIds"
    end
    end
    end
    alt ACCEPTED sang EN_ROUTE
    F->>B: "POST /api/v1/dispatches/:id/en-route"
    else EN_ROUTE sang ON_SCENE
    F->>B: "POST /api/v1/dispatches/:id/on-scene"
    else ON_SCENE sang DONE
    F->>B: "POST /api/v1/dispatches/:id/done"
    Note over F,B: "done có resultNote và attachmentIds theo API contract"
    end
    B->>B: "JWT, RESPONDER unit scope và DTO"
    alt Sai xác thực hoặc scope
    B-->>F: "401 hoặc 403 error(FORBIDDEN_SCOPE)"
    else Được phép
    B->>D: "BEGIN"
    B->>D: "Khóa INCIDENT, DISPATCH, UNIT và kiểm tra version"
    alt Nhảy bước hoặc version cũ
    B->>D: "ROLLBACK"
    B-->>F: "409 error(INVALID_TRANSITION hoặc CONCURRENT_MODIFICATION)"
    else Chuyển hợp lệ
    B->>D: "UPDATE dispatches và timestamp, gắn ảnh khi DONE"
    opt DONE và Unit không còn active Dispatch
    B->>D: "UPDATE units AVAILABLE"
    end
    B->>D: "Đọc toàn bộ dispatches của Incident"
    B->>B: "deriveIncidentStatus theo quy tắc trong ghi chú"
    B->>D: "UPDATE incidents nếu đổi, ghi mốc first/resolved và incident_logs"
    B->>D: "COMMIT"
    B-->>F: "200 data(dispatch)"
    opt Incident vừa chuyển RESOLVED
    B->>D: "BEGIN"
    B->>D: "INSERT notifications INCIDENT_RESOLVED cho OPERATOR"
    B->>D: "COMMIT"
    end
    B->>S: "emit('dispatch.updated', payload) tới SOC và Unit"
    opt Trạng thái Incident hoặc Unit thay đổi
    B->>S: "emit('incident.updated', payload) và unit.updated đúng rooms"
    end
    opt Đã lưu notification
    B->>S: "emit('notification.created', payload) tới OPERATOR"
    end
    S-->>O: "Tiến độ đã thay đổi"
    O->>B: "GET /api/v1/incidents/:id"
    B-->>O: "200 data(incident với allowedActions)"
    end
    end
    Note over B,D: "active là ASSIGNED, ACCEPTED, EN_ROUTE, ON_SCENE"
    Note over B: "Hết active và có DONE => RESOLVED, hết active và không DONE => CONFIRMED"
    Note over B: "Còn active và có ON_SCENE hoặc DONE => IN_PROGRESS, còn lại DISPATCHED"
    Note over F,B: "Ghi chú và ảnh ở en-route/on-scene cần bổ sung schema, không tự đặt PATCH /status"
```

## Diagram 2-6 — Thu hồi lệnh điều phối — OPERATOR/COMMANDER

```mermaid
sequenceDiagram
    autonumber
    actor A as OPERATOR hoặc COMMANDER
    participant F as Frontend
    participant B as Backend
    participant D as PostgreSQL
    participant S as Socket.IO
    participant R as Frontend_RESPONDER
    A->>F: "Nhập lý do thu hồi"
    F->>B: "POST /api/v1/dispatches/:id/cancel"
    B->>B: "JWT, role và reason bắt buộc"
    alt Sai quyền hoặc thiếu reason
    B-->>F: "401 hoặc 403 error(FORBIDDEN_ROLE) hoặc 422 error(REASON_REQUIRED)"
    else Được phép
    B->>D: "BEGIN"
    B->>D: "Khóa INCIDENT, DISPATCH, UNIT và kiểm tra version"
    alt Dispatch không active hoặc version cũ
    B->>D: "ROLLBACK"
    B-->>F: "409 error(INVALID_TRANSITION hoặc CONCURRENT_MODIFICATION)"
    else Dispatch active
    B->>D: "UPDATE dispatches CANCELLED, cancel_reason, cancelled_at"
    B->>D: "UPDATE Unit AVAILABLE nếu không còn lệnh active"
    B->>B: "deriveIncidentStatus trên toàn bộ lệnh"
    B->>D: "UPDATE Incident nếu đổi và INSERT incident_logs"
    B->>D: "COMMIT"
    B-->>F: "200 data(dispatch)"
    B->>D: "BEGIN"
    B->>D: "INSERT notifications DISPATCH_CANCELLED cho thành viên Unit"
    B->>D: "COMMIT"
    B->>S: "emit('dispatch.updated', payload CANCELLED) tới SOC và Unit"
    B->>S: "emit('unit.updated', payload) và incident.updated nếu đổi"
    B->>S: "emit('notification.created', payload) tới người nhận"
    S-->>R: "Lệnh đã bị thu hồi"
    R->>B: "GET /api/v1/dispatches/my-tasks"
    B-->>R: "200 data(dispatches), meta"
    end
    end
    Note over B,D: "Active gồm ASSIGNED, ACCEPTED, EN_ROUTE và ON_SCENE"
```

## Diagram 2-7 — Mở lại sự cố — COMMANDER only

```mermaid
sequenceDiagram
    autonumber
    actor A as COMMANDER
    participant F as Frontend
    participant B as Backend
    participant D as PostgreSQL
    participant S as Socket.IO
    participant O as Frontend_SOC_khac
    A->>F: "Nhập reason và chọn REOPEN"
    F->>B: "POST /api/v1/incidents/:id/reopen"
    B->>B: "JWT, COMMANDER only, reason bắt buộc"
    alt Vai trò khác COMMANDER
    B-->>F: "403 error(FORBIDDEN_ROLE)"
    else Thiếu reason
    B-->>F: "422 error(REASON_REQUIRED)"
    else Được phép
    B->>D: "BEGIN"
    B->>D: "SELECT incidents FOR UPDATE và kiểm tra version"
    alt Không RESOLVED/CLOSED hoặc version cũ
    B->>D: "ROLLBACK"
    B-->>F: "409 error(INVALID_TRANSITION hoặc CONCURRENT_MODIFICATION)"
    else Có thể mở lại
    B->>D: "UPDATE incidents CONFIRMED, resolved_at NULL, closed_at NULL"
    B->>D: "INSERT incident_logs REOPENED với reason và created_at"
    B->>D: "COMMIT"
    B-->>F: "200 data(incident với allowedActions)"
    B->>S: "emit('incident.updated', payload) tới SOC và Reporter liên quan"
    S-->>O: "incident.updated"
    O->>B: "GET /api/v1/incidents/:id"
    B-->>O: "200 data(incident CONFIRMED)"
    F-->>A: "Mở lại thành công"
    end
    end
    Note over B: "BR-02 — Lý do bắt buộc, chỉ COMMANDER được reopen"
    Note over B,D: "Không có cột reopenReason/reopenedAt, lưu trong incident_logs"
    Note over B,D: "Giữ Dispatch cũ, không derive ngay và không reset SLA"
```

## Diagram 2-8a — Nhận thông báo realtime

```mermaid
sequenceDiagram
    autonumber
    actor A as Actor
    participant F as Frontend
    participant B as Backend
    participant D as PostgreSQL
    participant S as Socket.IO
    Note over A,F: "Áp dụng cho 5 vai trò, chỉ thông báo của user hiện tại"
    Note over B,D: "Tiền điều kiện: một giao dịch nghiệp vụ đã COMMIT"
    B->>D: "BEGIN"
    B->>D: "INSERT notifications với user_id, type, title, body, link"
    alt Không lưu được notification
    B->>D: "ROLLBACK"
    Note over B,S: "Chưa emit, ghi nhận lỗi để thử lại, nghiệp vụ trước đó vẫn đã commit"
    else Lưu thành công
    B->>D: "COMMIT"
    B->>S: "emit('notification.created', payload) tới user:{id}"
    alt User online và JWT hợp lệ
    S-->>F: "notification.created"
    F->>F: "Dedupe eventId, hiển thị toast và invalidate dữ liệu"
    F-->>A: "Hiển thị thông báo"
    else User offline hoặc mất kết nối
    Note over D,F: "Thông báo vẫn tồn tại trong PostgreSQL"
    end
    end
    A->>F: "Mở danh sách hoặc kết nối lại"
    F->>B: "GET /api/v1/notifications?page=1&limit=20"
    B->>B: "JWT và scope user_id hiện tại"
    alt Chưa xác thực
    B-->>F: "401 error(UNAUTHORIZED)"
    else Hợp lệ
    B->>D: "SELECT notifications WHERE user_id=currentUser phân trang"
    B-->>F: "200 data(notifications), meta"
    F->>B: "GET /api/v1/notifications/unread-count"
    B->>D: "COUNT WHERE user_id=currentUser AND is_read=false"
    B-->>F: "200 data(unreadCount)"
    F-->>A: "Cập nhật danh sách và badge"
    end
    Note over B,S: "Payload tối thiểu theo contract, không chứa phone Reporter"
```

## Diagram 2-8b — Đánh dấu thông báo đã đọc

```mermaid
sequenceDiagram
    autonumber
    actor A as Actor
    participant F as Frontend
    participant B as Backend
    participant D as PostgreSQL
    A->>F: "Chọn một thông báo hoặc đánh dấu tất cả"
    alt Một thông báo
    F->>B: "PATCH /api/v1/notifications/:id/read"
    else Tất cả thông báo
    F->>B: "POST /api/v1/notifications/mark-all-read"
    end
    B->>B: "Kiểm tra JWT và xác định currentUser"
    alt Chưa xác thực
    B-->>F: "401 error(UNAUTHORIZED)"
    else Được xác thực
    B->>D: "BEGIN"
    alt Một thông báo
    B->>D: "SELECT notification WHERE id=:id AND user_id=currentUser FOR UPDATE"
    alt Không tồn tại hoặc không thuộc user
    B->>D: "ROLLBACK"
    B-->>F: "404 error(NOT_FOUND)"
    else Thuộc user
    B->>D: "UPDATE notifications SET is_read=true WHERE id AND user_id=currentUser"
    B->>D: "COMMIT"
    B-->>F: "200 data(notification)"
    end
    else Tất cả thông báo
    B->>D: "UPDATE notifications SET is_read=true WHERE user_id=currentUser"
    B->>D: "COMMIT"
    B-->>F: "200 data(kết quả đánh dấu)"
    end
    F->>B: "GET /api/v1/notifications/unread-count"
    B->>D: "COUNT notifications chưa đọc của currentUser"
    B-->>F: "200 data(unreadCount)"
    F-->>A: "Cập nhật trạng thái đọc và badge"
    end
    Note over B,D: "Dùng is_read theo ERD, thao tác đọc lại là idempotent, không cần emit sự kiện mới"
```

## Diagram 2-9 — Làm mới phiên, kết nối lại và đăng xuất

```mermaid
sequenceDiagram
    autonumber
    actor A as Actor
    participant F as Frontend
    participant B as Backend
    participant D as PostgreSQL
    participant S as Socket.IO
    Note over A,S: "Áp dụng 5 vai trò, FR-AUTH-02, FR-RT-02/03/04"
    opt Access token hết hạn khi tải danh sách thông báo
    F->>B: "GET /api/v1/notifications với access token cũ"
    B-->>F: "401 error(UNAUTHORIZED)"
    F->>B: "POST /api/v1/auth/refresh"
    Note over F,B: "Body refreshToken, không yêu cầu access token còn hạn"
    B->>B: "Kiểm tra DTO và tính SHA-256 của refreshToken"
    B->>D: "BEGIN"
    B->>D: "SELECT refresh_tokens theo token_hash FOR UPDATE và đọc users"
    alt Token sai, hết hạn, đã thu hồi hoặc tài khoản bị khóa
    B->>D: "ROLLBACK"
    B-->>F: "401 error(UNAUTHORIZED)"
    F->>S: "disconnect"
    F->>F: "Xóa token và cache của phiên"
    F-->>A: "Yêu cầu đăng nhập lại"
    break Không tiếp tục bằng phiên không hợp lệ
    Note over F,B: "Không retry refresh vô hạn"
    end
    else Refresh token hợp lệ
    B->>B: "Sinh access JWT 15m và refresh token mới 7d"
    B->>D: "UPDATE token cũ is_revoked=true, INSERT token_hash mới"
    B->>D: "COMMIT"
    B-->>F: "200 data(accessToken, refreshToken, expiresIn)"
    F->>F: "Thay cặp token, cập nhật socket.auth.token"
    F->>B: "GET /api/v1/notifications bằng access token mới"
    B->>D: "SELECT notifications WHERE user_id=currentUser, phân trang"
    B-->>F: "200 data(notifications), meta"
    F->>S: "disconnect, chuẩn bị reconnect với auth.token mới"
    end
    end
    opt Có kết nối lại sau mất mạng hoặc sau refresh
    F->>S: "Handshake bằng access token hiện tại"
    S->>S: "Verify JWT, tài khoản active và scope phòng hiện tại"
    alt Handshake không hợp lệ
    S-->>F: "connect_error UNAUTHORIZED"
    F-->>A: "Hiển thị mất kết nối, refresh tối đa một lần rồi đăng nhập lại nếu thất bại"
    else Hợp lệ
    S->>S: "Join user:{id}, role:{ROLE}, unit:{unitId} nếu RESPONDER"
    S-->>F: "connect"
    F->>F: "invalidateQueries cho các truy vấn đang hoạt động"
    F->>B: "GET /api/v1/notifications?page=1&limit=20"
    B->>B: "JWT và scope user hiện tại"
    B->>D: "SELECT notifications của user hiện tại"
    B-->>F: "200 data(notifications), meta"
    F-->>A: "Dữ liệu đồng bộ và badge đã kết nối"
    end
    end
    opt Người dùng chủ động đăng xuất với access token hợp lệ
    A->>F: "Chọn Đăng xuất"
    F->>B: "POST /api/v1/auth/logout"
    Note over F,B: "JWT bắt buộc, cách định danh refresh token hiện tại chưa có schema chi tiết"
    B->>B: "JwtAuthGuard và scope phiên hiện tại"
    alt Chưa xác thực
    B-->>F: "401 error(UNAUTHORIZED)"
    else Được xác thực
    B->>D: "BEGIN"
    B->>D: "UPDATE refresh_tokens của phiên hiện tại SET is_revoked=true"
    B->>D: "COMMIT"
    B-->>F: "200 data(kết quả đăng xuất)"
    end
    F->>S: "disconnect"
    F->>F: "Xóa token và cache phiên, chuyển trang đăng nhập"
    F-->>A: "Kết thúc phiên trên thiết bị"
    end
    Note over B,D: "ERD 3.2: chỉ lưu SHA-256 token_hash, rotation thu hồi bản cũ và tạo bản mới"
    Note over F,S: "REST là chân lý, server không replay socket cũ, reconnect làm mới đúng role/scope"
```

## Diagram 2-10 — Nguồn tự động gửi cảnh báo

```mermaid
sequenceDiagram
    autonumber
    actor A as Nguồn tự động
    participant C as HTTP_Client_nguon
    participant F as Frontend_SOC
    participant B as Backend
    participant D as PostgreSQL
    participant S as Socket.IO
    Note over A,C: "Sensor, Camera hoặc Script là nguồn tích hợp, không phải vai trò người dùng"
    A->>C: "Phát hiện tín hiệu và tạo bản tin"
    C->>B: "POST /api/v1/alerts/automated"
    Note over C,B: "Header x-api-key, body incidentTypeCode, priority, description, latitude, longitude"
    B->>B: "ApiKeyGuard so sánh với ALERT_API_KEY trong cấu hình"
    alt Thiếu hoặc sai API key
    B-->>C: "401 error(UNAUTHORIZED)"
    C-->>A: "Ghi nhận lỗi xác thực nguồn"
    else API key hợp lệ
    B->>B: "Validate DTO, tra incidentTypeCode và áp dụng rate limit kỹ thuật nếu được cấu hình"
    alt Dữ liệu không hợp lệ
    B-->>C: "400 error(VALIDATION_FAILED)"
    else Vượt rate limit kỹ thuật nếu có
    B-->>C: "429 error(RATE_LIMIT_EXCEEDED)"
    else Bản tin hợp lệ
    B->>D: "BEGIN"
    B->>D: "INSERT alerts NEW, source AUTOMATED, received_at và phân loại đề xuất"
    B->>D: "COMMIT"
    B-->>C: "201 data(alert)"
    C-->>A: "Xác nhận đã tiếp nhận cảnh báo"
    opt Priority đề xuất là HIGH hoặc CRITICAL
    B->>D: "BEGIN"
    B->>D: "INSERT notifications ALERT_HIGH_PRIORITY cho mọi OPERATOR"
    B->>D: "COMMIT"
    end
    B->>S: "emit('alert.created', payload) tới role:OPERATOR và role:COMMANDER"
    opt Đã lưu notification cho OPERATOR
    B->>S: "emit('notification.created', payload) tới user:{operatorId}"
    end
    S-->>F: "alert.created và notification.created đúng người nhận"
    F->>F: "Dedupe eventId, debounce 300 ms và invalidate cache liên quan"
    F->>B: "GET /api/v1/alerts?status=NEW&page=1&limit=20"
    B->>B: "JWT và role OPERATOR hoặc COMMANDER của người xem"
    B->>D: "SELECT alerts NEW theo bộ lọc"
    B-->>F: "200 data(alerts), meta"
    Note over F: "Toast cảnh báo, âm báo HIGH/CRITICAL thuộc FR-RT-05 mức Could"
    end
    end
    Note over B,D: "FR-ALERT-03/04, BR-14: nguồn AUTOMATED, vẫn NEW chờ OPERATOR xác nhận"
    Note over B: "FR-ALERT-08 chỉ áp dụng REPORTER, rate limit nguồn tự động cần chốt chính sách riêng"
    Note over B,S: "Không tạo Incident hoặc Dispatch tự động, giữ BR-15 và quy tắc R6"
```

## Diagram 2-11 — Hủy sự cố và thu hồi các lệnh hoạt động

```mermaid
sequenceDiagram
    autonumber
    actor A as OPERATOR hoặc COMMANDER
    participant F as Frontend
    participant B as Backend
    participant D as PostgreSQL
    participant S as Socket.IO
    participant R as Frontend_RESPONDER
    participant P as Frontend_REPORTER
    A->>F: "Nhập lý do và chọn Hủy sự cố"
    F->>B: "POST /api/v1/incidents/:id/cancel"
    Note over F,B: "Body reason bắt buộc"
    B->>B: "JWT, RolesGuard và DTO"
    alt Sai xác thực hoặc vai trò
    B-->>F: "401 error(UNAUTHORIZED) hoặc 403 error(FORBIDDEN_ROLE)"
    else Thiếu lý do
    B-->>F: "422 error(REASON_REQUIRED)"
    else Được phép
    B->>D: "BEGIN"
    B->>D: "SELECT Incident FOR UPDATE, kiểm tra version và trạng thái"
    alt Không tìm thấy, đã RESOLVED/CLOSED/CANCELLED hoặc version cũ
    B->>D: "ROLLBACK"
    B-->>F: "404 error(NOT_FOUND) hoặc 409 error(INVALID_TRANSITION hoặc CONCURRENT_MODIFICATION)"
    else Incident NEW, CONFIRMED, DISPATCHED hoặc IN_PROGRESS
    B->>D: "Khóa các Dispatch active theo ID, sau đó các Unit theo ID"
    D-->>B: "Dispatch, Unit và danh sách người nhận trước khi cascade"
    B->>D: "UPDATE incidents CANCELLED, cancel_reason, cancelled_at"
    loop Mỗi Dispatch ASSIGNED, ACCEPTED, EN_ROUTE hoặc ON_SCENE
    B->>D: "UPDATE dispatches CANCELLED, cancelled_at và lý do sự cố bị hủy"
    B->>D: "INSERT incident_logs cho chuyển trạng thái Dispatch"
    end
    B->>D: "UPDATE Units AVAILABLE khi không còn lệnh active"
    B->>D: "INSERT incident_logs hủy Incident và các thay đổi liên động"
    B->>D: "COMMIT"
    B-->>F: "200 data(incident CANCELLED với allowedActions)"
    F-->>A: "Hiển thị sự cố đã hủy và trạng thái lực lượng mới"
    opt Có thành viên Unit cần thông báo thu hồi
    B->>D: "BEGIN"
    B->>D: "INSERT notifications DISPATCH_CANCELLED cho thành viên các Unit liên quan"
    B->>D: "COMMIT"
    end
    B->>S: "emit('incident.updated', payload) tới SOC và các Reporter liên quan"
    loop Mỗi Dispatch vừa bị thu hồi
    B->>S: "emit('dispatch.updated', payload CANCELLED) tới SOC và unit:{unitId}"
    end
    loop Mỗi Unit vừa đổi trạng thái
    B->>S: "emit('unit.updated', payload) tới SOC"
    end
    opt Đã lưu notification
    B->>S: "emit('notification.created', payload) tới user:{responderId}"
    end
    opt Có Unit nhận lệnh vừa bị thu hồi
    S-->>R: "dispatch.updated của Unit và notification.created"
    R->>B: "GET /api/v1/dispatches/my-tasks"
    B->>B: "JWT, role RESPONDER và unitId scope"
    B->>D: "SELECT dispatches thuộc Unit của RESPONDER"
    B-->>R: "200 data(dispatches), meta"
    end
    opt Có Reporter liên quan
    S-->>P: "incident.updated của báo cáo own"
    P->>B: "GET /api/v1/incidents/:id"
    B->>B: "JWT, REPORTER own scope và lọc dữ liệu nhạy cảm"
    B->>D: "SELECT Incident của báo cáo own"
    B-->>P: "200 data(incident own tối thiểu, status CANCELLED)"
    end
    end
    end
    Note over B,D: "TR-IN-08, BR-02/03/07: khóa INCIDENT rồi DISPATCH rồi UNIT, không xóa cứng"
    Note over B: "Không derive đè CANCELLED, giữ Dispatch DONE/DECLINED/CANCELLED và lịch sử cũ"
    Note over B,S: "Danh sách người nhận lấy trong transaction, payload socket không chứa lý do chi tiết hay phone"
```

## Diagram 2-12 — Đóng sự cố và thông báo người báo cáo

```mermaid
sequenceDiagram
    autonumber
    actor A as OPERATOR hoặc COMMANDER
    participant F as Frontend
    participant B as Backend
    participant D as PostgreSQL
    participant S as Socket.IO
    participant O as Frontend_SOC_khac
    participant R as Frontend_REPORTER
    Note over A,B: "Tiền điều kiện: Incident RESOLVED sau deriveIncidentStatus, UI dựa vào allowedActions"
    A->>F: "Nhập kết quả xử lý và chọn Đóng sự cố"
    F->>B: "POST /api/v1/incidents/:id/close"
    Note over F,B: "Body resolutionNote bắt buộc"
    B->>B: "JWT, RolesGuard và DTO"
    alt Sai xác thực hoặc vai trò
    B-->>F: "401 error(UNAUTHORIZED) hoặc 403 error(FORBIDDEN_ROLE)"
    else Thiếu kết quả xử lý
    B-->>F: "422 error(RESOLUTION_REQUIRED)"
    else Được phép
    B->>D: "BEGIN"
    B->>D: "SELECT incidents FOR UPDATE, kiểm tra version và trạng thái"
    alt Không tìm thấy, không RESOLVED hoặc version cũ
    B->>D: "ROLLBACK"
    B-->>F: "404 error(NOT_FOUND) hoặc 409 error(INVALID_TRANSITION hoặc CONCURRENT_MODIFICATION)"
    else Incident RESOLVED
    B->>D: "UPDATE incidents CLOSED, resolution_note, closed_at"
    B->>D: "INSERT incident_logs STATUS_CHANGED từ RESOLVED sang CLOSED"
    B->>D: "Đọc các Reporter liên quan từ báo cáo gắn với Incident"
    D-->>B: "Danh sách reporterIds nếu có"
    B->>D: "COMMIT"
    B-->>F: "200 data(incident CLOSED với allowedActions)"
    F-->>A: "Hiển thị sự cố đã đóng"
    opt Có Reporter liên quan
    B->>D: "BEGIN"
    B->>D: "INSERT notifications REPORT_UPDATED cho các Reporter liên quan"
    B->>D: "COMMIT"
    end
    B->>S: "emit('incident.updated', payload) tới SOC và user:{reporterId} nếu có"
    opt Đã lưu notification
    B->>S: "emit('notification.created', payload) tới user:{reporterId}"
    end
    S-->>O: "incident.updated"
    O->>B: "GET /api/v1/incidents/:id"
    B->>D: "SELECT Incident theo quyền xem"
    B-->>O: "200 data(incident CLOSED với allowedActions)"
    opt Có Reporter liên quan
    S-->>R: "incident.updated và notification.created của báo cáo own"
    R->>B: "GET /api/v1/incidents/:id"
    B->>B: "JWT, REPORTER own scope, BR-09 và dữ liệu tối thiểu"
    B->>D: "SELECT Incident liên quan báo cáo own"
    B-->>R: "200 data(incident own tối thiểu, status CLOSED)"
    end
    end
    end
    Note over B,D: "TR-IN-07, FR-INC-04, FR-LOG-01, FR-NOTI-01: log bất biến, notification lưu trước emit"
    Note over A,B: "Mở lại từ RESOLVED hoặc CLOSED là Diagram 2-7, chỉ COMMANDER và bắt buộc reason"
```

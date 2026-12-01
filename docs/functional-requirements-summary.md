# SafeOps Summary table of functions

## Nhóm 1 — Xác thực & Phiên làm việc

| STT | Nhóm chức năng | Mã FR | Chức năng | Actor | Mô tả ngắn | Yêu cầu / BR |
|---:|---|---|---|---|---|---|
| 1 | 1 | FR-AUTH-04 | Đăng ký | REPORTER | Khách chưa đăng nhập tạo tài khoản mặc định REPORTER — UC01. | FR-AUTH-04 |
| 2 | 1 | FR-AUTH-01, FR-AUTH-02 | Đăng nhập | Tất cả vai trò | JWT access 15 phút; refresh 7 ngày, lưu hash SHA-256 — UC02. | FR-AUTH-01, FR-AUTH-02 |
| 3 | 1 | FR-AUTH-02 | Làm mới phiên | Tất cả vai trò | Rotation: thu hồi refresh cũ, cấp cặp token mới — UC02. | FR-AUTH-02 |
| 4 | 1 | FR-AUTH-02 | Đăng xuất | Tất cả vai trò | Thu hồi refresh token của phiên, ngắt socket phía client — UC03. | FR-AUTH-02 |
| 5 | 1 | FR-AUTH-02 | Xem tài khoản hiện tại | Tất cả vai trò | GET /api/v1/auth/me; không trả passwordHash — UC02. | FR-AUTH-02, BR-09 |
| 6 | 1 | FR-RT-02, FR-AUTH-05 | Kết nối Socket.IO | Tất cả vai trò | JWT handshake; vào user/role room và unit room nếu RESPONDER — UC02. | FR-RT-02, FR-AUTH-05, BR-09 |

## Nhóm 2 — Thông báo cá nhân

| STT | Nhóm chức năng | Mã FR | Chức năng | Actor | Mô tả ngắn | Yêu cầu / BR |
|---:|---|---|---|---|---|---|
| 7 | 2 | FR-NOTI-02, FR-NOTI-03 | Xem thông báo | Tất cả vai trò | Danh sách cá nhân phân trang; offline vẫn xem lại được — UC04. | FR-NOTI-02, FR-NOTI-03 |
| 8 | 2 | FR-NOTI-02 | Xem số chưa đọc | Tất cả vai trò | GET /api/v1/notifications/unread-count — UC04. | FR-NOTI-02 |
| 9 | 2 | FR-NOTI-02 | Đánh dấu một thông báo | Tất cả vai trò | PATCH /api/v1/notifications/:id/read; kiểm tra sở hữu — UC05. | FR-NOTI-02 |
| 10 | 2 | FR-NOTI-02 | Đánh dấu tất cả đã đọc | Tất cả vai trò | POST /api/v1/notifications/mark-all-read; chỉ dữ liệu của mình — UC05. | FR-NOTI-02 |
| 11 | 2 | FR-NOTI-01, FR-RT-01 | Nhận thông báo realtime | Tất cả vai trò | Lưu notifications thành công rồi emit notification.created vào user:{id}; FE gọi REST — UC04. | FR-NOTI-01, FR-RT-01, BR-09 |

## Nhóm 3 — Cảnh báo (Alert)

| STT | Nhóm chức năng | Mã FR | Chức năng | Actor | Mô tả ngắn | Yêu cầu / BR |
|---:|---|---|---|---|---|---|
| 12 | 3 | FR-ALERT-01, FR-ALERT-04 | Gửi báo cáo | REPORTER | Mô tả, vị trí, loại tùy chọn, tối đa 5 ảnh; nguồn REPORTER, NEW — UC10, UC10A, UC10B; ảnh tùy chọn. | FR-ALERT-01, FR-ALERT-04, BR-10, BR-13 |
| 13 | 3 | FR-ALERT-02, FR-ALERT-04 | Nhập cảnh báo thủ công | OPERATOR | Ghi nhận cuộc gọi, người nhập và thời điểm tiếp nhận — UC11. | FR-ALERT-02, FR-ALERT-04 |
| 14 | 3 | FR-ALERT-03, FR-ALERT-04 | Gửi cảnh báo tự động | Nguồn tự động | Sensor/Camera/Script gọi webhook x-api-key; loại/priority chỉ đề xuất — UC12. | FR-ALERT-03, FR-ALERT-04, BR-14 |
| 15 | 3 | FR-ALERT-05 | Xem hàng đợi NEW | OPERATOR, COMMANDER | Ưu tiên rồi thời gian nhận; hiển thị thời gian chờ — UC13. | FR-ALERT-05 |
| 16 | 3 | FR-ALERT-07 | Kiểm tra cảnh báo trùng | OPERATOR, COMMANDER | Cùng loại, cách ≤100 m, lệch thời gian ≤10 phút; chỉ gợi ý — UC14. | FR-ALERT-07, BR-11 |
| 17 | 3 | FR-ALERT-06 | Xác nhận cảnh báo | OPERATOR | Alert NEW → CONFIRMED, tạo Incident CONFIRMED trong cùng transaction — UC15. | FR-ALERT-06, BR-01, BR-04, BR-14 |
| 18 | 3 | FR-ALERT-06 | Loại bỏ cảnh báo | OPERATOR | Alert NEW → DISMISSED; bắt buộc reason và handledAt — UC16. | FR-ALERT-06, BR-02 |
| 19 | 3 | FR-ALERT-06, FR-ALERT-07 | Gộp cảnh báo | OPERATOR | Alert NEW → MERGED, liên kết Incident đang mở; không tự gộp — UC17. | FR-ALERT-06, FR-ALERT-07, BR-04 |
| 20 | 3 | FR-ALERT-08 | Giới hạn tần suất gửi | REPORTER | Backend chống spam REPORTER theo FR-ALERT-08; vượt hạn trả 429. Rate limit nguồn tự động là chính sách kỹ thuật cần chốt riêng. | FR-ALERT-08 |

## Nhóm 4 — Sự cố (Incident)

| STT | Nhóm chức năng | Mã FR | Chức năng | Actor | Mô tả ngắn | Yêu cầu / BR |
|---:|---|---|---|---|---|---|
| 21 | 4 | FR-INC-01, FR-INC-02 | Tạo sự cố trực tiếp | OPERATOR, COMMANDER | Tạo hồ sơ NEW với mã INC duy nhất — UC21. | FR-INC-01, FR-INC-02, BR-01 |
| 22 | 4 | FR-INC-04 | Xác nhận sự cố NEW | OPERATOR, COMMANDER | Đủ loại, priority và vị trí rồi NEW → CONFIRMED — UC21. | FR-INC-04, BR-04 |
| 23 | 4 | FR-INC-06 | Xem danh sách sự cố | OPERATOR, COMMANDER; REPORTER own; RESPONDER được giao; ADMIN chỉ đọc | Lọc trạng thái/loại/priority/thời gian, tìm mã/tiêu đề, phân trang — UC22. | FR-INC-06, BR-09 |
| 24 | 4 | FR-INC-07 | Xem chi tiết và allowedActions | Như quyền xem danh sách | Thông tin, ảnh, Dispatch, bản đồ; backend quyết định hành động — UC22. | FR-INC-07, FR-AUTH-05, BR-09 |
| 25 | 4 | FR-INC-03 | Cập nhật loại sự cố | OPERATOR, COMMANDER | Chỉ trạng thái còn cho sửa; ghi giá trị cũ/mới — UC23. | FR-INC-03, BR-04 |
| 26 | 4 | FR-INC-03 | Cập nhật mô tả | OPERATOR, COMMANDER | Kiểm tra scope/trạng thái/version và ghi nhật ký — UC23. | FR-INC-03, BR-04 |
| 27 | 4 | FR-INC-03 | Cập nhật vị trí | OPERATOR, COMMANDER | Validate tọa độ; ghi nhật ký thay đổi — UC23. | FR-INC-03, BR-04 |
| 28 | 4 | FR-INC-03 | Thay đổi mức ưu tiên | OPERATOR, COMMANDER | Action priority riêng; bắt buộc lý do — UC23. | FR-INC-03, BR-12 |
| 29 | 4 | FR-INC-05 | Đính kèm ảnh sự cố | OPERATOR, COMMANDER theo quyền ghi | Yêu cầu đính kèm ảnh Incident; khác ảnh Dispatch. API chưa có action/schema gắn ảnh Incident riêng; không coi POST uploads là đã hoàn tất liên kết. | FR-INC-05, BR-10 |
| 30 | 4 | FR-INC-04 | Đóng sự cố | OPERATOR, COMMANDER | RESOLVED → CLOSED; bắt buộc resolutionNote — UC24. | FR-INC-04, BR-04 |
| 31 | 4 | FR-INC-09 | Hủy sự cố | OPERATOR, COMMANDER | Trước RESOLVED; reason; thu hồi lệnh active, giải phóng Unit — UC25. | FR-INC-09, BR-02, BR-03 |
| 32 | 4 | FR-INC-04; SRS: FR-INC-08 | Mở lại sự cố | COMMANDER | RESOLVED/CLOSED → CONFIRMED; lưu reason vào log, giữ lệnh cũ — UC26. | FR-INC-04; SRS: FR-INC-08; BR-02, BR-04 |
| 33 | 4 | FR-INC-11; SRS: FR-INC-09 | Theo dõi báo cáo của mình | REPORTER own | Chỉ xem trạng thái/thông tin tối thiểu của báo cáo mình gửi — UC20. | FR-INC-11, BR-09 |
| 34 | 4 | FR-INC-08 | Gộp hai sự cố trùng | OPERATOR theo yêu cầu quản lý sự cố; quyền cụ thể cần chốt | Should; chuyển các Alert sang Incident chính. Khác UC17 gộp Alert; chưa có UC độc lập hoặc endpoint, không dùng FR này làm mã REOPEN. | FR-INC-08, BR-03, BR-04 |

## Nhóm 5 — Nhật ký Sự cố

| STT | Nhóm chức năng | Mã FR | Chức năng | Actor | Mô tả ngắn | Yêu cầu / BR |
|---:|---|---|---|---|---|---|
| 35 | 5 | FR-LOG-01 | Ghi nhật ký nghiệp vụ | Tự động theo thao tác có quyền | Ghi actor, thời gian, action, cũ/mới và reason cùng transaction. | FR-LOG-01, BR-04 |
| 36 | 5 | FR-LOG-03 | Xem timeline | OPERATOR, COMMANDER; RESPONDER được giao; ADMIN chỉ đọc | Nhật ký theo thời gian; không mở timeline nội bộ cho Reporter — UC27. | FR-LOG-03, BR-09 |
| 37 | 5 | FR-LOG-02 | Bảo vệ nhật ký bất biến | Ràng buộc backend, không là actor ngoài | incident_logs chỉ INSERT; không API sửa/xóa. | FR-LOG-02, BR-03 |

## Nhóm 6 — Điều phối lực lượng (Dispatch)

| STT | Nhóm chức năng | Mã FR | Chức năng | Actor | Mô tả ngắn | Yêu cầu / BR |
|---:|---|---|---|---|---|---|
| 38 | 6 | FR-DISP-01 | Xem gợi ý lực lượng | OPERATOR, COMMANDER | AVAILABLE; thứ tự suggested_unit_types trước, Haversine sau — UC32. | FR-DISP-01, BR-06, BR-11, BR-15 |
| 39 | 6 | FR-DISP-02, FR-DISP-03 | Giao lệnh thủ công | OPERATOR, COMMANDER | Chọn ≥1 Unit AVAILABLE; mỗi POST /dispatches tạo một lệnh; cho chọn ngoài gợi ý — UC33. | FR-DISP-02, FR-DISP-03, BR-07, BR-15 |
| 40 | 6 | FR-DISP-07 | Thu hồi lệnh | OPERATOR, COMMANDER | Active → CANCELLED; reason; derive lại Incident, giải phóng Unit khi hết lệnh — UC34. | FR-DISP-07, BR-02, BR-07 |
| 41 | 6 | FR-DISP-04 | Xem việc được giao | RESPONDER thuộc Unit nhận lệnh | Danh sách/chi tiết Dispatch của Unit mình — UC35. | FR-DISP-04, FR-AUTH-05 |
| 42 | 6 | FR-DISP-05 | Chấp nhận lệnh | RESPONDER thuộc Unit nhận lệnh | ASSIGNED → ACCEPTED; ghi acceptedAt — UC36. | FR-DISP-05, BR-04 |
| 43 | 6 | FR-DISP-05, FR-DISP-06 | Từ chối lệnh | RESPONDER thuộc Unit nhận lệnh | ASSIGNED → DECLINED; reason; báo OPERATOR, không tự giao lại — UC37. | FR-DISP-05, FR-DISP-06, BR-02, BR-08 |
| 44 | 6 | FR-DISP-05 | Báo đang di chuyển | RESPONDER thuộc Unit nhận lệnh | ACCEPTED → EN_ROUTE; ghi enRouteAt — UC38. | FR-DISP-05, BR-04 |
| 45 | 6 | FR-DISP-05 | Báo đã đến hiện trường | RESPONDER thuộc Unit nhận lệnh | EN_ROUTE → ON_SCENE; suy diễn Incident và ghi firstOnSceneAt lần đầu — UC38, UC38A. | FR-DISP-05, BR-05 |
| 46 | 6 | FR-DISP-05, FR-DISP-09 | Báo hoàn thành | RESPONDER thuộc Unit nhận lệnh | ON_SCENE → DONE; resultNote, ảnh; không tự đóng Incident — UC38, UC38B. | FR-DISP-05, FR-DISP-09, BR-05, BR-10 |
| 47 | 6 | FR-DISP-09 | Ghi chú và ảnh hiện trường | RESPONDER thuộc Unit nhận lệnh | Tối đa 5 ảnh/update, ≤5 MB/ảnh — UC38C. Schema hiện chỉ mô tả resultNote/attachmentIds tại POST done; ảnh/ghi chú ở bước khác chưa đặc tả. | FR-DISP-09, BR-10 |
| 48 | 6 | FR-INC-04, FR-DISP-08 | Suy diễn trạng thái và giải phóng Unit | Xử lý nội bộ sau thay đổi Dispatch | deriveIncidentStatus trên toàn bộ lệnh; không đặt trạng thái Incident bằng frontend. | FR-INC-04, FR-DISP-08, BR-05, BR-07 |
| 49 | 6 | FR-DISP-10 | Giao ghi đè lực lượng BUSY | OPERATOR | Could, ngoài MVP; phải xác nhận và có lý do. Chưa có UC/API và cách xử lý lệnh cũ; không áp dụng ngoại lệ này vào UC33 hiện tại. | FR-DISP-10, BR-02 |

## Nhóm 7 — Quản lý lực lượng (Unit)

| STT | Nhóm chức năng | Mã FR | Chức năng | Actor | Mô tả ngắn | Yêu cầu / BR |
|---:|---|---|---|---|---|---|
| 50 | 7 | FR-UNIT-01 | Thêm lực lượng | ADMIN, OPERATOR theo API | Tạo tên, loại, khu vực, liên hệ — UC31; quyền COMMANDER tạo còn lệch với Use Case. | FR-UNIT-01 |
| 51 | 7 | FR-UNIT-01 | Xem lực lượng | OPERATOR, COMMANDER, ADMIN | Danh sách/chi tiết Unit và trạng thái — UC31. | FR-UNIT-01 |
| 52 | 7 | FR-UNIT-01 | Cập nhật thông tin lực lượng | ADMIN, OPERATOR theo API | Sửa thông tin danh bạ; không tự đặt BUSY — UC31. | FR-UNIT-01, BR-07 |
| 53 | 7 | FR-UNIT-02, FR-UNIT-04 | Cập nhật ca trực | RESPONDER đúng Unit; OPERATOR, COMMANDER | AVAILABLE ↔ OFFLINE; chặn BUSY → OFFLINE khi còn lệnh — UC39. | FR-UNIT-02, FR-UNIT-04, BR-07 |
| 54 | 7 | FR-UNIT-03 | Cập nhật vị trí lực lượng | RESPONDER đúng Unit; OPERATOR theo API | Cập nhật tọa độ thủ công độc lập với ca trực, không GPS liên tục — UC39, UC39A. API chưa cấp quyền location cho COMMANDER. | FR-UNIT-03, BR-11 |

## Nhóm 8 — Bản đồ & Giám sát thời gian thực

| STT | Nhóm chức năng | Mã FR | Chức năng | Actor | Mô tả ngắn | Yêu cầu / BR |
|---:|---|---|---|---|---|---|
| 55 | 8 | FR-MAP-01, FR-MAP-02 | Xem bản đồ sự cố và lực lượng | OPERATOR, COMMANDER, ADMIN; RESPONDER scope được giao | Hiện sự cố mở và Unit được phép xem — UC30. RESPONDER chỉ xem phạm vi được giao; không gọi GET units toàn cục vì API không cấp quyền. | FR-MAP-01, FR-MAP-02, BR-09 |
| 56 | 8 | FR-MAP-03 | Xem tóm tắt trên bản đồ | Theo quyền xem bản đồ | Bấm marker để xem tóm tắt, tới chi tiết được phép — UC30. | FR-MAP-03, BR-09 |
| 57 | 8 | FR-MAP-04 | Chọn vị trí báo cáo/sự cố | REPORTER, OPERATOR, COMMANDER | Chọn trên bản đồ hoặc tọa độ trình duyệt — UC10, UC21. | FR-MAP-04 |
| 58 | 8 | FR-MAP-05 | Lọc bản đồ | Theo quyền xem bản đồ | Lọc loại, priority, trạng thái trong phạm vi dữ liệu — UC30. | FR-MAP-05, BR-09 |
| 59 | 8 | FR-MAP-06, FR-RT-01, FR-RT-03 | Đồng bộ bản đồ realtime | Theo quyền xem bản đồ | Nhận event sau commit, dedupe, refetch REST; reconnect đồng bộ lại — UC30. | FR-MAP-06, FR-RT-01, FR-RT-03 |
| 60 | 8 | FR-RT-04 | Hiển thị trạng thái kết nối | OPERATOR, COMMANDER | Badge đã kết nối/đang reconnect/mất kết nối. | FR-RT-04 |
| 61 | 8 | FR-RT-05 | Âm báo cảnh báo HIGH/CRITICAL | OPERATOR, COMMANDER | Hiệu ứng nổi bật hoặc âm báo; yêu cầu Could. | FR-RT-05 |

## Nhóm 9 — Dashboard & Thống kê

| STT | Nhóm chức năng | Mã FR | Chức năng | Actor | Mô tả ngắn | Yêu cầu / BR |
|---:|---|---|---|---|---|---|
| 62 | 9 | FR-DASH-01 | Xem KPI tổng quan | OPERATOR, COMMANDER, ADMIN | Cảnh báo chờ, sự cố mở, Unit sẵn và ca khẩn cấp — UC40. | FR-DASH-01 |
| 63 | 9 | FR-DASH-02 | Xem sự cố cần chú ý | OPERATOR, COMMANDER, ADMIN | Ưu tiên cao, quá SLA hoặc chưa có lực lượng — UC40. | FR-DASH-02 |
| 64 | 9 | FR-DASH-03 | Thống kê theo loại | OPERATOR, COMMANDER, ADMIN | Biểu đồ cơ cấu sự cố theo loại — UC41. | FR-DASH-03 |
| 65 | 9 | FR-DASH-03 | Thống kê theo thời gian | OPERATOR, COMMANDER, ADMIN | Biểu đồ ngày/tuần/tháng — UC41. | FR-DASH-03 |
| 66 | 9 | FR-DASH-06 | Thống kê theo khu vực | COMMANDER, ADMIN; OPERATOR theo mức cơ bản | Yêu cầu Could, endpoint/schema chưa đặc tả — UC41. | FR-DASH-06 |
| 67 | 9 | FR-DASH-04 | Xem thời gian phản hồi | COMMANDER, ADMIN | Trung bình qua các mốc; OPERATOR không có /response-times theo API — UC42. | FR-DASH-04 |
| 68 | 9 | FR-DASH-05 | Xem tỷ lệ vi phạm/báo nhầm | COMMANDER, ADMIN; OPERATOR SLA cơ bản | Thống kê SLA/báo nhầm; hợp đồng chi tiết cần hoàn thiện — UC42. | FR-DASH-05 |
| 69 | 9 | FR-INC-10; SRS: FR-SLA-01 | Quét vi phạm SLA | Tác vụ nội bộ | Cron khoảng 30 giây; đánh dấu breach một lần; không reset SLA khi reopen. | FR-INC-10; SRS: FR-SLA-01 |
| 70 | 9 | FR-INC-10; SRS: FR-SLA-02 | Nhận cảnh báo SLA | OPERATOR, COMMANDER | Lưu notification rồi emit sla.breached/notification.created đúng room — UC43. | FR-INC-10; SRS: FR-SLA-02 |
| 71 | 9 | FR-DASH-02, FR-INC-10 | Xem danh sách vi phạm SLA | OPERATOR, COMMANDER, ADMIN | GET /api/v1/statistics/sla-breached; OPERATOR mức cơ bản — UC42. | FR-DASH-02, FR-INC-10 |
| 72 | 9 | FR-DASH-07 | Xuất báo cáo PDF/Excel | Chưa đặc tả quyền endpoint | Could; chưa có UC riêng/API/schema xuất; không suy rộng quyền từ UC41 thành quyền xuất. | FR-DASH-07 |

## Nhóm 10 — Quản trị hệ thống (Admin)

| STT | Nhóm chức năng | Mã FR | Chức năng | Actor | Mô tả ngắn | Yêu cầu / BR |
|---:|---|---|---|---|---|---|
| 73 | 10 | FR-ADMIN-01 | Tạo tài khoản nội bộ | ADMIN | Cấp một role hợp lệ; RESPONDER phải thuộc đúng một Unit — UC50. | FR-ADMIN-01, FR-AUTH-03, FR-UNIT-05 |
| 74 | 10 | FR-ADMIN-01 | Xem tài khoản | ADMIN | Danh sách/chi tiết người dùng; không lộ passwordHash hoặc phone Reporter — UC50. | FR-ADMIN-01, BR-09 |
| 75 | 10 | FR-ADMIN-01 | Cập nhật tài khoản | ADMIN | Cập nhật tên, đơn vị và thông tin cho phép — UC50, UC50A. | FR-ADMIN-01, FR-UNIT-05 |
| 76 | 10 | FR-ADMIN-01 | Đặt lại mật khẩu | ADMIN | Có trong yêu cầu/UC50, UC50B; endpoint chưa được API contract đặc tả. | FR-ADMIN-01 |
| 77 | 10 | FR-AUTH-03, FR-ADMIN-01 | Phân lại vai trò | ADMIN | Mỗi user đúng một users.role; ngắt socket cũ khi đổi role — UC51. | FR-AUTH-03, FR-ADMIN-01 |
| 78 | 10 | FR-ADMIN-01 | Khóa/mở tài khoản | ADMIN | Thay is_active — UC51, UC51A; khóa thì ngắt socket đang mở, chặn đăng nhập và handshake mới. | FR-ADMIN-01 |
| 79 | 10 | FR-ADMIN-02 | Thêm loại sự cố | ADMIN | Tạo code, tên, mô tả và cấu hình chuyên môn gợi ý — UC52. | FR-ADMIN-02 |
| 80 | 10 | FR-ADMIN-02 | Xem danh mục loại sự cố | ADMIN; mọi vai trò được GET danh mục | Danh mục hoạt động và chi tiết — UC52. | FR-ADMIN-02 |
| 81 | 10 | FR-ADMIN-02 | Sửa loại và suggested_unit_types | ADMIN | Giữ thứ tự chuyên môn; không trộn SLA config vào bảng incident_types — UC52, UC52A. | FR-ADMIN-02, BR-15 |
| 82 | 10 | FR-ADMIN-02 | Vô hiệu hóa loại sự cố | ADMIN | is_active=false, không xóa dữ liệu liên quan — UC52. | FR-ADMIN-02, BR-03 |
| 83 | 10 | FR-ADMIN-03 | Cấu hình ngưỡng SLA | ADMIN | Theo priority; Could, endpoint/storage chưa đặc tả; tách khỏi danh mục loại — UC53. | FR-ADMIN-03 |
| 84 | 10 | FR-ADMIN-04 | Nạp dữ liệu mẫu | — (quy trình triển khai, không là actor Use Case) | Must cho demo; pnpm seed tạo tài khoản 5 vai trò, Units, loại và dữ liệu mẫu; không là màn hình ADMIN. | FR-ADMIN-04 |
| 85 | 10 | FR-ADMIN-05 | Giả lập cảnh báo theo chu kỳ | Nguồn tự động (Script) | Should cho demo; script gửi POST /api/v1/alerts/automated theo UC12, vẫn x-api-key và chờ xác nhận; không thêm vai trò Dev. | FR-ADMIN-05, FR-ALERT-03, BR-14 |

Widget **Mô hình 3D** hiển thị một thiết bị 3D (từ file CAD hoặc lưới 3D) ngay trên màn hình SCADA, xoay được, và có thể gắn tag để từng chi tiết đổi màu, ẩn/hiện, xoay hoặc trượt theo dữ liệu thật. Bài này hướng dẫn thêm widget, tải file lên, chỉnh góc nhìn và gắn dữ liệu.

## Thêm widget và tải file 3D

1. Trong tab **Tiện ích**, mở nhóm **Cơ bản** và kéo **Mô hình 3D** vào canvas. Mô tả của widget: xem mô hình 3D (GLB, STL, OBJ, STEP, IGES) trên lưới nền, xoay được.
2. Chọn widget. Ở nhóm **Mô hình 3D** của thanh thuộc tính, bấm **Tải file 3D lên**.
3. Chọn file từ máy. Một hộp **Xem trước mô hình 3D** mở ra: kéo để xoay, cuộn để phóng to. Mô hình chỉ được tải lên khi bạn bấm **Tải lên**.
4. Với file CAD, chọn **Độ mịn khi chuyển CAD** (**Thô**, **Vừa**, **Mịn**) trước khi tải. Chờ **Đang tải lên và chuyển đổi file CAD…**; xong sẽ báo **Đã chuyển … sang GLB**.

Muốn đổi file khác, bấm **Đổi file 3D**; muốn bỏ, bấm **Gỡ mô hình**.

### Định dạng được hỗ trợ

| Định dạng | Cách xử lý |
|---|---|
| GLB | Hiển thị trực tiếp |
| STL, OBJ | Máy chủ chuyển sang GLB cho nhẹ |
| STEP/STP, IGES/IGS, BREP | Máy chủ chuyển sang GLB |

File khác định dạng trên sẽ bị từ chối với thông báo **Định dạng không hỗ trợ. Dùng GLB, STL, OBJ, STEP/STP, IGES/IGS hoặc BREP.** Dung lượng file tối đa theo cấu hình máy chủ là 5 GB.

> [!TIP]
> Nếu máy móc hiện nằm ngang, đổi **Trục hướng lên** (mục **Hướng mô hình & mặt lưới**) hoặc **Xoay mô hình** theo từng trục. Nút **Bỏ xoay bổ sung** đưa về ban đầu.

## Camera: xoay, phóng to và góc nhìn

Trong nhóm **Hiển thị 3D**:

| Tuỳ chọn | Tác dụng |
|---|---|
| **Hiện lưới nền** | Bật/tắt mặt lưới dưới thiết bị |
| **Cho xoay khi chạy** | Người vận hành có được kéo chuột để xoay mô hình ở Xem trước/Runtime hay không |
| **Chất lượng cao khi chạy** | Xem phần hiệu năng bên dưới |
| **Vị trí mặt lưới** | Nâng/hạ và dịch mặt lưới (**Dịch nền X/Y/Z**); **Đưa nền về chân mô hình** để đặt lại |

Trong nhóm **Nâng cao** còn có **Dạng khung dây** và **Tự xoay**.

Để chọn góc nhìn mặc định, mở **trình chỉnh 3D** (bấm **Mở trình chỉnh 3D**, hoặc bấm đúp widget trên canvas). Kéo chuột trái để xoay, chuột phải để kéo góc nhìn, cuộn để phóng to. Thanh công cụ có **Xoay góc nhìn** (V), **Kéo góc nhìn** (H), danh sách **Góc nhìn** (Trước, Sau, Trái, Phải, Trên, Isometric), **Vừa khung** và **Zoom tới chi tiết đang chọn**. Góc nhìn bạn đặt khi đang chỉnh được lưu vào widget; ở thanh thuộc tính sẽ hiện **Đang dùng góc nhìn đã lưu** và nút **Bỏ góc nhìn đã lưu**.

## Trình chỉnh 3D: chi tiết, khớp và vật thể

Trình chỉnh 3D mở toàn màn hình, nút **Xong** (hoặc **Quay lại màn hình**) để thoát. Bên trái có ba tab:

- **Chi tiết**: cây các chi tiết của mô hình. Có ô tìm **Tìm chi tiết…** và bộ lọc **Tất cả**, **Có khớp**, **Có tag**, **Đang ẩn**. Bấm chi tiết (Ctrl/Shift-click để chọn nhiều) rồi chỉnh. Menu thao tác có **Zoom tới**, **Cô lập**, **Ẩn**, **Đặt tên hiển thị…**, **Copy thiết lập** / **Dán thiết lập**.
- **Vật thể**: thêm vật thể vào cảnh (**Khối hộp**, **Khối trụ**, **Khối cầu**, **Băng tải**, **Mô hình khác (upload)**), chỉnh vị trí, góc, kích thước, màu.
- **Thư viện**: các thiết bị dựng sẵn (bồn, bơm, van, băng tải, tay máy robot, tủ điện…) với **Thông số component** chỉnh được.

Thuộc tính của một chi tiết chia thành bốn tab: **Thiết kế** (màu, độ đậm, nhãn), **Chuyển động** (khớp), **Dữ liệu** (gắn tag) và **Tương tác**.

### Khớp cha (Parent picker)

Muốn một chi tiết đi theo chuyển động của chi tiết khác (ví dụ cánh tay kéo theo kẹp), đặt khớp cha:

1. Chọn chi tiết, mở tab **Chuyển động**, mục **Khớp**.
2. Ở ô **Gắn vào khớp cha**, bấm để mở danh sách có ô **Tìm phần…**. Mặc định là **Theo cây mô hình**.
3. Chọn chi tiết cha. Danh sách chỉ hiện các phần không tạo vòng lặp, và tối đa 50 kết quả; nếu có nhiều hơn sẽ báo **Còn … phần — gõ để lọc**.
4. Chỉnh **Tâm khớp**, **Trục chuyển động** và (nếu xoay) **Giới hạn góc xoay**. Có thể bấm **Lấy trục từ mặt tròn** hoặc **Chọn tâm trên mô hình** rồi bấm vào mô hình.
5. Dùng **Thử chuyển động (không lưu)** để kiểm tra.

Với mô hình nhiều khớp, **Tự dò khớp từ các mặt tròn** (**Dò khớp, lấy chi tiết này làm gốc**) tự gắn khâu cha, tâm và trục cho các khớp tìm thấy. Khớp bị vỏ che kín thì phải đặt tay.

## Gắn dữ liệu vào chi tiết

Chọn chi tiết, mở tab **Dữ liệu** (mục **Gắn tag**) và gắn tag vào các thuộc tính:

| Thuộc tính | Ý nghĩa |
|---|---|
| **Màu** | Tag trả về mã màu, hoặc dùng quy tắc (ví dụ `1` → `#16a34a`) |
| **Hiện** | Tag bằng 0 hoặc `false` thì ẩn chi tiết |
| **Góc xoay (°)** | Xoay quanh tâm khớp, tính bằng độ |
| **Tốc độ quay (°/s)** | Quay liên tục, tính bằng độ/giây |
| **Tịnh tiến (%)** | Trượt dọc trục, tính theo % kích thước lớn nhất của mô hình (xi lanh, cửa trượt) |
| **Độ đậm (%)** | 0–100 % |
| **Nhấp nháy** | Giá trị khác 0/`false` thì chi tiết phát sáng nhấp nháy (dùng cho báo động) |

Đặt **Thời gian chuyển động** lớn hơn 0 để góc xoay và tịnh tiến đổi mượt thay vì nhảy. Muốn gắn một tag cho nhiều chi tiết cùng lúc, chọn nhiều chi tiết rồi dùng **Gắn một tag cho tất cả**. Vật thể trong cảnh có mục riêng **Gắn tag vật thể** (màu, hiện, nhấp nháy, **Tốc độ băng (tag)** của băng tải).

Bạn cũng có thể thêm **Nhãn** cho chi tiết: gắn tag vào **Giá trị (tag)** để hiện số đo trực tiếp ngay trên mô hình.

### Bấm vào chi tiết để chạy hành động

Ở tab **Tương tác**, thêm hành động cho chi tiết. Khi chạy, bấm vào chi tiết (hoặc chi tiết con) sẽ mở popup, chuyển màn hình, ghi tag hoặc chạy script. Có thể nhập **Chú thích khi rê chuột** (để trống thì không hiện). Xem thêm [Sự kiện và script](guide:events-scripts).

## Lưu ý về hiệu năng

- Mặc định Runtime vẽ nhẹ cho máy yếu: không khử răng cưa, độ phân giải 1×, tối đa 30 FPS khi có chuyển động. Bật **Chất lượng cao khi chạy** để khử răng cưa, nét HiDPI và 60 FPS (tốn GPU hơn).
- Ưu tiên file GLB hoặc để hệ thống chuyển sang GLB. Mô hình CAD có thể có hàng nghìn chi tiết; chọn **Độ mịn khi chuyển CAD** thấp hơn nếu mô hình nặng.
- Dữ liệu thật chỉ có ở **Xem trước** và Runtime; trên canvas thiết kế hãy bật **Mô phỏng** để xem chuyển động theo giá trị tag (xem [Giả lập và xem trước](guide:simulator-preview)).

Cách gắn dữ liệu nói chung xem [Gắn dữ liệu cho widget](guide:data-binding).

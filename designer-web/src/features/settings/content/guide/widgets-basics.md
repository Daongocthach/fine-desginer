Bài này hướng dẫn thêm widget (tiện ích) lên màn hình, chọn, căn chỉnh, nhóm và sắp xếp lớp. Đây là các thao tác bạn dùng nhiều nhất khi vẽ giao diện.

## Thư viện tiện ích

Mở thanh bên trái, chọn **Thư viện tiện ích** (tiêu đề danh sách là **Danh sách Tiện ích**). Ô **Tìm kiếm tiện ích** giúp lọc nhanh theo tên. Các widget được chia theo nhóm, bấm vào tên nhóm để thu gọn hoặc mở rộng:

| Nhóm | Widget tiêu biểu |
| --- | --- |
| **Cơ bản** | **Khung / Thẻ**, **Văn bản**, **Hình ảnh**, **Mô hình 3D**, HTML, **Trang web**, **Video** |
| **Hình khối** | **Hình vuông**, **Hình tròn**, **Hình tam giác**, **Đường kẻ** |
| **Symbol** | **Lucide Icons**, **SCADA Icons** (xem [Symbol, icon và đường ống](guide:symbols-pipes)) |
| **Điều khiển** | **Nút bấm**, **Công tắc**, **Ô nhập liệu**, **Hộp lựa chọn**, **Ô đánh dấu**, **Nút radio**, **Nút nhấn nhả**, **Nút bật / tắt**, **Nút tăng giảm**, **Chọn ngôn ngữ** |
| **Hiển thị** | **Thanh tiến trình**, **Ngày & Giờ** |
| **Dữ liệu** | **Biểu đồ cột**, **Biểu đồ đường**, **Biểu đồ tròn**, **Biểu đồ phân tán**, **Bảng tùy chỉnh**, **Bảng giám sát tag**, **Bảng dữ liệu (Database)**, **Chi tiết cảnh báo** |
| **Bố cục** | **Khung nhóm**, **Khung màn hình**, **Menu điều hướng**, **Lặp danh sách** |
| **Thành phần của dự án** | Các thành phần bạn tự lưu (xem mục "Lưu thành thành phần" bên dưới) |

> [!NOTE]
> Rê chuột lên một widget trong thư viện để xem mô tả ngắn. Danh sách có thể thêm bớt theo phiên bản; dùng ô tìm kiếm nếu bạn không thấy widget cần dùng.

## Thêm widget lên màn hình

Có hai cách:

1. **Kéo thả**: kéo widget từ thư viện vào vùng vẽ rồi thả đúng vị trí mong muốn.
2. **Bấm vào widget** trong thư viện: widget được chèn vào giữa phần màn hình đang nhìn thấy. Nếu bạn đang chọn đúng một khung chứa, widget được chèn vào giữa khung đó.

Bạn cũng có thể kéo một **biến** từ tab **Quản lý biến** thả lên vùng vẽ để tạo ngay widget hiển thị giá trị của biến. Thả biến lên một widget có sẵn thì biến được gắn cho widget đó. Xem [Gắn dữ liệu cho widget](guide:data-binding).

## Chọn và di chuyển

- Bấm vào widget để chọn. Kéo widget để di chuyển; kéo các chấm ở cạnh và góc để đổi kích thước; kéo núm xoay để xoay (giữ **Shift** để xoay theo bước 15°).
- Chọn nhiều widget: giữ **Shift** rồi bấm thêm, hoặc kéo một vùng chọn trên nền trống. Muốn quét chọn bắt đầu ngay trên một widget, giữ **Cmd** (macOS) hoặc **Ctrl** (Windows/Linux) rồi kéo.
- **Cmd/Ctrl + A** chọn tất cả, **Esc** bỏ chọn.
- Phím mũi tên dịch widget 1 px; giữ **Shift** dịch 10 px; giữ **Alt** dịch 0.1 px.
- Giữ **Alt** và rê chuột để đo khoảng cách giữa các widget.
- Công cụ **Công cụ chọn** (phím **V**) dùng để chọn và kéo; công cụ **Công cụ kéo canvas** (phím **H**, hoặc giữ **Space**) dùng để kéo trượt vùng vẽ.

Danh sách đầy đủ có trong [Phím tắt](guide:shortcuts) hoặc bấm phím **?** trong trình thiết kế.

## Căn chỉnh và sắp xếp

### Căn chỉnh nhiều widget

Khi chọn từ hai widget trở lên, thanh thuộc tính hiện nhóm **Công cụ cho vùng chọn** với các nút:

- Căn: **Căn trái**, **Căn giữa ngang**, **Căn phải**, **Căn trên**, **Căn giữa dọc**, **Căn dưới** (phím tắt Alt + A / H / D / W / V / S).
- **Giãn đều theo chiều ngang** và **Giãn đều theo chiều dọc**.
- **Cùng chiều rộng với widget đầu tiên** và **Cùng chiều cao với widget đầu tiên**.

Cũng trong bảng này, mục **Vị trí & kích thước** cho phép nhập chung **Rộng**, **Cao**, **Xoay (°)**; ô hiện **Nhiều giá trị** khi các widget đang khác nhau.

### Đường gióng thông minh, lưới và thước

- Khi kéo hoặc đổi kích thước, các đường gióng thông minh (căn chỉnh theo cạnh, tâm **Tâm X** / **Tâm Y** và khoảng cách đều) tự hiện để bạn bắt thẳng hàng với widget khác.
- Ở thanh dưới vùng vẽ, bật **Hiện lưới** để thấy lưới nền và bật **Thước** để hiện thước đo hai cạnh (vùng chọn được tô sáng trên thước).
- Chọn màn hình (bấm vào nền trống), trong mục **Lưới & Căn chỉnh** của thanh thuộc tính có **Hiện lưới**, **Kích thước lưới**, **Màu lưới** và **Bám dính lưới** (widget tự bám vào lưới khi kéo).

### Bố cục tự động

Với **Khung / Thẻ** và **Khung nhóm**, tab **Thiết kế** có mục **Bố cục tự động**:

1. Chọn khung rồi bấm **Bật bố cục tự động**.
2. Chọn hướng **Hàng ngang** hoặc **Cột dọc** (hoặc kiểu **Lưới** với số **Cột**, **Hàng**).
3. Chỉnh **Khoảng cách** giữa các widget, **Lề** (trên, phải, dưới, trái) và ma trận căn chỉnh.
4. Với widget nằm trong khung, chỉnh **Chiều rộng** / **Chiều cao** là **Cố định** hoặc **Lấp đầy** (chiếm phần trống còn lại).

Bấm nút tắt cạnh tiêu đề (**Tắt bố cục tự động**) để quay về xếp tự do.

## Nhóm, lớp, khóa và ẩn

- **Nhóm**: chọn từ hai widget trở lên rồi nhấn **Cmd/Ctrl + G** (hoặc **Nhóm** trong menu chuột phải). **Cmd/Ctrl + Shift + G** để **Bỏ nhóm**.
- **Thứ tự lớp**: **Cmd/Ctrl + ]** đưa lên một lớp, **Cmd/Ctrl + [** đưa xuống một lớp; thêm **Shift** để **Đưa lên đầu** hoặc **Đưa về sau**.
- **Khóa / Mở khóa** (**Cmd/Ctrl + Shift + L**) để widget không bị kéo nhầm; **Ẩn / Hiện** (**Cmd/Ctrl + Shift + H**) để tạm ẩn widget.
- Tab **Lớp** ở thanh thuộc tính liệt kê mọi widget của màn hình dạng cây. Tại đây bạn có thể **Tìm kiếm lớp...**, bấm biểu tượng mắt / khóa trên từng dòng để ẩn hoặc khóa, bấm đúp để đổi tên, và kéo thả để đổi thứ tự hoặc đưa widget vào trong nhóm.

## Sao chép, dán và menu chuột phải

| Thao tác | Phím tắt |
| --- | --- |
| **Cắt** / **Sao chép** / **Dán** | Cmd/Ctrl + X / C / V |
| **Nhân bản** | Cmd/Ctrl + D |
| **Xóa** | Delete hoặc Backspace |
| **Hoàn tác** / **Làm lại** | Cmd/Ctrl + Z / Cmd/Ctrl + Shift + Z |
| **Lưu ngay** | Cmd/Ctrl + S |

Bấm chuột phải lên widget để mở menu thao tác (cắt, sao chép, dán, nhân bản, thứ tự lớp, nhóm, khóa, ẩn, xóa). Menu này còn có ba mục dành cho nhiều widget:

- **Liên kết biến hàng loạt**: xem [Gắn dữ liệu cho widget](guide:data-binding).
- **Nhân bản theo danh sách biến**: lặp mẫu đang chọn cho mỗi biến và xếp thành lưới.
- **Lưu thành thành phần**: lưu vùng chọn vào thư viện dự án, rồi chèn lại từ nhóm **Thành phần của dự án**. Điền **Tên thành phần**, **Nhóm** (không bắt buộc) và **Mô tả**.

## Thanh thuộc tính (Inspector)

Thanh bên phải có bốn tab:

- **Thiết kế**: tên widget, vị trí, kích thước, màu, viền, chữ, hiệu ứng và các tùy chọn riêng của từng loại widget.
- **Dữ liệu**: gán biến cho thuộc tính, hiệu ứng động.
- **Lớp**: cây các widget như trên.
- **Kiểm tra**: danh sách vấn đề của màn hình (ví dụ biến bị thiếu).

Bấm **Đổi tên** trong tiêu đề phần chọn để đặt tên dễ nhớ cho widget.

> [!TIP]
> Bấm đúp vào widget **Văn bản** hoặc **Nút bấm** trên vùng vẽ để sửa nội dung ngay tại chỗ.

Bài này hướng dẫn các widget dạng bảng: bảng tự dựng gắn tag từng ô, bảng giám sát tag, bảng lấy dữ liệu từ cơ sở dữ liệu (SQL), bảng lấy dữ liệu từ HTTP API và widget lặp danh sách (Repeater). Tất cả nằm trong nhóm **Dữ liệu** (riêng **Lặp danh sách** nằm ở nhóm **Bố cục**) của thư viện tiện ích.

## Chọn loại bảng

| Widget | Nguồn dữ liệu | Dùng khi |
| --- | --- | --- |
| **Bảng tùy chỉnh** | Bạn tự nhập hàng, cột; gắn tag cho từng ô | Bảng thông số thiết bị, bảng trạng thái có bố cục riêng |
| **Bảng giám sát tag** | Mỗi tag của dự án là một hàng (tên, giá trị trực tiếp, chất lượng), tự phân trang | Xem nhanh toàn bộ tag |
| **Bảng dữ liệu (Database)** | Câu lệnh SQL chỉ đọc chạy trên kết nối cơ sở dữ liệu | Hiện lịch sử, báo cáo, bản ghi trong database |
| **HTTP Table** | Một datasource HTTP API đã tạo trong tab REST API | Hiện danh sách lấy từ dịch vụ web |
| **Lặp danh sách** | Mảng JSON trong biến, hoặc kết quả truy vấn database | Lặp một mẫu widget cho mỗi mục dữ liệu |

> [!NOTE]
> Tên widget **HTTP Table** hiển thị bằng tiếng Anh trong thư viện, vì chưa có bản dịch.

## Bảng tùy chỉnh

1. Kéo **Bảng tùy chỉnh** vào màn hình. Bảng mới có sẵn cột và chưa có hàng.
2. Chọn bảng, ở tab **Thiết kế** bấm **Mở trình sửa bảng**. Cửa sổ **Sửa bảng** mở ra.
3. Trong trình sửa:
   - Bấm **Thêm cột** và **Thêm hàng** để dựng khung bảng. Bấm chuột phải lên ô để dùng **Chèn hàng phía trên**, **Chèn hàng phía dưới**, **Chèn cột bên trái**, **Chèn cột bên phải**, **Đưa hàng lên**, **Đưa cột sang trái**, **Xóa hàng**, **Xóa cột**...
   - Gõ chữ trực tiếp vào ô. Ô tiêu đề cột chỉ chứa chữ, không gắn biến được.
   - Gắn biến: chọn một ô ở thân bảng, mở mục **Biến** (bấm **Tải danh sách biến**, có ô **Tìm biến**) rồi kéo biến vào ô, hoặc bấm vào biến để gắn vào ô đang chọn (con trỏ tự nhảy xuống ô dưới). Ô đã gắn hiện dấu **tag**; bấm **Bỏ gắn tag ô đang chọn** để gỡ.
   - Tab **Ô & cột**: chỉnh định dạng ô, ví dụ **Định dạng hiển thị** `{value} °C`, màu chữ và màu nền của ô.
   - Tab **Giao diện**: chiều cao hàng, cỡ chữ, đường kẻ (**Giữa các hàng**, **Hàng và cột**, **Không kẻ**), hàng xen màu...
4. Bấm **Áp dụng** (hoặc **Ctrl + Enter**) để lưu thay đổi vào bảng. Thanh trạng thái hiện **Chưa áp dụng** khi còn thay đổi chưa lưu, và hỏi **Bỏ thay đổi chưa áp dụng?** nếu bạn đóng mà chưa áp dụng.

Phím tắt trong trình sửa: **Enter** / **↑↓** đổi hàng, **Tab** / **←→** đổi cột, **Ctrl + Z** hoàn tác.

Các tùy chọn khác của bảng nằm ở tab **Thiết kế**: **Tiêu đề**, **Chế độ hiển thị hàng** (**Tất cả (cuộn)**, **Phân trang mini**, **Cuộn vô tận**) cùng **Số hàng mỗi trang** hoặc **Số hàng nạp mỗi lần**, và các mục kiểu dáng.

## Bảng giám sát tag

Kéo **Bảng giám sát tag** vào màn hình là xong: bảng tự liệt kê các tag của dự án, mỗi tag một hàng với tên, giá trị trực tiếp và chất lượng, tự phân trang (mặc định 10 hàng mỗi trang). Dùng tab **Thiết kế** để chỉnh kích thước, tiêu đề và kiểu dáng. Cần đối chiếu giá trị thật của từng tag, xem thêm [Biến nội bộ, xem và ép giá trị tag](guide:variables-tags).

## Bảng dữ liệu (Database)

Điều kiện: dự án đã có kết nối cơ sở dữ liệu (xem [Tag từ cơ sở dữ liệu (SQL)](guide:database-query)). Nếu chưa có, mục **Kết nối** báo "Dự án chưa có kết nối database" và chỉ gợi ý thêm ở mục Database bên trái.

1. Kéo **Bảng dữ liệu (Database)** vào màn hình, chọn nó.
2. Ở mục **Nguồn dữ liệu**, ở ô **Kết nối**, chọn một kết nối của dự án hoặc **Cơ sở dữ liệu runtime**.
3. Nhập **Câu lệnh SQL**, ví dụ:

```sql
SELECT id, name, value FROM measurements ORDER BY id DESC
```

4. Đặt **Số dòng tối đa** (tối đa 500).
5. Bấm **Chạy thử & tải cột**. Kết quả hiện dạng "N dòng, N cột trong N ms". Danh sách cột xuất hiện ở mục **Cột**.
6. Trong mục **Cột**, mỗi cột có ô **Hiện cột**, **Tiêu đề cột** và **Căn lề cột** (**Trái**, **Giữa**, **Phải**).
7. Mục **Hiển thị**: **Tiêu đề**, **Phân trang** (**N dòng/trang**), **Ô tìm kiếm**, hiện hàng tiêu đề cột, **Làm mới** (**Tắt (thủ công)** hoặc **Mỗi N giây**), **Cao dòng**, **Cỡ chữ**.

Câu lệnh phải là một câu duy nhất, bắt đầu bằng `SELECT` hoặc `WITH`, và chỉ đọc (không dùng `INSERT`, `UPDATE`, `DELETE`...). Dài tối đa 10.000 ký tự. Khi câu lệnh sai, thông báo cho biết lý do, ví dụ "Chỉ được viết một câu lệnh. Bỏ dấu ';' ở giữa hoặc thử từng câu một".

> [!WARNING]
> Khi bật **Làm mới** theo chu kỳ, truy vấn được chạy lặp lại. Đừng đặt chu kỳ quá dày cho truy vấn nặng.

## HTTP Table

Điều kiện: dự án đã có datasource HTTP API (xem [HTTP API và REST API](guide:http-rest-api)). Nếu chưa có, ô **HTTP API** báo "Project chưa có datasource HTTP API. Hãy tạo trong REST API / Datasource trước."

1. Kéo **HTTP Table** vào màn hình, chọn nó.
2. Mục **Nguồn dữ liệu**: chọn **HTTP API**. Nếu datasource đã bị xóa, hiện **Thiếu datasource**.
3. Mục **Cột**: bấm **Thêm cột**, điền **Tiêu đề** và **Đường dẫn giá trị** trong mỗi dòng của dữ liệu trả về, ví dụ `roles[0].name`.
4. Chọn **Kiểu hiển thị** cho cột: **Chữ**, **Ngày giờ**, **Trạng thái (true/false)** hoặc **Nhãn**. Cột kiểu chữ có thể thêm dòng phụ, ví dụ `username` hoặc `@{username} · {email}`.
5. Mục **Hiển thị**: **Tiêu đề**, **Hiện header (tiêu đề, mô tả, tìm kiếm)**, **Mô tả dưới tiêu đề**, **Số dòng mỗi trang**, **Làm mới**, **Hiện ô tìm kiếm**, **Chiều cao dòng**, **Cỡ chữ**.

Xóa cột bằng nút **Xóa cột** ở cuối dòng của cột.

## Lặp danh sách (Repeater)

**Lặp danh sách** lặp các widget con một lần cho mỗi mục dữ liệu, ví dụ một thẻ thiết bị cho mỗi phần tử của danh sách.

1. Kéo **Lặp danh sách** vào màn hình.
2. Đặt các widget mẫu vào ô đầu tiên của khung (kéo thả widget vào ô có chữ "Kéo widget vào ô này để làm mẫu cho mỗi mục").
3. Mục **Dữ liệu**, **Nguồn dữ liệu** chọn một trong:
   - **Biến JSON**: gắn biến chứa mảng JSON vào **Biến danh sách**, ví dụ `[{"name":"Bơm 1"}]`.
   - **Database**: dùng mục kết nối, câu SQL như bảng dữ liệu; mỗi dòng kết quả là một mục.
   - **Field của item**: dùng khi Repeater nằm trong một Repeater khác, **JSON danh sách** là trường chứa danh sách, ví dụ `{{projects}}`.
4. Mục **Bố cục mục**: **Hướng xếp** (**Dọc**, **Ngang**, **Lưới** kèm **Số cột**), **Rộng mỗi mục**, **Cao mỗi mục**, **Khoảng cách**, **Số mục tối đa** (tối đa 200), **Chữ khi trống**.
5. Trong chữ và tham số hành động của widget mẫu, viết `{{tên_trường}}` để lấy giá trị của mục (hỗ trợ lồng như `{{motor.speed}}`, hay `{{values.0}}`) và `{{index}}` cho số thứ tự (bắt đầu từ 0). Trường không tồn tại thì thành chuỗi rỗng.

Ví dụ trong widget **Văn bản** mẫu:

```text
{{name}} - {{status}}
```

> [!TIP]
> Nếu thấy "Dữ liệu không phải mảng JSON", kiểm tra biến có đúng dạng mảng. Mảng số hoặc chữ đơn giản cũng được, mỗi phần tử lấy qua `{{value}}`.

## Sự cố thường gặp

- **Bảng Database báo "Bảng chưa có kết nối hoặc câu truy vấn"**: chọn **Kết nối** và nhập **Câu lệnh SQL**.
- **"Truy vấn chạy quá lâu và đã bị dừng"**: rút gọn câu lệnh, thêm điều kiện lọc hoặc giảm **Số dòng tối đa**.
- **Bảng tùy chỉnh không có dữ liệu động**: các ô chỉ tự cập nhật khi đã được gắn biến trong trình sửa bảng.

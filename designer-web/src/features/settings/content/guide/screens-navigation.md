Bài này hướng dẫn tạo và quản lý màn hình trong dự án, dùng màn hình khung (master) cho phần giao diện dùng chung, tạo popup, và điều hướng giữa các màn hình bằng nút bấm hoặc menu.

## Tạo và quản lý màn hình

Mở thanh bên trái, chọn tab **Màn hình**. Danh sách có thể lọc theo **Trang** / **Popup**, tìm bằng ô **Tìm màn hình...**, xem dạng lưới (ảnh thu nhỏ) hoặc danh sách.

Để tạo màn hình mới:

1. Bấm nút thêm (**Tạo màn hình**) ở đầu danh sách.
2. Nhập **Tên màn hình**, ví dụ `005 - Giám sát động cơ`.
3. Chọn **Độ phân giải** (nhóm **Desktop / HMI**, **Tablet**, **Mobile**). Độ phân giải được chọn lúc tạo.
4. Tùy chọn: **Mô tả**, **Giao diện** (**Theo dự án**, **Sáng** hoặc **Tối**) và **Màu nền**.
5. Tick **Đặt làm màn hình gốc (root)** nếu đây là màn hình mở đầu khi chạy dự án.
6. Bấm **Tạo màn hình**.

Trên mỗi màn hình trong danh sách có các thao tác **Nhân bản màn hình** và **Xóa màn hình** (xóa là xóa vĩnh viễn mọi widget trên đó; dự án phải còn ít nhất một màn hình). Có thể **Tạo nhóm** để gom các màn hình liên quan (ví dụ `Lò hơi 1`), kéo màn hình vào nhóm hoặc kéo để đổi thứ tự. Xóa nhóm thì các màn hình trong nhóm được giữ lại.

> [!NOTE]
> Màn hình gốc là màn hình duy nhất được đặt làm điểm bắt đầu; nếu màn hình đang là gốc thì ô tick bị khóa. Muốn đổi, mở màn hình khác và tick ô này.

## Cài đặt riêng của một màn hình

Bấm vào vùng trống của màn hình (không chọn widget nào), thanh thuộc tính sẽ hiện cài đặt của chính màn hình: **Tên màn hình**, **Màu nền**, **Ảnh nền**, **Lưới & Căn chỉnh** và mục **Khung & hiển thị khi vận hành**:

| Trường | Ý nghĩa |
| --- | --- |
| **Giao diện** | **Theo dự án**, **Sáng** hoặc **Tối** riêng cho màn hình |
| **Màn hình khung (master)** | Chọn màn hình khung dùng chung (xem mục sau) |
| **Co giãn theo cửa sổ** | **Vừa khít (giữ tỉ lệ)**, **Vừa chiều ngang (cuộn dọc)**, **Kéo giãn lấp đầy**, **Kích thước thật (có thanh cuộn)** |

Chế độ co giãn quyết định màn hình lấp đầy cửa sổ trình duyệt thế nào khi chạy. Với popup, hai trường **Màn hình khung** và **Co giãn theo cửa sổ** không có.

## Màn hình khung (master)

Phần giao diện lặp lại ở nhiều màn hình như header, menu, thanh báo động hay popup dùng chung nên vẽ một lần ở màn hình khung.

1. Tạo một màn hình (ví dụ "Khung chung") và vẽ header, **Menu điều hướng**... trên đó.
2. Mở màn hình cần dùng khung, bấm nền trống, vào **Khung & hiển thị khi vận hành**.
3. Ở **Màn hình khung (master)** chọn màn hình khung vừa tạo (chọn **Không dùng** để gỡ).

Khi vận hành và khi xem trước, widget của màn hình khung được vẽ bên dưới màn hình hiện tại. Trong trình thiết kế, chúng hiện mờ phía dưới và không chọn được, để bạn thiết kế nội dung ăn khớp. Muốn sửa phần dùng chung, mở chính màn hình khung và sửa ở đó.

Giới hạn: chỉ một cấp (màn hình đã dùng khung thì không làm khung cho màn hình khác, và màn hình không tự làm khung của chính nó), và popup không dùng khung. Nếu màn hình khung bị xóa, ô chọn báo **Không tìm thấy màn hình**.

## Popup

Popup là màn hình hiện lên trên màn hình khác, thường dùng cho bảng điều khiển thiết bị (faceplate).

1. Khi tạo màn hình, tick **Màn hình popup (mở bằng hành động, không phải đích điều hướng)**. Loại màn hình này không đổi được sau khi tạo.
2. Vẽ nội dung popup như màn hình thường. Bấm nền trống, mục **Popup** có:
   - **Tiêu đề popup**.
   - **Vị trí**: **Giữa màn hình** hoặc **Tọa độ màn hình** (nhập X, Y).
   - **Màu lớp nền tối** (lớp phủ phía sau popup).
   - **Nhấp nền tối để đóng**.
3. Ở màn hình cần mở popup, gán hành động **Mở popup** cho một nút (xem mục điều hướng bên dưới). Trong popup đặt nút với hành động **Đóng popup** để người vận hành đóng lại.

Khi hành động **Mở popup** được chọn, mục **Tham số popup (faceplate)** cho phép chọn biến hiển thị trong popup. Nhập **Tiền tố thiết bị** (ví dụ `P101_`) rồi bấm **Tự điền** để gán biến theo tên, hoặc chọn từng biến. Nhờ vậy một popup dùng chung cho nhiều thiết bị.

> [!TIP]
> Nếu danh sách popup trống, hãy tạo một màn hình loại popup trước, rồi quay lại thêm hành động **Mở popup** cho nút.

## Điều hướng bằng nút bấm

Với widget có sự kiện (ví dụ **Nút bấm**), chọn widget và mở mục **Hành động** ở tab **Thiết kế**:

1. Bấm **Thêm hành động** (sự kiện mặc định là **Khi nhấn**).
2. Trong nhóm **Điều hướng** chọn **Mở màn hình**, **Mở popup** hoặc **Đóng popup**.
3. Với **Mở màn hình**, chọn **View đích** là màn hình cần chuyển tới (màn hình đang thiết kế hiện kèm chữ "(hiện tại)"). Với **Mở popup**, chọn **Popup đích**.

Có thể xếp nhiều hành động nối tiếp nhau trong một sự kiện. Chi tiết về sự kiện và script xem [Sự kiện và script](guide:events-scripts).

## Menu điều hướng

Widget **Menu điều hướng** (nhóm **Bố cục**) là menu dọc các màn hình; mục của màn hình đang mở được tô sáng và nhánh của nó tự mở. Rất hợp để đặt trong màn hình khung.

1. Kéo **Menu điều hướng** lên màn hình.
2. Trong mục **Mục menu** bấm **Thêm mục** cho mỗi màn hình cần có trong menu.
3. Với mỗi mục, đặt **Nhãn**, **Icon** và **Mở màn hình** (màn hình đích). Bấm **Thêm mục con** để tạo nhánh; **Mục con** có hai kiểu: **Mở khi ở màn hình của nhánh** hoặc **Luôn mở**. Có thể bật **Đường kẻ phía trên** để ngăn nhóm.
4. Đổi thứ tự mục bằng nút đưa lên / đưa xuống và xóa mục bằng nút xóa ở cuối dòng.
5. Chỉnh giao diện ở các mục **Dòng**, **Chữ**, **Mục đang chọn** (màu nền, màu chữ, màu vạch trái), **Chấm số và nhãn**, **Đường kẻ**.

**Xem như đang ở màn hình** chỉ dùng trong trình thiết kế, để xem trước mục nào được tô sáng; khi chạy menu tự theo màn hình đang mở. Số mục có giới hạn tối đa (hiện thông báo "Tối đa N mục").

## Khung màn hình

Widget **Khung màn hình** (nhóm **Bố cục**) hiện một màn hình khác của dự án ngay trong một khung, rất tiện làm giao diện nhiều trang trong một màn hình.

1. Kéo **Khung màn hình** lên màn hình và chỉnh kích thước.
2. Ở mục **Trang**, bấm **Thêm trang**; mỗi trang gồm **Giá trị**, **Màn hình** và **Nhãn**.
3. Gắn một biến vào **Giá trị chọn trang** (mục dữ liệu). Khi biến bằng **Giá trị** của trang nào thì khung hiện màn hình của trang đó.
4. Đặt **Màn hình mặc định** cho trường hợp chưa khớp, và **Co giãn** (**Giữ tỉ lệ**, **Kéo giãn**, **Giữ kích thước**).

Nếu hai trang có cùng **Giá trị**, trang đầu tiên được dùng. **Giá trị xem trước** giúp bạn thử trang nào đó khi chưa gắn biến. Một màn hình không được nhúng lại chính nó, và số lớp lồng nhau bị giới hạn.

## Thành phần dùng chung (linked component)

Khi bạn đã **Lưu thành thành phần** một nhóm widget (menu chuột phải), mỗi lần chèn thành phần đó lên màn hình, các widget có thanh thông báo **Bản chèn của component ... · phiên bản N**. Khi thành phần gốc có phiên bản mới ("Component đã có phiên bản N") bạn có các nút:

- **Cập nhật bản này**.
- **Cập nhật cả N bản** (các bản chèn trên màn hình hiện tại).
- **Cập nhật trên các màn hình khác**.
- **Tách liên kết**: biến bản chèn thành widget bình thường, không còn theo thành phần gốc.

Cập nhật sẽ dựng lại bản chèn theo thành phần, giữ nguyên biến và vị trí; các chỉnh sửa tay bên trong sẽ bị thay. Nếu thành phần gốc đã bị xóa, thanh báo **Component gốc đã bị xóa**.

## Sự cố thường gặp

- **Menu không đổi màn hình khi bấm**: kiểm tra từng mục đã chọn **Mở màn hình** chưa.
- **Popup không có trong danh sách khi gán hành động**: màn hình đó phải được tạo với loại popup.
- **Không chọn được màn hình khung**: màn hình đó đã dùng khung khác, hoặc là popup.

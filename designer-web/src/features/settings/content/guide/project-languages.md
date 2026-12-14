Bài này hướng dẫn cho một dự án chạy nhiều ngôn ngữ: thêm ngôn ngữ, nhập bản dịch vào **Từ điển dự án**, dùng khóa `{t.key}` trong chữ trên widget và trong script, và cho người vận hành đổi ngôn ngữ ngay trên màn hình.

> [!NOTE]
> Đây là ngôn ngữ của **màn hình SCADA** trong dự án. Ngôn ngữ giao diện của chính FineDesign (menu, nút) đổi riêng, xem [Tài khoản và tuỳ chọn cá nhân](guide:account).

## Ngôn ngữ của dự án

Mỗi dự án mới có sẵn bốn ngôn ngữ: **Tiếng Việt** (ngôn ngữ mặc định), **English**, **繁體中文** (`zh-TW`) và **简体中文** (`zh-CN`), cùng một từ điển khởi đầu gồm các từ thông dụng (đăng nhập, đăng xuất, trạng thái chạy/dừng...).

Ngôn ngữ mặc định là gốc: nội dung chữ bạn gõ khi thiết kế ở ngôn ngữ mặc định là nội dung nguồn, và dùng làm phương án dự phòng khi một ngôn ngữ thiếu bản dịch.

### Mở danh sách ngôn ngữ

1. Trong trình thiết kế, bấm biểu tượng **Ngôn ngữ dự án** ở dải biểu tượng bên trái.
2. Bảng bên hiện danh sách ngôn ngữ, ngôn ngữ mặc định có nhãn **Mặc định** và ngôi sao. Mỗi dòng cho biết số từ trong từ điển và mã ngôn ngữ.
3. Bấm biểu tượng **Sửa bảng dịch** (hình bảng) ở đầu bảng bên, hoặc bấm một dòng ngôn ngữ, để mở **Bảng ngôn ngữ**.

Người chỉ có quyền xem thì xem được nhưng không sửa được.

### Thêm ngôn ngữ

1. Bấm **Thêm ngôn ngữ** (dấu +).
2. Gõ vào ô **Tìm ngôn ngữ thế giới…** rồi chọn ngôn ngữ trong danh sách **Ngôn ngữ thế giới**. Ngôn ngữ đã có hiện nhãn **Đã có**.
3. Nếu ngôn ngữ không có trong danh sách, chọn **+ Nhập mã ngôn ngữ khác (Tùy chỉnh)**, nhập **Mã locale** (ví dụ `ja`, `pt-BR`) và **Tên hiển thị** (ví dụ "Tiếng Nhật"), rồi bấm **Lưu ngôn ngữ**.

### Đặt mặc định và xoá

- **Đặt mặc định**: bấm ngôi sao ở dòng ngôn ngữ (hoặc nút **Đặt mặc định** trong bảng). Hộp xác nhận cho biết mọi widget sẽ lấy nội dung của ngôn ngữ đó làm nội dung nguồn để dịch.
- **Xóa ngôn ngữ**: dùng nút xoá trên cột ngôn ngữ trong **Bảng ngôn ngữ**. Mọi bản dịch của ngôn ngữ đó (widget và từ điển) bị xoá theo.

> [!WARNING]
> Không xoá được ngôn ngữ mặc định. Cũng không xoá được ngôn ngữ mà một nút hoặc sự kiện **Đổi ngôn ngữ** vẫn chuyển sang. Hệ thống liệt kê các hành động đó, hãy gỡ hoặc đổi chúng trước.

## Từ điển dự án và khóa `{t.key}`

**Từ điển dự án** (trong **Bảng ngôn ngữ**) là bảng các từ dùng chung: mỗi dòng có một **Khóa** và nội dung theo từng ngôn ngữ. Cách làm này giúp dịch một lần, dùng ở nhiều widget và nhiều màn hình.

### Thêm và sửa từ

1. Mở **Bảng ngôn ngữ**.
2. Ở dòng trống cuối bảng (**Thêm khóa mới…**), nhập **Khóa**. Khóa bắt đầu bằng chữ cái hoặc `_`, chỉ gồm chữ, số, `_`, `-`, `.` (ví dụ `start_pump`) và không được trùng.
3. Nhập nội dung ở mỗi cột ngôn ngữ.
4. Thay đổi được lưu tự động; trạng thái hiện ở góc trên: **Có thay đổi chưa lưu**, **Đang lưu…**, **Đã lưu từ điển.** Khóa sai hoặc trùng sẽ không được lưu cho tới khi sửa.

Các công cụ khác:

- Ô **Tìm theo...** lọc theo khóa hoặc nội dung. Khi đang tìm, không kéo đổi thứ tự được.
- Kéo tay cầm đầu dòng để đổi thứ tự khóa.
- Tích chọn nhiều dòng rồi dùng **AI dịch đã chọn** để dịch tự động sang các ngôn ngữ còn thiếu, hoặc **Xóa đã chọn**. Nút **AI dịch** ở từng dòng chỉ dịch dòng đó. Kết quả hiện trong bảng; chờ trạng thái **Đã lưu từ điển.**
- Dòng có thể được gắn thẳng vào widget đang chọn bằng nút **Gắn khóa ... vào widget đang chọn** (xem dưới).

### Dùng khóa trong chữ trên widget

Viết khóa vào nội dung chữ theo dạng `{t.khóa}`:

```
{t.start_pump}
```

1. Chọn widget có chữ (văn bản, nút, nhãn, tiêu đề, gợi ý nhập, mô tả, chú thích).
2. Gõ `{t.start_pump}` vào ô nội dung. Có thể trộn với chữ thường, ví dụ `Máy bơm: {t.start_pump}`.
3. Hoặc mở **Bảng ngôn ngữ**, chọn đúng một widget trên canvas rồi bấm nút gắn khóa ở dòng từ điển tương ứng. Hệ thống chèn `{t.khóa}` vào chữ chính của widget.
4. Khóa nằm trong chữ hiện thành chip; bấm vào chip, hoặc `Alt+Enter` khi con trỏ nằm trong khóa, để mở dòng đó trong bảng ngôn ngữ.

Khi chạy, `{t.khóa}` được thay bằng chữ của ngôn ngữ đang chọn. Nếu ngôn ngữ đó trống, dùng chữ ngôn ngữ mặc định, nếu vẫn trống thì hiện chính tên khóa. Khóa không có trong từ điển được giữ nguyên `{t.khóa}` trên màn hình để bạn nhận ra lỗi gõ.

> [!TIP]
> Khi canvas đang ở một ngôn ngữ thiết kế không phải mặc định, khóa chỉ được gắn vào bản dịch của ngôn ngữ đó. Chuyển về ngôn ngữ mặc định để gắn cho mọi ngôn ngữ.

### Dùng khóa trong script

Chữ do script đặt cho widget cũng phân giải `{t.khóa}` như chữ nhập trong thiết kế, theo ngôn ngữ đang chạy:

```js
ctx.widget('status').setText('{t.status_stopped}')
```

Dùng cách này thay vì tự ghép chữ tiếng Việt trong script, để đổi ngôn ngữ vẫn hiển thị đúng. Xem [Sự kiện và script](guide:events-scripts).

## Chọn ngôn ngữ khi thiết kế

Ở thanh công cụ nổi phía dưới canvas có nút **Ngôn ngữ thiết kế** (**Đổi ngôn ngữ thiết kế**). Chọn ngôn ngữ để xem và sửa chữ của widget trong ngôn ngữ đó. Chữ bạn nhập khi đang ở ngôn ngữ khác sẽ chỉ lưu cho ngôn ngữ ấy. Xem [Làm quen trình thiết kế](guide:designer-tour).

## Cho người vận hành đổi ngôn ngữ

### Widget Chọn ngôn ngữ

1. Thêm widget **Chọn ngôn ngữ** (nhóm **Điều khiển**) vào màn hình.
2. Khi chạy ở Runtime hoặc xem trước, bấm vào biểu tượng ngôn ngữ để chọn trong danh sách ngôn ngữ của dự án.
3. Trong trình thiết kế, widget chưa dùng được và hiện gợi ý "Bật Simulator hoặc Preview để chọn ngôn ngữ".

### Nút hoặc sự kiện Đổi ngôn ngữ

Ở phần sự kiện của một nút, thêm hành động **Đổi ngôn ngữ** (nhóm hệ thống) và chọn ngôn ngữ đích. Nếu dự án chưa có ngôn ngữ nào, hộp chọn báo cần thêm ngôn ngữ trước.

### Runtime chọn ngôn ngữ nào?

Runtime lần lượt thử: tham số `?lang=` trên đường dẫn, ngôn ngữ người dùng đã chọn lần trước (nhớ trong trình duyệt), rồi ngôn ngữ của trình duyệt, và dùng ngôn ngữ đầu tiên khớp trong dự án (nếu không khớp thì dùng ngôn ngữ mặc định). Ví dụ:

```
?lang=en
```

## Sự cố thường gặp

- **Chữ hiện nguyên `{t.khóa}`**: khóa chưa có trong từ điển hoặc gõ sai. Mở từ điển để thêm hoặc sửa.
- **Ngôn ngữ mới hiện tiếng Việt**: ngôn ngữ đó chưa có bản dịch nên dùng ngôn ngữ mặc định. Nhập bản dịch hoặc dùng **AI dịch**.
- **Báo thiếu ngôn ngữ đích khi dịch AI**: cần thêm ít nhất một ngôn ngữ ngoài ngôn ngữ mặc định.
- **Không xoá được ngôn ngữ**: xem cảnh báo ở trên.

Bài này hướng dẫn gắn biến (tag) cho widget để giá trị thời gian thực hiện lên màn hình, đổi màu theo trạng thái, và ghi ngược giá trị xuống thiết bị. Bạn cần có sẵn biến trong dự án (xem [Tổng quan kết nối và tag](guide:connections-overview)).

## Gắn biến cho một widget

Có ba cách, chọn cách nào tiện nhất:

1. **Kéo biến thả lên widget**: mở tab **Quản lý biến** ở thanh bên trái, kéo một biến thả lên widget trên vùng vẽ. Biến được gắn cho thuộc tính chính của widget.
2. **Kéo biến thả lên nền trống**: FineDesign tạo luôn một widget hiển thị biến đó (biến kiểu bool thành đèn trạng thái, các kiểu khác thành ô Văn bản hiện giá trị). Kéo nhiều biến cùng lúc thì tạo thành một cột.
3. **Dùng tab Dữ liệu**: chọn widget, mở tab **Dữ liệu** của thanh thuộc tính (nhóm **Liên kết biến**). Mỗi dòng là một thuộc tính của widget (ví dụ **Giá trị**, **Văn bản**, **Màu**, **Hiển thị**, **Vô hiệu hoá**). Bấm **Chọn biến** ở dòng cần gắn rồi chọn biến trong danh sách (có ô **Tìm kiếm biến...**).

Nếu hộp chọn báo "Dự án chưa có biến", hãy tạo biến trước ở tab **Quản lý biến**.

Trên mỗi dòng đã gắn biến có các nút:

| Nút | Tác dụng |
| --- | --- |
| Tên biến | Bấm để **Đổi biến** của thuộc tính này |
| **Ép giá trị biến** | Ép giá trị để thử giao diện ngay trong trình thiết kế (xem bên dưới) |
| **Bỏ gắn biến** | Gỡ liên kết |
| **Xử lý giá trị** / **Sửa** | Mở bảng biến đổi giá trị |

Mỗi thuộc tính chỉ gắn được một biến. Nếu có dòng ghi "Không dùng: thuộc tính này đã gắn biến khác" thì hãy bỏ dòng đó.

### Ghi giá trị ngược về biến

Với widget điều khiển (công tắc, ô nhập liệu, thanh trượt...), bật **Ghi giá trị về biến khi người dùng thao tác** để người vận hành đổi được giá trị. Liên kết khi đó thành chế độ 2 chiều (đọc và ghi).

> [!WARNING]
> Chỉ ghi được khi biến cho phép ghi (không phải chỉ đọc). Giá trị ghi đi thẳng xuống thiết bị, hãy kiểm tra kỹ biến và giá trị. Quy tắc ánh xạ và định dạng văn bản không ghi ngược xuống biến được.

### Ép giá trị để thử

Bấm **Ép giá trị biến**, nhập **Giá trị ép** rồi **Áp dụng** để xem widget phản ứng thế nào mà không cần thiết bị thật. Giá trị ép chỉ áp dụng trong trình thiết kế, không ghi xuống PLC. Thanh dưới vùng vẽ hiện số giá trị đang ép; bấm vào để **Bỏ ép tất cả giá trị**.

## Biến đổi giá trị

Bấm **Xử lý giá trị** (hoặc **Sửa** nếu đã có) ở một dòng để mở hộp **Hiển thị theo giá trị tag**. Câu hỏi "Bạn muốn làm gì?" cho bạn chọn:

- **Hiển thị số và đơn vị**: đặt **Số chữ số sau dấu phẩy** và mẫu hiển thị, ví dụ `{value} °C` (`{value}` là giá trị của biến).
- **Quy đổi giá trị**: ví dụ biến trả về 0 đến 1000, bạn muốn hiện 0 đến 100. Nhập **Tag: từ**, **Tag: đến**, **Hiển thị: từ**, **Hiển thị: đến**; có thể đặt giới hạn nhỏ nhất, lớn nhất và hệ số nhân.
- **Theo điều kiện**: bảng điều kiện (Bằng, Khác, Lớn hơn, Nhỏ hơn...) được xét từ trên xuống, dòng khớp đầu tiên quyết định kết quả; có ô cho kết quả khi không khớp.
- **Tính bằng công thức**: `value` là giá trị biến đang gắn, `quality` là chất lượng dữ liệu. Thêm biến phụ để dùng tên `a`, `b`... Ví dụ: `value * 2` hoặc `value && !a`.
- **Đảo Bật ↔ Tắt** cho giá trị bool.

Các mục có dấu chấm đang áp dụng cùng lúc, theo thứ tự: công thức, quy đổi và làm tròn, điều kiện, mẫu hiển thị. Ô **Thử giá trị tag** cho xem **Kết quả** ngay tại hộp thoại mà không ghi ra PLC.

## Đổi màu theo biến

Với thuộc tính màu (màu chữ, màu nền, màu viền, màu icon, **Màu**...), dòng binding có sẵn bảng đổi màu gọn. Khi vừa gắn biến, FineDesign chọn sẵn kiểu phù hợp với kiểu dữ liệu của biến:

| Kiểu đổi màu | Dùng cho | Cách đặt |
| --- | --- | --- |
| **Bật / Tắt** | Biến bool | Chọn màu cho **Bật** và **Tắt** |
| **Theo ngưỡng** | Biến số | Mỗi dòng là một ngưỡng và màu; **Còn lại** là màu khi không vượt ngưỡng nào. Bấm **Thêm ngưỡng** để thêm dòng |
| **Theo trạng thái** | Biến chữ hoặc mã trạng thái | Mỗi dòng là một giá trị và màu; bấm **Thêm trạng thái** để thêm dòng |

Có thể chọn màu từ bảng màu hoặc nhập mã HEX, ví dụ `#22c55e` (RGB, RGBA cũng được). Ví dụ gợi ý trong chương trình: giá trị từ 80 trở lên màu `#f59e0b`, từ 95 trở lên màu `#ef4444`. Bấm **Nâng cao** để mở đầy đủ bảng quy tắc.

## Văn bản có chèn giá trị biến

Widget **Văn bản** cho phép trộn chữ với nhiều biến:

1. Chọn widget **Văn bản**, mở tab **Thiết kế**, mục **Nội dung**.
2. Gõ chữ; bấm nút **{ + }** (**Chèn biến từ tag**) để chèn một biến, rồi chọn tag cho biến đó (**Chọn tag**).
3. Xem kết quả ở dòng **Xem trước**.

Trong nội dung, biến viết dạng `{{tên}}` (tên chỉ gồm chữ không dấu, số và `_`, không bắt đầu bằng số). Có thể thêm bộ lọc sau dấu `|`:

```text
Nhiệt độ: {{temp | fixed:1}} °C
Trạng thái: {{run | bool:"Chạy":"Dừng"}}
Mức bồn: {{level | fixed:0 | fallback:"--"}} %
```

| Bộ lọc | Ý nghĩa |
| --- | --- |
| `fixed:n` | Làm tròn n chữ số thập phân (0 đến 10), giữ số 0 cuối |
| `bool:"A":"B"` | Chữ A khi đúng hoặc 1, chữ B khi sai hoặc 0 |
| `fallback:"chữ"` | Chữ hiển thị khi chưa có giá trị, chất lượng xấu hoặc sai kiểu (đặt cuối cùng) |

Bấm **Trợ giúp cú pháp biến** để xem và **Chèn** các mẫu có sẵn. Muốn hiện nguyên văn `{{`, viết `\{{`. Nội dung tối đa 4000 ký tự và 50 biến. Biến chưa có dữ liệu hiện `--`. Bấm **Chuyển về văn bản tĩnh** nếu không cần gắn biến nữa.

> [!TIP]
> Với biến số trả mã trạng thái (1 là chạy, 2 là lỗi...), dùng **Bảng giá trị** (**Dùng bảng giá trị**): mỗi dòng gồm **Giá trị tag** và **Chữ hiển thị**, kèm dòng **Giá trị khác** cho các trường hợp còn lại.

Văn bản gắn biến theo cách cũ (liên kết trực tiếp với một tag) vẫn chạy bình thường. Bấm **Chuyển sang template** nếu muốn chuyển sang cách mới; hộp thoại sẽ liệt kê những điểm hiển thị khác đi (ví dụ hệ số, offset và quy tắc ánh xạ bị bỏ).

## Liên kết biến hàng loạt

Dùng khi có nhiều widget giống nhau cần gắn lần lượt các biến khác nhau, ví dụ 30 đèn LED với `Tag0001` đến `Tag0030`.

1. Chọn các widget (không tính khung chứa).
2. Bấm chuột phải, chọn **Liên kết biến hàng loạt**.
3. Chọn **Thứ tự widget**: **Theo vị trí (hàng, rồi cột)**, **Theo lớp** hoặc **Theo tên**.
4. Nhập **Lọc biến** (chuỗi cần chứa, hoặc `/biểu thức chính quy/`), chọn **Thứ tự biến** (**Theo tên (tự nhiên)**, **Theo địa chỉ**, **Như danh sách**) và, nếu cần, **Bỏ qua N biến đầu**.
5. Xem dòng tóm tắt "N widget · N biến khớp · N cặp sẽ được liên kết" và bảng xem trước, có thể bật **Đổi tên widget theo tên biến**.
6. Bấm **Liên kết N widget**.

Nếu cần tạo luôn các bản sao (ví dụ một thẻ gồm nhãn, giá trị, đèn cho từng biến), dùng **Nhân bản theo danh sách biến** trong cùng menu chuột phải.

## Lưu ý

- Hiệu ứng động (nhấp nháy, quay, di chuyển...) theo biến nằm ở phần **Hiệu ứng động** của tab **Dữ liệu**; hiệu ứng chạy khi **Xem trước** và Runtime, trên vùng vẽ widget đứng yên.
- Nếu một biến bị xóa, dòng liên kết báo **Không tìm thấy tag**; hãy chọn lại biến khác.
- Muốn thử toàn bộ màn hình với dữ liệu giả, xem [Giả lập và xem trước](guide:simulator-preview).

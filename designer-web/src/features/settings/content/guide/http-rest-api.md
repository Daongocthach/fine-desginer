Bài này hướng dẫn soạn, thử và lưu các request HTTP thành **hàm REST** của dự án, rồi dùng chúng trong script hoặc làm nguồn dữ liệu cho bảng HTTP.

## Hàm REST là gì

Một hàm REST là một request HTTP đã lưu (phương thức, URL, header, body, xác thực) và đặt tên. Hàm thuộc về dự án; bạn gọi nó bằng tên trong script của widget:

```js
await ctx.api("get_product", { id: 12 })
```

Bên trong, hàm được lưu như một nguồn dữ liệu kiểu HTTP API của dự án. Request luôn do **máy chủ FineDesign** gửi đi, không phải trình duyệt, nên không vướng CORS. Mỗi request chờ tối đa 10 giây và nhận phản hồi tối đa 2 MB.

> [!NOTE]
> Trang `/api-docs` trong thanh điều hướng hệ thống hiện chỉ là trang giữ chỗ "đang xây dựng", chưa có tính năng. Mọi thao tác REST API làm trong tab **REST API** của Designer.

## Soạn request

1. Trong Designer, chọn tab **REST API** ở thanh bên trái.
2. Bấm dấu **+** (**Request mới**). Cửa sổ **REST API** mở ra.
3. Chọn **Phương thức** (GET, POST, PUT, DELETE), nhập **URL** (phải bắt đầu bằng `http://` hoặc `https://`).
4. Điền các tab bên dưới nếu cần, rồi bấm **Gửi** để xem phản hồi.

| Tab | Dùng để |
|---|---|
| **Params** | Tham số query, mỗi dòng gồm **Khoá**, **Giá trị** và công tắc **Bật** |
| **Headers** | Header gửi kèm. Tên chỉ gồm chữ, số, `-`, `_`; tối đa 20 header |
| **Body** | **Kiểu body**: **none**, **raw (JSON/Text)** (có nút **Format JSON**), **form-data**, **x-www-form-urlencoded**. GET không có body. form-data chỉ gửi text, không upload file |
| **Auth** | **Kiểu xác thực**: **Không** hoặc **Bearer token** (xem bên dưới) |
| **Biến** | Giá trị thử cho các biến `{{ten}}` trong URL, header, body |

Phần **Phản hồi** hiện **Trạng thái**, **Thời gian**, **Kích thước**, cùng hai tab **Body** và **Headers**.

### Biến trong request

Đặt tên biến trong URL, header hoặc body theo mẫu `{{ten_bien}}` (chữ, số, `_`, không bắt đầu bằng số). Tab **Biến** liệt kê các biến tìm thấy; giá trị bạn nhập ở đó chỉ dùng khi bấm **Gửi**, không lưu vào hàm. Trong script, truyền giá trị thật: `ctx.api("tên", { ten_bien: giá_trị })`.

## Lưu thành hàm

1. Bấm **Lưu** (request chưa lưu sẽ hỏi tên) hoặc **Lưu thành…** để tạo bản sao.
2. Trong hộp **Lưu request thành hàm**, nhập **Tên hàm** (ví dụ `get_product`; duy nhất trong dự án) và **Mô tả** tuỳ chọn.
3. Bấm **Lưu**. Thông báo **Đã tạo hàm "..."** xuất hiện.

Khung **Gọi trong script** của cửa sổ có sẵn đoạn mã gọi hàm kèm nút **Sao chép**. Xóa hàm bằng **Xoá hàm**. Danh sách hàm ở thanh bên có ô tìm theo tên hoặc URL và nút **Làm mới**.

Nếu bạn chỉ có quyền xem, thanh bên báo **Chỉ xem: cần quyền chỉnh sửa để gửi hoặc lưu request.**

## Xác thực Bearer

Dùng khi API cần access token.

1. Tạo một biến nội bộ kiểu chuỗi để giữ token (nút **Tạo biến** ngay trong tab **Auth**, hoặc xem [Biến nội bộ, xem và ép giá trị tag](guide:variables-tags)).
2. Ở tab **Auth**, chọn **Bearer token** và chọn biến ở **Biến chứa token**. Khi biến có giá trị, request gửi kèm header `Authorization: Bearer ...`; trạng thái hiện **Đã có token** hoặc **Chưa có token**.
3. **Hàm đăng nhập**: hàm REST đã lưu, chạy khi chưa có token hoặc khi gặp lỗi 401.
4. **Hàm refresh (tuỳ chọn)**: thử trước hàm đăng nhập khi gặp 401.
5. Trong hàm đăng nhập, dùng mục **Lưu vào biến**: nhập **Đường dẫn JSON** (ví dụ `access_token`) và chọn **Biến** (ví dụ `api_token`). Sau mỗi lần gọi thành công, giá trị được ghi vào biến. Tối đa 10 dòng.

## Dùng hàm REST làm nguồn dữ liệu bảng

Widget bảng HTTP đọc danh sách từ một hàm REST dùng phương thức **GET** hoặc **POST**. Chọn hàm ở mục **Nguồn dữ liệu** → **HTTP API** trong bảng thuộc tính của widget, rồi **Thêm cột** và nhập đường dẫn giá trị cho từng cột. Xem [Bảng dữ liệu](guide:tables).

Hàm dùng PUT hoặc DELETE không làm nguồn dữ liệu được (**Hàm này dùng PUT hoặc DELETE nên không phải tag**); chúng chỉ để gọi từ script.

## Sự cố thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| **URL phải bắt đầu bằng http:// hoặc https://** | Nhập đủ giao thức. |
| **Không gửi được request** | Máy chủ FineDesign không tới được địa chỉ đó (mạng, DNS), hoặc quá 10 giây không phản hồi. Địa chỉ phải truy cập được từ máy chủ, không phải từ máy bạn. |
| **Đã có hàm REST tên này trong dự án** | Đặt tên khác. |
| **Header không hợp lệ: ...** | Sửa tên header, bỏ xuống dòng, giữ tối đa 20 header. |
| **Body không phải JSON hợp lệ, không thể format.** | Sửa cú pháp JSON trước khi bấm **Format JSON**. |
| **Không đọc được giá trị biến** ở tab **Auth** | Biến token không tồn tại hoặc không đọc được; chọn lại biến. |
| **HTTP API không trả về danh sách.** trong widget bảng | Phản hồi của hàm không phải mảng JSON; kiểm tra lại URL hoặc dùng API khác. |

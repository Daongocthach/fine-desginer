Trợ lý AI nằm ngay trong trình thiết kế: bạn mô tả bằng lời (hoặc dán ảnh mẫu), Trợ lý dựng màn hình, sắp xếp widget và đề xuất thay đổi để bạn áp dụng lên canvas.

## Mở Trợ lý

1. Mở một dự án trong Designer.
2. Ở thanh bên trái, chọn tab **Trợ lý AI** (tooltip: **Trợ lý AI thiết kế**).
3. Khung chat **Trợ lý Thiết kế AI** hiện ra, phía trên ghi tên màn hình hiện tại và số tiện ích.
4. Gõ yêu cầu vào ô **Hỏi Trợ lý thiết kế…**. Nhấn `Enter` để gửi, `Shift+Enter` để xuống dòng.

Nếu thấy nhãn **Chưa kết nối AI**, máy chủ chưa kết nối được nhà cung cấp AI. Xem [Bảng điều khiển AI (9Router)](guide:ai-router).

## Quy tắc quan trọng về tag (biến)

> [!WARNING]
> Trợ lý chỉ gắn dữ liệu cho những biến mà **bạn gọi tên rõ ràng** trong yêu cầu. Nó không tự đoán biến. Nếu tên không có hoặc khớp nhiều biến, Trợ lý sẽ hỏi lại thay vì chọn bừa.

Vì vậy:

- Muốn gắn dữ liệu, hãy ghi đúng tên biến (không phân biệt hoa thường, dấu), ví dụ `P101_Run`, `Tank1_Level`.
- Nếu bạn không nêu tên biến, Trợ lý dựng giao diện với giá trị giữ chỗ, chưa gắn dữ liệu; bạn gắn sau thủ công hoặc nhắn lại kèm tên biến.
- Trong khung chat, Trợ lý không tự tạo, đổi tên hay xoá biến. Muốn quản lý biến hàng loạt, dùng lệnh nhanh (mục cuối bài) như `/doiten`, `/xoatagthua` hoặc dùng [MCP](guide:mcp-connect).

## Ví dụ yêu cầu hiệu quả

| Mục đích | Ví dụ |
|---|---|
| Dựng màn hình mới | `Tạo màn hình giám sát máy bơm gồm tiêu đề, 2 bơm và 1 bồn chứa` |
| Gắn dữ liệu có tên rõ | `Gắn Tank1_Level vào widget bồn chứa, hiển thị đơn vị %` |
| Chỉnh bố cục | `Sắp xếp 4 đồng hồ đang chọn thành một hàng đều nhau` |
| Điều hướng | `Thêm nút "Màn hình chính" ở góc trên trái, bấm thì mở màn hình Overview` |
| Liên kết/tạo màn hình | `Tạo thêm một màn hình Cảnh báo và thêm nút chuyển qua lại với màn hình này` |
| Thiết kế từ ảnh | Dán ảnh mẫu rồi gõ `Thiết kế giao diện theo ảnh tham chiếu` |

Mẹo để kết quả tốt hơn:

- Chọn widget trên canvas trước khi nhắn: Trợ lý sẽ sửa đúng những widget đang chọn (hiện ở ô **Sửa**; bấm **Bỏ chọn tất cả** để bỏ).
- Mô tả từng bước nhỏ, nhắn tiếp để chỉnh thay vì một yêu cầu quá dài.
- Với màn hình mới, nêu rõ số lượng thiết bị và tên biến cần gắn.

## Chế độ làm việc

Nút chuyển chế độ nằm cạnh ô nhập:

| Chế độ | Cách hoạt động |
|---|---|
| **Tạo nhanh** | AI thiết kế và áp dụng ngay lên canvas. Nhấn `Ctrl/⌘+Z` để hoàn tác (hoặc nút **Hoàn tác** trong khung chat). |
| **Thảo luận** | AI thảo luận kế hoạch và bố cục với bạn trước. Khi đồng ý, bấm **Bắt đầu thiết kế**. Có thể bấm **Điều chỉnh kế hoạch** để sửa. |

Trong **Cấu hình AI** có tuỳ chọn **Khi tạo màn hình mới, AI đưa dàn ý để duyệt trước khi dựng**: khi bật, bạn thấy dàn ý và chọn **Dựng theo dàn ý** hoặc **Sửa dàn ý**.

### Xem trước và áp dụng đề xuất

Khi Trợ lý có đề xuất cần duyệt, bấm **Xem đề xuất**. Hộp **Xem trước đề xuất AI** liệt kê số thao tác (Thêm, Sửa, Xóa), màn hình mới, thay đổi từ điển dự án và thay đổi biến. Sau đó:

1. Kiểm tra nội dung.
2. Bấm **Áp dụng N thao tác** để đưa vào canvas, hoặc **Bỏ đề xuất** để huỷ.

> [!NOTE]
> Đề xuất có xoá biến (ví dụ từ `/xoatagthua`) luôn cần bạn duyệt trước khi áp dụng. Chỉ biến không được màn hình nào dùng mới bị xoá.

## Ảnh tham chiếu

- Bấm **Tải ảnh lên**, kéo thả ảnh vào khung, hoặc dán bằng `Ctrl/⌘+V`.
- Hỗ trợ PNG, JPEG, WebP; mỗi ảnh tối đa 10 MB; tối đa 3 ảnh cho mỗi tin nhắn.
- Ảnh được thu nhỏ trước khi gửi. Ảnh quá nhiều chi tiết sẽ bị từ chối (hãy chọn ảnh nhỏ hơn).
- Bấm vào ảnh đính kèm để phóng to. Để dựng lại từ ảnh, chọn model có nhãn **Vision**.

## Cuộc trò chuyện và hàng đợi

- **Cuộc trò chuyện mới** bắt đầu một cuộc khác; **Lịch sử trò chuyện** liệt kê các cuộc cũ để mở lại hoặc xoá. Xoá cuộc đang chạy sẽ dừng yêu cầu đó.
- Khi Trợ lý đang xử lý, bạn vẫn nhắn tiếp được: yêu cầu mới vào **hàng đợi** (`Enter`). Nút tia chớp (**Dừng tác vụ hiện tại và gửi ngay**) dừng việc đang chạy và gửi ngay.
- Mỗi yêu cầu tối đa 8000 ký tự.

## Cấu hình AI

Bấm biểu tượng **Cấu hình AI** để mở hộp **AI Design Studio**:

| Mục | Ý nghĩa |
|---|---|
| **Kết nối AI** | Trạng thái **AI sẵn sàng** / **Mất kết nối**; có nút kiểm tra lại. |
| **Model thiết kế** | **Tự động · Khuyên dùng** hoặc chọn một model cụ thể. |
| **Hướng dẫn thiết kế** | Bật/tắt các chuyên môn AI ưu tiên: Bố cục & phân cấp, Thiết bị & ký hiệu, Ngôn ngữ thị giác, Cảnh báo & an toàn, Dữ liệu vận hành, Thiết kế từ ảnh. |
| **Dàn ý trước** | Bật/tắt dàn ý duyệt trước khi dựng màn hình mới. |

Bấm **Lưu cấu hình** để lưu, hoặc **Khôi phục mặc định** (nhấn lại để xác nhận).

## Lệnh nhanh

Gõ `/trogiup` để xem danh sách. Lệnh nhanh chạy ngay, không cần AI:

| Lệnh | Việc làm |
|---|---|
| `/kiemtra` | Chấm điểm màn hình, liệt kê lỗi bố cục, màu, đơn vị, widget chưa gắn tag |
| `/tagloi` | Rà soát biến: chưa dùng, trùng tên/địa chỉ, thiếu đơn vị |
| `/timtag <từ khoá>` | Tìm biến |
| `/xep <ngang\|doc\|luoi\|trai\|phai\|tren\|duoi\|giua\|…>` | Sắp xếp widget đang chọn |
| `/doiten <tìm> => <thay>` | Đổi tên biến hàng loạt |

Còn có `/gantag`, `/thietbi`, `/nhanban`, `/xoatagthua`: xem chi tiết trong `/trogiup`.

## Sự cố thường gặp

- **Trợ lý không gắn dữ liệu**: bạn chưa gọi tên biến, hoặc tên không khớp. Ghi đúng tên hoặc dùng `/timtag` để tra.
- **Chưa kết nối AI**: kiểm tra 9Router, xem [Bảng điều khiển AI (9Router)](guide:ai-router).
- Muốn điều khiển FineDesign từ công cụ AI bên ngoài (Claude Code, Codex…): xem [Kết nối MCP](guide:mcp-connect).

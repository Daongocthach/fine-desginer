Bài này giải thích hệ thống cảnh báo (báo động) của FineDesign: khai báo điều kiện báo động trên từng biến, hiển thị bằng widget, xác nhận báo động và chạy hành động khi báo động xuất hiện.

## Tổng quan

- Điều kiện báo động được khai báo **theo từng biến** (tag). Máy chủ kiểm tra các điều kiện này và lưu lịch sử **khi dự án đang chạy**.
- Báo động được xem ở tab **Cảnh báo** của Designer và hiển thị trên màn hình bằng widget **Danh sách cảnh báo**.
- Widget **Chi tiết cảnh báo** là một thẻ thông báo tĩnh bạn tự nhập chữ (xem phần dưới).

## Khai báo báo động cho một biến

1. Mở tab **Biến** ở thanh bên trái (**Quản lý biến**).
2. Bấm menu của biến, chọn **Cài đặt cảnh báo**. Hộp thoại **Báo động & lịch sử** hiện ra.
3. Ở mục **Báo động**, bấm **Thêm báo động** rồi điền:

| Trường | Ý nghĩa |
|---|---|
| **Điều kiện** | **Rất cao (≥)**, **Cao (≥)**, **Thấp (≤)**, **Rất thấp (≤)**, **Bật / true**, **Tắt / false**, **Bằng**, **Khác** |
| **Ngưỡng** / **Giá trị** | Ngưỡng với điều kiện số, hoặc giá trị so sánh với **Bằng** / **Khác** |
| **Vùng trễ** | Khoảng đệm để báo động không bật/tắt liên tục quanh ngưỡng |
| **Trễ (giây)** | Điều kiện phải duy trì bao lâu mới báo |
| **Mức** | **Khẩn cấp**, **Cao**, **Trung bình**, **Thấp** (mặc định **Cao**) |
| **Nội dung** | Thông điệp hiển thị (bắt buộc) |
| **Bật** | Tạm tắt báo động mà không xoá |

4. Bấm **Lưu**. Hệ thống báo **Đã lưu báo động và lịch sử**. Nếu thiếu nội dung hoặc ngưỡng/giá trị, hộp thoại báo **Báo động … cần nội dung và ngưỡng/giá trị.**

Một biến có thể có nhiều báo động (ví dụ **Cao** và **Rất cao**). Xoá một báo động bằng nút **Xóa báo động**.

Trong cùng hộp thoại, mục **Lưu lịch sử** lưu giá trị biến khi thay đổi (tối đa 1 lần/giây, tối thiểu 1 lần/phút) để vẽ xu hướng và báo cáo; **Ngưỡng thay đổi** đặt mức thay đổi tối thiểu để lưu giá trị mới (0 là mọi thay đổi). Xem [Biểu đồ và xu hướng](guide:charts).

> [!NOTE]
> Báo động chỉ được máy chủ kiểm tra khi dự án đang chạy. Khi dự án đã dừng, danh sách báo động không cập nhật.

## Tab Cảnh báo

Tab **Cảnh báo** ở thanh bên trái (**Cảnh báo / Alarm**) liệt kê báo động theo hai dạng **Đang có** và **Lịch sử**, với nút **Xác nhận** từng dòng và **Xác nhận tất cả**. Mỗi dòng có **Mức**, **Biến**, **Nội dung**, **Giá trị** và **Trạng thái**:

| Trạng thái | Ý nghĩa |
|---|---|
| **Đang báo** | Điều kiện báo động còn đúng |
| **Đã hết, chưa xác nhận** | Điều kiện đã hết nhưng chưa ai xác nhận |
| **Đã đóng** | Đã hết và đã được xác nhận |

## Widget Danh sách cảnh báo

Widget **Danh sách cảnh báo** hiển thị báo động trên màn hình vận hành. Hiện nó **không có trong thư viện Tiện ích** để kéo thả: nó xuất hiện trên màn hình khi [Trợ lý AI](guide:ai-agent-chat) tạo (ví dụ bạn yêu cầu thêm bảng cảnh báo vào màn hình). Khi đã có trên màn hình, chọn widget để chỉnh:

1. Ở nhóm **Báo động**, chọn **Nguồn dữ liệu**:
   - **Hệ thống báo động (server)**: lấy báo động đã khai báo ở trên.
   - **Dòng từ biến được gán**: lấy các dòng từ một biến JSON gán vào `rows`.
2. Với nguồn máy chủ, chọn **Hiển thị**: **Báo động đang có** hoặc **Lịch sử báo động**; đặt **Tiêu đề**.
3. Ở nhóm **Nâng cao** chỉnh **Số dòng tối đa** (1–1000, mặc định 200), **Cho phép vận hành xác nhận** và **Nhấp nháy báo động chưa xác nhận**.

Với nguồn máy chủ, bảng có các cột **Thời gian**, **Mức**, **Biến**, **Nội dung**, **Giá trị**, **Trạng thái**; dòng chưa xác nhận nhấp nháy và có nút **Xác nhận** (cùng **Xác nhận tất cả**). Với nguồn từ biến, cột là **Thời gian**, **Mức độ**, **Nguồn**, **Nội dung**; nếu chưa có dữ liệu, widget hiện **Chưa kết nối nguồn cảnh báo**.

> [!TIP]
> Báo động là chức năng của máy chủ, nên **Xem trước** và Runtime mới hiện báo động thật; trên canvas thiết kế widget hiển thị dữ liệu mẫu. Xem [Giả lập và xem trước](guide:simulator-preview).

## Widget Chi tiết cảnh báo

**Chi tiết cảnh báo** (nhóm **Dữ liệu** của thư viện) là thẻ gồm biểu tượng cảnh báo, tiêu đề, mức độ, nội dung và nguồn · thời gian. Nội dung do bạn nhập trong thanh thuộc tính:

- **Tiêu đề**, **Nội dung thông báo**, **Nguồn**, **Thời gian**, **Mức độ**.

Widget này không tự lấy dữ liệu từ hệ thống báo động; nó phù hợp để minh hoạ bố cục hoặc làm thẻ thông báo cố định. Để hiển thị báo động thật, dùng **Danh sách cảnh báo**.

## Hành động khi có báo động

- Sự kiện màn hình **Báo động xuất hiện** và **Báo động hết** chạy chuỗi hành động khi một báo động bật hoặc tắt; có thể lọc theo từng báo động cụ thể (để trống là mọi báo động). Lần quét đầu tiên khi mở màn hình không tính là thay đổi.
- Hành động **Xác nhận báo động** xác nhận mọi báo động chưa xác nhận (chỉ chạy ở Runtime/Xem trước); xong báo **Đã xác nhận … báo động**.
- Gắn tag báo động vào **Nhấp nháy** của chi tiết 3D hoặc hiệu ứng động để thiết bị nhấp nháy khi có lỗi.

Chi tiết về sự kiện và hành động xem [Sự kiện và script](guide:events-scripts). Cảnh báo cũng được ghi vào [Nhật ký hoạt động](guide:audit-logs) khi có người xác nhận.

## Lưu ý

- Chưa khai báo báo động nào thì danh sách báo **Không có báo động**.
- Lỗi tải: **Không tải được báo động**.

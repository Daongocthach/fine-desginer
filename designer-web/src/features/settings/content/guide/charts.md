Bài này hướng dẫn thêm biểu đồ cột, biểu đồ đường (xu hướng thời gian thực), biểu đồ tròn và biểu đồ phân tán, gắn biến cho từng chuỗi dữ liệu và chỉnh chú giải.

## Chọn loại biểu đồ

Các biểu đồ nằm trong nhóm **Dữ liệu** của thư viện tiện ích:

| Widget | Dùng khi |
| --- | --- |
| **Biểu đồ cột** | So sánh giá trị hiện tại của nhiều biến (cột đứng hoặc ngang, nhóm hoặc chồng) |
| **Biểu đồ đường** | Theo dõi biến thay đổi theo thời gian, có thể tải lại lịch sử |
| **Biểu đồ tròn** | Tỷ lệ giữa các phần; đặt **Bán kính trong (%)** lớn hơn 0 để thành biểu đồ vành khuyên |
| **Biểu đồ phân tán** | Quan hệ giữa hai biến: một biến cho trục X, một biến cho trục Y |

Kéo widget vào màn hình hoặc bấm vào widget để chèn. Mới chèn, các chuỗi chưa gắn biến; bạn gắn biến thật ở bước dưới.

## Thêm chuỗi dữ liệu và gắn biến

Chọn biểu đồ, mở tab **Thiết kế**, mục **Chuỗi dữ liệu** (với biểu đồ tròn mục này tên là **Các lát**):

1. Bấm **Thêm chuỗi dữ liệu** (biểu đồ tròn: **Thêm lát**) để thêm một chuỗi.
2. Gõ tên vào ô **Tên chuỗi N** (biểu đồ tròn: **Tên lát N**).
3. Bấm ô màu để đổi màu của chuỗi.
4. Bấm **Biến** (biểu đồ phân tán có hai ô: **Biến X** và **Biến Y**) rồi chọn biến trong danh sách. Nếu biến đã bị xóa, hiện cảnh báo **Không tìm thấy tag**.
5. Bấm mũi tên **Chi tiết của ...** để mở tùy chọn riêng:
   - Biểu đồ đường: **Nét** (độ dày, từ 0.5 đến 10) và **Kiểu nét** (**Liền**, **Nét đứt**, **Chấm**).
   - Biểu đồ tròn: lát chưa gắn biến thì có ô **Giá trị** cố định, rất tiện để dựng thử.

Menu ba chấm của mỗi chuỗi (**Tùy chọn của ...**) có các mục **Ẩn** / **Hiện**, **Nhân bản**, **Đưa lên**, **Đưa xuống**, **Xóa**. Nút hình con mắt cạnh tên chuỗi cũng bật tắt hiển thị. Kéo biểu tượng tay nắm để đổi thứ tự.

> [!TIP]
> Biểu đồ đường vẽ nhiều chuỗi trong cùng một biểu đồ; mỗi chuỗi một biến. Gắn biến chi tiết xem thêm ở [Gắn dữ liệu cho widget](guide:data-binding).

## Trục và lịch sử

### Trục giá trị

Mục **Trục** (không có ở biểu đồ tròn):

- Bật **Tự động co giãn** để biểu đồ tự chọn thang theo dữ liệu.
- Tắt đi thì nhập **Y min** và **Y max** (mặc định 0 và 100).

### Lịch sử cho biểu đồ đường

Mục **Lịch sử** của biểu đồ đường:

1. **Tải lịch sử (phút)**: `0` nghĩa là chỉ hiện giá trị trực tiếp. Đặt số phút (tối đa 10080, tức 7 ngày) thì khi mở, biểu đồ tải dữ liệu đã lưu của các biến.
2. **Thanh xem lịch sử** bật thanh để lùi về quá khứ; mặc định tự bật khi có số phút lịch sử.

> [!NOTE]
> Lịch sử chỉ có với biến đã bật lưu lịch sử. Biến chưa lưu lịch sử thì không có dữ liệu cũ để tải.

## Chú giải

Mục **Chú giải**:

| Trường | Ý nghĩa |
| --- | --- |
| **Hiển thị chú giải** | Bật hoặc tắt chú giải |
| **Vị trí** | **Trên**, **Dưới**, **Trái**, **Phải** |
| **Căn** | **Đầu**, **Giữa**, **Cuối** |
| **Cỡ chữ**, **Màu chữ** | Kiểu chữ của chú giải |
| **Hiện giá trị** | Thêm giá trị hiện tại bên cạnh tên chuỗi |
| **Hiện tiêu đề** và **Tiêu đề** | Thêm dòng tiêu đề trên chú giải |

Muốn đổi tên nhanh một chuỗi, bấm đúp thẳng vào mục của chú giải trên vùng vẽ rồi gõ tên mới. **Enter** hoặc bấm ra ngoài để lưu, **Esc** để hủy, **Tab** / **Shift + Tab** để lưu và nhảy sang mục kế tiếp / trước đó.

## Tùy chọn hiển thị khác

Mở mục **Nâng cao** ở cuối tab **Thiết kế**:

- **Đơn vị**, **Hiện lưới**, **Màu lưới** (trừ biểu đồ tròn).
- **Biểu đồ cột**: **Hướng** (**Dọc** hoặc **Ngang**) và **Chế độ** (**Nhóm** hoặc **Chồng**).
- **Biểu đồ đường**: **Tô vùng dưới đường**, **Số điểm** (30, 60, 120 hoặc 300 điểm), **Trục thời gian**, **Trục giá trị**, **Hiện điểm**.
- **Biểu đồ tròn**: **Bán kính trong (%)** từ 0 đến 90.

Kích thước và vị trí chỉnh ở mục **Kích thước**, **Vị trí** như mọi widget (xem [Thêm và sắp xếp widget](guide:widgets-basics)).

## Sự cố thường gặp

- **Biểu đồ trống hoặc không chạy**: chuỗi chưa gắn biến. Mở **Chuỗi dữ liệu** và chọn **Biến** cho từng chuỗi.
- **Đường biểu đồ nằm ngoài khung**: thang trục không phù hợp. Bật **Tự động co giãn** hoặc đặt lại **Y min** và **Y max**.
- **Không thấy lịch sử**: kiểm tra **Tải lịch sử (phút)** lớn hơn 0 và biến đã bật lưu lịch sử.
- **Chuỗi biến mất khỏi biểu đồ**: có thể chuỗi đang bị **Ẩn**; bấm **Hiện** để bật lại.

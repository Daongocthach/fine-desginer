Bài này hướng dẫn dùng biểu tượng (icon), ký hiệu thiết bị SCADA (bơm, van, bồn, đồng hồ), ống nước động và đường kẻ để dựng sơ đồ công nghệ. Tất cả icon và ký hiệu đều là cùng một loại widget (ICON), chỉ khác nguồn.

## Chèn icon hoặc ký hiệu

Trong thư viện tiện ích, nhóm **Symbol** có hai mục:

| Mục | Dùng cho |
| --- | --- |
| **Lucide Icons** | Biểu tượng nét Lucide, đổi được màu, cỡ và độ dày nét |
| **SCADA Icons** | Ký hiệu thiết bị (bơm, động cơ, van, bồn, bể), ống linh hoạt và đồng hồ kim |

Cách chèn:

1. Bấm vào **Lucide Icons** hoặc **SCADA Icons** trong thư viện. Hộp thoại chọn biểu tượng mở ra.
2. Tìm bằng ô tìm kiếm hoặc lọc theo **Danh mục** ở bên trái (**Tất cả** để xem hết).
3. Bấm vào biểu tượng muốn dùng. Nó được chèn lên màn hình.

### Hộp thoại Lucide

Ô tìm kiếm có gợi ý như `bell`, `power`, `fan`, `settings`. Mục **Tùy chỉnh** (biểu tượng cài đặt cạnh ô tìm kiếm) cho chỉnh trước khi chèn: **Màu sắc**, **Độ dày nét**, **Kích thước**, **Nét vẽ tuyệt đối**; bấm **Đặt lại mặc định** để về ban đầu. Dòng **Hiển thị N / M biểu tượng** cho biết kết quả; cuộn xuống để xem thêm.

### Hộp thoại SCADA

Hộp thoại **Chọn SCADA Icon** chia danh mục: **Bơm**, **Động cơ**, **Van**, **Bồn chứa**, **Ống và khớp nối**, **Đồng hồ đo**. Ô tìm kiếm nhận từ khóa như `bơm`, `tank`, `valve`, `pipe`.

> [!NOTE]
> Bơm, động cơ, van và bồn là hình thiết bị giữ màu riêng nên không có tùy chỉnh màu hoặc nét ở hộp thoại. Ống và đồng hồ được vẽ theo khung widget.

## Đổi biểu tượng và chỉnh giao diện

Chọn icon trên màn hình, mở tab **Thiết kế**, mục **Biểu tượng**:

1. Dòng **Nguồn** chuyển giữa **Lucide Icons** và **SCADA Icons**.
2. Bấm ô tên biểu tượng (có chữ **Thay**) để mở lại hộp thoại và chọn biểu tượng khác. Vị trí và kích thước được giữ nguyên.
3. Với Lucide: chỉnh **Màu biểu tượng**, **Kích thước**, **Độ dày nét**.
4. Với ký hiệu SCADA có vùng đổi màu: mục **Màu sắc biểu tượng** cho đổi màu **Thân chính**, **Bộ phận phụ**, **Nét viền**, **Trạng thái**. Chi tiết, bóng và hiệu ứng chiều sâu được giữ nguyên. Bấm **Khôi phục màu gốc** để quay về màu ban đầu.
5. **Cách đổi kích thước**: **Giữ tỷ lệ** (kéo bốn góc không làm méo hình) hoặc **Tự do**; **Khôi phục tỷ lệ gốc** đưa hình về tỷ lệ ban đầu.

### Hiệu ứng động của ký hiệu SCADA

Mục **Hiệu ứng động** cho bơm, động cơ, quạt... chạy theo thiết bị:

- **Chế độ chạy**: **Luôn chạy**, **Điều kiện** (chỉ chạy khi điều kiện đúng; thiếu dữ liệu thì dừng) hoặc **Tắt**.
- **Hiệu ứng**: **Cánh quạt quay**, **Phát sáng nhịp**, **Rung**, **Bọt khí nổi**, **Đang cấp vào**, **Đang xả ra**; kèm **Màu hiệu ứng** và **Tốc độ**.
- Với chế độ **Điều kiện**, bấm **Thêm điều kiện**, chọn tag, phép so sánh và giá trị. Có thể ghép bằng **VÀ (tất cả)** hoặc **HOẶC**, hoặc nhập **Công thức tự do**.

### Bồn chứa và đồng hồ kim

- **Bồn/bể**: bật **Mực nước động**, đặt **Min** (đáy bồn là 0%) và **Max** (đỉnh bồn là 100%), **Màu nước**, ngưỡng **Cao** / **Thấp** và cách **Hiển thị** (**Ẩn**, **%**, **Giá trị**). Gắn tag vào thuộc tính **Mức chất lỏng** ở tab **Dữ liệu** để mực nước chạy theo thiết bị.
- **Đồng hồ kim** (nhóm **Đồng hồ đo**): chọn **Kiểu mặt** (**Đồng hồ cổ điển**, **Đồng hồ nền tối**, **Đồng hồ công nghiệp**, **Đồng hồ bán nguyệt**, **Đồng hồ phẳng**), đặt **Min**, **Max**, **Đơn vị**, **Số lẻ**, ngưỡng thấp và cao. Gắn tag vào **Giá trị** ở tab **Dữ liệu** để kim chạy theo thiết bị.

Cách gắn tag xem [Gắn dữ liệu cho widget](guide:data-binding).

## Ống nước động

Ống co giãn tự do (đường kính giữ nguyên khi kéo giãn) và có dòng chảy động. Chọn ống từ **SCADA Icons**, danh mục **Ống và khớp nối**. Có các hình dạng:

| Loại | Hình |
| --- | --- |
| **Ống thẳng** | **Ống ngang**, **Ống dọc** |
| **Co 90°** | **Co phải – dưới**, **Co trái – dưới**, **Co trái – trên**, **Co phải – trên** |
| **Tê** | **Tê nhánh dưới**, **Tê nhánh trên**, **Tê nhánh phải**, **Tê nhánh trái** |
| **Chữ thập** | **Chữ thập** |

Hộp thoại chọn ống có phần **Tùy chỉnh** để đặt trước **Kiểu vẽ** (**3D** hoặc **Phẳng**), **Hiệu ứng** dòng chảy, **Màu ống** và **Màu chất lỏng**.

Để nối nhiều ống: cổng nối luôn nằm giữa mỗi cạnh khung, nên các ống cùng chiều cao (hoặc cùng chiều rộng) đặt cạnh nhau sẽ nối thẳng hàng.

Sau khi chèn, chỉnh ống trong tab **Thiết kế**:

1. **Hình dạng**, **Đường kính ống**, **Bán kính co** (với co), **Màu ống**, **Mặt bích ở đầu ống**. Bấm **Thu khung vừa đường kính** để ôm khít ống.
2. Mục **Dòng chảy**: **Chế độ chạy** (**Luôn chạy**, **Điều kiện**, **Tắt**), **Hiệu ứng** (**Vạch chạy**, **Mũi tên**, **Bọt khí**, **Dải sáng**, **Không**), **Màu chất lỏng**, **Tốc độ**, **Cỡ hiệu ứng**, **Khoảng cách (× đường kính)**, **Đảo chiều** và **Tô màu chất lỏng trong ống**.
3. **Tag lưu lượng** (tùy chọn): giá trị âm tự đảo chiều dòng chảy.

Để dòng chảy chạy theo thiết bị, gắn tag vào **Đang chảy**, **Đảo chiều**, **Tốc độ** hoặc màu ở tab **Dữ liệu**; hoặc chọn **Điều kiện** trong **Chế độ chạy**.

## Đường kẻ và hình khối

Nhóm **Hình khối** có **Hình vuông**, **Hình tròn**, **Hình tam giác** và **Đường kẻ**. **Đường kẻ** mặc định rộng 220 và dày 2; chỉnh **Màu viền** và **Độ dày nét** trong tab **Thiết kế**. Kéo đầu mút để đổi độ dài, dùng công cụ xoay để đặt nghiêng. Các hình khối có thêm màu tô (**Tô màu**).

## Lưu thành thành phần để dùng lại

Nếu bạn đã ghép một cụm ký hiệu (ví dụ bơm kèm nhãn và đèn trạng thái):

1. Chọn các widget của cụm.
2. Bấm chuột phải, chọn **Lưu thành thành phần**.
3. Nhập **Tên thành phần**, **Nhóm** (không bắt buộc, ví dụ `Bơm`, `Bồn`) và **Mô tả**, rồi **Lưu**.
4. Lần sau, chèn lại từ nhóm **Thành phần của dự án** trong thư viện tiện ích.

Liên kết biến được giữ nguyên. Tag đã gắn được lưu thành tham số theo tên (bỏ phần tiền tố chung); khi chèn lại có thể đổi tiền tố, ví dụ `P101_` thành `P102_`, để gán sang thiết bị khác. Muốn tạo nhiều bản cho nhiều thiết bị cùng lúc, dùng **Nhân bản theo danh sách biến**. Xóa một thành phần khỏi thư viện không ảnh hưởng các widget đã chèn trên màn hình. Xem thêm [Màn hình, master, popup và điều hướng](guide:screens-navigation) về cập nhật các bản chèn.

## Lưu ý

- Màu của ký hiệu SCADA chỉ đổi được ở các vùng nêu trên; nếu cần màu hoàn toàn khác, hãy chọn một ký hiệu khác hoặc dùng icon Lucide.
- Để kiểm tra dòng chảy và hiệu ứng theo dữ liệu, dùng **Xem trước** hoặc Runtime. Xem [Giả lập và xem trước](guide:simulator-preview).

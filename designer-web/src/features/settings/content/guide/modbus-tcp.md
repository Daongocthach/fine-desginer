Bài này hướng dẫn kết nối PLC hoặc thiết bị Modbus, khai báo biến theo địa chỉ thanh ghi và kiểm tra giá trị đọc về.

## Tạo kết nối Modbus

1. Trong Designer, chọn tab **Truyền thông**.
2. Bấm dấu **+** (**Thêm kết nối**) rồi chọn **Modbus**.
3. Trong hộp thoại **Tạo kết nối Modbus**, chọn **Kiểu kết nối** và điền thông số bên dưới.
4. Bấm **Tạo kết nối**. Kết nối được lưu nhưng chưa kiểm tra; bấm **Thiết lập biến** để thêm biến ngay.

### Kiểu kết nối

| **Kiểu kết nối** | Dùng khi |
|---|---|
| **Modbus TCP (Ethernet)** | PLC có cổng Ethernet nói Modbus TCP (phổ biến nhất) |
| **Modbus RTU (cổng serial)** | Thiết bị RS-485/RS-232 cắm vào máy chủ; nhiều thiết bị cùng cổng phân biệt bằng Unit ID |
| **Modbus ASCII (cổng serial)** | Thiết bị serial dùng khung Modbus ASCII (ít gặp) |
| **Modbus RTU qua TCP (gateway)** | Bộ chuyển serial sang Ethernet ở chế độ trong suốt (raw TCP) |

### Tham số kết nối

| Tham số | Ý nghĩa | Giá trị |
|---|---|---|
| **Tên kết nối** | Tên hiển thị | Tối đa 150 ký tự, không trùng. Gợi ý: `PLC Mitsubishi - Line 01` |
| **Địa chỉ IP** | IP của PLC (TCP, RTU qua TCP) | IPv4, ví dụ `192.168.1.10` |
| **Port** | Cổng Modbus | 1–65535, mặc định `502` |
| **Cổng serial** | Chỉ RTU/ASCII | `/dev/ttyUSB0` (Linux) hoặc `COM3` (Windows); phải được bật ở máy chủ |
| **Baud rate**, **Parity**, **Data bits**, **Stop bits** | Thông số đường serial | Baud mặc định 9600; Parity **None**/**Even**/**Odd**; Data bits 7 hoặc 8; Stop bits 1 hoặc 2 |
| **Unit ID** | Địa chỉ thiết bị trên đường Modbus | 0–255 với TCP; 1–247 với serial. Theo cấu hình PLC |
| **Timeout (ms)** | Thời gian chờ PLC trả lời | 500–30000, mặc định 3000 |
| **Chu kỳ đọc (ms)** | Khoảng cách giữa hai lần đọc | 1000–60000, mặc định 1000 |

**Unit ID**, **Timeout**, **Chu kỳ đọc** (và Data bits/Stop bits) nằm trong mục **Cài đặt nâng cao**. Hai kết nối không được cùng IP, port và Unit ID.

> [!NOTE]
> Máy chủ chỉ nối tới IP nằm trong `MODBUS_ALLOWED_HOSTS` và chỉ mở cổng serial nằm trong `MODBUS_ALLOWED_SERIAL_PORTS` (file `.env`). Nếu bị từ chối, nhờ người quản trị bổ sung.

## Kiểm tra kết nối

Modbus không tự dò. Hãy bấm **Kiểm tra kết nối** (menu **...** của dòng kết nối, hoặc trong hộp thoại **Quản lý Modbus**). Kết quả:

| Trạng thái | Ý nghĩa |
|---|---|
| **Đọc Modbus thành công** | Đọc được thanh ghi, kết nối tốt |
| **Đã kết nối TCP, chưa xác nhận đọc thanh ghi** | Mở được TCP nhưng chưa có biến hay địa chỉ để đọc thử |
| **PLC phản hồi lỗi địa chỉ/function** | PLC từ chối địa chỉ hoặc function code |
| **Hết thời gian chờ** | PLC không trả lời: kiểm tra Unit ID, IP, mạng |
| **Kết nối bị từ chối** | Sai port hoặc PLC không nhận kết nối |
| **Lỗi cấu hình** | Thông số không hợp lệ |

Khi chưa có biến, bật **Đọc thử một địa chỉ** để nhập địa chỉ cần đọc thử; khi đã có biến, chọn **Biến dùng đọc thử**.

## Thêm biến theo địa chỉ

Bấm vào dòng kết nối (hoặc **...** → **Quản lý biến**) để mở **Quản lý Modbus** với hai tab: **Danh sách biến** và **Đọc từ PLC**.

### Thêm thủ công

1. Ở tab **Danh sách biến**, bấm **Thêm biến**.
2. Điền **Tên biến**, **Vùng nhớ**, **Offset**, **Kiểu dữ liệu**, và (với 32-bit) **Thứ tự byte/word**.
3. Điền **Hệ số nhân**, **Giá trị cộng**, **Đơn vị** nếu cần, rồi lưu dòng bằng Enter hoặc nút lưu. Có thể sửa trực tiếp trong bảng rồi bấm **Lưu N dòng**.
4. Muốn xác nhận địa chỉ và thứ tự byte, dùng tab **Đọc từ PLC** (bên dưới) để xem giá trị thật.

### Đọc một dải từ PLC

1. Chọn tab **Đọc từ PLC** (hoặc bấm **Đọc một dải từ PLC**).
2. Chọn vùng nhớ, **Offset** và **Số lượng** (tối đa 125 thanh ghi hoặc 256 bit mỗi lần), chọn kiểu ở **Giải mã thành** và bấm **Đọc thử**.
3. Xem giá trị thật, bấm chọn các dòng cần dùng (hoặc **Chọn tất cả**), đặt tên biến.
4. Bấm **Thêm N biến vào project** (tối đa 500 biến mỗi lần).

Bảng đọc dải còn cho **Đặt giá trị**: ghi thử trực tiếp một địa chỉ mà không tạo tag (**Ghi xuống PLC**).

### Vùng nhớ

| **Vùng nhớ** | Function code | Ghi được |
|---|---|---|
| Coil (0x) | FC01 | Có |
| Discrete Input (1x) | FC02 | Không |
| Holding Register (4x) | FC03 | Có |
| Input Register (3x) | FC04 | Không |

**Offset** tính từ 0, không phải `40001` hay `D100`. Ví dụ thanh ghi `40001` là vùng Holding Register, Offset `0`. Coil và Discrete Input chỉ dùng **BOOL**; thanh ghi không dùng BOOL.

### Kiểu dữ liệu

| Kiểu | Số thanh ghi |
|---|---|
| BOOL | 1 bit (Coil, Discrete Input) |
| INT16, UINT16 | 1 |
| INT32, UINT32, FLOAT32 | 2 |
| STRING | chuỗi |

### Thứ tự byte/word

Kiểu 32-bit cần chọn đúng thứ tự mà PLC lưu:

| Thứ tự | Ý nghĩa |
|---|---|
| ABCD | word cao trước (big-endian) |
| CDAB | word thấp trước (đảo word), thường gặp ở nhiều PLC |
| BADC | đảo byte trong mỗi word |
| DCBA | little-endian hoàn toàn |

Kiểu 16-bit chỉ dùng **AB** (byte cao trước) hoặc **BA**. Nếu số đọc về sai bất thường, thử đổi thứ tự rồi đọc lại bằng tab **Đọc từ PLC**.

### Quy đổi và quyền ghi

- **Hệ số nhân** (khác 0) và **Giá trị cộng**: `giá trị = thô × hệ số + cộng`. **Đơn vị** là tùy chọn.
- **Quyền**: mặc định chỉ đọc. Bật **Cho phép ghi từ widget** (**READ_WRITE**) để widget điều khiển ghi xuống PLC; chỉ áp dụng cho Coil và Holding Register.
- Không được trùng tên biến, và không trùng địa chỉ + kiểu trong cùng kết nối.

## Chất lượng giá trị

Mỗi biến có cột **Chất lượng**: **Tốt**, **Mất liên lạc**, **Hết thời gian chờ**, **Sai địa chỉ**, **Function không hỗ trợ**, **PLC báo lỗi**, **Giá trị cũ (mất liên lạc)**...

## Sự cố thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| **Hết thời gian chờ**, Unit ID gợi ý trong thông báo | Đúng IP nhưng sai **Unit ID**. Đối chiếu với cấu hình PLC. |
| **PLC từ chối: Địa chỉ dữ liệu không hợp lệ (02)** | Địa chỉ không tồn tại trên PLC, hoặc Offset tính sai (nhớ bắt đầu từ 0). |
| Giá trị FLOAT32/INT32 sai | Đổi **Thứ tự byte/word** (thường thử **CDAB**). |
| **Đã có kết nối dùng PLC (IP, port, Unit ID) này** | Kết nối trùng đích; sửa kết nối cũ thay vì tạo mới. |
| **Server không được phép kết nối IP này.** | IP chưa nằm trong `MODBUS_ALLOWED_HOSTS`. |
| **Không có cổng serial này trên máy chủ.** / **Cổng serial đang bị chương trình khác dùng** | Kiểm tra tên cổng, quyền truy cập và `MODBUS_ALLOWED_SERIAL_PORTS`. |
| Widget không ghi được | Biến chưa bật **Cho phép ghi từ widget**, hoặc nằm ở vùng chỉ đọc (DI, IR). |

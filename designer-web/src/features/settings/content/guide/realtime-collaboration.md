Bài này giải thích điều bạn thấy khi nhiều người cùng mở một dự án hoặc một màn hình trong trình thiết kế, cách các thay đổi được đồng bộ và điều gì xảy ra khi hai người sửa cùng lúc.

## Những gì bạn thấy

### Ai đang online trong dự án

Ở thanh trên cùng của trình thiết kế, cạnh nút **Menu dự án**, có cụm avatar chữ cái đầu của những người đang mở dự án (kể cả bạn). Rê chuột để xem "N người đang online". Mỗi người chỉ tính một lần dù mở nhiều tab. Người khác có chấm xanh nhỏ ở góc avatar.

- Từ 3 người trở xuống, avatar xếp chồng nhau.
- Nhiều hơn 3, chip **+N** mở danh sách đầy đủ, kèm vai trò của từng người. Tên bạn ghi thêm "(Bạn)".

### Con trỏ và vùng chọn của người khác

Khi hai người cùng mở **một màn hình**, bạn thấy trên canvas:

- Con trỏ chuột của người kia, kèm nhãn tên, mỗi người một màu riêng.
- Khung viền cùng màu bao quanh các widget họ đang chọn, kèm tên ở góc trên.

Con trỏ của bạn cũng được gửi cho họ khi bạn di chuột trên canvas (không gửi khi bạn chạm bằng ngón tay trên màn hình cảm ứng).

### Thay đổi hiện ngay

Khi một người kéo, đổi thuộc tính, thêm hay xoá widget, người còn lại thấy thay đổi gần như tức thì, không cần tải lại. Những thay đổi này không tạo bước **Hoàn tác** trong lịch sử của bạn: hoàn tác chỉ hoàn tác thao tác của chính bạn.

## Lưu thiết kế khi có nhiều người

Việc lưu vẫn tự động, theo từng màn hình, xem [Làm quen trình thiết kế](guide:designer-tour). Mỗi lần lưu có một số phiên bản thiết kế.

1. Người nào sửa thì máy của người đó lưu. Người xem chỉ nhận thay đổi, không lưu thay.
2. Nếu người kia đã lưu xong những thay đổi mà bạn đang thấy, trình thiết kế tự nhận bản của họ và lưu tiếp chồng lên đó. Bạn không phải làm gì.
3. Nếu bạn không có thay đổi chưa lưu và một người khác lưu bản mới (kể cả từ tab khác, hoặc do AI Agent / MCP lưu), màn hình của bạn tự tải bản mới. Máy kiểm tra phiên bản định kỳ và khi bạn quay lại cửa sổ trình duyệt.

Nếu hai người sửa **cùng một thuộc tính** gần như cùng lúc, giá trị theo thứ tự máy chủ nhận được sẽ thắng, và mọi người cuối cùng thấy cùng kết quả.

## Khi xảy ra xung đột

Hệ thống không khoá widget hay màn hình khi có người đang sửa. Không có chế độ "người này đang giữ, người kia chờ". Thay vào đó, hệ thống chỉ chặn việc ghi đè bản mới hơn bằng bản cũ:

> [!WARNING]
> Nếu màn hình đã được lưu ở nơi khác theo cách bản của bạn chưa có (ví dụ người khác sửa trước khi bạn mở, hoặc sửa ở ngôn ngữ thiết kế khác), bạn thấy thông báo "Màn hình đã được thay đổi ở nơi khác (tab hoặc người dùng khác)" và trạng thái **Thay đổi ở nơi khác**. Bản của bạn không được lưu. Bấm **Tải bản mới nhất** để tiếp tục; các chỉnh sửa chưa lưu trong bản cũ sẽ bị bỏ.

Để tránh mất việc, hãy chia nhau mỗi người một màn hình hoặc một khu vực khi cùng thiết kế.

## Lưu ý

- Đồng bộ trực tiếp chỉ áp dụng giữa những người cùng mở **một màn hình** và cùng **ngôn ngữ thiết kế**. Thay đổi chữ của ngôn ngữ khác không chui vào bản của bạn; khi họ lưu, bản của bạn tải lại hoặc báo xung đột như trên. Xem [Đa ngôn ngữ cho dự án](guide:project-languages).
- Người có quyền **Xem** thấy con trỏ và thay đổi của người khác nhưng không sửa và không lưu được. Xem [Thêm thành viên vào dự án](guide:project-members).
- Các thay đổi ở cấp dự án (tag, kết nối, ngôn ngữ, thành viên, màn hình mới...) cũng được báo tới những người đang mở dự án để danh sách tự làm mới.
- Mất kết nối mạng: trình thiết kế giữ các thay đổi và gửi lại khi kết nối trở lại.

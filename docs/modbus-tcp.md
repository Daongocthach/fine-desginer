# Modbus TCP / RTU

Tài liệu cấu hình và thử nghiệm Modbus trong FINE Designer: Modbus TCP, Modbus RTU/ASCII trên cổng serial (RS-485/RS-232) và Modbus RTU qua TCP (bộ chuyển serial–Ethernet chế độ trong suốt). Hỗ trợ đọc mọi vùng và **ghi** coil (CO) / holding register (HR); không có Modbus UDP, import CSV hoặc tự quét bộ nhớ.

## Luồng sử dụng

Design → Communication → Modbus → **+** → nhập tên, chọn **Kiểu kết nối**, nhập IP/port (hoặc cổng serial, baud rate, parity) → **Tạo kết nối** → **Kiểm tra kết nối** → **Thiết lập biến** → thêm biến hoặc đọc một dải → gắn biến vào widget (Tag Picker) → Preview/Runtime.

Tạo và kiểm tra là hai thao tác riêng. Kết nối vẫn được lưu khi kiểm tra thất bại, và có thể khai báo biến khi PLC offline (biến chưa được "xác minh").

## Dữ liệu lưu

Không có bảng riêng; dùng `Datasource.config` và `Tag.config` (JSON).

`Datasource.config` (type `MODBUS_TCP`):

| Trường           | Ý nghĩa                           | Hợp lệ                  | Mặc định |
| ---------------- | --------------------------------- | ----------------------- | -------- |
| `configVersion`  | phiên bản định dạng               | 1                       | 1        |
| `host`           | IPv4 của PLC                      | `192.168.1.10`          | bắt buộc |
| `port`           | cổng TCP                          | 1–65535                 | 502      |
| `unitId`         | Unit ID (slave id)                | 0–255                   | 1        |
| `timeoutMs`      | timeout một request               | 500–30000               | 3000     |
| `pollIntervalMs` | chu kỳ đọc biến đang được xem     | 1000–60000              | 1000     |

`Datasource.config` (type `MODBUS_RTU`) có thêm `transport` và địa chỉ theo kiểu:

| Trường      | Ý nghĩa                                  | Hợp lệ                                      | Mặc định |
| ----------- | ---------------------------------------- | ------------------------------------------- | -------- |
| `transport` | `RTU`, `ASCII` (serial), `RTU_OVER_TCP`  |                                             | `RTU`    |
| `path`      | cổng serial (`RTU`/`ASCII`)              | `/dev/ttyUSB0`, `/dev/serial/by-id/…`, `COM3` | bắt buộc |
| `baudRate`  | tốc độ                                   | 1200 … 115200                               | 9600     |
| `dataBits`  | data bits                                | 7, 8                                        | 8 (ASCII: 7) |
| `parity`    | parity                                   | `none`, `even`, `odd`                       | `none`   |
| `stopBits`  | stop bits                                | 1, 2                                        | 1        |
| `host`/`port` | gateway (`RTU_OVER_TCP`)               | như Modbus TCP                              |          |
| `unitId`    | địa chỉ slave                            | 1–247                                       | 1        |

Các thiết bị trên cùng một cổng serial (hoặc cùng một gateway) dùng chung một kết nối vật lý; mỗi thiết bị là một kết nối FINE riêng với Unit ID khác nhau, request được xếp hàng lần lượt trên bus. Hai kết nối cùng cổng nhưng khác baud/parity là lỗi `CONFIG_ERROR`.

Unit ID mặc định 1 chỉ là điểm bắt đầu; giá trị đúng tùy thiết bị và cấu hình PLC. Endpoint cũ dạng `tcp://IP:port` vẫn đọc được và được chuyển sang `host`/`port` khi sửa và lưu. Giới hạn nằm ở `designer-server/.../modbus/modbus.constants.ts` và `designer-web/.../constants/modbus.constants.ts` (giữ đồng bộ); backend luôn validate lại.

Biến (`Tag`):

- `address`: `"<VÙNG>:<offset>"`, offset bắt đầu từ **0** (giao thức), không phải ký hiệu 40001 hay D100. Vùng: `CO` coil (đọc FC01, ghi FC05), `DI` discrete input (FC02), `HR` holding register (đọc FC03, ghi FC06/FC16), `IR` input register (FC04).
- `dataType`: `BOOL` (chỉ CO/DI), `INT16`, `UINT16`, `INT32`, `UINT32`, `FLOAT32`, `STRING` (ASCII, đệm null; chỉ HR/IR). Kiểu 32-bit chiếm 2 thanh ghi liên tiếp.
- `access`: `READ` (mặc định), `READ_WRITE` hoặc `WRITE`; chỉ CO/HR được ghi, DI/IR luôn `READ`.
- `externalId`: sinh từ `address:dataType`; là khóa duy nhất trên kết nối.
- `config.modbus`: `{ configVersion, byteOrder, scale, valueOffset }`. Giá trị = thô × `scale` + `valueOffset`. `valueOffset` là hằng số cộng, khác với offset địa chỉ.

`byteOrder` (32-bit): `ABCD` (word cao trước), `CDAB` (word thấp trước), `BADC`, `DCBA`. Kiểu 16-bit chỉ `ABCD` (AB) hoặc `BADC` (BA).

Thời điểm (`timestamp`) của giá trị Modbus là lúc backend nhận được dữ liệu, không phải thời điểm PLC đo.

## Trạng thái kết nối

Kết quả kiểm tra phân biệt rõ:

1. **Đọc Modbus thành công** (`READ_OK`): PLC trả dữ liệu cho một request đọc.
2. **Đã kết nối TCP, chưa xác nhận đọc thanh ghi** (`TCP_OK`): socket mở được nhưng chưa đọc thanh ghi nào (chưa có biến và chưa nhập địa chỉ đọc thử).
3. **PLC phản hồi lỗi** (`MODBUS_EXCEPTION`): sai địa chỉ/function (exception 01, 02, …).
4. **Timeout**, **Connection refused**, **Không tới được máy**, **Lỗi cấu hình** (kể cả host không nằm trong `MODBUS_ALLOWED_HOSTS`).

Kết quả chỉ được xem là "hiện tại" khi kiểm tra bằng đúng IP/port/Unit ID hiện có và trong vòng 2 phút; đổi cấu hình thì kết quả cũ bị bỏ, quá 2 phút hiển thị "Đã kiểm tra lúc …". Sidebar không tự kiểm tra Modbus (tránh đọc PLC định kỳ ngoài ý muốn).

## API

- `POST /api/projects/:projectId/datasources` / `PATCH .../:id`: type `MODBUS_TCP`, `config` như trên (backend chuẩn hóa).
- `POST .../datasources/:id/test-connection` (body tùy chọn `{ tagId }` hoặc `{ probe: { area, offset, quantity } }`): trả `status`, `errorCode`, `checkedAt`, `latencyMs`, `modbus.{endpointKey,tcp,probe,read}`. Giới hạn: 1 lần/giây/kết nối.
- `POST .../datasources/:id/modbus/read` (`area`, `offset`, `quantity` hoặc `dataType`+giải mã): đọc không cần tạo biến; tối đa 125 thanh ghi hoặc 256 bit; lỗi PLC nằm trong `status` (HTTP 200), request sai trả 400. Giới hạn 120 request/phút/người dùng.
- `POST .../datasources/:id/modbus/write` (`area` CO|HR, `offset`, `dataType`, `value`, giải mã): ghi trực tiếp không cần biến; cần EDIT + `designer.access`, giới hạn 60 request/phút/người dùng.
- Ghi qua biến (access `WRITE`/`READ_WRITE`): `POST /api/projects/:projectId/tag-values/write` từ designer (dự án phải STOPPED) và `POST /api/runtime/:projectId/tag-values/write` từ runtime (dự án RUNNING, role có `tags.write`, tag nằm trong release).
- `POST /api/tags`, `/api/tags/bulk` (tối đa 500, một transaction), `PATCH /api/tags/:id`: validate địa chỉ, kiểu, quyền truy cập theo vùng, tên và địa chỉ trùng trên kết nối.

Giá trị live đi qua collector → TagValueStore (bộ nhớ của server) → `POST /api/projects/:projectId/tag-values` và WebSocket như OPC UA. Một socket dùng chung cho mỗi PLC, request xếp hàng một-một, gom thanh ghi chỉ khi các biến chạm/chồng nhau (không đọc xuyên khoảng chưa khai báo), lỗi theo từng khối, reconnect có backoff. Mất liên lạc: giữ giá trị cuối với quality `UNCERTAIN_LAST_KNOWN_VALUE` và timestamp thật; chưa có dữ liệu: hiển thị "—".

## Cấu hình máy chủ

`MODBUS_ALLOWED_HOSTS` (bắt buộc ở production): danh sách IPv4 hoặc CIDR phân tách bằng dấu phẩy, ví dụ `192.168.1.0/24,10.0.5.20`, hoặc `*`. Mặc định ngoài production là `127.0.0.1`. Áp dụng cho cả Modbus TCP và gateway RTU qua TCP.

`MODBUS_ALLOWED_SERIAL_PORTS`: cổng serial được phép mở, ví dụ `/dev/ttyUSB*,/dev/ttyS1` hoặc `COM*`; `*` cho mọi cổng. Mặc định rỗng (không mở cổng nào, lỗi `PORT_NOT_ALLOWED`). Khi chạy bằng Docker, cổng phải được map vào container (`devices:` của service `server` trong `deploy/site/docker-compose.yml`) và user chạy server cần quyền đọc/ghi thiết bị. Lỗi mở cổng: `PORT_NOT_FOUND` (không có cổng), `PORT_BUSY` (đang bị chương trình khác giữ hoặc thiếu quyền).

Export/import project giữ địa chỉ, kiểu và giải mã của biến; cấu hình kết nối (IP/port) **không** nằm trong gói, nên kết nối được tạo lại cần nhập IP/port trong **Cấu hình**.

## Ghi nhiều biến

`POST /api/projects/:projectId/tag-values/write-many` (và `/runtime/.../tag-values/write-many`) nhận tối đa 100 biến, cùng quy tắc như ghi một biến. Các holding register liền nhau của cùng thiết bị được gộp thành một lệnh FC16 (tối đa 123 thanh ghi); coil ghi từng cái. Mỗi biến có kết quả riêng (`status`, `error`). Giao diện hiện chưa gọi API này.

## Thử bằng simulator

```bash
cd designer-server
pnpm modbus:simulator           # 127.0.0.1:5020, địa chỉ 0..999 của mọi vùng; MODBUS_SIM_PORT/MODBUS_SIM_HOST để đổi
```

Trong `.env` đảm bảo `MODBUS_ALLOWED_HOSTS` có `127.0.0.1`. Tạo kết nối `127.0.0.1:5020`, rồi thử:

| Địa chỉ        | Kiểu    | Byte order | Giá trị kỳ vọng |
| -------------- | ------- | ---------- | --------------- |
| `HR:0`         | INT16   | ABCD       | 1234            |
| `HR:1`         | INT16   | ABCD       | -1234           |
| `HR:10`        | FLOAT32 | ABCD       | 23.5            |
| `HR:20`        | FLOAT32 | CDAB       | 23.5            |
| `HR:30`        | INT32   | CDAB       | 123456          |
| `HR:40`        | UINT32  | ABCD       | 3000000000      |
| `HR:100`       | UINT16  | ABCD       | bộ đếm +1/giây  |
| `IR:0`         | INT16   | ABCD       | ~250 (×0.1 = 25.0) |
| `CO:0..7`      | BOOL    | -          | xen kẽ true/false |

Simulator nhận cả lệnh ghi CO/HR. Địa chỉ ≥ 1000 trả exception 2 (để thử lỗi địa chỉ). Dừng simulator để thử "mất liên lạc" và chạy lại để thử phục hồi. Simulator này cũng được dùng trong các test tự động của backend.

## Checklist thử PLC Mitsubishi MELSEC iQ-F thật

Chưa được kiểm chứng trên PLC thật; cần các thông tin sau trước khi thử:

- Model CPU và phiên bản firmware (module Ethernet tích hợp hay module mở rộng).
- IP, subnet, port Modbus TCP đã mở trong PLC và Unit ID (slave id) phải dùng.
- Bảng ánh xạ thiết bị PLC ↔ địa chỉ Modbus theo tài liệu Mitsubishi cho đúng model (không suy đoán, ví dụ D100 không mặc định là offset 100).
- Vùng nhớ và địa chỉ an toàn để đọc thử, cùng kiểu dữ liệu và thứ tự word của giá trị 32-bit/float.
- Mạng: máy chủ FINE nằm trong `MODBUS_ALLOWED_HOSTS`, không bị tường lửa chặn.

Các bước: tạo kết nối → Kiểm tra (kỳ vọng `TCP_OK`) → thêm một biến địa chỉ đã biết → Đọc thử, đối chiếu giá trị với GX Works → kiểm tra `MODBUS_EXCEPTION` khi nhập địa chỉ ngoài vùng → rút cáp mạng để xem quality chuyển sang `UNCERTAIN_LAST_KNOWN_VALUE` và phục hồi khi cắm lại. Chỉ thử ghi vào địa chỉ đã được xác nhận an toàn; không ghi vào PLC production khi chưa được phê duyệt.

## Giới hạn hiện tại

- Chỉ IPv4 (không hostname/IPv6), không Modbus UDP; chỉ ghi được CO/HR.
- Modbus RTU qua TCP chỉ hỗ trợ gateway chế độ trong suốt (khung RTU nguyên bản trên socket). Gateway chuyển Modbus TCP ↔ RTU thì dùng kiểu Modbus TCP với Unit ID của thiết bị.
- Chưa thử trên phần cứng RS-485 thật; test tự động dùng gateway RTU giả qua TCP và cổng serial không tồn tại.
- Không có alias thiết bị Mitsubishi (D/M/X/Y); dùng bảng thanh ghi hoặc ánh xạ của PLC.
- `pollIntervalMs` tối thiểu 1 giây (nhịp collector).
- Widget gặp giá trị `null` với quality xấu dùng cơ chế dữ liệu xấu hiện có của widget (bật `strictData` để hiển thị trạng thái lỗi).

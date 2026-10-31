# OPC UA Simulator độc lập

Công cụ dev/test riêng của FINE Designer, dùng node-opcua 2.186.1 và TypeScript 5.9. Không import các package của app. Server chạy Anonymous + SecurityPolicy None + MessageSecurityMode None, bind loopback mặc định; không có xác thực hoặc mã hóa cho môi trường production.

## Chạy local

Cần Node.js >= 22.13.0 và pnpm (packageManager khai báo pnpm 9.12.0). Chạy trong `opcua-simulator/`:

```bash
pnpm install
pnpm dev
```

Dev/test dùng `--experimental-strip-types` của Node, không dùng tsx. Build và chạy JavaScript:

```bash
pnpm build
pnpm start
```

Endpoint mặc định `opc.tcp://localhost:4840/FINE/Simulator`.

## Phân biệt simulator tích hợp backend

Backend có một simulator khác tại `/UA/FineSimulator`, cũng mặc định cổng 4840. Nếu chạy cả hai, tắt simulator backend bằng `OPC_UA_SIMULATOR_ENABLED=false` hoặc đổi cổng của package này:

```bash
OPCUA_PORT=4841 pnpm dev
```

Node của package này có tiền tố `FineSimulator.`; backend dùng node như `ns=1;s=Temperature`. Simulator backend cũng có 50.000 node tải `ns=1;s=FineSimulator.Load.TagNNNNN`, trùng dạng NodeId với node tải của package này nhưng giá trị khác; phân biệt bằng endpoint (`/UA/FineSimulator` và `/FINE/Simulator`). Setpoint của package độc lập là 0–120, khác phạm vi 0–100 của simulator tích hợp. Không dùng lẫn endpoint/NodeId.

## Cấu hình

Đọc từ biến môi trường (không tự nạp file `.env`; đặt biến qua shell hoặc trình
quản lý môi trường của bạn). Xem `.env.example`.

| Biến                        | Mặc định                            | Ý nghĩa                                      |
| --------------------------- | ----------------------------------- | -------------------------------------------- |
| `OPCUA_HOST`                | `127.0.0.1`                         | Địa chỉ bind. Loopback để chỉ phục vụ local. |
| `OPCUA_PORT`                | `4840`                              | Cổng TCP OPC UA (1..65535).                  |
| `OPCUA_RESOURCE_PATH`       | `/FINE/Simulator`                   | Resource path của endpoint.                  |
| `OPCUA_NAMESPACE_URI`       | `urn:fine-designer:opcua-simulator` | Namespace URI.                               |
| `SIMULATION_INTERVAL_MS`    | `1000`                              | Chu kỳ cập nhật mô phỏng (ms, > 0).          |
| `SIMULATOR_TAG_COUNT`       | `0`                                 | Số node tải bổ sung (0..100000), xem dưới.   |
| `SIMULATOR_LOAD_GROUP_SIZE` | `500`                               | Node tải mỗi nhóm; `0` = không chia nhóm.    |

Nếu cổng `4840` đang bị một OPC UA server khác chiếm, đổi cổng:

```bash
OPCUA_PORT=4841 pnpm start
```

## Address space

Tất cả node nằm dưới object `FineSimulator` (browse từ `Objects`). NodeId dạng
string, ví dụ `ns=<index>;s=FineSimulator.Temperature` (index namespace được in
lúc khởi động, thường là `1`).

| NodeId (string)                              | Kiểu    | Quyền      | Hành vi                                                       |
| -------------------------------------------- | ------- | ---------- | ------------------------------------------------------------- |
| `FineSimulator.Temperature`                  | Double  | Read       | Tiến dần về Setpoint kèm dao động; giới hạn 0–120 °C          |
| `FineSimulator.Pressure`                     | Double  | Read       | Dao động dạng sin 1–6 bar                                     |
| `FineSimulator.FlowRate`                     | Double  | Read       | Dao động 20–90 L/min khi chạy; về 0 khi dừng                  |
| `FineSimulator.TankLevel`                    | Double  | Read       | Dạng tam giác 0–100 %                                         |
| `FineSimulator.Running`                      | Boolean | Read/Write | Bật/dừng mô phỏng                                             |
| `FineSimulator.Alarm`                        | Boolean | Read       | Bật khi Temperature > Setpoint + 10 hoặc TankLevel > 90       |
| `FineSimulator.Setpoint`                     | Double  | Read/Write | Nhiệt độ đặt; chỉ nhận số hữu hạn 0–120                       |
| `FineSimulator.ProcessArea.Tank.Level`       | Double  | Read       | = TankLevel (%); object lồng nhau để thử browse/import đệ quy |
| `FineSimulator.ProcessArea.Tank.Temperature` | Double  | Read       | = Temperature (°C)                                            |
| `FineSimulator.ProcessArea.Motor.Speed`      | Double  | Read       | = FlowRate × 10 (rpm)                                         |
| `FineSimulator.ProcessArea.Motor.Running`    | Boolean | Read       | = Running                                                     |

Write không hợp lệ bị từ chối:

- `Setpoint` ngoài 0–120 → `BadOutOfRange`; sai kiểu → `BadTypeMismatch`.
- `Running` sai kiểu → `BadTypeMismatch`.
- Node read-only → `BadNotWritable`.

## Kết nối bằng UaExpert

1. Add Server → Custom Discovery → nhập `opc.tcp://localhost:4840/FINE/Simulator`.
2. Security Settings: chọn **None / None**, Authentication: **Anonymous**.
3. Connect, rồi mở `Objects > FineSimulator` trong cây address space.
4. Kéo các variable vào Data Access View để xem giá trị realtime.
5. Ghi thử: chọn `Setpoint`, nhập giá trị trong 0–120 và Write; quan sát
   `Temperature` tiến về giá trị mới. Ghi `Running = false` để dừng, `FlowRate`
   sẽ về 0.

## Test và kiểm tra

```bash
pnpm type-check   # kiểm tra kiểu
pnpm lint         # eslint
pnpm format:check # prettier
pnpm test         # unit + integration test (node:test)
pnpm validate     # chạy tất cả bước trên
```

Integration test tự khởi động server trên cổng ngẫu nhiên (không chiếm 4840) và
kết nối bằng OPC UA client thật để browse/read/write/subscribe.

## Node tải (thử hiệu năng)

Đặt `SIMULATOR_TAG_COUNT` để tạo thêm node Double read-only, ví dụ 10.000 node:

```bash
SIMULATOR_TAG_COUNT=10000 pnpm dev
```

- Browse: `FineSimulator` → `Load` → `Group001`…`GroupNNN`, mỗi nhóm
  `SIMULATOR_LOAD_GROUP_SIZE` node (mặc định 500).
- `SIMULATOR_LOAD_GROUP_SIZE=0`: không chia nhóm, mọi node nằm thẳng dưới `Load`
  (Designer browse theo trang và cuộn vô hạn), ví dụ
  `SIMULATOR_TAG_COUNT=50000 SIMULATOR_LOAD_GROUP_SIZE=0 pnpm dev`.
- NodeId: `ns=<index>;s=FineSimulator.Load.Tag00001` … `Tag10000`.
- Tag thứ i chỉ đổi giá trị mỗi `(i % 10) + 1` chu kỳ, nên mỗi chu kỳ chỉ một phần
  tag thay đổi.

## Source và kiểm tra trước bàn giao

`src/config.ts` đọc/validate env; `simulation.ts` giữ state và tick xác định; `address-space.ts` tạo OPC UA nodes; `index.ts` quản lý lifecycle. Import nội bộ dùng đuôi `.ts`, build đổi sang `.js`.

`pnpm validate` chạy type-check, lint, format:check và test; `pnpm build` kiểm tra output chạy được. `pnpm lint:fix` và `pnpm format` sửa file. Xem [AGENTS.md](AGENTS.md) và [README tổng](../README.md).

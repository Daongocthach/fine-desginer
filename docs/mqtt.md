# MQTT

Tài liệu cấu hình và thử nghiệm MQTT trong FINE Designer. Server đăng ký (subscribe) topic của các tag đang được xem, nhận giá trị khi broker đẩy về, và ghi bằng cách publish. Không hỗ trợ QoS 2, topic wildcard cho tag, Sparkplug B hay chứng chỉ client (mTLS).

## Luồng sử dụng

Design → Communication → MQTT → **+** → nhập tên, URL broker (`mqtt://`, `mqtts://`, `ws://`, `wss://`), tên đăng nhập/mật khẩu nếu có, QoS → **Tạo kết nối** → bấm vào kết nối → **Thêm tag** → gắn tag vào widget → Preview/Runtime.

## Dữ liệu lưu

`Datasource.config` (type `MQTT`):

| Trường             | Ý nghĩa                      | Mặc định |
| ------------------ | ---------------------------- | -------- |
| `configVersion`    | phiên bản định dạng          | 1        |
| `endpoint`         | URL broker                   | bắt buộc |
| `username`         | tên đăng nhập                | không có |
| `password`         | mật khẩu (không trả về API)  | không có |
| `clientId`         | client ID cố định            | tự sinh  |
| `qos`              | 0 hoặc 1, cho cả nhận và ghi | 0        |
| `connectTimeoutMs` | 1000–30000                   | 5000     |

Tag MQTT: `address` là topic (không có `+`, `#`), `dataType` là `NUMBER`, `BOOL`, `STRING` hoặc `JSON`. `Tag.config.mqtt`:

| Trường       | Ý nghĩa                                                         |
| ------------ | --------------------------------------------------------------- |
| `jsonPath`   | trường trong payload JSON, ví dụ `data.temperature`, `values.0` |
| `writeTopic` | topic ghi; trống thì ghi vào chính topic đọc                    |
| `retain`     | broker giữ giá trị ghi cho subscriber mới                       |

Không có `jsonPath` thì payload là giá trị (`23.5`, `true`, `ON`, `1`…). Có `jsonPath` thì payload phải là JSON, và giá trị ghi được bọc theo đường dẫn, ví dụ `{"data":{"setpoint":42}}`.

Chất lượng: `GOOD`, `BAD_INVALID_VALUE` (payload không đúng kiểu), `BAD_NOT_FOUND` (thiếu trường JSON), `BAD_CONFIG` (tag sai cấu hình). Broker mất kết nối thì kết nối báo lỗi và giá trị giữ nguyên lần nhận cuối.

## Bảo mật

`MQTT_ALLOWED_HOSTS`: hostname hoặc IP broker phân tách bằng dấu phẩy, hoặc `*`. Mặc định ngoài production là `localhost,127.0.0.1,::1`; ở production để trống nghĩa là không kết nối broker nào.

## Thử với broker giả lập

```bash
pnpm mqtt:broker
```

Broker chạy ở `mqtt://127.0.0.1:1883` và mỗi giây publish (retain):

| Topic               | Payload                       | Tag gợi ý                      |
| ------------------- | ----------------------------- | ------------------------------ |
| `demo/temperature`  | `24.71`                       | `NUMBER`                       |
| `demo/pump/running` | `true` / `false`              | `BOOL`                         |
| `demo/line1`        | `{"speed": 88, "count": 120}` | `NUMBER`, `jsonPath` = `speed` |

Ghi vào `demo/setpoint` thì broker phát lại trên `demo/setpoint/state`: tạo tag đọc `demo/setpoint/state`, quyền đọc và ghi, `writeTopic` = `demo/setpoint`.

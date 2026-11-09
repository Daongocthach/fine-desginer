# Tag từ truy vấn database (DATABASE_QUERY)

Người dùng lưu các câu truy vấn SELECT trên một kết nối database của dự án. Khi gắn tag cho widget, họ chọn một truy vấn → popup toàn màn hình hiện kết quả dạng bảng → bấm nút trên một ô để gắn ô đó vào widget. Ô đó trở thành một **tag thật** (bảng `tags`), nên binding, alarm, historian, script và runtime dùng như mọi tag khác.

## 1. Mô hình: truy vấn đã lưu = một datasource

Không thêm bảng, không migration. Mỗi truy vấn đã lưu là một dòng `datasources`:

| Trường | Giá trị |
| --- | --- |
| `type` | `DATABASE_QUERY` |
| `name` | tên truy vấn (người dùng đặt, ví dụ `furnace`) |
| `externalId` | như các datasource khác tự sinh |
| `config` | xem dưới |

```ts
interface DatabaseQueryConfig {
  connectionId: string      // uuid của ProjectDatabaseConnection cùng dự án
  sql: string               // một SELECT / WITH…SELECT, qua sql-guard
  keyColumn: string | null  // key (columns[].key) của cột khoá; null = chế độ một dòng
  pollIntervalMs: number    // mặc định 5000, kẹp trong [1000, 60000]
}
```

- Xoá truy vấn = xoá datasource → tag của nó bị xoá theo (cascade sẵn có).
- `normalizeConfig` kiểm tra: `connectionId` là uuid và thuộc dự án (nếu kiểm được ở tầng service), `sql` qua `checkSqlQuery`/sql-guard hiện có (từ chối → BadRequest có lý do), `keyColumn` là chuỗi không rỗng hoặc null, kẹp `pollIntervalMs`.
- `configHasSecrets = false`, `endpointKey` → `null` (cho phép nhiều truy vấn trên cùng kết nối), `uniqueTagNames` theo mặc định.

## 2. Tag của một ô

| Cột tag | Giá trị |
| --- | --- |
| `datasourceId` | id truy vấn |
| `address` = `externalId` | `encodeURIComponent(keyValue) + '/' + encodeURIComponent(columnKey)`; chế độ một dòng: `keyValue` rỗng → `/temp` |
| `name` | mặc định `<tên truy vấn>.<keyValue>.<columnKey>` (một dòng: `<tên truy vấn>.<columnKey>`), ký tự không hợp lệ cho tên tag thay bằng `_` |
| `dataType` | suy từ `columns[].type`: `number` → kiểu số thực của dự án, `boolean` → kiểu bool, còn lại → kiểu chuỗi (dùng đúng từ vựng `dataType` hiện có) |
| `access` | `READ` (giai đoạn này không ghi) |

- `normalizeTag` của driver kiểm tra cú pháp địa chỉ (đúng một `/` ở cấp ngoài, phần cột không rỗng, decode được).
- `keyValue` so sánh dạng chuỗi: `String(row[keyColumn]) === keyValue` (DB có thể trả `5` hoặc `"5"`).
- Gắn cùng một ô hai lần → dùng lại tag đã có (unique `projectId + datasourceId + externalId`), không tạo trùng.

## 3. Đọc giá trị (driver `database`)

Driver mới `designer-server/src/modules/datasources/drivers/database-query.driver.ts`:

- `id = 'database'`, `types = ['DATABASE_QUERY']`, `live = true`, không có `write`.
- Đăng ký trong `DatasourceDrivers` (cần `DatabaseQueryService` qua `DriverClients`; xử lý phụ thuộc module NestJS cho đúng, không tạo vòng import gãy).
- `test()` chạy truy vấn một lần, `connected = success`, `message` = thông báo lỗi nếu có.
- Reader: **một truy vấn mỗi chu kỳ cho cả datasource**, chỉ chạy khi đến hạn `pollIntervalMs` (collector gọi `cycle` mỗi giây) và khi có key đang được xem. `readMissing` chạy ngay (không chờ hạn) nhưng không chạy song song hai truy vấn của cùng một datasource.
- Gọi `DatabaseQueryService.executeForRuntime({ projectId, connectionId, sql, maxRows: 500 })` (không trả `detail` thô).
- Ánh xạ mỗi key đang xem → ô:

| Tình huống | Giá trị lưu |
| --- | --- |
| tìm thấy ô | `value` = ô; nếu `columns[].type === 'number'` và ô là chuỗi số → `Number(...)`; quality `Good` |
| ô `null` | `value: null`, quality `Uncertain` |
| không có dòng nào có khoá đó (hoặc một dòng mà kết quả rỗng) | giữ giá trị cũ nếu có, quality `Bad`, lý do "row not found" |
| không có cột | quality `Bad`, "column not found" |
| khoá trùng nhiều dòng | lấy dòng đầu |
| truy vấn lỗi / timeout / `truncated` | mọi key của datasource quality `Bad` với cùng thông báo |

Dùng đúng chuỗi quality và cách ghi lỗi mà các driver khác dùng với `ReaderState`/`TagValueStore`.

## 4. Runtime

Dự án publish phải đọc được tag `DATABASE_QUERY`: kiểm tra `runtime-publication.service.ts` (và đường đi datasource/tag của runtime) để datasource loại này cùng kết nối database được đưa vào bản publish như widget Data Table đã làm. Nếu đã có sẵn thì chỉ thêm test chứng minh.

## 5. API

Không thêm endpoint mới nếu không cần:

- Danh sách/tạo/sửa/xoá truy vấn đã lưu: API datasource hiện có, lọc `type = DATABASE_QUERY`.
- Chạy để xem bảng trong popup: `POST /projects/:projectId/database-connections/:connectionId/query` hiện có (`{ query, maxRows }` → `DatabaseQueryOutcome`).
- Tạo tag cho một ô: API tạo tag hiện có (`address`, `dataType`, `name`, `datasourceId`); nếu tag cùng địa chỉ đã có trong danh sách tag dự án thì dùng lại.

## 6. Giao diện

**Lối vào:** popup quản lý tag dùng khi gắn tag (`TagManagerDialog` → `ProjectDataTab` chế độ chọn tag) có thêm mục **Truy vấn** liệt kê các truy vấn đã lưu và nút tạo truy vấn mới. Chọn một truy vấn → mở popup bảng.

**Popup bảng — toàn màn hình, tối giản:**

```
┌──────────────────────────────────────────────────────────────────┐
│ [furnace      ]  [MES ▾]  Khoá [line ▾]        [Chạy] [Lưu]   ✕  │
│ ┌──────────────────────────────────────────────────────────────┐ │
│ │ SELECT line, temp, status FROM furnace                       │ │  (mono, 3–6 dòng)
│ └──────────────────────────────────────────────────────────────┘ │
│  line      temp            status                                │  (header dính)
│  L1        812       ⊕     RUN        ●                          │
│  L2        790             STOP                                  │
└──────────────────────────────────────────────────────────────────┘
```

- `Dialog` shadcn kích thước `calc(100vw-32px) × calc(100dvh-32px)`, bo góc, không viền thừa.
- Một hàng công cụ duy nhất: tên, kết nối, cột khoá (thêm lựa chọn "Một dòng"), Chạy, Lưu, đóng.
- **Không** đoạn chữ hướng dẫn, **không** icon trang trí. Trạng thái rỗng/lỗi: một dòng chữ ngắn ở giữa bảng.
- Bảng: header dính, cuộn trong vùng bảng, chữ số canh phải, font tabular.
- Nút gắn trên mỗi ô: nút icon nhỏ chỉ hiện khi hover/focus ô (bàn phím vẫn tới được), có `aria-label`. Ô đã là tag: chấm nhỏ màu primary. Cột khoá và các dòng ngoài dòng đầu ở chế độ một dòng: không có nút.
- Bấm nút: lưu truy vấn nếu chưa lưu hoặc đã sửa → tìm/tạo tag → gọi `onPickTag(tag)` như chọn tag thường → đóng popup.
- Đổi SQL/khoá khi đã có tag: vẫn cho lưu (tag cũ sẽ báo Bad nếu không còn khớp).
- Mọi chữ qua i18n (`vi` là nguồn, thêm `en`, `zh`).

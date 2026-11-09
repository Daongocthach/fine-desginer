# Tag từ HTTP API (HTTP_API)

Lý do: nhiều hệ thống trong nhà máy (ví dụ Flask `http://192.168.8.59:5000/api/v1/...`) không trả header CORS, nên trình duyệt chặn `fetch()` trực tiếp từ Designer/runtime. Tính năng này cho **designer-server gọi API phía server** (không dính CORS) rồi đưa dữ liệu thành tag như mọi tag khác.

Làm **giống hệt mô hình DATABASE_QUERY** (`docs/database-query-tags.md`): một API đã lưu = một datasource; mỗi ô (dòng × cột) của kết quả = một tag; popup bảng toàn màn hình để chọn ô.

## 1. Datasource

| Trường | Giá trị |
| --- | --- |
| `type` | `HTTP_API` |
| `name` | tên người dùng đặt (ví dụ `running_products`) |
| `config` | xem dưới |

```ts
interface HttpApiConfig {
  url: string                      // bắt buộc, chỉ http: hoặc https:, parse được bằng new URL()
  method: 'GET' | 'POST'           // mặc định 'GET'
  headers: Record<string, string>  // mặc định {}; tên header hợp lệ, tối đa 20 cái
  body: string | null              // chỉ dùng khi POST (gửi nguyên văn; Content-Type do headers quyết định)
  rowsPath: string                 // đường dẫn chấm tới mảng dòng, '' = gốc. Ví dụ 'data'
  keyColumn: string | null         // cột khoá; null = chế độ một dòng
  pollIntervalMs: number           // mặc định 5000, kẹp [1000, 60000]
}
```

- `configHasSecrets = false` (giai đoạn này; header như Authorization lưu thường), `endpointKey` → `null`.
- Xoá datasource → tag cascade như sẵn có.

## 2. Chuyển JSON → bảng (hàm thuần, dùng chung preview và reader)

`httpJsonToTable(json, rowsPath, maxRows = 500) → { columns: {key, type}[], rows: Record<string, unknown>[], truncated }`

1. Lấy nút theo `rowsPath` (tách `.`, chỉ số mảng dạng số được phép, ví dụ `result.items`). Không tìm thấy → lỗi `"rowsPath not found"`.
2. Nút là mảng → mỗi phần tử object là một dòng (phần tử không phải object → dòng `{ value: phần_tử }`). Nút là object → một dòng. Còn lại → một dòng `{ value: nút }`.
3. Giá trị lồng (object/mảng) trong một dòng: làm phẳng một cấp bằng `a.b`; sâu hơn → `JSON.stringify`.
4. `columns` = hợp các key theo thứ tự xuất hiện; `type` suy như DATABASE_QUERY (`number` / `boolean` / `string`; toàn null → `string`). Chuỗi số không tự đổi kiểu cột.
5. Quá `maxRows` → cắt, `truncated = true`.

Ví dụ với API mẫu (`{ "data": [ {area, id, product, setno, system, time_updated}, ... ], "status": true }`), `rowsPath = 'data'`, `keyColumn = 'setno'` → tag `running_products.2.product` …

## 3. Gọi HTTP phía server (`HttpApiClient` / service)

- Dùng `fetch` có sẵn của Node (không cài package).
- Timeout 10 s (`AbortSignal.timeout`), giới hạn thân trả về 2 MB (đọc stream, vượt → lỗi `"response too large"`), `redirect: 'follow'` nhưng URL cuối vẫn phải là http/https.
- Status không 2xx → lỗi `"HTTP <status>"`. Không parse được JSON → lỗi `"invalid JSON"`.
- Không bao giờ trả stack/chi tiết nội bộ ra client; chỉ thông báo ngắn ở trên.

## 4. Tag của một ô

Giống DATABASE_QUERY: `address = encodeURIComponent(keyValue) + '/' + encodeURIComponent(columnKey)` (một dòng: `/<cột>`), `access = READ`, `dataType` suy từ kiểu cột, tên mặc định `<tên>.<keyValue>.<cột>`. Dùng lại hàm địa chỉ ô của database-query nếu tách ra được (đưa vào file dùng chung, không nhân bản).

## 5. Driver `http`

`designer-server/src/modules/datasources/drivers/http-api.driver.ts`: `id = 'http'`, `types = ['HTTP_API']`, `live = true`, không `write`. Hành vi reader **y như DatabaseQueryReader** (một request mỗi chu kỳ cho cả datasource, theo `pollIntervalMs`, chỉ khi có key đang xem, `readMissing` không chạy song song, cùng bảng quality: Good / Uncertain khi null / Bad "row not found" giữ giá trị cũ / Bad "column not found" / lỗi request → mọi key Bad). Nếu được, tách phần chung của reader thành lớp/hàm dùng chung cho cả hai driver để không vượt 500 dòng và không lặp code. `test()` gọi API một lần. Đăng ký trong `DatasourceDrivers`; nếu `driver-ids`/`ENABLED_DRIVERS` có danh sách driver tuỳ chọn thì thêm `http` theo cùng cách database.

## 6. API mới (duy nhất)

`POST /projects/:projectId/datasources/http-api/preview` — cùng guard/quyền với tạo datasource của dự án.

Body: `{ url, method?, headers?, body?, rowsPath? }` (validate như config).
Trả 200: `{ success: true, columns, rows, truncated }` hoặc `{ success: false, message }` (lỗi gọi API không phải lỗi HTTP của endpoint này; chỉ config sai mới 400).

CRUD datasource và tạo tag: dùng API sẵn có như DATABASE_QUERY.

## 7. Runtime

Dự án publish phải đọc được tag `HTTP_API` (datasource đi theo bản publish như DATABASE_QUERY). Kiểm tra đường publish/runtime, thêm test chứng minh.

## 8. Giao diện

Như DATABASE_QUERY, mục **HTTP API** cạnh mục **Truy vấn** trong popup chọn tag (`ProjectDataTab` chế độ chọn tag). Popup bảng toàn màn hình, một hàng công cụ:

```
[tên] [GET▾] [URL ...................................] Dòng [data] Khoá [setno▾]  [Chạy] [Lưu] ✕
(Thu gọn: "Headers / Body" — mở ra là textarea mono, mỗi dòng "Tên: giá trị"; body chỉ hiện khi POST)
bảng kết quả: header dính, nút gắn hiện khi hover/focus ô, chấm primary cho ô đã là tag
```

Không thêm đoạn hướng dẫn hay icon trang trí. Mọi chữ qua i18n (`vi` nguồn, thêm `en`, `zh`). Dùng shadcn/ui + Tailwind. Tái sử dụng component bảng/ô của `DatabaseQueryTagDialog` (tách thành component dùng chung) thay vì sao chép.

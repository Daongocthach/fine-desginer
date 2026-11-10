# REST API client (tab "REST API" kiểu Postman)

Tab mới ở thanh bên trái của Designer, **ngay bên phải tab "Cơ sở dữ liệu"**. Người dùng soạn request GET/POST/PUT/DELETE, bấm Send xem response (như Postman), lưu request thành **hàm** có tên, rồi gọi trong script bằng `ctx.api(name, vars?)`.

Giai đoạn test: không mã hoá header/token, lưu như config hiện tại.

## Lưu trữ: dùng lại datasource `HTTP_API`

Không thêm bảng/migration. Mỗi request đã lưu = một datasource `type = 'HTTP_API'` của dự án (đúng thứ `ctx.api(name)` đang gọi, xem `docs/script-http-api.md`, `docs/http-api-tags.md`). Tạo/sửa/xoá qua CRUD datasource sẵn có (`POST/PATCH/DELETE /projects/:projectId/datasources[/:id]`).

`config` của HTTP_API mở rộng:

| Field | Kiểu | Ghi chú |
| --- | --- | --- |
| `url` | string | http/https. Có thể chứa biến `{{tên}}` |
| `method` | `'GET' \| 'POST' \| 'PUT' \| 'DELETE'` | trước đây chỉ GET/POST |
| `headers` | `Record<string,string>` | ≤ 20 header, có thể chứa `{{tên}}` trong value |
| `body` | string \| null | giữ cho POST/PUT/DELETE (GET bỏ body). Có thể chứa `{{tên}}` |
| `rowsPath`, `keyColumn`, `pollIntervalMs` | như cũ | chỉ dùng cho tag |
| `description` | string, ≤ 500, tuỳ chọn | mô tả hàm, hiện trong UI |

- **Tag chỉ đọc bằng GET/POST.** Reader/driver HTTP_API gặp method PUT/DELETE → coi như lỗi request (`Method not supported for tags`), không gọi API. Dialog tạo tag HTTP API giữ chọn GET/POST.
- **Tên HTTP_API là duy nhất trong dự án** (vì script gọi theo tên). Tạo/sửa trùng tên một HTTP_API khác của cùng dự án → `409 Conflict`, message `HTTP API "<name>" already exists`.
- Tên hàm khuyến nghị dạng định danh (`get_products`), nhưng server không ép.

## Kiểu body (raw / form-data / x-www-form-urlencoded)

Thêm vào `config` của HTTP_API, **tương thích ngược** (datasource cũ không có hai field này = raw):

| Field | Kiểu | Ghi chú |
| --- | --- | --- |
| `bodyType` | `'raw' \| 'form-data' \| 'urlencoded'`, mặc định `'raw'` | `'none'` không lưu: body rỗng = `null` |
| `body` | string \| null | chỉ dùng khi `raw` (JSON/text) |
| `formFields` | `{ key: string; value: string; enabled: boolean }[]`, ≤ 100 dòng | chỉ dùng khi `form-data` hoặc `urlencoded` |

- `form-data`: text fields, gửi `multipart/form-data` (Node `FormData`; **không** đặt `Content-Type` thủ công — boundary do fetch sinh; nếu người dùng đặt `Content-Type` trong headers thì bỏ header đó khi gửi). Không hỗ trợ upload file.
- `urlencoded`: `application/x-www-form-urlencoded` qua `URLSearchParams`; nếu chưa có `Content-Type` thì tự đặt.
- Dòng `enabled: false` bỏ qua. `key` rỗng (sau trim) bị bỏ qua. Key/value có thể chứa `{{tên}}` (thay như URL, không encode thêm khi là form-urlencoded vì `URLSearchParams` tự encode; với form-data giá trị thô).
- Với `raw`: giữ nguyên hành vi hiện tại (kể cả tự thêm `Content-Type: application/json` khi body là JSON).
- GET vẫn không gửi body (kể cả form). Tag driver chỉ GET/POST như cũ.
- Web: Body tab có select kiểu body; `raw` dùng textarea, hai kiểu form dùng bảng key/value (`RestKeyValueTable`). Lưu/Gửi map đúng `bodyType`, `body`, `formFields`.

## Biến `{{tên}}`

Tên biến: `[A-Za-z_][A-Za-z0-9_]*`, cho phép khoảng trắng trong ngoặc (`{{ id }}`).
Thay khi gọi, theo `vars: Record<string, string | number | boolean | null>`:

- Trong `url`: giá trị `encodeURIComponent(String(v))`.
- Trong value header: `String(v)`; kết quả có `\r`/`\n`/`\0` → lỗi `Invalid headers`.
- Trong `body`: `String(v)` thô (người dùng tự đặt ngoặc kép trong JSON: `{"name": "{{name}}", "qty": {{qty}}}`). `null` → `null`.
- Biến xuất hiện mà không có trong `vars` → lỗi `missing variable "<tên>"` (không gửi request).
- `vars` thừa bị bỏ qua. Tối đa 50 key, mỗi value string ≤ 2000 ký tự.

Hàm thuần dùng chung: `designer-server/src/modules/datasources/http-api/http-api-vars.ts` (`applyHttpApiVars(config, vars)`, `httpApiVarNames(config)`); web có bản tương đương `designer-web/src/features/rest-api/utils/rest-api-vars.utils.ts` (`extractVarNames`) chỉ để hiển thị.

## Gửi request: `HttpApiClient.send()`

Khác `fetchJson()` (giữ nguyên cho tag/preview): trả response thô kể cả khi không 2xx.

```ts
type HttpApiSendResult =
  | { success: true; status: number; statusText: string; durationMs: number;
      headers: Record<string, string>; body: string; json?: unknown; truncated: false }
  | { success: false; message: string; durationMs: number }
```

- Giới hạn như cũ: timeout 10 s, response ≤ 2 MB (quá → `success:false`, `response too large`), chỉ http/https, `redirect: 'follow'`.
- `json` có khi body parse được JSON (bỏ qua content-type). Body rỗng → `body: ''`, không có `json`.
- Như Postman: body parse được JSON mà chưa có header `Content-Type` → tự gửi `Content-Type: application/json` (`withJsonContentType`).
- `success:true` nghĩa là **có response HTTP** (kể cả 404/500). `success:false` là lỗi mạng/timeout/URL.

## Endpoint

### 1. Send thử (Designer, chưa cần lưu) — MỚI

`POST /api/projects/:projectId/datasources/http-api/send` — quyền `ProjectPermission.EDIT`, throttle 60/phút/user (`UserThrottlerGuard`).

Body (DTO `SendHttpApiDto`):
```json
{ "url": "https://x/api/{{id}}", "method": "PUT",
  "headers": { "Content-Type": "application/json" },
  "body": "{\"a\":{{a}}}", "vars": { "id": 5, "a": 1 } }
```
Trả 200 `HttpApiSendResult`. Config sai (URL, method, headers) → 400 như `httpApiConfig`. Thiếu biến → 400 `missing variable "x"`.

### 2. Gọi hàm đã lưu — MỞ RỘNG body hiện có

- Designer: `POST /api/projects/:projectId/datasources/http-api/call` (quyền VIEW).
- Runtime: `POST /api/runtime/:projectId/http-api/call` (public, `assertPublished`, throttle 120/phút).

Body: `{ "name": string, "vars"?: Record<string, string|number|boolean|null> }`.

Trả 200:
- `{ success: true, data, status }` khi response 2xx. `data` = JSON đã parse; nếu không phải JSON → chuỗi body; body rỗng → `null`.
- `{ success: false, message, status? }` khi không 2xx (`message = "HTTP <status>"`) hoặc lỗi mạng/timeout/thiếu biến.
- Không có hàm tên đó → 404 `HTTP API "<name>" not found`.

Tương thích ngược: gọi không có `vars` với GET/POST trả JSON như trước.

## Script: `ctx.api(name, vars?)`

```js
export async function loadProduct(ctx) {
  const product = await ctx.api('get_product', { id: 42 })
  await ctx.api('update_product', { id: 42, qty: 10 })
}
```

- `vars` tuỳ chọn, object phẳng. Frame gửi `call(callId, 'api', [String(name), vars ?? {}])`.
- `ScriptHostOptions.callApi?: (name: string, vars?: Record<string, unknown>) => Promise<unknown>`.
- `callProjectHttpApi(projectId, name, vars?)`, `callRuntimeHttpApi(projectId, name, vars?)` gửi `vars`.
- Kiểu `ctx` trong Monaco/gợi ý: `api(name: string, vars?: Record<string, string | number | boolean | null>): Promise<any>`.
- Console Test run: `api("get_product", {"id":42})`.

## Web: feature `designer-web/src/features/rest-api/`

Cấu trúc chuẩn (`components/ hooks/ services/ types/ utils/ rest-api.keys.ts`, xem `designer-web/docs/conventions.md`). shadcn/ui + Tailwind, i18n vi/en/zh, mỗi file < 500 dòng.

- **Tab sidebar** `id: 'restApi'`, icon `Globe` (lucide), đặt ngay sau `'database'` trong `project-nav.constants.ts`; thêm vào `ProjectSidebarTab`, `VALID_SIDEBAR_TABS`, nhánh render trong `DesignerProjectSidebar.tsx`. i18n: `designer.sidebar.menu.restApi` = "REST API", `designer.sidebar.restApiLabel`.
- **Panel sidebar** `RestApiSidebarPanel`: danh sách hàm (badge method màu: GET xanh lá, POST vàng, PUT xanh dương, DELETE đỏ + tên + mô tả ngắn), ô tìm, nút "Request mới". Bấm một hàm hoặc "Request mới" → mở **dialog Postman** lớn (`w-[min(1280px,calc(100vw-32px))] h-[min(820px,calc(100dvh-32px))]`, như dialog bảng ngôn ngữ).
- **Dialog Postman** `RestApiClientDialog`:
  - Cột trái: danh sách hàm đã lưu (chọn để mở), nút thêm.
  - Hàng request: Select method (GET/POST/PUT/DELETE) + Input URL + nút **Send** + nút **Lưu** (+ "Lưu thành…" đặt tên/mô tả; hàm mới bắt buộc nhập tên).
  - Tabs: **Params** (bảng key/value đồng bộ hai chiều với query string của URL), **Headers** (bảng key/value, bật/tắt từng dòng), **Body** (Textarea, nút "Format JSON"; ẩn/disabled với GET), **Biến** (liệt kê biến `{{...}}` tìm thấy, nhập giá trị test — dùng làm `vars` khi Send).
  - Vùng response: status (màu theo 2xx/4xx/5xx), thời gian ms, kích thước; Tabs **Body** (JSON pretty nếu có `json`, ngược lại text) / **Headers**; trạng thái lỗi mạng hiện `message`.
  - Khối "Gọi trong script": snippet `await ctx.api('<name>', { <biến>: ... })` có nút copy.
  - Không có quyền EDIT → chỉ xem, không Send/Lưu/Xoá.
  - Có nút Xoá hàm (xác nhận), dùng xoá datasource sẵn có.
- **Database panel**: bỏ khối `DatabaseQueryTagList type="HTTP_API"` khỏi `DatabaseConnectionsSidebarPanel.tsx` và đặt nó ở cuối `RestApiSidebarPanel` (tag từ HTTP API giờ nằm ở tab REST API). Code tab giữ nguyên.
- Service: `sendHttpApi(projectId, payload)` → endpoint (1); list/create/update/delete dùng `datasource.service.ts` sẵn có (lọc `type === 'HTTP_API'`). Query keys trong `rest-api.keys.ts`; invalidate cùng key datasource để danh sách tag HTTP API cập nhật.
- `HttpApiConfig.method` trên web mở rộng thành `'GET' | 'POST' | 'PUT' | 'DELETE'`; `HttpApiTagDialog` vẫn chỉ cho chọn GET/POST.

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

## Auth: đăng nhập, lưu token vào biến nội bộ dự án, gắn Bearer cho hàm khác

Token thuộc **dự án**, lưu trong **biến nội bộ** (internal variable, bảng `internal_variable_values`), nên Designer, runtime, script và tag dùng chung, khởi động lại vẫn còn, xem/sửa được trong Quản lý biến, script đọc bằng `ctx.getVar(name)`. Giai đoạn test: không mã hoá.

### Config HTTP_API thêm (tương thích ngược, thiếu = không đổi hành vi)

```ts
saveToVariables?: { path: string; variable: string }[]   // ≤ 10 dòng
auth?: {
  type: 'none' | 'bearer'            // mặc định 'none'
  variable?: string                  // bearer: tên biến nội bộ chứa access token
  loginFunction?: string             // tên hàm HTTP_API gọi khi chưa có token hoặc bị 401
  refreshFunction?: string           // tuỳ chọn: thử trước loginFunction khi bị 401
}
```

- `path`: đường dẫn trong JSON response, dạng `access_token`, `data.token`, `items.0.id`; chấp nhận tiền tố `$.`. Không thấy path → bỏ qua dòng đó (không lỗi).
- `variable`: tên biến nội bộ **đã có** của dự án (không tự tạo ở server). Biến không tồn tại → bỏ qua dòng đó, ghi vào `savedVariables` với `error`.

### Server

1. **Lưu kết quả vào biến** (`saveToVariables`): sau mỗi lần gọi hàm (send/call) có response 2xx và JSON, với từng dòng: lấy giá trị theo `path`, ghi vào biến bằng `TagWriteService.writeVariable(projectId, { name, value, consumer: 'designer' })` (giá trị object/array ghi nguyên cho biến JSON; biến STRING nhận string/number/boolean như quy tắc hiện có). Kết quả send/call có thêm `savedVariables?: { variable: string; ok: boolean; error?: string }[]`.
2. **Gắn Bearer** (`auth.type = 'bearer'`): trước khi gửi, đọc giá trị hiện tại của `auth.variable` (cùng cách endpoint `variables/read`: `TagWriteService.variableId` + `TagValuesService.read(..., mode 'live')`). Có giá trị chuỗi khác rỗng → thêm header `Authorization: Bearer <value>` trừ khi headers đã có `Authorization` (không phân biệt hoa thường).
3. **Tự đăng nhập**: nếu biến rỗng/không có và có `loginFunction` → gọi hàm đó trước (nó tự lưu token qua `saveToVariables`), đọc lại biến rồi gửi.
4. **401**: nếu response 401 và có `refreshFunction`/`loginFunction` → gọi `refreshFunction` (nếu có; lỗi hoặc không 2xx thì gọi tiếp `loginFunction`), đọc lại biến, **thử lại đúng một lần**.
5. **Một lần tại một thời điểm**: login/refresh của cùng `projectId + tên hàm` dùng chung một Promise đang chạy (single-flight).
6. **Không đệ quy**: khi gọi `loginFunction`/`refreshFunction` thì không áp bước 3–4 cho chính lời gọi đó (độ sâu 1).
7. Áp dụng cho: `POST .../http-api/send` (draft cũng có `auth`, `saveToVariables`), `POST .../http-api/call` (designer) và `POST /runtime/:projectId/http-api/call`. Tag HTTP_API: gắn Bearer từ biến nếu driver có `projectId`; không tự login (ghi rõ nếu không làm được).
8. Logic nằm ở service riêng (`http-api-auth.service.ts`), không nhồi vào controller; mỗi file < 500 dòng.

### Web

- Tab mới **Auth** trong dialog REST API (sau Body, trước Biến):
  - Select kiểu: Không / Bearer token.
  - Bearer: chọn biến nội bộ (danh sách biến của dự án, có nút "Tạo biến" tạo biến STRING bằng API tạo biến sẵn có), chọn hàm đăng nhập và hàm refresh (tuỳ chọn) từ danh sách hàm đã lưu (trừ chính hàm đang mở).
  - Hiện trạng thái biến: "Đã có token" (hiện 8 ký tự đầu + "…") hoặc "Chưa có token".
- Tab mới **Lưu vào biến** (hoặc khối trong tab Auth): bảng `path → biến` (chọn biến từ danh sách), thêm/xoá dòng.
- Response panel: nếu có `savedVariables` thì hiện dòng nhỏ "Đã lưu vào biến: a, b" (lỗi hiện màu destructive).
- Draft ↔ config map `auth`, `saveToVariables`; dirty tracking gồm 2 field này. i18n vi/en/zh.

Ví dụ: hàm `login` (POST) lưu `access_token → api_token`; hàm `me` (GET) Auth Bearer biến `api_token`, hàm đăng nhập `login`. Script: `await ctx.api('me')`.

<!-- Ghi chú: mục dưới đây là sự kiện KEY của widget (không thuộc REST API). Giữ ở đây để tiện theo dõi cùng đợt thay đổi. -->

## Sự kiện KEY cho widget (nhấn phím khi có tiêu điểm trong widget)

Mục đích: trang Login bấm Enter ở ô mật khẩu thì chạy giống nút Sign In. Dùng chung cho mọi widget (nút, ô nhập, …), không thêm sự kiện riêng cho từng loại.

- **Tên sự kiện:** `KEY`. Thêm vào `WIDGET_EVENTS` và `DESIGNER_WIDGET_EVENTS` (web) và danh sách sự kiện hợp lệ (server `hmi-core/script-actions.ts`, `common/validation/widget-actions.ts`).
- **Cấu hình hành động:** `config.key` — một trong: `Enter`, `Escape`, `Tab`, `F1`…`F12`, `Delete`, `Backspace`, hoặc một ký tự đơn. Bắt buộc với sự kiện KEY, sai → lỗi validation (server) / không lưu được (designer).
- **Khi nào bắn:** keydown xảy ra **bên trong khung widget** (kể cả khi tiêu điểm ở ô nhập con — sự kiện nổi bọt lên khung), và `event.key === config.key`. Phím khác bỏ qua. Chỉ bắn khi widget có ít nhất một hành động KEY (không tốn xử lý cho widget khác).
- **Thứ tự:** ô nhập lưu giá trị (`commit`) trước, rồi mới bắn KEY, để hành động đọc được giá trị mới nhất (`ctx.widget(...).value()`). Nếu lưu là bất đồng bộ thì KEY phải chờ lưu xong (có thể đưa vào cùng hàng đợi của widget).
- **Chạy:** hành động trong chuỗi KEY chạy như CLICK (cùng hàng đợi `enqueue`, cùng `runActionChain`); không bị chặn bởi `requireConfirm` của nút trừ khi hành động đó vốn bị chặn.
- **Designer:** khi chọn sự kiện KEY, hiện ô chọn phím (select với danh sách trên). Hành động trong bảng sự kiện hiển thị "Khi nhấn {key}".
- **Không làm:** sự kiện KEY cấp màn hình (nhấn phím ở bất kỳ đâu trên trang); phím tổ hợp (Ctrl+S); KEY_DOWN/KEY_UP.
- **Kiểm tra:** Enter trong ô mật khẩu của trang Login gọi `login` và chuyển trang khi đúng mật khẩu; Enter trên nút có tiêu điểm vẫn chạy CLICK như trước; widget không có hành động KEY không đổi hành vi.

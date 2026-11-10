# `ctx.api(name)` — script gọi HTTP API qua designer-server

Lý do: API trong nhà máy (ví dụ Flask `http://192.168.8.59:5000/api/v1/...`) không trả header CORS, nên `fetch()` trong script (iframe sandbox, origin `null`) luôn bị trình duyệt chặn ("Failed to fetch"). Không sửa được API đó, nên script gọi qua designer-server.

Chỉ gọi được API **đã lưu thành datasource `HTTP_API`** của dự án (xem `docs/http-api-tags.md`). Không có proxy URL tuỳ ý (tránh SSRF vào mạng nội bộ).

## Cách dùng trong script

```js
export async function loadProductCodes(ctx) {
  const { data } = await ctx.api('running_products')   // tên datasource HTTP_API
  const options = [...new Set(data.map((item) => item.product))]
}
```

- `ctx.api(name: string): Promise<unknown>` → JSON gốc API trả về (đã parse, **không** áp `rowsPath`/bảng).
- Lỗi (không có datasource tên đó, HTTP không 2xx, timeout, JSON sai, quá 2 MB) → promise reject với thông báo ngắn, ví dụ `HTTP 500`, `invalid JSON`, `HTTP API "x" not found`.
- Dùng được cả ở **Test run** trong Designer (chế độ mock vẫn gọi thật, như `fetch`, vì chỉ đọc) và ở **runtime/preview**. Console Test run ghi một dòng `command` `api("running_products")`.
- Method/headers/body lấy từ config datasource; script không truyền được tham số trong giai đoạn này.

## Server

Dùng chung một hàm trong `HttpApiClient`: gọi theo config, trả JSON gốc (`fetchJson(config) → { success: true, json } | { success: false, message }`); `execute()` (preview/bảng) dùng lại hàm này rồi `httpJsonToTable`. Giữ nguyên giới hạn: timeout 10 s, 2 MB, chỉ http/https.

1. Designer (cần đăng nhập): `POST /projects/:projectId/datasources/http-api/call`, body `{ name: string }` (1–200 ký tự), quyền `ProjectPermission.VIEW`. Tìm datasource `type = 'HTTP_API'`, `name` trùng, thuộc project.
2. Runtime (public, như các route `runtime/:projectId`): `POST /runtime/:projectId/http-api/call`, body `{ name }`. Phải `assertPublished(projectId)` trước; tìm datasource HTTP_API của project theo tên. Có throttle hợp lý (ví dụ 120 lần/phút/IP).

Trả 200: `{ success: true, data: <json> }` hoặc `{ success: false, message }`. Không có datasource → 404 với message `HTTP API "<name>" not found`. Không trả stack/chi tiết nội bộ.

## Web

- `ScriptHostOptions` thêm `callApi?: (name: string) => Promise<unknown>` (độc lập với bridge, vì Test run không có bridge).
- Trong frame: `ctx.api = (name) => call(callId, 'api', [String(name)])`. Cập nhật comment danh sách message.
- Controller: op `'api'` xử lý **trước** nhánh mock/không-bridge: không có `callApi` → reply lỗi `unavailable`; có → gọi, `success:false` → reply lỗi bằng message.
- Test run (Designer) truyền `callApi` gọi endpoint (1); runtime/preview truyền `callApi` gọi endpoint (2).
- Gợi ý/kiểu `ctx` trong Monaco (nếu có khai báo type cho `ctx`) thêm `api(name: string): Promise<any>`.

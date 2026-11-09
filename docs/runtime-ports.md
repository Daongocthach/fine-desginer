# Runtime theo cổng riêng (mỗi project một cổng)

Mỗi project đã publish có thể mở Runtime tại `http://<IP-hoặc-tên-máy>:<cổng>/`
(ví dụ `http://10.10.1.20:9001/`), song song với link cũ `/runtime/<projectId>` (vẫn giữ nguyên).

Quyết định đã chốt:
- Cổng **tự cấp** khi publish lần đầu (cổng trống nhỏ nhất trong dải), người dùng **sửa được**.
- Cổng runtime chạy **HTTP thuần** (không TLS). Trang Designer vẫn HTTPS như cũ.
- Dải mặc định **9001–9050**.

## Cấu hình (env)

| Biến | Ở đâu | Ý nghĩa |
| --- | --- | --- |
| `RUNTIME_PORT_FIRST`, `RUNTIME_PORT_LAST` | server + web (nginx), `.env` site | Dải cổng. Cả hai trống ⇒ tính năng tắt (không cấp cổng, PUT trả 400). Phải 1024–65535, FIRST ≤ LAST, tối đa 200 cổng. |
| `RUNTIME_PORT_LISTEN` | server | `true` ⇒ server tự nghe thêm trên từng cổng trong dải (dev / chạy không nginx). Mặc định `false`. |

## Header nội bộ

`X-Fine-Runtime-Port: <số cổng>` — do nginx (hoặc listener phụ của server khi `RUNTIME_PORT_LISTEN=true`) gắn vào
mọi request đến qua cổng runtime. Khối server HTTPS chính của nginx phải xoá header này (`proxy_set_header X-Fine-Runtime-Port "";`).

## Database

`projects.runtime_port INT NULL UNIQUE` — Prisma: `runtimePort Int? @unique @map("runtime_port")` trên model `Project`.
Có migration Prisma và file SQL song song `database/migrations/051_project_runtime_port.sql`.

## Cấp cổng

Khi `POST /api/projects/:id/publish` và tính năng bật và `runtimePort` đang null ⇒ gán cổng trống nhỏ nhất trong dải
(đụng unique ⇒ thử cổng kế tiếp). Hết cổng ⇒ vẫn publish bình thường, `runtimePort` để null, ghi log warn.

## API

- Mọi response trả về project (list, chi tiết, kết quả publish nếu trả project) có thêm `runtimePort: number | null`.
- `GET /api/projects/:id/runtime-port` (quyền như xem project) → `{ runtimePort: number | null, first: number | null, last: number | null }`.
- `PUT /api/projects/:id/runtime-port` (ADMIN), body `{ port: number | null }` → cùng shape như GET.
  - `null` ⇒ bỏ gán cổng.
  - Tính năng tắt hoặc ngoài dải ⇒ 400 (message nêu dải hợp lệ).
  - Cổng đang thuộc project khác ⇒ 409 (message nêu tên project đó).

## Phục vụ trên cổng runtime

Request có header `X-Fine-Runtime-Port`:
- Đường dẫn bắt đầu bằng `/api/`, `/uploads/`, `/runtime/`, `/runtime-releases/`, `/runtime-template/` ⇒ xử lý như bình thường.
- GET/HEAD khác (`/`, `/<screenId>`, …) ⇒ tìm project có `runtimePort` = cổng đó ⇒ trả entry runtime
  (y hệt `RuntimeSiteService.entry(projectId)`: index.html của release active, no-store, CSP runtime).
  Không có project ⇒ 404 trang HTML ngắn "Cổng này chưa gắn với project nào".

## Runtime SPA ở chế độ gốc

index.html đã có `<meta name="fine-runtime-project">`. Khi `location.pathname` **không** bắt đầu bằng `/runtime/`
(tức đang ở cổng riêng) ⇒ chế độ gốc: route `/` và `/:screenId`, projectId lấy từ meta; mọi điều hướng màn hình dùng
`/<screenId>` thay vì `/runtime/<projectId>/<screenId>`. API/WebSocket/media giữ nguyên đường dẫn tuyệt đối như cũ.

## Link hiển thị trong Designer

`runtimePort` khác null ⇒ link `http://<window.location.hostname>:<runtimePort>/` (IPv6 bọc `[...]`), mở tab mới.
Ngược lại ⇒ link cũ `/runtime/<projectId>`.

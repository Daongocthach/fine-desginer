# MCP: Claude Code, VSCode dùng công cụ thiết kế

Đối chiếu source ngày 20/10/2026. Code: `designer-server/src/modules/mcp/` (backend), `designer-web/src/features/settings/components/access-tokens/` và `pages/AccessTokensPage.tsx` (frontend).

Server mở endpoint [Model Context Protocol](https://modelcontextprotocol.io) tại `POST /api/mcp`. Claude Code, VSCode (Copilot) và các client MCP khác gọi **cùng bộ công cụ** với [Trợ lý thiết kế](designer-agent.md) (`AGENT_TOOLS`): đọc màn hình, tìm và đoán tag, gắn tag, thêm thiết bị, tạo/sửa tag. DB vẫn là nguồn chính; không có file project nào trên máy người dùng.

## Kết nối

1. Web: **Cài đặt → Token truy cập (MCP)** (`/settings/access-tokens`) → **Tạo token**. Token (`fdp_…`) chỉ hiện một lần; server chỉ lưu hash SHA-256.
2. Claude Code, trong thư mục làm việc:

   ```bash
   claude mcp add --transport http fine-designer http://<server>/api/mcp --header "Authorization: Bearer <TOKEN>"
   ```

3. VSCode: trang token có sẵn nội dung `.vscode/mcp.json`; token được hỏi khi kết nối, không ghi vào file.

| Phạm vi token | Được dùng |
| --- | --- |
| `READ` | `list_projects`, `list_screens` và công cụ đọc |
| `WRITE` | Thêm công cụ bản nháp, `preview_changes`, `apply_changes`, `discard_changes` |

Quyền thực tế không vượt quyền của tài khoản: công cụ đọc cần VIEW, bản nháp và áp dụng cần EDIT trên dự án; OPERATOR luôn chỉ đọc; ADMIN qua mọi dự án. Dự án không phải thành viên được báo "Không tìm thấy dự án". Tối đa 20 token đang hiệu lực mỗi tài khoản; hết hạn 30/90/365 ngày hoặc không hết hạn; thu hồi có hiệu lực ngay.

## Quy trình công cụ

```text
list_projects → list_screens(projectId) → công cụ đọc (screenId)
→ công cụ bản nháp (add_widgets, copy_from_screen, bind_tags, auto_bind, add_equipment, create_tags, create_screen, translate_screen...)
→ preview_changes → người dùng đồng ý → apply_changes (hoặc duyệt trong web, xem dưới)
```

- Công cụ đề xuất của Trợ lý chỉ sửa **bản nháp** theo (người dùng, màn hình), giữ trong bộ nhớ server: hết hạn sau 2 giờ không dùng, tối đa 10 bản nháp mỗi người, **mất khi server khởi động lại** và không chia sẻ giữa nhiều instance server.
- Bản nháp chưa đổi gì được dựng lại khi màn hình đã được lưu ở nơi khác, để công cụ đọc thấy bản mới nhất.
- `preview_changes` chạy kiểm tra như khi Trợ lý trả đề xuất (`validate` + `lint`): danh sách thao tác widget, thay đổi tag, cảnh báo, điểm lint.
- `apply_changes` đi qua `DesignerAgentService.apply` như nút Áp dụng trong web: tạo màn hình mới → tạo/sửa tag → gộp Từ điển → lưu màn hình (rebase khi người khác vừa lưu) → xóa tag; lỗi thì hoàn tác. Editor đang mở nhận sự kiện `design`/`saved`; thay đổi tag, màn hình, Từ điển phát thêm `tags`, `screens`, `localization`. Mỗi lần áp dụng ghi audit `mcp.apply` (kèm id token).
- Không có công cụ ghi giá trị PLC, publish hay xóa màn hình.

## Duyệt bản nháp trong web

Bản nháp MCP của chính người dùng cũng duyệt được trong trình thiết kế: khi màn hình đang mở có bản nháp có thay đổi, góc dưới hiện thông báo "Claude có đề xuất chờ duyệt…"; nút **Xem** mở hộp thoại đề xuất của Trợ lý (`AgentProposalDialog`) với **Áp dụng** và **Bỏ đề xuất**.

| Route (JWT, `EDIT` trên màn hình) | Việc |
| --- | --- |
| `GET /api/mcp-drafts/screens/:id` | `{ proposal, draftRevision }`: đề xuất cùng dạng `reviewWorkspace`; `proposal: null` khi không có thay đổi |
| `POST /api/mcp-drafts/screens/:id/apply` | `{ draftRevision? }` → màn hình đã lưu (như `POST /api/designer-agent/screens/:id/apply`). Bản nháp đã đổi sau lần xem → 409; không có bản nháp → 400 |
| `DELETE /api/mcp-drafts/screens/:id` | Bỏ bản nháp → `{ discarded }` |

- Mỗi lần công cụ bản nháp chạy, áp dụng hoặc bỏ bản nháp, server phát sự kiện dự án `agent-drafts` (kèm `screenId`) chỉ tới editor của chính người dùng đó qua socket cộng tác; editor tải lại bản nháp.
- Áp dụng từ web đi cùng đường với `apply_changes` (sự kiện `design`/`tags`/`screens`/`localization`, audit `mcp.apply` với `source: web`). Editor còn thay đổi chưa lưu thì chờ lưu xong mới áp dụng.

## Giao thức

- Streamable HTTP, **không trạng thái**: mỗi `POST` một message JSON-RPC, trả JSON (không SSE). `GET`/`DELETE` trả 405. Notification trả 202 không body. Không hỗ trợ batch.
- Phương thức: `initialize`, `ping`, `tools/list`, `tools/call`. Phiên bản giao thức: `2025-11-25`, `2025-06-18`, `2025-03-26`, `2024-11-05`.
- Lỗi của công cụ trả `isError: true` với thông báo; lỗi không lường trước chỉ trả "Lỗi máy chủ khi chạy công cụ." và ghi log server.
- Thiếu/sai token: 401 kèm `WWW-Authenticate: Bearer`. Request có header `Origin` ngoài `CORS_ORIGINS` bị 403 (chống DNS rebinding). Giới hạn 300 request/phút mỗi tài khoản.

## API token

| Route | Việc |
| --- | --- |
| `GET /api/access-tokens` | Token đang hiệu lực của tài khoản (không có giá trị token) |
| `POST /api/access-tokens` | `{ name, scope: READ\|WRITE, expiresInDays? (1–365) }` → kèm `token` một lần |
| `DELETE /api/access-tokens/:id` | Thu hồi (204); token của người khác → 404 |

Bảng `personal_access_tokens` (migration `040_personal_access_tokens.sql` / `20261024000000_personal_access_tokens`).

## Cấu hình

| Biến | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `MCP_ENABLED` | `true` | `false`: `/api/mcp` trả 404 (trang token vẫn dùng được) |
| `CORS_ORIGINS` | | Origin trình duyệt được phép gọi `/api/mcp`; client MCP không gửi Origin |

## Giới hạn còn lại

- Bản nháp trong bộ nhớ: không chạy được nhiều instance server sau load balancer cho MCP.
- Chưa có kéo/đẩy thư mục code (script, component) của dự án.

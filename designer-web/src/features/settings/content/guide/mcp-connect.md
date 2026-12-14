MCP cho phép các công cụ AI bên ngoài (Claude Code, VSCode, Codex, Cursor…) đọc và chỉnh dự án FineDesign bằng chính bộ công cụ của Trợ lý thiết kế. Bài này hướng dẫn tạo token, kết nối và xử lý các thay đổi nháp.

## Tạo token truy cập

Token cá nhân là "chìa khoá" để ứng dụng MCP đăng nhập thay bạn. Quyền của token không vượt quá quyền của bạn trong từng dự án.

1. Mở **Cài đặt**, ở nhóm **Kết nối & Tích hợp** bấm **Quản lý token** (dòng **Token truy cập (MCP)**).
2. Bấm **Tạo token**.
3. Nhập **Tên token** (ví dụ `Claude Code trên laptop`, nên đặt theo máy hoặc công cụ để dễ thu hồi).
4. Chọn **Phạm vi**:

   | Phạm vi | Ý nghĩa |
   |---|---|
   | **Chỉ đọc** | Chỉ xem màn hình, tag, cấu hình. |
   | **Đọc và ghi** | Được lưu thay đổi màn hình và tag. (Mặc định) |

5. Chọn **Hết hạn sau** (mặc định 90 ngày; có thể chọn **Không hết hạn**).
6. Bấm **Tạo token**. Hộp **Đã tạo token** hiện ra: sao chép token và các lệnh cài đặt.

> [!WARNING]
> Token chỉ hiển thị **một lần**. Hãy lưu ở nơi an toàn. Nếu mất, bấm **Thu hồi** rồi tạo token mới. Ứng dụng đang dùng token bị thu hồi sẽ mất kết nối ngay.

Danh sách **Token của bạn** cho biết thời điểm tạo, lần dùng gần nhất (hoặc **Chưa dùng**) và ngày hết hạn.

## Địa chỉ MCP và cấu hình

Trang token có thẻ **Kết nối Claude Code / VSCode** với ba ô có nút **Sao chép**: **Địa chỉ MCP**, **Claude Code**, **VSCode (.vscode/mcp.json)**. Địa chỉ MCP có dạng:

```
http://<địa-chỉ-FineDesign>/api/mcp
```

Hãy sao chép địa chỉ thật từ ô **Địa chỉ MCP** (đường dẫn `api` phụ thuộc cách triển khai). Máy kết nối phải truy cập được máy chủ FineDesign (cùng mạng LAN, xem [Vận hành trên Windows](guide:windows-operations)).

### Claude Code

Chạy lệnh sau trong thư mục làm việc, thay `<TOKEN>` bằng token vừa tạo:

```
claude mcp add --transport http fine-design <Địa chỉ MCP> --header "Authorization: Bearer <TOKEN>"
```

### VSCode

Tạo file `.vscode/mcp.json` (VSCode sẽ hỏi token một lần khi kết nối, không lưu token trong file):

```json
{
  "servers": {
    "fine-design": {
      "type": "http",
      "url": "<Địa chỉ MCP>",
      "headers": { "Authorization": "Bearer ${input:fine-design-token}" }
    }
  },
  "inputs": [
    {
      "type": "promptString",
      "id": "fine-design-token",
      "description": "FineDesign access token",
      "password": true
    }
  ]
}
```

### Codex, Cursor và ứng dụng MCP khác

FineDesign dùng MCP qua HTTP (phương thức POST) với header `Authorization: Bearer <TOKEN>`; ứng dụng nào hỗ trợ kiểu này đều kết nối được. Giao diện FineDesign chỉ có sẵn mẫu cho Claude Code và VSCode, còn cú pháp cấu hình của Cursor, Codex nằm ở phía công cụ đó. Ví dụ Cursor (`~/.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "fine-design": {
      "url": "<Địa chỉ MCP>",
      "headers": { "Authorization": "Bearer <TOKEN>" }
    }
  }
}
```

Ví dụ Codex (`~/.codex/config.toml`), token đặt trong biến môi trường `FINE_DESIGN_TOKEN`:

```toml
[mcp_servers.fine-design]
url = "<Địa chỉ MCP>"
bearer_token_env_var = "FINE_DESIGN_TOKEN"
```

> [!NOTE]
> Cú pháp có thể đổi theo phiên bản của từng công cụ. Nếu không kết nối được, hãy xem tài liệu của công cụ đó về MCP server dạng HTTP có header `Authorization`.

## Công cụ MCP cung cấp

| Nhóm | Việc làm được |
|---|---|
| Dự án và màn hình | `list_projects`, `list_screens`, `get_project_summary` |
| Thiết kế màn hình | Đọc (`get_screen_summary`, `read_widgets`, `search_tags`, `lint_screen`…) và sửa (`add_widgets`, `bind_tags`, `add_equipment`, `create_tags`…) |
| Sự kiện widget và màn hình | `set_widget_actions`, `get_screen_events`, `set_screen_events` |
| Script và HTML asset | `list_scripts`, `read_script`, `write_script`, `edit_script`, script khởi động |
| Cấu hình dự án | Kết nối dữ liệu (datasource), biến nội bộ, cảnh báo, cài đặt dự án và cổng runtime, nhóm màn hình, ngôn ngữ/từ điển, kết nối cơ sở dữ liệu ngoài (chỉ `SELECT`), bảng dữ liệu runtime |

Token **Chỉ đọc** không thấy các công cụ sửa. MCP **không** có công cụ ghi giá trị xuống PLC, Publish dự án, xoá màn hình hay xoá bảng runtime.

> [!TIP]
> Nên nhờ AI bắt đầu bằng `list_projects` rồi `get_project_summary` để nắm tổng quan dự án trước khi sửa.

## Bản nháp từ MCP (đề xuất chờ duyệt)

Hầu hết thay đổi do MCP thực hiện được **lưu ngay** vào dự án; bạn thấy trực tiếp trên màn hình đang mở và hoàn tác bằng `Ctrl+Z`. Riêng thay đổi có **xoá tag** chỉ được giữ trong một **bản nháp** chờ bạn duyệt.

Khi mở màn hình có bản nháp, dưới cùng canvas hiện thanh **Claude có đề xuất chờ duyệt cho màn hình này (N thay đổi)**:

1. Bấm **Xem** để mở hộp **Đề xuất từ Claude (MCP)**.
2. Kiểm tra các thao tác.
3. Bấm áp dụng để chấp nhận (thông báo **Đã áp dụng đề xuất**), hoặc **Bỏ đề xuất** để loại bỏ.

> [!NOTE]
> Nếu bạn đang có thay đổi chưa lưu, FineDesign báo **Chờ lưu xong thay đổi của bạn rồi mới áp dụng đề xuất**. Bản nháp chưa áp dụng sẽ mất nếu máy chủ khởi động lại.

## Sự cố thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| `401` **Personal access token required** | Thiếu header `Authorization: Bearer <TOKEN>`, token sai, đã thu hồi hoặc hết hạn. Tạo token mới và cấu hình lại. |
| `403 Origin not allowed` | Yêu cầu đến từ trình duyệt ở địa chỉ không nằm trong danh sách cho phép của máy chủ (`CORS_ORIGINS`). Công cụ dòng lệnh thường không bị lỗi này. |
| `404` | Máy chủ đã tắt MCP (cấu hình `MCP_ENABLED`). Liên hệ người quản trị. |
| Công cụ sửa không xuất hiện | Token đang là **Chỉ đọc**. Tạo token **Đọc và ghi**. |
| Truy cập `GET` vào địa chỉ MCP báo `405` | Bình thường: MCP chỉ nhận `POST`. |

Xem thêm [Trò chuyện với AI Agent](guide:ai-agent-chat) nếu bạn muốn dùng Trợ lý ngay trong Designer.

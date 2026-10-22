# Trợ lý thiết kế (Designer Agent)

Đối chiếu source ngày 13/10/2026. Code: `designer-server/src/modules/designer-agent/` (backend), `designer-web/src/features/designer/components/DesignerAgentPanel.tsx` và `AgentProposalDialog.tsx` (frontend).

## Hai cách dùng

| Cách | Cần AI | Dùng khi |
| --- | --- | --- |
| **Lệnh nhanh** `/…` | Không | Xưởng không có mạng, việc lặp lại, cần kết quả chắc chắn |
| **Chat tự do** | Có (model OpenAI-compatible, cấu hình `AI_BASE_URL`) | Câu tự do, dựng từ ảnh, sáng tạo bố cục, đoán tag khó |

Cả hai gọi **cùng một bộ công cụ** (`tools/agent-tools.ts`); Claude Code/VSCode cũng dùng bộ này qua [MCP](mcp.md). Mọi thay đổi chỉ là **đề xuất**: người dùng xem trước trong hộp thoại rồi mới áp dụng. Không có công cụ nào ghi giá trị PLC, publish hay xóa màn hình.

## Lệnh nhanh

Gõ trong ô chat của Trợ lý. Widget đang chọn trên canvas (đã lưu) là đối tượng mặc định.

| Lệnh | Việc làm |
| --- | --- |
| `/trogiup` (`/help`) | Danh sách lệnh |
| `/kiemtra` | Chấm điểm màn hình 0–100: tràn khung, chồng nhau, widget nằm trên thẻ mà không phải con của thẻ, quá nhiều widget rời ở cấp màn hình, lệch lưới, màu đỏ dùng trang trí, thiếu đơn vị, chưa gắn tag, ghi tag không xác nhận |
| `/tagloi` | Rà soát biến: chưa dùng, trùng tên, trùng địa chỉ, số thiếu đơn vị, binding hỏng |
| `/timtag <từ khóa>` | Tìm tag, không dấu cũng được |
| `/gantag [thiết bị]` | Tự gắn tag cho widget thiết bị/giá trị chưa gắn |
| `/thietbi <bơm\|động cơ\|van\|bồn\|cảm biến> <tên>` | Thêm thẻ thiết bị vào chỗ trống và tự gắn tag |
| `/xep <ngang\|doc\|luoi\|trai\|phai\|tren\|duoi\|giua\|deungang\|deudoc\|thang> [gap]` | Sắp xếp widget đang chọn |
| `/nhanban <từ> => <sang>` | Nhân bản widget đang chọn sang thiết bị khác, gắn lại tag (P101 => P102) |
| `/doiten <tìm> => <thay>` | Đổi tên tag hàng loạt |
| `/xoatagthua` | Đề xuất xóa tag không được dùng ở đâu |

## Chat tự do (vòng lặp công cụ)

`AI_AGENT_LOOP=true` (mặc định): model trả lời bằng giao thức JSON `{"action":"tools"|"ask"|"answer"|"final"}`, gọi tối đa 6 công cụ mỗi lượt, 12 lượt mỗi yêu cầu (`tools/agent-loop.ts`). Lỗi công cụ được trả lại để model tự sửa; trước khi trả đề xuất, bản nháp được kiểm tra (`validate`) và chấm điểm (`lint`). Giao thức không cần tool calling gốc nên chạy được với model local. `AI_AGENT_LOOP=false` dùng lại agent gọi model một lần.

Tiến trình hiển thị ở thanh trạng thái qua `GET /api/designer-agent/screens/:id/chat/:requestId/progress`.

## Danh mục công cụ

Đọc: `get_screen_summary`, `read_widgets`, `search_widget_types`, `inspect_widget_type`, `list_screens`, `list_datasources`, `search_tags`, `inspect_tags`, `match_tags`, `find_tag_issues`, `browse_datasource` (OPC UA), `lint_screen`, `list_templates`.

Đề xuất: `add_widgets`, `update_widgets`, `remove_widgets`, `set_screen`, `arrange`, `bind_tags`, `unbind_tags`, `auto_bind`, `add_equipment`, `clone_and_remap`, `create_tags`, `import_from_datasource`, `update_tags`, `rename_tags`, `delete_tags`.

### Phân lớp và auto layout

Agent dựng màn hình theo cây: vùng (header, thân, sidebar) → thẻ (PANEL/GROUP) → widget con (`parentWidgetId`). Trong một lần gọi, `add_widgets` có thể tạo cả khung lẫn widget con: khung khai báo `ref`, widget con dùng `parentWidgetId` = `ref` đó. Khung khai báo `autoLayout` (flex/grid), widget con khai báo `layoutItem`. `update_widgets` đổi được cha và layout, nên gom được các widget đang rời rạc vào khung. Sau mỗi công cụ đề xuất, server chạy `tools/auto-layout.ts` (bản sao engine `designer-web/.../auto-layout.utils.ts`, phải sửa đồng bộ hai bản) để tính tọa độ tuyệt đối của widget con. Thẻ bồn và thẻ cảm biến của `add_equipment` cũng gắn widget con vào PANEL.

### Đoán tag

`tools/tag-roles.ts` chấm điểm mỗi tag theo vai trò (run, fault, speed, current, open, position, level, high, low, pressure, flow, temperature, value): từ khóa Việt/Anh (bỏ dấu, tách camelCase, mã ghép như `P101Run`), mã thiết bị (`P-101` = `p101`), đơn vị, kiểu dữ liệu, và tên/đường dẫn OPC UA trong config. Dưới ngưỡng tin cậy 0,45 thì không gắn mà báo ứng viên.

## Áp dụng đề xuất có thay đổi tag

`POST /api/designer-agent/screens/:id/apply` nhận thêm `tagOperations` (`CREATE_TAG`, `UPDATE_TAG`, `DELETE_TAG`). Thứ tự: tạo tag (qua `TagsService.createBulk`, id tạm của bản nháp được thay bằng id thật trong binding) → sửa tag → lưu màn hình → xóa tag. Lưu màn hình lỗi thì tag vừa tạo bị xóa và tag vừa sửa được trả lại giá trị cũ. Chỉ xóa tag không còn binding/hành động ghi nào; tag đang dùng được báo trong `tagChanges.skipped`. Đề xuất có thay đổi tag không tự áp dụng ở chế độ nhanh.

## Cấu hình

| Biến | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `AI_BASE_URL` | `http://127.0.0.1:20128/v1` | Endpoint OpenAI-compatible (`/models`, `/chat/completions`) |
| `AI_MODEL` | (model đầu tiên) | Model mặc định |
| `AI_TIMEOUT_MS` | 120000 | Timeout mỗi lần gọi model |
| `AI_REASONING_EFFORT` | (trống) | Mức suy nghĩ gửi kèm `reasoning_effort` (`none`, `minimal`, `low`, `medium`, `high`; tùy model). Thấp hơn thì rẻ và nhanh hơn |
| `AI_AGENT_LOOP` | `true` | Bật vòng lặp công cụ |

Lệnh nhanh không cần biến nào.

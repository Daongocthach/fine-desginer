# Trợ lý thiết kế dùng công cụ + quản lý biến: kế hoạch chi tiết cho AI agent

Trạng thái từng task nằm trong `checklist.json` cạnh file này. Tài liệu tính năng hiện hành: `docs/designer-agent.md`.

Phạm vi:
- **Có:** `designer-server/src/modules/designer-agent/**`, `TagsModule` (export), cấu hình `AI_AGENT_LOOP`, panel/hộp thoại Trợ lý ở `designer-web/src/features/designer/**`, locale vi/en/zh.
- **Không:** cài đặt/chọn model (Ollama, llama.cpp…), runtime, ghi giá trị PLC, publish.

---

## 0. Hiện trạng đã xác nhận (13/10/2026, HEAD `7749808` + thay đổi chưa commit của người dùng)

- Trước thay đổi: agent gọi model **một lần**, nhồi toàn bộ widget + `widgetDefinitions` + ≤150 tag (`agent-context.ts`), nhận ops `ADD/UPDATE/REMOVE_WIDGET`, `UPDATE_SCREEN`; thử lại 1 lần. `hmi-agent.prompt.ts` (giao thức 3.0) **không được dùng**.
- Template thiết bị bơm/bồn mà `.agents/tasks/hmi-pump-tank-templates/report.md` mô tả **không có trong source** (`layout-templates.constants.ts` chỉ có `leftSidebar`, `rightSidebar`, `appHeader`). Vì vậy thẻ thiết bị cho agent được viết mới ở server (`tools/equipment-templates.ts`).
- Template layout, auto-layout, remap tag khi copy chỉ có ở frontend. Agent ở server không gọi được → công cụ bố cục viết lại thuần ở server (`tools/layout.ts`). Không tách package dùng chung ở giai đoạn này (xem R8).
- Bindable property do DB quyết định (`widget_definitions.property_schema.bindable`), ví dụ PUMP/MOTOR: `running, alarm, visible`; VALVE: `open, alarm, visible`; TANK: `value, fillColor, visible`; NUMERIC_VALUE/LED: `value, …`.
- Môi trường kiểm thử cloud (Node 22.22): 10 suite datasources/projects lỗi sẵn do `node-opcua` là ESM (không liên quan). Spec mới **không được import** `datasources.service.ts` ở top-level (dùng `import()` lười như `DesignerAgentService.browser`).

## 1. Quyết định (implementer không chọn lại)

- **Q1. Agent chạy ở server**, một agent duy nhất có bộ công cụ; không tạo agent cục bộ trên máy xưởng.
- **Q2. Giao thức JSON riêng** `{"action":"tools"|"ask"|"answer"|"final"}` thay vì tool calling gốc, để model local không hỗ trợ tool calling vẫn chạy. Reply kiểu cũ `{assistantMessage, operations}` vẫn được nhận.
- **Q3. Công cụ sửa bản nháp `AgentDraft`**, không ghi DB. Kết quả = đề xuất cùng shape cũ (`operations` diff so với bản lưu) + `tagOperations`, `steps`, `lint`.
- **Q4. Lệnh nhanh `/…` chạy cùng bộ công cụ, không gọi model**, lưu vào hội thoại như tin nhắn thường.
- **Q5. Áp dụng tag không cần migration**: dùng `TagsService` (giữ validate Modbus), bù trừ khi lỗi (xóa tag vừa tạo, trả giá trị cũ). Xóa tag sau khi lưu màn hình, chỉ xóa tag không còn binding/WRITE_TAG.
- **Q6. Đề xuất có `tagOperations` không auto-apply** ở chế độ nhanh.
- **Q7. `AI_AGENT_LOOP`** (mặc định `true`) bật/tắt vòng lặp; test double không có `agentLoopEnabled` dùng đường cũ.

## 2. Kiến trúc

```text
DesignerAgentPanel ──POST /chat──► DesignerAgentService.chat
                                   ├─ "/…"  → runQuickCommand ─┐
                                   └─ AI    → runAgentLoop ────┤ (gateway.complete)
                                                               ▼
                                     AGENT_TOOLS (tools/agent-tools.ts) ── Prisma (đọc)
                                                               ▼
                                     AgentDraft (widgets + tagOperations)
                                                               ▼
                                     validate + lint → proposal (PENDING)
AgentProposalDialog ──POST /apply──► apply: createBulk → update → saveDesign → delete
                                     (lỗi → rollback tag)
DesignerAgentPanel ──GET /chat/:requestId/progress (1,5s)──► steps
```

## 3. File

| File | Vai trò |
| --- | --- |
| `tools/agent-draft.ts` | Bản nháp, `AgentTagOperation`, pending tag |
| `tools/agent-tools.ts` | 28 công cụ, `runTool`, `describeTools`, `createToolContext` |
| `tools/agent-loop.ts` | Vòng lặp, system prompt, sửa lỗi, giới hạn bước |
| `tools/quick-commands.ts` | Lệnh `/…` |
| `tools/tag-roles.ts` | Từ điển vai trò, chuẩn hóa văn bản, `matchRole(s)` |
| `tools/equipment-templates.ts` | Thẻ pump/motor/valve/tank/sensor + slot vai trò |
| `tools/layout.ts` | align/distribute/row/column/grid/snap, `findFreeArea` |
| `tools/screen-lint.ts` | Lint + điểm |
| `tools/design-operations.ts` | `applyDesignOperations` (tách từ service) |
| `tools/tool-args.ts` | Đọc tham số, lỗi tiếng Việt cho model |
| `tools/testing/agent-fixtures.ts` | Dữ liệu giả cho spec |
| `designer-agent.service.ts` | `quickCommand`, `loopProposal`, `proposalFromDraft`, `progress`, `apply` + tag |
| `dto/agent-design-operation.dto.ts` | `AgentTagOperationDto`, `operations` cho phép rỗng |
| `dto/chat-agent.dto.ts` | `selection` |
| FE `AgentProposalDialog.tsx` | Danh sách thay đổi tag, điểm lint, các bước |
| FE `DesignerAgentPanel.tsx` | Gửi `selection`, `tagOperations`, hiện bước đang chạy |

## 4. Task

Ký hiệu effort: S ≤ 0,5 ngày · M ≤ 2 ngày · L > 2 ngày. Lệnh kiểm tra:

```bash
# server
cd designer-server && pnpm test -- src/modules/designer-agent && pnpm build
# web (bắt buộc build lại vì dist đang được host)
cd designer-web && npx tsc -b && npx vitest run src/features/designer && npm run build && npm run build:runtime
```

### Đã xong (A1–A10)

| ID | Task | Nghiệm thu |
| --- | --- | --- |
| A1 | Tách `applyDesignOperations` | spec cũ pass |
| A2 | `tag-roles`, `layout`, `screen-lint`, `equipment-templates` | `tools.spec.ts` |
| A3 | `AgentDraft` + 28 công cụ | `tools.spec.ts` (thẻ thiết bị tự gắn, auto_bind, clone/remap, create/rename/delete tag) |
| A4 | Vòng lặp agent | `agent-loop.spec.ts` (gọi tool, trả lỗi để sửa, repair validate, JSON lẫn văn bản, hủy) |
| A5 | Lệnh nhanh | `agent-loop.spec.ts` › quick commands |
| A6 | Service: chat/loop/quick/progress | `designer-agent.tools.spec.ts` |
| A7 | Apply có `tagOperations` + rollback + chỉ xóa tag không dùng | `designer-agent.tools.spec.ts` |
| A8 | Wiring module, `AI_AGENT_LOOP`, `.env.example` | DI AppModule compile OK |
| A9 | FE: types, service, progress, dialog, i18n | `AgentProposalDialog.test.tsx`, build pass |
| A10 | Tài liệu `docs/designer-agent.md` | — |

### Còn lại (R1–R10), làm theo thứ tự

**R1 (S) — Gateway trung lập.** `agent-gateway.service.ts`: thông báo lỗi không nhắc "9Router" (dùng "máy chủ AI"); header `X-9Router-Token-Saver` chỉ gửi khi `AI_PROVIDER=9router`; thêm `AI_PROVIDER` vào `env.validation.ts` và `.env.example`. Nghiệm thu: `agent-gateway.service.spec.ts` cập nhật, không còn chuỗi "9Router" trong thông báo trả về client.

**R2 (M) — Ép JSON schema khi runtime hỗ trợ.** `complete()` nhận `responseFormat?: 'json_object' | { schema }`; `AI_JSON_SCHEMA=true` gửi `response_format: {type:'json_schema', json_schema:{name:'agent_reply', schema}}` với schema của giao thức Q2 (`tools/agent-loop.ts` export `AGENT_REPLY_SCHEMA`). Nghiệm thu: spec gateway kiểm body gửi đi; mặc định không đổi hành vi.

**R3 (M) — Gợi ý lệnh khi gõ "/".** `DesignerAgentPanel.tsx`: khi `prompt` bắt đầu bằng `/` hiện danh sách lệnh (lấy từ hằng FE đồng bộ với `QUICK_COMMAND_HELP`), Tab/Enter chọn. Nghiệm thu: test vitest gõ `/xe` thấy `/xep`.

**R4 (M) — Danh sách bước trực tiếp trong bong bóng đang chạy.** Dùng `useAgentProgress`, hiện tối đa 5 bước gần nhất (✓/⚠). Nghiệm thu: test với query giả.

**R5 (L) — Học alias tag theo dự án.** Migration `project_tag_aliases(id, project_id, alias, role, tag_id, created_by, created_at, unique(project_id, alias, role))` (Prisma + `database/` + `docs`). Công cụ `save_tag_alias`; `matchRole` cộng +10 khi alias khớp; khi người dùng áp dụng đề xuất có binding do `auto_bind`/`add_equipment` tạo, lưu alias (equipment key + role → tagId). **Chờ người dùng duyệt migration** (AGENTS.md: không chạy migrate khi chưa xác nhận DB).

**R6 (L) — Dựng từ ảnh có cấu trúc.** Công cụ `skeleton_from_layout {sections:[{kind:'header'|'card'|'equipment'|'table'|'chart'|'text', x,y,w,h (0..1 tỉ lệ), label?, equipmentKind?}]}` → PANEL/TEXT/thẻ thiết bị theo tỉ lệ màn hình; prompt hướng dẫn model vision gọi công cụ này trước. Nghiệm thu: spec 3 bố cục mẫu không chồng, nằm trong khung.

**R7 (M) — Bộ đánh giá.** `designer-server/scripts/agent-eval.ts`: 30 ca (10 câu tự do, 5 ảnh mô tả bằng text, 5 bố cục, 10 đoán tag) trên dữ liệu giả 500 tag; chạy với model thật qua `AI_BASE_URL`, xuất JSON: tỷ lệ đề xuất hợp lệ, tỷ lệ gắn đúng tag top-1, số bước, thời gian. Không chạy trong CI.

**R8 (L) — Thư viện thao tác dùng chung.** Tách `auto-layout.utils.ts`, remap tag clipboard sang `designer-server/src/hmi-ops/` (TS thuần, không Nest), frontend import qua alias `@hmi-ops` (vite.config, vite.runtime.config, vitest, tsconfig). Thay `tools/layout.ts` bằng bản dùng chung. Nghiệm thu: test cũ FE + spec server pass, build cả hai pass.

**R9 (S) — Báo kết quả tag sau khi áp dụng.** Toast hiển thị `tagChanges` (tạo/sửa/xóa/bỏ qua) trả về từ `/apply`.

**R10 (M) — E2E với DB.** `designer-server/test/designer-agent.e2e-spec.ts`: lệnh `/thietbi` → apply → kiểm tra binding trong DB; `/doiten` → apply → tên mới; rollback khi saveDesign lỗi. Chạy với `pnpm test:e2e` trên DB test.

## 5. Ràng buộc khi làm

- Không sửa file người dùng đang làm dở (xem `git status` trước khi bắt đầu); locale vi/en/zh thường bị sửa song song → chỉ chèn khóa mới, không định dạng lại cả file.
- Sau mọi thay đổi `designer-web/` phải `npm run build` trong repo này.
- Không commit/push.

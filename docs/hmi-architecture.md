# FINE Designer — Kiến trúc HMI editor (ScreenDocument)

Tài liệu này mô tả kiến trúc của trình thiết kế HMI dựa trên `ScreenDocument`,
renderer HTML/CSS/SVG dùng chung và thư viện component có version. Đây là trạng
thái đích đã được triển khai trong repo; phần chưa làm được ghi ở mục 12.

## 1. Luồng tổng quát

```text
                 ┌──────────── hmi-core (TS thuần, dùng chung) ────────────┐
                 │ document · commands · layout · template · css · expr    │
                 │ manifest · binding · url-policy · builtins · converter  │
                 └───────────────▲───────────────────────▲─────────────────┘
                                 │                       │
designer-web                     │                       │   designer-server
  Editor (canvas/Layers/panel) ──┤                       ├── DocumentsService (validate, CAS, projection)
  Agent panel ── transaction ────┤                       ├── ComponentsService (definition/version)
  ScreenRenderer (design/preview/runtime)                ├── ReleasesService (publish/rollback)
  RealtimeStore ◄── WS snapshot/delta ◄──────────────────┤── TagValuesHub (giữ nguyên)
                                                         └── DesignerAgent (tool loop, job)
```

- `designer-server/src/hmi-core/` là mã nguồn chuẩn, không phụ thuộc Node hay DOM.
  Backend biên dịch trực tiếp; frontend import qua alias `@hmi-core/*`
  (`vite.config.ts`, `tsconfig.json`). Lý do đặt trong `designer-server/src`:
  `nest build` không có `rootDir` riêng, nên import file ngoài `src` sẽ đổi cấu
  trúc `dist/` và làm hỏng `start:prod`.
- Cùng một bộ validate chạy ở client (phản hồi tức thời) và server (ranh giới tin cậy).

## 2. Mô hình tài liệu

```ts
interface ScreenDocument {
  schemaVersion: 1
  revision: number            // do server cấp, tăng mỗi lần lưu draft
  screen: { width; height; background?; theme? }
  rootId: string
  nodes: Record<NodeId, DocNode>
}
```

- Cây được lưu chuẩn duy nhất bằng `children: NodeId[]` trên node cha. `parentId`
  chỉ được suy ra khi chạy (`buildParentIndex`), không lưu.
- `DocNode.type`: `container` (frame, card, popup, group) hoặc `component`
  (instance của definition). Mọi thứ hiển thị khác đều là component.
- Mỗi node có: `id`, `name`, `type`, `children?`, `component?: {id, version}`,
  `props`, `style`, `layout` (chỉ container), `placement` (vị trí trong cha),
  `size`, `bindings` (theo tên thuộc tính đích), `actions`, `visible`, `locked`,
  `slot?`, `responsive?` (override theo breakpoint), `meta?`.
- Ba loại ID tách biệt:
  - Definition ID: UUID hoặc `builtin:<key>` + `version` nguyên.
  - Instance ID: `node.id` (UUID), duy nhất trong tài liệu.
  - ID nội bộ trong template (`id="grad"`): renderer đổi thành
    `<domScope>-grad` và sửa mọi tham chiếu `url(#…)`, `href="#…"`, `aria-*`
    tương ứng. Với composite, `domScope` gồm đường dẫn instance, nên nhiều instance
    không bao giờ trùng DOM ID.
- Tài liệu không chứa giá trị tag realtime, HTML đã render, hay bản sao template.

## 3. Component: definition, version, instance

| Kind | Nguồn | Hiển thị |
|---|---|---|
| `template` | `template` (cú pháp có kiểm soát) + `css` + `manifest` | Renderer biên dịch AST → React element |
| `composite` | `manifest` + subtree `{rootId, nodes}` | Renderer mở rộng subtree với ID có phạm vi |
| `native` | `manifest` + `nativeType` | Primitive tin cậy do app cung cấp (chart, bảng, input, widget cũ) |

`manifest`: `props` (kiểu, mặc định, `bindable`, `translatable`, min/max, options),
`styleProps` (biến CSS `--fd-<name>` được phép chỉnh), `events`, `slots`,
`size` (mặc định, min/max, `resizable`), `assets`, `sampleStates` (dữ liệu mẫu
để kiểm tra), `ai` (`keywords`, `description`, `usage`).

- Lưu trong bảng `component_definitions` + `component_versions`. Builtin là hằng
  số trong `hmi-core/builtins` (id `builtin:*`), bất biến theo version của app.
- Trạng thái version: `DRAFT` (sửa được, tối đa một bản) hoặc `PUBLISHED`
  (bất biến: service chỉ cập nhật dòng `DRAFT`). Sửa definition đã publish sẽ tạo
  draft version mới; instance cũ vẫn trỏ version cũ.
- Instance lưu `{id, version}` + `props`/`style` riêng. Có ba thao tác riêng biệt:
  - Sửa instance: `update` trên node.
  - Sửa definition: trình sửa thư viện, chỉ đổi draft version.
  - Nâng version: thao tác `setComponent` (một hoặc nhiều instance), là một bước Undo.

## 4. Template renderer và ranh giới bảo mật

Cú pháp template giống XML nghiêm ngặt, được parse bằng tokenizer/parser riêng
(`hmi-core/template`) thành AST. Renderer **không bao giờ** dùng `innerHTML`; AST
được chuyển thành React element, nên không có khác biệt giữa parser kiểm tra và
parser của trình duyệt.

- Nội suy `{{ expr }}` trong text và thuộc tính được phép.
- `fd-if="expr"`; `fd-class-<tên>="expr"` bật class; `fd-style-<prop>="expr"`
  đặt style (thuộc tính trong allowlist, giá trị được làm sạch khi chạy).
- `fd-event="click"`: điểm phát sinh event, phải được khai báo trong manifest.
- `<fd-slot name="…"/>`: chèn node con của instance có `slot` tương ứng.
- Primitive tin cậy: `<fd-chart>`, `<fd-table>`, `<fd-input>`.
- Biểu thức (`hmi-core/expr`): parser Pratt + bộ đánh giá giới hạn. Biến:
  `props`, `quality`, `size` (template) hoặc `value`, `quality`, `props` (binding).
  Chỉ có các hàm trong allowlist (round, fixed, clamp, scale, pct, if, …); chặn
  `__proto__`, `constructor`, `prototype`; giới hạn độ dài, độ sâu và số bước.
  Không có `eval`/`new Function`.

Bị chặn ở bước validate (server và client):

- Thẻ ngoài allowlist (`script`, `style`, `iframe`, `foreignObject`, `object`, …),
  mọi thuộc tính `on*`, thuộc tính ngoài allowlist.
- URL ngoài chính sách: chỉ cho `asset:<uuid>` (tài sản của project), `/uploads/…`,
  `#fragment`, `data:image/(png|jpeg|webp|gif);base64`. Áp dụng cho HTML, SVG và CSS.
- CSS: `@import`, `@font-face`, `@media`, `expression(`, `javascript:`, ký tự
  escape `\`, `url(#…)` (không thể đổi theo instance), `position: fixed`, thuộc tính
  ngoài allowlist.
- Giới hạn: template ≤ 64 KB, ≤ 1500 node, độ sâu ≤ 32, ≤ 400 biểu thức;
  CSS ≤ 32 KB, ≤ 500 rule.

Style isolation: **CSS scoping bằng tiền tố**. Mỗi `definitionId@version` có lớp
băm `fdc-<hash>`; mọi selector bị đặt tiền tố `.fdc-<hash> `, `:host` thành
`.fdc-<hash>`, tên `@keyframes` có tiền tố. Host có `contain: layout paint` và
`isolation: isolate`. Một `<style>` cho mỗi version, dùng chung giữa các instance.
Tuỳ chỉnh từng instance qua biến CSS `--fd-*` trên host.

Tradeoff so với Shadow DOM: CSS toàn cục của app (preflight của Tailwind) vẫn
tác động vào nội dung template, nhưng tác động như nhau ở designer, preview và
runtime. Đổi lại, cách này test được trong jsdom, chỉ cần một stylesheet cho mỗi
version, và tránh lỗi tham chiếu SVG `url(#id)` trong shadow root ở một số
trình duyệt. Template không thể làm rò CSS ra ngoài vì selector luôn bị đặt tiền tố.

## 5. Layout, Layers và stacking

- `container.layout.mode`: `free` (Free Canvas), `flex` (`direction` row/column,
  `gap`, `padding`, `align`, `justify`, `wrap`) hoặc `grid` (`columns`, `rows`
  dạng track, `gap`, `padding`).
- `placement.kind` phải khớp mode của cha:
  - `free`: `x`, `y`, `rotation`, `z?`
  - `flex`: `grow?`, `alignSelf?`
  - `grid`: `column`, `row`, `columnSpan`, `rowSpan`
- `size.width` / `size.height`: `fixed(value)` | `fill` | `hug`, kèm `min*`/`max*`.
- Phân biệt ba khái niệm:
  - Hierarchy: `children`.
  - Layout order: thứ tự trong `children` (Flex/Grid) hoặc ô Grid.
  - Stacking: thứ tự `children` trong Free Canvas (sau vẽ trên), có thể ghi đè
    bằng `z` cục bộ. Mỗi container là một stacking context (`isolation: isolate`),
    nên không dùng z-index toàn cục.
- Quy tắc chuyển đổi khi reparent hoặc đổi layout (`hmi-core/layout`):
  - Sang `free`: giữ vị trí nhìn thấy. Toạ độ tuyệt đối được tính qua chuỗi cha
    `free`, hoặc từ `visualRect` do canvas đo được. `fill`/`hug` chuyển thành `fixed`.
  - Sang `flex`: bỏ `x`/`y`/`rotation`, giữ size.
  - Sang `grid`: tìm ô trống đầu tiên, hoặc dùng ô đích được truyền vào.
  - Binding và action luôn được giữ.
- Layers render trực tiếp từ `document.nodes` (danh sách phẳng đã mở, có
  virtualization) và không subscribe giá trị tag.
- Ba loại ẩn: ẩn tạm trong editor (state UI, không lưu), `visible` (lưu trong tài
  liệu) và binding `visible` (runtime).
- Khoá: node có `locked`, hoặc nằm trong nhánh khoá, bị từ chối ở command layer
  cho mọi thao tác trừ việc mở khoá. Quy tắc này áp dụng chung cho canvas, Layers
  và agent.

## 6. Command layer, Undo, autosave

`applyTransaction(doc, ops, ctx)` là hàm thuần và nguyên tử: copy-on-write map
`nodes`, validate từng op, validate toàn bộ tài liệu, rồi hoặc trả tài liệu mới
hoặc ném `TransactionError`. Các op:

- `insert`, `remove`, `update` (đặt hoặc xoá theo field), `move`, `setLayout`
- `group`, `ungroup`, `duplicate`
- `bind`, `unbind`, `setActions`, `setComponent`, `updateScreen`

Mọi chỉnh sửa (canvas, Layers, panel, agent) đều đi qua `store.commit(ops, opts)`.
Một commit là một bước Undo; `historyGroup` gộp các lần gõ liên tiếp. Snapshot
chia sẻ cấu trúc, nên mỗi bước Undo chỉ tốn một bản copy của map.

Autosave dùng `PUT /screens/:id/document {baseRevision, document}`:

- Server so sánh `screen_documents.revision`. Nếu lệch, trả `409` kèm revision
  hiện tại; không ghi đè.
- Client chuyển sang trạng thái `conflict`, cho chọn "Tải bản mới" hoặc "Ghi đè
  bằng bản của tôi" (gửi lại với `baseRevision` mới). Không tự ghi đè.
- Bản lưu chỉ được đánh dấu "đã lưu" khi `localRevision` lúc gửi vẫn còn khớp.

## 7. Agent

- Job bất đồng bộ: `POST /designer-agent/screens/:id/jobs` nhận bản nháp hiện tại
  của client (không phải bản DB), `revision`, selection, hội thoại và ảnh.
  `GET /designer-agent/jobs/:jobId` trả các bước thật (đọc ngữ cảnh, gọi tool,
  validate, sửa lỗi lần n). `POST …/cancel` huỷ lời gọi LLM.
- Ngữ cảnh ban đầu có giới hạn: tóm tắt cây (≤ 400 node, rút gọn), selection và
  đường dẫn tổ tiên, container liên quan, kích thước và theme, catalog rút gọn.
  Agent đọc thêm bằng tool:
  - `search_components`, `inspect_component`, `read_subtree`
  - `search_tags` (có phân trang), `inspect_tag`, `search_assets`
- Kết quả là `{message, ops[], newComponents[], question?}`. Server chạy
  `applyTransaction` trên bản nháp nhận được. Nếu lỗi, gửi lỗi lại cho model, tối
  đa 2 vòng sửa.
- `newComponents`: server validate template/CSS/manifest, kiểm tra render ở mọi
  `sampleStates` cộng với các trạng thái missing/stale/bad và kích thước tối thiểu,
  rồi lưu thành draft definition (cần quyền `components.manage`). ID tạm `$new:key`
  trong op được thay bằng ID thật.
- Client áp kết quả thành **một** transaction:
  - Nếu revision vẫn như cũ: áp trực tiếp.
  - Nếu revision đã đổi: rebase (`rebaseOps`). Op chạm node đã đổi kể từ bản gốc
    là xung đột và bị bỏ qua; phần còn lại được áp. Xung đột được báo cho người dùng.
  - Xoá > 5 node, thêm binding ghi/action ghi, hoặc đổi component version của
    > 5 node: hiện bản thay đổi cụ thể để người dùng xác nhận trước.
  - Kết quả về sau khi đã huỷ bị bỏ qua (so job id và trạng thái huỷ).
- Agent chỉ sinh op tài liệu; không có tool nào thực thi action hay ghi PLC.

## 8. Realtime

- Giữ nguyên OPC UA → collector/cache → `TagValuesHub` → WebSocket
  (`/api/tag-values/ws`, snapshot rồi delta, thu thập theo nhu cầu).
- Client: `RealtimeStore` ngoài React, map `tagId → reading` với listener theo
  tag. Delta chỉ báo cho listener của tag thay đổi. Mỗi node gọi
  `useNodeLiveValues(node)` (`useSyncExternalStore`), nên chỉ node phụ thuộc mới
  render lại. Tài liệu và Layers không bị chạm tới.
- Một socket cho cả màn hình: renderer gom `collectTagIds(document, catalog)` rồi
  subscribe một lần.
- Trạng thái dữ liệu: `missing` (chưa có), `bad`/`uncertain` (quality),
  `stale` (> 10 s), `disconnected` (socket mất). Template đọc qua `quality.<prop>`;
  host có `data-fd-quality` để hiển thị viền cảnh báo.
- Ghi: action `writeTag` gọi `POST /projects/:id/tag-values/write`. Với consumer
  `runtime`, server còn kiểm tra tag nằm trong `writableTagIds` của release đang
  chạy. Preview mặc định không ghi; chế độ "Kiểm thử ghi thật" phải bật rõ ràng
  và cần quyền EDIT.

## 9. Draft, release, rollback

- Draft: `screen_documents` (một dòng cho mỗi screen). Preview đọc draft.
- Publish (`POST /projects/:id/publish`), trong một transaction:
  - Validate mọi tài liệu (không tham chiếu thiếu, component phải `PUBLISHED`,
    hoặc tự publish draft khi có `publishDraftComponents` và đủ quyền; tag và asset
    thuộc project).
  - Snapshot v2 gồm `{documents, components (nguồn của đúng version), writableTagIds,
    languages, translations, codeAssets}` và đặt `projects.active_publication_id`.
- Runtime chỉ đọc release đang active. Release là bản sao bất biến, nên sửa thư
  viện hay draft không ảnh hưởng runtime.
- Rollback: `POST /projects/:id/releases/:releaseId/activate`. Snapshot v1 (cũ)
  được chuyển đổi khi đọc bằng converter, nên rollback về release cũ vẫn chạy.

## 10. Lưu trữ và quyền

Bảng mới:

- `screen_documents(screen_id PK, schema_version, revision, document, updated_by)`
- `component_definitions(id, project_id, key, kind, name, category, description, archived)`
- `component_versions(id, definition_id, version, status, source, checksum, published_at)`
- `project_assets`
- Cột `projects.active_publication_id`

Projection: mỗi lần lưu draft, cùng transaction ghi lại `widgets`,
`widget_bindings`, `widget_actions` từ tài liệu. Projection chỉ là chỉ mục dẫn
xuất, phục vụ localization (`widget_translations` có FK tới widget), thống kê
usage của code asset và tương thích báo cáo. Các API ghi trực tiếp lên `widgets`,
`widget-bindings`, `widget-actions` bị gỡ (trả 410), nên không có nguồn thứ hai
chỉnh sửa được.

Quyền:

- Đọc thư viện: project VIEW.
- Tạo/sửa component: project EDIT + `components.manage`.
- Publish component: `components.publish`.
- Publish/rollback release: project ADMIN.
- Ghi tag: EDIT + kiểm tra release.

ID, quyền hay project do AI hoặc client gửi lên đều được kiểm tra lại ở server.

## 11. Chuyển đổi hệ cũ

`hmi-core/legacy-converter.ts`: danh sách widget phẳng → tài liệu, giữ:

- ID, tên, vị trí; toạ độ tuyệt đối được đổi sang toạ độ tương đối với cha.
- Stacking: sắp theo `zIndex`, rồi `createdAt`, thành thứ tự `children`.
- `config` → `props`, bindings, actions, `visible`, `locked`.
- Popup → container `variant: popup`.

Mỗi type cũ → native builtin `builtin:legacy.<TYPE>`, dùng lại đúng React
component cũ để giữ nguyên hình. Widget HTML/script giữ nguyên trong iframe
sandbox cũ và được báo trong báo cáo ("custom code không chuyển thành template").
Type không biết → `builtin:legacy.UNKNOWN`, giữ config gốc, có cảnh báo; không xoá.

- Lazy: `GET /screens/:id/document` chuyển đổi trong bộ nhớ nếu chưa có tài liệu,
  trả kèm báo cáo. Lần lưu đầu tiên mới ghi.
- Hàng loạt: `pnpm hmi:convert` (mặc định dry-run, `--apply` mới ghi), xuất báo
  cáo JSON. Trước `--apply`: `pg_dump -Fc` (xem README server). Rollback: khôi phục
  dump, hoặc xoá các dòng `screen_documents` vừa tạo (bảng widget cũ không bị đổi
  cho tới lần lưu đầu).

## 12. Kiểm kê tính năng cũ

| Tính năng cũ | Trạng thái mới |
|---|---|
| Kéo thả, resize, xoay, snap/guides, marquee, zoom/pan | Canvas mới: free canvas có snap lưới, guides theo cạnh, xoay; flex/grid chèn theo vị trí |
| Undo/redo, history group | Command layer |
| Autosave last-write-wins | Optimistic concurrency, 409 + giải quyết xung đột |
| 40+ widget React | Native builtin (`legacy.*`) + template builtin mới (bơm, van, bồn, đèn, gauge, số liệu, card) |
| Binding transform (scale/offset/rules/format) | Giữ nguyên format `transform` + `expression` giới hạn |
| Action click (navigate/popup/write) | `actions[]` có `event`, cùng 4 loại |
| Symbols (copy khi chèn) | Composite component có version; symbol cũ vẫn chèn được dưới dạng copy |
| Code HTML/script iframe | Giữ cho node `legacy.HTML`; không mở rộng |
| Localization | Giữ bảng `widget_translations` qua projection; overlay theo `nodeId + path` |
| Publication + runtime | Release v2, rollback, runtime chỉ đọc release |
| AI đề xuất + duyệt kế hoạch | Agent áp trực tiếp, Undo một bước, xác nhận cho thay đổi nguy hiểm |
| JSON editor màn hình | Xem/sửa `ScreenDocument` (validate trước khi áp, một bước Undo) |

Thay đổi hành vi dự kiến:

- Toạ độ con là tương đối với cha.
- `zIndex` toàn cục được thay bằng thứ tự trong cha.
- Agent không còn bước "duyệt kế hoạch" bắt buộc.
- API ghi widget rời bị gỡ.

Ngoài phạm vi (không viết lại): OPC UA client, auth/session, historian/alarm.

## 13. Giới hạn đã biết

- Job agent lưu trong bộ nhớ của một instance API. Khi chạy nhiều instance cần
  sticky session hoặc chuyển job store sang Redis.
- Breakpoint override chỉ gồm `layout`, `size`, `placement`, `visible`, theo bề
  rộng màn hình hiển thị (`sm` < 600 px, `md` < 900 px).
- Script benchmark có trong repo (`pnpm bench:hmi`); kết quả đo thật được ghi ở
  báo cáo bàn giao, không ghi ở đây.

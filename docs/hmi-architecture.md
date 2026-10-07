# Kiến trúc HMI hiện tại

## Hai đường dữ liệu đang cùng tồn tại

Frontend đang sử dụng `DesignerWidget[]`, không phải editor ScreenDocument thuần. Backend có mô hình ScreenDocument, component version và release format 2. Luồng chuyển tiếp được triển khai trong `ScreensService.syncDocumentFromWidgets`.

```text
DesignerPage → useScreen + useScreenWidgets → DesignerProvider
  → widget store/reducer → useDesignerAutosave
  → PUT /api/screens/:id/design
  → ScreensService: screen + widgets + bindings + actions + localization
  → convertLegacyScreen → screen_documents (cùng transaction)
  → Publish → snapshot format 2 → release worker → runtime

API document riêng:
GET/PUT /api/screens/:id/document → DocumentsService
  → validate document + references → revision check → widget projection
```

Nguồn kiểm chứng: [DesignerPage](../designer-web/src/pages/DesignerPage.tsx), [screen service frontend](../designer-web/src/features/screens/services/screen.service.ts), [ScreensService](../designer-server/src/modules/screens/screens.service.ts), [DocumentsService](../designer-server/src/modules/hmi/documents.service.ts).

## Designer và autosave

Store Zustand được tạo riêng cho mỗi `screenId`. Reducer quản lý widget, selection, undo/redo và `documentRevision` cục bộ. Canvas, Layers, palette, property panel, binding/action và symbol đều hoạt động trên mô hình widget.

Autosave gửi toàn bộ thiết kế qua `/design`, mỗi lúc một request; chỉnh sửa phát sinh trong lúc lưu được xếp để lưu tiếp. Có debounce, retry lỗi và hoãn trong lúc gesture đang diễn ra với giới hạn thời gian. Response chỉ đánh dấu đã lưu khi revision cục bộ khớp. Khi rời trang còn thay đổi chưa lưu, app có cảnh báo.

`documentRevision` ở client, `screens.design_version` và `screen_documents.revision` là ba giá trị khác nhau. `/design` tăng designVersion và đồng bộ lại document; `expectedVersion` từ client không được dùng làm CAS. Không mô tả đường lưu này là giao diện xử lý conflict 409 của document editor.

## ScreenDocument ở backend

Mã lõi nằm trong [src/hmi-core](../designer-server/src/hmi-core/). Frontend hiện không khai báo alias `@hmi-core` trong Vite và không có feature HMI renderer mới.

Document chứa `schemaVersion`, `revision`, cấu hình screen, `rootId` và map `nodes`. Quan hệ cây nằm ở `children`; node container mang layout, node component tham chiếu `{id, version}`. Binding/action là cấu hình, không chứa giá trị tag realtime.

`DocumentsService.load` đọc document đã lưu; nếu chưa có, chuyển widget sang document trong bộ nhớ và trả `converted: true`, revision 0. PUT nhận `{baseRevision, document}`; mismatch trả `409 REVISION_CONFLICT`. Lưu thành công tăng revision, kiểm tra cấu trúc và tài nguyên cùng project, rồi cập nhật projection widgets/bindings/actions trong transaction.

Đường `/design` chuyển lại từ widget rows mỗi lần lưu. Vì vậy không nên giả định một cấu trúc document/component tùy ý tạo qua API sẽ được giữ nguyên khi tiếp tục sửa bằng editor widget hiện hành.

## Component library và asset

Backend có API dưới `/api/projects/:projectId/components`: list, resolve, validate, get, usage, create, save draft, publish, archive. Definition thuộc project; version có trạng thái DRAFT/PUBLISHED. SQL áp dụng tối đa một draft cho mỗi definition và bảo vệ version đã publish. Builtin nằm trong code; component do dự án tạo là template/composite.

`hmi-core` có parser/validator cho template, CSS, expression, manifest, layout, command và converter. Sự tồn tại của các hàm này không có nghĩa toàn bộ UI frontend đã dùng command layer hoặc template renderer đó. Symbol của UI hiện tại vẫn là tài nguyên `project_symbols` với definition gồm danh sách widget.

Asset dự án có API upload/list và bảng `project_assets`. Upload ảnh màn hình còn có đường `/screens/:id/assets/images` phục vụ editor hiện tại.

## Preview, realtime và runtime

Preview dùng bản nháp và renderer widget hiện hành. Runtime dùng publication, gồm `widgetsByScreen` để tương thích renderer hiện tại; release format 2 đồng thời lưu documents và đúng component versions.

Dữ liệu OPC UA đi qua collector/cache và WebSocket `/api/tag-values/ws`; browser node dùng `/api/datasource-nodes/ws`. Giá trị sống được quản lý riêng với thiết kế. Redis là cache dùng chung tùy chọn, không phải nơi lưu thiết kế hay historian.

Runtime sử dụng API `/api/runtime/:projectId/...` với đúng loại phiên của dự án. Ghi tag chịu kiểm tra quyền, chế độ hoạt động và tài nguyên được release cho phép. Publication và write mang releaseId để phát hiện tab đã lỗi thời. Xem [runtime/release](releases-runtime.md).

## Trợ lý Designer

Controller hiện có settings, conversations/messages, chat, cancel, context, validate và apply dưới `/api/designer-agent/screens/:id`. Frontend gọi các endpoint này từ `designer-agent.service.ts`; không có luồng `/jobs` được nối như mô tả kiến trúc cũ.

Hội thoại gắn với user và screen, lưu ở `agent_conversations`/`agent_messages`. Proposal, plan và trạng thái apply được lưu trong model message. Backend kiểm tra quyền và xử lý áp dụng thay đổi thiết kế; không suy ra rằng AI được quyền ghi trực tiếp xuống PLC.

## Quyền và giới hạn

- Đọc document/library: project VIEW; sửa document: EDIT.
- Tạo/sửa component: EDIT + `components.manage`; publish component: EDIT + `components.publish`.
- Publish/activate/build release: ADMIN của dự án.
- API ghi widget, binding và action rời đã chuyển sang trả 410; frontend lưu cả thiết kế qua `/design`.
- `/api-docs` và `/audit-logs` ở frontend là placeholder; Swagger thật ở backend, chỉ ngoài production.
- Không có scripts `hmi:convert` hoặc `bench:hmi` trong package.json hiện tại. Chuyển đổi đang có qua service; benchmark được khai báo là `bench:tag-values`.

## Datasource đang chuyển đổi

Trong lần rà soát này có thay đổi source song song: schema và DatasourcesService được chuyển từ kết nối dùng chung sang kết nối thuộc từng project. Migration `028_project_scoped_datasources.sql` và Prisma counterpart `20261012000000_project_scoped_datasources` thêm projectId, sao chép kết nối theo các project đang dùng, remap draft và giữ mapping `datasource_legacy_ids` cho dữ liệu bất biến.

Đây là thay đổi đang làm trong workspace, không phải xác nhận migration đã chạy. Controller hiện đã chuyển sang `/api/projects/:projectId/datasources`: đọc cần VIEW, ghi cần EDIT; test/browse/read còn yêu cầu `designer.access`. Frontend datasource service vẫn còn các lời gọi global tại lần kiểm tra này. Cần đối chiếu DTO, service, socket và consumer khi công việc chuyển đổi hoàn tất. Schema reference mô tả schema mới có trong file, còn tài liệu không khẳng định toàn bộ luồng mới đã được kiểm thử.

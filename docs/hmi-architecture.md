# Kiến trúc HMI hiện tại

## Hai đường dữ liệu đang cùng tồn tại

Frontend đang sử dụng `DesignerWidget[]`, không phải editor ScreenDocument thuần. Backend có mô hình ScreenDocument, component version và release format 2. Luồng chuyển tiếp được triển khai trong `syncScreenDocument` ([screen-document-sync.ts](../designer-server/src/modules/screens/screen-document-sync.ts)), gọi từ `ScreensService` khi lưu `/design`; hàm giữ `rootId` cũ và tăng `screen_documents.revision`.

```text
DesignerPage → DesignerScreenLoader: fetchQuery(getScreen) rồi fetchQuery(listScreenWidgets), không cache
  → DesignerProvider → widget store/reducer → useDesignerAutosave
  → PUT /api/screens/:id/design (+ expectedVersion)
  → ScreensService: CAS designVersion + screen + widgets + bindings + actions + localization
  → syncScreenDocument → screen_documents (cùng transaction)
  → sự kiện saved qua /api/screens/collaboration/ws
  → Publish → snapshot format 2 → release worker → runtime

API document riêng:
GET/PUT /api/screens/:id/document → DocumentsService
  → validate document + references → revision check → widget projection
```

Nguồn kiểm chứng: [DesignerPage](../designer-web/src/pages/DesignerPage.tsx), [screen service frontend](../designer-web/src/features/screens/services/screen.service.ts), [ScreensService](../designer-server/src/modules/screens/screens.service.ts), [DocumentsService](../designer-server/src/modules/hmi/documents.service.ts).

## Designer và autosave

Store Zustand được tạo riêng cho mỗi `screenId`. Reducer quản lý widget, selection, undo/redo và `documentRevision` cục bộ. Canvas, Layers, palette, property panel, binding/action và symbol đều hoạt động trên mô hình widget.

Autosave gửi toàn bộ thiết kế qua `/design`, mỗi lúc một request; chỉnh sửa phát sinh trong lúc lưu được xếp để lưu tiếp. Có debounce, retry lỗi và hoãn trong lúc gesture đang diễn ra với giới hạn thời gian. Response chỉ đánh dấu đã lưu khi revision cục bộ khớp. Khi rời trang còn thay đổi chưa lưu, app lưu ngay rồi chỉ hỏi nếu lưu lỗi.

Nhiều người có thể mở cùng màn hình: `useDesignerCollaboration`, `useDesignerRemoteSync` và `useProjectPresence` dùng socket `/api/screens/collaboration/ws` để nhận thay đổi của người khác (server phát `saved` kèm `designVersion`, `clientId`) và hiển thị presence.

`documentRevision` ở client, `screens.design_version` và `screen_documents.revision` là ba giá trị khác nhau. `/design` nhận `expectedVersion` và làm CAS trên `screens.design_version`: lệch thì trả `409 DESIGN_VERSION_CONFLICT` (kèm `currentVersion`). Editor dừng autosave (`saveConflict`) và yêu cầu tải lại; khi đang cộng tác realtime thì tự rebase, tối đa 5 lần. Trợ lý thiết kế áp dụng thay đổi với `expectedVersion` nhưng không `rejectStale`, nên rebase thay vì báo lỗi. CAS này khác `baseRevision`/`REVISION_CONFLICT` của API document.

## ScreenDocument ở backend

Mã lõi nằm trong [src/hmi-core](../designer-server/src/hmi-core/). Frontend hiện không khai báo alias `@hmi-core` trong Vite và không có feature HMI renderer mới.

Document chứa `schemaVersion`, `revision`, cấu hình screen, `rootId` và map `nodes`. Quan hệ cây nằm ở `children`; node container mang layout, node component tham chiếu `{id, version}`. Binding/action là cấu hình, không chứa giá trị tag realtime.

`DocumentsService.load` đọc document đã lưu; nếu chưa có, chuyển widget sang document trong bộ nhớ và trả `converted: true`, revision 0. PUT nhận `{baseRevision, document}`; mismatch trả `409 REVISION_CONFLICT`. Lưu thành công tăng revision, kiểm tra cấu trúc và tài nguyên cùng project, rồi cập nhật projection widgets/bindings/actions trong transaction.

Đường `/design` chuyển lại từ widget rows mỗi lần lưu. Vì vậy không nên giả định một cấu trúc document/component tùy ý tạo qua API sẽ được giữ nguyên khi tiếp tục sửa bằng editor widget hiện hành.

## Component library và asset

Backend có API dưới `/api/projects/:projectId/components`: list, resolve, validate, get, usage, create, save draft, publish, archive. Definition thuộc project; version có trạng thái DRAFT/PUBLISHED. SQL áp dụng tối đa một draft cho mỗi definition và bảo vệ version đã publish. Builtin nằm trong code; component do dự án tạo là template/composite.

`hmi-core` có parser/validator cho template, CSS, expression, manifest, layout, command và converter. Sự tồn tại của các hàm này không có nghĩa toàn bộ UI frontend đã dùng command layer hoặc template renderer đó. Symbol của UI hiện tại vẫn là tài nguyên `project_symbols` với definition gồm danh sách widget.

Asset dự án có API upload/list và bảng `project_assets`. Upload ảnh màn hình còn có đường `/screens/:id/assets/images` phục vụ editor hiện tại.

Mô hình 3D của widget `MODEL_3D` cũng là asset dự án (`kind = MODEL3D`), upload qua `POST /projects/:projectId/assets/models` (field `model`, tùy chọn `quality` = `low`/`medium`/`high`, không giới hạn dung lượng). GLB, STL, OBJ được kiểm tra định dạng rồi lưu nguyên. STEP/STP, IGES/IGS, BREP được chia lưới bằng OpenCascade (`occt-import-js`, WASM nằm trong server, không cần Internet) trong worker thread, mỗi lần một file, rồi lưu thành GLB giữ cây assembly, tên part và màu; file CAD gốc không được giữ. Widget lưu URL `/uploads/...` của file trong `config.modelUrl` nên release copy file vào `media/` như ảnh. Frontend tải three.js lazy, chỉ khi màn hình có widget 3D. Từng chi tiết của mô hình gắn tag bằng binding thường của widget, tên `part_<đường dẫn>_<color|visible|angle|spin>` (đường dẫn là chỉ số con tính từ gốc mô hình, `/` đổi thành `_`, ví dụ `part_0_2_color`), nên transform/quy tắc, release và runtime dùng chung cơ chế binding. `angle` (độ) và `spin` (độ/giây) xoay chi tiết quanh tâm khớp (`config.parts[<key>].pivot`, tọa độ mô hình; mặc định tâm hộp bao) theo trục `config.parts[<key>].axis`: `x`/`y`/`z` của khung part cha (mặc định `y`) hoặc vector đơn vị `[x, y, z]` trong tọa độ mô hình cho trục nghiêng. Trong designer, nút "Lấy trục từ mặt tròn" khớp hình trụ vào mặt tròn được bấm (gom tam giác trơn liền kề, trục = hướng vuông góc với mọi pháp tuyến, tâm = đường tròn khớp nhất) để đặt cả `pivot` và `axis`. `config.parts[<key>].limits` (`[min, max]` độ) chặn góc `angle`; `spin` không bị chặn. `parent` gắn part vào khâu cha để đi theo chuyển động. `POST /projects/:projectId/assets/models/joints` (`{model, parts, base?}`, chỉ GLB) tự dò khớp: server đọc tam giác từng part theo đúng key của viewer (`model-geometry.ts`), tách các mặt tròn thật sự trụ (bỏ lỗ nhỏ và mặt đúc côn, `model-round-faces.ts`), rồi nối các part bằng cây khung mạnh nhất (`model-joints.ts`): ưu tiên cặp mặt tròn đồng trục trên cả hai part, sau đó mới tới khớp một phía (mặt tròn của part này có part kia bao quanh đầu mặt). Kết quả gồm `parent`, `pivot`, `axis` cho từng part và danh sách `unlinked` cho các part không thấy khớp (thường là khớp bị vỏ che). Designer có nút "Dò khớp" trong mục khớp; agent dùng `detect_model_joints` và `set_part_joints`. Đổi hoặc gỡ file mô hình sẽ xóa các binding chi tiết vì chúng gắn với cây chi tiết của mô hình cũ.

## Preview, realtime và runtime

Preview dùng bản nháp và renderer widget hiện hành. Runtime dùng publication, gồm `widgetsByScreen` để tương thích renderer hiện tại; release format 2 đồng thời lưu documents và đúng component versions.

Dữ liệu OPC UA/Modbus TCP đi qua collector/cache và WebSocket `/api/tag-values/ws`; browser node dùng `/api/datasource-nodes/ws`. Giá trị sống được quản lý riêng với thiết kế. Giá trị tag live nằm trong bộ nhớ của server (một instance), mỗi PLC chỉ được đọc một lần dù nhiều client xem; giá trị hiện tại của biến nội bộ nằm trong PostgreSQL (`internal_variable_values`). Historian nằm trong PostgreSQL (`tag_samples`).

Runtime sử dụng API `/api/runtime/:projectId/...` với đúng loại phiên của dự án. Ghi tag chịu kiểm tra quyền, chế độ hoạt động và tài nguyên được release cho phép. Publication và write mang releaseId để phát hiện tab đã lỗi thời. Xem [runtime/release](releases-runtime.md).

## Trợ lý Designer

Controller dưới `/api/designer-agent/screens/:id` có settings, usage, conversations/messages, chat (đồng bộ), `chat/jobs`, `chat/:requestId/job|progress|cancel`, context, validate và apply. Frontend (`designer-agent.service.ts`) gửi `POST …/chat/jobs` (202, `requestId`) rồi poll `GET …/chat/:requestId/job` và `…/progress`. Job do server sở hữu, nằm trong bộ nhớ tiến trình (mất khi restart, không chia sẻ giữa instance) và tiếp tục chạy khi người dùng rời trang. Chi tiết ở [Designer agent](designer-agent.md).

Hội thoại gắn với user và screen, lưu ở `agent_conversations`/`agent_messages`. Proposal, plan và trạng thái apply được lưu trong model message. Backend kiểm tra quyền và xử lý áp dụng thay đổi thiết kế; không suy ra rằng AI được quyền ghi trực tiếp xuống PLC.

## Quyền và giới hạn

- Đọc document/library: project VIEW; sửa document: EDIT.
- Tạo/sửa component: EDIT + `components.manage`; publish component: EDIT + `components.publish`.
- Publish/activate/build release: ADMIN của dự án.
- API ghi widget, binding và action rời đã chuyển sang trả 410; frontend lưu cả thiết kế qua `/design`.
- `/api-docs` ở frontend là placeholder; Swagger thật ở backend, chỉ ngoài production. `/audit-logs` là trang nhật ký kiểm toán (quyền `users.manage`).
- Không có scripts `hmi:convert` hoặc `bench:hmi` trong package.json hiện tại. Chuyển đổi đang có qua service; benchmark được khai báo là `bench:tag-values`.

## Datasource thuộc project

Kết nối (OPC UA, Modbus TCP, biến nội bộ) thuộc từng project. Migration `028_project_scoped_datasources.sql` và Prisma counterpart `20261012000000_project_scoped_datasources` thêm projectId, sao chép kết nối theo các project đang dùng, remap draft và giữ mapping `datasource_legacy_ids` cho dữ liệu bất biến.

API nằm dưới `/api/projects/:projectId/datasources`: đọc cần VIEW, tạo/sửa/xóa cần EDIT; test/browse/read và Modbus read cần VIEW + `designer.access`; Modbus write cần EDIT + `designer.access`. Frontend chỉ dùng route này; trang `/connections` toàn cục đã bỏ (chuyển về `/projects`), kết nối được quản lý trong designer của dự án. Migration đã được áp dụng hay chưa vẫn tùy từng database.

## Widget thiết bị đã chuyển sang Icon

Các type `TANK`, `MOTOR`, `PUMP`, `VALVE`, `PIPE`, `CONVEYOR`, `FAN`,
`SENSOR`, `HEATER`, `CIRCUIT_BREAKER` không còn renderer, palette hay component
builtin riêng. Thiết kế mới, template, seed demo và Designer Agent dùng `ICON`.
Bồn dùng SCADA symbol có mức; các thiết bị dùng icon với màu/trạng thái theo tag;
ống trở thành ống mềm (`iconSet: 'pipe'`, `pipeShape`), binding `flowing` vẫn
điều khiển hiệu ứng dòng chảy; SVG do migration 037 ghi được chuyển tiếp khi đọc.
Hình thức hiển thị chuyển sang hệ Icon/Symbol, không giữ nguyên hình vẽ 3D của
widget cũ.

Bộ chuyển đổi một chiều ở `retired-equipment` chỉ để đọc thiết kế, bản phát hành
và component version cũ. ID, vị trí, quan hệ cha/con, binding (kể cả transform),
action và các trường cấu hình/nội dung được giữ. `value` của bồn vẫn là property
binding gốc; Icon ánh xạ nó sang mức SCADA khi hiển thị. Trạng thái chất lượng
xấu/chưa có dữ liệu không được thay bằng số mẫu trong runtime thông thường.

Migration Prisma `20261021000000_retire_equipment_widgets` và SQL độc lập
`database/migrations/037_retire_equipment_widgets.sql` chuyển widget rows,
ScreenDocument và project symbol, tăng revision/version tương ứng, rồi xóa 10
catalog entry cũ. Không xóa widget, binding, action hay bản dịch. Hai file là
hai cách áp dụng cùng thay đổi; không chạy cả hai trên cùng database.

Release và component version đã publish vẫn bất biến; code đọc sẽ chuẩn hóa bản
sao của dữ liệu cũ. Runtime đã build trước thay đổi vẫn dùng bundle của release
đó. Muốn runtime vận hành dùng renderer mới phải tạo và kích hoạt release mới
qua quy trình publish thông thường sau khi cập nhật backend/runtime template.
Migration chỉ được áp dụng vào database đích đã xác nhận, theo quy trình backup
và nâng cấp của môi trường đó.

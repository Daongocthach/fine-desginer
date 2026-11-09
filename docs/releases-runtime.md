# Release, runtime và project package

## Publish không phải start

`POST /api/projects/:id/publish` yêu cầu project ADMIN, trả 202 với release đang QUEUED. Backend chụp bản nháp thành snapshot format 2 gồm screens, documents, component versions, assets, code được tham chiếu, event handlers, ngôn ngữ/bản dịch/từ điển (glossary), writableTagIds, widgetsByScreen và quy tắc truy cập runtime (`runtimeAccess`).

Worker chuyển `QUEUED → BUILDING → READY` hoặc `FAILED`. Bản cũ tiếp tục active trong khi build; chỉ release còn `activateOnReady` mới được kích hoạt khi READY. Publish mới hoặc rollback xóa yêu cầu kích hoạt của build cũ đang chờ. Publish không đổi project thành RUNNING.

Release cũ trước cơ chế build mang trạng thái LEGACY, được phục vụ bằng runtime template chung và có thể build lại. Nội dung snapshot bất biến; status/metadata của build vẫn thay đổi theo vòng đời.

## Template và storage

Trong `designer-web/`:

```bash
npm run build:runtime
```

Backend đọc `RUNTIME_TEMPLATE_DIR` (mặc định `../designer-web/dist-runtime`). Đường storage tương đối được resolve từ package server.

```text
storage/releases/<projectId>/<releaseId>/
  manifest.json   metadata, runtime version và checksum
  dist/           runtime và media được phục vụ qua HTTP
  project/        dữ liệu phục vụ export/import
storage/work/imports/<importId>/
  ...            dữ liệu import tạm
```

Worker chạy trong process backend, lưu trạng thái job ở publication row, dùng claim/lease và staging directory. Các biến concurrency, timeout và attempts nằm trong [Server README](../designer-server/README.md). Thiếu template hoặc build thất bại không được coi là publish đã hoạt động.

## URL và phiên bản

| URL                                                 | Vai trò                                        |
| --------------------------------------------------- | ---------------------------------------------- |
| `http://<host>:<cổng>/`                             | Runtime theo cổng riêng (HTTP thuần, dải 9001–9050) |
| `/runtime/:projectId[/...]`                         | Entry của release active, no-store             |
| `/runtime-releases/:projectId/:releaseId/...`       | Static dist của READY release, cache immutable |
| `/runtime-template/...`                             | Static template cho legacy                     |
| `/api/runtime/:projectId/publication?releaseId=...` | Publication đã kiểm tra quyền                  |
| `/api/runtime/:projectId/state`                     | Trạng thái vận hành                            |

Mỗi project đã publish có thể mở Runtime tại cổng riêng `http://<host>:<cổng>/` (cấp tự động khi publish lần đầu, sửa được qua API), chạy HTTP thuần, song song với `/runtime/<projectId>` (xem [runtime-ports.md](runtime-ports.md)). Static entry không thay thế kiểm tra quyền API. Tab giữ releaseId đã tải; publication/write có thể trả `409 RELEASE_OUTDATED` khi active release thay đổi. Người vận hành cần tải lại tab.

## Runtime access

Từ migration 042/043 không còn chế độ `DESIGNER`/`PROJECT`/`PUBLIC` (cột `runtime_auth_mode` chỉ giữ để rollback). Ai cũng mở được runtime; người chưa đăng nhập thấy các màn hình/widget mở cho mọi role. Tài khoản designer không mở được runtime.

- Tài khoản runtime là của riêng từng dự án (mã số nhân viên, mật khẩu, bộ phận, xưởng), lưu trong schema PostgreSQL `proj_<id>`; phiên runtime tách với designer.
- Màn hình đăng nhập do dự án tự thiết kế (`runtimeLoginScreenId`): widget INPUT có "Trường đăng nhập", nút có action `LOGIN`/`LOGOUT`/`REGISTER`/`MANAGE_ACCOUNTS`. Người không đủ quyền mở một màn hình được chuyển tới đó.
- Runtime role có `permissions` (`tags.write`, `alarms.ack`, `users.view`, `users.manage`) và màn hình mở đầu; màn hình/widget có `access.allowedRoleIds`. Quyền hiển thị và ghi được kiểm tra ở server theo release, không chỉ ẩn nút ở frontend.
- Role, quyền, màn hình đăng nhập, tự đăng ký và thời hạn token được xuất bản cùng release (`snapshot.runtimeAccess`): sửa trong Designer chỉ có hiệu lực sau khi publish, rollback trả lại quy tắc cũ. Thay đổi tài khoản có hiệu lực ngay.
- Tự đăng ký (nếu bật `runtimeAllowRegister`) tạo tài khoản PENDING khi `runtimeRequireApproval` bật (mặc định), với role `runtimeDefaultRoleId` hoặc role đầu tiên.

Quản trị ở `/api/projects/:projectId/runtime/...`: `settings`, `roles` (đọc cần VIEW, sửa cần ADMIN), `users`, `users/organization`, `users/:userId/events` (ADMIN), `preview-login` (VIEW, đăng nhập thử khi preview). Phía runtime ở `/api/runtime/:projectId/`: `access`, `viewer`, `auth/login|register|refresh|logout`, và `accounts` (GET/PATCH, cho role có `users.view`/`users.manage`).

## Quản lý release

| Method/path (sau `/api/projects/:projectId`) | Quyền | Kết quả                                               |
| -------------------------------------------- | ----- | ----------------------------------------------------- |
| `GET /releases`                              | VIEW  | Danh sách release                                     |
| `GET /releases/:releaseId`                   | VIEW  | Trạng thái build                                      |
| `POST /releases/:releaseId/activate`         | ADMIN | Chọn READY/LEGACY, dùng để rollback hoặc roll forward |
| `POST /releases/:releaseId/build`            | ADMIN | Xếp build LEGACY/FAILED, trả 202                      |
| `GET /releases/:releaseId/export`            | ADMIN | ZIP của READY release                                 |

## Export/import

Package chứa dữ liệu thiết kế để tạo dự án mới. Không chứa credential/config của kết nối công nghiệp, tài khoản, thành viên, runtime users, mật khẩu, lịch sử vận hành hay node_modules/server source. Datasource được biểu diễn bằng metadata phục vụ mapping; kết nối database ngoài không được mang sang như credential có thể sử dụng.

1. `POST /api/project-imports` với multipart `file`, cần `projects.create`, trả preview.
2. Xem cảnh báo và chọn mapping datasource.
3. `POST /api/project-imports/:importId/commit` với `{name, code?, datasourceMappings: [{sourceId, createConnection?, targetId?}]}`. `createConnection: true` tạo kết nối mới trong dự án nhập (chưa có cấu hình/credential); `targetId` chỉ nhận `null` (để tag chưa cấu hình) vì kết nối không dùng chung giữa các dự án.
4. `DELETE /api/project-imports/:importId` để bỏ phiên import.

Server kiểm tra giới hạn ZIP/file/giải nén, đường dẫn, checksum và format. Không phục vụ dist từ ZIP import; ảnh được xử lý lại. Project mới dùng ID mới, STOPPED, chưa publish, importer là ADMIN, tắt tự đăng ký runtime, runtime role lấy từ package (hoặc role mặc định) nhưng không có tài khoản runtime; schema `proj_<id>` được tạo rỗng. ID hard-code trong custom code được báo thay vì tự sửa chuỗi tùy ý. Cần kiểm tra mapping/code, build và publish lại trước vận hành.

Nguồn: [release-packages](../designer-server/src/modules/release-packages), [ReleasesService](../designer-server/src/modules/hmi/releases.service.ts), [runtime service frontend](../designer-web/src/features/runtime/services/runtime.service.ts).

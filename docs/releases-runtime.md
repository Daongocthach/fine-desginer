# Release, runtime và project package

## Publish không phải start

`POST /api/projects/:id/publish` yêu cầu project ADMIN, trả 202 với release đang QUEUED. Backend chụp bản nháp thành snapshot format 2 gồm documents, component versions, code, ngôn ngữ/bản dịch, writableTagIds và widgetsByScreen cho runtime hiện hành.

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
| `/runtime/:projectId[/...]`                         | Entry của release active, no-store             |
| `/runtime-releases/:projectId/:releaseId/...`       | Static dist của READY release, cache immutable |
| `/runtime-template/...`                             | Static template cho legacy                     |
| `/api/runtime/:projectId/publication?releaseId=...` | Publication đã kiểm tra quyền                  |
| `/api/runtime/:projectId/state`                     | Trạng thái vận hành                            |

Static entry không thay thế kiểm tra quyền API. Tab giữ releaseId đã tải; publication/write có thể trả `409 RELEASE_OUTDATED` khi active release thay đổi. Người vận hành cần tải lại tab.

## Runtime access

| Chế độ     | Người truy cập                                                   |
| ---------- | ---------------------------------------------------------------- |
| `DESIGNER` | Tài khoản designer có quyền dự án                                |
| `PROJECT`  | Tài khoản runtime riêng của dự án                                |
| `PUBLIC`   | Khách được vào; có thể đăng nhập runtime để nhận quyền theo role |

Runtime role có `canWrite`; widget có cấu hình `access.allowedRoleIds`. Quyền hiển thị và ghi còn được kiểm tra theo release/tài nguyên ở server, không chỉ ẩn nút ở frontend. Tự đăng ký nếu được bật tạo tài khoản PENDING để duyệt.

Quản trị ở `/api/projects/:projectId/runtime/settings|roles|users`. Đọc settings/roles cần VIEW; thay đổi và quản lý user cần ADMIN. Đăng nhập, đăng ký, refresh, logout runtime ở `/api/runtime/:projectId/auth/...`; phiên runtime tách với designer.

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
3. `POST /api/project-imports/:importId/commit` với `{name, code?, datasourceMappings: [{sourceId, targetId}]}`; targetId có thể null.
4. `DELETE /api/project-imports/:importId` để bỏ phiên import.

Server kiểm tra giới hạn ZIP/file/giải nén, đường dẫn, checksum và format. Không phục vụ dist từ ZIP import; ảnh được xử lý lại. Project mới dùng ID mới, STOPPED, chưa publish, importer là ADMIN và runtime mode trở về DESIGNER. ID hard-code trong custom code được báo thay vì tự sửa chuỗi tùy ý. Cần kiểm tra mapping/code, build và publish lại trước vận hành.

Nguồn: [release-packages](../designer-server/src/modules/release-packages), [ReleasesService](../designer-server/src/modules/hmi/releases.service.ts), [runtime service frontend](../designer-web/src/features/runtime/services/runtime.service.ts).

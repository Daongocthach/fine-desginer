# Report S3: Runtime sandbox theo màn hình

2026-10-13 · Kiểm tra và lệnh đã chạy: xem `verification.md`.

## Task và nghiệm thu

| Task | Trạng thái | Test chứng minh |
| --- | --- | --- |
| S3-01 ScriptHost theo màn hình | Xong | `script-host.test.ts`: 20 widget cùng script chạy trong 1 frame, module load 1 lần |
| S3-02 Tách HTML khỏi script | Xong | `WidgetRenderer.events.test.tsx`: TEXT có RUN_SCRIPT đổi text bằng `setText`, không có iframe của widget |
| S3-03 Hàng đợi và giới hạn | Xong | `event-actions.utils.test.ts`: 5 click nhanh vào script 1 s → chạy đúng 2 lần; `script-host.test.ts`: quá 10 s báo lỗi, treo 30 s tạo lại frame. `VALUE_CHANGE` debounce mặc định 250 ms, chỉ theo `tagIds` |
| S3-04 Bổ sung ctx | Xong | `script-host.test.ts`: viewer không có quyền ghi → reject với lỗi 403; ghi tag không khai báo bị từ chối. `datasources/variable-read.spec.ts`: `getVar` designer/runtime, tên không có → 404 |

## File chính

- Web: `project-code/script-host/script-host.ts` (`ScriptHostController`), `components/ScriptHost.tsx`, `ScriptRuntime.tsx`, `utils/script-host-document.utils.ts` (iframe `sandbox="allow-scripts"`, origin null, giữ CSP), `utils/scada-context.utils.ts`, `LinkedCodeWidget.tsx` (chỉ render HTML), `RuntimeShell.tsx`, `variables/services/variable.service.ts`.
- Server: `datasources/tag-values.controller.ts`, `runtime-tag-values.controller.ts` (đọc biến theo tên), `runtime/runtime-access.service.ts`.

## Lệch so với plan

- ScriptHost chỉ bật khi `scriptsEnabled` (runtime, preview). Thumbnail và gallery template cũng dùng canvas runtime nhưng không chạy script.
- Lệnh gọi từ script tới host sau khi hàm đã trả về (promise không `await`) bị bỏ qua vì lượt chạy đã kết thúc. Script nên `await` mọi `writeTag`/`setVar`.

# Report S5: Script cấp màn hình và dự án

2026-10-13 · Kiểm tra và lệnh đã chạy: xem `verification.md`.

## Task và nghiệm thu

| Task | Trạng thái | Test chứng minh |
| --- | --- | --- |
| S5-01 Bảng event_handlers | Xong | Migration `20261019000000_event_handlers` (+ `035_event_handlers.sql`) apply được trên Postgres trống. `event-handlers.service.spec.ts`: thay chuỗi handler của màn hình theo thứ tự; từ chối event của widget, timer < 1 s, hàm không tồn tại, màn hình dự án khác; chỉ sửa/xoá handler của dự án. Release đọc handler và kiểm tra handler gọi script/hàm không tồn tại (`hmi/releases.service.ts`, `hmi/release-code-assets.spec.ts`) |
| S5-02 UI | Xong | `ScreenEventsSection` trong inspector khi không chọn widget (`DesignerRightSidebar.test.tsx`); `EventHandlersPanel` trong cài đặt dự án, có cảnh báo chạy trên mỗi client |
| S5-03 Runtime | Xong | `HandlerEventRunner.test.tsx`: TIMER 1000 ms chạy ~5 lần trong 5 s, dừng khi đổi màn hình, tạm dừng khi tab ẩn; SCREEN_OPEN/CLOSE; RUNTIME_START một lần và TAG_CHANGE khi tag theo dõi đổi |

## File chính

- Server: `modules/event-handlers/*` (đã commit `9a2a1b4`), `hmi/releases.service.ts`, `runtime/runtime-access.service.ts` (`ea4498c`), `release-packages/*`.
- Web: `features/event-handlers/*`, `designer/components/actions/ScreenEventsSection.tsx`, `EventHandlersPanel.tsx`, `sidebar/ProjectSettingsTab.tsx`, `project-code/components/HandlerEventRunner.tsx`.

## Rủi ro

- Handler cấp dự án chạy trên mọi client đang mở runtime (có cảnh báo trong UI). Ghi idempotent là việc của script.

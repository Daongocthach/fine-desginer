# Report S1: Gộp mô hình sự kiện

2026-10-13 · Kiểm tra và lệnh đã chạy: xem `verification.md`.

## Task và nghiệm thu

| Task | Trạng thái | Test chứng minh |
| --- | --- | --- |
| S1-01 Schema và DTO | Xong | `common/validation/widget-actions.spec.ts`: script dự án khác → 400; hàm không export → 400; xếp `sortOrder` theo chuỗi |
| S1-02 Chuyển dữ liệu cũ | Xong | `screens/script-migration.spec.ts`: 3 widget → 3 action đúng event, bỏ khoá `script*`; chạy lần hai không sinh thêm; dry-run không ghi. Fixture dùng chung server/web: `hmi-core/script-actions.spec.ts`, `widgets/utils/event-actions.utils.test.ts` |
| S1-03 Panel Hành động | Xong | `WidgetActionsPanel.test.tsx`: thêm Write tag rồi Run script vào CLICK, đổi thứ tự, lưu đúng `sortOrder`; báo hàm không còn export |
| S1-04 Chuỗi hành động ở runtime | Xong (chạy qua ScriptHost của S3) | `WidgetRenderer.events.test.tsx`: [WRITE_TAG, NAVIGATE] ghi xong mới chuyển; ghi lỗi thì không chuyển; canvas thiết kế không chạy action |

## File chính

- DB: `prisma/migrations/20261018000000_widget_actions_sort_order`, `database/migrations/034_widget_actions_sort_order.sql`, tài liệu `database/docs/*`.
- Server: `hmi-core/script-actions.ts` (`migrateLegacyScript`, chuẩn hoá tên event/action), `common/validation/widget-actions.ts`, `modules/screens/script-migration.ts`, `screens.service.ts`, `screen-document-sync.ts`, `hmi-core/legacy-converter.ts`, `scripts/migrate-script-actions.ts` (`pnpm migrate:script-actions`, thêm `-- --apply` mới ghi).
- Web: `designer/components/actions/` (`EventActionsEditor`, `ActionForms`), `WidgetActionsPanel.tsx`, `WidgetCodePanel.tsx` (chỉ còn HTML), `widgets/utils/event-actions.utils.ts`, `action-chain.utils.ts`, `execute-action.utils.ts`, `widgets/hooks/useWidgetEvents.ts`.

## Lệch so với plan

- `RUN_SCRIPT` có thêm `readTagIds`/`writeTagIds`. `ctx.writeTag` chỉ ghi được tag đã khai báo. Nhờ vậy tag đó được tính vào danh sách tag ghi được của release, và kiểm tra quyền ghi ở server vẫn đúng.
- Cấu hình của sự kiện (`tagIds`, `debounceMs`, `intervalMs`) lưu trong config của từng action. UI ghi cùng giá trị cho mọi action của sự kiện, runtime đọc action đầu tiên.
- Kiểm tra hàm tồn tại khi lưu màn hình chỉ áp dụng cho action mới hoặc vừa đổi, để một tham chiếu hỏng do lưu `force` không chặn mọi lần sửa màn hình khác.
- Server tự chuyển khoá `script*` mỗi lần lưu design; web chuẩn hoá khi tải/render. Release cũ vẫn chạy (qua engine mới), không cần sửa snapshot.
- S1-04 không làm trên iframe cũ theo widget mà làm thẳng trên ScriptHost (S3).
- Nghiệm thu "e2e" được kiểm bằng unit test service (e2e cần DB, chưa chạy).

## Việc còn dở / rủi ro

- Chạy `pnpm migrate:script-actions` (dry-run) trên DB thật trước khi `--apply`, và sao lưu DB trước.

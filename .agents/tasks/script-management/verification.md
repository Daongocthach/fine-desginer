# Kiểm tra đã chạy (2026-10-13, chung cho S1–S5)

Chạy trên bản sao Linux của repo (node 24, deps cài mới từ lockfile). `node_modules` trong repo là bản macOS nên không chạy được trong VM.

| Lệnh | Kết quả |
| --- | --- |
| server `jest` (unit) | 68 suite, 650 test pass |
| server `nest build` | pass |
| server `eslint` trên mọi file đã đổi/thêm | pass |
| server `prettier --check` trên file đã đổi | 9 file cảnh báo, cả 9 đã sai format từ HEAD (không phải lỗi mới) |
| Prisma migrations 37 folder trên Postgres trống (PGlite) | apply hết, `widget_actions.sort_order` và bảng `event_handlers` đúng cột |
| web `tsc --noEmit` | pass |
| web `vitest run` | 151 file, 1397 test pass |
| web `eslint` + `prettier --check` trên file đã đổi/thêm | pass |
| web `npm run build` | pass. `designer-web/dist` trong repo build lúc 16:07, mới hơn mọi file trong `src/` |
| i18n: so key `en`/`vi`/`zh` | không thiếu, không thừa |

Chưa chạy: `test:e2e` (cần PostgreSQL và Prisma engine; engine Linux bị chặn tải trong VM). Tiêu chí nghiệm thu ghi "e2e" được kiểm bằng unit test của service.

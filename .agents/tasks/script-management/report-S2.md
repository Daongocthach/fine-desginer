# Report S2: Quản lý thư viện script (S2-02 → S2-04)

2026-10-13 · S2-01 xem `report-S2-01.md`. Kiểm tra và lệnh đã chạy: xem `verification.md`.

## Task và nghiệm thu

| Task | Trạng thái | Test chứng minh |
| --- | --- | --- |
| S2-02 Validate khi lưu | Xong | `projects/project-code.service.spec.ts`: lỗi cú pháp → 422 kèm dòng/cột; đổi `main` thành `run` khi đang dùng → 409, gửi lại `force` → 200; xoá file đang dùng → 409 trừ khi `force`; đổi tên file đang bị import → 409 |
| S2-03 Tab Code mới | Xong | `ProjectCodeTab.test.tsx`: badge số chỗ dùng, "Không dùng", danh sách hàm, thư mục ảo, lỗi cú pháp |
| S2-04 Import giữa script | Xong | `hmi-core/script-imports.spec.ts` (thứ tự phụ thuộc, thiếu file, import vòng), `project-code.service.spec.ts` (thiếu/vòng → 422), `script-host.test.ts` (bundle: import load trước), `hmi/release-code-assets.spec.ts` (release giữ cả file chỉ được import) |

## File chính

- Server: `projects/project-code.service.ts`, `hmi-core/script-imports.ts`, `hmi/release-code-assets` (đóng gói release), `release-packages/*` (xuất/nhập dự án có handler và script).
- Web: `sidebar/ProjectCodeTab.tsx`, `project-code/utils/code-tree.utils.ts`, `script-imports.ts`, `script-bundle.utils.ts`, `CodeEditorDialog.tsx` (marker Monaco, hộp thoại xác nhận khi 409), `services/api/api-error.ts`.

## Lệch so với plan

- Không dùng import map. Bản trong iframe đổi đường dẫn local thành token, iframe tạo blob URL theo thứ tự phụ thuộc (blob URL không resolve được đường dẫn tương đối).
- `usages` còn đếm cả handler cấp màn hình/dự án của S5.

## Việc còn dở / rủi ro

- Marker Monaco và hộp thoại xác nhận trong `CodeEditorDialog` chưa có test tự động riêng; nên thử tay một lần.
- Parser vẫn là hai bản copy (server/web), giữ đồng bộ bằng fixture chung.

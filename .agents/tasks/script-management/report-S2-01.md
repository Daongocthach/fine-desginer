# Report S2-01: Parser export dùng chung

2026-10-13

## Đã xong

S2-01. Nghiệm thu: fixture có đủ 4 dạng export (`export function`, `export async function`, `export const f = () =>`, `export { a as b }`) và 1 file lỗi cú pháp. Test pass ở cả server (Jest) và web (Vitest) trên cùng một fixture.

API: `parseScriptExports(source) → { functions: {name, params, async}[], imports: string[], syntaxError?: {message, line, column} }` và `scriptFunctionNames(source)`.

- acorn, `ecmaVersion: 'latest'`, `sourceType: 'module'`.
- `line`/`column` đều tính từ 1 (dùng thẳng cho marker Monaco ở S2-02). `message` đã bỏ hậu tố `(l:c)` của acorn.
- `params`: tên tham số. Giá trị mặc định bị bỏ, rest có tiền tố `...`, tham số destructuring giữ nguyên source text (ví dụ `{ retries = 3 }`).
- `imports`: `import ... from`, `import 'x'`, `export ... from`, `export * from`. Không trùng lặp, theo thứ tự trong source.
- Không tính là entry point: `export default`, `export class`, hằng không phải hàm, hàm không export.

## File đã đổi

- `designer-server/src/hmi-core/script-exports.ts` (mới), export qua `hmi-core/index.ts`.
- `designer-server/src/hmi-core/script-exports.fixtures.json` (mới, fixture dùng chung), `script-exports.spec.ts` (mới).
- `designer-web/src/features/project-code/utils/script-exports.ts` (bản copy), `script-exports.fixtures.json` (bản copy), `script-exports.test.ts` (mới).
- `designer-web/src/features/project-code/utils/script-functions.utils.ts`: `scriptFunctions` giờ gọi parser mới. Dropdown hàm trong `WidgetCodePanel` nhận ra `export const f = () =>` (giải quyết một phần P5).
- Dependency `acorn@8.18.0` (ghim chính xác): `designer-server/package.json` + `pnpm-lock.yaml`, `designer-web/package.json` + `package-lock.json`.

## Kiểm tra đã chạy

| Lệnh | Kết quả |
| --- | --- |
| server `pnpm test -- src/hmi-core` | 5 suite, 91 test pass |
| server `pnpm build` | pass |
| server eslint + prettier --check trên các file mới | pass |
| web `npm run type-check` | pass |
| web `npm test` | 146 file, 1362 test pass |
| web `npm run build` | pass, 14:40 ngày 2026-10-13 (`dist/` đã cập nhật) |
| web eslint + prettier trên `project-code/utils/` | pass |

Không pass, nhưng lỗi có sẵn từ trước: `npm run lint` của web (7 lỗi ở `DatabaseConnectionFormDialog.tsx`, `CanvasWidget.tsx`, `DesignerCanvas.tsx`, `DesignerProjectSidebar.tsx`) và `format:check` (31 file). Đây là các file đang sửa dở, không nằm trong phạm vi task này. `prettier --check` của `hmi-core/index.ts` bên server cũng đã cảnh báo từ trước.

## Lệch so với plan

- "Test dùng chung fixture": web không import được file của server (không có alias chung, dù comment trong `hmi-core/index.ts` có nhắc), nên fixture JSON được copy sang web. Test web so sánh bản copy với bản của server và bỏ qua khi không có thư mục server.
- `export { x } from './b.js'` chỉ được ghi vào `imports`, không liệt kê `x` là hàm. Muốn biết `x` là hàm thì phải phân tích file đích, việc này thuộc phạm vi S2-04.
- Parser không được export qua barrel `project-code/index.ts`, để acorn (~100 kB) không bị kéo vào chunk chính. Import trực tiếp theo đường dẫn file.

## Việc còn dở và rủi ro

- Hai bản copy parser phải được giữ đồng bộ bằng tay. Fixture chung chỉ phát hiện lệch hành vi khi có test case cho trường hợp đó.
- Chưa có chỗ nào gọi parser phía server. S1-01 (validate `RUN_SCRIPT`) và S2-02 (validate khi lưu) sẽ dùng nó.

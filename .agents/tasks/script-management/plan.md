# Kế hoạch quản lý Script

2026-10-13 · Thạch Đào Ngọc

> Bản gốc (có sơ đồ) nằm ở Claude Doc "Kế hoạch quản lý Script". File này là bản sao để coding agent đọc.

## 1. Hiện trạng

Script khó quản lý vì có hai cơ chế sự kiện song song, và script được gắn vào từng widget chứ không phải là một hành động trong luồng sự kiện chung.

| # | Vấn đề | Chỗ trong code |
| --- | --- | --- |
| P1 | Hai hệ thống chồng nhau. `WidgetAction` dùng `CLICK` để gọi NAVIGATE / POPUP / WRITE_TAG. Script dùng `onClick` / `onLoad` / `onChange` lưu trong `widget.config`. | `widget-actions.utils.ts`, `WidgetCodePanel.tsx` |
| P2 | Mỗi widget chỉ có 1 script, 1 hàm, 1 sự kiện. | `config.scriptAssetId/scriptFunction/scriptEvent` |
| P3 | Mỗi widget có script tạo một iframe riêng, kể cả widget không có HTML. Module bị import lại ở mỗi iframe. | `LinkedCodeWidget.tsx`, `sandbox-document.utils.ts` |
| P4 | Script chỉ chạy ở runtime. Designer không chạy thử được và không có console. | `source = runtime ? script.source : ''` |
| P5 | Tên hàm nhập tay tự do. Hàm `export const f = () =>` không được nhận diện. Khi lưu không kiểm tra hàm có tồn tại không. | `script-functions.utils.ts` |
| P6 | API đã trả `usages` nhưng tab Code không hiển thị. Tab vẫn liệt kê HTML dù HTML đã chuyển sang inline. | `ProjectCodeTab.tsx` |
| P7 | Cờ `busy` bỏ qua sự kiện đến khi đang chạy. `onChange` chạy mỗi lần bất kỳ giá trị binding nào thay đổi. | `sandbox-document.utils.ts` |
| P8 | `ctx` thiếu `writeTag`, `getVar`, `openPopup`, `log`. Action ghi được tag nhưng script thì không. | `sandbox-document.utils.ts` |
| P9 | Chưa có script cấp màn hình hoặc dự án, như timer hay chạy khi tag đổi. | — |

## 2. Mục tiêu và nguyên tắc

Mục tiêu: dùng một chỗ để khai báo "khi nào thì làm gì", và xem được mọi script đang dùng ở đâu.

- **Một mô hình sự kiện.** Script chỉ là một loại hành động (`RUN_SCRIPT`), đứng cạnh Navigate, Popup và Write tag.
- **Thư viện tập trung, tham chiếu rõ ràng.** Widget tham chiếu `assetId` + tên hàm. Server biết mọi tham chiếu để cảnh báo khi sửa, xoá hoặc đổi tên.
- **Lỗi bị chặn lúc lưu hoặc lúc publish**, không để lộ ra ở runtime.
- **An toàn giữ nguyên.** Script vẫn chạy trong iframe sandbox origin `null`. Mọi quyền ghi đều đi qua server.
- **Tương thích ngược.** Màn hình và release cũ chạy y như trước. Dữ liệu cũ được chuyển tự động, không bắt người dùng làm lại.

## 3. Mô hình mới

Mỗi nguồn (widget, màn hình, dự án) có một danh sách **sự kiện → các hành động chạy theo thứ tự**. Chạy script là một trong các hành động đó.

### 3.1 Dữ liệu

Mở rộng bảng `widget_actions` hiện có, không tạo bảng mới:

- `event`: `CLICK` · `LOAD` · `VALUE_CHANGE` · `INPUT_CHANGE` · `TIMER` (sau này thêm `SCREEN_OPEN`, `SCREEN_CLOSE`, `RUNTIME_START`, `TAG_CHANGE`).
  - `VALUE_CHANGE`: giá trị binding (tag/biến) thay đổi.
  - `INPUT_CHANGE`: người dùng thao tác với input trong HTML của widget.
- `action`: `NAVIGATE_SCREEN` · `OPEN_POPUP` · `CLOSE_POPUP` · `WRITE_TAG` · `RUN_SCRIPT`.
- Cột mới `sort_order int`: thứ tự các hành động trong cùng một sự kiện.
- `config` của `RUN_SCRIPT`: `{ assetId, function, args?: Record<string, unknown> }`.
- `config` của `VALUE_CHANGE`: `{ tagIds?: string[], debounceMs?: number }`. Bỏ trống `tagIds` thì theo dõi mọi binding.
- `config` của `TIMER`: `{ intervalMs ≥ 1000 }`.

### 3.2 Phạm vi

| Cấp | Sự kiện | Chạy ở đâu | Ví dụ |
| --- | --- | --- | --- |
| Widget | CLICK, LOAD, VALUE_CHANGE, INPUT_CHANGE | sandbox của màn hình | nút gọi API rồi `setVar` |
| Màn hình | SCREEN_OPEN, SCREEN_CLOSE, TIMER | sandbox của màn hình | refresh dữ liệu mỗi 30 giây |
| Dự án | RUNTIME_START, TAG_CHANGE | sandbox của phiên runtime (client) | đồng bộ biến khi tag đổi |

Script chạy phía server (khi không có ai mở runtime) nằm ngoài phạm vi kế hoạch này.

### 3.3 API `ctx` mục tiêu

```ts
interface ScadaContext {
  event: { type: string; targetId?: string; value?: unknown; tagId?: string }
  args: Record<string, unknown>      // từ config RUN_SCRIPT
  values: Record<string, unknown>    // binding của widget gọi
  widget?: { id: string; name: string }
  screen: { id: string; name: string }
  readTag(tagId: string): unknown
  writeTag(tagId: string, value: unknown): Promise<void>
  getVar(name: string): Promise<unknown>
  setVar(name: string, value: unknown): Promise<void>
  navigate(screenId: string): void
  openPopup(popupId: string): void
  closePopup(): void
  setText(text: string): void
  log(...args: unknown[]): void       // đẩy vào console của designer/preview
}
```

## 4. Đợt S1: Gộp mô hình sự kiện (khoảng 5 ngày)

Kết quả: script được cấu hình trong panel Hành động giống như Navigate hay Write tag, và mỗi sự kiện chạy được nhiều hành động.

### S1-01 Schema và DTO · S

- Migration `database/migrations/0xx_widget_actions_sort_order.sql`: thêm cột `sort_order int not null default 0` và index `(widget_id, event, sort_order)`.
- Prisma `WidgetAction.sortOrder`. DTO kiểm tra `event`/`action` theo enum ở mục 3.1.
- Validate `RUN_SCRIPT`: `assetId` thuộc cùng dự án, `kind = SCRIPT`, và `function` có trong danh sách export (dùng chung parser của S2-01).

**Nghiệm thu:** test e2e tạo `RUN_SCRIPT` với asset của dự án khác → 400. Tạo với tên hàm không tồn tại → 400.

### S1-02 Chuyển dữ liệu cũ · M

- Script migration phía server, chạy một lần và chạy lại được: mỗi widget có `config.scriptAssetId` sinh `WidgetAction` theo quy tắc:
  - `onClick` → `CLICK`; `onLoad` → `LOAD`.
  - `onChange` → `VALUE_CHANGE`. Nếu widget có HTML inline thì sinh thêm `INPUT_CHANGE` cùng script, để giữ đúng hành vi cũ (cũ chạy cả hai trường hợp).
  - Sau đó xoá 3 khoá `script*` khỏi config.
- `legacy-converter.ts` và luồng import dự án cũng chuyển theo cách này.
- Có chế độ dry-run in ra danh sách thay đổi trước khi ghi.
- Release đã publish **không** bị sửa. Runtime vẫn đọc được 3 khoá cũ trong snapshot cũ.

**Nghiệm thu:** fixture có 3 widget (onClick, onLoad, onChange) sau khi chuyển cho ra 3 action đúng event, và config không còn khoá `script*`. Chạy lại lần hai thì không sinh thêm.

### S1-03 Panel Hành động · M

- `WidgetActionsPanel.tsx`: nhóm theo sự kiện, kéo thả để đổi thứ tự, thêm loại "Chạy script".
- Form `RUN_SCRIPT` gồm: chọn file, chọn hàm (dropdown lấy từ export, không nhập tay), tham số dạng key/value, nút "Mở code".
- Gỡ phần Script khỏi `WidgetCodePanel`. Panel này chỉ còn HTML inline.

**Nghiệm thu:** test component: thêm 2 action vào CLICK (Write tag rồi Run script), đổi thứ tự, lưu thì `sortOrder` đúng.

### S1-04 Chạy chuỗi hành động ở runtime · M

- `runWidgetEvent(event, actions)` chạy tuần tự theo `sortOrder`. Nếu một action lỗi thì dừng chuỗi và báo lỗi. WRITE_TAG có `confirm` bị huỷ cũng dừng chuỗi.
- `RUN_SCRIPT` gọi qua sandbox hiện tại (đến S3 mới đổi sang sandbox theo màn hình).

**Nghiệm thu:** test: CLICK có [WRITE_TAG, NAVIGATE] thì ghi xong mới chuyển màn hình. Ghi lỗi thì không chuyển.

## 5. Đợt S2: Quản lý thư viện script (khoảng 4 ngày)

Kết quả: mở tab Code là biết ngay mỗi file có những hàm nào, đang được dùng ở đâu, và có lỗi hay không. Thay đổi phá vỡ tham chiếu bị chặn ngay khi lưu.

### S2-01 Parser export dùng chung · M

- `designer-server/src/hmi-core/script-exports.ts` dùng parser JS thật (`acorn`, chế độ module), không dùng regex. Trả về `{ functions: {name, params, async}[], imports: string[], syntaxError? }`.
- Nhận đủ các dạng `export function`, `export async function`, `export const f = () =>`, `export { a as b }`.
- Web dùng cùng logic (copy sang `project-code/utils/script-exports.ts` kèm test dùng chung fixture).

**Nghiệm thu:** test fixture có đủ 4 dạng export và 1 file lỗi cú pháp.

### S2-02 Validate khi lưu · S

- `PATCH /projects/:id/code/:assetId`: lỗi cú pháp → 422 kèm dòng/cột.
- File mới thiếu một hàm đang được action tham chiếu → 409 `SCRIPT_FUNCTION_IN_USE` kèm danh sách widget/màn hình. Thêm `force: true` thì vẫn lưu được.
- Xoá file đang dùng → 409, trừ khi có `force`.
- `CodeEditorDialog` hiển thị các lỗi này bằng marker Monaco và hộp thoại xác nhận liệt kê chỗ bị ảnh hưởng.

**Nghiệm thu:** e2e: đổi tên `main` thành `run` khi có action đang dùng `main` → 409. Gửi lại với `force` → 200, và action đó hiện cảnh báo "hàm không tồn tại".

### S2-03 Tab Code mới · M

- Chỉ còn mục Scripts. HTML cũ còn được link nằm trong nhóm thu gọn "HTML (cũ)" kèm nút "Chuyển vào widget".
- Mỗi file hiển thị: danh sách hàm export, badge số chỗ đang dùng, badge "Không dùng", badge lỗi cú pháp.
- Bấm vào một chỗ dùng thì mở màn hình đó và chọn widget đó.
- Thêm thư mục ảo bằng dấu `/` trong tên (`pumps/start.js`), hiển thị dạng cây. Không cần migration.
- `usages` trên server tính từ `widget_actions` (RUN_SCRIPT) và các khoá cũ.

**Nghiệm thu:** test `ProjectCodeTab`: file có 2 chỗ dùng hiện badge "2", file không dùng hiện "Không dùng".

### S2-04 Import giữa các script · M

- Cho phép `import { fmt } from './utils.js'` với file cùng dự án (đường dẫn theo tên file).
- Khi bundle cho sandbox, mỗi file thành một blob URL, dùng import map để ánh xạ tên sang URL.
- Import vòng hoặc import file không tồn tại → lỗi khi lưu. Import URL ngoài vẫn được phép theo CSP hiện tại.
- Snapshot release giữ đủ các file được import, kể cả file không được action nào gọi trực tiếp.

**Nghiệm thu:** test sandbox: `a.js` import `b.js`, gọi hàm của `a` ra đúng kết quả. Import vòng → 422.

## 6. Đợt S3: Runtime sandbox theo màn hình (khoảng 5 ngày)

Kết quả: mỗi màn hình dùng một iframe chạy script thay vì mỗi widget một iframe. Sự kiện được xếp hàng thay vì bị bỏ, và `ctx` có đủ API ở mục 3.3.

### S3-01 `ScriptHost` theo màn hình · L

- Component mới `project-code/components/ScriptHost.tsx`, đặt ở `RuntimeWidgetCanvas` và `PreviewPage`. Gồm một iframe ẩn, `sandbox="allow-scripts"`, giữ CSP cũ.
- Chỉ load các file mà action của màn hình đang tham chiếu, cộng các file chúng import. Mỗi file được import đúng 1 lần.
- Giao thức `postMessage` có `callId`: `run {callId, assetId, fn, ctxData}` → `result {callId, error?}`, cùng các lệnh ngược chiều `writeTag`/`setVar`/`navigate`/`log`.
- Hook `useScriptHost()` cho `runWidgetEvent` gọi.

**Nghiệm thu:** màn hình có 20 widget cùng dùng một script chỉ tạo 1 iframe script (test đếm iframe). Module chỉ được import 1 lần.

### S3-02 Tách HTML widget khỏi script · M

- `LinkedCodeWidget` chỉ render HTML inline. Giữ `data-value` và gửi click/change lên `runWidgetEvent`.
- Widget không có HTML thì không còn iframe ẩn.
- `ctx.setText` gửi về host, host cập nhật text của widget.

**Nghiệm thu:** widget TEXT có RUN_SCRIPT đổi được text bằng `setText` mà trong DOM không có iframe của widget đó.

### S3-03 Hàng đợi và giới hạn · S

- Mỗi (widget, event) có một hàng đợi: tối đa 1 lần đang chạy và 1 lần chờ. Sự kiện mới thay thế lần đang chờ.
- `VALUE_CHANGE` mặc định `debounceMs = 250`, chỉ chạy khi tag trong `tagIds` thay đổi.
- Timeout mỗi lần chạy 10 giây thì báo lỗi. Treo quá 30 giây thì tạo lại iframe.

**Nghiệm thu:** click 5 lần liên tiếp vào script mất 1 giây → script chạy đúng 2 lần.

### S3-04 Bổ sung `ctx` · M

- `readTag` đọc từ snapshot tag của trang. `writeTag` đi qua `tag-write.service` hiện có, kiểm tra quyền role và release như WRITE_TAG.
- `getVar` (đã nằm trong mục "chưa làm" của plan biến nội bộ): endpoint đọc theo tên.
- `openPopup`/`closePopup` dùng lại xử lý của action. `log` đẩy vào console của S4.

**Nghiệm thu:** e2e runtime: viewer không có quyền ghi gọi `writeTag` → Promise reject với lỗi 403.

## 7. Đợt S4: Trải nghiệm viết code (khoảng 4 ngày)

Kết quả: viết và chạy thử script ngay trong designer, có gợi ý kiểu và có console, không phải publish rồi mở runtime mới biết có lỗi.

### S4-01 Typings cho `ctx` · S

- `monaco-setup.ts` nạp `scada-context.d.ts` (đúng interface ở mục 3.3) qua `addExtraLib`.
- Template file mới dùng `@param {ScadaContext} ctx` và có ví dụ `writeTag`/`setVar`.
- Bật `checkJs` để gạch đỏ lỗi kiểu cơ bản.

**Nghiệm thu:** gõ `ctx.` trong editor thì gợi ý đủ các thành viên (kiểm tra thủ công, chụp ảnh vào report).

### S4-02 Chạy thử trong editor · M

- `CodeEditorDialog` có thanh "Chạy thử": chọn hàm, sự kiện giả lập, JSON cho `values`/`args`.
- Chạy trong một `ScriptHost` riêng ở **chế độ mock**: `writeTag`/`setVar`/`navigate` không ghi gì, chỉ ghi lại lệnh vào console (ví dụ `writeTag("P101.Start", true)`).
- `fetch` vẫn chạy thật, theo CSP.

**Nghiệm thu:** test: chạy thử hàm gọi `writeTag` thì console có dòng ghi lại lệnh, và API ghi tag không bị gọi.

### S4-03 Panel console · S

- Panel dưới editor (và ở Preview) hiển thị `ctx.log`, lỗi, thời gian chạy, và widget/sự kiện gây ra.
- Giữ 200 dòng gần nhất, có nút xoá và lọc theo file.
- Ở runtime thì không hiển thị console. Lỗi vẫn hiện dưới dạng toast ngắn như hiện tại.

### S4-04 Preview chạy script · S

- Preview (`?demo=1` hoặc có dữ liệu thật) chạy RUN_SCRIPT qua `ScriptHost`, giống runtime.
- Canvas thiết kế vẫn **không** chạy script.

**Nghiệm thu:** bấm nút có RUN_SCRIPT trong Preview thì script chạy và log hiện trong console.

## 8. Đợt S5: Script cấp màn hình và dự án (khoảng 5 ngày)

Kết quả: tạo được timer và xử lý khi mở màn hình hay khi tag đổi, không cần gắn vào một widget "giả".

### S5-01 Bảng `event_handlers` · M

- `widget_actions` cần `widget_id`, nên dùng bảng mới `event_handlers`: `{ id, project_id, screen_id?, event, action, target, config, sort_order }`. `screen_id` null nghĩa là cấp dự án.
- API `GET/POST/PATCH/DELETE /projects/:id/event-handlers`. Snapshot release bao gồm bảng này.
- `usages` của S2 đếm thêm tham chiếu từ bảng này.

### S5-02 UI · M

- Cấp màn hình: tab "Sự kiện" trong inspector khi không chọn widget nào. Dùng lại component của panel Hành động ở S1-03.
- Cấp dự án: mục "Sự kiện dự án" trong cài đặt dự án.

### S5-03 Runtime · M

- `SCREEN_OPEN`/`SCREEN_CLOSE`/`TIMER` chạy trong `ScriptHost` của màn hình. Timer dừng khi đóng màn hình hoặc khi tab bị ẩn (`visibilitychange`).
- `RUNTIME_START`/`TAG_CHANGE` chạy trong `ScriptHost` cấp ứng dụng, sống suốt phiên runtime.
- Cảnh báo rõ trong UI: script cấp dự án chạy trên **mỗi** client đang mở runtime. Nếu có 3 màn hình đang mở thì `TAG_CHANGE` chạy 3 lần.

**Nghiệm thu:** TIMER 1000 ms trên màn hình A chạy khoảng 5 lần trong 5 giây. Chuyển sang màn hình B thì dừng.

## 9. Lộ trình, rủi ro và quyết định

Thứ tự (mũi tên = phụ thuộc):

```text
S2-01 ─▶ S1 (5 ngày) ─┐
S2 còn lại (4 ngày) ──┴─▶ S3 (5 ngày) ─┬─▶ S4 (4 ngày)
                                       └─▶ S5 (5 ngày)
```

Tổng khoảng 23 ngày công; chạy song song còn khoảng 15 ngày. Mỗi đợt kết thúc bằng validate, test, build và một file `report-sN.md` theo luồng trong `AGENTS.md`.

### Rủi ro

| Rủi ro | Ảnh hưởng | Cách giảm |
| --- | --- | --- |
| Migration S1-02 làm hỏng widget có config lạ | Script ngừng chạy sau khi cập nhật | Chạy dry-run in ra danh sách thay đổi. Runtime vẫn đọc khoá cũ làm fallback trong 1 phiên bản. |
| Sandbox chung: script này làm hỏng state của script khác | Lỗi khó truy vết | Mỗi lần chạy nhận `ctx` mới. Không chia sẻ biến toàn cục giữa các file ngoài `import`. |
| Script treo làm kẹt mọi widget của màn hình | Runtime đứng | Timeout 10 giây và tạo lại iframe sau 30 giây (S3-03). |
| `TAG_CHANGE` cấp dự án chạy trên mọi client | Ghi trùng lặp | Cảnh báo trong UI. Ghi idempotent là việc của script. Script chạy phía server để sau. |
| Import giữa file làm snapshot release lớn hơn | Release nặng hơn | Chỉ đóng gói file được tham chiếu và các file chúng import. |

### Quyết định đã chốt

| Câu hỏi | Quyết định | Lý do |
| --- | --- | --- |
| `onChange` cũ chuyển thành gì? | Tách thành `VALUE_CHANGE` (binding đổi) và `INPUT_CHANGE` (người dùng nhập). Migration sinh cả hai khi widget có HTML (S1-02). | Hai ý nghĩa khác nhau. Gộp chung là lý do script chạy quá nhiều lần (P7). |
| Có làm script chạy phía server? | Không nằm trong kế hoạch này. Ghi lại là hướng mở rộng sau S5. | Cần sandbox phía server (isolate, giới hạn tài nguyên, lịch chạy). Đó là một dự án riêng. |
| Lưu làm mất hàm đang dùng thì sao? | Trả 409 và liệt kê chỗ bị ảnh hưởng. Người dùng xác nhận thì gửi lại với `force` (S2-02). | Chặn hẳn sẽ khóa việc đổi tên hàm. Cho lưu âm thầm là lỗi hiện tại. |
| Thư mục thật hay thư mục ảo? | Thư mục ảo bằng `/` trong tên file (S2-03). | Không cần migration. Đường dẫn dùng luôn cho `import` (S2-04). |
| Thứ tự làm? | S2-01 → S1 → phần còn lại của S2 → S3 → S4 và S5 song song. | S1-01 cần parser. S3 cần `RUN_SCRIPT` và `import`. |

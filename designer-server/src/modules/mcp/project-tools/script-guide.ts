/**
 * Concise reference for AI writing FineDesign project scripts and HTML assets.
 * Derived directly from:
 * - designer-web/src/features/project-code/script-host/*.ts
 * - designer-web/src/features/project-code/utils/script-host-document.utils.ts
 * - designer-web/src/features/project-code/utils/sandbox-document.utils.ts
 * - designer-server/src/modules/startup-scripts/startup-script.sandbox.ts
 * - docs/rest-api-client.md
 */
export const SCRIPT_GUIDE = `# Hướng dẫn viết Script & HTML Asset trong FineDesign

## 1. Cấu trúc module (kind: 'SCRIPT')
- Mỗi script là một **ES Module** hợp lệ (server kiểm tra cú pháp bằng Acorn trước khi lưu).
- Export hàm để action \`RUN_SCRIPT\` hoặc startup script gọi:
  \`\`\`js
  export async function onStartPump(ctx) { ... }
  export const onStop = (ctx) => { ... };
  \`\`\`
- **Import script khác cùng dự án**: dùng đường dẫn tương đối theo tên/thư mục ảo của script (\`./valve.js\`, \`../utils/fmt.js\`) hoặc từ gốc (\`/utils/fmt.js\`); có thể bỏ đuôi \`.js\`.
  - Không được tạo vòng lặp import (\`a.js -> b.js -> a.js\`).
  - Không dùng bare specifier (\`import x from 'lodash'\`). URL ngoài (\`https:\`, \`http:\`, \`data:\`) chỉ chạy được trên trình duyệt, **không** dùng được ở startup script trên server.
- **Khóa lạc quan (\`revision\`)**: luôn đọc bằng \`read_script\` trước khi sửa bằng \`write_script\` / \`edit_script\`.

## 2. Hàm chạy ở đâu?
1. **Trình duyệt (Runtime / Preview / Test run)** — chạy trong iframe sandbox ẩn (\`sandbox="allow-scripts"\`, không truy cập DOM trang chính, timeout mặc định 10 giây, reset sau 30 giây nếu treo):
   - Action \`RUN_SCRIPT\` của **widget** (sự kiện: \`CLICK\`, \`LOAD\`, \`VALUE_CHANGE\`, \`INPUT_CHANGE\`, \`TIMER\`, \`PART_CLICK\`, \`PRESS\`, \`RELEASE\`, \`WHILE_PRESSED\`, \`KEY\`).
   - Action \`RUN_SCRIPT\` của **màn hình** (sự kiện: \`SCREEN_OPEN\`, \`SCREEN_CLOSE\`, \`TIMER\`, \`CONNECTION_LOST\`, \`CONNECTION_RESTORED\`, \`ALARM_RAISED\`, \`ALARM_CLEARED\`).
   - Cấu hình action \`RUN_SCRIPT\`: \`{ assetId, function, args?, readTagIds?, writeTagIds? }\`.
   - **Quyền tag**: \`ctx.readTag(tagId)\` chỉ thấy các tag khai báo trong \`readTagIds\` (hoặc \`writeTagIds\`). Ở chế độ live, \`ctx.writeTag(tagId, value)\` **chỉ ghi được** các tag khai báo trong \`writeTagIds\` (và tag phải có quyền \`WRITE\` / \`READ_WRITE\`).
2. **Server (QuickJS WebAssembly sandbox)** — **Startup script** (\`set_startup_script\`):
   - Chạy 1 lần trên server khi dự án khởi động (\`RUNNING\`), hoặc chạy lại bằng \`run_startup_script\`.
   - Không có DOM, không có widget/màn hình, không có mạng/URL ngoài.
   - Giới hạn mặc định: tổng thời gian 60s, mỗi lát CPU đồng bộ 1s, RAM 64MB, stack 512KB, tối đa 10.000 lời gọi \`ctx\`.

## 3. API \`ctx\` trên trình duyệt (widget & sự kiện màn hình)
### Thông tin ngữ cảnh (chỉ đọc)
- \`ctx.event\`: \`{ type, targetId?, value?, checked?, tagId? }\`
- \`ctx.args\`: object JSON truyền từ \`config.args\` của action
- \`ctx.values\`: object các giá trị binding hiện tại của widget gọi script
- \`ctx.screen\`: \`{ id, name }\` của màn hình hiện tại
- \`ctx.widget.id\`, \`ctx.widget.name\`: id và tên của widget gọi script (chỉ có khi chạy từ widget)

### Tag & biến nội bộ dự án
- \`ctx.readTag(tagId)\`: **đồng bộ**, trả giá trị snapshot/live hiện tại của tag (phải khai báo trong \`readTagIds\`/\`writeTagIds\`).
- \`await ctx.writeTag(tagId, value)\`: ghi giá trị JSON vào tag (chỉ tag trong \`writeTagIds\`).
- \`await ctx.getVar(name)\`: đọc biến nội bộ của dự án theo tên.
- \`await ctx.setVar(name, value)\`: ghi biến nội bộ của dự án theo tên (giá trị JSON).

### Điều khiển widget trên màn hình
- \`ctx.widget(target?)\` — \`target\` là **id hoặc tên** widget (bỏ trống = widget đang gọi), trả về:
  - \`.set(props)\`: ghi đè thuộc tính hiển thị/config/geometry (\`text\`, \`visible\`, \`disabled\`, \`value\`, \`x\`, \`y\`, \`width\`, \`height\`, màu sắc…; tối đa 50 key; bị chặn: \`html*\`, \`script*\`, \`bindings\`, \`actions\`, \`tagMap\`). Ghi đè tồn tại đến khi gọi \`.reset()\` hoặc đóng màn hình.
  - \`.show()\` / \`.hide()\` (\`visible: true / false\`)
  - \`.enable()\` / \`.disable()\` (\`disabled: false / true\`)
  - \`.setText(text)\` (tối đa 10.000 ký tự)
  - \`.reset()\` (xóa toàn bộ ghi đè của script trên widget đó)
  - \`await .value()\` (đọc giá trị hiện tại của widget nhập liệu, gồm cả chuỗi đang gõ)
- \`ctx.setText(text)\`: đặt nhanh text của chính widget đang gọi.

### Điều hướng, Popup, REST API, HTTP, Đăng nhập
- \`ctx.navigate(screenId)\`: chuyển sang màn hình khác.
- \`ctx.openPopup(popupId)\` / \`ctx.closePopup()\`: mở/đóng popup.
- \`await ctx.api(name, vars?)\`: gọi hàm REST API (datasource \`HTTP_API\` đã lưu theo \`name\`).
  - \`vars\` thay biến \`{{ten}}\` trong URL (tự encodeURIComponent), header và body.
  - Tự gắn Bearer token từ biến nội bộ / tự login-refresh khi 401 / tự lưu response theo \`saveToVariables\` nếu hàm có cấu hình.
  - Trả JSON đã parse (hoặc string/null). Nếu HTTP không phải 2xx hoặc lỗi mạng → Promise reject.
- \`await ctx.fetch(url, options?)\`: gọi HTTP ad-hoc qua proxy backend (\`options: { method?, headers?, body? }\`). Trả \`{ ok, status, statusText, headers, text(), json() }\`.
- \`await ctx.login(username, password)\`: đăng nhập tài khoản runtime (chỉ hoạt động ở runtime/preview; trả \`{ username, displayName, role } | null\`).

### Phiên lắng nghe dài hạn (Session)
Khi hàm đăng ký bất kỳ callback nào dưới đây, session được giữ mở đến khi hủy hết hoặc đóng màn hình/gỡ widget (và \`ctx.readTag\` tiếp tục nhận giá trị live mới):
- \`const off = ctx.onTagChange(tagIdOrIds, (value, { tag, previous }) => { ... })\` — tag phải nằm trong \`readTagIds\`.
- \`const stop = ctx.every(ms, () => { ... })\` — lặp định kỳ (tối thiểu 100ms).
- \`const cancel = ctx.after(ms, () => { ... })\` — chạy trễ một lần.
- \`ctx.onClose(() => { ... })\` — chạy dọn dẹp khi màn hình đóng hoặc widget bị gỡ.

### Log
- \`ctx.log(...args)\` và \`console.log/info/warn/error(...)\` (mỗi đối số cắt tối đa 2.000 ký tự).

## 4. API \`ctx\` trên Server (Startup script)
- \`ctx.event\`: \`{ type: 'PROJECT_START' }\`
- \`ctx.project\`: \`{ id, name }\`
- \`await ctx.readTag(tagId)\`: **bất đồng bộ** (\`Promise\`), nhận tag UUID của dự án.
- \`await ctx.writeTag(tagId, value)\`: ghi tag UUID của dự án.
- \`await ctx.getVar(name)\` / \`await ctx.setVar(name, value)\`: đọc/ghi biến nội bộ theo tên.
- \`ctx.log(...args)\` và \`console.log/info/warn/error(...)\` (lưu tối đa 200 dòng log của lần chạy gần nhất).

## 5. Đa ngôn ngữ / Từ điển (\`{t.key}\`)
- Mọi chuỗi truyền vào \`ctx.setText(...)\`, \`ctx.widget(...).setText(...)\` hoặc \`ctx.widget(...).set({ text: '...' })\` đều tự động thay token \`{t.key}\` bằng bản dịch tương ứng trong bảng Ngôn ngữ (glossary) của dự án theo ngôn ngữ runtime đang chọn (fallback ngôn ngữ mặc định).
- Ví dụ: \`ctx.widget('lblStatus').setText('{t.pump_running}')\`.

## 6. HTML Asset (kind: 'HTML')
- \`[data-value="key"]\` tự hiển thị giá trị binding; \`[data-tag="TagName"]\` tự hiển thị tag khai báo trong \`htmlTagRefs\`.
- \`window.fine\`: \`locale\`, \`onLocale(cb)\`, \`readTag(name)\`, \`subscribe(names, cb)\`, \`writeTag(name, value)\`, \`api(name, vars?)\`, \`fetch(url, options?)\`.

## 7. Ví dụ nhanh
\`\`\`js
// Script màn hình (gắn vào SCREEN_OPEN với readTagIds: [TEMP_TAG_ID])
export async function initDashboard(ctx) {
  const threshold = Number(await ctx.getVar('temp_limit')) || 80;
  const update = (temp) => {
    const hot = Number(temp) > threshold;
    ctx.widget('lblAlert').setText(hot ? '{t.over_temp}' : '{t.normal}');
    ctx.widget('btnCooler').set({ visible: hot });
  };
  update(ctx.readTag(ctx.args.tempTagId));
  const off = ctx.onTagChange(ctx.args.tempTagId, (val) => update(val));
  ctx.onClose(() => off());
}

// Startup script (chạy trên server)
export async function onProjectStart(ctx) {
  const count = Number(await ctx.getVar('boot_count')) || 0;
  await ctx.setVar('boot_count', count + 1);
  ctx.log('Project started:', ctx.project.name, 'boot #', count + 1);
}
\`\`\`
`;

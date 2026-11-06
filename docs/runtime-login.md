# Runtime login (kiểm tra tài khoản trong runtime.db)

Màn Login của một dự án kiểm tra tài khoản trong `runtime.db` của chính dự án đó rồi chuyển màn.
Đây **không** phải phân quyền: runtime vẫn mở công khai, không có phiên, không chặn màn/tag
(xem quyết định "runtime không có auth"). Chỉ là một hàm kiểm tra mật khẩu cho script.

## Bảng tài khoản (quy ước, do người dùng tự tạo)

```sql
CREATE TABLE users (
  username      TEXT PRIMARY KEY,
  password_hash TEXT NOT NULL,          -- tạo bằng hash_password('...')
  display_name  TEXT,
  role          TEXT,
  active        INTEGER NOT NULL DEFAULT 1   -- 0 = khóa
);
INSERT INTO users (username, password_hash, display_name, role)
VALUES ('admin', hash_password('đổi-mật-khẩu-này'), 'System Administrator', 'SUPER_ADMIN');
```

- Tên bảng cố định `users`. Cột bắt buộc `username`, `password_hash`; `display_name`, `role`, `active` tùy chọn.
- So khớp `username` phân biệt hoa thường, sau khi trim.
- Định dạng hash: `scrypt$<saltHex>$<hashHex>` — `crypto.scrypt(password, salt 16 byte, 64)`,
  tham số mặc định của Node (N=16384, r=8, p=1). So sánh bằng `timingSafeEqual`.
- `hash_password(text)` là hàm SQL đăng ký trên connection của Runtime SQL tool
  (`DatabaseSync.prototype.function`, Node ≥ 22.13). Thiếu API đó thì hàm không có và câu lỗi bình thường.
  Cột `…_hash` đã được Query Tool che thành `"••••"`.

## API — `POST /runtime/:projectId/login` (công khai, như các endpoint `runtime/:projectId`)

Body:
```ts
interface RuntimeLoginRequestDto {
  username: string   // 1..100 ký tự
  password: string   // 1..200 ký tự
}
```
Response 200:
```ts
type RuntimeLoginResponseDto =
  | { ok: true; user: { username: string; displayName: string | null; role: string | null } }
  | { ok: false }
```
- `ok: false` cho mọi trường hợp sai: không có database, không có bảng `users`, thiếu cột, sai user,
  sai mật khẩu, `active = 0`, hash sai định dạng. Không tiết lộ lý do (chỉ log server ở mức debug).
- Khi không tìm thấy user vẫn chạy scrypt với hash giả để thời gian trả lời như nhau.
- Chỉ áp dụng cho dự án có release đang hoạt động (cùng điều kiện như `publication`).
- Giới hạn tốc độ: 10 lần / phút / IP / dự án (`@Throttle`) → 429.
- Đọc `runtime.db` chỉ đọc (`readOnly`), không tạo file nếu chưa có.
- Ghi audit `RUNTIME_LOGIN` (thành công/thất bại, username), không bao giờ ghi mật khẩu.

### API Preview Designer: `POST /projects/:projectId/runtime-data/login`

- Dành cho Preview của Designer: cho phép chạy trên dự án đang thiết kế chưa publish (không yêu cầu release đang hoạt động).
- Xác thực Designer JWT với quyền xem dự án (`@ProjectAccess(ProjectPermission.VIEW, 'project')`).
- Dùng chung `RuntimeLoginService` và cùng giới hạn tốc độ 10 lần / phút.

## Script

```js
const user = await ctx.login(username, password)   // { username, displayName, role } | null
```
Có ở cả runtime và Preview. Ở canvas Designer (mô phỏng) trả `null` kèm log console "chỉ chạy ở runtime/preview".

## INPUT kiểu mật khẩu

Widget `INPUT` có `config.inputType: 'text' | 'password' | 'number' | …` — `'password'` render
`<input type="password">`; inspector có lựa chọn này (shadcn Select); catalog widget-config của agent và mapping
web-import nhận `password`.

## Ví dụ màn Login

### 1. Vì sao KHÔNG dùng biến nội bộ cho mật khẩu và phiên người dùng

- **Bảo mật và cô lập client:** Biến nội bộ (`InternalVariableValue`) lưu trên server trong bảng `internal_variable_values` và **dùng chung cho mọi client runtime**.
- Nếu lưu mật khẩu qua biến nội bộ, bất kỳ client nào kết nối tới runtime công khai cũng có thể đọc được bằng `ctx.getVar('login_password')`.
- Hai người đăng nhập cùng lúc sẽ ghi đè biến của nhau gây lỗi race condition.
- Biến `current_user` nếu lưu qua biến nội bộ cũng bị chia sẻ chung toàn hệ thống (một người đăng nhập thì tất cả các client/máy trạm khác đều đổi sang tên người đó).
- **Giải pháp:** Sử dụng **giá trị cục bộ trên client** của màn hình (`ScreenLocalValuesStore`), hoàn toàn không gửi mật khẩu vào hệ thống tag/biến server.

### 2. Cách đọc và ghi giá trị INPUT cục bộ

- Ô nhập liệu `usernameInput` và `passwordInput` (với `inputType: 'password'`) **không cần binding** tới bất kỳ tag hay biến nội bộ nào.
- Ở Runtime và Preview, `INPUT` không có binding vẫn cho phép gõ bình thường và lưu giá trị vào state cục bộ của màn hình hiện tại (theo `widget.id`, mất khi chuyển màn hình). Trên canvas Designer giữ nguyên chế độ read-only.
- Script đọc giá trị thông qua `await ctx.widget('usernameInput').value()` và `await ctx.widget('passwordInput').value()`. Hàm `.value()` đọc cả draft đang gõ dở (chưa blur commit) lẫn giá trị đã commit.
- Để xóa mật khẩu sau khi đăng nhập thành công: `ctx.widget('passwordInput').set({ value: '' })` đặt lại giá trị cục bộ và xóa draft.

### 3. Mẫu script nút Sign In

```js
export async function login(ctx) {
  const username = await ctx.widget('usernameInput').value();
  const password = await ctx.widget('passwordInput').value();
  const user = await ctx.login(username, password);
  if (user) {
    ctx.widget('errorText').hide();
    ctx.widget('passwordInput').set({ value: '' });
    ctx.navigate('Workshop 9');
  } else {
    ctx.widget('errorText').show();
  }
}
```

### 4. Thông báo lỗi

- Widget `TEXT` tên `errorText` (màu đỏ `#ef4444`, nội dung "Sai tài khoản hoặc mật khẩu") được đặt `visible: false` mặc định dưới form.
- Khi đăng nhập sai, script gọi `ctx.widget('errorText').show()` để hiển thị thông báo. Khi đăng nhập đúng, gọi `ctx.widget('errorText').hide()`.

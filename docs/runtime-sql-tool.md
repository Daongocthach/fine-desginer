# Runtime SQL tool (Designer → Runtime data)

Công cụ kiểu pgAdmin cho `runtime.db` (SQLite) của từng dự án: cây database, menu chuột phải, Query Tool viết SQL tự do.
Chỉ ADMIN dự án (giống `RuntimeDataController`). Không áp dụng cho runtime công khai.

## API (designer-server, controller `projects/:projectId/runtime-data`)

### `GET schema`
Cây cho sidebar và gợi ý tên trong editor. Không tạo database nếu chưa có (trả `tables: []`).

```ts
interface RuntimeSchemaDto {
  tables: Array<{
    name: string
    rowCount: number
    columns: Array<{
      name: string
      type: string            // khai báo gốc, có thể rỗng
      notNull: boolean
      primaryKey: boolean
      defaultValue: string | null
    }>
  }>
}
```

### `POST sql`
Body:
```ts
interface RuntimeSqlRequestDto {
  sql: string        // 1..100_000 ký tự, có thể nhiều câu cách nhau bởi `;`
  maxRows?: number   // 1..1000, mặc định 1000 (áp cho từng câu)
}
```

Response 200:
```ts
interface RuntimeSqlResponseDto {
  durationMs: number
  results: Array<{
    index: number              // thứ tự câu, từ 0
    startLine: number          // dòng bắt đầu của câu trong `sql`, từ 1
    statement: string          // câu SQL đã chạy (đã trim)
    columns: string[]          // [] với câu không trả dòng
    rows: unknown[][]          // tối đa maxRows; BLOB → chuỗi "<blob N bytes>"
    truncated: boolean         // còn dòng sau maxRows
    changes: number | null     // INSERT/UPDATE/DELETE; null với SELECT
    lastInsertRowid: number | null
    durationMs: number
  }>
}
```

Lỗi 400, code `RUNTIME_SQL_ERROR` (body lỗi chuẩn của server, thêm `details`):
```ts
{ statementIndex: number, startLine: number, message: string }
```
Lỗi 400, code `RUNTIME_SQL_FORBIDDEN` khi câu bị chặn (cùng `details`). Lỗi 408/400 code `RUNTIME_SQL_TIMEOUT` khi quá thời gian.

Quy tắc chạy:
- Cả batch chạy trong **một transaction** (`BEGIN IMMEDIATE … COMMIT`); câu nào lỗi thì `ROLLBACK` toàn bộ, không câu nào được giữ.
- Tách câu bằng tokenizer tự viết: xử lý chuỗi `'…'`, định danh `"…"`, `` `…` ``, `[…]`, comment `--` và `/* */`, và thân `CREATE TRIGGER … BEGIN … END;`. Câu rỗng/chỉ comment bị bỏ.
- **Bị chặn** (`RUNTIME_SQL_FORBIDDEN`, kiểm tra sau khi bỏ comment/chuỗi): `ATTACH`, `DETACH`, `VACUUM`, `BEGIN`/`COMMIT`/`END`/`ROLLBACK`/`SAVEPOINT`/`RELEASE` ở đầu câu, `PRAGMA` (trừ dạng đọc: `table_info`, `table_xinfo`, `table_list`, `index_list`, `index_info`, `foreign_key_list`), hàm `load_extension`, và mọi đối tượng tên `sqlite_*` khi ghi.
- Nếu `DatabaseSync.prototype.setAuthorizer` có sẵn (Node ≥ 24) thì dùng thêm làm lớp chặn thứ hai; **site chạy Node 22** nên lớp chặn bằng tokenizer là bắt buộc.
- Chạy trong **worker thread** với connection riêng (WAL, `busy_timeout=5000`), giới hạn 10 giây; quá giờ thì terminate worker → `RUNTIME_SQL_TIMEOUT`. `node:sqlite` đồng bộ, không được chặn event loop của server (tag live).
- Cột có tên khớp `SECRET_COLUMN` (`…_hash`) → giá trị khác null trả `"••••"`.
- Giới hạn kết quả: mỗi ô chuỗi cắt ở 10_000 ký tự; tổng response ~5 MB thì cắt bớt dòng và đặt `truncated`.
- Ghi audit log mỗi lần chạy (action `RUNTIME_SQL_EXECUTE`, SQL cắt 2000 ký tự, số câu, thành công/lỗi).
- Database chưa tồn tại: câu ghi tạo file như các endpoint ghi hiện có; câu chỉ đọc trên database chưa có trả kết quả rỗng/lỗi "no such table" bình thường.

Các endpoint cũ (`tables`, `tables/:table/columns`, `rows`, backups…) **giữ nguyên**.

## Giao diện (designer-web, `features/runtime`)

1. **Cây database** thay danh sách bảng trong `RuntimeDatabaseSection`: `runtime.db › Bảng (n) › <bảng> › <cột kiểu PK>`.
   - Bấm 1 lần: chọn + mở/đóng. **Không mở popup.**
   - Bấm đôi bảng: Query Tool với `SELECT * FROM "<bảng>" LIMIT 100;` và tự chạy.
2. **Menu chuột phải** (shadcn `context-menu`):
   - Bảng: Xem 100 dòng đầu · Xem tất cả dòng · Đếm số dòng · Tạo script ▸ SELECT / INSERT / UPDATE / DELETE / CREATE TABLE · Sửa dữ liệu (mở `RuntimeTableDialog` hiện có) · Thêm cột (script `ALTER TABLE … ADD COLUMN`) · Đổi tên bảng (script `ALTER TABLE … RENAME TO`) · Sao chép tên · Làm mới · Xóa toàn bộ dữ liệu · Xóa bảng.
   - Nút "Bảng"/database: Mở Query Tool · Tạo bảng (Query Tool với mẫu `CREATE TABLE`) · Làm mới · Tạo backup.
   - Cột: Sao chép tên · Script `ALTER TABLE … RENAME COLUMN`.
   - "Xóa bảng" / "Xóa toàn bộ dữ liệu": AlertDialog bắt gõ lại tên bảng.
3. **Query Tool**: dialog lớn gần toàn màn hình (giống `CodeEditorDialog`), Monaco ngôn ngữ `sql`, gợi ý tên bảng/cột từ `GET schema`.
   - Chạy: nút Run và `Ctrl/Cmd+Enter`; có vùng chọn thì chỉ chạy phần chọn.
   - Script có `DROP`, `DELETE`, `UPDATE`, `ALTER` → xác nhận trước khi chạy.
   - Kết quả: tab cho từng câu có dòng trả về (bảng dữ liệu, NULL hiển thị khác chuỗi rỗng, nhãn "đã cắt ở N dòng") + tab **Thông báo** (mỗi câu: số dòng ảnh hưởng, thời gian; lỗi kèm dòng bắt đầu của câu và tô đỏ dòng đó trong editor). Tải CSV kết quả đang xem.
   - Lịch sử 50 câu gần nhất theo dự án trong `localStorage` (bọc try/catch).
   - Chạy xong câu DDL/ghi → invalidate query schema và info.

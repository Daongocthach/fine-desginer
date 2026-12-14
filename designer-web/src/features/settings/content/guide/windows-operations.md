# Hướng dẫn vận hành FineDesign trên Windows

Dành cho người cài đặt và vận hành FineDesign trên máy Windows: cài mới, sử dụng hằng ngày, cập nhật, chuyển dữ liệu, sao lưu, khôi phục và xử lý sự cố.

---

## 1. Tổng quan

| Thành phần | Vị trí / giá trị |
|---|---|
| Chương trình | `C:\Program Files\FineDesign` |
| Dữ liệu (giữ nguyên khi nâng cấp, gỡ cài đặt) | `C:\ProgramData\FineDesign` |
| Cấu hình (cổng, mật khẩu database) | `C:\ProgramData\FineDesign\.env` |
| Sao lưu tự động | `C:\ProgramData\FineDesign\backups\` |
| Log | `C:\ProgramData\FineDesign\logs\` |
| Địa chỉ FineDesign | `http://localhost:18080` (máy khác trong LAN: `http://<IP-máy>:18080`) |
| Runtime các project đã Publish | cổng `9001–9050` |
| Bảng điều khiển AI (9Router) | `http://localhost:20128` |

FineDesign chạy bằng 4 Windows Service, tự khởi động cùng Windows:

| Service | Vai trò |
|---|---|
| `FineDesign-PG` | Database PostgreSQL |
| `FineDesign-AIRouter` | Cổng AI (9Router) |
| `FineDesign-Server` | Server API |
| `FineDesign-Web` | Giao diện web (Nginx, cổng 18080) |

**Gói phần mềm và khi nào dùng:**

| Gói | Dùng khi | Thời gian |
|---|---|---|
| `FineDesign-v<phiên bản>-win-x64.exe` | Cài lần đầu, hoặc nâng cấp lớn (thay đổi thư viện / Node / PostgreSQL / Nginx) | 2–5 phút |
| `FineDesign-CapNhat-<thời gian>.zip` → `CAP-NHAT.bat` | Cập nhật code server/web trên máy đã cài `.exe` | ~1 phút |
| `FineDesign-DuLieu-<thời gian>.zip` → `NHAP-DU-LIEU.bat` | Chuyển toàn bộ dữ liệu từ máy khác sang | vài phút |

> Gói dữ liệu chứa mật khẩu và khoá bí mật: chỉ chép qua USB / mạng nội bộ, không gửi công khai.

---

## 2. Cài đặt lần đầu

1. Chép file `FineDesign-v<phiên bản>-win-x64.exe` vào máy (hoặc tải từ `http://192.168.8.67/fine-design/`).
2. Bấm đúp file `.exe`, chọn **Yes** khi Windows hỏi quyền Administrator.
3. Màn hình **Tài khoản quản trị**: nhập tên đăng nhập (ít nhất 3 ký tự) và mật khẩu (10–72 ký tự). Ghi lại tài khoản này.
4. Bấm **Install**. Bước "Đang cấu hình dịch vụ, cơ sở dữ liệu…" mất 1–3 phút.
5. Xong, trình duyệt tự mở `http://localhost:18080`. Đăng nhập bằng tài khoản vừa tạo.

Bộ cài tự đăng ký 4 service, mở Firewall cổng `18080` và `9001–9050`, tạo shortcut **FineDesign** trên Desktop.

**Nếu báo "Cài đặt chưa hoàn tất"**: mở log `C:\ProgramData\FineDesign\logs\setup-<phiên bản>.log`, gửi cho bộ phận kỹ thuật. Có thể chạy lại bộ cài, dữ liệu không mất.

---

## 3. Sử dụng hằng ngày

- **Mở FineDesign**: bấm shortcut **FineDesign** trên Desktop, hoặc vào `http://localhost:18080`.
- **Truy cập từ máy khác**: `http://<IP-máy-cài>:18080`. Xem IP bằng lệnh `ipconfig` (dòng *IPv4 Address*).
- **Runtime project đã Publish**: mỗi project chạy ở một cổng trong khoảng `9001–9050`, xem link trong Designer.
- Không cần mở chương trình nào: FineDesign chạy nền và tự bật khi khởi động máy.

### Kiểm tra FineDesign có đang chạy

1. Mở `http://localhost:18080/api/health/ready` → thấy phản hồi (mã 200) là bình thường.
2. Hoặc nhấn `Win + R`, gõ `services.msc`, tìm 4 service `FineDesign-*`: cột **Status** phải là **Running**.

### Khởi động lại FineDesign

Mở **PowerShell (Run as Administrator)**:

```powershell
Restart-Service FineDesign-PG, FineDesign-AIRouter, FineDesign-Server, FineDesign-Web
```

Hoặc trong `services.msc`: chuột phải từng service → **Restart** (theo thứ tự PG → AIRouter → Server → Web). Khởi động lại máy cũng được.

---

## 4. Nâng cấp bằng file `.exe` (bản đầy đủ)

1. Không cần tắt FineDesign. Bấm đúp file `.exe` mới, chọn **Yes**.
2. Bộ cài tự làm:
   - Sao lưu database vào `backups\pre-upgrade-<thời gian>\` (kèm file `.env`).
   - Dừng toàn bộ FineDesign đang chạy.
   - Chép bản mới, chạy migration database, khởi động lại, kiểm tra health.
3. Màn hình tài khoản quản trị **không hiện** khi nâng cấp (tài khoản cũ giữ nguyên).
4. Xong, trình duyệt mở FineDesign. Kiểm tra phiên bản trong trang **Cài đặt**.

**Nếu báo "Không dừng được FineDesign đang chạy"**: khởi động lại máy rồi chạy lại bộ cài. Log: `logs\pre-upgrade.log`.

---

## 5. Cập nhật nhanh (`CAP-NHAT.bat`)

Điều kiện: máy đã cài FineDesign bằng file `.exe`. FineDesign tạm dừng khoảng 1 phút, nên chọn lúc không ai đang dùng.

1. Chép file `FineDesign-CapNhat-<thời gian>.zip` vào máy, **giải nén** (chuột phải → *Extract All*). Không chạy trực tiếp trong file zip.
2. Bấm đúp `CAP-NHAT.bat`, chọn **Yes** khi Windows hỏi quyền Administrator.
3. Đọc thông báo, nhấn phím bất kỳ để bắt đầu. Script lần lượt:
   1. Kiểm tra gói cập nhật có hợp với bản đang cài.
   2. Dừng FineDesign (database vẫn chạy).
   3. Sao lưu database và code cũ vào `backups\pre-update-<thời gian>\`.
   4. Chép code mới, chạy migration, khởi động lại, kiểm tra health.
4. Thấy dòng xanh **XONG! Da cap nhat FineDesign len ban …** là thành công; trình duyệt tự mở FineDesign.

Dữ liệu (database, uploads, storage, `.env`) giữ nguyên.

**Lỗi thường gặp:**

| Thông báo | Nguyên nhân / cách xử lý |
|---|---|
| `Chua cai FineDesign tai …` | Máy chưa cài bằng `.exe`. Cài file `.exe` trước (mục 2). |
| `Ban cap nhat nay dung thu vien (node_modules) khac…` | Bản mới đổi thư viện, gói nhanh không dùng được. Xin file `.exe` mới và nâng cấp theo mục 4. |
| `pg_dump (sao luu database) that bai` | Database có vấn đề, chưa có gì bị thay đổi. Gửi log cho kỹ thuật. |
| `Buoc migration/khoi dong that bai` | Code mới đã chép nhưng chưa chạy được. Gửi log, hoặc quay về bản cũ (mục 8.2). |

Mọi lỗi đều in đường dẫn log (`logs\update-<thời gian>.log`) và thư mục sao lưu.

---

## 6. Chuyển dữ liệu từ máy khác (`NHAP-DU-LIEU.bat`)

Dùng khi dựng máy mới từ dữ liệu của máy cũ / máy phát triển.

> **Toàn bộ dữ liệu hiện có trên máy này sẽ bị thay** bằng dữ liệu trong gói (có sao lưu trước).

1. Cài FineDesign bằng `.exe` trước (mục 2).
2. Giải nén `FineDesign-DuLieu-<thời gian>.zip`, bấm đúp `NHAP-DU-LIEU.bat`, chọn **Yes**.
3. Nhấn phím bất kỳ để bắt đầu. Dữ liệu cũ được sao lưu vào `backups\pre-import-<thời gian>\`.
4. Xong: đăng nhập bằng **tài khoản của máy nguồn** (database đã được thay).

Log: `logs\import-data-<thời gian>.log`.

---

## 7. Sao lưu thủ công

Các bước nâng cấp / cập nhật / nhập dữ liệu đều tự sao lưu. Muốn sao lưu chủ động (ví dụ hằng tuần):

1. Mở `C:\ProgramData\FineDesign\.env` bằng Notepad, ghi lại `PG_PORT`, `PG_USER`, `PG_DB`, `PG_PASSWORD`.
2. Mở **PowerShell (Run as Administrator)**, thay các giá trị `<…>`:

   ```powershell
   $env:PGPASSWORD = "<PG_PASSWORD>"
   $bk = "C:\ProgramData\FineDesign\backups\manual-$(Get-Date -Format yyyyMMdd-HHmmss)"
   New-Item -ItemType Directory -Force $bk | Out-Null
   & "C:\Program Files\FineDesign\runtime\postgres\bin\pg_dump.exe" -h 127.0.0.1 -p <PG_PORT> -U <PG_USER> -d <PG_DB> -F c -f "$bk\database.dump"
   Copy-Item C:\ProgramData\FineDesign\.env $bk
   ```

3. Chép thêm thư mục `uploads` và `storage` trong `C:\ProgramData\FineDesign` nếu muốn sao lưu cả file tải lên và các bản Publish.

Nên chép thư mục sao lưu ra ổ khác / USB. Thư mục `backups` không tự xoá bản cũ: thỉnh thoảng dọn bớt.

---

## 8. Khôi phục

### 8.1. Khôi phục database từ một bản sao lưu

Mọi bản sao lưu (`pre-upgrade-*`, `pre-update-*`, `pre-import-*`, `manual-*`) đều có file `database.dump`.

> Database hiện tại sẽ bị **xoá và thay** bằng bản sao lưu. Nếu chưa chắc, sao lưu bản hiện tại trước (mục 7).

PowerShell (Run as Administrator), thay `<…>` theo file `.env` và thư mục sao lưu:

```powershell
$pg = "C:\Program Files\FineDesign\runtime\postgres\bin"
$env:PGPASSWORD = "<PG_PASSWORD>"
Stop-Service FineDesign-Web, FineDesign-Server
& "$pg\dropdb.exe"     -h 127.0.0.1 -p <PG_PORT> -U <PG_USER> <PG_DB>
& "$pg\createdb.exe"   -h 127.0.0.1 -p <PG_PORT> -U <PG_USER> <PG_DB>
& "$pg\pg_restore.exe" -h 127.0.0.1 -p <PG_PORT> -U <PG_USER> -d <PG_DB> --no-owner --no-acl "<thư-mục-sao-lưu>\database.dump"
Start-Service FineDesign-Server, FineDesign-Web
```

### 8.2. Quay về bản code trước khi cập nhật nhanh

Thư mục `backups\pre-update-<thời gian>\code` chứa code cũ. Database cần khôi phục cùng lúc (mục 8.1, dùng `database.dump` của **cùng thư mục**), vì bản mới có thể đã chạy migration.

```powershell
$app = "C:\Program Files\FineDesign"
$bk  = "C:\ProgramData\FineDesign\backups\pre-update-<thời gian>"
Stop-Service FineDesign-Web, FineDesign-Server
Remove-Item "$app\server\dist", "$app\server\prisma", "$app\server\node_modules\.prisma", "$app\web\dist", "$app\web\dist-runtime" -Recurse -Force
robocopy "$bk\code" $app /E
# Khôi phục database theo mục 8.1 (không cần Stop/Start lại), rồi:
Start-Service FineDesign-Server, FineDesign-Web
```

Mở `http://localhost:18080/api/health/ready` để kiểm tra.

Quay về sau khi nâng cấp bằng `.exe`: cài lại file `.exe` của phiên bản cũ, rồi khôi phục database từ `backups\pre-upgrade-<thời gian>` (mục 8.1).

---

## 9. Xử lý sự cố

| Hiện tượng | Kiểm tra / xử lý |
|---|---|
| Không mở được `localhost:18080` | `services.msc` → các service `FineDesign-*` có Running không? Khởi động lại (mục 3). |
| Máy khác trong LAN không vào được | Thử `localhost:18080` ngay trên máy cài. Nếu được: kiểm tra Firewall có rule **FineDesign Web (18080)**, hai máy cùng mạng, đúng IP. |
| Runtime project không mở được | Firewall có rule **FineDesign Runtime (9001-9050)**? Project đã Publish chưa? |
| Service không lên sau khi khởi động máy | Xem log của service đó trong `logs\` (file tên `FineDesign-<tên>…log`). |
| Tính năng AI không trả lời | `services.msc` → `FineDesign-AIRouter` Running? Kiểm tra cấu hình tại `http://localhost:20128`. |
| Cài / cập nhật báo lỗi | Đọc đường dẫn log trong thông báo, gửi file log cho kỹ thuật. |
| Quên mật khẩu admin | Liên hệ kỹ thuật (cài lại không đổi được tài khoản đã tạo). |

**Các file log** (`C:\ProgramData\FineDesign\logs\`):

| File | Ghi lại |
|---|---|
| `setup-<phiên bản>.log` | Cấu hình service, migration, health check (khi cài / nâng cấp / cập nhật) |
| `pre-upgrade.log` | Sao lưu và dừng FineDesign trước khi nâng cấp `.exe` |
| `update-<thời gian>.log` | Cập nhật nhanh `CAP-NHAT.bat` |
| `import-data-<thời gian>.log` | Nhập dữ liệu `NHAP-DU-LIEU.bat` |
| `FineDesign-*.log` | Log chạy của từng service |

Khi báo lỗi cho kỹ thuật, gửi kèm: ảnh chụp thông báo lỗi, file log liên quan, phiên bản FineDesign (trang **Cài đặt**).

---

## 10. Gỡ cài đặt

**Settings → Apps → FineDesign SCADA/HMI → Uninstall** (hoặc *Uninstall FineDesign* trong Start Menu).

Gỡ cài đặt xoá chương trình, 4 service và rule Firewall, nhưng **giữ lại** `C:\ProgramData\FineDesign` (dữ liệu, sao lưu, log). Cài lại `.exe` sẽ dùng lại dữ liệu này. Muốn xoá hẳn: sao lưu nếu cần, rồi xoá thư mục `C:\ProgramData\FineDesign` bằng tay.

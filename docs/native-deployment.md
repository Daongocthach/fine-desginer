# Đóng gói Native 1-Click (Windows `.exe` & Linux `.run`, không cần Docker)

Hệ thống hỗ trợ đóng gói thành **1 file cài đặt duy nhất** (`.exe` cho Windows, `.run` cho Linux), không cần cài Docker Desktop hay WSL2. Bao gồm đầy đủ:

- **PostgreSQL 17** (dữ liệu tách riêng khỏi thư mục App để nâng cấp đè không mất DB)
- **Node.js 22 portable** + `designer-server` (NestJS + Prisma)
- **Nginx** (phục vụ Frontend SPA, proxy `/api` + WebSocket, `/uploads`, `/runtime`, và dải cổng runtime `9001–9050`)
- **9Router** (AI Gateway cục bộ trên `http://127.0.0.1:20128`)
- **Python 3 + `cascadio`** (chuyển đổi file CAD STEP/IGES dung lượng lớn)

---

## 1. Cấu trúc link phát hành nội bộ (`192.168.8.67`)

```text
http://192.168.8.67/fine-design/
├── versions.json                         # Manifest kiểm tra cập nhật
├── FineDesign-v1.5.0-win-x64.exe         # Bộ cài 1-click Windows
├── FineDesign-v1.5.0-win-x64.exe.sha256
├── fine-design-v1.5.0-linux-x64.run      # Bộ cài 1-click Linux
└── fine-design-v1.5.0-linux-x64.run.sha256
```

Khi máy cài FineDesign đang chạy, người dùng mở **Cài đặt → Cập nhật phần mềm** sẽ thấy phiên bản hiện tại, tự kiểm tra `http://192.168.8.67/fine-design/versions.json` và bấm nút **Tải bản mới** về chạy đè trực tiếp (tự backup DB trước khi nâng cấp).

---

## 2. Cách build gói cài đặt

### Cách A: Tự động trên GitHub Actions (khuyến nghị)
1. Vào tab **Actions** → chọn workflow **Build Native Installers (Windows .exe & Linux .run)**.
2. Bấm **Run workflow**, nhập `version` (vd `1.5.0`) và `notes`.
3. Tải artifact `fine-design-release-v1.5.0` chứa sẵn `.exe`, `.run`, `.sha256` và `versions.json`.

### Cách B: Build trực tiếp trên máy cá nhân

- **Linux `.run` (chạy được ngay trên Mac hoặc Linux có Docker):**
  ```bash
  ./deploy/native/linux/build-linux.sh 1.5.0 linux/amd64
  ```
  Kết quả: `deploy/native/out/fine-design-v1.5.0-linux-x64.run`

- **Windows `.exe` (chạy trên máy Windows có Node 22, pnpm, Inno Setup 6):**
  ```powershell
  # Cài Inno Setup 6 một lần (nếu chưa có):
  winget install JRSoftware.InnoSetup

  # Build file .exe:
  .\deploy\native\windows\build-windows.ps1 -Version 1.5.0
  ```
  Kết quả: `deploy/native/out/FineDesign-v1.5.0-win-x64.exe`

- **Tạo `versions.json` và checksum `.sha256`:**
  ```bash
  node deploy/native/generate-versions-json.mjs \
    --version 1.5.0 \
    --base-url http://192.168.8.67/fine-design \
    --notes "Phát hành bản v1.5.0" \
    --dir deploy/native/out
  ```

### Cách C: Gói cập nhật code nhanh cho Windows (~1 phút, ~20 MB)

Dùng khi chỉ sửa code server/web trên máy đã cài bằng `.exe`; không đóng gói lại Node, PostgreSQL, Nginx, Python.

1. Trên Mac: bấm đúp `DONG-GOI-CAP-NHAT-WINDOWS.command` (hoặc chạy `./deploy/native/windows/build-update.sh`).
   Kết quả: `deploy/native/out/FineDesign-CapNhat-<thời gian>.zip` (chỉ giữ bản mới nhất).
2. Trên Windows: giải nén, bấm đúp `CAP-NHAT.bat`. Script sao lưu database và code cũ vào
   `C:\ProgramData\FineDesign\backups\pre-update-<thời gian>`, thay code, chạy migration rồi khởi động lại. Dữ liệu giữ nguyên.

Gói cập nhật tự từ chối nếu thư viện server (`pnpm-lock.yaml`) khác bản đang cài: khi đó build lại file `.exe` đầy đủ.

### Cách D: Xuất & ghi đè dữ liệu từ máy Mac sang máy Windows (không cần Docker)

Dùng khi cần mang toàn bộ dữ liệu (database, `uploads`, `storage`, `9Router`, secrets) từ máy Mac sang ghi đè trên máy Windows đã cài bản `.exe`:

1. Trên Mac (từ gốc repo):
   ```bash
   ./deploy/native/windows/export-data.sh
   ```
   Script tự bỏ qua các thư mục `uploads/` và `storage/releases/` không còn được database tham chiếu, rồi tạo file `deploy/native/out/FineDesign-DuLieu-<thời gian>.zip` (chỉ chứa data + script nạp, không kèm Docker image).
2. Trên Windows: chép file `.zip` sang, giải nén rồi bấm đúp **`NHAP-DU-LIEU.bat`** để tự động nạp và ghi đè dữ liệu.

> **Cảnh báo:** File `FineDesign-DuLieu-*.zip` chứa `secrets.env` (`JWT_SECRET`, `DATABASE_CONNECTIONS_ENCRYPTION_KEY`) và toàn bộ database — không đẩy lên git hoặc chia sẻ công khai.

---

## 3. Đẩy bản phát hành lên `192.168.8.67` bằng SCP

```bash
scp deploy/native/out/versions.json \
    deploy/native/out/*.exe \
    deploy/native/out/*.run \
    deploy/native/out/*.sha256 \
    <user>@192.168.8.67:/var/www/html/fine-design/
```

*(Thay `<user>` và `/var/www/html/fine-design/` bằng tài khoản và thư mục web root thực tế của máy `192.168.8.67`.)*

---

## 4. Cài đặt & nâng cấp trên máy đích

> Hướng dẫn thao tác đầy đủ cho người vận hành Windows (cập nhật nhanh, nhập dữ liệu, sao lưu, khôi phục, xử lý sự cố): trong app **Cài đặt → Hướng dẫn sử dụng → Vận hành trên Windows** (nguồn: [windows-operations.md](../designer-web/src/features/settings/content/guide/windows-operations.md)).

### Windows (1-click)
1. Tải `FineDesign-v1.5.0-win-x64.exe` từ `http://192.168.8.67/fine-design/` hoặc bấm **Tải bản mới** trong trang **Cài đặt** của FineDesign.
2. Bấm đúp file `.exe` → cài đặt tự động:
   - App: `C:\Program Files\FineDesign`
   - Dữ liệu (giữ nguyên khi nâng cấp): `C:\ProgramData\FineDesign` (`.env`, `pgdata/`, `uploads/`, `storage/`, `backups/`, `9router/`, `logs/`)
   - Tự đăng ký 4 Windows Services (`FineDesign-PG`, `FineDesign-AIRouter`, `FineDesign-Server`, `FineDesign-Web`), mở Firewall cổng `18080` & `9001–9050`, tạo shortcut Desktop và tự mở trình duyệt `http://localhost:18080`.
   - Khi nâng cấp đè bản cũ (không cần tắt FineDesign): bộ cài tự `pg_dump` vào `C:\ProgramData\FineDesign\backups\pre-upgrade-*`, dừng toàn bộ service rồi mới chép file (log: `logs\pre-upgrade.log`).

### Linux (1-click)
```bash
chmod +x fine-design-v1.5.0-linux-x64.run
sudo ./fine-design-v1.5.0-linux-x64.run
```
- App: `/opt/fine-design`
- Dữ liệu (giữ nguyên khi nâng cấp): `/var/lib/fine-design`
- Services: `systemd` (`fine-design-pg`, `fine-design-ai-router`, `fine-design-server`, `fine-design-web`).

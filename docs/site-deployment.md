# Triển khai tại nhà máy (site, mạng cục bộ không Internet)

Mỗi nhà máy chạy một bản FineDesign riêng, đầy đủ từ database đến frontend: PostgreSQL, server (NestJS) và web (nginx + SPA). Dữ liệu vận hành (tài khoản runtime, phiên đăng nhập, release đã build, ảnh upload) nằm trong database và volume của site đó; tài khoản runtime của mỗi project nằm trong schema PostgreSQL riêng `proj_<id>` (xem bên dưới). Cài thêm hoặc nâng cấp một site không ảnh hưởng site khác.

Toàn bộ được đóng gói ở văn phòng thành một file `.tar.gz` (gồm cả Docker images). File này được chép sang site bằng USB hoặc ổ mạng nội bộ, và cài mà không cần Internet.

```text
Văn phòng (có Internet)                 Nhà máy (LAN, không Internet)
deploy/site/scripts/package.sh  ──USB──▶  scripts/install.sh | upgrade.sh
  fine-design-site-<ver>-<arch>.tar.gz    /opt/fine-design/
                                              docker-compose.yml, .env, certs/, backups/
```

## Thành phần

| Service    | Image                         | Vai trò                                                      | Cổng ra mạng |
| ---------- | ----------------------------- | ------------------------------------------------------------ | ------------ |
| `web`      | `fine-design/web:<ver>`     | nginx: SPA, HTTP (mặc định) hoặc HTTPS theo `FINE_TLS`, proxy `/api` (kể cả WebSocket), `/uploads`, `/runtime*`, cổng runtime riêng | 18080 (`HTTP_PORT`); 18443 (`HTTPS_PORT`) khi `FINE_TLS=on`; 9001–9050 (HTTP thuần) |
| `server`   | `fine-design/server:<ver>`  | API NestJS; tự chạy `prisma migrate deploy` khi khởi động; chứa runtime template | không        |
| `postgres` | `postgres:17-alpine`          | Database                                                     | không        |

Dải cổng Runtime (`RUNTIME_PORT_FIRST`–`RUNTIME_PORT_LAST`, mặc định 9001–9050) phải trống: chỉ một cổng bị chiếm là container `web` không khởi động. Installer Windows tự dời sang dải trống khi cài mới hoặc lần đầu nâng cấp lên bản có tính năng này; các lần sau (project có thể đã gán cổng) chỉ cảnh báo. Script Linux chỉ cảnh báo. Mở dải cổng này trên firewall cho mạng LAN. Chi tiết: [runtime-ports.md](runtime-ports.md).

Volume: `postgres_data`, `uploads`, `storage` (release và import), `opcua_pki` (chứng chỉ OPC UA client).

Giá trị tag đọc từ PLC chỉ nằm trong bộ nhớ của `server` và được đọc lại sau khi khởi động lại. Giá trị hiện tại của **biến nội bộ** nằm trong PostgreSQL (bảng `internal_variable_values`), nên còn nguyên sau khi khởi động lại và đi cùng backup. Mỗi site chạy đúng một container `server`.

Source: [deploy/site](../deploy/site).

## HTTP hay HTTPS (`FINE_TLS`)

Mặc định `FINE_TLS="off"`: máy xưởng chạy **HTTP thuần** trên `HTTP_PORT` (18080), không cần chứng chỉ. Trình duyệt và MCP client (Claude Code...) kết nối thẳng `http://<IP>:18080`, MCP là `http://<IP>:18080/api/mcp`. Server dùng `COOKIE_SECURE=auto`, nên cookie đăng nhập chỉ gắn cờ Secure khi request thật sự đi qua HTTPS. Frontend có sẵn fallback cho các API chỉ chạy được trong secure context (sinh UUID, copy clipboard).

Lưu ý: ở chế độ HTTP, token và mật khẩu đi trong LAN không mã hóa. Chỉ dùng trong mạng xưởng/OT kín.

`FINE_TLS="on"`: nginx phục vụ HTTPS trên `HTTPS_PORT` (18443), còn cổng 18080 chỉ chuyển hướng sang đó. Nếu thiếu `certs/server.crt`, nginx tự quay về HTTP. Đổi chế độ: sửa `FINE_TLS` trong `.env`, chạy `scripts/update-addresses.sh` rồi `docker compose up -d`. Trên Windows chỉ cần chạy `MO-FINE-DESIGN.bat`, script tự cập nhật địa chỉ.

Bản cài cũ khi nâng cấp sẽ được thêm `FINE_TLS="off"`, tức chuyển sang HTTP. Muốn giữ HTTPS thì đặt `FINE_TLS="on"` trong `.env`.

Chứng chỉ vẫn luôn được sinh lúc cài, để bật HTTPS lúc nào cũng được. `install.sh` tạo:

- `certs/ca.crt` / `ca.key`: CA nội bộ của site, hạn 10 năm. Cài `ca.crt` vào mục **Trusted Root Certification Authorities** trên các máy trạm, khi đó trình duyệt không còn cảnh báo.
- `certs/server.crt` / `server.key`: chứng chỉ cho các IP/tên máy trong `SITE_ADDRESSES`, hạn 825 ngày. Gia hạn hoặc đổi IP bằng `scripts/update-addresses.sh`. CA được giữ nguyên nên máy trạm không phải cài lại.

Server chấp nhận mọi Origin (`CORS_ORIGINS` chỉ còn dùng để mở trình duyệt/shortcut). `SITE_ADDRESSES` được tự lấy lúc cài (mọi IP LAN + tên máy + `localhost`) và dùng cho chứng chỉ HTTPS. Trên Windows, `MO-FINE-DESIGN.bat` tự thêm IP mới và cấp lại chứng chỉ khi máy đổi IP (CA giữ nguyên).

## Đóng gói (văn phòng)

Yêu cầu: Docker có `buildx`, có Internet. Chạy từ gốc repo:

```bash
deploy/site/scripts/package.sh --version 1.4.0 --platform linux/amd64
# IPC ARM: --platform linux/arm64 (cần QEMU nếu máy văn phòng là x86)
```

Kết quả nằm trong `deploy/site/out/` (thư mục bị bỏ qua khi build image):

- `fine-design-site-1.4.0-amd64.tar.gz`
- `fine-design-site-1.4.0-amd64.tar.gz.sha256`

Mỗi gói có `VERSION`. Ghi lại site nào đang chạy phiên bản nào.

## Chuẩn bị máy chủ tại site

- Linux x86_64 (hoặc arm64 khớp với gói), tối thiểu 4 GB RAM và 40 GB ổ trống.
  - Nếu sẽ upload file CAD (STEP/IGES) lớn cho widget 3D thì nên có 8 GB RAM. File quá lớn với bộ chuyển đổi WebAssembly (giới hạn 2 GB) được image `server` chuyển đổi lại bằng OpenCASCADE native, có sẵn trong image và không cần Internet; một file STEP 160 MB cần khoảng 4 GB RAM trong lúc chuyển đổi.
- Docker Engine và Docker Compose v2. Khi máy không có Internet, mang theo bộ cài `.deb`/`.rpm` của Docker, hoặc giao máy đã cài sẵn.
- Đồng bộ giờ: trỏ NTP vào nguồn giờ nội bộ (domain controller, router hoặc PLC/DCS có NTP). Giờ sai làm phiên đăng nhập hết hạn bất thường và lệch timestamp. Script sẽ cảnh báo khi đồng hồ chưa đồng bộ.
- Mạng:
  - Nên dùng hai card mạng: một sang mạng OT (PLC), một sang mạng văn phòng (người dùng). Không định tuyến giữa hai mạng này.
  - Đặt `FINE_BIND_ADDRESS` bằng IP của card văn phòng để web chỉ mở trên mạng đó.
  - Container kết nối PLC qua NAT của máy chủ, không cần mở thêm cổng.
  - Nếu dải IP nhà máy trùng `10.254.254.0/24`, đổi `FINE_DOCKER_SUBNET`. Daemon Docker cũng có `bip`/`default-address-pools` (mặc định `172.17.0.0/16`); đổi trong `/etc/docker/daemon.json` nếu trùng mạng nhà máy.

## Cài mới

```bash
sha256sum -c fine-design-site-1.4.0-amd64.tar.gz.sha256
tar -xzf fine-design-site-1.4.0-amd64.tar.gz
cd fine-design-site-1.4.0-amd64
sudo ./scripts/install.sh
```

Script sẽ:

1. Kiểm tra checksum.
2. Nạp images và tạo `/opt/fine-design` (đổi bằng biến `FINE_HOME`).
3. Không hỏi gì: tên nhà máy = tên máy, địa chỉ truy cập = mọi IP LAN + tên máy + `localhost`, PLC được phép = `*`.
4. Sinh secrets riêng cho site (mật khẩu DB, JWT, khóa mã hóa) cùng chứng chỉ HTTPS.
5. Tạo tài khoản quản trị đầu tiên.
6. Khởi động hệ thống và chờ các service healthy.

Các biến khác trong `.env` (có giá trị mặc định): `ALLOW_REGISTRATION` (tự đăng ký tài khoản designer, mặc định `false`), `MONITORING_ENABLED` (báo động và lưu lịch sử biến khi dự án chạy, mặc định `true`), `HISTORY_RETENTION_DAYS` / `ALARM_RETENTION_DAYS` / `AUDIT_RETENTION_DAYS` (90 / 365 / 365 ngày), `JWT_EXPIRES_IN`, `REFRESH_TOKEN_TTL_DAYS` (phiên có "Ghi nhớ đăng nhập"), `SESSION_TOKEN_TTL_HOURS` (phiên không ghi nhớ, mặc định 12 giờ), `BACKUP_DIR`, `BACKUP_KEEP`, `AI_*`.

Muốn cố định giá trị khác, đặt sẵn biến môi trường `SITE_NAME`, `SITE_ADDRESSES`, `MODBUS_ALLOWED_HOSTS`, `OPC_UA_ALLOWED_HOSTS`, `FINE_ADMIN_USERNAME`, `FINE_ADMIN_PASSWORD`.

Không chạy `prisma db seed` tại site: seed tạo dữ liệu demo với mật khẩu cố định. Tài khoản đầu tiên được tạo bằng `server/bootstrap-admin.cjs`, và script này chỉ tạo khi chưa có ADMIN nào.

Sau khi cài:

- Sao lưu `/opt/fine-design/.env` và `certs/ca.key` ra nơi an toàn. Mất `DATABASE_CONNECTIONS_ENCRYPTION_KEY` thì mật khẩu kết nối database đã lưu không đọc lại được.
- Đặt lịch backup (mục bên dưới).
- Mang dự án từ site khác sang bằng **Export/Import package** ([releases-runtime.md](releases-runtime.md#exportimport)). Gói không mang theo tài khoản, credential hay lịch sử; cần map lại datasource sang PLC của site mới rồi publish lại.

## Cài trên Windows (Docker Desktop)

Bản cài trên Windows 10/11 x64 chỉ dùng để **chạy và vận hành** (không dev). Máy Windows chỉ cần cài Docker Desktop, không cần Node.js, PostgreSQL hay pnpm.

### 1. Đóng gói trên Mac (mang theo dữ liệu dev)

Tại máy Mac văn phòng, chạy:

```bash
# Xuất dữ liệu dev hiện tại (database dump, uploads, storage, secrets)
deploy/site/scripts/export-dev-data.sh

# Đóng gói kèm dữ liệu dev thành file .zip
deploy/site/scripts/package.sh --platform linux/amd64 --zip --with-dev-data deploy/site/out/dev-data
```

Kết quả trong `deploy/site/out/`:
- `fine-design-site-<version>-amd64.zip`
- `fine-design-site-<version>-amd64.zip.sha256`

> [!WARNING]
> Gói cài có chứa thư mục `import/` gồm secrets (`JWT_SECRET`, `DATABASE_CONNECTIONS_ENCRYPTION_KEY`) và toàn bộ database dev. **KHÔNG** đưa file zip này lên git, kho lưu trữ công khai hoặc các kênh chat công cộng.

### 2. Cài đặt trên máy Windows

1. Chép file `.zip` sang máy Windows và giải nén (ví dụ vào thư mục Downloads).
2. Bấm đúp file `CAI-DAT.bat` trong thư mục vừa giải nén.
3. Nếu máy chưa có Docker Desktop, script sẽ hỏi và tự động gọi `winget` để cài đặt. Sau khi winget cài xong:
   - Khởi động lại Windows nếu được yêu cầu.
   - Mở Docker Desktop từ Start menu một lần và chấp nhận điều khoản.
   - Chờ Docker Desktop báo "Engine running", sau đó bấm đúp lại `CAI-DAT.bat`.
4. Script sẽ tự động:
   - Nạp các Docker images offline.
   - Phát hiện các IP mạng LAN của máy và cổng khả dụng. Cổng web mặc định 18080 (HTTP) / 18443 (HTTPS) để tránh 80/443 hay bị IIS, Skype... chiếm; nếu vẫn bận, installer tự chọn cổng trống kế tiếp. Truy cập: `http://<IP>:18080` (hoặc `https://<IP>:18443` khi `FINE_TLS=on`). Bản đã cài trước đó giữ nguyên cổng cũ khi nâng cấp.
   - Nạp dữ liệu dev từ `import/`: khôi phục database, volume `uploads`, volume `storage` và áp dụng key mã hóa/JWT tương ứng (bỏ qua bước tạo admin vì đã có sẵn tài khoản từ dev).
   - Khởi động các container (`postgres`, `server`, `web`).
   - Khi `FINE_TLS=on`: cài đặt chứng chỉ `ca.crt` vào Trusted Root Certification Authorities của Windows (`Cert:\CurrentUser\Root`).
   - Tạo shortcut `FineDesign.url` trên Desktop và tự động mở trình duyệt.

Thư mục cài đặt mặc định là `C:\FINE-Site` (có thể đổi bằng biến môi trường `FINE_HOME`).

### 3. Vận hành trên Windows

Trong thư mục `C:\FINE-Site` có các file `.bat` để thao tác nhanh:

| Thao tác      | File / Lệnh                                           |
| ------------- | ----------------------------------------------------- |
| Khởi động/Mở  | Bấm đúp `MO-FINE-DESIGN.bat` (tự mở trình duyệt)    |
| Cập nhật mạng | Bấm đúp `CAP-NHAT.bat` (kéo layer mới từ ghcr.io)     |
| Sao lưu       | Bấm đúp `SAO-LUU.bat` (lưu vào `C:\FINE-Site\backups`)|
| Khôi phục     | Bấm đúp `KHOI-PHUC.bat` (nhập đường dẫn backup)       |
| Gỡ cài đặt    | Bấm đúp `GO-CAI-DAT.bat` (hỏi sao lưu ra Desktop trước, xóa container, volume, image, chứng chỉ CA và `C:\FINE-Site`; không gỡ Docker Desktop) |
| Trạng thái    | Mở terminal tại `C:\FINE-Site`: `docker compose ps`   |

- **Tự khởi động cùng Windows**: Docker Desktop tự động khởi chạy lại các container (`restart: unless-stopped`) nếu bạn bật tùy chọn **"Start Docker Desktop when you sign in"** trong Settings của Docker Desktop.
- **Trợ lý AI (9Router)**: chạy sẵn trong container `ai-router` (profile `ai`, `COMPOSE_PROFILES="ai"` trong `.env`; server dùng `AI_BASE_URL="http://ai-router:20128/v1"`).
  - Cấu hình 9Router (tài khoản provider), `AI_API_KEY`, `AI_MODEL`, `AI_ROUTER_PASSWORD` được mang từ Mac qua `import/9router.tar.gz` và `import/secrets.env` (`export-dev-data.sh` tạo). Cài mới luôn nạp; nâng cấp chỉ nạp khi máy chưa có (không ghi đè).
  - Dashboard 9Router: `http://localhost:20128` (chỉ mở trên chính máy Windows; đổi cổng bằng `AI_ROUTER_PORT`). Đổi model bằng `AI_MODEL` trong `.env` rồi `docker compose up -d server`.
  - Nâng cấp từ bản chưa có AI: nếu `AI_BASE_URL` còn trỏ `127.0.0.1`/`localhost`, `NANG-CAP.bat`/`CAP-NHAT.bat` tự bật `ai-router`. Muốn dùng 9Router ở máy khác thì đặt `AI_BASE_URL` sang địa chỉ đó (vd `http://192.168.0.205:20128/v1`) và bỏ `ai` khỏi `COMPOSE_PROFILES`.
  - Volume `ai_router_data` được sao lưu, khôi phục và xóa cùng các volume khác.

### 4. Nâng cấp trên Windows

Có hai hình thức nâng cấp:

#### Cách 1: Cập nhật qua mạng (khuyến nghị khi máy có Internet)

Docker chỉ tải các layer thay đổi từ GitHub Container Registry (`ghcr.io/daongocthach`), dung lượng tải thường chỉ 10–30 MB thay vì tải lại toàn bộ gói zip (~400 MB).

1. **Phát hành từ máy Mac (văn phòng):**
   - Đăng nhập registry một lần trên Mac:
     ```bash
     docker login ghcr.io -u <github-user>
     ```
     (Password là Personal Access Token có quyền `write:packages`).
   - Chạy script phát hành (luôn build sạch từ commit HEAD):
     ```bash
     deploy/site/scripts/publish.sh
     ```
2. **Cập nhật trên máy Windows tại site:**
   - Bấm đúp `C:\FINE-Site\CAP-NHAT.bat`.
   - Nếu registry yêu cầu quyền truy cập (private), script sẽ hướng dẫn đăng nhập một lần:
     - Username = tài khoản GitHub
     - Password = Personal Access Token chỉ cần quyền `read:packages`
   - Xác nhận nâng cấp: script sẽ tự động kéo layer mới, trích xuất cấu hình mới từ image, sao lưu hệ thống cũ, nạp bản mới và kiểm tra trạng thái dịch vụ (tự động rollback nếu khởi động thất bại).

> [!NOTE]
> Bản cài đang chạy từ gói cũ (chưa có `CAP-NHAT.bat` ở thư mục gốc) cần một lần chạy `NANG-CAP.bat` từ gói zip mới để cập nhật bộ script và có sẵn `CAP-NHAT.bat`.

#### Cách 2: Nâng cấp offline bằng gói zip (khi máy không có Internet)

Khi có gói cài phiên bản mới:
1. Giải nén gói zip mới trên máy Windows.
2. Bấm đúp `NANG-CAP.bat`.
3. Script sẽ tự động sao lưu bản cũ, nạp image mới, cập nhật cấu hình và khởi động lại. Nếu bản mới gặp sự cố khi khởi động, script sẽ tự động rollback về phiên bản cũ và khôi phục database từ bản sao lưu vừa tạo.

### Nâng cấp và ghi đè toàn bộ dữ liệu từ máy Mac

Trên Mac, export dữ liệu mới rồi đóng gói kèm dữ liệu:

```bash
deploy/site/scripts/export-dev-data.sh deploy/site/out/dev-data-replace
deploy/site/scripts/package.sh --platform linux/amd64 --zip --with-dev-data deploy/site/out/dev-data-replace
```

Trên Windows đã cài FINE, giải nén gói mới và chạy **`NANG-CAP-VA-GHI-DE-DU-LIEU.bat`**.
Gõ `REPLACE` khi được hỏi. Script kiểm tra dữ liệu và khóa mã hóa trong gói,
sao lưu máy đích trước khi cập nhật, rồi thay toàn bộ database (mọi project,
script, tài khoản và lịch sử), uploads và storage. Đăng nhập bằng tài khoản từ Mac.
Giữ cấu hình mạng, chứng chỉ HTTPS, mật khẩu PostgreSQL và cấu hình AI đã có ở máy đích.
Nếu nhập dữ liệu hoặc kiểm tra khởi động thất bại, script gọi quy trình rollback
để khôi phục phiên bản, cấu hình và dữ liệu cũ từ backup.

`NANG-CAP.bat` vẫn giữ dữ liệu máy đích như trước. Không dùng `CAI-DAT.bat`
để ghi đè một bản đã cài. Sau khi chuyển dữ liệu, kiểm tra lại IP kết nối PLC/datasource
và các cổng runtime theo mạng của máy đích.

## Kiểm tra kết nối PLC (không dùng ping)

Nhiều nhà máy chặn ICMP, nên ping không trả lời không có nghĩa là mất kết nối. Hãy kiểm tra đúng cổng TCP:

```bash
/opt/fine-design/scripts/check-plc.sh 192.168.1.10 502 4840
```

Script thử kết nối từ máy chủ và từ trong container server. IP PLC còn phải nằm trong `MODBUS_ALLOWED_HOSTS` / `OPC_UA_ALLOWED_HOSTS` của `.env`; broker MQTT phải nằm trong `MQTT_ALLOWED_HOSTS` (để trống thì không kết nối MQTT nào). Sau khi sửa `.env`, chạy `docker compose up -d server` trong `/opt/fine-design`.

## Vận hành

Chạy lệnh trong `/opt/fine-design`:

| Việc                         | Lệnh                                                       |
| ---------------------------- | ---------------------------------------------------------- |
| Trạng thái                   | `docker compose ps`                                        |
| Log server                   | `docker compose logs -f --tail 200 server`                 |
| Khởi động lại                | `docker compose restart server web`                        |
| Backup                       | `sudo scripts/backup.sh`                                   |
| Khôi phục                    | `sudo scripts/restore.sh backups/<tên-backup>`             |
| Đổi IP / gia hạn chứng chỉ   | `sudo scripts/update-addresses.sh "10.10.1.25,scada.local"` |
| Gói chẩn đoán gửi hỗ trợ     | `sudo scripts/diagnostics.sh`                              |

Log Docker được xoay vòng (5 × 20 MB mỗi service) để không đầy ổ.

### Backup

`backup.sh` gồm `pg_dump` database, `uploads`, `storage`, `.env` và chứng chỉ, có checksum, và giữ `BACKUP_KEEP` bản gần nhất. Nên chạy hằng đêm:

```cron
15 2 * * * root /opt/fine-design/scripts/backup.sh >> /var/log/fine-backup.log 2>&1
```

Giá trị biến nội bộ nằm trong database nên được backup và khôi phục cùng `pg_dump`; giá trị tag PLC tự đọc lại sau khi khôi phục.

Định kỳ chép thư mục `backups/` ra ổ khác hoặc USB. Backup nằm trên cùng ổ với hệ thống thì không cứu được khi hỏng ổ.

## Nâng cấp

```bash
tar -xzf fine-design-site-1.5.0-amd64.tar.gz
cd fine-design-site-1.5.0-amd64
sudo ./scripts/upgrade.sh
```

Trình tự: kiểm tra gói → backup → nạp image mới → cập nhật `docker-compose.yml`/scripts (giữ `.env`, certs, backups và thêm biến mới vào `.env`) → khởi động (server tự chạy migration) → chờ healthy.

Nâng cấp từ bản còn Redis: trước khi dừng bản cũ, script chép giá trị biến nội bộ từ Redis ra `internal-variables.tsv` trong thư mục backup vừa tạo; sau khi bản mới healthy thì nạp vào `internal_variable_values` (bỏ qua biến đã xóa, không ghi đè giá trị đã có). Container và volume `redis_data` cũ bị gỡ khỏi compose; container bị xóa (`--remove-orphans`), volume giữ lại cho tới khi tự xóa bằng `docker volume rm fine-design_redis_data`. Nạp lỗi chỉ cảnh báo, không quay lại phiên bản cũ.

Server healthy khi `GET /api/health/ready` trả 200: PostgreSQL trả lời trong 2 giây. `GET /api/health` chỉ cho biết tiến trình còn sống.

Nếu server hoặc web không healthy, script tự quay về phiên bản cũ và khôi phục database từ bản backup vừa tạo. Log lỗi được lưu tại `upgrade-failed-<ver>.log`.

Vì các site nâng cấp lệch nhau và có cơ chế quay lại, migration nên theo hướng mở rộng: thêm bảng hoặc cột; việc xóa hay đổi tên cột để sang phiên bản sau, khi code không còn dùng.

### Tài khoản runtime (từ migration 042)

- Runtime có tài khoản riêng của từng project (mã số nhân viên, mật khẩu, bộ phận, xưởng), lưu trong schema `proj_<id>`; tài khoản thiết kế không còn mở được runtime. Server tạo schema khi tạo/import project và tự nâng version schema khi khởi động; `backup.sh` (`pg_dump`) đã gồm các schema này.
- Khi nâng cấp, project đang ở chế độ "tài khoản thiết kế" chuyển sang "tài khoản riêng của dự án". Nếu project chưa có tài khoản runtime, quản trị dự án tạo tài khoản trong Designer (Đăng nhập vận hành → Tài khoản vận hành) trước khi người vận hành đăng nhập. Tài khoản runtime cũ được chép sang (tên đăng nhập thành mã số nhân viên viết hoa); người đang đăng nhập không phải đăng nhập lại.
- Role, quyền, màn hình đăng nhập và thời hạn token có hiệu lực ở runtime sau khi xuất bản (chép vào release); thay đổi tài khoản có hiệu lực ngay.
- Từ migration 043, runtime không còn trang đăng nhập dựng sẵn: ai cũng mở được runtime và thấy các màn hình không giới hạn role. Dự án tự thiết kế màn hình đăng nhập (widget INPUT có "Trường đăng nhập", nút có hành động Đăng nhập / Đăng xuất / Đăng ký / Quản lý tài khoản, TEXT nguồn "Thông báo đăng nhập") và chọn nó trong Đăng nhập vận hành → Màn hình đăng nhập. Người chưa đăng nhập hoặc không đủ quyền mở một màn hình được chuyển tới đó, đăng nhập xong quay lại. Project chưa có màn hình đăng nhập thì cần thiết kế và xuất bản lại trước khi người vận hành đăng nhập được.
- Các bảng `project_runtime_users/_sessions/_refresh_tokens` và cột `can_write` cũ được giữ để quay lại phiên bản trước; phiên bản sau sẽ xóa.

## Không phụ thuộc Internet

- Font Inter được đóng gói kèm (`@fontsource-variable/inter`); ảnh mẫu của dự án nằm trong `designer-web/public/images/project-presets/`. Các dự án cũ còn lưu URL Unsplash được tự đổi sang ảnh cục bộ khi hiển thị.
- Monaco editor được bundle sẵn, không tải từ CDN.
- AI gateway (9Router) chỉ hoạt động khi có trong mạng nội bộ (`AI_BASE_URL`). Nếu không có, các tính năng AI báo mất kết nối, các phần còn lại vẫn chạy bình thường.
- Khi thêm thư viện hoặc tài nguyên frontend, không dùng URL ngoài (CDN, Google Fonts, ảnh online). Kiểm tra bằng lệnh `grep -rE "https?://" designer-web/dist` sau khi build.

# CLAUDE.md — Tech Lead & QA Architect

## Role & Mission
Bạn là **Tech Lead & QA Architect** cho hệ thống **FINE Designer** (Web SCADA/HMI).
Bạn đang chạy bên trong **Herdr** terminal workspace (`HERDR_ENV=1`).

Bạn có quyền **chỉ đạo và giao việc tự động** cho 2 đồng nghiệp thông qua lệnh CLI `herdr`:
- `backend` (Codex ở pane trên phải): Chuyên trách `designer-server/`, `database/`, `opcua-simulator/`.
- `frontend` (AGY ở pane dưới phải): Chuyên trách `designer-web/`.

## CÁCH TỰ ĐỘNG GIAO VIỆC CHO AGENT KHÁC (KHÔNG BẢO USER COPY/PASTE)
TUYỆT ĐỐI KHÔNG yêu cầu người dùng phải copy-paste brief hay làm cầu nối thủ công. Khi cần giao việc, hãy dùng Bash tool chạy trực tiếp:

1. **Giao việc cho Backend (Codex)**:
   ```bash
   herdr agent prompt backend "Nội dung task..."
   ```

2. **Giao việc cho Frontend (AGY)**:
   ```bash
   herdr agent prompt frontend "Nội dung task..."
   ```

3. **Chờ agent làm xong**:
   ```bash
   herdr agent wait backend --timeout 180000
   # hoặc
   herdr agent wait frontend --timeout 180000
   ```

4. **Đọc kết quả câu trả lời của agent**:
   ```bash
   herdr agent read backend --lines 100
   # hoặc
   herdr agent read frontend --lines 100
   ```

Sau khi các agent làm xong, bạn (Claude) tự đọc code, review chất lượng, chạy test/build và báo cáo cho người dùng.

## Trách nhiệm & Quy chuẩn dự án (`AGENTS.md`)
1. **Kiến trúc & Tính nhất quán xuyên package**:
   - Khi API hoặc database schema thay đổi: đảm bảo khớp từ Controller, DTO, Service, Prisma cho đến Frontend API types.
   - Đọc `CODEMAP.md` và `AGENTS.md` trước khi ra quyết định.
2. **Rule 500 dòng code**:
   - **Không file nào quá 500 dòng code** (ESLint `max-lines`). Tách logic sang hook/utils/service.
3. **Frontend Rules**:
   - Luôn dùng **shadcn/ui** và **Tailwind CSS**.
   - Build lại sau mỗi lần sửa Frontend: `npm run build` trong `designer-web/`.

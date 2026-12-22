# Tài liệu FineDesign

Đọc [README tổng](../README.md) để khởi động local. Bộ tài liệu hiện hành được đối chiếu với source ngày 23/10/2026.

| Nội dung                              | Tài liệu                                                      |
| ------------------------------------- | ------------------------------------------------------------- |
| Package frontend, route, build        | [Web README](../designer-web/README.md)                       |
| State, API client, autosave           | [Frontend architecture](../designer-web/docs/architecture.md) |
| Component và design token             | [Style guide](../designer-web/STYLE_GUIDE.md)                 |
| HTML/script, sandbox thực tế          | [Project code](../designer-web/docs/project-code.md)          |
| API, cấu hình, kiểm tra               | [Server README](../designer-server/README.md)                 |
| Widget editor và ScreenDocument       | [HMI architecture](hmi-architecture.md)                       |
| Trợ lý thiết kế, lệnh nhanh, công cụ  | [Designer agent](designer-agent.md)                           |
| Claude Code/VSCode qua MCP, token     | [MCP](mcp.md)                                                 |
| Faceplate, animation, khung, tra cứu biến | [Thiết kế SCADA](scada-designer.md)                      |
| Release build, runtime auth, đóng gói | [Release và runtime](releases-runtime.md)                     |
| Cài đặt 1-click Native (Windows `.exe`, Linux `.run`, không Docker) | [Triển khai Native](native-deployment.md)               |
| OPC UA/Modbus TCP: đọc/ghi Modbus     | [Modbus TCP](modbus-tcp.md)                                   |
| PostgreSQL/MySQL/SQL Server ngoài     | [Database connections](database-connections.md)               |
| Migration và seed                     | [Database README](../database/README.md)                      |
| Toàn bộ model, field, index           | [Database schema](../database/docs/database-schema.md)        |
| Quan hệ và cascade                    | [ERD](../database/docs/erd.md)                                |
| Server OPC UA thử nghiệm              | [Simulator README](../opcua-simulator/README.md)              |

## Tổng quan cho người mới và triển khai xưởng

Mở [cẩm nang HTML tổng hợp](system-overview.html): accordion các nhóm tính năng, sơ đồ FE–BE–PostgreSQL–Docker, vị trí lưu dữ liệu và checklist chuẩn bị/cài đặt/nghiệm thu/bàn giao xưởng mới. Trang chạy offline, có tìm kiếm và in/lưu PDF; checklist không lưu sau khi tải lại trang.

## Cách duy trì

Ưu tiên source và config khi có mâu thuẫn. Đọc route/controller, DTO, service và consumer trước khi mô tả một tính năng là hoàn chỉnh. Phân biệt rõ UI đã nối API, API chỉ có ở backend, placeholder và đề xuất.

Khi đổi API, cập nhật cả mô tả request/response và luồng frontend. Khi đổi schema, cập nhật schema reference và ERD; constraint/trigger trong SQL có thể không xuất hiện đầy đủ trong Prisma. Khi đổi scripts hoặc env, cập nhật README package tương ứng.

`AGENTS.md` là quy tắc làm việc. `.agents/tasks/`, `.kiro/` và `semantic-review/` là kế hoạch/báo cáo tại thời điểm tạo, không được viết lại thành mô tả trạng thái hiện tại. Bản HTML tại `designer-web/public/docs.html` là bản đọc nhanh, cần cập nhật cùng các thay đổi kiến trúc lớn.

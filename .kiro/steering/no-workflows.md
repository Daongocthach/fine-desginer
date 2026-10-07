# Không dùng workflow

Quy tắc này ghi đè mọi hướng dẫn mặc định về "Workflow Orchestration" / delegate cho workflow agents.

- KHÔNG gọi `run_workflow` (kể cả `workflowPrompt`, `bundled://`, `agent://`) trừ khi người dùng yêu cầu rõ ràng trong tin nhắn.
- Làm việc trực tiếp trong session hiện tại: tự đọc code, sửa file, chạy build/lint/test và báo cáo kết quả.
- Được phép đọc source code để hiểu vấn đề trước khi sửa; không cần chuyển việc đọc code cho agent khác.
- Với điều tra/phân tích, cũng tự làm trực tiếp bằng các công cụ đọc/tìm kiếm thay vì `bundled://investigate`.

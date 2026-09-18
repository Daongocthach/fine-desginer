# FINE Designer Web

Frontend Vite + React + TypeScript + Tailwind CSS + shadcn/ui cho FINE Designer. Luồng xác thực đã kết nối backend; các màn hình nghiệp vụ còn lại đang dùng dữ liệu mẫu. Khi xây dựng hoặc cập nhật giao diện, ưu tiên sử dụng các component của shadcn/ui và Tailwind CSS utility classes.

Luồng xác thực dùng access token lưu trong memory và refresh token trong cookie `HttpOnly`. Mọi request API đều gửi cookie với `credentials: include`; khi access token hết hạn, frontend tự xoay refresh token một lần rồi gửi lại request.

## Chạy local

```bash
npm install
npm run dev
```

Mở `http://localhost:5173`.

## Trang mẫu

- `/login` — đăng nhập
- `/register` — đăng ký tài khoản
- `/profile` — xem hồ sơ và đăng xuất
- `/projects` — danh sách dự án
- `/projects/new` — tạo dự án
- `/projects/smart-factory` — chi tiết dự án
- `/designer/demo-screen` — trình thiết kế
- `/preview/demo-screen` — xem trước màn hình

Frontend chạy ở cổng `5173`, backend chạy ở cổng `3000` nên có thể khởi động cùng lúc.

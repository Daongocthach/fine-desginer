# AGENTS.md — OPC UA Simulator

Hướng dẫn này áp dụng cho toàn bộ `opcua-simulator/` và bổ sung cho `../AGENTS.md`.

## Vai trò package

Package độc lập cung cấp một OPC UA Server giả lập để thử nghiệm kết nối OPC UA
cho FINE Designer. KHÔNG phụ thuộc và không được import từ `designer-web/`,
`designer-server/` hay `database/`. Đây là công cụ dev/test, không phải thành
phần runtime của sản phẩm.

## Stack và package manager

- Node.js `>= 22.13.0`, TypeScript 5.9, `node-opcua` 2.186.x.
- pnpm với `pnpm-lock.yaml` riêng trong package này. Không tạo npm/Yarn/Bun lockfile.
- Không thêm package này vào `../designer-server/pnpm-workspace.yaml`.

## Chạy TypeScript

- Runtime và test dùng **type stripping gốc của Node** (`--experimental-strip-types`),
  KHÔNG dùng `tsx`. Loader của `tsx` làm hỏng interop ESM/CJS của `node-opcua`
  (`@peculiar/webcrypto`), nên tránh dùng lại.
- Chỉ dùng cú pháp TypeScript "erasable" (không `enum` runtime, không `namespace`
  có giá trị, không parameter property) để type stripping hoạt động.
- Import quan hệ phải ghi rõ đuôi `.ts`. `tsconfig` bật `allowImportingTsExtensions`
  và `rewriteRelativeImportExtensions` để `tsc` build/type-check và emit `.js` đúng.

## Commands

Chạy trong `opcua-simulator/`:

```bash
pnpm install
pnpm dev            # chạy với --watch
pnpm build          # tsc -> dist/
pnpm start          # node dist/index.js
pnpm type-check
pnpm lint           # eslint (không tự sửa)
pnpm lint:fix
pnpm format         # prettier --write (ghi file)
pnpm format:check
pnpm test           # node:test, unit + integration
pnpm validate       # type-check + lint + format:check + test
```

- Endpoint mặc định: `opc.tcp://localhost:4840/FINE/Simulator`.
- `pnpm lint:fix` và `pnpm format` ghi lại file; chỉ chạy khi thay đổi nằm trong phạm vi.

## Cấu trúc source

```text
src/config.ts            đọc/validate env (OPCUA_*, SIMULATION_*, SIMULATOR_*)
src/simulation.ts        state + tick(deltaMs) thuần, xác định, không I/O
src/address-space.ts     tạo OPCUAServer và các variable OPC UA
src/index.ts             lifecycle: timer, khởi động, tắt theo SIGINT/SIGTERM
src/*.spec.ts            test (node:test)
```

- Giữ domain logic mô phỏng trong `simulation.ts` thuần, không phụ thuộc `node-opcua`,
  không gọi `Date.now()`/`Math.random()` bên trong `tick` — truyền `deltaMs` vào để test tái lập.
- `address-space.ts` chỉ ánh xạ state sang OPC UA; `index.ts` chỉ lo vòng đời.

## Bảo mật

- Server cố ý chạy **Anonymous + SecurityPolicy None + MessageSecurityMode None**.
- Mặc định bind `127.0.0.1`. KHÔNG đổi sang `0.0.0.0` hay bật lên môi trường dùng
  chung/production nếu chưa bổ sung xác thực và mã hóa phù hợp.
- Không thêm secret/credential vào source hay `.env.example`.

## Verification

- Sau thay đổi: chạy `pnpm validate`; chạy thêm `pnpm build` khi đổi cấu hình build
  hoặc trước khi bàn giao.
- Integration test phải dùng cổng động (không chiếm 4840) và không phụ thuộc dịch vụ ngoài.
- Báo cáo chính xác bước kiểm tra nào không chạy được và lý do; không suy đoán là đã pass.

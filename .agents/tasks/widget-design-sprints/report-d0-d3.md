# Báo cáo thực hiện plan thiết kế widget (D0–D3)

Xác minh duy nhất: `tsc --noEmit`, ESLint và Prettier trên các file đã sửa (đều sạch). Không chạy vitest, không xem trực quan, không commit.

## Đã làm
- D0: quy chuẩn inspector (STYLE_GUIDE), hằng style chung, Switch size sm, fallback legacy khớp renderer, i18n DataBindingPanel/ForceValueDialog.
- D1: một bộ control (FigmaNumberField, ColorControl alpha/reset, FontSizeControl), bộ section chuẩn + StandardGroups cho mọi widget type, renderer đọc font cơ bản (`basicFontStyle`), panel legacy và panel đa chọn dùng control/class chuẩn.
- D2: token `--hmi-*` (light cố định, tách khỏi dark mode app), class `hmi-theme` ở khung WidgetRenderer, bỏ `dark:` và slate cứng trong renderer, màu mặc định/trạng thái dùng chung `HMI_COLORS` giữa renderer và inspector.
- D3: sao chép/dán kiểu, preset BUTTON/TEXT, nội dung cho widget từng trống tab Thiết kế.

## Hoãn / chưa làm
- D1-09 tách WidgetDesignPanel theo type + test nhất quán; D2-08 test chống hardcode (bỏ test theo yêu cầu).
- D2-09 theme dark theo dự án (cần migration và quyết định sản phẩm).
- D3-02 xem trước trạng thái trên canvas.
- IconControl (D1-08), màu series/lưới chart (D2-06) làm một phần.

## Lưu ý
- Một số test cũ (widget-styles, FigmaDesignSections, DesignerRightSidebar…) có thể cần cập nhật vì class `dark:` đã bỏ và có thêm nút sao chép/dán kiểu.
- Màu trạng thái mặc định đổi nhẹ để thống nhất (ok #22c55e, warn #f59e0b, bad #ef4444).
- `designer.autoLayout.noneHint` thiếu ở cả 3 locale (có từ trước).
- File cũ `DesignSections.tsx` đã xoá; binary rollup Linux còn trong node_modules (.pnpm/rollup@4.64.0).

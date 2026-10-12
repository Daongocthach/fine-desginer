# Báo cáo: sửa chú giải biểu đồ (12/10/2026)

Plan: `chart-legend-ux-plan.md`. Đã làm C0, C1, C2. Các điểm cần chốt trong plan được chọn theo khuyến nghị:
- Chart 1 series mặc định không hiện chú giải, bật công tắc thì hiện.
- Trong designer, click chú giải để chọn series, không ẩn series.
- Pie/Donut mới có sẵn 3 lát.

## Đã làm

| Task | Kết quả | File chính |
|---|---|---|
| C0-01 | Tên series được lưu đúng như gõ, kể cả rỗng. Khi rỗng, chú giải hiện "Chuỗi N"/"Lát N", và ô tên hiện chữ đó làm placeholder. | `widgets/utils/chart-series.utils.ts` (`seriesLabel`) |
| C0-02 | `chartLegendSettings`: công tắc chú giải có tác dụng cả khi chỉ có 1 series. Chart cũ không đổi hình ảnh. | như trên |
| C0-03 | Đổi tên, màu… chỉ ghi `config.series`, mỗi field là 1 bước undo. Đổi tag ghi config và bindings trong 1 lần update. `onConfigChange` nhận thêm tham số `{ historyGroup }`. | `WidgetDesignPanel.tsx` (`ChartDesign`), `DesignerInspector.tsx`, `WidgetPropertyPanel.tsx` |
| C0-04 | Thêm key i18n `widgets.chart.*`, `designer.inspector.series.*`, `designer.inspector.legend.*` (vi/en/zh). Bỏ `Series N`, `Y-Tag`, `X-Tag`. | `i18n/locales/*.ts` |
| C1-01 | `ChartLegend` và `ChartWithLegend` dùng chung cho 4 renderer. Hỗ trợ vị trí trên/dưới/trái/phải, căn đầu/giữa/cuối, cỡ chữ, màu và hiện giá trị. Thêm `HMI_COLORS.text`. | `widgets/components/ChartLegend.tsx`, `*ChartWidget.tsx`, `chart.types.ts` |
| C1-02 | Thêm mục "Chú giải" trong tab Thiết kế. | `ChartDesign` |
| C1-03 | Hàng series gồm: tay kéo, ô màu (bảng 8 màu cùng ô hex), ô tên rộng và menu ⋯ (ẩn/hiện, nhân bản, lên, xuống, xoá). Dòng tag có nhãn. Có thêm: Enter ở tên cuối để thêm series mới, Alt+↑/↓ để đổi thứ tự. Pie gọi là "Lát". | `inspector/ChartSeriesListEditor.tsx` |
| C1-04 | Chart mới có sẵn `series` thay cho `title` cũ. Pie/Donut có 3 lát 50/30/20. | `palette.constants.ts` |
| C2-01 | Trên canvas, nhấn vào mục chú giải sẽ mở tab Thiết kế, cuộn tới series đó và tô viền hàng trong 1,6 giây. Sự kiện dùng: `FOCUS_CHART_SERIES_EVENT`. | `DesignerCanvas.tsx`, `DesignerRightSidebar.tsx`, `DesignerWorkspace.tsx` |
| C2-02 | Double-click vào mục chú giải để đổi tên tại chỗ: Enter lưu, Esc huỷ, Tab/Shift+Tab sang mục khác, 1 bước undo. | `ChartLegendInlineEditor.tsx` |

Ở Preview và Runtime, click chú giải vẫn ẩn/hiện series như cũ. Bar, Scatter và Pie nay cũng làm được việc này. Lát pie bị ẩn vẫn còn trong chú giải để bật lại.

## Kiểm tra

Mã nguồn được chép sang thư mục Linux riêng, cài bằng `npm ci` để chạy test, vì `node_modules` trong repo là bản macOS.
- `tsc --noEmit`: không có lỗi ở file đã sửa. Có lúc thấy lỗi tạm ở `TableGridEditorDialog.tsx`, do người khác đang sửa, không liên quan.
- `vitest run`: 132 file, 1203 test, tất cả pass. Test mới gồm:
  - `chart-series.utils.test.ts`: 3 test;
  - `chart-widgets.test.tsx`: 5 test chú giải;
  - `inspector/ChartDesign.test.tsx`: 7 test;
  - `DesignerCanvas.test.tsx`: 3 test chú giải.
- eslint và prettier: không có lỗi mới ở các file đã sửa.
- Ảnh chụp: `chart-legend-screens/canvas.png`, `chart-legend-screens/inspector.png`.

## Lưu ý

- Chưa chạy `npm run build` trên máy macOS.
- Đã để lại bản build preview tạm trong `designer-web/node_modules/.cache/chart-legend-preview/`. Có thể xoá.

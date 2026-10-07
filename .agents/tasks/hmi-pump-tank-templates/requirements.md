# Requirements — Bộ template HMI “Hệ thống bơm & bồn nước”

> Tài liệu yêu cầu (không phải thiết kế). Mọi lựa chọn cơ chế triển khai được để lại cho bước design; các điểm cần quyết định được ghi ở §7 (Câu hỏi mở).
> Nguồn yêu cầu: tin nhắn gốc của người dùng (bản đầy đủ, tiếng Việt). Nếu tài liệu này mâu thuẫn với tin nhắn gốc, tin nhắn gốc thắng.

## 0. Giả định và giới hạn đầu vào

- A1. **Không có ảnh tham chiếu.** Người dùng nhắc “ảnh đính kèm” nhưng không có ảnh nào được cung cấp. Toàn bộ yêu cầu bố cục/màu sắc dựa trên mô tả chữ. **Độ giống ảnh không kiểm chứng được**; báo cáo bàn giao phải ghi rõ điều này và không tuyên bố “giống ảnh”.
- A2. “Template” trong yêu cầu = khối giao diện tái sử dụng được chèn vào màn hình qua cơ chế sẵn có của designer, chỉnh được kích thước/màu/tiêu đề/binding qua inspector, không phải sửa source.
- A3. “Preview” = route `/preview/:screenId` (`designer-web/src/constants/routes.ts:31`); “runtime” = `RuntimeShell` (`designer-web/src/pages/RuntimePage.tsx`, build runtime riêng `src/runtime/`); “designer” = canvas soạn thảo (kể cả simulator `DesignerSimulatorProvider`).
- A4. Working tree đang có nhiều thay đổi chưa commit của người dùng ở đúng các file liên quan (ví dụ `palette.constants.ts`, `DataWidgets.tsx`, `IndustrialWidgets.tsx`, `LineChartWidget.tsx`, `DashboardWidgets.tsx`, `screens.service.ts`, `builtins.ts`, xem `baseline-git-status.txt`). Các thay đổi đó phải được giữ nguyên.

## 1. Summary

Tạo 12 template HMI tái sử dụng (SystemHeader, MainNavigation, SectionPanel, MetricCard, SystemStatusPanel, DailySummaryPanel, PumpStatusCard, WaterTank, SensorReadout, FlowTrendPanel, ActiveAlarmPanel, RecentEventsPanel) và một màn hình mẫu 1680 × 945 ghép chúng thành trang “Hệ thống bơm & bồn nước” theo phong cách SCADA công nghiệp. Template phải dựa trên cơ chế template/widget/binding/điều hướng hiện có, hiển thị đúng ở designer, preview và runtime, không bao giờ trình bày dữ liệu giả như dữ liệu thật ở runtime, và phải nêu rõ phần nào dùng được ngay, phần nào thiếu API/cần nâng cấp widget.

## 2. Bối cảnh hiện trạng (đã kiểm tra trong source)

Các cơ chế bên dưới là thứ phải tái sử dụng; bước design chọn kết hợp cụ thể.

| Cơ chế | Vị trí | Ghi chú liên quan |
|---|---|---|
| Widget registry dùng chung designer/preview/runtime | `designer-web/src/features/widgets/components/widget-registry.ts`, `WidgetRenderer.tsx`, `RuntimeWidgetCanvas.tsx` | Bound values ghi đè config (`WidgetRenderer.tsx`: `effectiveConfig = {...config, ...boundValues}`), nên mọi key config renderer đọc đều bind được. |
| Palette + layout template dựng sẵn (FE) | `designer/constants/palette.constants.ts`, `designer/constants/layout-templates.constants.ts` (`TEMPLATE_SYMBOL_PREFIX = 'template:'`, 11 key như `headerBar`, `kpiRow`, `trendAlarm`), `designer/utils/layout-templates.utils.ts` (builder theo `t()`) | Cơ chế “template” có sẵn phía FE: sinh cây widget, text qua i18n lúc chèn. |
| Project symbols (component theo dự án) | DB `project_symbols` (migration 020), `designer/utils/symbol.utils.ts` (`SymbolDefinition`, placeholder `{{tag.name}}`…), `SaveSymbolDialog`, `useProjectSymbols` | Lưu nhóm widget per-project, chèn từ palette. |
| Component library phía server (template HTML/SVG có manifest props/bindable) | DB `component_definitions`/`component_versions` (migration 021), `designer-server/src/hmi-core/{types,template}.ts`, `modules/hmi/hmi.controller.ts` (`/components`, `/components/resolve`, publish) | Có ngôn ngữ template an toàn (`{{expr}}`, `fd-if`, `fd-style-*`, `fd-chart`, `fd-table`), `PropSpec.bindable`, `sampleStates`. **FE hiện không gọi các endpoint này** (grep `designer-web/src` = 0 kết quả); FE vẫn lưu qua `PUT /screens/:id/design`. |
| Widget HTML tùy chỉnh | `HTML` type, `htmlSource`/`htmlAssetId`/`scriptAssetId`, `project-code/components/LinkedCodeWidget.tsx`, `sandbox-document.utils.ts` | Render trong iframe sandbox, giá trị đẩy qua `postMessage`, gán vào node `[data-value]`. |
| Binding tag | `widget_bindings` (`property`, `READ/WRITE/TWO_WAY`, `config` transform), `designer/utils/binding.utils.ts`, `widgets/utils/binding-values.utils.ts` | Giá trị tag gồm `value`, `quality`, `timestamp`, `datasourceId` (`tags/types/tag-value.types.ts`); snapshot có `errors[]` theo datasource. |
| Điều hướng | Action `NAVIGATE_SCREEN`/`OPEN_POPUP` (`widgets/utils/widget-actions.utils.ts`), `NAVIGATION_BUTTON.targetScreenId`, `RuntimeShell.navigateToScreen` → `paths.runtime(projectId, screenId)` | Điều hướng theo screenId, không theo URL. |
| Ảnh theo trạng thái | `IMAGE_CHANGER` (`config.states[{value, src, alt}]`, `ImageWidget.tsx`) | Không có inspector riêng (legacy panel); bị ẩn khỏi palette theo plan S3-01. |
| Bồn | `TANK` (`IndustrialWidgets.tsx` `TankWidget`) | Chỉ một hình dạng; **khi không có giá trị, fallback `config.value` hoặc 60** → vi phạm yêu cầu “—”. |
| Số liệu | `NUMERIC_VALUE` (`DashboardWidgets.tsx`) | **Fallback `?? 0`** khi không có dữ liệu → vi phạm yêu cầu “không thay bằng 0”. |
| Xu hướng | `REALTIME_TREND` → `LineChartWidget` | **Một series**, lịch sử chỉ là `useState` trong phiên; runtime không dữ liệu → `ChartNoData`; designer hiện điểm mẫu kèm `SampleDataBadge`. |
| Cảnh báo | `ALARM_LIST`, `ALARM_INFO` (`DataWidgets.tsx`) | Không có nguồn alarm; runtime hiện `widgets.alarmList.noSource`, designer hiện mẫu kèm badge “Dữ liệu mẫu”. |
| Backend alarm/event/historian | — | **Không tồn tại** (không có model Prisma/module; plan widget-sprints D15: HOÃN). `features/system/mocks/audit-log.mock.ts` là mock của trang quản trị, không phải nguồn sự kiện runtime. |
| Trạng thái kết nối ở runtime | `TagValueSnapshotResponse.errors` theo datasource; `/runtime/:projectId/state` (trạng thái project) | Không có tín hiệu riêng “PLC / OPC UA / Database online”; health hệ thống chỉ có ở trang admin designer. |
| Người dùng runtime | `runtime-session.store.ts` (`user: RuntimeUser`) | Có thể có tên tài khoản runtime khi project bật runtime auth. |
| Localization | App: `i18n/locales/{vi,en,zh}.ts`, `widgets.defaults.<TYPE>.*`; nội dung dự án: project localization (migration 014, `WidgetTranslation`) | Text mặc định chèn từ template dịch theo locale app lúc chèn; text người dùng nhập thuộc localization dự án. |
| Kích thước màn hình | `screens.width/height` (migration 004), `SCREEN_SIZE_MIN/MAX` | 1680 × 945 cần nằm trong giới hạn (bước design xác nhận). |

## 3. Functional Requirements

### 3.1 Yêu cầu chung cho mọi template

- FR-G1. Template được cung cấp qua **một** cơ chế template/symbol/component đã có (§2); không tạo hệ thống template song song, registry thứ hai hoặc bảng DB mới chỉ để chứa template. (Cơ chế cụ thể: câu hỏi mở Q1.)
- FR-G2. Ưu tiên ghép từ widget có sẵn. Phần cần HTML/CSS/SVG tùy chỉnh phải render qua một cơ chế đã hiển thị được ở cả designer, preview và runtime (bao gồm build runtime riêng `npm run build:runtime`).
- FR-G3. Sau khi chèn, người dùng chỉnh được bằng inspector (không sửa source): vị trí/kích thước, màu (nền, viền, chữ, màu trạng thái), tiêu đề/nhãn, binding tag của từng giá trị động.
- FR-G4. Nội dung mẫu (tiêu đề, nhãn) bằng tiếng Việt khi locale `vi`; mọi text mặc định đi qua i18n với key đủ cho `vi`, `en`, `zh`. Text sau khi chèn là dữ liệu dự án và dịch qua localization dự án.
- FR-G5. Quy ước màu ngữ nghĩa thống nhất cho mọi template: xanh dương = nước/thao tác chính; xanh lá = hoạt động/tốt; xám = dừng; đỏ = lỗi; vàng = cảnh báo. Các màu này cấu hình được.
- FR-G6. Typography: giá trị nổi bật, đơn vị nhỏ hơn giá trị.
- FR-G7. **Trạng thái dữ liệu bắt buộc** cho mọi giá trị động:
  - Chưa cấu hình binding/nguồn → hiển thị “—” (hoặc thông báo “chưa cấu hình nguồn” với bảng/biểu đồ), **không** hiện 0, không hiện giá trị mặc định của config như dữ liệu thật.
  - Có binding nhưng chưa có giá trị hoặc quality không tốt/datasource lỗi → trạng thái “mất kết nối/không có dữ liệu” phân biệt được với giá trị hợp lệ.
  - Có giá trị hợp lệ → hiển thị giá trị đã định dạng theo locale và số chữ số thập phân cấu hình.
- FR-G8. **Không mặc định trạng thái tốt**: không có trạng thái “Online”, “RUNNING”, “Bình thường”… hiển thị khi chưa có dữ liệu.
- FR-G9. Dữ liệu demo (nếu có) chỉ xuất hiện ở designer/preview, luôn kèm dấu hiệu nhìn thấy được (ví dụ `SampleDataBadge` hiện có), và **không bao giờ** hiện ở runtime (FR-S5).
- FR-G10. Control tương tác (nút “Xem tất cả”, mục điều hướng) có accessible name và dùng được bằng bàn phím ở runtime.

### 3.2 Từng template

Mỗi template liệt kê: (a) thuộc tính cấu hình, (b) binding, (c) trạng thái bắt buộc.

**T1. SystemHeader**
- (a) logo (asset/ảnh hoặc icon), tên hệ thống, mô tả nhà máy, nhãn 3 kết nối (mặc định “PLC”, “OPC UA”, “Database”), màu nền (mặc định navy), màu chữ, chiều cao (mặc định ~76px), hiện/ẩn từng khối bên phải.
- (b) trạng thái kết nối PLC, OPC UA, Database (mỗi cái một nguồn riêng); số cảnh báo; tên người vận hành; ngày giờ (đồng hồ hệ thống của client là chấp nhận được).
- (c) mỗi kết nối có 3 trạng thái hiển thị khác nhau: online, offline, chưa có dữ liệu. Không có nguồn → “chưa có dữ liệu”, không phải Online. Số cảnh báo không có nguồn → “—”. Tên người dùng không có nguồn → để trống hoặc “—”, không bịa tên.

**T2. MainNavigation**
- (a) danh sách mục cấu hình được (thêm/bớt/sắp xếp); mỗi mục: icon, nhãn, `screenId` đích; mục đang hoạt động; màu nền sidebar (navy), màu mục active (nền xanh dương, chữ trắng); chiều rộng (mặc định ~188px). Mặc định 7 mục: Tổng quan, Thiết bị, Xu hướng, Cảnh báo, Lịch sử, Báo cáo, Cài đặt.
- (b) badge số lượng của mục Cảnh báo (nguồn số cảnh báo); mục active có thể cấu hình tĩnh (theo màn hình đang mở).
- (c) mục chưa gán `screenId` hiển thị rõ là chưa cấu hình và không điều hướng (không link giả, không URL hard-code). Badge không có nguồn → ẩn hoặc “—”, không hiện 0 giả.
- Điều hướng phải dùng action/cơ chế screen hiện có (`NAVIGATE_SCREEN`/`targetScreenId`).

**T3. SectionPanel**
- (a) tiêu đề, icon (tùy chọn), nút “Xem tất cả” (bật/tắt, đích điều hướng), nội dung phụ bên phải (text tùy chọn), padding, radius, màu nền (trắng), viền (mảnh), màu/cỡ chữ tiêu đề.
- (b) nội dung phụ bên phải có thể bind (ví dụ ngày, số lượng) — tùy chọn.
- (c) nút “Xem tất cả” chưa có đích → không điều hướng giả (ẩn hoặc vô hiệu hóa).
- Phải dùng được làm khung chứa cho sơ đồ, thông số, trạng thái, bảng (các widget/template khác đặt bên trong).

**T4. MetricCard** (4 biến thể: Lưu lượng vào, Lưu lượng ra, Mức bồn, Áp suất)
- (a) icon, tên chỉ số, đơn vị, số chữ số thập phân, màu icon/giá trị, màu trạng thái (ngưỡng/điều kiện, nếu có).
- (b) giá trị; tùy chọn: trạng thái/màu trạng thái.
- (c) chưa có dữ liệu → “—” (không 0); mất kết nối phân biệt được.
- Mỗi biến thể có icon, nhãn, đơn vị mặc định phù hợp (ví dụ m³/h, %, bar — design xác nhận).

**T5. SystemStatusPanel**
- (a) danh sách dòng cấu hình được (thêm/bớt/đổi nhãn/đơn vị); mặc định: Chế độ hoạt động, Trạng thái, Số bơm hoạt động, Tổng lưu lượng hôm nay, Thời gian chạy hôm nay; quy tắc màu nền theo giá trị (map giá trị → màu/nhãn) cho dòng trạng thái.
- (b) binding riêng cho từng giá trị dòng.
- (c) dòng không có dữ liệu → “—”, không nền màu “tốt”. Giá trị không khớp quy tắc nào → hiển thị trung tính.

**T6. DailySummaryPanel**
- (a) tiêu đề, ngày thống kê, các dòng (mặc định: Tổng nước cấp, Thời gian chạy bơm, Số lần khởi động, Số cảnh báo), đơn vị và màu riêng từng dòng; giá trị căn phải.
- (b) binding riêng cho từng giá trị; ngày thống kê từ nguồn hoặc cấu hình.
- (c) chỉ hiển thị số do nguồn cung cấp; **template không tự tính tổng/đếm theo ngày**. Không có nguồn → “—”.

**T7. PumpStatusCard** (hai phần tách rời: hình thiết bị và thông số)
- (a) tên bơm; ảnh theo trạng thái (RUNNING/STOPPED/FAULT) qua `IMAGE_CHANGER` hoặc cơ chế tương đương có sẵn; nhãn/màu badge; đơn vị rpm, A, bar; số thập phân.
- (b) trạng thái bơm (map giá trị tag → RUNNING/STOPPED/FAULT); tốc độ; dòng điện; áp suất ra.
- (c) trạng thái không có dữ liệu → badge trung tính “không có dữ liệu” (không mặc định RUNNING hay STOPPED); thông số thiếu → “—”.
- Phần hình và phần thông số đặt độc lập được trên sơ đồ.
- Nếu không có asset ảnh bơm phù hợp: dùng SVG đơn giản và ghi rõ trong bàn giao đây là **asset thay thế**.

**T8. WaterTank** (2 biến thể: bể chữ nhật, bồn trụ đứng)
- (a) nhãn thiết bị, mã cảm biến, đơn vị, min, max, số thập phân, hiện/ẩn thang đo, màu chất lỏng/thân bồn/chữ.
- (b) mức nước (giá trị); tùy chọn: màu chất lỏng.
- (c) chiều cao vùng chất lỏng tỉ lệ với (value − min)/(max − min), kẹp trong [0, 100%]; không có dữ liệu → giá trị “—” và **không** vẽ mức giả (không dùng 60/65/0 làm mức hiển thị); max ≤ min → không vẽ mức và không crash.
- Không dùng một ảnh tĩnh duy nhất cho cả bồn nếu làm mất khả năng thay đổi mức.

**T9. SensorReadout** (biến thể: lưu lượng, áp suất, mức nước)
- (a) mã cảm biến (trên), đơn vị, số thập phân, màu ô (navy), màu chữ.
- (b) giá trị; chất lượng dữ liệu (quality của tag hoặc binding trạng thái riêng).
- (c) 3 trạng thái nhìn thấy được: dữ liệu tốt, mất kết nối, cảnh báo; chưa có dữ liệu → “—”.
- Kích thước nhỏ, đặt độc lập trên đường ống.

**T10. FlowTrendPanel**
- (a) tiêu đề “Xu hướng lưu lượng”, 2 series (Lưu lượng vào, Lưu lượng ra) với tên/màu từng series, legend, trục thời gian, đơn vị, tooltip, min/max/auto scale.
- (b) mỗi series một tag.
- (c) runtime không có dữ liệu → trạng thái “Chưa có dữ liệu”; không hiện điểm mẫu như dữ liệu runtime. Designer/preview có thể hiện mẫu kèm nhãn mẫu.
- Bắt buộc ghi nhận giới hạn chart hiện tại (một series, không có lịch sử lưu trữ). Nếu chưa hỗ trợ nhiều series/lịch sử: tách rõ phần template hiển thị (khung, legend, trục, tooltip) với phần cần nâng cấp, và liệt kê trong bàn giao.

**T11. ActiveAlarmPanel**
- (a) tiêu đề, các cột Thời gian, Thiết bị, Mô tả, Mức độ; nhãn/màu badge mức độ cao/trung bình/thấp; hiện số lượng; nút “Xem tất cả” (đích screenId).
- (b) nguồn danh sách cảnh báo; số lượng cảnh báo.
- (c) 4 trạng thái phân biệt: chưa cấu hình nguồn, đang tải, không có cảnh báo, lỗi. Tận dụng `ALARM_LIST` nếu phù hợp. Dữ liệu mẫu chỉ ở designer/preview và có nhãn mẫu; không bao giờ trình bày như cảnh báo thực.

**T12. RecentEventsPanel**
- (a) tiêu đề, các cột Thời gian, Sự kiện, Chi tiết, Người dùng; nút “Xem tất cả”.
- (b) nguồn danh sách sự kiện (nguồn được hệ thống hỗ trợ).
- (c) 3 trạng thái: rỗng, đang tải, lỗi; cộng thêm “chưa cấu hình nguồn” khi không có nguồn nào (nhất quán với T11). Không dùng `audit-log.mock.ts` hay dữ liệu mẫu như sự kiện thực ở runtime.

### 3.3 Màn hình mẫu

- FR-S1. Tạo một màn hình mẫu “Hệ thống bơm & bồn nước” kích thước 1680 × 945, ghép **từ chính các template ở §3.2** (không vẽ lại riêng).
- FR-S2. Bố cục: header (~76px) trên cùng toàn chiều rộng; sidebar (~188px) bên trái phần còn lại; nền trang xám xanh nhạt; vùng nội dung gồm 3 hàng:
  - Hàng 1: sơ đồ công nghệ trong SectionPanel: bể nước thô (WaterTank chữ nhật) → hai bơm song song (2 × PumpStatusCard) → bồn nước sạch (WaterTank trụ đứng) → đầu ra sản xuất; có đường ống và SensorReadout trên đường ống.
  - Hàng 2: 4 MetricCard, SystemStatusPanel, DailySummaryPanel.
  - Hàng 3: FlowTrendPanel, ActiveAlarmPanel, RecentEventsPanel.
- FR-S3. MainNavigation trên màn hình mẫu có mục “Tổng quan” active; các mục khác trỏ tới screenId thật nếu tồn tại, nếu không thì hiển thị trạng thái chưa cấu hình (FR T2-c).
- FR-S4. Cách màn hình mẫu được cung cấp (layout template dựng sẵn chèn vào màn hình, symbol, seed, hay tạo qua UI) là câu hỏi mở Q7; **không được chạy seed/ghi DB trên môi trường chưa xác định**.
- FR-S5. Dữ liệu demo cho màn hình mẫu được tách riêng khỏi cấu hình runtime: runtime (kể cả release đã publish) không đọc/hiển thị dữ liệu demo; mọi khối chưa có nguồn thực hiển thị trạng thái rõ ràng (§3.1 FR-G7).

### 3.4 Bàn giao

- FR-D1. Danh sách thuộc tính cấu hình và binding thực tế của từng template (tên property đúng như trong inspector/config).
- FR-D2. Bảng “dùng được ngay” vs “thiếu API / cần nâng cấp widget”, ít nhất bao phủ: trạng thái kết nối PLC/OPC UA/Database, số cảnh báo, tên người dùng, xu hướng nhiều series + lịch sử, nguồn cảnh báo, nguồn sự kiện, thống kê ngày, asset ảnh bơm.
- FR-D3. Báo cáo chính xác lệnh kiểm tra đã chạy và kết quả; bước chưa chạy phải nêu lý do.
- FR-D4. Không commit, push, deploy, publish release.

## 4. Non-Functional Requirements

- NFR-1. Tương thích designer/preview/runtime (bao gồm build runtime riêng); không import UI designer vào `src/runtime/`.
- NFR-2. Tuân thủ `AGENTS.md` các package bị sửa: TypeScript strict, không `any`/`@ts-ignore`, shadcn/ui + Tailwind cho UI app, i18n đủ 3 locale, npm (web) / pnpm (server).
- NFR-3. HTML/SVG tùy chỉnh (nếu dùng) phải đi qua cơ chế có kiểm soát sẵn có (iframe sandbox của `HTML` widget hoặc template allow-list của hmi-core); không `innerHTML` trực tiếp, không script nội tuyến mới, không link `<a>` giả.
- NFR-4. Hiệu năng: màn hình mẫu (~50–100 widget) không gây re-render toàn màn hình mỗi lần poll giá trị (giữ cơ chế memo hiện có của `RuntimeShell`).
- NFR-5. Thay đổi hành vi widget dùng chung (ví dụ bỏ fallback 0/60) không được làm hỏng màn hình hiện có ngoài phạm vi chấp nhận; nếu thay đổi hành vi hiển thị của widget đã có, phải có test hồi quy và được ghi trong bàn giao.
- NFR-6. Nếu đổi API/DB contract: lần đủ luồng FE type/service → controller/DTO → Prisma/migration (cặp SQL độc lập + Prisma) → tài liệu `database/docs`; không apply migration, không seed.

## 5. Acceptance Criteria

Chung
1. 12 template xuất hiện và chèn được từ designer qua đúng một cơ chế template sẵn có; không có registry/bảng template mới song song (review code).
2. Mỗi template sau khi chèn đổi được kích thước, màu, tiêu đề và binding chỉ qua inspector; lưu, tải lại màn hình vẫn giữ giá trị.
3. Với locale `vi`, text mặc định là tiếng Việt; `en.ts` và `zh.ts` có đủ key tương ứng (type-check `TranslationResource` pass).
4. Với mọi giá trị động không có binding: designer, preview và runtime hiển thị “—” (bảng/biểu đồ: thông báo chưa cấu hình nguồn); test đơn vị khẳng định không render “0” hoặc giá trị config mặc định thay cho “—”.
5. Không template nào hiển thị “Online”, “RUNNING” hay trạng thái tốt khi không có dữ liệu (test cho T1, T7, T5, T9).
6. Ở runtime, không có `SampleDataBadge`/dữ liệu mẫu nào được render (test runtime cho T10, T11, T12 và màn hình mẫu).

Từng template
7. T1: mỗi kết nối render đúng 3 trạng thái online/offline/chưa có dữ liệu theo nguồn; không nguồn → “chưa có dữ liệu”.
8. T2: click/Enter trên mục có `screenId` gọi điều hướng screen hiện có tới đúng screenId; mục không có `screenId` không điều hướng và có chỉ báo chưa cấu hình; mục active có nền xanh dương chữ trắng; badge Cảnh báo hiển thị số từ nguồn, ẩn/“—” khi không có nguồn.
9. T3: bật/tắt icon, nút “Xem tất cả”, nội dung phụ; đổi padding/radius/nền/viền/tiêu đề phản ánh ngay trên canvas; widget đặt bên trong vẫn chọn/sửa được.
10. T4: 4 biến thể chèn được với nhãn/đơn vị/icon riêng; giá trị 12.345 với decimals = 1 hiển thị “12,3” (locale vi); không dữ liệu → “—”.
11. T5: mỗi dòng bind riêng; giá trị trạng thái khớp quy tắc → nền màu tương ứng; không dữ liệu → “—” nền trung tính; thêm/bớt dòng qua cấu hình.
12. T6: hiển thị tiêu đề + ngày; giá trị căn phải, có đơn vị, màu riêng; không có code tính tổng/đếm theo ngày trong template (review); không nguồn → “—”.
13. T7: giá trị tag map đúng sang RUNNING (xanh lá)/STOPPED (xám)/FAULT (đỏ) và đổi ảnh theo trạng thái; không dữ liệu → trạng thái trung tính; phần hình và phần thông số di chuyển độc lập; nếu dùng SVG thay thế, bàn giao ghi rõ.
14. T8: với min = 0, max = 200, value = 50 → vùng chất lỏng cao 25%; value ngoài khoảng bị kẹp 0%/100%; không dữ liệu → không vẽ mức và hiện “—”; max ≤ min không lỗi; có cả 2 biến thể; thang đo bật/tắt được.
15. T9: 3 biến thể; quality tốt/mất kết nối/cảnh báo cho 3 hiển thị khác nhau; không dữ liệu → “—”.
16. T10: khung có tiêu đề, legend 2 series, trục thời gian, đơn vị, tooltip (hoặc vị trí dành cho phần chưa hỗ trợ, có ghi rõ); runtime không dữ liệu → “Chưa có dữ liệu”; bàn giao liệt kê giới hạn nhiều series/lịch sử.
17. T11: render đúng 4 trạng thái chưa cấu hình nguồn / đang tải / không có cảnh báo / lỗi (test từng trạng thái mà cơ chế nguồn hỗ trợ; trạng thái không thể xảy ra do thiếu nguồn phải được ghi trong bàn giao); badge mức độ đúng màu; số lượng và nút “Xem tất cả”.
18. T12: render trạng thái chưa cấu hình nguồn / rỗng / đang tải / lỗi theo cùng quy tắc như T11; có nút “Xem tất cả”.

Màn hình mẫu
19. Tồn tại một màn hình 1680 × 945 có header ~76px, sidebar ~188px và 3 hàng nội dung đúng thứ tự §3.3 FR-S2, dựng từ các template.
20. Mở màn hình mẫu ở preview: các khối có demo hiển thị nhãn mẫu; ở runtime: không có dữ liệu demo, khối không nguồn hiện trạng thái rõ ràng.
21. Không có seed/ghi DB nào chạy trên môi trường chưa xác định để tạo màn hình mẫu.

Kiểm tra và bàn giao
22. `designer-web`: `npm run validate`, `npm test`, `npm run build` (và `npm run build:runtime` nếu chạm runtime) pass; nếu sửa `designer-server`: `pnpm test`, `pnpm build` pass; kết quả ghi đúng trong báo cáo.
23. `git diff` không đụng/hoàn tác các thay đổi có sẵn trong `baseline-git-status.txt` ngoài phần cần thiết (phần sửa chung file phải giữ nguyên hunk của người dùng); không commit/push.
24. Báo cáo có bảng thuộc tính/binding cho 12 template và bảng “dùng ngay / thiếu API / cần nâng cấp” (FR-D2), và câu ghi rõ không kiểm chứng được độ giống ảnh (A1).

## 6. Out of Scope

- Xây backend alarm (ngưỡng, engine, ack), historian/lưu trữ lịch sử tag, nguồn nhật ký sự kiện runtime, tổng hợp thống kê theo ngày (plan widget-sprints D15 đang HOÃN). Chỉ mô tả phần thiếu, trừ khi bước design chứng minh cần một thay đổi nhỏ và người dùng chấp thuận.
- API health “Database/PLC/OPC UA” mới cho runtime (chỉ ghi nhận là thiếu nếu không suy ra được từ cơ chế sẵn có).
- Thiết kế đồ họa asset ảnh bơm chuyên nghiệp (chỉ SVG thay thế).
- Responsive cho màn hình mẫu ngoài kích thước 1680 × 945.
- Các trang đích khác của sidebar (Thiết bị, Xu hướng, Lịch sử, Báo cáo, Cài đặt).
- Commit, push, deploy, publish release, chạy migration/seed.
- Refactor widget registry/inspector theo kế hoạch Sprint 4 (ngoài phần tối thiểu cần cho template).

## 7. Câu hỏi mở (bước design phải chốt, ghi lý do)

- Q1. **Cơ chế template nào là “sẵn có” để dùng?** Có ba ứng viên: (a) layout template dựng sẵn FE (`template:<key>`, `layout-templates.utils.ts`) — có i18n lúc chèn, nhưng là code FE; (b) project symbols (`project_symbols`) — per-project, cần dữ liệu DB; (c) component library server (`component_definitions` + hmi-core template/manifest) — có `PropSpec.bindable`/`sampleStates` nhưng FE chưa tích hợp, dùng nó tức là phải dựng phần FE còn thiếu. Phải chọn một (hoặc kết hợp có lý do), đảm bảo không thành “hệ thống song song”.
- Q2. **Template ghép (header, panel nhiều dòng, bảng) cấu hình ra sao** khi inspector hiện tại sửa từng widget con: cấu hình ở mức widget con (sau khi chèn là nhóm widget thường) có đủ đáp ứng “thay đổi danh sách mục/dòng không sửa source” không, hay cần widget type mới (ảnh hưởng `widget_definitions` + migration + `LEGACY_NATIVE_TYPES`)?
- Q3. **“—” khi không có dữ liệu** mâu thuẫn với fallback hiện có của `NUMERIC_VALUE` (`?? 0`), `TANK` (60), `QUALITY_DISPLAY` (0). Sửa hành vi widget dùng chung (ảnh hưởng màn hình hiện có) hay thêm cấu hình/biến thể chỉ cho template?
- Q4. **Trạng thái kết nối PLC/OPC UA/Database ở runtime**: không có tín hiệu riêng. Có thể suy từ `errors[]` theo datasource và `quality`, hoặc bind tag trạng thái do PLC cung cấp; “Database” không có nguồn runtime. Chốt nguồn hợp lệ cho từng ô, và ô nào sẽ luôn “chưa có dữ liệu”.
- Q5. **Số cảnh báo và tên người vận hành**: số cảnh báo không có nguồn (không có alarm backend) — chỉ bind tag? Tên người dùng lấy từ phiên runtime (`runtime-session.store`) khi bật runtime auth, và hiển thị gì ở designer/preview/runtime không auth?
- Q6. **FlowTrendPanel nhiều series + lịch sử**: `LineChartWidget` chỉ một series, lịch sử trong phiên. Nâng cấp widget lên 2 series (phạm vi?), dùng 2 chart chồng nhau, hay chỉ dựng khung + ghi rõ phần thiếu? Có phụ thuộc/ xung đột với S4-07 (trend buffer) chưa làm không?
- Q7. **Màn hình mẫu được bàn giao dưới dạng gì**: layout template full-screen chèn vào màn hình bất kỳ, symbol, file JSON import, hay một screen tạo qua API trên project cụ thể? Nếu cần ghi DB thì môi trường/project nào được phép?
- Q8. **Tách dữ liệu demo**: dùng cơ chế sẵn có nào (`SampleDataBadge` + `runtime` flag, simulator của designer, `manifest.sampleStates`)? Demo lưu ở đâu để chắc chắn không vào release runtime?
- Q9. **Nguồn ActiveAlarmPanel/RecentEventsPanel**: không có nguồn alarm/event. `ALARM_LIST` chỉ nhận `config.rows` tĩnh; dùng `TAG_TABLE`/binding JSON tag làm nguồn tạm có chấp nhận không? Nếu không có nguồn, các trạng thái “đang tải”/“lỗi” không thể xảy ra thực tế — chấp nhận chỉ cài đặt UI cho các trạng thái đó và ghi là cần API?
- Q10. **Ảnh theo trạng thái cho bơm**: `IMAGE_CHANGER` cần ảnh (asset) và không có inspector riêng, đang bị ẩn khỏi palette; có thể thay bằng `PUMP`/`ICON` symbol SCADA có màu theo trạng thái. Chọn cơ chế nào là “tương đương sẵn có”, và có cần project asset upload cho SVG thay thế không?
- Q11. **WaterTank 2 biến thể + thang đo**: `TANK` chỉ có một hình, không có thang đo, không đọc `label`/`sensorCode`. Mở rộng `TANK` (variant) hay dựng bằng HTML/SVG template?
- Q12. **DailySummaryPanel “ngày thống kê”**: lấy từ tag, từ cấu hình tĩnh, hay ngày hiện tại của client (lưu ý: ngày client không đảm bảo khớp kỳ của số liệu nguồn)?
- Q13. **Giới hạn kích thước màn hình**: xác nhận 1680 × 945 nằm trong `SCREEN_SIZE_MIN/MAX` và có preset/tùy chỉnh phù hợp.
- Q14. **Phân quyền**: nếu chọn component library server (Q1-c), thao tác tạo/publish cần quyền `components.manage`/`components.publish`; có cần cho người dùng không phải ADMIN/ENGINEER không?

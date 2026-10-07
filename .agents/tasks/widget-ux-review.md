# Rà soát UX toàn bộ widget — FINE Designer

> Chỉ đọc code trên working tree hiện tại (có cả thay đổi chưa commit trong `designer-web/`). Không sửa file, không chạy app trong trình duyệt (có dev server :5173 nhưng step này không có công cụ browser), không đụng DB. Mọi kết luận về hành vi runtime đều **suy ra từ code**, chưa chạy thử. Nền tảng kiểm kê: `.agents/tasks/widget-inventory.md`, `.agents/tasks/widget-properties-investigation.md`.

## 0. Trả lời ngắn

Vấn đề lớn nhất **không nằm ở việc thiếu property**. Nó nằm ở chỗ **inspector cho cấu hình những thứ không có tác dụng lúc chạy**:

1. **Binding tag chỉ có tác dụng với một property "chính" của widget.** Inspector cho bind `color`, `visible`, `disabled`, `state`, `opacity`… nhưng renderer chỉ nhận `value` (giá trị chính) và hầu hết widget **không đọc** các giá trị bind còn lại (`WidgetRenderer.tsx:53,67-69,113-117`). Thiết bị công nghiệp (MOTOR/PUMP/VALVE/FAN…), TANK, TOGGLE_BUTTON, SLIDER, BUTTON **bỏ qua hoàn toàn** giá trị bind.
2. **Các control nhập liệu không thao tác được ở runtime.** TEXT_INPUT, NUMERIC_INPUT, SLIDER là `readOnly`, SELECT chỉ là `<div>`, còn binding WRITE/TWO_WAY **không bao giờ ghi tag** (`binding-values.utils.ts:100`). Muốn ghi tag thì chỉ có một cách: action CLICK → WRITE_TAG (set/toggle/increment). Action này không có xác nhận và không có giới hạn min/max.
3. **Widget cảnh báo và biểu đồ hiển thị dữ liệu giả ở runtime.** ALARM_LIST/ALARM_INFO là dữ liệu mẫu cố định (backend không có module alarm). CHART/REALTIME_TREND vẽ `SAMPLE_*_POINTS` khi chưa có giá trị. Người vận hành có thể tưởng đó là dữ liệu thật.
4. **Runtime không báo mất kết nối hay chất lượng xấu (bad quality).** `RuntimeShell` không hiện `LiveDataStatusBadge` (chỉ Preview có). Widget cũng không có trạng thái bad/stale riêng, nên giá trị bị đứng mà không ai biết.
5. **Palette gây nhầm lẫn.** Sidebar chỉ có 16 item, còn 29 widget (kể cả toàn bộ thiết bị công nghiệp, LED, GAUGE, TANK, ALARM) bị ẩn. Có nhiều cặp trùng chức năng (RADIO/RADIO_GROUP, GAUGE/LINEAR_GAUGE/PROGRESS_BAR…). "Bar Chart" thực ra vẽ đường. RADIO thả lên được nhưng lưu thì lỗi 404.

Thứ tự ưu tiên đề xuất: **(A) làm cho binding và ghi tag thật sự hoạt động → (B) dữ liệu trung thực ở runtime → (C) gọn palette và preset → (D) inspector dựng từ schema.**

---

## 1. Top 10 cải tiến tác động lớn nhất

| # | Cải tiến | Lý do / bằng chứng | Effort | File chính |
|---|---|---|---|---|
| 1 | **Gộp giá trị bind vào config trước khi render** (`effectiveConfig = {...config, ...boundValues}`), xử lý `visible`/`disabled` ở `WidgetRenderer`. | `WidgetRenderer.tsx:53` chỉ xét `widget.visible` tĩnh. `:75` chỉ xét `config.disabled`. `:113-117` truyền `widget` gốc và `values` riêng, nhưng chỉ ImageWidget (`values.src`) và Chart đọc `values`. `IndustrialWidget`, `TankWidget`, `ToggleButtonWidget`, `SliderWidget`, `ButtonWidget` không đọc `value`/`values` (`IndustrialWidgets.tsx:20,62`, `ControlWidgets.tsx:378,447`, `ButtonWidget.tsx:9`). Hệ quả: bind MOTOR.`state`, TANK.`value`, LED.`color`, TEXT.`color`, BUTTON.`disabled` (property mặc định khi kéo tag vào nút, `binding.utils.ts:18-21`) đều **không có tác dụng**. | M | `widgets/components/WidgetRenderer.tsx`, các `*Widget.tsx`, test `WidgetRenderer.test.tsx` |
| 2 | **Sửa `primaryBindingValue`**: không lấy "giá trị đầu tiên bất kỳ" khi thiếu `value`. | `binding-values.utils.ts:136-144`: nếu TEXT chỉ bind `color`, giá trị `'#ef4444'` thành `value` và TextWidget **in mã màu ra làm chữ** (`TextWidget.tsx:39`). LED chỉ bind `color` thì `Boolean('#…') = true`, nên luôn sáng. | S | `widgets/utils/binding-values.utils.ts` |
| 3 | **Cho phép thao tác control ở runtime**: TWO_WAY/WRITE binding của SWITCH, CHECKBOX, RADIO(_GROUP), SELECT, NUMERIC_INPUT (bàn phím số/keypad), TEXT_INPUT, SLIDER, ROCKER, TOGGLE_BUTTON sẽ gọi `onWriteTag`. | Hiện chỉ `WIDGET_ACTION_WRITE_TAG` của CLICK mới ghi (`WidgetRenderer.tsx:89-95`). Input có `readOnly` (`ControlWidgets.tsx:40,425,461`). Inspector vẫn cho chọn chế độ WRITE/TWO_WAY (`DataBindingPanel.tsx` menu "Chế độ", `InlineTagBinding showMode`), nên người dùng tưởng là đã cấu hình xong. | L | `ControlWidgets.tsx`, `WidgetRenderer.tsx`, `RuntimeWidgetCanvas.tsx`, server `runtime` (kiểm quyền ghi theo binding) |
| 4 | **An toàn khi ghi**: thêm `confirm` (hộp thoại xác nhận), `min/max/step` cho tag hoặc control, chế độ momentary cho PUSH_BUTTON, trạng thái "đang ghi…" và rollback khi lỗi. | `writeTagActionValue` không giới hạn khi `increment` (`widget-actions.utils.ts:33-37`). Schema `Tag` không có min/max kỹ thuật (`schema.prisma:256` chỉ có `access`). Key DB `PUSH_BUTTON.confirm` có sẵn nhưng FE không đọc. Phản hồi hiện chỉ là toast (`useRuntimeData.ts:126-135`). | M | `widget-actions.utils.ts`, `WidgetActionsPanel.tsx`, `useRuntimeData.ts`, tags DTO/schema (migration) |
| 5 | **Trạng thái chất lượng dữ liệu ở runtime**: thêm badge toàn cục trong `RuntimeShell` và viền hoặc mờ cho từng widget khi tag Bad/Stale/không có giá trị (giống TagTable đang làm mờ ô bad, `DataWidgets.tsx:121`). | `RuntimeShell.tsx:242-249` lấy `tagValuesQuery.data` nhưng bỏ qua `error`/`dataUpdatedAt`. `LiveDataStatusBadge` chỉ được dùng ở `PreviewPage.tsx:125`. | S (badge) / M (từng widget) | `RuntimeShell.tsx`, `WidgetRenderer.tsx`, `LiveDataStatusBadge.tsx` |
| 6 | **Bỏ dữ liệu giả ở runtime**: Chart/Trend chỉ hiện sample khi ở designer (`runtime=false`), runtime hiện "Chưa có dữ liệu". ALARM_LIST/ALARM_INFO cần nguồn alarm thật, hoặc tạm ẩn khỏi palette/AI và gắn nhãn "mẫu". | `BarChartWidget.tsx:38`, `LineChartWidget.tsx:46` dùng sample bất kể runtime. `DataWidgets.tsx:51-65` có hàng alarm cố định ("Lò nung nhiệt độ cao"…). `designer-server/src/modules` không có module alarm. | S (chart) / L (alarm thật) | `BarChartWidget.tsx`, `LineChartWidget.tsx`, `DataWidgets.tsx` |
| 7 | **Sắp xếp lại palette**: đưa các widget hữu ích đang bị ẩn lên sidebar (LED, NUMERIC_VALUE, GAUGE, TANK, MOTOR/PUMP/VALVE…, NAVIGATION_BUTTON, DATETIME), gộp các cặp trùng thành "variant", đổi tên đúng hành vi. | `DesignerSidebar.tsx:331` chỉ dùng `DEFAULT_PALETTE` (16 item). `EXTENDED_PALETTE_ITEMS` (29) không xuất hiện. CHART "Bar Chart" vẽ đường vì thiếu `chartType:'bar'` (`palette.constants.ts:202`, `BarChartWidget.tsx:16`). | M | `palette.constants.ts`, `DesignerSidebar.tsx`, locale vi/en/zh |
| 8 | **Sửa RADIO lưu lỗi và default bị rò từ DB** (CHECKBOX hiện "Enabled", ICON SCADA bị tô `#f8fafc`, TAG_TABLE pageSize 20). | Xem inventory §4. `screens.service.ts:215-230,284-292`. | S–M | migration mới (Prisma + `database/migrations`), `screens.service.ts` |
| 9 | **Trình ánh xạ trạng thái (State mapping) trực quan**: một bảng "giá trị → màu/chữ/icon/nhấp nháy/ẩn" cho mỗi widget, thay cho việc bind cùng tag nhiều lần rồi gõ rule dạng text. | Rule hiện nằm trong từng binding (`BindingTransformEditor.tsx:92-182`), ô kết quả là text tự do (placeholder `#ef4444`), không có color picker. Muốn đổi màu theo giá trị phải thêm binding thứ hai vào `color`, mà (theo #1) binding đó hiện không có tác dụng. | M | `BindingTransformEditor.tsx`, component mới `StateMappingEditor`, `binding-values.utils.ts` |
| 10 | **Inspector dựng từ schema** (một registry FE: key, label i18n, kiểu, enum, min/max/unit, group, bindable, writable), bỏ `LegacyDesignPanel`. | Có 2 inspector song song với chất lượng khác nhau (`WidgetPropertyPanel.tsx:52-58`). Legacy thiếu nhiều field (xem §2). Có field inspector ghi nhưng renderer không đọc (LINEAR_GAUGE `trackColor`, TANK `label/min/max`, SLIDER `label`). Bindable list hardcode và lệch (`binding.utils.ts:52-75`). | L | `features/widgets/widget-definitions.ts` (mới), `WidgetPropertyPanel.tsx`, `WidgetDesignPanel.tsx`, `binding.utils.ts`, `palette.constants.ts` |

---

## 2. Bảng từng widget

Ký hiệu: **[P]** có trên sidebar, **[H]** bị ẩn (chỉ có trong extended/DB/registry), **[C]** inspector contextual, **[L]** inspector legacy.

### 2.1 Basic / Layout

| Widget | Vấn đề hiện tại | Cải tiến cụ thể |
|---|---|---|
| TEXT [P][C] | Bind `color` không có tác dụng. Nếu chỉ bind `color` thì chữ hiển thị thành mã màu (#2). DB chèn `color:'#f8fafc'` (đã có workaround). | Áp dụng #1/#2. Thêm preset kiểu chữ (Tiêu đề / Nhãn / Giá trị / Đơn vị). |
| IMAGE [P][C] | Tốt: bind `src` hoạt động (`ImageWidget.tsx:11`). Default 320×180 rỗng, chưa có ảnh mẫu. | Thêm placeholder "Kéo ảnh vào đây" và hỗ trợ dán ảnh từ clipboard. |
| IMAGE_CHANGER [H][L] | Không có editor cho `states[]`, phải sửa JSON. Trùng vai trò với ICON/IMAGE. | Gộp vào IMAGE dưới dạng "Ảnh theo trạng thái" dùng State mapping (#9). |
| ICON (Lucide/SCADA) [P][C] | Hai item cùng type là hợp lý. Nút "xoá màu" bị default DB ghi đè lại. Symbol P&ID có thể bị tô gần trắng sau khi lưu. Bind `color` không có tác dụng. | Sửa leak DB (#8). Hỗ trợ bind màu và state mapping cho symbol (bơm chạy = xanh, lỗi = đỏ). |
| RECTANGLE / ELLIPSE / LINE [H][L] | Không có trên sidebar. Fallback inspector `#1e293b/#64748b` (màu theme tối, `WidgetPropertyPanel.tsx:248-249`). LINE chỉ nằm ngang, không vẽ đường chéo hay polyline. | Thêm nhóm "Hình" vào palette. Đổi fallback sang theme sáng. Cho LINE dùng 2 điểm đầu/cuối. |
| PANEL / GROUP [P / H][C] | GROUP và PANEL cùng renderer (`widget-registry.ts:73`). Người dùng không hiểu khác nhau ở đâu. | Giữ PANEL ("Thẻ/Khung"). GROUP chỉ tạo bằng lệnh Group (Ctrl+G), không nằm trên palette. |
| POPUP [H][L] | Không có trên sidebar. Muốn mở popup phải tạo POPUP rồi gắn action từ nút khác. | Thêm vào nhóm Layout. Thêm nút "Tạo nút mở popup này" ngay trong inspector của POPUP. |
| HTML [H][L] | Inspector design trống (legacy không có nhánh HTML). | Hiện thẳng phần Code trong tab Design. |

### 2.2 Controls

| Widget | Vấn đề hiện tại | Cải tiến cụ thể |
|---|---|---|
| BUTTON [P][C] | Kéo tag vào nút sẽ bind `disabled` (`binding.utils.ts:18-21`), nhưng renderer không đọc giá trị bind nên không có tác dụng. Ô "icon" là text gõ tên Lucide (`WidgetDesignPanel.tsx:442-449`), trong khi ICON có IconPickerDialog. Chỉ có 1 action CLICK. Không có xác nhận. | #1. Dùng lại `IconPickerDialog`. Thêm toggle "Yêu cầu xác nhận" cùng nội dung xác nhận. Gợi ý action ngay khi thả nút ("Nút này làm gì?": Mở màn hình / Mở popup / Ghi tag). |
| PUSH_BUTTON [H][C] | Cùng renderer với BUTTON. Không có chế độ momentary (nhấn ghi 1, nhả ghi 0) dù tên gọi là "Nút nhấn nhả". | Biến thành variant của BUTTON: `behavior: click | momentary | toggle`. Momentary dùng pointerdown/pointerup. |
| TOGGLE_BUTTON [H][L] | Renderer không nhận `value` (`ControlWidgets.tsx:378`), nên bind không đổi trạng thái. Click không tự toggle tag. Legacy không có field màu active. | Gộp thành BUTTON `behavior: toggle`, trong đó bind TWO_WAY tự toggle. |
| SWITCH [P][C] | Default `value:true`, nên khi chưa bind trông như đang BẬT. Muốn công tắc hoạt động phải (1) bind READ `value` và (2) thêm CLICK WRITE_TAG toggle cùng tag ở tab khác. | Một thao tác: bind TWO_WAY thì click tự ghi giá trị ngược lại (#3). Default `false`. Thêm tuỳ chọn xác nhận. |
| ROCKER_BUTTON [H][L] | Inspector legacy không có value/step/unit/min/max. Nút +/− không bấm được. | Gộp vào NUMERIC_INPUT dạng "stepper" (`showStepper`, `step`, `min`, `max`). |
| NUMERIC_INPUT [P][C] | Ở runtime là `readOnly`. Không có min/max/step trong inspector (`WidgetDesignPanel.tsx:660-675`). DB chèn `step` (key chết). | Keypad số cho cảm ứng, validate min/max, Enter để ghi, Esc để huỷ, hiện "giá trị đang chờ ghi". |
| TEXT_INPUT [P][C] | `readOnly` ở runtime. | Cho nhập thật và ghi khi Enter/blur (theo TWO_WAY). |
| SELECT [P][C] | Ở runtime chỉ là `<div>` (`ControlWidgets.tsx:51-65`), không mở được danh sách. | Dùng shadcn `Select` ở runtime và ghi tag khi đổi. Cho phép lấy options từ enum của tag. |
| RADIO [P][C] | Lưu lỗi 404 (không có row DB). Kích thước 40×40 không có label. Có options thì tự thành group (`ControlWidgets.tsx:126`). Default `value:true`. | Bỏ RADIO đơn khỏi palette. Chỉ giữ "Nhóm lựa chọn" (RADIO_GROUP) với 2 option mẫu. |
| RADIO_GROUP [H][C] | Không có trên sidebar dù là dạng đúng. | Đưa lên palette thay RADIO. |
| CHECKBOX [P][C] | Sau khi lưu bị DB chèn `label:'Enabled'`. 40×40 không label. Default `true`. | Thêm label mặc định ("Tuỳ chọn"), kích thước 160×40, default `false`. Sửa leak DB. |
| CHECKBOX_GROUP [H][C] | Không có row DB, không có trên palette. Giá trị là mảng hoặc chuỗi phân tách bằng dấu phẩy, khó bind vào tag PLC. | Hoãn, hoặc hỗ trợ bitmask (mỗi option = 1 bit). |
| SLIDER [H][L] | Không có trên palette. `readOnly`. Không nhận `value` bind (`ControlWidgets.tsx:447-450`). Inspector có `label` nhưng renderer không vẽ. | #1/#3. Ghi khi thả chuột (không ghi liên tục). Hiện min/max. |
| NAVIGATION_BUTTON / POPUP_BUTTON [H][L] | Không có trên palette. Chức năng trùng với BUTTON + action. Có hai cơ chế song song (`targetScreenId` và action, `WidgetRenderer.tsx:82-85`). | Gộp vào BUTTON (preset "Nút chuyển màn hình"). Giữ type cũ để tương thích ngược. |
| LANGUAGE_SELECTOR [H][L] | Inspector không có field riêng (`color`, `iconSize`). | Thêm field. Đưa vào nhóm Navigation. |

### 2.3 Display

| Widget | Vấn đề hiện tại | Cải tiến cụ thể |
|---|---|---|
| NUMERIC_VALUE (KPI) [H][L] | Là widget hiển thị số quan trọng nhất nhưng bị ẩn. Chỉ có khi kéo tag số thả ra canvas trống. | Đưa lên đầu nhóm Display. Thêm ngưỡng cảnh báo (≥ X thì đổi màu) và format số theo locale. |
| LED [H][L] | Bind `state` = `'off'` thì `Boolean('off') = true`, nên đèn **sáng** (`IndicatorWidget.tsx:7`). Bind `color` không có tác dụng. Fallback màu chữ `#e2e8f0` (theme tối) gần như không đọc được trên nền trắng (`WidgetPropertyPanel.tsx:235`). Khi tạo từ tag (48×48 + label), label bị tràn (`binding.utils.ts:200-205`). | Chuẩn hoá truthiness (`true/1/'on'/'running'` = bật). Thêm màu cho alarm và nhấp nháy. Mặc định 120×32 có label. |
| INDICATOR [H][L] | Dùng chung renderer với LED, tên vi "Huy hiệu trạng thái" nhưng nhìn giống hệt LED. | Gộp với LED thành "Đèn trạng thái" có variant `dot | badge`. |
| PROGRESS_BAR [P][C] | Ổn. Mặc định gần giống LINEAR_GAUGE. | Giữ làm "Thanh mức". Thêm ngưỡng màu. |
| GAUGE [H][L] | Tên "Đồng hồ đo" nhưng vẽ **thanh ngang** (`GaugeWidget.tsx`), y hệt PROGRESS_BAR. Hiển thị giá trị chưa làm tròn. Fallback textColor `#e2e8f0` bị renderer bỏ qua (`GaugeWidget.tsx:12`), inspector hiện màu sai. | Vẽ gauge tròn thật (arc 270°, vùng màu), hoặc gộp vào PROGRESS_BAR. Thêm `decimals`. |
| LINEAR_GAUGE [H][L] | Inspector có `trackColor`, renderer không đọc. Trùng với PROGRESS_BAR. | Gộp vào PROGRESS_BAR (`showScale: true`). |
| TANK [H][L] | Không nhận `value` bind (`IndustrialWidgets.tsx:62-64`), nên **bồn không bao giờ thay đổi**. Ép trong khoảng 0–100, bỏ qua `min/max` mà inspector cho nhập. Không vẽ `label`. Bindable FE `color` nhưng renderer đọc `fillColor`. | #1. Scale theo min/max. Hiện label, ngưỡng cao/thấp, vạch chia. |
| DATETIME [H][L] | Không có field `format`/`text`. DB chèn `format` (key chết). | Thêm select định dạng (ngày, giờ, cả hai) theo locale. |
| DURATION_DISPLAY [H][L] | Không có field nào riêng (value đơn vị giây). | Thêm "Đơn vị nguồn" (s/ms/phút) và format. |
| QUALITY_DISPLAY [H][L] | Inspector không có `target`/`tolerance`/`decimals`. Tên gây nhầm với "chất lượng tag OPC". | Đổi tên thành "So sánh mục tiêu". Thêm field. |

### 2.4 Data

| Widget | Vấn đề hiện tại | Cải tiến cụ thể |
|---|---|---|
| CHART "Bar Chart" [P][C] | Vẽ đường vì palette không gửi `chartType:'bar'`. Chỉ 1 tag, lịch sử nằm trong state của component (mất khi đổi màn hình), không có trục thời gian. Sample data hiện cả ở runtime. | Palette gửi `chartType:'bar'`. Dùng cho dữ liệu dạng hạng mục (nhiều tag, mỗi tag 1 cột). Bỏ sample ở runtime. |
| REALTIME_TREND "Line Chart" [P][C] | 1 series, không có trục thời gian hay legend. Lịch sử mất khi đổi màn hình. DB chèn `timeWindowSeconds/refreshRateMs` (không đọc). | Hỗ trợ nhiều tag, cửa sổ thời gian (`timeWindowSeconds` thay `maxPoints`), legend, tooltip. Lâu dài cần API historian. |
| TAG_TABLE [P][C] | Inspector phong phú (`TagTableEditor`). Default pageSize bị DB đổi từ 5 thành 20. | Sửa leak. Thêm preset "Bảng giám sát tag". |
| ALARM_LIST [H][L] | **Dữ liệu mẫu cố định** (`DataWidgets.tsx:51-65`). `showAcknowledged` không được đọc. Không có ack. | Cần backend alarm (định nghĩa ngưỡng trên tag, trạng thái active/ack). Trước mắt gắn nhãn "Dữ liệu mẫu" và không cho dùng ở runtime. |
| ALARM_INFO [H][L] | Tĩnh, không có field trong legacy (title/severity/message). | Giống ALARM_LIST. |
| OPC_UA_DASHBOARD [—] | Không có row DB, không có trên palette. | Ẩn hẳn (đang là công cụ dev) hoặc thêm migration. |

### 2.5 Industrial (MOTOR, PUMP, VALVE, CONVEYOR, FAN, SENSOR, HEATER, CIRCUIT_BREAKER, PIPE)

| Vấn đề | Cải tiến |
|---|---|
| Tất cả bị ẩn khỏi sidebar (chỉ có trong `EXTENDED_PALETTE_ITEMS`). | Thêm nhóm "Thiết bị" vào palette. Cân nhắc gộp với "SCADA Icons" (ICON `iconSet:'scada'`) thành một bộ symbol có trạng thái. |
| `IndustrialWidget` **không đọc giá trị bind** (`IndustrialWidgets.tsx:20-37`). Bind `state` (default khi kéo tag, `binding.utils.ts:34-38`) không làm đổi màu hay badge. CONVEYOR/SENSOR/HEATER/CIRCUIT_BREAKER rơi vào fallback `value,visible`. | #1. Định nghĩa 3 property chuẩn cho mọi thiết bị: `running` (bool), `alarm` (bool), `state` (enum/text). Map giá trị tag (0/1/2…) sang trạng thái bằng State mapping. |
| Inspector legacy chỉ có `label` + 4 màu. Không chọn được trạng thái để xem trước, không có `badgeColor`. | Thêm segmented "Xem trước: Chạy / Dừng / Lỗi". |
| Icon là Lucide chung chung (VALVE dùng `Wind`, PUMP dùng `RotateCw`), badge chữ 9px (`text-[9px]`), khó đọc trên HMI. | Dùng symbol SCADA đã có (`scada-symbols.constants.ts`). Badge tối thiểu 11–12px. Thêm nhấp nháy khi alarm. |
| PIPE: inspector không có `direction`/`flowing`. Chỉ ngang/dọc. | Thêm field. Bind `flowing` từ tag. Hỗ trợ ống có góc (polyline). |

---

## 3. Cải tiến xuyên suốt

### 3.1 Quy ước tên property

Hiện tại cùng một ý nghĩa nhưng mỗi widget đặt một tên khác:

| Ý nghĩa | Tên đang dùng | Đề xuất chuẩn |
|---|---|---|
| Giá trị chính | `value`, `state`, `running`, `active`, `open`, `checked` | `value` (giá trị tag). Các trạng thái suy ra (`running/alarm`) là property riêng có kiểu bool. |
| Màu chính | `color`, `fillColor`, `activeColor`, `checkedColor`, `colorOn`, `runningColor` | `accentColor` (màu chính) cùng `stateColors` (từ State mapping). |
| Màu tắt/nền | `colorOff`, `inactiveColor`, `uncheckedColor`, `stoppedColor`, `emptyColor`, `trackColor` | `inactiveColor` / `trackColor`. |
| Chữ | `text`, `label`, `title`, `textOn/textOff` | `label` (nhãn mô tả), `text` (nội dung hiển thị), `title` (chỉ container). |
| Màu chữ | `textColor`, `color` (TEXT), `labelColor`, `titleColor` | `textColor`, `labelColor`. |
| Kích thước nút | `boxSize`, `size`, `iconSize` | `controlSize: sm/md/lg`. |

Renderer hiện đọc alias (`activeColor ?? checkedColor`, `ControlWidgets.tsx:129-131`). Nên giữ alias khi đọc, chỉ ghi tên chuẩn, và viết migration chuyển config cũ.

### 3.2 Inspector dựng từ schema

- Mỗi type khai báo `props: { key, labelKey, kind: 'text'|'number'|'color'|'enum'|'bool'|'options'|'icon'|'tag', default, min, max, step, unit, group, bindable, writable, showIf }`. `WidgetDesignPanel` chỉ còn render generic, cộng vài editor đặc biệt (TagTable, Options, Icon).
- Kết quả: hết khác biệt legacy/contextual, hết field "ma" (renderer không đọc), bindable list tự đúng. Có thể so sánh với DB `property_schema` bằng test.
- Đặt label của binding theo i18n thay cho key thô: menu "Thuộc tính" hiện in `value`, `state`, `color` (`DataBindingPanel.tsx` sub-menu).

### 3.3 UX binding và state mapping

- **1 thao tác cho trường hợp phổ biến**: kéo tag vào widget sẽ bind property chính và **tự chọn chế độ đọc/ghi** theo `tag.access` và loại widget. Ví dụ control + tag `READ_WRITE` thì chọn TWO_WAY. Hiện `bindTag` luôn dùng READ (`binding.utils.ts:101-106`).
- Default property cần hợp lý: BUTTON → không bind `disabled`, nên mở hộp thoại "Ghi tag khi nhấn?". LED/INDICATOR → `value`. Thiết bị → `running`.
- **State mapping editor** dùng chung: các hàng "Khi = / ≥ / khoảng …" sang màu (color picker), chữ, icon, nhấp nháy, ẩn. Áp dụng cho LED, thiết bị, ICON/symbol, TEXT, PANEL (nền), IMAGE (ảnh theo trạng thái).
- Hàng binding thiếu nút "Đổi tag" (chỉ xoá rồi thêm lại được). Nút xoá chỉ hiện khi hover, cảm ứng không dùng được. Nút "⋮" không có `aria-label` (`DataBindingPanel.tsx:420-429`). "Force value" dùng `prompt()` (`:480`). Kiểu dữ liệu fallback `'Float'` khi không biết (`:324,381`), dễ gây hiểu sai.
- Thêm binding thứ 2 tự chọn "property chưa dùng đầu tiên" (`DataBindingPanel.tsx:128-130`), ví dụ TEXT nhận `color`. Nên mở picker property thay vì tự đoán.

### 3.4 Preset và template

- Palette nên có **preset có sẵn binding slot**: "Động cơ có nút Start/Stop", "Bồn có mức + cảnh báo", "Ô KPI", "Công tắc Auto/Manual", "Nút chuyển màn hình". Hệ thống symbol/component (`SYMBOL_PALETTE_TYPE`, `symbol.utils.ts`) đã có, có thể dùng làm preset hệ thống.
- Theme preset (màu chính, màu trạng thái chuẩn ISA-101: xám nền, chỉ màu khi bất thường) áp dụng cho toàn bộ widget, thay cho fallback hex rải rác trong từng renderer.

### 3.5 Sửa hàng loạt (bulk edit)

- Đã có `MultiWidgetPropertyPanel` (field chung, hiện "Mixed") và `BulkBindingDialog`. Còn thiếu: copy/paste style (Ctrl+Alt+C/V), "Chọn tất cả widget cùng loại", thay tag theo pattern (Tank1.* → Tank2.*) cho một cụm widget.

### 3.6 Runtime operator

- Vùng chạm tối thiểu 44×44 với control runtime (SWITCH md 44×24, badge 9px, chữ `text-[10px]` ở nhiều nơi).
- Widget có action thì có `role="button"` và Enter/Space (`WidgetRenderer.tsx:128-140`), tốt. Nhưng control thật (switch, checkbox, select) không có role hay aria-checked vì đang là hình vẽ.
- Phân quyền chỉ có **ẩn/hiện** (`widget-access.utils.ts`). Nên thêm chế độ "chỉ xem" (hiện nhưng khoá thao tác) cho role Viewer.
- Chuẩn hoá trạng thái **disabled / readonly / bad quality / stale / chưa có giá trị** trên mọi widget (overlay chéo hoặc mờ, kèm tooltip lý do).

### 3.7 i18n và nhất quán chữ trong inspector

`WidgetOperationPanel.tsx` và `DataBindingPanel.tsx` hardcode chuỗi tiếng Việt ("Gán dữ liệu", "Ngôn ngữ", "Sự kiện", "Quyền truy cập", "Mọi role", "Tìm kiếm biến...", "Tên biến", "Thêm biến liên kết"…, ví dụ `WidgetOperationPanel.tsx:90,173-175`, `DataBindingPanel.tsx:202,211,239,304`), vi phạm quy định i18n của `designer-web/AGENTS.md`. Ngoài ra còn nhiều icon `GripVertical` trang trí trên các nút không kéo được, gây hiểu nhầm.

---

## 4. Lỗi ảnh hưởng trực tiếp đến khả năng sử dụng

| # | Lỗi | Bằng chứng | Mức |
|---|---|---|---|
| B1 | Giá trị bind ngoài property chính bị bỏ qua (color/visible/disabled/state/opacity). | `WidgetRenderer.tsx:53,67,113-117` | Cao |
| B2 | Thiết bị công nghiệp, TANK, TOGGLE_BUTTON, SLIDER, BUTTON không phản ứng với tag. | `IndustrialWidgets.tsx:20,62`, `ControlWidgets.tsx:378,447`, `ButtonWidget.tsx:9` | Cao |
| B3 | TEXT chỉ bind `color` thì in mã màu ra. LED bind `color`/`state:'off'` thì luôn sáng. | `binding-values.utils.ts:136-144`, `IndicatorWidget.tsx:7` | Cao |
| B4 | Binding WRITE/TWO_WAY không bao giờ ghi. Input là readOnly ở runtime. | `binding-values.utils.ts:100`, `ControlWidgets.tsx:40,425,461` | Cao |
| B5 | ALARM_LIST/ALARM_INFO/Chart hiện dữ liệu giả ở runtime. | `DataWidgets.tsx:51-65`, `BarChartWidget.tsx:38`, `LineChartWidget.tsx:46` | Cao (an toàn vận hành) |
| B6 | Runtime không báo mất kết nối/stale/bad quality. | `RuntimeShell.tsx:242-249` (so với `PreviewPage.tsx:125`) | Cao |
| B7 | RADIO trên palette lưu lỗi 404. | inventory §4 | Cao |
| B8 | Tab Data có fallback `DEFAULT_ROLES` giả (`viewer/operator/supervisor`, `WidgetOperationPanel.tsx:29-33,66`). Dự án chưa có runtime role mà bỏ tick một role sẽ lưu `allowedRoleIds` là id không tồn tại, nên widget có thể **bị ẩn với mọi người**. *Suy luận từ code.* | `WidgetOperationPanel.tsx:29-33,66,186-189`, `widget-access.utils.ts:24-34` | Trung bình |
| B9 | Select "Ngôn ngữ" trong tab Data chỉ đổi state cục bộ, không ảnh hưởng gì. Nhãn sự kiện mặc định "Khi giá trị thay đổi" sai (chỉ hỗ trợ CLICK). | `WidgetOperationPanel.tsx:61-62,74,109` | Thấp |
| B10 | "Bar Chart" vẽ đường. GAUGE vẽ thanh ngang. | `palette.constants.ts:202`, `BarChartWidget.tsx:16`, `GaugeWidget.tsx` | Trung bình |
| B11 | Field inspector không có tác dụng: LINEAR_GAUGE `trackColor`, TANK `label/min/max`, SLIDER `label`. Default màu theme tối (`#e2e8f0`, `#1e293b`) trong legacy panel. | `WidgetPropertyPanel.tsx:235,239,248,266`, `IndustrialWidgets.tsx:64` | Trung bình |
| B12 | Default DB rò vào config (CHECKBOX "Enabled", ICON tint, TAG_TABLE pageSize). | inventory §4, `screens.service.ts:284-292` | Trung bình |

---

## 5. Quick wins (mỗi việc < 1 ngày)

1. `primaryBindingValue` chỉ fallback qua danh sách ưu tiên, không lấy `Object.values()[0]`. Chuẩn hoá truthiness cho LED/INDICATOR (`'off'`, `'0'`, `'false'` = tắt). (B3)
2. `WidgetRenderer`: dùng `boundValues.visible` / `boundValues.disabled` (ẩn và khoá action). Truyền `{...config, ...boundValues}` cho renderer. Đây là bước đầu của #1 và có thể làm trong ngày nếu kèm test hồi quy. (B1/B2)
3. Chart/Trend: ở `runtime` không vẽ sample, hiện "Chưa có dữ liệu". ALARM_LIST/ALARM_INFO hiện nhãn "Dữ liệu mẫu". (B5)
4. Thêm `LiveDataStatusBadge` vào `RuntimeShell` (component đã có sẵn, chỉ cần truyền `error`, `isFetching`, `dataUpdatedAt`). (B6)
5. Palette: CHART gửi `chartType:'bar'`. Thay RADIO bằng RADIO_GROUP (đã có row DB). CHECKBOX có label và default `false`. SWITCH default `false`. (B7, B10)
6. Thêm vào `DEFAULT_PALETTE` (hoặc nhóm "Thêm" có thể thu gọn) các item đang có sẵn trong `EXTENDED_PALETTE_ITEMS`: LED, NUMERIC_VALUE, TANK, MOTOR, PUMP, VALVE, NAVIGATION_BUTTON, DATETIME, POPUP, RECTANGLE. Chỉ cần sửa danh sách, renderer và DB đã có.
7. Bỏ `DEFAULT_ROLES` giả. Khi chưa có role thì hiện "Dự án chưa có vai trò runtime" và link tạo role. Xoá select Ngôn ngữ vô tác dụng. (B8/B9)
8. Chuyển chuỗi hardcode trong `WidgetOperationPanel.tsx`/`DataBindingPanel.tsx` sang `t()` (vi/en/zh). Thêm `aria-label` cho nút "⋮". Cho nút xoá binding hiện luôn trên thiết bị cảm ứng.
9. Hiện label i18n cho tên property binding (`designer.binding.props.value` = "Giá trị"…), thay cho key thô.
10. Sửa fallback màu theme tối trong `LegacyDesignPanel` (`#e2e8f0`, `#1e293b`) theo theme sáng. Thêm field còn thiếu cho legacy: PIPE `direction/flowing`, QUALITY_DISPLAY `target/tolerance`, DATETIME format, LANGUAGE_SELECTOR `color/iconSize`, ALARM_INFO `title/severity/message`.
11. BUTTON: thay ô gõ tên icon bằng `IconPickerDialog` (đã dùng cho ICON).
12. Bỏ `trackColor` của LINEAR_GAUGE và `label/min/max` của TANK khỏi inspector, hoặc cho renderer đọc chúng (TANK scale theo min/max là 1–2 giờ).

---

## 6. Lộ trình đề xuất

1. **Sprint 1, làm cho đúng (S/M):** quick wins 1–5, 7, cộng #8 (RADIO và leak DB). Mục tiêu: không còn chỗ "cấu hình mà không có tác dụng" hay "dữ liệu giả" ở runtime.
2. **Sprint 2, làm cho dùng được (M/L):** #1 hoàn chỉnh (mọi renderer đọc effective config), #3 control ghi thật, #4 xác nhận và giới hạn, #5 trạng thái chất lượng cho từng widget.
3. **Sprint 3, làm cho dễ (M):** gọn palette và variant (#7), State mapping editor (#9), preset thiết bị.
4. **Sprint 4, nền tảng (L):** registry schema FE và inspector generic (#10), đồng bộ `property_schema` DB, quy ước tên (§3.1) kèm migration config, backend alarm và historian cho ALARM_LIST/TREND.

## 7. Giới hạn

- Chưa chạy UI. Các lỗi B1–B4, B8 suy ra từ việc đọc code luồng `WidgetRenderer → component`. Nên xác nhận bằng test hồi quy trước khi sửa (ví dụ render IndustrialWidget với binding `state` và snapshot `running`).
- Không kiểm tra DB thật (RADIO có thể đã được thêm thủ công).
- Không đánh giá `OpcUaDashboardWidget.tsx` (872 dòng) và HTML/script widget chi tiết.

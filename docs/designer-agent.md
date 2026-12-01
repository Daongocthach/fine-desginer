# Trợ lý thiết kế (Designer Agent)

Đối chiếu source ngày 30/11/2026. Code: `designer-server/src/modules/designer-agent/` (backend), `designer-web/src/features/designer/components/DesignerAgentPanel.tsx` và `AgentProposalDialog.tsx` (frontend).

## Hai cách dùng

| Cách | Cần AI | Dùng khi |
| --- | --- | --- |
| **Lệnh nhanh** `/…` | Không | Xưởng không có mạng, việc lặp lại, cần kết quả chắc chắn |
| **Chat tự do** | Có (model OpenAI-compatible, cấu hình `AI_BASE_URL`) | Câu tự do, dựng từ ảnh, sáng tạo bố cục; gắn tag người dùng nêu tên, gắn sự kiện mở màn hình, tạo màn hình |

Cả hai gọi **cùng một bộ công cụ** (`tools/agent-tools.ts`); Claude Code/VSCode cũng dùng bộ này qua [MCP](mcp.md). Mọi thay đổi chỉ là **đề xuất**: người dùng xem trước trong hộp thoại rồi mới áp dụng. Không có công cụ nào ghi giá trị PLC, publish hay xóa màn hình.

## Lệnh nhanh

Gõ trong ô chat của Trợ lý. Widget đang chọn trên canvas (đã lưu) là đối tượng mặc định.

| Lệnh | Việc làm |
| --- | --- |
| `/trogiup` (`/help`) | Danh sách lệnh |
| `/kiemtra` | Chấm điểm màn hình 0–100: tràn khung, chồng nhau, widget nằm trên thẻ mà không phải con của thẻ, quá nhiều widget rời ở cấp màn hình, lệch lưới, màu đỏ dùng trang trí, thiếu đơn vị, chưa gắn tag, ghi tag không xác nhận |
| `/tagloi` | Rà soát biến: chưa dùng, trùng tên, trùng địa chỉ, số thiếu đơn vị, binding hỏng |
| `/timtag <từ khóa>` | Tìm tag, không dấu cũng được |
| `/gantag [thiết bị]` | Tự gắn tag cho widget thiết bị/giá trị chưa gắn |
| `/thietbi <bơm\|động cơ\|van\|bồn\|cảm biến> <tên>` | Thêm thẻ thiết bị vào chỗ trống và tự gắn tag |
| `/xep <ngang\|doc\|luoi\|trai\|phai\|tren\|duoi\|giua\|deungang\|deudoc\|thang> [gap]` | Sắp xếp widget đang chọn |
| `/nhanban <từ> => <sang>` | Nhân bản widget đang chọn sang thiết bị khác, gắn lại tag (P101 => P102) |
| `/doiten <tìm> => <thay>` | Đổi tên tag hàng loạt |
| `/xoatagthua` | Đề xuất xóa tag không được dùng ở đâu |

## Chat tự do (vòng lặp công cụ)

`AI_AGENT_LOOP=true` (mặc định) chạy vòng lặp công cụ `tools/agent-loop.ts`. Có hai giao thức (`AI_TOOL_PROTOCOL`):

| Giao thức | Khi nào | Cách model trả lời |
| --- | --- | --- |
| `native` | Đặt `AI_TOOL_PROTOCOL=native` | Tool calling gốc (`tools` của OpenAI); kết thúc bằng tool `finish`, hỏi lại bằng `ask_user`, trả lời không sửa gì bằng văn bản thường |
| `json` | Mặc định |  Một object JSON `{"action":"tools"\|"ask"\|"answer"\|"final"\|"outline"}`; gateway vẫn nhận `tool_calls` gốc nếu model gửi |

Native chưa bật mặc định: qua 9Router (provider Kiro) Claude hay dừng sau phần suy nghĩ mà không gọi tool (bộ bài đo 30/11/2026); phản hồi rỗng được nhắc lại tối đa 2 lần. Bật lại khi gateway ổn và bộ bài đo cho kết quả tốt hơn JSON.

Tối đa 10 công cụ mỗi lượt, 24 lượt mỗi yêu cầu (32 khi dựng màn hình), kể cả lượt sửa lỗi; `AI_AGENT_MAX_STEPS` ghi đè. Lỗi công cụ được trả lại để model tự sửa; trước khi trả đề xuất, bản nháp được kiểm tra (`validate`) và chấm điểm (`lint`).

**Lọc công cụ theo ý định** (`tools/agent-intent.ts`): từ khóa trong yêu cầu (bỏ dấu), 2 câu gần nhất của người dùng, ảnh đính kèm và loại widget trên màn hình quyết định nhóm nào được đưa vào prompt: dựng màn hình, 3D, dịch, database, HTML, nhập web. Nhóm không liên quan bị ẩn khỏi prompt (model vẫn gọi được nếu nêu đúng tên), nên prompt ngắn và ít chọn nhầm. Prompt nằm ở `tools/agent-loop-prompt.ts`.

**Dựng bằng cây bố cục** (`build_layout`, `tools/layout-tree*.ts`): model không viết tọa độ. Nó gửi một cây gồm khung (`column`, `row`, `grid`, `card`) và nội dung (`title`, `text`, `label`, `value`, `metric`, `status`, `button`, `nav`, `trend`, `chart`, `gauge`, `level`, `table`, `alarms`, `datetime`, `language`, `image`, `symbol`, `divider`, `widget` cho loại bất kỳ). Kích thước: số px, `"fill"` (chia phần còn trống, `grow` là trọng số) hoặc `"auto"`. Bộ biên dịch tính chiều rộng từ trên xuống, chiều cao tự nhiên từ dưới lên, chia phần cao còn thừa cho nút `height:"fill"`, rồi tạo PANEL + auto layout có thể sửa tiếp trong Designer, màu theo theme dự án (trừ màu trạng thái). `tag`/`tags` chỉ nhận tên người dùng nêu, được kiểm tra trước khi thêm widget; gắn lỗi thì gỡ hết widget vừa thêm. Không vừa chỗ thì báo đúng nút (`root.children[1]: row too narrow`) để model sửa. Màn hình đã có widget thì phải truyền `region` hoặc `parent`.

**Dàn ý trước khi dựng** (cài đặt Trợ lý “Dàn ý trước”, mặc định bật, gửi `outlineFirst`): yêu cầu tạo màn hình mới hoặc làm lại phần lớn màn hình thì model gọi `propose_outline` (hoặc `{"action":"outline"}`) và dừng, không sửa gì. Server trả tin nhắn dạng `Dàn ý: …` kèm các vùng đánh số (và trường `outline`); web hiện nút **Dựng theo dàn ý** / **Sửa dàn ý** ở tin nhắn cuối. Bỏ qua dàn ý khi người dùng đã duyệt, bảo dựng luôn, gửi ảnh mẫu hoặc chỉ sửa nhỏ.

**Tự kiểm tra trước khi trả** (`tools/agent-loop-review.ts`): khi dựng (từ 5 widget thay đổi) với model đọc được ảnh, server render bản nháp một lần và yêu cầu model tự soát như designer (lệch, chật, chữ tràn, khoảng trống, phân cấp, tương phản) rồi sửa hoặc kết thúc. Điểm lint dưới 80 ở widget vừa dựng thì model được yêu cầu sửa thêm một lượt. Có ảnh mẫu thì vẫn so với ảnh mẫu như trước.

**Bộ bài đo**: `designer-server/scripts/agent-eval/` (xem README trong đó), `npm run agent:eval` chạy ~20 yêu cầu mẫu trên màn hình trống, lưu điểm lint, số bước, thời gian, ảnh render và so sánh giữa hai lần chạy (`--compare`).

Chat chỉ gắn tag **người dùng nêu tên** (`explicitTags`): `bind_tags`/`set_chart_series` nhận id hoặc tên tag (không phân biệt hoa thường, dấu, `_`/khoảng trắng); không khớp hoặc khớp nhiều tag thì báo lỗi kèm tên gần giống, không tự chọn tag khác. `auto_bind`, `match_tags`, `find_tag_issues`, `list_datasources`, `browse_datasource` và các công cụ tạo/sửa/đổi tên/xóa tag tắt trong chat; `add_equipment`, `clone_and_remap` không tự gắn tag. Lệnh nhanh và MCP vẫn dùng đủ bộ.

Ví dụ yêu cầu chat:

| Câu | Công cụ |
| --- | --- |
| Gắn button A mở trang histories | `set_navigation` → hành động `CLICK` / `NAVIGATE_SCREEN` (NAVIGATION_BUTTON: `config.targetScreenId`) |
| Tạo screen statistics | `create_screen`; tên chỉ gồm chữ, số, `_`, không bắt đầu bằng số (`Thống kê 2` → `Thong_ke_2`, `2024 report` → `Screen_2024_report`) |
| Gắn text widget A với tag B | `bind_tags` thuộc tính `text` |
| Biểu đồ tròn theo dõi tag A, B, C | `set_chart_series`: 3 series (`series_1..3`), legend là tên tag |
| Biểu đồ đường 3 tag A, B, C | `REALTIME_TREND` + `set_chart_series`: 3 đường |
| Hiển thị dữ liệu bảng A, B, C | 3 `DATA_TABLE`, mỗi bảng `set_data_table` với `table` → `SELECT * FROM "schema"."A"` |
| Bảng database chạy `SELECT ...` | `set_data_table` với `query` giữ nguyên câu của người dùng |
| Dịch màn hình này (sang tiếng Anh) | `translate_screen`: chữ thành `{t.khoa}`, Từ điển dự án có thêm khóa/bản dịch |
| Dịch phần đang chọn | `translate_screen` với `ids` = widget đang chọn |
| Lấy bể nước thô và gắn ống nước vào 2 bơm | `add_widgets`: 1 ICON `template-raw-water-basin`, 2 ICON `template-motor-pump`, ống ICON `iconSet: "pipe"` (thẳng `lr`/`tb`, tee `lrb` chia hai nhánh, cút ở chỗ rẽ) |

**Dịch qua Từ điển dự án:** chữ widget dạng `{t.khoa}` lấy nội dung từ Từ điển theo ngôn ngữ đang chọn. `translate_screen` (`tools/glossary.ts`) đổi chữ thường thành `{t.khoa}`: chữ trùng nội dung gốc (không phân biệt hoa thường) với một khóa có sẵn thì dùng lại, không thì tạo khóa mới từ chữ gốc (`Bắt đầu` → `bat_dau`, trùng thì `_2`). Khóa đang dùng mà thiếu ngôn ngữ nào thì AI dịch phần đó (`ProjectLocalizationService.translateGlossary`, mỗi ngôn ngữ một lượt, chia lô 80 chữ, 4 lượt song song). Không đụng: chữ có `{…}` (tag, template), chữ không có chữ cái, `unit`, widget đang khóa. Tối đa 500 khóa mới mỗi lần (Từ điển tối đa 2000 khóa); còn lại thì gọi tiếp. Chỉ dịch sang ngôn ngữ project đã có. Khi áp dụng, `glossaryOperations` được gộp **trước** khi lưu màn hình (`mergeGlossary`): khóa mới được thêm, khóa có sẵn chỉ điền ô trống, không ghi đè chữ đã có, không thay cả Từ điển; lưu lỗi thì hoàn tác (`revertGlossaryMerge`). Đề xuất có thay đổi Từ điển không tự áp dụng ở chế độ nhanh.

**Bảng database:** tên bảng phải có trong schema của kết nối (`read_database_schema`; không phân biệt hoa thường, thiếu schema thì ưu tiên `public`/`dbo`); không thấy thì báo tên gần giống. SQL qua `checkReadOnlySql` (một câu `SELECT`/`WITH`, không từ khóa ghi), rồi chạy thử một lần để lấy `dataColumns` và 20 dòng `dataPreview`. Mỗi bảng tối đa 500 dòng (`dataMaxRows`). Câu SQL người dùng viết mà database báo lỗi thì không gán; `SELECT *` của bảng có thật mà không kết nối được thì vẫn gán, không có xem trước.

## API và hàng đợi

Dưới `/api/designer-agent/screens/:id`:

- `POST chat/jobs` trả 202 với `requestId`; web poll `GET chat/:requestId/job` (`SAVING`/`QUEUED`/`RUNNING`/`DONE`/`FAILED`/`CANCELLED`) và `GET chat/:requestId/progress` để hiện tiến trình ở thanh trạng thái. `POST chat/:requestId/cancel` hủy. `POST chat` (đồng bộ) vẫn còn. Hai route chat giới hạn 20 request/phút mỗi người.
- Hội thoại: `conversations`, `conversations/:conversationId`, `…/messages`; lịch sử lưu ở PostgreSQL. `settings` và `usage` (hạn mức qua 9Router) cũng ở đây.
- Job xếp hàng theo hội thoại trong **bộ nhớ server** (tối đa 20 yêu cầu chờ mỗi hội thoại, yêu cầu `priority` được chen lên trước), tiếp tục chạy khi người dùng rời trang, kết quả giữ 1 giờ để poll. Khởi động lại server hoặc chạy nhiều instance thì job đang chạy bị mất; yêu cầu dở được báo "Yêu cầu AI đã bị gián đoạn."


## Danh mục công cụ

Dựng: `build_layout` (cây bố cục), `add_section`.

Đọc: `get_screen_summary`, `read_widgets`, `search_widget_types`, `inspect_widget_type`, `list_screens`, `search_scada_symbols`, `list_datasources`, `search_tags`, `inspect_tags`, `match_tags`, `find_tag_issues`, `browse_datasource` (OPC UA), `list_database_connections`, `read_database_schema`, `lint_screen`, `list_templates`, `get_widget_catalog`, `get_html_design_guide`, `get_screen_widgets` (widget của màn hình khác).

Đề xuất: `add_widgets`, `update_widgets`, `remove_widgets`, `copy_from_screen` (chép widget kèm con, binding, action từ màn hình đã lưu khác), `set_screen`, `arrange`, `bind_tags`, `unbind_tags`, `set_chart_series`, `set_navigation`, `create_screen`, `set_data_table`, `translate_screen`, `auto_bind`, `add_equipment`, `clone_and_remap`, `create_tags`, `import_from_datasource`, `update_tags`, `rename_tags`, `delete_tags`.

### Phân lớp và auto layout

Agent dựng màn hình theo cây: vùng (header, thân, sidebar) → thẻ (PANEL/GROUP) → widget con (`parentWidgetId`). Trong một lần gọi, `add_widgets` có thể tạo cả khung lẫn widget con: khung khai báo `ref`, widget con dùng `parentWidgetId` = `ref` đó. Khung khai báo `autoLayout` (flex/grid), widget con khai báo `layoutItem`. `update_widgets` đổi được cha và layout, nên gom được các widget đang rời rạc vào khung. Sau mỗi công cụ đề xuất, server chạy `tools/auto-layout.ts` (cùng `auto-layout-config.ts` và `auto-layout-grid.ts`; bản sao engine `designer-web/.../auto-layout.utils.ts`, phải sửa đồng bộ hai bản) để tính tọa độ tuyệt đối của widget con. Thẻ bồn và thẻ cảm biến của `add_equipment` cũng gắn widget con vào PANEL.

### Ký hiệu SCADA, đường ống và đồng hồ

Thư viện ký hiệu bên thứ ba (ThingsBoard 3d/flat, FUXA pid) đã bỏ. Agent chỉ có 5 ký hiệu tự vẽ cho ICON `{"iconSet":"scada","symbol":id}` (`tools/scada-symbols.ts`, bản sao của `designer-web/.../scada-symbols.constants.ts`; `scada-symbols.spec.ts` kiểm tra hai danh sách khớp id):

| id | Thiết bị | Khung gốc |
| --- | --- | --- |
| `template-motor-pump` | Bơm có động cơ | 360×210 |
| `template-motor` | Động cơ điện | 300×200 |
| `template-valve` | Van | 240×200 |
| `template-water-tank` | Bồn nước sạch | 280×370 |
| `template-raw-water-basin` | Bể nước thô | 250×260 |

- Đường ống không phải ký hiệu: ICON `{"iconSet":"pipe","pipeShape":...}`. `pipeShape` là các cạnh khung được nối (l/r/t/b): `lr` thẳng ngang (mặc định 240×32), `tb` thẳng dọc (32×240), cút `rb`, `lb`, `lt`, `rt` (96×96), tee `lrb`, `lrt` (160×96), `tbr`, `tbl` (96×160), chữ thập `lrtb` (160×160). Cổng nằm giữa cạnh khung nên ống cùng đường kính nối thẳng hàng; khung đổi kích thước tự do. Tùy chọn: `pipeDiameter` (24), `pipeColor`, `flowing` (gắn tag được), `flowColor`. `add_widgets` không có width/height thì dùng khung mặc định của shape.
- Đồng hồ: ICON `{"iconSet":"gauge","gaugeStyle":"classic"|"dark"|"industrial"|"semi"|"flat"}` với `value`, `min`, `max`, `unit`.
- Toàn bộ danh mục này nằm sẵn trong prompt (`SCADA_CATALOG_HINT`, mô tả ICON ở `widget-config.ts`) nên agent không cần tìm. `search_scada_symbols` (alias `search_symbols`, `scada_symbols`, `list_scada_symbols`) chỉ lọc 5 ký hiệu theo từ tiếng Việt/Anh; câu hỏi về ống/đồng hồ trả thêm danh sách shape ống hoặc cấu hình gauge. Id lạ, `pipeShape` hay `gaugeStyle` sai bị từ chối kèm danh sách hợp lệ. `lint_screen` cảnh báo sơ đồ có từ hai thiết bị (bơm, động cơ, van, bồn) mà không có ống `iconSet: "pipe"`.
- Màn hình cũ được chuyển khi đọc (`migrateLegacyScadaSymbol` trong `src/hmi-core/retired-equipment.ts`, web áp dụng cùng quy tắc): bơm/máy nén → `template-motor-pump`, động cơ → `template-motor`, van → `template-valve`, `pool` → `template-raw-water-basin`, bồn/separator → `template-water-tank`, ký hiệu ống → ống `iconSet: "pipe"` với shape tương ứng, đồng hồ đo/cân → `iconSet: "gauge"`; id khác giữ nguyên (web vẽ khung giữ chỗ). Widget TANK cũ thành `template-raw-water-basin` (shape `rect`) hoặc `template-water-tank`.

### Đoán tag

`tools/tag-roles.ts` chấm điểm mỗi tag theo vai trò (run, fault, speed, current, open, position, level, high, low, pressure, flow, temperature, value): từ khóa Việt/Anh (bỏ dấu, tách camelCase, mã ghép như `P101Run`), mã thiết bị (`P-101` = `p101`), đơn vị, kiểu dữ liệu, và tên/đường dẫn OPC UA trong config. Dưới ngưỡng tin cậy 0,45 thì không gắn mà báo ứng viên.

## Áp dụng đề xuất có thay đổi tag

`POST /api/designer-agent/screens/:id/apply` nhận thêm `tagOperations` (`CREATE_TAG`, `UPDATE_TAG`, `DELETE_TAG`). Thứ tự: tạo tag (qua `TagsService.createBulk`, id tạm của bản nháp được thay bằng id thật trong binding) → sửa tag → lưu màn hình → xóa tag. Lưu màn hình lỗi thì tag vừa tạo bị xóa và tag vừa sửa được trả lại giá trị cũ. Chỉ xóa tag không còn binding/hành động ghi nào; tag đang dùng được báo trong `tagChanges.skipped`. Đề xuất có thay đổi tag không tự áp dụng ở chế độ nhanh.

`screenOperations` (`CREATE_SCREEN`, tối đa 20) được tạo **trước** tag và widget; hành động `NAVIGATE_SCREEN` và `targetScreenId` trỏ tới id tạm được thay bằng id thật. Đã có màn hình cùng tên (không phân biệt hoa thường) thì dùng lại, không tạo trùng. Lưu lỗi thì màn hình vừa tạo bị xóa. Đề xuất có màn hình mới cũng không tự áp dụng ở chế độ nhanh.

## Cấu hình

| Biến | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `AI_BASE_URL` | `http://127.0.0.1:20128/v1` | Endpoint OpenAI-compatible (`/models`, `/chat/completions`) |
| `AI_MODEL` | (model đầu tiên) | Model mặc định |
| `AI_API_KEY`, `AI_API_KEY_FILE` | (trống) | Key của gateway; ngoài production với `AI_BASE_URL` local, không đặt thì đọc `.local/9router-api-key` |
| `AI_VISION_MODELS` | (danh sách sẵn) | Pattern model nhận ảnh, phân cách dấu phẩy (`*` khớp mọi chuỗi) |
| `AI_ROUTER_PASSWORD`, `AI_ROUTER_PASSWORD_FILE` | (trống) | Mật khẩu 9Router để hiện hạn mức (`usage`); trống thì ẩn |
| `AI_TIMEOUT_MS` | 120000 | Timeout mỗi lần gọi model (1000–300000) |
| `AI_REASONING_EFFORT` | (trống) | Mức suy nghĩ gửi kèm `reasoning_effort` (`none`, `minimal`, `low`, `medium`, `high`; tùy model). Thấp hơn thì rẻ và nhanh hơn |
| `AI_AGENT_LOOP` | `true` | Bật vòng lặp công cụ |
| `AI_TOOL_PROTOCOL` | `json` | `json` hoặc `native` (tool calling gốc) |
| `AI_AGENT_MAX_STEPS` | 24 / 32 | Số lượt model mỗi yêu cầu (32 khi dựng màn hình) |

Lệnh nhanh không cần biến nào.


## Thiết kế HTML/CSS bổ sung

Agent có thể dùng `HTML` khi người dùng yêu cầu HTML/CSS; bộ widget native vẫn được cung cấp đầy đủ. Tham khảo nguyên tắc tách template/style khỏi dữ liệu của [ThingsBoard](https://thingsboard.io/docs/user-guide/contribution/widgets-development/), sử dụng sandbox và API FINE hiện có; không tích hợp runtime ThingsBoard.

- Công cụ `get_html_design_guide` cung cấp hợp đồng HTML và mẫu dashboard offline. Agent dùng `add_widgets` với `config.htmlSource`, `htmlFileName` và kích thước rõ ràng; sửa tiếp bằng `update_widgets` trên cùng ID.
- HTML chứa markup và `<style>`, bố cục grid/flex, font hệ thống và SVG nội tuyến. Không CDN, thư viện mới, script sinh bởi AI hoặc thao tác ghi PLC.
- Giá trị mẫu có nhãn; `data-value="flow"` là điểm gắn dữ liệu về sau. Người dùng gắn binding trong bảng thuộc tính; agent không tạo tag hoặc `htmlTagRefs`.
- Một widget HTML chứa một màn hình hoặc vùng độc lập. Nội dung bên trong sửa bằng HTML/chat, không phải widget con kéo thả trên canvas.
- Không tự chuyển đổi màn hình cũ; giữ binding/actions, tên slot và phần không liên quan. Native widget vẫn dùng cho runtime chuyên biệt như trend, alarm, điều khiển và điều hướng.
- Cả hai chế độ agent nhận hướng dẫn HTML bổ sung; không ép HTML-only và không chặn tạo widget native.


### Khôi phục thư viện widget

HTML là lựa chọn bổ sung; không chặn native widget trong API tạo widget hoặc agent. Một số widget thiết bị và widget cơ bản đã được gộp một chiều vào loại còn giữ (migration 037/041, xem [Thiết kế SCADA](scada-designer.md#widget-đã-gộp-chuyển-đổi-một-chiều)): dữ liệu màn hình đã lưu được đổi type/config, không xóa widget, binding hay action.

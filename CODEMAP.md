# CODEMAP — tính năng → file

Bản đồ ngắn để tìm đúng chỗ mà không cần quét cả repo. `W` = `designer-web/src`, `S` = `designer-server/src`. Mỗi feature web có cấu trúc chuẩn `components/ hooks/ services/ types/ utils/ <feature>.keys.ts` (xem `designer-web/docs/conventions.md`); mỗi module server có `*.controller.ts`, `*.service.ts`, `dto/`.

## Chung

| Việc | Web | Server |
| --- | --- | --- |
| Route, entry | `W/app/router.tsx`, `W/constants/routes.ts`, `W/pages/*Page.tsx` | `S/main.ts`, `S/app.module.ts` |
| HTTP client, lỗi API | `W/services/api/` (`http-client.ts`, `runtime-http-client.ts`, `api-error.ts`) | `S/common/{filters,http,validation}` |
| Auth designer | `W/providers/auth/` (`authStore.ts`, `session.ts`), `W/features/auth` | `S/modules/auth` (JWT), `S/common/guards` |
| Người dùng, vai trò, quyền | `W/features/{users,access-control}` | `S/modules/{users,access-control,project-members}` |
| Audit, sức khỏe hệ thống | `W/features/system` | `S/modules/audit`, `S/health.controller.ts` |
| Env/config | `designer-web/.env.example` | `S/config/env.validation.ts`, `designer-server/.env.example` |
| Prisma | — | `designer-server/prisma/schema.prisma`, `S/database/prisma.service.ts` |
| SQL migration/seed | — | `database/migrations`, `database/seeds`, `designer-server/prisma/seed.ts` |
| i18n | `W/i18n/locales/{vi,en,zh}.ts` (vi là nguồn) | `S/common/localization` |
| UI primitives, tokens | `W/common/components/ui/`, `W/styles/globals.css`, `designer-web/STYLE_GUIDE.md` | — |

## Dự án và màn hình

| Việc | Web | Server |
| --- | --- | --- |
| Dự án (CRUD, ảnh, symbol, localization, tag usages) | `W/features/projects` | `S/modules/projects` |
| Code/script dự án | `W/features/project-code` (`script-host/`) | `S/modules/projects/project-code.*`, `S/hmi-core/script-*.ts` |
| Script khởi động (server chạy khi dự án khởi động) | `W/features/project-code/components/StartupScriptCard.tsx`, `hooks/useProjectStartup.ts` | `S/modules/startup-scripts/` (sandbox QuickJS), `S/modules/projects/project-startup.service.ts` |
| Màn hình, cộng tác realtime | `W/features/screens` | `S/modules/screens` (`screen-collaboration.gateway.ts`, `screen-document-sync.ts`) |
| Mô hình tài liệu HMI (binding, expr, template, layout) | — | `S/hmi-core/` |
| Asset, 3D model, thư viện component | `W/features/widgets/components/model-3d` (`model-3d-camera-tween.ts`, `model-3d-part-resolve.ts`, `model-3d-object-drag.ts`, `model-3d-object-editing.ts`, `model-3d-object-signals.ts`, `model-3d-ports.ts`), `W/features/widgets/utils/model-3d-runtime-registry.ts`, `W/features/widgets/utils/model-3d-arrange.utils.ts`, `W/features/widgets/stores/model-3d-editor.store.ts` | `S/modules/hmi` (`model-*.ts`, `equipment-models.*`, `assets.service.ts`); thiết bị 3D tham số → GLB `S/modules/hmi/equipment/` (`kinds-piping.ts`, `kinds-electrical.ts`, `kinds-structure.ts`, `signals.ts`, …; tool agent `generate_equipment_model`) |
| Đóng gói/release/import dự án | `W/features/projects` (`hooks/useProjectReleases.ts`, `utils/release.utils.ts`) | `S/modules/release-packages` |

## Trình thiết kế (`W/features/designer`)

| Việc | Vị trí |
| --- | --- |
| Store theo màn hình, undo/redo | `stores/designer.store.ts`, `designer.reducer.ts`, `designer.selectors.ts` |
| Autosave, xung đột version | `hooks/useDesignerAutosave.ts` |
| Cộng tác, presence | `hooks/useDesignerCollaboration.ts`, `useDesignerRemoteSync.ts`, `stores/collaboration.store.ts` |
| Canvas, kéo thả, zoom/pan, phím tắt | `components/DesignerCanvas.tsx`, `CanvasWidget.tsx`, `hooks/useCanvas*.ts`, `useKeyboardShortcuts.ts` |
| Bố cục workspace, header, sidebar | `components/DesignerWorkspace.tsx`, `DesignerHeader.tsx`, `DesignerSidebar.tsx`, `DesignerRightSidebar.tsx` |
| Tab sidebar dự án (màn hình, tag, code, alarm…) | `components/sidebar/Project*Tab.tsx` |
| Inspector / property panel | `components/PropertyPanel.tsx`, `WidgetPropertyPanel.tsx`, `components/inspector/` (`WidgetDesignPanel.tsx`, `Model3D*.tsx`, `Model3DEquipmentParams.tsx`, `Scada*Controls.tsx`, `Table*.tsx`) |
| Trình chỉnh 3D (kéo thả, sắp xếp, thư viện) | `components/model-3d-editor/` (`Model3DFullEditor.tsx`, `Model3DLibrary.tsx`, `Model3DPartMenu.tsx`, `Model3DArrayDialog.tsx`), `hooks/useModel3DObjectCommands.ts`, `hooks/useEquipmentKinds.ts`, `utils/model-3d-equipment.utils.ts` |
| Data binding, tag picker | `components/DataBindingPanel.tsx`, `TagPicker.tsx`, `BulkBindingDialog.tsx`, `inspector/InlineTagBinding.tsx` |
| Event/action của widget | `components/actions/` (`Focus3DActionForm.tsx`, …), `WidgetActionsPanel.tsx` |
| Palette widget, icon | `constants/palette.constants.ts`, `constants/lucide-categories.json` |
| AI designer agent (UI) | `components/DesignerAgentPanel.tsx`, `Agent*.tsx`, `hooks/useDesignerAgent.ts` |
| Mô phỏng tag trong designer | `hooks/useDesignerSimulator.ts`, `components/DesignerSimulatorProvider.tsx` |

## Widget (`W/features/widgets`)

| Việc | Vị trí |
| --- | --- |
| Type widget | `types/widget.types.ts` (`DesignerWidget`) |
| Registry → renderer | `components/widget-registry.ts`, `WidgetRenderer.tsx`, `RuntimeWidgetCanvas.tsx` |
| Renderer theo loại | `components/*Widget.tsx`, `ControlWidgets.tsx`, `DataWidgets.tsx`, `DashboardWidgets.tsx`, `components/scada/`, `components/model-3d/` |
| Server: định nghĩa, binding, action | `S/modules/{widgets,widget-definitions,event-handlers}` |

## Dữ liệu, tag, kết nối

| Việc | Web | Server |
| --- | --- | --- |
| Tag, biến nội bộ | `W/features/{tags,variables}` | `S/modules/tags` (`tags.service.ts`, `variables.service.ts`) |
| Datasource OPC UA | `W/features/datasources` | `S/modules/datasources` (`opc-ua-*.ts`, `tag-value-collector*`, `node-values.gateway.ts`) |
| Driver giao thức (interface, registry, `ENABLED_DRIVERS`) | — | `S/modules/datasources/drivers/` (`datasource-driver.ts`, `datasource-drivers.ts`, `*.driver.ts`) |
| Chẩn đoán kết nối | `W/features/datasources/components/ConnectionDiagnosticsDialog.tsx` | `S/modules/datasources/datasource-diagnostics.service.ts` |
| Modbus TCP / RTU / MQTT | `W/features/datasources` | `S/modules/datasources/{modbus,mqtt}` |
| Giá trị biến nội bộ | — | `S/modules/datasources/internal` (bảng `internal_variable_values`) |
| Kết nối database ngoài | `W/features/database-connections` | `S/modules/database-connections` (`adapters/` postgres/mysql/sql-server) |
| Alarm, giám sát | `W/features/monitoring` | `S/modules/monitoring` (`alarm-evaluator.ts`) |
| OPC UA simulator dev | — | `opcua-simulator/src` |

## Runtime (chạy HMI tại nhà máy)

| Việc | Web | Server |
| --- | --- | --- |
| Entry FE Runtime riêng | `W/runtime/` | — |
| Shell, phiên, tài khoản runtime | `W/features/runtime` (`RuntimeShell.tsx`, `stores/runtime-session.store.ts`) | `S/modules/runtime` (`runtime-auth.*`, `runtime-accounts.*`, `runtime-access-policy.ts`) |
| Tài khoản runtime (schema `proj_<id>`, raw SQL) | — | `S/modules/runtime-store` |
| Preview | `W/pages/PreviewPage.tsx` | — |

## AI và tích hợp

| Việc | Vị trí |
| --- | --- |
| Designer agent (server) | `S/modules/designer-agent/` — vòng lặp `tools/agent-loop.ts` (prompt `agent-loop-prompt.ts`, lọc tool theo ý định `agent-intent.ts`, tự kiểm tra `agent-loop-review.ts`), cây bố cục `tools/layout-tree*.ts` (`build_layout`), bộ bài đo `designer-server/scripts/agent-eval/`, định nghĩa tool `tools/agent-tools.ts`, thao tác thiết kế `tools/design-operations.ts`, binding vật thể 3D `tools/model-object-bindings.ts`, symbol SCADA `tools/scada-*.ts` |
| MCP server, access token | `S/modules/mcp/` (`mcp-tools.service.ts`, `mcp-protocol.ts`), web `W/pages/AccessTokensPage.tsx` |

## Tài liệu

`docs/` (kiến trúc HMI, designer agent, MCP, Modbus, MQTT, triển khai Native `.exe`), `designer-web/docs/` (kiến trúc và quy ước frontend), `database/docs/`, `deploy/native/`.

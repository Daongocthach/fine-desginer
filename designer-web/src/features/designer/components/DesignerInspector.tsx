import { ScreenPopupSection } from './ScreenPopupSection'
import type { ScreenConfig } from '@/features/screens/types/screen.types'
import { memo, type KeyboardEvent } from 'react'
import { MousePointerClick } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from '@/common/components/ui/sonner'
import { useUploadScreenImage, useUploadScreenVideo } from '@/features/screens/hooks'
import type { DesignerWidget } from '@/features/widgets/types'
import {
  selectGridSize,
  selectScreen,
  selectSelectedCell,
  selectSelectedIds,
  selectSelectedWidget,
  selectSnapToGrid,
  selectWidgets,
} from '../stores/designer.selectors'
import { useDesignerActions, useDesignerStore } from '../stores/designer.store'
import type { InspectorTab } from '../types'
import { applyScreenProperty, isScreenPropertyKey } from '../utils/screen-properties.utils'
import { ScreenRuntimeSection } from './ScreenRuntimeSection'
import { LinkedComponentBanner } from './LinkedComponentBanner'
import { TableCellPanel } from './inspector/TableCellPanel'
import { MultiWidgetPropertyPanel } from './MultiWidgetPropertyPanel'
import { PropertyPanel } from './PropertyPanel'
import { WidgetPropertyPanel } from './WidgetPropertyPanel'
import { ScreenEventsSection } from './actions/ScreenEventsSection'

/** Enter and Escape close the current undo step of the inspector (see DesignerInspector). */
function endHistoryGroupOnKey(event: KeyboardEvent, end: () => void) {
  if (event.key === 'Enter' || event.key === 'Escape') end()
}

/** Undo-step key: consecutive edits of the same fields of one target form one step. */
function historyGroupOf(prefix: string, id: string, patch: object) {
  return `${prefix}:${id}:${Object.keys(patch).sort().join(',')}`
}

interface DesignerInspectorProps {
  tab: InspectorTab
  screenId: string
  showGrid: boolean
  gridColor: string
  onShowGridChange: (show: boolean) => void
  onGridColorChange: (color: string) => void
  onOpenCode: (id?: string) => void
  onBulkBinding: () => void
  onRepeatForTags: () => void
  onSaveComponent: () => void
  onOpenProjectSettings?: () => void
}

/**
 * The right-hand design panel: properties of the selected widget, or of the
 * screen. It subscribes to the selection itself, so selecting or editing does
 * not re-render the rest of the editor. Typing into one field is one undo step
 * that ends when focus leaves the field, on Enter/Escape, or when the
 * selection changes.
 */
export const DesignerInspector = memo(function DesignerInspector({
  tab,
  screenId,
  showGrid,
  gridColor,
  onShowGridChange,
  onGridColorChange,
  onOpenCode,
  onBulkBinding,
  onRepeatForTags,
  onSaveComponent,
  onOpenProjectSettings,
}: DesignerInspectorProps) {
  const actions = useDesignerActions()
  const screen = useDesignerStore(selectScreen)
  const selectedWidget = useDesignerStore(selectSelectedWidget)
  const selectedCount = useDesignerStore((state) => selectSelectedIds(state).length)
  const selectedCell = useDesignerStore(selectSelectedCell)
  const multipleSelected = selectedCount > 1
  const gridSize = useDesignerStore(selectGridSize)
  const snapToGrid = useDesignerStore(selectSnapToGrid)

  const handleScreenChange = (key: string, value: string | number | boolean) => {
    if (!screen) return
    if (key === 'gridSize') actions.setGrid(Number(value), undefined)
    else if (key === 'snapToGrid') actions.setGrid(undefined, Boolean(value))
    else if (key === 'showGrid') onShowGridChange(Boolean(value))
    else if (key === 'gridColor') onGridColorChange(String(value))
    else if (key === 'resolution') {
      return
    } else if (isScreenPropertyKey(key)) {
      const next = applyScreenProperty(screen, key, value)
      if (next) actions.setScreen(next, { historyGroup: `screen:${key}` })
    }
  }

  return (
    <div
      className="contents"
      onBlurCapture={actions.endHistoryGroup}
      onKeyDownCapture={(event) => endHistoryGroupOnKey(event, actions.endHistoryGroup)}
    >
      {tab === 'operation' && multipleSelected ? (
        // Operation settings (data, actions, access, code) apply to one widget at a time.
        <OperationHint selectedCount={selectedCount} />
      ) : tab === 'operation' && !selectedWidget ? (
        // Nothing selected: the events of the screen itself (open, close, timer).
        <ScreenEventsSection projectId={screen?.projectId} screenId={screenId} onOpenCode={onOpenCode} />
      ) : multipleSelected ? (
        <MultiWidgetPropertyPanel
          onBulkBinding={onBulkBinding}
          onRepeatForTags={onRepeatForTags}
          onSaveComponent={onSaveComponent}
        />
      ) : selectedWidget && tab === 'design' && selectedCell?.widgetId === selectedWidget.id ? (
        <TableCellPanel
          key={`${selectedWidget.id}:${selectedCell.key}`}
          widget={selectedWidget}
          cellKey={selectedCell.key}
          projectId={screen?.projectId}
          onChange={(patch, historyGroup) => actions.updateWidget(selectedWidget.id, patch, { historyGroup })}
          onBack={actions.clearTableCell}
          onSelectCell={(key) => actions.selectTableCell(selectedWidget.id, key)}
        />
      ) : selectedWidget ? (
        <SelectedWidgetPanel
          // A new widget gets a fresh panel: no draft or local state of the previous one survives.
          key={selectedWidget.id}
          tab={tab}
          widget={selectedWidget}
          screenId={screenId}
          projectId={screen?.projectId}
          onOpenCode={onOpenCode}
        />
      ) : (
        <PropertyPanel
          screenName={screen?.name}
          description={screen?.description ?? ''}
          backgroundColor={screen?.background || '#ffffff'}
          screenWidth={screen?.width}
          screenHeight={screen?.height}
          showGrid={showGrid}
          gridSize={gridSize}
          gridColor={gridColor}
          snapToGrid={snapToGrid}
          onScreenChange={handleScreenChange}
          onOpenProjectSettings={onOpenProjectSettings}
          runtimeSection={
            screen ? (
              <>
              <ScreenRuntimeSection
                projectId={screen.projectId}
                screenId={screen.id}
                config={screen.config ?? undefined}
                onChange={(config) => actions.setScreen({ ...screen, config }, { historyGroup: 'screen:runtime' })}
                popup={screen.type === 'POPUP'}
              />
              {screen.type === 'POPUP' && <ScreenPopupSection
                config={(screen.config as ScreenConfig | null)?.popup}
                onChange={(popup) => actions.setScreen({ ...screen, config: { ...screen.config, popup } }, { historyGroup: 'screen:popup' })}
              />}
              </>
            ) : undefined
          }
        />
      )}
    </div>
  )
})

function OperationHint({ selectedCount }: { selectedCount: number }) {
  const { t } = useTranslation()
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-xs text-muted-foreground">
      <MousePointerClick size={28} aria-hidden="true" className="text-muted-foreground/60" />
      <p className="font-semibold text-foreground">
        {selectedCount > 1
          ? t('designer.inspector.operationMultiTitle', { count: selectedCount })
          : t('designer.inspector.operationEmptyTitle')}
      </p>
    </div>
  )
}

function SelectedWidgetPanel({
  tab,
  widget,
  screenId,
  projectId,
  onOpenCode,
}: {
  tab: InspectorTab
  widget: DesignerWidget
  screenId: string
  projectId?: string
  onOpenCode: (id?: string) => void
}) {
  const { t } = useTranslation()
  const actions = useDesignerActions()
  // Only the property panel needs the full list (parents, popups, bindings).
  const widgets = useDesignerStore(selectWidgets)
  const uploadImage = useUploadScreenImage()
  const uploadVideo = useUploadScreenVideo()
  const linked = tab === 'design' && widget.config.symbolInstance !== undefined
  const panel = (
    <WidgetPropertyPanel
      tab={tab}
      onOpenCode={onOpenCode}
      widget={widget}
      widgets={widgets}
      projectId={projectId}
      onChange={(patch) =>
        actions.updateWidget(widget.id, patch, { historyGroup: historyGroupOf('widget', widget.id, patch) })
      }
      onConfigChange={(patch, options) =>
        actions.updateWidgetConfig(widget.id, patch, {
          historyGroup: options?.historyGroup ?? historyGroupOf('config', widget.id, patch),
        })
      }
      onDelete={() => actions.removeWidgets([widget.id])}
      onImageUpload={async (file) => {
        const result = await uploadImage.mutateAsync({ id: screenId, image: file })
        actions.updateWidgetConfig(widget.id, { src: result.url })
        toast.success(t('designer.properties.imageUploadSuccess'))
        return result.url
      }}
      onVideoUpload={async (file) => {
        const result = await uploadVideo.mutateAsync({ id: screenId, video: file })
        actions.updateWidgetConfig(widget.id, { src: result.url })
        toast.success(t('designer.video.uploadSuccess'))
        return result.url
      }}
    />
  )
  if (!linked) return panel
  return (
    <div className="flex h-full min-h-0 w-full flex-col">
      <LinkedComponentBanner widget={widget} projectId={projectId} />
      <div className="min-h-0 flex-1">{panel}</div>
    </div>
  )
}

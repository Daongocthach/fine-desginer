import type { ReactNode } from 'react'
import {
  Box,
  Focus,
  Hand,
  Move3D,
  Redo2,
  Rotate3D,
  RotateCw,
  Scale3D,
  Scan,
  ScanEye,
  Undo2,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import { Button } from '@/common/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { Separator } from '@/common/components/ui/separator'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { GizmoMode } from '@/features/widgets/components/model-3d/model-3d-gizmo'
import { useModel3DEditorStore } from '@/features/widgets/stores/model-3d-editor.store'
import type { Model3DView } from '@/features/widgets/types'
import { selectedObjectId } from '@/features/widgets/utils/model-3d-objects.utils'
import type { Model3DEditing } from '../../hooks/useModel3DEditing'
import type { Model3DPartCommands } from '../../hooks/useModel3DPartCommands'
import { useDesignerActions, useDesignerStore } from '../../stores/designer.store'
import { formatShortcut } from '../../utils/shortcut.utils'

const VIEWS: readonly Model3DView[] = ['iso', 'front', 'back', 'left', 'right', 'top']

const GIZMO_ICONS: Record<GizmoMode, ReactNode> = {
  translate: <Move3D size={16} />,
  rotate: <RotateCw size={16} />,
  scale: <Scale3D size={16} />,
}

function ToolButton({
  label,
  active = false,
  disabled = false,
  onClick,
  children,
}: {
  label: string
  active?: boolean
  disabled?: boolean
  onClick?: () => void
  children: ReactNode
}) {
  return (
    <SimpleTooltip content={label}>
      <span className="inline-flex">
        <Button
          type="button"
          size="icon"
          variant={active ? 'default' : 'ghost'}
          aria-label={label}
          aria-pressed={active || undefined}
          disabled={disabled}
          onClick={onClick}
        >
          {children}
        </Button>
      </span>
    </SimpleTooltip>
  )
}

/**
 * Floating tool bar over the 3D view, like the designer canvas's: orbit or
 * pan, the gizmo mode of scene objects, preset views, fit, zoom to and
 * isolate the selection, undo and redo.
 */
export function Model3DEditorToolbar({
  widgetId,
  editing,
  commands,
}: {
  widgetId: string
  editing: Model3DEditing
  commands: Model3DPartCommands
}) {
  const { t } = useTranslation()
  const { navigation, gizmoMode, isolatedKey } = useModel3DEditorStore(
    useShallow((state) => ({
      navigation: state.navigation,
      gizmoMode: state.gizmoMode,
      isolatedKey: state.isolated?.widgetId === widgetId ? state.isolated.key : null,
    })),
  )
  const { canUndo, canRedo } = useDesignerStore(
    useShallow((state) => ({ canUndo: state.past.length > 0, canRedo: state.future.length > 0 })),
  )
  const actions = useDesignerActions()
  const { handle, highlight, moveCamera } = editing
  const store = useModel3DEditorStore.getState
  const objectSelected = Boolean(selectedObjectId(highlight))
  const partSelected = Boolean(highlight && !objectSelected)
  const isolateTarget = isolatedKey ?? (partSelected ? highlight : null)

  return (
    <div
      role="toolbar"
      aria-label={t('designer.model3d.editor.toolbar.label')}
      className="absolute bottom-3 left-1/2 z-10 flex h-12 max-w-[calc(100%-16px)] -translate-x-1/2 items-center gap-0.5 overflow-x-auto rounded-xl border border-border bg-card px-1.5 shadow-md [scrollbar-width:none]"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <ToolButton
        label={t('designer.model3d.editor.toolbar.orbitTitle')}
        active={navigation === 'orbit'}
        onClick={() => store().setNavigation('orbit')}
      >
        <Rotate3D size={16} />
      </ToolButton>
      <ToolButton
        label={t('designer.model3d.editor.toolbar.panTitle')}
        active={navigation === 'pan'}
        onClick={() => store().setNavigation('pan')}
      >
        <Hand size={16} />
      </ToolButton>

      <Separator orientation="vertical" className="mx-0.5 h-6" />
      {(['translate', 'rotate', 'scale'] as const).map((mode) => {
        const name = t(`designer.model3d.objects.gizmoModes.${mode}`)
        const activeLabel =
          mode === 'translate' ? t('designer.model3d.editor.toolbar.gizmoTranslateTitle') : name
        return (
          <ToolButton
            key={mode}
            label={
              objectSelected
                ? activeLabel
                : t('designer.model3d.editor.toolbar.gizmoHint', { mode: name.toLowerCase() })
            }
            active={objectSelected && gizmoMode === mode}
            disabled={!objectSelected}
            onClick={() => store().setGizmoMode(mode)}
          >
            {GIZMO_ICONS[mode]}
          </ToolButton>
        )
      })}

      <Separator orientation="vertical" className="mx-0.5 h-6" />
      <DropdownMenu>
        <SimpleTooltip content={t('designer.model3d.editor.toolbar.views')}>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={!handle}
              aria-label={t('designer.model3d.editor.toolbar.views')}
            >
              <Box size={16} />
            </Button>
          </DropdownMenuTrigger>
        </SimpleTooltip>
        <DropdownMenuContent side="top" align="center" className="min-w-36">
          {VIEWS.map((view) => (
            <DropdownMenuItem key={view} className="text-xs" onSelect={() => moveCamera((camera) => camera.setView(view))}>
              {t(`designer.model3d.viewer.views.${view}`)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <ToolButton
        label={`${t('designer.model3d.editor.toolbar.fit')} (F)`}
        disabled={!handle}
        onClick={() => moveCamera((camera) => camera.fit())}
      >
        <Scan size={16} />
      </ToolButton>
      <ToolButton
        label={`${t('designer.model3d.editor.toolbar.focus')} (F)`}
        disabled={!handle || !highlight}
        onClick={() => highlight && commands.focus(highlight)}
      >
        <Focus size={16} />
      </ToolButton>
      <ToolButton
        label={`${t('designer.model3d.editor.toolbar.isolate')} (I)`}
        active={Boolean(isolatedKey)}
        disabled={!isolateTarget}
        onClick={() => isolateTarget && commands.toggleIsolate(isolateTarget)}
      >
        <ScanEye size={16} />
      </ToolButton>

      <Separator orientation="vertical" className="mx-0.5 h-6" />
      <ToolButton
        label={`${t('designerHeader.undo')} (${formatShortcut(['mod', 'Z'])})`}
        disabled={!canUndo}
        onClick={actions.undo}
      >
        <Undo2 size={16} />
      </ToolButton>
      <ToolButton
        label={`${t('designerHeader.redo')} (${formatShortcut(['mod', 'shift', 'Z'])})`}
        disabled={!canRedo}
        onClick={actions.redo}
      >
        <Redo2 size={16} />
      </ToolButton>
    </div>
  )
}

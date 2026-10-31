import { memo, type ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  ArrowDown,
  ArrowUp,
  Boxes,
  Group,
  LayoutGrid,
  Link2,
  Lock,
  StretchHorizontal,
  StretchVertical,
  Trash2,
  Ungroup,
  Unlock,
} from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { Button } from '@/common/components/ui/button'
import { Separator } from '@/common/components/ui/separator'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { DesignerCommands } from '../hooks/useDesignerCommands'
import { useDesignerStore } from '../stores/designer.store'
import { formatShortcut, type ShortcutToken } from '../utils/shortcut.utils'

interface CanvasSelectionToolbarProps {
  commands: DesignerCommands
  onBulkBinding?: () => void
  onRepeatForTags?: () => void
  onSaveComponent?: () => void
}

interface ToolButtonProps {
  icon: ComponentType<{ size?: number }>
  label: string
  shortcut?: ShortcutToken[]
  onClick: () => void
  destructive?: boolean
}

function ToolButton({ icon: Icon, label, shortcut, onClick, destructive }: ToolButtonProps) {
  const title = shortcut ? `${label} (${formatShortcut(shortcut)})` : label
  return (
    <SimpleTooltip content={title}>
      <Button
        type="button"
        size="icon-xs"
        variant="ghost"
        aria-label={label}
        onClick={onClick}
        className={destructive ? 'text-destructive hover:bg-destructive/10 hover:text-destructive' : undefined}
      >
        <Icon size={14} />
      </Button>
    </SimpleTooltip>
  )
}

function Divider() {
  return <Separator orientation="vertical" className="mx-0.5 h-5" />
}

/**
 * Floating toolbar above the canvas while something is selected: align,
 * distribute, size, layer order, group and the bulk data tools.
 */
export const CanvasSelectionToolbar = memo(function CanvasSelectionToolbar({
  commands,
  onBulkBinding,
  onRepeatForTags,
  onSaveComponent,
}: CanvasSelectionToolbarProps) {
  const { t } = useTranslation()
  const selection = useDesignerStore(
    useShallow((state) => {
      const selected = state.widgets.filter((widget) => state.selectedIds.includes(widget.id))
      return {
        count: selected.length,
        hasGroup: selected.some((widget) => widget.type.toUpperCase() === 'GROUP'),
        allLocked: selected.length > 0 && selected.every((widget) => widget.locked),
      }
    }),
  )
  if (selection.count === 0) return null
  const multiple = selection.count > 1

  return (
    <div
      role="toolbar"
      aria-label={t('designer.tools.selectionToolbar')}
      onPointerDown={(event) => event.stopPropagation()}
      className="absolute left-1/2 top-3 z-40 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-0.5 overflow-x-auto rounded-lg border border-border bg-background/95 p-1 shadow-lg backdrop-blur"
    >
      <span className="px-1.5 text-2xs font-medium text-muted-foreground whitespace-nowrap">
        {t('designer.tools.selectedCount', { count: selection.count })}
      </span>
      <Divider />
      <ToolButton
        icon={AlignStartVertical}
        label={t('designer.tools.alignLeft')}
        shortcut={['alt', 'A']}
        onClick={() => commands.align('left')}
      />
      <ToolButton
        icon={AlignCenterVertical}
        label={t('designer.tools.alignHCenter')}
        shortcut={['alt', 'H']}
        onClick={() => commands.align('hcenter')}
      />
      <ToolButton
        icon={AlignEndVertical}
        label={t('designer.tools.alignRight')}
        shortcut={['alt', 'D']}
        onClick={() => commands.align('right')}
      />
      <ToolButton
        icon={AlignStartHorizontal}
        label={t('designer.tools.alignTop')}
        shortcut={['alt', 'W']}
        onClick={() => commands.align('top')}
      />
      <ToolButton
        icon={AlignCenterHorizontal}
        label={t('designer.tools.alignVCenter')}
        shortcut={['alt', 'V']}
        onClick={() => commands.align('vcenter')}
      />
      <ToolButton
        icon={AlignEndHorizontal}
        label={t('designer.tools.alignBottom')}
        shortcut={['alt', 'S']}
        onClick={() => commands.align('bottom')}
      />
      {selection.count >= 3 && (
        <>
          <Divider />
          <ToolButton
            icon={AlignHorizontalDistributeCenter}
            label={t('designer.tools.distributeHorizontal')}
            onClick={() => commands.distribute('horizontal')}
          />
          <ToolButton
            icon={AlignVerticalDistributeCenter}
            label={t('designer.tools.distributeVertical')}
            onClick={() => commands.distribute('vertical')}
          />
        </>
      )}
      {multiple && (
        <>
          <Divider />
          <ToolButton
            icon={StretchHorizontal}
            label={t('designer.tools.matchWidth')}
            onClick={() => commands.matchSize('width')}
          />
          <ToolButton
            icon={StretchVertical}
            label={t('designer.tools.matchHeight')}
            onClick={() => commands.matchSize('height')}
          />
        </>
      )}
      <Divider />
      <ToolButton
        icon={ArrowUp}
        label={t('designer.tools.bringForward')}
        shortcut={['mod', ']']}
        onClick={() => commands.arrange('forward')}
      />
      <ToolButton
        icon={ArrowDown}
        label={t('designer.tools.sendBackward')}
        shortcut={['mod', '[']}
        onClick={() => commands.arrange('backward')}
      />
      <Divider />
      {multiple && (
        <ToolButton icon={Group} label={t('designer.tools.group')} shortcut={['mod', 'G']} onClick={commands.group} />
      )}
      {selection.hasGroup && (
        <ToolButton
          icon={Ungroup}
          label={t('designer.tools.ungroup')}
          shortcut={['mod', 'shift', 'G']}
          onClick={commands.ungroup}
        />
      )}
      <ToolButton
        icon={selection.allLocked ? Unlock : Lock}
        label={selection.allLocked ? t('designer.canvas.unlock') : t('designer.canvas.lock')}
        shortcut={['mod', 'shift', 'L']}
        onClick={commands.toggleLock}
      />
      {(onBulkBinding || onRepeatForTags || onSaveComponent) && <Divider />}
      {onBulkBinding && <ToolButton icon={Link2} label={t('designer.bulkBinding.open')} onClick={onBulkBinding} />}
      {onRepeatForTags && (
        <ToolButton icon={LayoutGrid} label={t('designer.tagArray.open')} onClick={onRepeatForTags} />
      )}
      {onSaveComponent && <ToolButton icon={Boxes} label={t('designer.symbols.save')} onClick={onSaveComponent} />}
      <Divider />
      <ToolButton
        icon={Trash2}
        label={t('designer.canvas.delete')}
        shortcut={['⌫']}
        onClick={commands.deleteSelection}
        destructive
      />
    </div>
  )
})

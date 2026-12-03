import type { Dispatch, DragEvent, KeyboardEvent, SetStateAction } from 'react'
import { ChevronDown, ChevronRight, EyeOff, Lock, MoreVertical } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/common/components/ui/dropdown-menu'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { DesignerWidget } from '@/features/widgets/types'
import { cn } from '@/utils/cn'
import type { useDesignerCommands } from '../../hooks/useDesignerCommands'
import { useDesignerActions } from '../../stores/designer.store'
import { isDescendantOf, type LayerTreeRow } from '../../utils/layer-tree.utils'
import { widgetDisplayName } from '../../utils/widget-display.utils'
import { SelectionMenuItems } from '../inspector/InspectorSelectionHeader'
import { LayerNameInput } from './LayerNameInput'
import { LayerTypeIcon, TreeGuides } from './LayerTreeParts'
import { LEVEL_INDENT, type DropEdge } from './layers-panel.constants'

export type WidgetLayerRow = Extract<LayerTreeRow, { kind: 'widget' }>

interface LayerWidgetRowProps {
  row: WidgetLayerRow
  isSelected: boolean
  draggedId: string | null
  dropTarget: { id: string; edge: DropEdge } | null
  renamingId: string | null
  menuFor: string | null
  widgetsById: ReadonlyMap<string, DesignerWidget>
  commands: ReturnType<typeof useDesignerCommands>
  setDraggedId: (id: string | null) => void
  setDropTarget: (target: { id: string; edge: DropEdge } | null) => void
  setRenamingId: (id: string | null) => void
  setMenuFor: Dispatch<SetStateAction<string | null>>
  openMenu: (id: string) => void
  endDrag: () => void
  reorderLayer: (targetId: string, edge: DropEdge) => void
  selectFromRow: (id: string, event: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) => void
  onRowKeyDown: (event: KeyboardEvent<HTMLElement>, row: WidgetLayerRow) => void
  toggleCollapsed: (id: string) => void
  onZoomToWidget?: (widgetId: string) => void
}

export function LayerWidgetRow({
  row,
  isSelected,
  draggedId,
  dropTarget,
  renamingId,
  menuFor,
  widgetsById,
  commands,
  setDraggedId,
  setDropTarget,
  setRenamingId,
  setMenuFor,
  openMenu,
  endDrag,
  reorderLayer,
  selectFromRow,
  onRowKeyDown,
  toggleCollapsed,
  onZoomToWidget,
}: LayerWidgetRowProps) {
  const { t } = useTranslation()
  const actions = useDesignerActions()
  const { widget, depth, isContainer, hasChildren, collapsed: isCollapsed } = row
  const isDragging = draggedId === widget.id
  const displayName = widgetDisplayName(t, widget)
  const hidden = widget.visible === false
  const locked = widget.locked === true

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!draggedId || draggedId === widget.id) return
    if (isDescendantOf(widget.id, draggedId, widgetsById)) return

    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    const rect = event.currentTarget.getBoundingClientRect()
    const relativeY = event.clientY - rect.top
    const height = rect.height

    if (isContainer) {
      if (relativeY < height * 0.25) {
        setDropTarget({ id: widget.id, edge: 'before' })
      } else if (relativeY > height * 0.75) {
        setDropTarget({ id: widget.id, edge: 'after' })
      } else {
        setDropTarget({ id: widget.id, edge: 'inside' })
      }
    } else {
      setDropTarget({
        id: widget.id,
        edge: relativeY < height * 0.5 ? 'before' : 'after',
      })
    }
  }

  return (
    <div className="relative h-full select-none" data-layer-id={widget.id}>
      <TreeGuides depth={depth} guides={row.guides} isLast={row.isLast} />

      {/* Widget Row */}
      <div
        id={`layer-node-${widget.id}`}
        style={{ marginLeft: depth * LEVEL_INDENT }}
        draggable
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = 'move'
          event.dataTransfer.setData('text/plain', widget.id)
          setDraggedId(widget.id)
        }}
        onDragOver={handleDragOver}
        onDrop={(event) => {
          event.preventDefault()
          if (dropTarget?.id === widget.id) reorderLayer(widget.id, dropTarget.edge)
          endDrag()
        }}
        onDragEnd={endDrag}
        onContextMenu={(event) => {
          event.preventDefault()
          openMenu(widget.id)
        }}
        onClick={(e) => selectFromRow(widget.id, e)}
        className={cn(
          'group relative flex h-8 items-center justify-between gap-1 rounded-md pl-1 pr-1 text-left transition-colors cursor-pointer',
          isSelected ? 'bg-primary/12 text-foreground' : 'text-foreground hover:bg-accent',
          isDragging && 'opacity-40',
          dropTarget?.id === widget.id &&
            dropTarget.edge === 'before' &&
            'before:absolute before:inset-x-1 before:top-0 before:h-0.5 before:bg-primary',
          dropTarget?.id === widget.id &&
            dropTarget.edge === 'after' &&
            'after:absolute after:inset-x-1 after:bottom-0 after:h-0.5 after:bg-primary',
          dropTarget?.id === widget.id && dropTarget.edge === 'inside' && 'ring-2 ring-primary bg-primary/10',
        )}
      >
        {/* Left: Chevron toggle + Widget Type Icon + Name */}
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          {hasChildren || isContainer ? (
            <SimpleTooltip
              content={isCollapsed ? t('designer.layers.expandGroup') : t('designer.layers.collapseGroup')}
            >
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={(e) => {
                  e.stopPropagation()
                  toggleCollapsed(widget.id)
                }}
                className="h-5 w-4 shrink-0 text-muted-foreground hover:text-foreground"
                aria-label={isCollapsed ? t('designer.layers.expandGroup') : t('designer.layers.collapseGroup')}
                aria-expanded={!isCollapsed}
              >
                {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
              </Button>
            </SimpleTooltip>
          ) : (
            <span aria-hidden="true" className="w-4 shrink-0" />
          )}

          {/* Widget Icon by Type */}
          <LayerTypeIcon type={widget.type} isContainer={isContainer} selected={isSelected} />

          {/* Item Name */}
          {renamingId === widget.id ? (
            <LayerNameInput
              initial={widget.name ?? ''}
              placeholder={displayName}
              label={t('designer.inspector.header.widgetName')}
              onDone={(name) => {
                setRenamingId(null)
                if (name !== null && name.trim() !== (widget.name ?? ''))
                  actions.updateWidget(widget.id, { name: name.trim() || undefined })
              }}
            />
          ) : (
            <Button
              type="button"
              data-layer-button
              variant="ghost"
              size="xs"
              onDoubleClick={(e) => {
                e.stopPropagation()
                actions.select([widget.id])
                setRenamingId(widget.id)
              }}
              onKeyDown={(e) => {
                onRowKeyDown(e, row)
                if (e.key === 'F2') {
                  e.preventDefault()
                  e.stopPropagation()
                  actions.select([widget.id])
                  setRenamingId(widget.id)
                }
              }}
              onClick={(e) => {
                e.stopPropagation()
                selectFromRow(widget.id, e)
              }}
              onFocus={() => {
                if (!isSelected) {
                  actions.select([widget.id])
                  onZoomToWidget?.(widget.id)
                }
              }}
              aria-pressed={isSelected}
              className="h-auto min-w-0 flex-1 justify-start p-0 text-left font-normal hover:bg-transparent active:scale-100"
            >
              <span
                className={cn(
                  'truncate text-xs leading-tight',
                  isSelected ? 'font-semibold text-foreground' : 'font-medium text-foreground/90',
                  hidden && 'text-muted-foreground line-through decoration-muted-foreground/50',
                )}
              >
                {displayName}
              </span>
            </Button>
          )}
        </div>

        {/* Right side: hidden / locked state (click to undo) and the 3-dot menu (⋮) */}
        <div className="flex items-center shrink-0">
          {hidden && (
            <SimpleTooltip content={t('designer.layers.showWidget')}>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={t('designer.layers.showWidgetNamed', { name: displayName })}
                onClick={(e) => {
                  e.stopPropagation()
                  actions.updateWidget(widget.id, { visible: true })
                }}
                className="h-6 w-6 text-muted-foreground hover:text-foreground"
              >
                <EyeOff size={13} />
              </Button>
            </SimpleTooltip>
          )}
          {locked && (
            <SimpleTooltip content={t('designer.layers.unlockWidget')}>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={t('designer.layers.unlockWidgetNamed', { name: displayName })}
                onClick={(e) => {
                  e.stopPropagation()
                  actions.updateWidget(widget.id, { locked: false })
                }}
                className="h-6 w-6 text-muted-foreground hover:text-foreground"
              >
                <Lock size={12} />
              </Button>
            </SimpleTooltip>
          )}
          <DropdownMenu
            open={menuFor === widget.id}
            modal={false}
            onOpenChange={(open) => setMenuFor(open ? widget.id : null)}
          >
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={t('designer.layers.moreActions', { name: displayName })}
                onClick={(e) => {
                  e.stopPropagation()
                  openMenu(widget.id)
                }}
                className={cn(
                  'h-6 w-6 text-muted-foreground opacity-0 transition-opacity hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100',
                  (menuFor === widget.id || isSelected) && 'opacity-100',
                  menuFor === widget.id && 'bg-accent text-foreground',
                )}
              >
                <MoreVertical size={14} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52" onClick={(e) => e.stopPropagation()}>
              <SelectionMenuItems commands={commands} onRename={() => setRenamingId(widget.id)} />
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </div>
  )
}

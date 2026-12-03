import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useVirtualRows } from '@/hooks'
import { useShallow } from 'zustand/react/shallow'
import { useDesignerCommands } from '../hooks/useDesignerCommands'
import { useDesignerActions, useDesignerStore } from '../stores/designer.store'
import { layerPlacementPatches, siblingLayerOrderPatches, type LayerOrder } from '../utils/widget-arrange.utils'
import {
  SCREEN_ROOT_ID,
  buildLayerIndex,
  filterLayerRoots,
  flattenLayerTree,
  isDescendantOf,
  type LayerTreeRow,
} from '../utils/layer-tree.utils'
import { LayerScreenRow } from './layers-panel/LayerScreenRow'
import { TreeGuides } from './layers-panel/LayerTreeParts'
import { LayerWidgetRow, type WidgetLayerRow } from './layers-panel/LayerWidgetRow'
import { LayersSearchHeader } from './layers-panel/LayersSearchHeader'
import { LEVEL_INDENT, NO_COLLAPSED, ROW_HEIGHT, rowHeight, type DropEdge } from './layers-panel/layers-panel.constants'

export interface DesignerLayersPanelProps {
  onZoomToWidget?: (widgetId: string) => void
}

export function DesignerLayersPanel({ onZoomToWidget }: DesignerLayersPanelProps = {}) {
  const { t } = useTranslation()
  const state = useDesignerStore(
    useShallow((s) => ({ screen: s.screen, selectedIds: s.selectedIds, widgets: s.widgets })),
  )
  const actions = useDesignerActions()
  const [search, setSearch] = useState('')
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<{ id: string; edge: DropEdge } | null>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [menuFor, setMenuFor] = useState<string | null>(null)
  const commands = useDesignerCommands()

  /** Opens the row menu for `id`, selecting it first unless it is part of the selection. */
  const openMenu = (id: string) => {
    if (!state.selectedIds.includes(id)) actions.select([id])
    setMenuFor(id)
  }

  const layerIndex = useMemo(() => buildLayerIndex(state.widgets), [state.widgets])
  const { widgetsById } = layerIndex
  const selectedIdSet = useMemo(() => new Set(state.selectedIds), [state.selectedIds])
  const primarySelectedId = state.selectedIds[0]
  const selectedWidget = primarySelectedId ? widgetsById.get(primarySelectedId) : undefined
  const singleSelected = state.selectedIds.length === 1 ? selectedWidget : undefined

  if (renamingId && !selectedIdSet.has(renamingId)) {
    setRenamingId(null)
  }

  // Expand ancestors during render whenever selection changes to a widget
  const [prevSelectedId, setPrevSelectedId] = useState<string | undefined>(primarySelectedId)
  if (primarySelectedId !== prevSelectedId) {
    setPrevSelectedId(primarySelectedId)
    if (selectedWidget) {
      const ancestors = new Set<string>()
      let curr = selectedWidget.parentWidgetId ? widgetsById.get(selectedWidget.parentWidgetId) : undefined
      while (curr) {
        ancestors.add(curr.id)
        curr = curr.parentWidgetId ? widgetsById.get(curr.parentWidgetId) : undefined
      }

      setCollapsed((prev) => {
        let changed = false
        const next = new Set(prev)
        if (next.has(SCREEN_ROOT_ID)) {
          next.delete(SCREEN_ROOT_ID)
          changed = true
        }
        for (const ancestorId of ancestors) {
          if (next.has(ancestorId)) {
            next.delete(ancestorId)
            changed = true
          }
        }
        return changed ? next : prev
      })
    }
  }

  // Typing stays responsive on large screens: the tree is re-filtered at lower priority.
  const deferredSearch = useDeferredValue(search)
  const searching = deferredSearch.trim().length > 0
  const { rows, indexById } = useMemo(
    () =>
      flattenLayerTree(layerIndex, filterLayerRoots(layerIndex, deferredSearch), searching ? NO_COLLAPSED : collapsed),
    [collapsed, deferredSearch, layerIndex, searching],
  )
  const isScreenRootCollapsed = !searching && collapsed.has(SCREEN_ROOT_ID)
  const showEmptyMessage = !isScreenRootCollapsed && rows.length === 1

  // Only the rows in view are mounted, so thousands of widgets scroll like thirty.
  const {
    scrollRef,
    onScroll,
    totalHeight,
    rows: windowRows,
    scrollToIndex,
  } = useVirtualRows({ count: rows.length, rowHeight, overscan: 10 })
  const listRef = useRef<HTMLDivElement | null>(null)
  const setListRef = useCallback(
    (node: HTMLDivElement | null) => {
      listRef.current = node
      scrollRef(node)
    },
    [scrollRef],
  )

  // Scroll the selected layer into view, then focus it once it is mounted.
  const selectedRowIndex = primarySelectedId ? indexById.get(primarySelectedId) : undefined
  useEffect(() => {
    if (selectedRowIndex === undefined) return
    scrollToIndex(selectedRowIndex)
  }, [scrollToIndex, selectedRowIndex])
  const focusedSelectionRef = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (!primarySelectedId || focusedSelectionRef.current === primarySelectedId) return
    const button = listRef.current?.querySelector<HTMLButtonElement>(
      `[data-layer-id="${CSS.escape(primarySelectedId)}"] [data-layer-button]`,
    )
    if (!button) return
    focusedSelectionRef.current = primarySelectedId
    button.focus({ preventScroll: true })
  })

  // A dragged row can scroll out of the window and unmount, so its own dragend never fires.
  useEffect(() => {
    if (!draggedId) return
    const reset = () => {
      setDraggedId(null)
      setDropTarget(null)
    }
    document.addEventListener('dragend', reset)
    document.addEventListener('drop', reset)
    return () => {
      document.removeEventListener('dragend', reset)
      document.removeEventListener('drop', reset)
    }
  }, [draggedId])

  const orderAvailable = useMemo(() => {
    const available = (order: LayerOrder) =>
      singleSelected ? siblingLayerOrderPatches(state.widgets, singleSelected.id, order).length > 0 : false
    return {
      front: available('front'),
      forward: available('forward'),
      backward: available('backward'),
      back: available('back'),
    }
  }, [singleSelected, state.widgets])

  const toggleCollapsed = (id: string) => {
    setCollapsed((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const reorderLayer = (targetId: string, edge: DropEdge) => {
    if (!draggedId || draggedId === targetId) return
    const dragged = widgetsById.get(draggedId)
    const target = widgetsById.get(targetId)
    if (!dragged || !target) return

    // Prevent cycle if dragging a container into its own descendant
    if (isDescendantOf(targetId, draggedId, widgetsById)) return

    // The tree lists front-most first: "before" a row means in front of it. The dragged
    // widget moves with its children, so a container never ends up above its own children.
    const patches =
      edge === 'inside'
        ? layerPlacementPatches(state.widgets, dragged.id, { parentWidgetId: target.id, edge: 'top' })
        : layerPlacementPatches(
            state.widgets,
            dragged.id,
            edge === 'before'
              ? { parentWidgetId: target.parentWidgetId ?? null, above: target.id }
              : { parentWidgetId: target.parentWidgetId ?? null, below: target.id },
          )
    if (patches.length) actions.applyChanges({ patches })
    if (edge === 'inside') {
      // Auto expand the target container so the dropped child is visible
      setCollapsed((prev) => {
        const next = new Set(prev)
        next.delete(target.id)
        return next
      })
    }
  }

  const arrangeSelected = (order: LayerOrder) => {
    if (!singleSelected) return
    const patches = siblingLayerOrderPatches(state.widgets, singleSelected.id, order)
    if (patches.length) actions.applyChanges({ patches })
  }

  const endDrag = () => {
    setDraggedId(null)
    setDropTarget(null)
  }

  // Shift+click selects the range from the last clicked layer; Ctrl/Cmd+click toggles one layer.
  const anchorIdRef = useRef<string | undefined>(undefined)
  const widgetRowIds = useMemo(() => rows.flatMap((row) => (row.kind === 'widget' ? [row.widget.id] : [])), [rows])
  const selectFromRow = (id: string, event: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) => {
    const anchorId = anchorIdRef.current
    if (event.shiftKey && anchorId && anchorId !== id) {
      const from = widgetRowIds.indexOf(anchorId)
      const to = widgetRowIds.indexOf(id)
      if (from >= 0 && to >= 0) {
        actions.select(widgetRowIds.slice(Math.min(from, to), Math.max(from, to) + 1))
        return
      }
    }
    anchorIdRef.current = id
    if (event.ctrlKey || event.metaKey) {
      if (selectedIdSet.has(id)) actions.select(state.selectedIds.filter((selectedId) => selectedId !== id))
      else actions.select([id], true)
      return
    }
    actions.select([id])
    onZoomToWidget?.(id)
  }

  /** ↑/↓ move the selection through the visible layers, ←/→ collapse or expand a group. */
  const handleRowKeyDown = (event: KeyboardEvent<HTMLElement>, row: WidgetLayerRow) => {
    const id = row.widget.id
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const position = widgetRowIds.indexOf(id)
      const nextId = widgetRowIds[position + (event.key === 'ArrowDown' ? 1 : -1)]
      if (!nextId) return
      event.preventDefault()
      event.stopPropagation()
      if (event.shiftKey) {
        actions.select([nextId], true)
      } else {
        anchorIdRef.current = nextId
        actions.select([nextId])
        onZoomToWidget?.(nextId)
      }
      const index = indexById.get(nextId)
      if (index !== undefined) scrollToIndex(index)
    } else if ((event.key === 'ArrowRight' || event.key === 'ArrowLeft') && (row.hasChildren || row.isContainer)) {
      const expand = event.key === 'ArrowRight'
      if (expand === row.collapsed) {
        event.preventDefault()
        event.stopPropagation()
        toggleCollapsed(id)
      }
    }
  }

  const renderRow = (row: LayerTreeRow) => {
    if (row.kind === 'screen')
      return (
        <LayerScreenRow
          name={state.screen?.name}
          widgetCount={state.widgets.length}
          collapsed={isScreenRootCollapsed}
          onToggleCollapsed={() => toggleCollapsed(SCREEN_ROOT_ID)}
        />
      )
    if (row.kind === 'widget')
      return (
        <LayerWidgetRow
          row={row}
          isSelected={selectedIdSet.has(row.widget.id)}
          draggedId={draggedId}
          dropTarget={dropTarget}
          renamingId={renamingId}
          menuFor={menuFor}
          widgetsById={widgetsById}
          commands={commands}
          setDraggedId={setDraggedId}
          setDropTarget={setDropTarget}
          setRenamingId={setRenamingId}
          setMenuFor={setMenuFor}
          openMenu={openMenu}
          endDrag={endDrag}
          reorderLayer={reorderLayer}
          selectFromRow={selectFromRow}
          onRowKeyDown={handleRowKeyDown}
          toggleCollapsed={toggleCollapsed}
          onZoomToWidget={onZoomToWidget}
        />
      )
    return (
      <div className="relative h-full select-none">
        <TreeGuides depth={row.depth} guides={row.guides} isLast />
        <div
          className="flex h-8 items-center pl-6 text-2xs italic text-muted-foreground"
          style={{ marginLeft: row.depth * LEVEL_INDENT }}
        >
          {t('designer.layers.noChildWidgets')}
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col bg-background">
      <LayersSearchHeader
        search={search}
        onSearchChange={setSearch}
        singleSelected={singleSelected}
        orderAvailable={orderAvailable}
        onArrange={arrangeSelected}
      />

      {/* Tree Hierarchy Content */}
      <div
        ref={setListRef}
        onScroll={onScroll}
        className="mt-1.5 min-h-0 flex-1 overflow-y-auto px-1.5 pb-8 sm:pb-10 font-sans [padding-bottom:max(2rem,calc(1rem+env(safe-area-inset-bottom,0px)))]"
      >
        {/* Only the rows in view are mounted; the spacer keeps the full scroll height. */}
        <div className="relative w-full" style={{ height: totalHeight }}>
          {windowRows.map(({ index, top }) => (
            <div key={rows[index].key} className="absolute inset-x-0" style={{ top, height: ROW_HEIGHT }}>
              {renderRow(rows[index])}
            </div>
          ))}
        </div>
        {showEmptyMessage && (
          <div className="py-6 pr-2 text-center text-xs text-muted-foreground">
            {searching
              ? t('designer.layers.noMatchForQuery', { search: deferredSearch })
              : t('designer.layers.noWidgetsOnScreen')}
          </div>
        )}
      </div>
    </div>
  )
}

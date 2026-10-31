import { useEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  Columns3,
  RotateCcw,
  Rows3,
  Trash2,
  Unlink,
} from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { cn } from '@/utils/cn'

export interface GridContextMenuActions {
  insertRowAbove: () => void
  insertRowBelow: () => void
  moveRowUp: () => void
  moveRowDown: () => void
  removeRow: () => void
  insertColumnLeft: () => void
  insertColumnRight: () => void
  moveColumnLeft: () => void
  moveColumnRight: () => void
  removeColumn: () => void
  autoWidth: () => void
  unbind: () => void
  resetColors: () => void
}

interface GridContextMenuProps {
  /** Position inside the grid frame and the clicked cell (`row` -1: header row). */
  menu: { x: number; y: number; row: number; column: number }
  rowCount: number
  columnCount: number
  canAddRow: boolean
  canAddColumn: boolean
  /** The clicked cell is bound to a tag. */
  bound: boolean
  hasCustomWidth: boolean
  /** The clicked cell has its own text or background color. */
  hasCellColors: boolean
  actions: GridContextMenuActions
  /** Closes the menu, then runs `action`. */
  onAction: (action: () => void) => void
}

interface ItemProps {
  icon: ReactNode
  label: string
  disabled?: boolean
  danger?: boolean
  onSelect: () => void
}

function Item({ icon, label, disabled, danger, onSelect }: ItemProps) {
  return (
    <DropdownMenuItem
      disabled={disabled}
      onSelect={onSelect}
      className={cn(
        'gap-2 rounded-lg px-2 py-1.5 [&_svg]:size-auto focus:bg-muted data-[disabled]:opacity-40',
        danger && 'text-destructive focus:bg-destructive/10 focus:text-destructive',
      )}
    >
      <span aria-hidden="true" className="shrink-0">
        {icon}
      </span>
      {label}
    </DropdownMenuItem>
  )
}

const SEPARATOR = <DropdownMenuSeparator className="mx-0" />

/**
 * Right-click menu of the table grid: insert, move and delete the clicked row
 * or column, plus the clicked cell's tag and colors. Anchored at the pointer
 * inside the grid frame; the menu itself is a Radix dropdown layered above the dialog.
 */
export function TableGridContextMenu({
  menu,
  rowCount,
  columnCount,
  canAddRow,
  canAddColumn,
  bound,
  hasCustomWidth,
  hasCellColors,
  actions,
  onAction,
}: GridContextMenuProps) {
  const { t } = useTranslation()
  const onRow = menu.row >= 0
  const contentRef = useRef<HTMLDivElement>(null)

  // Put the focus on the first enabled item (after the menu's own open focus), as before.
  useEffect(() => {
    contentRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not([data-disabled])')?.focus()
  }, [menu.x, menu.y])

  const run = (action: () => void) => () => onAction(action)

  return (
    <DropdownMenu open modal={false} onOpenChange={(open) => !open && onAction(() => undefined)}>
      {/* Zero-size anchor at the pointer inside the grid frame; the menu flips/shifts to stay on screen. */}
      <DropdownMenuTrigger asChild>
        <span
          aria-hidden="true"
          tabIndex={-1}
          className="pointer-events-none absolute size-0"
          style={{ left: menu.x, top: menu.y }}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        aria-label={t('designer.tableGrid.menu')}
        side="bottom"
        align="start"
        sideOffset={0}
        collisionPadding={4}
        ref={contentRef}
        // Keys stay inside the menu instead of reaching the grid.
        onKeyDown={(event) => event.stopPropagation()}
        onContextMenu={(event) => event.preventDefault()}
        className="w-56 p-1"
      >
        {onRow && (
          <>
            <Item
              icon={<Rows3 size={13} />}
              label={t('designer.tableGrid.insertRowAbove')}
              disabled={!canAddRow}
              onSelect={run(actions.insertRowAbove)}
            />
            <Item
              icon={<Rows3 size={13} />}
              label={t('designer.tableGrid.insertRowBelow')}
              disabled={!canAddRow}
              onSelect={run(actions.insertRowBelow)}
            />
            <Item
              icon={<ArrowUp size={13} />}
              label={t('designer.tableGrid.moveRowUp')}
              disabled={menu.row <= 0}
              onSelect={run(actions.moveRowUp)}
            />
            <Item
              icon={<ArrowDown size={13} />}
              label={t('designer.tableGrid.moveRowDown')}
              disabled={menu.row >= rowCount - 1}
              onSelect={run(actions.moveRowDown)}
            />
            <Item
              icon={<Trash2 size={13} />}
              label={t('designer.tableGrid.removeRow')}
              danger
              onSelect={run(actions.removeRow)}
            />
            {SEPARATOR}
          </>
        )}
        <Item
          icon={<Columns3 size={13} />}
          label={t('designer.tableGrid.insertColumnLeft')}
          disabled={!canAddColumn}
          onSelect={run(actions.insertColumnLeft)}
        />
        <Item
          icon={<Columns3 size={13} />}
          label={t('designer.tableGrid.insertColumnRight')}
          disabled={!canAddColumn}
          onSelect={run(actions.insertColumnRight)}
        />
        <Item
          icon={<ArrowLeft size={13} />}
          label={t('designer.tableGrid.moveColumnLeft')}
          disabled={menu.column <= 0}
          onSelect={run(actions.moveColumnLeft)}
        />
        <Item
          icon={<ArrowRight size={13} />}
          label={t('designer.tableGrid.moveColumnRight')}
          disabled={menu.column >= columnCount - 1}
          onSelect={run(actions.moveColumnRight)}
        />
        {hasCustomWidth && (
          <Item
            icon={<ArrowLeftRight size={13} />}
            label={t('designer.tableGrid.autoWidth')}
            onSelect={run(actions.autoWidth)}
          />
        )}
        <Item
          icon={<Trash2 size={13} />}
          label={t('designer.tableGrid.removeColumn')}
          danger
          disabled={columnCount <= 1}
          onSelect={run(actions.removeColumn)}
        />
        {(bound || hasCellColors) && SEPARATOR}
        {bound && (
          <Item icon={<Unlink size={13} />} label={t('designer.tableGrid.unbind')} onSelect={run(actions.unbind)} />
        )}
        {hasCellColors && (
          <Item
            icon={<RotateCcw size={13} />}
            label={t('designer.tableGrid.resetCellColors')}
            onSelect={run(actions.resetColors)}
          />
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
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
import { Button } from '@/common/components/ui/button'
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
    <Button
      type="button"
      variant="ghost"
      role="menuitem"
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        'h-auto w-full justify-start gap-2 px-2 py-1.5 text-left text-xs font-normal outline-none transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:ring-0 focus-visible:ring-offset-0 active:scale-100 disabled:opacity-40',
        danger && 'text-destructive hover:bg-destructive/10 focus-visible:bg-destructive/10',
      )}
    >
      <span aria-hidden="true" className="shrink-0">
        {icon}
      </span>
      {label}
    </Button>
  )
}

const SEPARATOR = <div role="separator" className="my-1 h-px bg-border" />

/**
 * Right-click menu of the table grid: insert, move and delete the clicked row
 * or column, plus the clicked cell's tag and colors. Rendered inside the grid
 * frame, so it needs no portal and stays inside the dialog.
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
  const ref = useRef<HTMLDivElement>(null)
  const onRow = menu.row >= 0

  // Keep the menu inside the grid frame and put the focus on its first item.
  useLayoutEffect(() => {
    const element = ref.current
    const frame = element?.offsetParent
    if (!element || !frame) return
    const maxLeft = frame.clientWidth - element.offsetWidth - 4
    const maxTop = frame.clientHeight - element.offsetHeight - 4
    element.style.left = `${Math.max(4, Math.min(menu.x, maxLeft))}px`
    element.style.top = `${Math.max(4, Math.min(menu.y, maxTop))}px`
    element.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
  }, [menu.x, menu.y])

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
    const current = items.indexOf(document.activeElement as HTMLButtonElement)
    const next = event.key === 'ArrowDown' ? current + 1 : current - 1
    items[(next + items.length) % items.length]?.focus()
  }

  const run = (action: () => void) => () => onAction(action)

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={t('designer.tableGrid.menu')}
      onKeyDown={handleKeyDown}
      onContextMenu={(event) => event.preventDefault()}
      className="absolute z-50 w-56 rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-lg"
      style={{ left: menu.x, top: menu.y }}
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
    </div>
  )
}

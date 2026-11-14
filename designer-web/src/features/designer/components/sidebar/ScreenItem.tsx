import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { AppWindow, House, LayoutTemplate } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/common/components/ui/context-menu'
import type { Screen } from '@/features/screens/types'
import type { ScreenDragHandlers } from '../../hooks/useScreenDragDrop'
import { cn } from '@/utils/cn'
import { ScreenPreviewPopover } from './ScreenPreviewPopover'

export interface ScreenItemProps {
  screen: Screen
  active: boolean
  canEdit: boolean
  /** Shows a drop marker while another screen is dragged over this item. */
  dropActive?: boolean
  dragHandlers?: ScreenDragHandlers
  dropHandlers?: ScreenDragHandlers
  renderActions: (screen: Screen, className?: string) => ReactNode
  /** Right-click menu items of the row (edit access only). */
  renderMenuItems?: (screen: Screen) => ReactNode
  onSelect: (screenId: string) => void
  onPrefetch: (screenId: string) => void
  activeRef?: (element: HTMLElement | null) => void
}

/** One screen in the designer's list: a row, with a thumbnail preview while it is hovered or focused. */
export function ScreenItem({
  screen,
  active,
  canEdit,
  dropActive = false,
  dragHandlers,
  dropHandlers,
  renderActions,
  renderMenuItems,
  onSelect,
  onPrefetch,
  activeRef,
}: ScreenItemProps) {
  const { t } = useTranslation()
  const ref = active ? activeRef : undefined

  const row = (
    <div
      ref={ref}
      {...dragHandlers}
      {...dropHandlers}
      className={cn(
        'group flex items-center gap-1 rounded-md border border-transparent pr-1 transition-colors',
        active ? 'border-primary/30 bg-primary/10 text-primary' : 'text-foreground/80 hover:bg-accent/70',
        dropActive && 'border-primary/60',
        dragHandlers?.draggable && 'cursor-grab active:cursor-grabbing',
      )}
    >
      <ScreenPreviewPopover screen={screen}>
        <Button
          type="button"
          variant="ghost"
          className="h-9 min-w-0 flex-1 justify-start gap-2 px-2 text-xs font-medium"
          onClick={() => onSelect(screen.id)}
          onMouseEnter={() => onPrefetch(screen.id)}
          onFocus={() => onPrefetch(screen.id)}
          aria-current={active ? 'page' : undefined}
        >
          {screen.type === 'POPUP' ? (
            <AppWindow
              size={15}
              role="img"
              aria-label={t('designer.screensTab.popup')}
              className={cn('shrink-0', active ? 'text-primary' : 'text-muted-foreground')}
            >
              <title>{t('designer.screensTab.popup')}</title>
            </AppWindow>
          ) : (
            <LayoutTemplate size={15} className={cn('shrink-0', active ? 'text-primary' : 'text-muted-foreground')} />
          )}
          <span className="truncate">{screen.name}</span>
          {screen.isStartup && <RootScreenIcon label={t('designer.screensTab.root')} />}
        </Button>
        {canEdit && renderActions(screen, 'shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100')}
      </ScreenPreviewPopover>
    </div>
  )
  if (!canEdit || !renderMenuItems) return row
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{row}</ContextMenuTrigger>
      <ContextMenuContent className="w-44 text-xs">{renderMenuItems(screen)}</ContextMenuContent>
    </ContextMenu>
  )
}

/** Marks the project's root (startup) screen. */
export function RootScreenIcon({ label }: { label: string }) {
  return (
    <House size={12} role="img" aria-label={label} className="shrink-0 text-primary">
      <title>{label}</title>
    </House>
  )
}

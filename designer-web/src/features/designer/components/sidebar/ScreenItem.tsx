import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { AppWindow, House, Monitor } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/common/components/ui/context-menu'
import type { Screen } from '@/features/screens/types'
import type { ScreenDragHandlers } from '../../hooks/useScreenDragDrop'
import { SidebarRowAvatar } from '@/common/components/ui/sidebar-panel'
import { sidebarRowClass } from '@/common/components/ui/sidebar-panel.styles'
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

/**
 * One screen in the designer's list, laid out like a Zalo conversation: a round
 * Page/Popup avatar, the name in bold and its kind and size below. A thumbnail
 * preview shows while it is hovered or focused.
 */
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
  const popup = screen.type === 'POPUP'

  const row = (
    <div
      ref={ref}
      {...dragHandlers}
      {...dropHandlers}
      className={cn(
        'group relative flex items-center border border-transparent',
        sidebarRowClass(active),
        dropActive && 'border-primary/60',
        dragHandlers?.draggable && 'cursor-grab active:cursor-grabbing',
      )}
    >
      <ScreenPreviewPopover screen={screen}>
        <Button
          type="button"
          variant="ghost"
          className="h-auto min-w-0 flex-1 justify-start gap-2.5 px-2 py-2 text-left hover:bg-transparent active:scale-100"
          onClick={() => onSelect(screen.id)}
          onMouseEnter={() => onPrefetch(screen.id)}
          onFocus={() => onPrefetch(screen.id)}
          aria-current={active ? 'page' : undefined}
        >
          <SidebarRowAvatar className={popup ? 'bg-muted text-muted-foreground' : undefined}>
            {popup ? (
              <AppWindow role="img" aria-label={t('designer.screensTab.popup')}>
                <title>{t('designer.screensTab.popup')}</title>
              </AppWindow>
            ) : (
              <Monitor aria-hidden="true" />
            )}
          </SidebarRowAvatar>
          <span className="min-w-0 flex-1">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className={cn('truncate text-sm', active ? 'font-semibold text-primary' : 'font-medium')}>
                {screen.name}
              </span>
              {screen.isStartup && <RootScreenIcon label={t('designer.screensTab.root')} />}
            </span>
            <span className="mt-0.5 block truncate text-2xs font-normal text-muted-foreground">
              {popup ? t('designer.screensTab.filterPopup') : t('designer.screensTab.filterPage')} · {screen.width}×
              {screen.height}
            </span>
          </span>
        </Button>
        {canEdit && (
          <div className="pointer-events-none absolute top-1/2 right-1.5 flex -translate-y-1/2 items-center gap-0.5 rounded-md bg-card/95 p-0.5 opacity-0 shadow-xs ring-1 ring-border/50 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100">
            {renderActions(screen, 'shrink-0')}
          </div>
        )}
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

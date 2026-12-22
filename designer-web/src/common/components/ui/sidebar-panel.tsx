import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronLeft, ChevronRight, Plus, Search, X } from 'lucide-react'
import { cn } from '@/utils/cn'
import { Button } from './button'
import { Input } from './input'
import { SimpleTooltip } from './tooltip'

export function SidebarPanelTitle({ children }: { children: ReactNode }) {
  return <h2 className="min-w-0 truncate text-sm leading-5 font-semibold text-foreground">{children}</h2>
}

export function SidebarAddButton({
  label,
  onClick,
  disabled,
}: {
  label: string
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <SimpleTooltip content={label}>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="shrink-0 text-muted-foreground hover:text-foreground"
        aria-label={label}
        onClick={onClick}
        disabled={disabled}
      >
        <Plus className="size-4" aria-hidden="true" />
      </Button>
    </SimpleTooltip>
  )
}

/**
 * Top of a searchable list panel: a standard sidebar title bar with the
 * panel's icon actions on the right, followed by a grey filled search box.
 */
export function SidebarSearchHeader({
  title,
  inputId,
  value,
  onChange,
  placeholder,
  label,
  clearLabel,
  actions,
}: {
  title: string
  inputId?: string
  value: string
  onChange: (value: string) => void
  placeholder: string
  label: string
  clearLabel: string
  actions?: ReactNode
}) {
  return (
    <div className="shrink-0">
      <div className="flex min-h-13 shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2.5">
        <SidebarPanelTitle>{title}</SidebarPanelTitle>
        {actions && <div className="flex shrink-0 items-center gap-0.5">{actions}</div>}
      </div>
      <div className="px-3 pt-2.5 pb-1">
        <div className="relative min-w-0">
          <Input
            id={inputId}
            type="text"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder={placeholder}
            aria-label={label}
            startIcon={<Search size={14} className="text-muted-foreground" />}
            className="h-8 rounded-lg border-transparent bg-muted pr-8 shadow-none focus-visible:bg-background"
          />
          {value && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => onChange('')}
              aria-label={clearLabel}
              className="absolute top-1/2 right-1 h-6 w-6 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X size={12} />
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

export interface SidebarFilterTab<T extends string> {
  id: T
  label: string
  count?: number
}

/** Which sides of a horizontally scrolling box hide content, kept in sync with scrolling and resizing. */
function useHorizontalOverflow() {
  const ref = useRef<HTMLDivElement>(null)
  const [overflow, setOverflow] = useState({ left: false, right: false })
  const update = useCallback(() => {
    const element = ref.current
    if (!element) return
    const left = element.scrollLeft > 1
    const right = element.scrollLeft + element.clientWidth < element.scrollWidth - 1
    setOverflow((current) => (current.left === left && current.right === right ? current : { left, right }))
  }, [])
  useEffect(() => {
    const element = ref.current
    if (!element) return
    update()
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(update)
    observer?.observe(element)
    return () => observer?.disconnect()
  }, [update])
  const scroll = (direction: -1 | 1) =>
    ref.current?.scrollBy?.({ left: direction * ref.current.clientWidth * 0.6, behavior: 'smooth' })
  return { ref, overflow, update, scroll }
}

/** Arrow over one edge of the tabs, on a fade, shown while tabs hide on that side. */
function TabScrollButton({ side, label, onClick }: { side: 'left' | 'right'; label: string; onClick: () => void }) {
  const Icon = side === 'left' ? ChevronLeft : ChevronRight
  return (
    <div
      className={cn(
        'absolute inset-y-0 z-10 flex items-center',
        side === 'left'
          ? 'left-0 bg-gradient-to-r from-background from-60% to-transparent pr-3'
          : 'right-0 bg-gradient-to-l from-background from-60% to-transparent pl-3',
      )}
    >
      <Button
        type="button"
        size="icon-xs"
        variant="ghost"
        tabIndex={-1}
        aria-label={label}
        onClick={onClick}
        className="size-5 rounded-md text-muted-foreground hover:text-foreground"
      >
        <Icon className="size-3.5" aria-hidden="true" />
      </Button>
    </div>
  )
}

/** Filter tabs under the search box (Zalo "Tất cả | Chưa đọc"): bold labels, the active one blue and underlined. */
export function SidebarFilterTabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  trailing,
}: {
  tabs: readonly SidebarFilterTab<T>[]
  value: T
  onChange: (value: T) => void
  label: string
  trailing?: ReactNode
}) {
  const { t } = useTranslation()
  const { ref, overflow, update, scroll } = useHorizontalOverflow()
  return (
    <div className="flex h-9 shrink-0 items-stretch justify-between gap-2 border-b border-border px-3">
      {/* Tabs scroll sideways in a narrow sidebar (arrows show on the hidden side) instead of pushing the trailing actions out. */}
      <div className="relative flex min-w-0 items-stretch">
        {overflow.left && <TabScrollButton side="left" label={t('common.scrollLeft')} onClick={() => scroll(-1)} />}
        <div
          ref={ref}
          role="tablist"
          aria-label={label}
          onScroll={update}
          className="scrollbar-none flex min-w-0 items-stretch gap-3 overflow-x-auto"
        >
          {tabs.map((tab) => {
            const active = tab.id === value
            return (
              <Button
                key={tab.id}
                type="button"
                variant="ghost"
                role="tab"
                aria-selected={active}
                onClick={(event) => {
                  onChange(tab.id)
                  // A tab cut off at the edge scrolls fully into view.
                  event.currentTarget.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
                }}
                className={cn(
                  'h-auto shrink-0 rounded-none border-b-2 px-0 text-xs font-semibold hover:bg-transparent active:scale-100',
                  active
                    ? 'border-primary text-primary hover:text-primary'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {tab.label}
                {tab.count !== undefined && (
                  <span className="font-normal tabular-nums">{tab.count.toLocaleString()}</span>
                )}
              </Button>
            )
          })}
        </div>
        {overflow.right && <TabScrollButton side="right" label={t('common.scrollRight')} onClick={() => scroll(1)} />}
      </div>
      {trailing && <div className="flex shrink-0 items-center gap-1">{trailing}</div>}
    </div>
  )
}

/** Round icon on the left of a two-line row (the avatar of a Zalo conversation). */
export function SidebarRowAvatar({
  children,
  className,
  badge,
}: {
  children: ReactNode
  className?: string
  /** Small mark on the avatar's bottom-right edge (status dot). */
  badge?: ReactNode
}) {
  return (
    <span
      className={cn(
        'relative flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary [&_svg]:size-4',
        className,
      )}
    >
      {children}
      {badge && <span className="absolute right-0 bottom-0 flex">{badge}</span>}
    </span>
  )
}

/** Thin chevron of a foldable list group: down when open, right when folded. */
export function SidebarCaret({ open, className }: { open: boolean; className?: string }) {
  return (
    <ChevronRight
      aria-hidden="true"
      strokeWidth={2}
      className={cn(
        'size-3.5 shrink-0 text-muted-foreground/70 transition-transform duration-150',
        open && 'rotate-90',
        className,
      )}
    />
  )
}

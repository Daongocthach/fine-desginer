import type { ReactNode } from 'react'
import { Plus, Search, Triangle, X } from 'lucide-react'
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
 * Top of a list panel in the Zalo style: a grey filled search box with the
 * panel's icon buttons right of it. The panel title stays for screen readers
 * (the activity bar already names the open panel).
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
    <div className="flex shrink-0 items-center gap-1 px-3 pt-3 pb-1">
      <h2 className="sr-only">{title}</h2>
      <div className="relative min-w-0 flex-1">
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
      {actions && <div className="flex shrink-0 items-center">{actions}</div>}
    </div>
  )
}

export interface SidebarFilterTab<T extends string> {
  id: T
  label: string
  count?: number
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
  return (
    <div className="flex h-9 shrink-0 items-stretch justify-between gap-2 border-b border-border px-3">
      <div role="tablist" aria-label={label} className="flex items-stretch gap-4">
        {tabs.map((tab) => {
          const active = tab.id === value
          return (
            <Button
              key={tab.id}
              type="button"
              variant="ghost"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(tab.id)}
              className={cn(
                'h-auto rounded-none border-b-2 px-0 text-xs font-semibold hover:bg-transparent active:scale-100',
                active
                  ? 'border-primary text-primary hover:text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {tab.label}
              {tab.count !== undefined && <span className="font-normal tabular-nums">{tab.count.toLocaleString()}</span>}
            </Button>
          )
        })}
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
      {badge && <span className="absolute -right-0.5 -bottom-0.5 flex">{badge}</span>}
    </span>
  )
}

/** Solid triangle of a foldable list group: down when open, right when folded. */
export function SidebarCaret({ open, className }: { open: boolean; className?: string }) {
  return (
    <Triangle
      aria-hidden="true"
      className={cn(
        'size-2.5 shrink-0 fill-current text-muted-foreground transition-transform duration-150',
        open ? 'rotate-180' : 'rotate-90',
        className,
      )}
    />
  )
}

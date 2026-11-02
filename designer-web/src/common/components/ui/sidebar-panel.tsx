import type { ReactNode } from 'react'
import { Plus } from 'lucide-react'
import { Button } from './button'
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

import type { ReactNode } from 'react'
import { Button } from '@/common/components/ui/button'
import { Separator } from '@/common/components/ui/separator'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'

interface ToolButtonProps {
  label: string
  danger?: boolean
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}

export function ToolButton({ label, danger, disabled, onClick, children }: ToolButtonProps) {
  return (
    <SimpleTooltip content={label}>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
        className={cn(
          'text-muted-foreground hover:text-foreground',
          danger && 'hover:bg-destructive/10 hover:text-destructive',
        )}
      >
        {children}
      </Button>
    </SimpleTooltip>
  )
}

export function ToolbarDivider() {
  return <Separator orientation="vertical" className="mx-1 h-4" />
}

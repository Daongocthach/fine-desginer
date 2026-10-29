import type { ReactNode } from 'react'
import { Button } from '@/common/components/ui/button'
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
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'text-muted-foreground hover:text-foreground',
        danger && 'hover:bg-destructive/10 hover:text-destructive',
      )}
    >
      {children}
    </Button>
  )
}

export function ToolbarDivider() {
  return <span aria-hidden="true" className="mx-1 h-4 w-px bg-border" />
}

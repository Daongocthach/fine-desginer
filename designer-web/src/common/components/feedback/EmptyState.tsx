import type { ComponentType, ReactNode } from 'react'
import { Card } from '@/common/components/ui/card'
import { cn } from '@/utils/cn'

interface EmptyStateProps {
  icon: ComponentType<{ size?: number; className?: string }>
  title: ReactNode
  description?: ReactNode
  /** Optional call to action, e.g. a create button. */
  action?: ReactNode
  className?: string
}

/** Dashed placeholder for an empty list or a search without results. */
export function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
  return (
    <Card
      className={cn(
        'flex-1 min-h-[300px] border-dashed p-12 flex flex-col items-center justify-center text-center text-muted-foreground',
        className,
      )}
    >
      <Icon size={40} className="mx-auto mb-3.5 text-muted-foreground/70" />
      <h3 className="text-base font-semibold text-foreground">{title}</h3>
      {description && <p className="mt-1 text-xs text-muted-foreground max-w-sm mx-auto">{description}</p>}
      {action}
    </Card>
  )
}

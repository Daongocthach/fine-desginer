import { useId, type ReactNode } from 'react'
import { Card } from '@/common/components/ui/card'
import { cn } from '@/utils/cn'

interface SettingsCardProps {
  title: string
  description?: ReactNode
  /** Shown at the right of the header, e.g. a refresh button. */
  action?: ReactNode
  className?: string
  children: ReactNode
}

/** A settings/account card (Stitch): header with a hairline under it, then rows split by hairlines. */
export function SettingsCard({ title, description, action, className, children }: SettingsCardProps) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className={cn('min-w-0', className)}>
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <h2 id={headingId} className="text-sm font-semibold text-foreground">
              {title}
            </h2>
            {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
          </div>
          {action}
        </div>
        <div className="divide-y divide-border">{children}</div>
      </Card>
    </section>
  )
}

interface SettingsItemProps {
  title: ReactNode
  description?: ReactNode
  /** Control on the right: a button, select, switch, value… */
  children?: ReactNode
  className?: string
}

/** One row of a settings card: title and description on the left, the control on the right. */
export function SettingsItem({ title, description, children, className }: SettingsItemProps) {
  return (
    <div className={cn('flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:gap-4', className)}>
      <div className="min-w-0 sm:max-w-sm">
        <div className="text-pj-body font-medium text-foreground">{title}</div>
        {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
      </div>
      {children && <div className="flex shrink-0 items-center gap-2">{children}</div>}
    </div>
  )
}

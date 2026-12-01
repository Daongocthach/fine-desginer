import type { ReactNode } from 'react'

/** Title row of a runtime access section, with an optional badge and action. */
export function RuntimeSectionHeader({
  title,
  badge,
  action,
}: {
  title: string
  badge?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="flex min-h-7 items-center gap-2">
      <h3 className="min-w-0 truncate text-2xs font-bold uppercase tracking-wide text-foreground">{title}</h3>
      {badge}
      {action && <div className="ml-auto">{action}</div>}
    </div>
  )
}

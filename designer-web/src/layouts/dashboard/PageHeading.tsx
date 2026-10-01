import { Fragment, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'

interface PageHeadingProps {
  title: string
  subtitle?: ReactNode
  /** Breadcrumb trail with `>` between levels, e.g. `Administration > Users`. The last level is the current page. */
  breadcrumb?: string
  action?: ReactNode
}

export function PageHeading({ title, subtitle, breadcrumb, action }: PageHeadingProps) {
  const trail = (breadcrumb ?? '')
    .split('>')
    .map((part) => part.trim())
    .filter(Boolean)

  return (
    <div className="mb-6">
      {trail.length > 0 && (
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1.5 font-medium">
          {trail.map((part, index) => (
            <Fragment key={`${part}-${index}`}>
              <span className={index === trail.length - 1 ? 'text-foreground font-semibold' : 'text-muted-foreground'}>
                {part}
              </span>
              {index < trail.length - 1 && <ChevronRight size={12} className="text-muted-foreground" />}
            </Fragment>
          ))}
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-foreground tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted-foreground font-normal">{subtitle}</p>}
        </div>
        {action && <div>{action}</div>}
      </div>
    </div>
  )
}

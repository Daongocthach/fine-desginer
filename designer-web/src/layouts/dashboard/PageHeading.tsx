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
    <div className="mb-5">
      {trail.length > 0 && (
        <div className="mb-1 flex items-center gap-1.5 font-mono text-2xs uppercase tracking-wider text-muted-foreground">
          {trail.map((part, index) => (
            <Fragment key={`${part}-${index}`}>
              <span className={index === trail.length - 1 ? 'text-foreground' : 'text-muted-foreground'}>{part}</span>
              {index < trail.length - 1 && <ChevronRight size={12} className="text-muted-foreground" />}
            </Fragment>
          ))}
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">{title}</h1>
          {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        {action && <div>{action}</div>}
      </div>
    </div>
  )
}

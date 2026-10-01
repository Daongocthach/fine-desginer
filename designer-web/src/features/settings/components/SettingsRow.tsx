import { useId, type ReactNode } from 'react'
import { ChevronRight, type LucideIcon } from 'lucide-react'
import { Card } from '@/common/components/ui/card'
import { cn } from '@/utils/cn'

export type SettingsRowTone = 'default' | 'warning' | 'destructive'

const ICON_TONE_CLASS: Record<SettingsRowTone, string> = {
  default: 'text-foreground/70',
  warning: 'text-amber-500',
  destructive: 'text-destructive',
}

export function SettingsSection({
  title,
  className,
  children,
}: {
  title: string
  className?: string
  children: ReactNode
}) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className={cn('min-w-0', className)}>
      <h2 id={headingId} className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </h2>
      <Card className="overflow-hidden">
        <ul role="list" className="divide-y divide-border">
          {children}
        </ul>
      </Card>
    </section>
  )
}

interface SettingsRowContentProps {
  icon: LucideIcon
  title: string
  description?: string
  trailing?: ReactNode
  tone?: SettingsRowTone
  titleId?: string
}

export function SettingsRowContent({
  icon: Icon,
  title,
  description,
  trailing,
  tone = 'default',
  titleId,
}: SettingsRowContentProps) {
  return (
    <>
      <Icon aria-hidden="true" size={20} className={cn('shrink-0', ICON_TONE_CLASS[tone])} />
      <span className="min-w-0 flex-1">
        <span
          id={titleId}
          className={cn(
            'block text-sm font-medium leading-5',
            tone === 'destructive' ? 'text-destructive' : 'text-foreground',
          )}
        >
          {title}
        </span>
        {description && <span className="mt-0.5 block text-xs leading-4 text-muted-foreground">{description}</span>}
      </span>
      {trailing}
    </>
  )
}

export function SettingsRowChevron() {
  return <ChevronRight aria-hidden="true" size={18} className="shrink-0 text-muted-foreground" />
}

import type { ComponentType, ReactNode } from 'react'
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
    <div
      className={cn(
        'flex-1 min-h-[300px] rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 dark:border-slate-800 dark:bg-[#0b1324]/50 p-16 flex flex-col items-center justify-center text-center text-slate-500 dark:text-slate-400',
        className,
      )}
    >
      <Icon size={40} className="mx-auto mb-3.5 text-slate-400 dark:text-slate-600" />
      <h3 className="text-base font-semibold text-slate-800 dark:text-slate-300">{title}</h3>
      {description && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">{description}</p>}
      {action}
    </div>
  )
}

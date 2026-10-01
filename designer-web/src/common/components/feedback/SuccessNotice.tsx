import { CheckCircle2 } from 'lucide-react'
import { cn } from '@/utils/cn'

/** Inline confirmation after a successful save. */
export function SuccessNotice({ message, className }: { message: string; className?: string }) {
  return (
    <p
      role="status"
      className={cn(
        'flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-800/50 dark:bg-emerald-950/50 dark:text-emerald-400',
        className,
      )}
    >
      <CheckCircle2 size={17} aria-hidden="true" />
      {message}
    </p>
  )
}

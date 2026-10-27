import { CheckCircle2 } from 'lucide-react'
import { cn } from '@/utils/cn'

/** Inline confirmation after a successful save. */
export function SuccessNotice({ message, className }: { message: string; className?: string }) {
  return (
    <p
      role="status"
      className={cn(
        'flex items-center gap-2 rounded-lg border border-success/25 bg-success/10 p-3 text-sm text-success',
        className,
      )}
    >
      <CheckCircle2 size={17} aria-hidden="true" />
      {message}
    </p>
  )
}

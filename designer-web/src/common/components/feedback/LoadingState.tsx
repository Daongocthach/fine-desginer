import { cn } from '@/utils/cn'

interface LoadingStateProps {
  message: string
  className?: string
}

/** Full-height placeholder shown while a list or panel loads. */
export function LoadingState({ message, className }: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex-1 min-h-[300px] rounded-2xl border border-border bg-card p-16 flex flex-col items-center justify-center text-muted-foreground',
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary mb-3"
      />
      <p className="text-sm font-medium">{message}</p>
    </div>
  )
}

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
        'flex-1 min-h-[300px] rounded-2xl border border-slate-200 bg-white dark:border-slate-800/80 dark:bg-[#0b1324] p-16 flex flex-col items-center justify-center text-slate-500 dark:text-slate-400',
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mb-3"
      />
      <p className="text-sm font-medium">{message}</p>
    </div>
  )
}

import { AlertCircle } from 'lucide-react'
import { cn } from '@/lib/utils'

export default function ErrorMessage({
  message = 'Có lỗi xảy ra',
  className,
}: {
  message?: string
  className?: string
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex items-center gap-2 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-800/50 dark:bg-rose-950/40 dark:text-rose-300',
        className,
      )}
    >
      <AlertCircle className="size-4 shrink-0 text-rose-600 dark:text-rose-400" />
      <span>{message}</span>
    </div>
  )
}

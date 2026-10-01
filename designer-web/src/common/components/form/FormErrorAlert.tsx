import { cn } from '@/utils/cn'

interface FormErrorAlertProps {
  message?: string
  className?: string
}

/** Form-level error (typically returned by the server), announced to assistive technology. */
export function FormErrorAlert({ message, className }: FormErrorAlertProps) {
  if (!message) return null
  return (
    <p
      role="alert"
      className={cn(
        'rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-800/50 dark:bg-rose-950/50 dark:text-rose-400',
        className,
      )}
    >
      {message}
    </p>
  )
}

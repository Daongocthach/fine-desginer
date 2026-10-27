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
        'rounded-lg border border-destructive/25 bg-destructive/10 p-3 text-sm text-destructive',
        className,
      )}
    >
      {message}
    </p>
  )
}

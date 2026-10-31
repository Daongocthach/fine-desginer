import { Alert, AlertDescription } from '@/common/components/ui/alert'
import { cn } from '@/utils/cn'

interface FormErrorAlertProps {
  message?: string
  className?: string
}

/** Form-level error (typically returned by the server), announced to assistive technology. */
export function FormErrorAlert({ message, className }: FormErrorAlertProps) {
  if (!message) return null
  return (
    <Alert variant="destructive" className={cn('p-3 text-sm', className)}>
      <AlertDescription className="text-sm">{message}</AlertDescription>
    </Alert>
  )
}

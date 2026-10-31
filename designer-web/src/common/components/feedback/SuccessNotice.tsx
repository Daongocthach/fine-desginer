import { CheckCircle2 } from 'lucide-react'
import { Alert } from '@/common/components/ui/alert'
import { cn } from '@/utils/cn'

/** Inline confirmation after a successful save. */
export function SuccessNotice({ message, className }: { message: string; className?: string }) {
  return (
    <Alert variant="success" role="status" className={cn('flex items-center gap-2 p-3 text-sm', className)}>
      <CheckCircle2 size={17} aria-hidden="true" className="shrink-0" />
      <span>{message}</span>
    </Alert>
  )
}

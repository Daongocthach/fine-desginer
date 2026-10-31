import { Card } from '@/common/components/ui/card'
import { Spinner } from '@/common/components/ui/spinner'
import { cn } from '@/utils/cn'

interface LoadingStateProps {
  message: string
  className?: string
}

/** Full-height placeholder shown while a list or panel loads. */
export function LoadingState({ message, className }: LoadingStateProps) {
  return (
    <Card
      role="status"
      aria-live="polite"
      className={cn(
        'flex-1 min-h-[300px] p-12 flex flex-col items-center justify-center text-muted-foreground',
        className,
      )}
    >
      <Spinner className="mb-3 size-8 text-primary" />
      <p className="text-sm font-medium">{message}</p>
    </Card>
  )
}

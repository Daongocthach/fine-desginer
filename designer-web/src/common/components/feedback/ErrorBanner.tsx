import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'

interface ErrorBannerProps {
  message: string
  /** Shows a close button when provided. */
  onDismiss?: () => void
  className?: string
}

/** Page-level error announced immediately to assistive technology. */
export function ErrorBanner({ message, onDismiss, className }: ErrorBannerProps) {
  const { t } = useTranslation()
  return (
    <div
      role="alert"
      className={cn(
        'flex items-center justify-between rounded-lg border border-destructive/25 bg-destructive/10 p-3.5 text-sm text-destructive shrink-0',
        className,
      )}
    >
      <span>{message}</span>
      {onDismiss && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onDismiss}
          aria-label={t('common.close')}
          title={t('common.close')}
          className="h-6 w-6 text-destructive hover:text-destructive hover:bg-destructive/15"
        >
          <X size={16} />
        </Button>
      )}
    </div>
  )
}

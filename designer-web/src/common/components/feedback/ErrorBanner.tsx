import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Alert } from '@/common/components/ui/alert'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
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
    <Alert
      variant="destructive"
      className={cn('flex shrink-0 items-center justify-between gap-3 p-3.5 text-sm', className)}
    >
      <span>{message}</span>
      {onDismiss && (
        <SimpleTooltip content={t('common.close')}>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onDismiss}
            aria-label={t('common.close')}
            className="h-6 w-6 text-destructive hover:text-destructive hover:bg-destructive/15"
          >
            <X size={16} />
          </Button>
        </SimpleTooltip>
      )}
    </Alert>
  )
}

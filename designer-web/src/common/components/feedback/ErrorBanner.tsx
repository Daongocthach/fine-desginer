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
        'flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800 shrink-0 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300',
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
          className="h-6 w-6 text-rose-600 hover:text-rose-900 hover:bg-rose-100 dark:text-rose-400 dark:hover:text-white dark:hover:bg-rose-900/40"
        >
          <X size={16} />
        </Button>
      )}
    </div>
  )
}

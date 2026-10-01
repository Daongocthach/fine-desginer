import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import type { WidgetComponentProps } from '../types'

export function PopupWidget({ widget, runtime, onClosePopup }: WidgetComponentProps) {
  const { t } = useTranslation()
  const title =
    typeof widget.config.title === 'string' ? widget.config.title : widget.name || t('designer.palette.items.POPUP')

  return (
    <section className="flex h-full w-full flex-col overflow-hidden bg-background text-foreground shadow-2xl">
      <header className="flex h-10 shrink-0 items-center justify-between gap-3 border-b border-border px-3">
        <strong className="truncate text-sm font-semibold">{title}</strong>
        {runtime && (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={t('widgets.closePopup')}
            title={t('widgets.closePopup')}
            onClick={(event) => {
              event.stopPropagation()
              onClosePopup?.()
            }}
          >
            <X size={14} />
          </Button>
        )}
      </header>
      <div className="min-h-0 flex-1" />
    </section>
  )
}
